"""
Render-safe Hybrid TTS service:
1. Native human recording from DB (`NativeAudioClip`, uploaded via /duo-studio — survives Render redeploys!).
2. Pre-generated lightweight static audio in `apps/duolingo/static_audio/` (0 MB RAM on Render, < 5 ms!).
   Uses tolerant key normalization (case, punctuation, whitespace, ё↔е, рахмат↔ыракмат).
3. Local dev fallback: `kyrgyz-ai/TTS_small` (if torch/transformers installed locally) or `edge-tts` for English.
4. Graceful fallback: raises `TTSUnavailableError` so the API returns structured JSON
   `{ok: False, fallback: 'browser_tts', ...}` instead of 500/503 crashes.
"""
import asyncio
import hashlib
import os
import re
import threading
import unicodedata
import uuid
from pathlib import Path
from typing import Dict, Optional, Tuple

from django.conf import settings

STATIC_AUDIO_DIR = Path(__file__).resolve().parent / 'static_audio'
CACHE_DIR = Path(getattr(settings, 'MEDIA_ROOT', Path(settings.BASE_DIR) / 'media')) / 'duo_tts_cache'

_KY_MODEL_LOCK = threading.Lock()
_KY_SYNTH_LOCK = threading.Lock()
_KY_MODEL = None
_KY_TOKENIZER = None

_STATIC_INDEX_LOCK = threading.Lock()
_STATIC_INDEX: Optional[Dict[Tuple[str, str], Tuple[Path, str]]] = None

_AUDIO_EXTS = (
    ('.mp3', 'audio/mpeg'),
    ('.ogg', 'audio/ogg'),
    ('.wav', 'audio/wav'),
)


class TTSUnavailableError(RuntimeError):
    """Raised when no static/native clip exists and server-side live synthesis is unavailable."""


def normalize_lang(lang: str = 'en') -> str:
    return 'ky' if str(lang or '').strip().lower().startswith(('ky', 'kg')) else 'en'


def phrase_digest(text: str, lang: str = 'en') -> Tuple[str, str, str]:
    clean = ' '.join((text or '').strip().split())[:260]
    norm_lang = normalize_lang(lang)
    digest = hashlib.sha256(f'{norm_lang}:{clean}'.encode('utf-8')).hexdigest()[:20]
    return clean, norm_lang, digest


def normalize_lookup_key(text: str, lang: str = 'en') -> str:
    """Canonical phrase key for resilient audio matching.

    Normalizes case, whitespace, punctuation, ё↔е, and Kyrgyz рахмат↔ыракмат.
    """
    norm_lang = normalize_lang(lang)
    s = unicodedata.normalize('NFKC', str(text or '')).strip().lower()
    s = s.replace('ё', 'е')
    s = s.replace('’', "'").replace('‘', "'").replace('ʻ', "'").replace('`', "'")
    s = s.replace('—', ' ').replace('–', ' ').replace('-', ' ')
    if norm_lang == 'ky':
        s = re.sub(r'\bыракмат(\w*)', r'рахмат\1', s)
    s = re.sub(r"[^\w\sөүң]", ' ', s)
    return ' '.join(s.split())


def clear_static_index_cache() -> None:
    """Clear the cached normalized static audio index (useful for tests)."""
    global _STATIC_INDEX
    with _STATIC_INDEX_LOCK:
        _STATIC_INDEX = None


def _find_static_file_by_digest(norm_lang: str, digest: str) -> Optional[Tuple[Path, str]]:
    if not STATIC_AUDIO_DIR.exists():
        return None
    for ext, ctype in _AUDIO_EXTS:
        static_path = STATIC_AUDIO_DIR / f'{norm_lang}_{digest}{ext}'
        if '.tmp.' in static_path.name:
            continue
        if static_path.exists() and static_path.stat().st_size >= 100:
            return static_path, ctype
    return None


def _collect_known_static_phrases() -> list[Tuple[str, str]]:
    phrases: list[Tuple[str, str]] = []
    try:
        from .guides import GUIDES
        for lang_key, norm in (('kyrgyz', 'ky'), ('english', 'en')):
            for g in GUIDES.get(lang_key, {}).values():
                for ex in g.get('examples', []):
                    if ex.get('tts'):
                        phrases.append((norm, ex['tts']))
    except Exception:
        pass
    try:
        from .bank_kyrgyz import KYRGYZ_BANK
        for data in KYRGYZ_BANK.values():
            for kind in ('bank', 'mcq', 'fill'):
                for item in data.get(kind, []):
                    if item and isinstance(item[-1], str):
                        phrases.append(('ky', item[-1]))
    except Exception:
        pass
    try:
        from .bank_english import ENGLISH_BANK
        for data in ENGLISH_BANK.values():
            for kind in ('bank', 'mcq', 'fill'):
                for item in data.get(kind, []):
                    if item and isinstance(item[-1], str):
                        phrases.append(('en', item[-1]))
    except Exception:
        pass
    return phrases


