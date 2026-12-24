"""
Render-safe Hybrid TTS service:
1. Native human recording from DB (`NativeAudioClip`, uploaded via /duo-studio — survives Render redeploys!).
2. Pre-generated lightweight static audio in `apps/duolingo/static_audio/` (0 MB RAM on Render, < 5 ms!).
3. Local dev fallback: `kyrgyz-ai/TTS_small` (if torch/transformers installed locally) or `edge-tts` for English.
"""
import asyncio
import hashlib
import re
import threading
import uuid
from pathlib import Path
from typing import Optional, Tuple

from django.conf import settings

STATIC_AUDIO_DIR = Path(__file__).resolve().parent / 'static_audio'
CACHE_DIR = Path(getattr(settings, 'MEDIA_ROOT', Path(settings.BASE_DIR) / 'media')) / 'duo_tts_cache'

_KY_MODEL_LOCK = threading.Lock()
_KY_SYNTH_LOCK = threading.Lock()
_KY_MODEL = None
_KY_TOKENIZER = None


def phrase_digest(text: str, lang: str = 'en') -> Tuple[str, str, str]:
    clean = ' '.join((text or '').strip().split())[:260]
    norm_lang = 'ky' if lang.lower().startswith(('ky', 'kg')) else 'en'
    digest = hashlib.sha256(f'{norm_lang}:{clean}'.encode('utf-8')).hexdigest()[:20]
    return clean, norm_lang, digest


def _load_ky_model():
    global _KY_MODEL, _KY_TOKENIZER
    if _KY_MODEL is not None:
        return _KY_MODEL, _KY_TOKENIZER
    with _KY_MODEL_LOCK:
        if _KY_MODEL is None:
            from huggingface_hub import hf_hub_download
            from safetensors.torch import load_file
            from transformers import VitsModel, AutoTokenizer

            model_id = 'kyrgyz-ai/TTS_small'
            _KY_TOKENIZER = AutoTokenizer.from_pretrained(model_id)
            model = VitsModel.from_pretrained(model_id)
            ckpt_path = hf_hub_download(model_id, 'model.safetensors')
            raw_sd = load_file(ckpt_path)
            remapped = {}
            for k, v in raw_sd.items():
                if k.endswith('.weight_g'):
                    remapped[k[:-9] + '.parametrizations.weight.original0'] = v
                elif k.endswith('.weight_v'):
                    remapped[k[:-9] + '.parametrizations.weight.original1'] = v
                else:
                    remapped[k] = v
            model.load_state_dict(remapped, strict=False)
            model.eval()
            model.speaking_rate = 0.88
            model.noise_scale = 0.40
            model.noise_scale_duration = 0.50
            _KY_MODEL = model
    return _KY_MODEL, _KY_TOKENIZER


def _preprocess_kyrgyz_tts(text: str) -> str:
    s = str(text or '').lower()
    s = s.replace('→', ' ').replace('≠', ' ').replace('—', ' ').replace('-', ' ')
    s = re.sub(r'[^а-яёөүң\s]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s or text.lower().strip()


def _synth_kyrgyz_wav(text: str, out_path: Path) -> None:
    import numpy as np
    import scipy.io.wavfile as wavfile
    import torch

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with _KY_SYNTH_LOCK:
        if out_path.exists() and out_path.stat().st_size >= 100:
            return
        model, tokenizer = _load_ky_model()
        clean_ky = _preprocess_kyrgyz_tts(text)
        inputs = tokenizer(clean_ky, return_tensors='pt')
        torch.manual_seed(42)
        with torch.no_grad():
            output = model(**inputs).waveform
        audio = output.squeeze().cpu().numpy().astype(np.float32)
        peak = float(np.max(np.abs(audio))) if audio.size else 0.0
        if peak > 1e-5:
            audio = (audio / peak) * 0.88
        sr = int(model.config.sampling_rate)
        pad_start = np.zeros(int(sr * 0.18), dtype=np.float32)
        pad_end = np.zeros(int(sr * 0.25), dtype=np.float32)
        padded = np.concatenate([pad_start, audio, pad_end])
        pcm16 = np.int16(np.clip(padded, -1.0, 1.0) * 32767)
        tmp_path = out_path.with_name(f'{out_path.stem}_{uuid.uuid4().hex[:8]}.tmp.wav')
        wavfile.write(str(tmp_path), sr, pcm16)
        tmp_path.replace(out_path)


def _synth_english_mp3(text: str, out_path: Path) -> None:
    import edge_tts

    out_path.parent.mkdir(parents=True, exist_ok=True)

    async def _run():
        communicate = edge_tts.Communicate(text=text, voice='en-US-AndrewNeural', rate='-5%')
        tmp_path = out_path.with_name(f'{out_path.stem}_{uuid.uuid4().hex[:8]}.tmp.mp3')
        await communicate.save(str(tmp_path))
        tmp_path.replace(out_path)

    loop = asyncio.new_event_loop()
    try:
        loop.run_until_complete(_run())
    finally:
        loop.close()


def resolve_audio(text: str, lang: str = 'en') -> Tuple[Optional[bytes], Optional[Path], str]:
    """Return (raw_bytes_or_none, file_path_or_none, content_type)."""
    clean, norm_lang, digest = phrase_digest(text, lang)
    if not clean:
        raise ValueError('Пустой текст для озвучки')

    # 1. Native human recording in DB (/duo-studio)
    from .models import NativeAudioClip
    clip = NativeAudioClip.objects.filter(phrase_hash=digest).first()
    if clip and clip.audio_data:
        return bytes(clip.audio_data), None, clip.content_type or 'audio/webm'

    # 2. Pre-generated lightweight static audio committed in apps/duolingo/static_audio/
    for ext, ctype in (('.mp3', 'audio/mpeg'), ('.ogg', 'audio/ogg'), ('.wav', 'audio/wav')):
        static_path = STATIC_AUDIO_DIR / f'{norm_lang}_{digest}{ext}'
        if static_path.exists() and static_path.stat().st_size >= 100:
            return None, static_path, ctype

    # 3. Local dev live synthesis fallback
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    if norm_lang == 'ky':
        out_path = CACHE_DIR / f'ky_v3_{digest}.wav'
        if not out_path.exists() or out_path.stat().st_size < 100:
            _synth_kyrgyz_wav(clean, out_path)
        return None, out_path, 'audio/wav'

    out_path = CACHE_DIR / f'en_{digest}.mp3'
    if not out_path.exists() or out_path.stat().st_size < 100:
        _synth_english_mp3(clean, out_path)
    return None, out_path, 'audio/mpeg'
