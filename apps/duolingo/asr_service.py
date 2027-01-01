"""Render-safe Speech-to-Text (ASR) сервис для Speaking (Кыргызский и Английский).

Приоритет движков:
1. Groq API (`whisper-large-v3-turbo`) — если задан GROQ_API_KEY (0 МБ RAM на Render, ~0.4с).
2. Локальный `nineninesix/kyrgyz-whisper-small` (если локально установлены `torch`, `transformers`, `av`).
3. Graceful fallback: возвращает `{ok: False, fallback: 'browser_asr', ...}` чтобы фронтенд
   плавно переключился на Web Speech Recognition без 500/503 ошибок.
"""
import difflib
import io
import json
import os
import re
import threading
import urllib.request
import uuid
from typing import Any, Dict, List

_KY_ASR_LOCK = threading.Lock()
_KY_ASR_INFER_LOCK = threading.Lock()
_KY_ASR_MODEL = None
_KY_ASR_PROCESSOR = None

_TOKEN_KY = 51865
_TOKEN_EN = 50259
_TOKEN_TRANSCRIBE = 50359
_TOKEN_NOTIMESTAMPS = 50363

_EN_CONTRACTIONS = {
    "i'm": 'i am',
    "you're": 'you are',
    "he's": 'he is',
    "she's": 'she is',
    "it's": 'it is',
    "we're": 'we are',
    "they're": 'they are',
    "don't": 'do not',
    "doesn't": 'does not',
    "didn't": 'did not',
    "isn't": 'is not',
    "aren't": 'are not',
    "wasn't": 'was not',
    "weren't": 'were not',
    "can't": 'can not',
    "cannot": 'can not',
    "won't": 'will not',
    "haven't": 'have not',
    "hasn't": 'has not',
    "i've": 'i have',
    "i'll": 'i will',
    "that's": 'that is',
    "there's": 'there is',
}


def _normalize_text(text: str) -> str:
    cleaned = re.sub(r"[^\w\sөүңӨҮҢ'’]", ' ', str(text or '').lower()).replace('’', "'").replace('ё', 'е')
    words = [_EN_CONTRACTIONS.get(w, w) for w in cleaned.split()]
    return ' '.join(' '.join(words).split())


def _phonetic_ky(text: str) -> str:
    s = _normalize_text(text)
    s = re.sub(r'\bыракмат(\w*)', r'рахмат\1', s)
    return s.replace('х', 'к').replace('қ', 'к').replace('ғ', 'г').replace('ә', 'а').replace('ұ', 'у').replace('і', 'и')


def evaluate_speech(transcript: str, target_text: str) -> Dict[str, Any]:
    """Честная оценка произнесённой фразы: пословный diff + процент совпадения (порог 72%)."""
    raw_target_words = [w for w in str(target_text or '').split() if w.strip()]
    target_phon = _phonetic_ky(target_text)
    heard_phon = _phonetic_ky(transcript)
    target_phon_words = target_phon.split()
    heard_phon_words = heard_phon.split()

    if not target_phon_words:
        return {'transcript': transcript, 'accuracy': 0, 'passed': False, 'word_diff': []}

    target_compact = target_phon.replace(' ', '')
    heard_compact = heard_phon.replace(' ', '')

    sm = difflib.SequenceMatcher(None, target_phon_words, heard_phon_words)
    matched_indices = set()
    for block in sm.get_matching_blocks():
        for i in range(block.a, block.a + block.size):
            matched_indices.add(i)

    word_diff: List[Dict[str, Any]] = []
    matched_count = 0
    for idx, tw in enumerate(target_phon_words):
        display_word = raw_target_words[idx] if idx < len(raw_target_words) else tw
        ok = idx in matched_indices
        if not ok and heard_phon_words:
            candidates = list(heard_phon_words) + [
                heard_phon_words[j] + heard_phon_words[j + 1] for j in range(len(heard_phon_words) - 1)
            ]
            best_sim = max(difflib.SequenceMatcher(None, tw, cand).ratio() for cand in candidates)
            if best_sim >= 0.72:
                ok = True
        if ok:
            matched_count += 1
        word_diff.append({'word': display_word, 'ok': ok})

    word_ratio = matched_count / len(target_phon_words)
    char_ratio = max(
        difflib.SequenceMatcher(None, target_phon, heard_phon).ratio() if heard_phon else 0.0,
        difflib.SequenceMatcher(None, target_compact, heard_compact).ratio() if heard_compact else 0.0,
    )
    accuracy = round((0.55 * word_ratio + 0.45 * char_ratio) * 100)
    return {
        'transcript': str(transcript or '').strip(),
        'accuracy': accuracy,
        'passed': accuracy >= 72,
        'word_diff': word_diff,
    }