def _get_normalized_static_index() -> Dict[Tuple[str, str], Tuple[Path, str]]:
    global _STATIC_INDEX
    if _STATIC_INDEX is not None:
        return _STATIC_INDEX
    with _STATIC_INDEX_LOCK:
        if _STATIC_INDEX is None:
            idx: Dict[Tuple[str, str], Tuple[Path, str]] = {}
            for norm_lang, phrase in _collect_known_static_phrases():
                _, nl, digest = phrase_digest(phrase, norm_lang)
                found = _find_static_file_by_digest(nl, digest)
                if found:
                    nkey = normalize_lookup_key(phrase, nl)
                    if nkey and (nl, nkey) not in idx:
                        idx[(nl, nkey)] = found
            _STATIC_INDEX = idx
    return _STATIC_INDEX


def _candidate_text_variants(clean: str, norm_lang: str) -> list[str]:
    """Generate small set of normalized surface variants for direct hash probing."""
    seeds = {clean}
    no_yo = clean.replace('ё', 'е').replace('Ё', 'Е')
    seeds.add(no_yo)
    if norm_lang == 'ky':
        for s in list(seeds):
            seeds.add(re.sub(r'\bыракмат', 'рахмат', s))
            seeds.add(re.sub(r'\bЫракмат', 'Рахмат', s))
            seeds.add(re.sub(r'\bрахмат', 'ыракмат', s))
            seeds.add(re.sub(r'\bРахмат', 'Ыракмат', s))

    stripped_seeds = set()
    for s in seeds:
        base = re.sub(r'\s+', ' ', s).strip()
        stripped_seeds.add(base)
        no_end = re.sub(r'[.!?…]+$', '', base).strip()
        if no_end:
            stripped_seeds.add(no_end)
            stripped_seeds.add(no_end.lower())
            stripped_seeds.add(no_end[0].upper() + no_end[1:])
        no_punct = re.sub(r'[,:;«»"()]+', ' ', no_end or base)
        no_punct = re.sub(r'\s+', ' ', no_punct).strip()
        if no_punct:
            stripped_seeds.add(no_punct)
            stripped_seeds.add(no_punct.lower())
            stripped_seeds.add(no_punct[0].upper() + no_punct[1:])

    variants: list[str] = []
    seen = set()
    for base in stripped_seeds:
        for suffix in ('', '!', '.', '?'):
            cand = f'{base}{suffix}' if suffix and not base.endswith(suffix) else base
            if cand and cand not in seen:
                seen.add(cand)
                variants.append(cand)
    return variants


def find_static_audio(text: str, lang: str = 'en') -> Optional[Tuple[Path, str]]:
    """Find a pre-generated static audio file using exact digest, normalized index, and surface variants."""
    clean, norm_lang, digest = phrase_digest(text, lang)
    if not clean:
        return None

    # 1. Exact digest match (fastest path)
    exact = _find_static_file_by_digest(norm_lang, digest)
    if exact:
        return exact

    # 2. Canonical normalized phrase index (handles case, punctuation, ё↔е, рахмат↔ыракмат)
    nkey = normalize_lookup_key(clean, norm_lang)
    if nkey:
        indexed = _get_normalized_static_index().get((norm_lang, nkey))
        if indexed and indexed[0].exists() and indexed[0].stat().st_size >= 100:
            return indexed

    # 3. Direct variant hash probe (catches static files added outside banks/guides)
    for variant in _candidate_text_variants(clean, norm_lang):
        _, _, v_digest = phrase_digest(variant, norm_lang)
        found = _find_static_file_by_digest(norm_lang, v_digest)
        if found:
            return found

    return None


def _find_native_clip(clean: str, norm_lang: str, digest: str) -> Optional[Tuple[bytes, str]]:
    from .models import NativeAudioClip

    clip = NativeAudioClip.objects.filter(phrase_hash=digest).first()
    if clip and clip.audio_data:
        return bytes(clip.audio_data), clip.content_type or 'audio/webm'

    target_key = normalize_lookup_key(clean, norm_lang)
    if not target_key:
        return None

    for candidate in NativeAudioClip.objects.filter(lang=norm_lang).only('id', 'phrase_text', 'content_type'):
        if normalize_lookup_key(candidate.phrase_text, norm_lang) == target_key:
            full_clip = NativeAudioClip.objects.filter(pk=candidate.pk).first()
            if full_clip and full_clip.audio_data:
                return bytes(full_clip.audio_data), full_clip.content_type or 'audio/webm'
    return None


def _load_ky_model():
    global _KY_MODEL, _KY_TOKENIZER
    if _KY_MODEL is not None:
        return _KY_MODEL, _KY_TOKENIZER
    with _KY_MODEL_LOCK:
        if _KY_MODEL is None:
            from huggingface_hub import hf_hub_download
            from safetensors.torch import load_file
            from transformers import AutoTokenizer, VitsModel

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
    try:
        import numpy as np
        import scipy.io.wavfile as wavfile
        import torch
    except ImportError as exc:
        raise TTSUnavailableError(f'Kyrgyz neural TTS dependencies missing: {exc}') from exc

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with _KY_SYNTH_LOCK:
        if out_path.exists() and out_path.stat().st_size >= 100:
            return
        tmp_path = out_path.with_name(f'{out_path.stem}_{uuid.uuid4().hex[:8]}.tmp.wav')
        try:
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
            wavfile.write(str(tmp_path), sr, pcm16)
            if not tmp_path.exists() or tmp_path.stat().st_size < 100:
                raise TTSUnavailableError('Kyrgyz TTS produced empty audio')
            tmp_path.replace(out_path)
        except TTSUnavailableError:
            raise
        except Exception as exc:
            raise TTSUnavailableError(f'Kyrgyz neural TTS unavailable: {exc}') from exc
        finally:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)


def _synth_english_mp3(text: str, out_path: Path) -> None:
    try:
        import edge_tts
    except ImportError as exc:
        raise TTSUnavailableError(f'edge-tts not installed: {exc}') from exc

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_name(f'{out_path.stem}_{uuid.uuid4().hex[:8]}.tmp.mp3')

    async def _run():
        communicate = edge_tts.Communicate(text=text, voice='en-US-AndrewNeural', rate='-5%')
        await communicate.save(str(tmp_path))

    loop = asyncio.new_event_loop()
    try:
        loop.run_until_complete(_run())
        if not tmp_path.exists() or tmp_path.stat().st_size < 100:
            raise TTSUnavailableError('English TTS produced empty audio')
        tmp_path.replace(out_path)
    except TTSUnavailableError:
        raise
    except Exception as exc:
        raise TTSUnavailableError(f'English TTS unavailable: {exc}') from exc
    finally:
        loop.close()
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def resolve_audio(text: str, lang: str = 'en') -> Tuple[Optional[bytes], Optional[Path], str]:
    """Return (raw_bytes_or_none, file_path_or_none, content_type).

    Raises ValueError for empty text and TTSUnavailableError when no audio source is available.
    """
    clean, norm_lang, digest = phrase_digest(text, lang)
    if not clean:
        raise ValueError('Пустой текст для озвучки')

    # 1. Native human recording in DB (/duo-studio)
    native = _find_native_clip(clean, norm_lang, digest)
    if native:
        raw_bytes, ctype = native
        return raw_bytes, None, ctype

    # 2. Pre-generated lightweight static audio committed in apps/duolingo/static_audio/
    static_match = find_static_audio(clean, norm_lang)
    if static_match:
        static_path, ctype = static_match
        return None, static_path, ctype

    # 3. Cached live synthesis file if already generated previously
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    if norm_lang == 'ky':
        out_path = CACHE_DIR / f'ky_v3_{digest}.wav'
        if out_path.exists() and out_path.stat().st_size >= 100:
            return None, out_path, 'audio/wav'
    else:
        out_path = CACHE_DIR / f'en_{digest}.mp3'
        if out_path.exists() and out_path.stat().st_size >= 100:
            return None, out_path, 'audio/mpeg'

    if os.environ.get('DUO_DISABLE_LIVE_TTS', '').strip().lower() in ('1', 'true', 'yes'):
        raise TTSUnavailableError('Server live TTS disabled; use browser TTS fallback')

    # 4. Local dev live synthesis fallback (gracefully degrades via TTSUnavailableError)
    if norm_lang == 'ky':
        _synth_kyrgyz_wav(clean, out_path)
        return None, out_path, 'audio/wav'

    _synth_english_mp3(clean, out_path)
    return None, out_path, 'audio/mpeg'