def _decode_audio_16k_mono(audio_bytes: bytes):
    import av
    import numpy as np

    container = av.open(io.BytesIO(audio_bytes))
    audio_stream = next((s for s in container.streams if s.type == 'audio'), None)
    if audio_stream is None:
        raise ValueError('Аудиодорожка не найдена в записи')

    resampler = av.audio.resampler.AudioResampler(format='fltp', layout='mono', rate=16000)
    chunks = []
    for frame in container.decode(audio_stream):
        resampled = resampler.resample(frame)
        if not isinstance(resampled, list):
            resampled = [resampled]
        for rf in resampled:
            arr = rf.to_ndarray()
            if arr.ndim == 2:
                arr = arr[0]
            chunks.append(arr.astype(np.float32))
    flushed = resampler.resample(None)
    if flushed:
        if not isinstance(flushed, list):
            flushed = [flushed]
        for rf in flushed:
            arr = rf.to_ndarray()
            if arr.ndim == 2:
                arr = arr[0]
            chunks.append(arr.astype(np.float32))
    container.close()

    if not chunks:
        return np.zeros(0, dtype=np.float32)
    waveform = np.concatenate(chunks)
    if waveform.size:
        waveform = waveform - float(np.mean(waveform))
        peak = float(np.max(np.abs(waveform)))
        if peak > 0.005:
            waveform = (waveform / peak) * 0.90
    return waveform


def _get_kyrgyz_whisper():
    global _KY_ASR_MODEL, _KY_ASR_PROCESSOR
    if _KY_ASR_MODEL is not None:
        return _KY_ASR_MODEL, _KY_ASR_PROCESSOR
    with _KY_ASR_LOCK:
        if _KY_ASR_MODEL is None:
            from transformers import WhisperForConditionalGeneration, WhisperProcessor

            model_id = os.environ.get('LOCAL_KY_WHISPER_MODEL', 'nineninesix/kyrgyz-whisper-small')
            processor = WhisperProcessor.from_pretrained(model_id)
            model = WhisperForConditionalGeneration.from_pretrained(model_id)
            model.eval()
            _KY_ASR_PROCESSOR = processor
            _KY_ASR_MODEL = model
    return _KY_ASR_MODEL, _KY_ASR_PROCESSOR


def _transcribe_local_kyrgyz_whisper(audio_bytes: bytes, lang: str) -> str:
    import torch

    waveform = _decode_audio_16k_mono(audio_bytes)
    if waveform.size < 1600:
        return ''
    with _KY_ASR_INFER_LOCK:
        model, processor = _get_kyrgyz_whisper()
        input_features = processor.feature_extractor(
            waveform, sampling_rate=16000, return_tensors='pt'
        ).input_features
        lang_token = _TOKEN_EN if lang == 'en' else _TOKEN_KY
        forced_ids = [[1, lang_token], [2, _TOKEN_TRANSCRIBE], [3, _TOKEN_NOTIMESTAMPS]]
        with torch.no_grad():
            predicted_ids = model.generate(
                input_features,
                forced_decoder_ids=forced_ids,
                max_new_tokens=96,
                num_beams=2,
            )
        return str(processor.tokenizer.batch_decode(predicted_ids, skip_special_tokens=True)[0] or '').strip()


def _transcribe_groq(audio_bytes: bytes, filename: str, lang: str, api_key: str) -> str:
    boundary = f'----EduDuo{uuid.uuid4().hex}'
    parts = []

    def add_field(name: str, value: str):
        parts.append(
            f'--{boundary}\r\n'
            f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
            f'{value}\r\n'.encode('utf-8')
        )

    add_field('model', 'whisper-large-v3-turbo')
    add_field('language', 'en' if lang == 'en' else 'ky')
    add_field('response_format', 'json')
    parts.append(
        f'--{boundary}\r\n'
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f'Content-Type: application/octet-stream\r\n\r\n'.encode('utf-8')
        + audio_bytes
        + b'\r\n'
    )
    parts.append(f'--{boundary}--\r\n'.encode('utf-8'))

    req = urllib.request.Request(
        'https://api.groq.com/openai/v1/audio/transcriptions',
        data=b''.join(parts),
        headers={
            'Authorization': f'Bearer {api_key}',
            'Content-Type': f'multipart/form-data; boundary={boundary}',
        },
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        data = json.loads(resp.read().decode('utf-8'))
        return str(data.get('text') or '').strip()


def transcribe_and_evaluate(audio_bytes: bytes, filename: str, lang: str, target_text: str) -> Dict[str, Any]:
    norm_lang = 'en' if str(lang or '').strip().lower().startswith('en') else 'ky'
    api_key = (os.environ.get('GROQ_API_KEY') or '').strip()
    groq_error = None

    if api_key:
        try:
            transcript = _transcribe_groq(audio_bytes, filename, norm_lang, api_key)
            res = evaluate_speech(transcript, target_text)
            res['ok'] = True
            res['engine'] = 'groq-whisper-large-v3-turbo'
            return res
        except Exception as exc:
            groq_error = str(exc)

    try:
        transcript = _transcribe_local_kyrgyz_whisper(audio_bytes, norm_lang)
        res = evaluate_speech(transcript, target_text)
        res['ok'] = True
        res['engine'] = 'nineninesix/kyrgyz-whisper-small'
        return res
    except (ImportError, OSError, RuntimeError, ValueError) as exc:
        reason = 'GROQ_API_KEY not configured' if not api_key else f'Server ASR unavailable: {groq_error or exc}'
        return {
            'ok': False,
            'fallback': 'browser_asr',
            'lang': norm_lang,
            'target_text': target_text,
            'reason': reason,
        }
