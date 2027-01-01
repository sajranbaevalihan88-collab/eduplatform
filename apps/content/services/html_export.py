"""Standalone offline HTML exporter for EduPlatform presentations.

Generates a single self-contained `.html` file with:
- Zero external CDN/network dependencies (100% inline CSS + JS, system font stack).
- Embedded base64 data URIs for internal presentation images (MediaBlob / MEDIA_ROOT)
  with per-image and total size caps so presentations open completely offline.
- Faithful rendering of backgrounds (solid, gradient, image), rich text (paragraphs/runs),
  24 PowerPoint vector shapes (+ custom SVG paths), tables (6 themes, colspan/rowspan),
  SVG charts (bar, hbar, line, area, pie, donut), video link cards, and speaker notes.
- Minimalist theater player: keyboard navigation (←/→/Space/Home/End/F/G/N), mobile swipe,
  slide counter (`3 / 12`), progress bar, slide overview grid, fullscreen, and `@media print`
  (1 slide per landscape page).
- Strict XSS protection: HTML-escaping of every text field and allowlist sanitization of
  CSS values, SVG paths, and URLs.
"""

from __future__ import annotations

import base64
import html
import io
import math
import re
from pathlib import Path
from typing import Any

from django.conf import settings
from PIL import Image

MAX_SINGLE_IMAGE_BYTES = 2_500_000
MAX_TOTAL_IMAGE_BYTES = 18_000_000
RECOMPRESS_THRESHOLD_BYTES = 900_000

TABLE_THEMES: dict[str, dict[str, str]] = {
    'blue': {
        'headerBg': '#2563eb',
        'headerText': '#ffffff',
        'zebraBg': '#eff6ff',
        'cellBg': '#ffffff',
        'border': '#cbd5e1',
        'text': '#0f172a',
    },
    'powerpoint': {
        'headerBg': '#b7472a',
        'headerText': '#ffffff',
        'zebraBg': '#fff7ed',
        'cellBg': '#ffffff',
        'border': '#fed7aa',
        'text': '#1e293b',
    },
    'emerald': {
        'headerBg': '#059669',
        'headerText': '#ffffff',
        'zebraBg': '#ecfdf5',
        'cellBg': '#ffffff',
        'border': '#a7f3d0',
        'text': '#0f172a',
    },
    'violet': {
        'headerBg': '#4f46e5',
        'headerText': '#ffffff',
        'zebraBg': '#eef2ff',
        'cellBg': '#ffffff',
        'border': '#c7d2fe',
        'text': '#0f172a',
    },
    'slate': {
        'headerBg': '#1e293b',
        'headerText': '#f8fafc',
        'zebraBg': '#f1f5f9',
        'cellBg': '#ffffff',
        'border': '#cbd5e1',
        'text': '#0f172a',
    },
    'minimal': {
        'headerBg': '#f1f5f9',
        'headerText': '#0f172a',
        'zebraBg': '#f8fafc',
        'cellBg': '#ffffff',
        'border': '#cbd5e1',
        'text': '#1e293b',
    },
}

CHART_PALETTES: dict[str, list[str]] = {
    'corporate': ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6'],
    'vibrant': ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#6366f1', '#d946ef'],
    'emerald': ['#059669', '#10b981', '#34d399', '#0d9488', '#06b6d4', '#0284c7', '#2563eb'],
    'warm': ['#b7472a', '#ea580c', '#f59e0b', '#eab308', '#e11d48', '#db2777', '#9333ea'],
    'pastel': ['#60a5fa', '#a78bfa', '#f472b6', '#fbbf24', '#34d399', '#fb923c', '#38bdf8'],
    'mono': ['#0f172a', '#334155', '#475569', '#64748b', '#94a3b8', '#2563eb', '#0284c7'],
}

SHAPE_PATHS: dict[str, str] = {
    'rect': 'M 2,2 H 98 V 98 H 2 Z',
    'rounded': 'M 14,2 H 86 Q 98,2 98,14 V 86 Q 98,98 86,98 H 14 Q 2,98 2,86 V 14 Q 2,2 14,2 Z',
    'circle': 'M 50,2 A 48,48 0 1,1 49.99,2 Z',
    'ellipse': 'M 50,2 A 48,48 0 1,1 49.99,2 Z',
    'triangle': 'M 50,4 L 97,96 L 3,96 Z',
    'rightTriangle': 'M 4,4 L 96,96 L 4,96 Z',
    'diamond': 'M 50,3 L 97,50 L 50,97 L 3,50 Z',
    'pentagon': 'M 50,3 L 97,38 L 79,96 L 21,96 L 3,38 Z',
    'hexagon': 'M 25,4 L 75,4 L 97,50 L 75,96 L 25,96 L 3,50 Z',
    'arrow': 'M 3,26 H 60 V 8 L 97,50 L 60,92 V 74 H 3 Z',
    'arrowLeft': 'M 97,26 H 40 V 8 L 3,50 L 40,92 V 74 H 97 Z',
    'arrowUp': 'M 26,97 V 40 H 8 L 50,3 L 92,40 H 74 V 97 Z',
    'arrowDown': 'M 26,3 V 60 H 8 L 50,97 L 92,60 H 74 V 3 Z',
    'arrowBoth': 'M 3,50 L 28,14 V 32 H 72 V 14 L 97,50 L 72,86 V 68 H 28 V 86 Z',
    'callout': 'M 10,4 H 90 Q 97,4 97,12 V 66 Q 97,74 90,74 H 42 L 22,95 L 25,74 H 10 Q 3,74 3,66 V 12 Q 3,4 10,4 Z',
    'chevron': 'M 3,10 H 74 L 97,50 L 74,90 H 3 L 26,50 Z',
    'parallelogram': 'M 20,5 H 97 L 80,95 H 3 Z',
    'trapezoid': 'M 20,5 H 80 L 97,95 H 3 Z',
    'star': 'M 50,3 L 62,36 L 97,37 L 69,58 L 79,94 L 50,73 L 21,94 L 31,58 L 3,37 L 38,36 Z',
    'heart': 'M 50,92 C 20,70 4,50 4,30 C 4,14 16,4 30,4 C 40,4 46,10 50,18 C 54,10 60,4 70,4 C 84,4 96,14 96,30 C 96,50 80,70 50,92 Z',
    'plus': 'M 35,4 H 65 V 35 H 96 V 65 H 65 V 96 H 35 V 65 H 4 V 35 H 35 Z',
    'badge': 'M 50,3 L 94,18 V 52 C 94,76 74,90 50,97 C 26,90 6,76 6,52 V 18 Z',
}

NAMED_COLORS: dict[str, str] = {
    'white': '#ffffff',
    'black': '#000000',
    'red': '#dc2626',
    'blue': '#2563eb',
    'green': '#16a34a',
    'yellow': '#eab308',
    'gray': '#64748b',
    'grey': '#64748b',
    'transparent': 'transparent',
    'none': 'none',
}

_COLOR_RE = re.compile(
    r'^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$'
)
_GRADIENT_SAFE_RE = re.compile(r'^(?:linear|radial)-gradient\([0-9a-zA-Z#%,.\-\s()]+\)$')
_SVG_PATH_CLEAN_RE = re.compile(r'[^0-9eE.,+\-\sMmLlHhVvCcSsQqTtAaZz]')
_FONT_CLEAN_RE = re.compile(r'[^a-zA-Zа-яА-ЯёЁқөүңҚӨҮҢ0-9 _\-]')
_ID_CLEAN_RE = re.compile(r'[^a-zA-Z0-9_\-]')


def _esc(val: Any) -> str:
    return html.escape(str(val or ''), quote=True)


def _num(val: Any, default: float, lo: float | None = None, hi: float | None = None) -> float:
    try:
        if val is None or val == '':
            n = float(default)
        else:
            n = float(val)
        if not math.isfinite(n):
            n = float(default)
    except Exception:
        n = float(default)
    if lo is not None:
        n = max(lo, n)
    if hi is not None:
        n = min(hi, n)
    return n


def _safe_color(val: Any, fallback: str = '#1e293b') -> str:
    s = str(val or '').strip()
    if not s:
        return fallback
    low = s.lower()
    if low in NAMED_COLORS:
        return NAMED_COLORS[low]
    if _COLOR_RE.match(s):
        return s
    return fallback


def _safe_gradient(val: Any) -> str:
    s = str(val or '').strip()
    if not s or len(s) > 1200:
        return ''
    low = s.lower()
    if 'url(' in low or 'expression' in low or 'javascript' in low or ';' in s or '<' in s or '>' in s:
        return ''
    if _GRADIENT_SAFE_RE.match(s):
        return s
    return ''


def _safe_align(val: Any, fallback: str = 'left') -> str:
    s = str(val or '').strip().lower()
    return s if s in ('left', 'center', 'right', 'justify') else fallback


def _safe_fit(val: Any) -> str:
    s = str(val or '').strip().lower()
    return s if s in ('contain', 'cover', 'fill', 'none') else 'contain'


def _safe_font(val: Any) -> str:
    cleaned = _FONT_CLEAN_RE.sub('', str(val or '')).strip()[:48]
    if not cleaned:
        return "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"
    return f"'{cleaned}', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"


def _safe_svg_path(val: Any) -> str:
    return _SVG_PATH_CLEAN_RE.sub('', str(val or ''))[:8000]


def _safe_id(val: Any, prefix: str = 'el') -> str:
    c = _ID_CLEAN_RE.sub('', str(val or ''))[:32]
    return f'{prefix}-{c}' if c else f'{prefix}-0'


def _safe_http_url(val: Any) -> str:
    s = str(val or '').strip()
    low = s.lower()
    if low.startswith(('http://', 'https://')) and not any(ch in s for ch in ('"', "'", '<', '>', '\n', '\r')):
        return s
    return ''


def _is_light_color(color: Any) -> bool:
    if not color or not isinstance(color, str):
        return True
    s = color.strip().lower()
    if s.startswith('#'):
        h = s[1:]
        if len(h) == 3:
            h = ''.join(ch * 2 for ch in h)
        if len(h) >= 6:
            try:
                r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
                return (0.299 * r + 0.587 * g + 0.114 * b) > 200
            except Exception:
                return False
    m = re.match(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)', s)
    if m:
        r, g, b = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return (0.299 * r + 0.587 * g + 0.114 * b) > 200
    return False


def _parse_css_linear_gradient(css: str) -> dict[str, Any] | None:
    m = re.match(r'^linear-gradient\(\s*(-?[\d.]+)deg\s*,(.+)\)\s*$', (css or '').strip())
    if not m:
        return None
    angle = _num(m.group(1), 135.0)
    parts = [p.strip() for p in re.split(r',(?![^(]*\))', m.group(2)) if p.strip()]
    stops: list[dict[str, Any]] = []
    for idx, p in enumerate(parts):
        cm = re.match(r'^(rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|[a-zA-Z]+)(?:\s+([\d.]+)%)?\s*$', p)
        if not cm:
            continue
        col = _safe_color(cm.group(1), '#3b82f6')
        op = 1.0
        rm = re.match(r'^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$', col)
        if rm:
            r = max(0, min(255, round(float(rm.group(1)))))
            g = max(0, min(255, round(float(rm.group(2)))))
            b = max(0, min(255, round(float(rm.group(3)))))
            col = f'#{r:02x}{g:02x}{b:02x}'
            if rm.group(4) is not None:
                op = _num(rm.group(4), 1.0, 0.0, 1.0)
        default_off = (idx / max(1, len(parts) - 1)) * 100.0
        off = _num(cm.group(2), default_off, 0.0, 100.0) if cm.group(2) is not None else default_off
        stops.append({'color': col, 'opacity': op, 'offset': off})
    if not stops:
        return None
    rad = math.radians(angle)
    dx, dy = math.sin(rad), -math.cos(rad)
    return {
        'x1': round(0.5 - dx / 2, 4),
        'y1': round(0.5 - dy / 2, 4),
        'x2': round(0.5 + dx / 2, 4),
        'y2': round(0.5 + dy / 2, 4),
        'stops': stops,
    }


class _ImageEmbedder:
    """Safely converts internal presentation images / raster data URIs into bounded base64 data URIs."""

    def __init__(self) -> None:
        self.total_bytes = 0
        self._cache: dict[str, str] = {}

    def embed(self, src: str) -> str:
        if not src or not isinstance(src, str):
            return ''
        s = src.strip()
        if s in self._cache:
            return self._cache[s]

        result = self._resolve_and_encode(s)
        self._cache[s] = result
        return result

    def _resolve_and_encode(self, s: str) -> str:
        low = s.lower()
        raw: bytes | None = None

        if low.startswith('data:image/'):
            # Strictly reject SVG data URIs (active script / XSS risk)
            if low.startswith('data:image/svg'):
                return ''
            try:
                header, payload = s.split(',', 1)
                if len(payload) > 4_000_000:
                    return ''
                if ';base64' in header.lower():
                    raw = base64.b64decode(payload, validate=False)
                else:
                    from urllib.parse import unquote_to_bytes
                    raw = unquote_to_bytes(payload)
            except Exception:
                return ''
        else:
            # Resolve ONLY safe internal presentation image paths (`pptx_images/`).
            # Strictly blocks path traversal, private payment receipts, uploads, achievements, and external SSRF.
            rel = None
            if '/media/' in s:
                rel = s.split('/media/', 1)[1].split('?', 1)[0].split('#', 1)[0]
            elif not low.startswith(('http://', 'https://', 'javascript:', 'file:', 'data:', 'vbscript:')):
                rel = s.split('?', 1)[0].split('#', 1)[0]

            if not rel:
                return ''
            rel = rel.replace('\\', '/').lstrip('/')
            if not rel or '..' in rel.split('/') or ':' in rel or not rel.startswith('pptx_images/'):
                return ''
            if rel.lower().endswith('.svg'):
                return ''

            media_root = Path(str(getattr(settings, 'MEDIA_ROOT', 'media'))).resolve()
            allowed_dir = (media_root / 'pptx_images').resolve()
            target = (media_root / rel).resolve()
            try:
                target.relative_to(allowed_dir)
            except ValueError:
                return ''

            if target.is_file():
                try:
                    if target.stat().st_size <= MAX_SINGLE_IMAGE_BYTES * 2:
                        raw = target.read_bytes()
                except Exception:
                    raw = None

            if raw is None:
                try:
                    from apps.content.models import MediaBlob
                    blob = MediaBlob.objects.filter(key=rel).first()
                    if blob and blob.data and len(blob.data) <= MAX_SINGLE_IMAGE_BYTES * 2:
                        raw = bytes(blob.data)
                except Exception:
                    raw = None

        if not raw:
            return ''

        normalized = self._normalize_image(raw)
        if not normalized:
            return ''
        img_bytes, mime = normalized

        if len(img_bytes) > MAX_SINGLE_IMAGE_BYTES:
            return ''
        if self.total_bytes + len(img_bytes) > MAX_TOTAL_IMAGE_BYTES:
            return ''

        self.total_bytes += len(img_bytes)
        b64 = base64.b64encode(img_bytes).decode('ascii')
        return f'data:{mime};base64,{b64}'

    def _normalize_image(self, raw: bytes) -> tuple[bytes, str] | None:
        try:
            with Image.open(io.BytesIO(raw)) as im:
                fmt = (im.format or '').upper()
                mime_map = {
                    'PNG': 'image/png',
                    'JPEG': 'image/jpeg',
                    'JPG': 'image/jpeg',
                    'GIF': 'image/gif',
                    'WEBP': 'image/webp',
                }
                if fmt in mime_map and len(raw) <= RECOMPRESS_THRESHOLD_BYTES:
                    return raw, mime_map[fmt]

                # Compress oversized images gently for fast mobile offline viewing
                im.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                out = io.BytesIO()
                if im.mode in ('RGBA', 'LA', 'P') and fmt != 'JPEG':
                    im.convert('RGBA').save(out, format='PNG', optimize=True)
                    return out.getvalue(), 'image/png'
                im.convert('RGB').save(out, format='JPEG', quality=82, optimize=True)
                return out.getvalue(), 'image/jpeg'
        except Exception:
            return None


def _slide_bg_css(sdata: dict[str, Any], embedder: _ImageEmbedder) -> tuple[str, str]:
    """Return (inline style string, logical background string for contrast detection)."""
    bg_type = str(sdata.get('backgroundType') or sdata.get('background_type') or 'solid').lower()
    grad = _safe_gradient(sdata.get('gradient') or '')
    bg_img_raw = str(sdata.get('bgImage') or sdata.get('bg_image') or '').strip()
    bg_raw = str(sdata.get('background') or '#ffffff').strip()

    bg_color = _safe_color(bg_raw, '#ffffff')
    bg_grad_from_val = _safe_gradient(bg_raw)

    # Check image background
    img_src = ''
    if bg_type == 'image' and bg_img_raw:
        img_src = bg_img_raw
    elif bg_type != 'solid' and bg_img_raw.startswith(('data:image/', '/media/')):
        img_src = bg_img_raw
    elif bg_raw.startswith('url('):
        m = re.match(r'^url\(["\']?([^"\')]+)["\']?\)$', bg_raw)
        if m:
            img_src = m.group(1)

    if img_src:
        data_uri = embedder.embed(img_src)
        if data_uri:
            return (
                f'background-color:{bg_color};background-image:url("{data_uri}");'
                'background-size:cover;background-position:center;',
                bg_color,
            )

    if bg_type == 'gradient' and grad:
        return f'background:{grad};', grad
    if bg_type != 'solid' and grad:
        return f'background:{grad};', grad
    if bg_grad_from_val:
        return f'background:{bg_grad_from_val};', bg_grad_from_val
    return f'background:{bg_color};', bg_color


def _render_text_inner(block: dict[str, Any], slide_bg: str) -> str:
    st = block.get('style') or {}
    slide_light = _is_light_color(slide_bg)
    own_bg = _safe_color(st.get('background') or st.get('bg'), '')
    has_own_bg = own_bg not in ('', 'none', 'transparent')
    highlight = bool(st.get('highlight'))
    highlight_col = _safe_color(st.get('highlightColor'), '#fef08a')

    raw_col = _safe_color(st.get('color'), '')
    base_col = raw_col or ('#1e293b' if slide_light else '#ffffff')
    if _is_light_color(base_col) and slide_light and not has_own_bg and not highlight:
        base_col = '#1e293b'

    font_size = _num(st.get('fontSize'), 20.0, 8.0, 140.0)
    font_family = _safe_font(st.get('fontFamily'))
    line_height = _num(st.get('lineHeight'), 1.25, 0.8, 3.0)
    align = _safe_align(st.get('align'), 'left')
    bold = bool(st.get('bold'))
    italic = bool(st.get('italic'))
    underline = bool(st.get('underline'))

    wrap_styles = [
        f'font-size:{font_size:g}px',
        f'font-family:{font_family}',
        f'line-height:{line_height:g}',
        f'color:{base_col}',
        f'text-align:{align}',
        f'font-weight:{"700" if bold else "400"}',
        f'font-style:{"italic" if italic else "normal"}',
        f'text-decoration:{"underline" if underline else "none"}',
        'white-space:pre-wrap',
        'word-break:break-word',
        'width:100%',
    ]
    if highlight and not has_own_bg:
        wrap_styles.append(f'background:{highlight_col}')
        wrap_styles.append('padding:2px 6px')
        wrap_styles.append('border-radius:4px')

    paragraphs = block.get('paragraphs') or st.get('paragraphs')
    if isinstance(paragraphs, list) and paragraphs:
        p_parts: list[str] = []
        for p in paragraphs:
            if not isinstance(p, dict):
                continue
            p_align = _safe_align(p.get('align') or align, align)
            level = int(_num(p.get('level'), 0, 0, 6))
            is_bullet = level > 0 or bool(st.get('bullet'))
            p_lh = _num(p.get('lineHeight'), line_height, 0.8, 3.0) if p.get('lineHeight') else line_height
            p_style = (
                f'text-align:{p_align};margin-bottom:0.15em;line-height:{p_lh:g};'
                f'position:relative;{"margin-left:1.1em;" if is_bullet else ""}'
            )
            bullet_html = (
                '<span style="position:absolute;left:-1em;color:#e11d48;font-weight:700">&#8226;</span>'
                if is_bullet
                else ''
            )
            runs = p.get('runs') if isinstance(p.get('runs'), list) else None
            if runs is not None:
                run_parts: list[str] = []
                for r in runs:
                    if not isinstance(r, dict):
                        continue
                    rst = r.get('style') or {}
                    r_styles: list[str] = []
                    if rst.get('fontSize'):
                        r_styles.append(f'font-size:{_num(rst.get("fontSize"), font_size, 8.0, 140.0):g}px')
                    if rst.get('fontFamily'):
                        r_styles.append(f'font-family:{_safe_font(rst.get("fontFamily"))}')
                    if 'bold' in rst:
                        r_styles.append(f'font-weight:{"700" if rst.get("bold") else "400"}')
                    if 'italic' in rst:
                        r_styles.append(f'font-style:{"italic" if rst.get("italic") else "normal"}')
                    if 'underline' in rst:
                        r_styles.append(f'text-decoration:{"underline" if rst.get("underline") else "none"}')
                    r_col = _safe_color(rst.get('color'), '')
                    if r_col:
                        if _is_light_color(r_col) and slide_light and not has_own_bg and not rst.get('highlight'):
                            r_col = '#1e293b'
                        r_styles.append(f'color:{r_col}')
                    if rst.get('highlight'):
                        r_styles.append(f'background:{_safe_color(rst.get("highlightColor"), "#fef08a")}')
                        r_styles.append('padding:1px 4px;border-radius:3px')
                    r_text = _esc(r.get('text') or '')
                    if r_styles:
                        run_parts.append(f'<span style="{";".join(r_styles)}">{r_text}</span>')
                    else:
                        run_parts.append(r_text)
                p_parts.append(f'<div style="{p_style}">{bullet_html}{"".join(run_parts)}</div>')
            else:
                p_parts.append(f'<div style="{p_style}">{bullet_html}{_esc(p.get("text") or "")}</div>')
        return f'<div style="{";".join(wrap_styles)}">{"".join(p_parts)}</div>'

    raw_text = str(block.get('content') or '')
    if st.get('bullet'):
        lines = raw_text.split('\n')
        body = ''.join(f'<div>&#8226; {_esc(ln)}</div>' for ln in lines)
    elif st.get('numbered'):
        lines = raw_text.split('\n')
        body = ''.join(f'<div>{idx + 1}. {_esc(ln)}</div>' for idx, ln in enumerate(lines))
    else:
        body = _esc(raw_text)
    return f'<div style="{";".join(wrap_styles)}">{body}</div>'


def _render_shape_inner(block: dict[str, Any], gid: str) -> str:
    st = block.get('style') or {}
    kind = str(block.get('shape') or st.get('preset') or st.get('shape') or 'rect')
    is_line = kind in ('line', 'lineArrow')
    raw_fill = str(st.get('fill') or st.get('bg') or st.get('background') or '#3b82f6').strip()
    if raw_fill.lower() in ('transparent', 'none'):
        raw_fill = 'none'

    grad = _parse_css_linear_gradient(raw_fill) if raw_fill.startswith('linear-gradient') else None
    grad_def = ''
    if grad:
        stops_svg = ''.join(
            f'<stop offset="{sp["offset"]:g}%" stop-color="{sp["color"]}" stop-opacity="{sp["opacity"]:g}"/>'
            for sp in grad['stops']
        )
        grad_def = (
            f'<defs><linearGradient id="{gid}" x1="{grad["x1"]}" y1="{grad["y1"]}" '
            f'x2="{grad["x2"]}" y2="{grad["y2"]}">{stops_svg}</linearGradient></defs>'
        )
        fill_val = f'url(#{gid})'
    else:
        fill_val = 'none' if raw_fill == 'none' else _safe_color(raw_fill, '#3b82f6')

    stroke_raw = st.get('stroke') or st.get('borderColor')
    if stroke_raw in ('transparent', 'none'):
        stroke_val = 'none'
    else:
        stroke_val = _safe_color(stroke_raw, '#1d4ed8')

    sw = _num(st.get('strokeWidth'), 3.0 if is_line else 2.0, 0.0, 30.0)
    dash = str(st.get('dash') or 'solid').lower()
    dash_attr = ' stroke-dasharray="2 4"' if dash == 'dotted' else (' stroke-dasharray="8 5"' if dash == 'dashed' else '')

    if st.get('svgPath'):
        svg_w = _num(st.get('svgW'), 10000.0, 1.0, 1_000_000.0)
        svg_h = _num(st.get('svgH'), 10000.0, 1.0, 1_000_000.0)
        svg_html = (
            f'<svg viewBox="0 0 {svg_w:g} {svg_h:g}" preserveAspectRatio="none" '
            'style="width:100%;height:100%;display:block;overflow:visible">'
            f'{grad_def}<path d="{_safe_svg_path(st.get("svgPath"))}" fill="{fill_val}" '
            f'stroke="{stroke_val if sw > 0 else "none"}" stroke-width="{sw:g}"{dash_attr} '
            'stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>'
        )
    elif is_line:
        line_col = stroke_val if stroke_val != 'none' else (fill_val if fill_val != 'none' else '#2563eb')
        lw = max(2.0, sw)
        x2 = '86' if kind == 'lineArrow' else '96'
        arrow_poly = f'<polygon points="82,26 98,50 82,74" fill="{line_col}"/>' if kind == 'lineArrow' else ''
        svg_html = (
            '<svg viewBox="0 0 100 100" preserveAspectRatio="none" '
            'style="width:100%;height:100%;display:block;overflow:visible">'
            f'{grad_def}<line x1="4" y1="50" x2="{x2}" y2="50" stroke="{line_col}" '
            f'stroke-width="{lw:g}"{dash_attr} stroke-linecap="round" vector-effect="non-scaling-stroke"/>'
            f'{arrow_poly}</svg>'
        )
    else:
        path_d = SHAPE_PATHS.get(kind, SHAPE_PATHS['rect'])
        svg_html = (
            '<svg viewBox="0 0 100 100" preserveAspectRatio="none" '
            'style="width:100%;height:100%;display:block;overflow:visible">'
            f'{grad_def}<path d="{path_d}" fill="{fill_val}" '
            f'stroke="{stroke_val if sw > 0 else "none"}" stroke-width="{sw:g}"{dash_attr} '
            'stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>'
        )

    label_html = ''
    content_txt = str(block.get('content') or '').strip()
    if not is_line and content_txt:
        tcol = _safe_color(st.get('textColor') or st.get('color'), '#ffffff')
        tsize = _num(st.get('textSize') or st.get('fontSize'), 16.0, 8.0, 120.0)
        tbold = '700' if st.get('textBold') is not False else '400'
        talign = _safe_align(st.get('textAlign'), 'center')
        label_html = (
            f'<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;'
            f'padding:8px;color:{tcol};font-size:{tsize:g}px;font-weight:{tbold};text-align:{talign};'
            f'white-space:pre-wrap;word-break:break-word;line-height:1.25">{_esc(content_txt)}</div>'
        )

    shadow_css = 'filter:drop-shadow(0 8px 18px rgba(15,23,42,0.2));' if st.get('shadow') else ''
    return f'<div style="position:relative;width:100%;height:100%;{shadow_css}">{svg_html}{label_html}</div>'


def _render_table_inner(block: dict[str, Any]) -> str:
    tbl = block.get('table') or {}
    cells_raw = tbl.get('cells') if isinstance(tbl.get('cells'), list) else []
    rows = int(_num(tbl.get('rows'), len(cells_raw) or 3, 1, 50))
    cols = int(_num(tbl.get('cols'), len(cells_raw[0]) if cells_raw and isinstance(cells_raw[0], list) else 3, 1, 30))
    theme = TABLE_THEMES.get(str(tbl.get('theme') or 'blue'), TABLE_THEMES['blue'])
    header_row = tbl.get('headerRow') is not False
    striped = tbl.get('striped') is not False
    fs = _num(tbl.get('fontSize'), 13.0, 8.0, 48.0)
    default_align = _safe_align(tbl.get('align'), 'left')

    col_widths = tbl.get('colWidths')
    colgroup = ''
    if isinstance(col_widths, list) and len(col_widths) == cols:
        total_w = sum(_num(w, 100.0 / cols, 1.0, 100.0) for w in col_widths) or 100.0
        colgroup = '<colgroup>' + ''.join(
            f'<col style="width:{(_num(w, 100.0 / cols, 1.0, 100.0) / total_w) * 100.0:.2f}%">'
            for w in col_widths
        ) + '</colgroup>'

    tr_parts: list[str] = []
    for r_idx in range(rows):
        row_arr = cells_raw[r_idx] if r_idx < len(cells_raw) and isinstance(cells_raw[r_idx], list) else []
        is_hdr = header_row and r_idx == 0
        td_parts: list[str] = []
        for c_idx in range(cols):
            cell_obj = row_arr[c_idx] if c_idx < len(row_arr) else {}
            if isinstance(cell_obj, dict):
                if cell_obj.get('merged'):
                    continue
                txt = str(cell_obj.get('text') or '')
                cst = cell_obj.get('style') or {}
                cspan = int(_num(cell_obj.get('colspan'), 1, 1, 30))
                rspan = int(_num(cell_obj.get('rowspan'), 1, 1, 50))
            else:
                txt = str(cell_obj or '')
                cst = {}
                cspan = 1
                rspan = 1
            bg = _safe_color(
                cst.get('background') or cst.get('bg'),
                theme['headerBg'] if is_hdr else (theme['zebraBg'] if striped and r_idx % 2 == 0 else theme['cellBg']),
            )
            fg = _safe_color(cst.get('color'), theme['headerText'] if is_hdr else theme['text'])
            bold = bool(cst.get('bold')) if 'bold' in cst else is_hdr
            italic = bool(cst.get('italic'))
            align = _safe_align(cst.get('align') or default_align, default_align)
            tag = 'th' if is_hdr else 'td'
            td_parts.append(
                f'<{tag} colspan="{cspan}" rowspan="{rspan}" '
                f'style="background:{bg};color:{fg};border:1px solid {theme["border"]};'
                f'padding:6px 8px;font-weight:{"700" if bold else "400"};'
                f'font-style:{"italic" if italic else "normal"};text-align:{align};'
                f'font-size:{fs:g}px;vertical-align:middle;white-space:pre-wrap;word-break:break-word">'
                f'{_esc(txt)}</{tag}>'
            )
        tr_parts.append(f'<tr>{"".join(td_parts)}</tr>')

    shadow = 'box-shadow:0 8px 22px rgba(15,23,42,0.14);' if (block.get('style') or {}).get('shadow') else ''
    return (
        f'<div style="width:100%;height:100%;overflow:hidden;border-radius:8px;'
        f'border:1.5px solid {theme["border"]};background:#ffffff;{shadow}">'
        f'<table style="width:100%;height:100%;border-collapse:collapse;table-layout:fixed">'
        f'{colgroup}<tbody>{"".join(tr_parts)}</tbody></table></div>'
    )


def _polar(cx: float, cy: float, r: float, angle_deg: float) -> tuple[float, float]:
    rad = math.radians(angle_deg - 90.0)
    return cx + r * math.cos(rad), cy + r * math.sin(rad)


def _arc_slice_path(
    cx: float, cy: float, r_outer: float, r_inner: float, start_angle: float, end_angle: float
) -> str:
    sweep = end_angle - start_angle
    if sweep >= 359.99:
        p1x, p1y = _polar(cx, cy, r_outer, 0)
        p2x, p2y = _polar(cx, cy, r_outer, 180)
        if r_inner <= 0:
            return (
                f'M {p1x:.2f} {p1y:.2f} A {r_outer} {r_outer} 0 1 1 {p2x:.2f} {p2y:.2f} '
                f'A {r_outer} {r_outer} 0 1 1 {p1x:.2f} {p1y:.2f} Z'
            )
        i1x, i1y = _polar(cx, cy, r_inner, 0)
        i2x, i2y = _polar(cx, cy, r_inner, 180)
        return (
            f'M {p1x:.2f} {p1y:.2f} A {r_outer} {r_outer} 0 1 1 {p2x:.2f} {p2y:.2f} '
            f'A {r_outer} {r_outer} 0 1 1 {p1x:.2f} {p1y:.2f} Z '
            f'M {i1x:.2f} {i1y:.2f} A {r_inner} {r_inner} 0 1 0 {i2x:.2f} {i2y:.2f} '
            f'A {r_inner} {r_inner} 0 1 0 {i1x:.2f} {i1y:.2f} Z'
        )
    large = 1 if sweep > 180 else 0
    osx, osy = _polar(cx, cy, r_outer, start_angle)
    oex, oey = _polar(cx, cy, r_outer, end_angle)
    if r_inner <= 0:
        return f'M {cx:.2f} {cy:.2f} L {osx:.2f} {osy:.2f} A {r_outer} {r_outer} 0 {large} 1 {oex:.2f} {oey:.2f} Z'
    isx, isy = _polar(cx, cy, r_inner, end_angle)
    iex, iey = _polar(cx, cy, r_inner, start_angle)
    return (
        f'M {osx:.2f} {osy:.2f} A {r_outer} {r_outer} 0 {large} 1 {oex:.2f} {oey:.2f} '
        f'L {isx:.2f} {isy:.2f} A {r_inner} {r_inner} 0 {large} 0 {iex:.2f} {iey:.2f} Z'
    )


def _render_chart_inner(block: dict[str, Any]) -> str:
    st = block.get('style') or {}
    cd = block.get('chartData') or {}
    chart_type = str(st.get('chartType') or cd.get('chartType') or 'bar').lower()
    raw_vals = cd.get('values') if isinstance(cd.get('values'), list) and cd.get('values') else [68, 82, 75, 94]
    values = [_num(v, 0.0) for v in raw_vals[:24]]
    raw_labels = cd.get('labels') if isinstance(cd.get('labels'), list) else []
    labels = [str(raw_labels[i]) if i < len(raw_labels) else f'Пункт {i + 1}' for i in range(len(values))]
    pal = CHART_PALETTES.get(str(cd.get('palette') or 'corporate'), CHART_PALETTES['corporate'])
    custom_cols = cd.get('colors') if isinstance(cd.get('colors'), list) else []
    colors = [
        _safe_color(custom_cols[i] if i < len(custom_cols) and custom_cols[i] else pal[i % len(pal)], '#2563eb')
        for i in range(len(values))
    ]
    show_values = cd.get('showValues') is not False
    show_legend = cd.get('showLegend') is not False
    bg = _safe_color(cd.get('bg'), '#ffffff')
    title = str(cd.get('title') or '').strip()

    max_val = max([max(0.0, v) for v in values] + [1.0])
    total = sum(max(0.0, v) for v in values) or 1.0

    svg_body = ''
    if chart_type in ('pie', 'donut'):
        cx = 132.0 if show_legend else 220.0
        cy, r_o = 122.0, 92.0
        r_i = 52.0 if chart_type == 'donut' else 0.0
        ang = 0.0
        slices_svg: list[str] = []
        legend_svg: list[str] = []
        for i, v in enumerate(values):
            sv = max(0.0, v)
            deg = (sv / total) * 360.0
            d = _arc_slice_path(cx, cy, r_o, r_i, ang, ang + deg)
            mid = ang + deg / 2.0
            ang += deg
            pct = round((sv / total) * 100)
            slices_svg.append(f'<path d="{d}" fill="{colors[i]}" stroke="#ffffff" stroke-width="2"/>')
            if show_values and pct >= 6:
                lr = (r_o + r_i) / 2.0 if chart_type == 'donut' else r_o * 0.64
                lx, ly = _polar(cx, cy, lr, mid)
                slices_svg.append(
                    f'<text x="{lx:.1f}" y="{ly + 4:.1f}" text-anchor="middle" '
                    f'font-size="11" font-weight="700" fill="#ffffff">{pct}%</text>'
                )
            if show_legend and i < 8:
                short_lbl = labels[i][:13] + ('…' if len(labels[i]) > 13 else '')
                legend_svg.append(
                    f'<g transform="translate(0,{i * 25})">'
                    f'<rect width="12" height="12" rx="3" fill="{colors[i]}"/>'
                    f'<text x="18" y="10" font-size="11" font-weight="600" fill="#1e293b">{_esc(short_lbl)}</text>'
                    f'<text x="174" y="10" text-anchor="end" font-size="11" font-weight="700" fill="#475569">{sv:g} ({pct}%)</text>'
                    '</g>'
                )
        donut_total = (
            f'<text x="{cx:.1f}" y="{cy - 2:.1f}" text-anchor="middle" font-size="11" fill="#64748b" font-weight="600">Всего</text>'
            f'<text x="{cx:.1f}" y="{cy + 16:.1f}" text-anchor="middle" font-size="17" fill="#0f172a" font-weight="800">{total:g}</text>'
            if chart_type == 'donut'
            else ''
        )
        leg_block = f'<g transform="translate(254,24)">{"".join(legend_svg)}</g>' if show_legend else ''
        svg_body = f'{"".join(slices_svg)}{donut_total}{leg_block}'
    elif chart_type == 'hbar':
        pad_l, pad_r, pad_t, pad_b = 96.0, 44.0, 16.0, 22.0
        pw, ph = 440.0 - pad_l - pad_r, 240.0 - pad_t - pad_b
        rh = ph / max(1, len(values))
        bh = min(28.0, rh * 0.62)
        elems: list[str] = []
        for i, v in enumerate(values):
            sv = max(0.0, v)
            bw = max(3.0, (sv / max_val) * pw)
            y = pad_t + i * rh + (rh - bh) / 2.0
            lbl = labels[i][:12] + ('…' if len(labels[i]) > 12 else '')
            elems.append(
                f'<text x="{pad_l - 8:.1f}" y="{y + bh / 2 + 4:.1f}" text-anchor="end" font-size="11" font-weight="600" fill="#334155">{_esc(lbl)}</text>'
                f'<rect x="{pad_l:.1f}" y="{y:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="4" fill="{colors[i]}"/>'
            )
            if show_values:
                elems.append(
                    f'<text x="{pad_l + bw + 6:.1f}" y="{y + bh / 2 + 4:.1f}" font-size="11" font-weight="700" fill="#0f172a">{sv:g}</text>'
                )
        svg_body = ''.join(elems)
    elif chart_type in ('line', 'area'):
        pad_l, pad_r, pad_t, pad_b = 42.0, 20.0, 22.0, 34.0
        pw, ph = 440.0 - pad_l - pad_r, 240.0 - pad_t - pad_b
        pts = [
            (
                pad_l + (pw / 2.0 if len(values) == 1 else (i / (len(values) - 1)) * pw),
                pad_t + ph - (max(0.0, v) / max_val) * ph,
                v,
                labels[i],
            )
            for i, v in enumerate(values)
        ]
        col = colors[0] if colors else '#2563eb'
        poly = ' '.join(f'{x:.1f},{y:.1f}' for x, y, _, _ in pts)
        area_svg = ''
        if chart_type == 'area' and pts:
            area_d = (
                f'M {pts[0][0]:.1f} {pad_t + ph:.1f} '
                + ' '.join(f'L {x:.1f} {y:.1f}' for x, y, _, _ in pts)
                + f' L {pts[-1][0]:.1f} {pad_t + ph:.1f} Z'
            )
            area_svg = f'<path d="{area_d}" fill="{col}" fill-opacity="0.22"/>'
        dots = ''.join(
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" fill="#ffffff" stroke="{col}" stroke-width="2.6"/>'
            + (
                f'<text x="{x:.1f}" y="{y - 9:.1f}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">{v:g}</text>'
                if show_values
                else ''
            )
            + f'<text x="{x:.1f}" y="228" text-anchor="middle" font-size="10.5" font-weight="600" fill="#475569">{_esc(lbl[:10] + ("…" if len(lbl) > 10 else ""))}</text>'
            for x, y, v, lbl in pts
        )
        svg_body = (
            f'{area_svg}<polyline points="{poly}" fill="none" stroke="{col}" '
            f'stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>{dots}'
        )
    else:
        pad_l, pad_r, pad_t, pad_b = 42.0, 16.0, 22.0, 34.0
        pw, ph = 440.0 - pad_l - pad_r, 240.0 - pad_t - pad_b
        slot_w = pw / max(1, len(values))
        bw = min(48.0, slot_w * 0.58)
        bars: list[str] = []
        for i, v in enumerate(values):
            sv = max(0.0, v)
            bh = max(3.0, (sv / max_val) * ph)
            x = pad_l + i * slot_w + (slot_w - bw) / 2.0
            y = pad_t + ph - bh
            lbl = labels[i][:10] + ('…' if len(labels[i]) > 10 else '')
            bars.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="4" fill="{colors[i]}"/>')
            if show_values:
                bars.append(
                    f'<text x="{x + bw / 2:.1f}" y="{y - 6:.1f}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">{sv:g}</text>'
                )
            bars.append(
                f'<text x="{x + bw / 2:.1f}" y="228" text-anchor="middle" font-size="10.5" font-weight="600" fill="#475569">{_esc(lbl)}</text>'
            )
        svg_body = ''.join(bars)

    border_css = 'none' if bg == 'transparent' else '1px solid #e2e8f0'
    title_html = (
        f'<div style="text-align:center;font-weight:700;font-size:14px;color:#1e293b;margin-bottom:4px">{_esc(title)}</div>'
        if title
        else ''
    )
    return (
        f'<div style="width:100%;height:100%;background:{bg};border:{border_css};border-radius:10px;'
        f'padding:8px 10px;display:flex;flex-direction:column;overflow:hidden">{title_html}'
        f'<div style="flex:1;min-height:0"><svg viewBox="0 0 440 240" preserveAspectRatio="xMidYMid meet" '
        f'style="width:100%;height:100%;display:block">{svg_body}</svg></div></div>'
    )


def _render_block(
    block: dict[str, Any],
    slide_idx: int,
    block_idx: int,
    slide_bg: str,
    is_absolute: bool,
    embedder: _ImageEmbedder,
) -> str:
    btype = str(block.get('type') or 'text').lower()
    st = block.get('style') if isinstance(block.get('style'), dict) else {}

    x = _num(st.get('x'), 5.0, -20.0, 110.0)
    y = _num(st.get('y'), 5.0, -20.0, 110.0)
    w = _num(st.get('w'), 80.0, 1.0, 120.0)
    has_h = st.get('h') is not None
    h = _num(st.get('h'), 20.0, 1.0, 120.0)
    rot = _num(st.get('rotation'), 0.0, -360.0, 360.0)
    opacity = _num(st.get('opacity'), 1.0, 0.0, 1.0)
    z = int(_num(st.get('z') if st.get('z') is not None else st.get('zIndex'), block_idx, -100, 1000))

    if is_absolute:
        pos_parts = [
            'position:absolute',
            f'left:{x:g}%',
            f'top:{y:g}%',
            f'width:{w:g}%',
            f'height:{h:g}%' if has_h else 'height:auto',
            f'z-index:{z}',
            f'opacity:{opacity:g}',
        ]
        if rot:
            pos_parts.append(f'transform:rotate({rot:g}deg)')
        pos_css = ';'.join(pos_parts) + ';'
    else:
        pos_css = f'position:relative;width:90%;max-width:860px;opacity:{opacity:g};'

    if btype in ('text', 'icon'):
        va = str(st.get('verticalAlign') or 'top').lower()
        jc = 'center' if va == 'middle' else ('flex-end' if va == 'bottom' else 'flex-start')
        own_bg = _safe_color(st.get('background') or st.get('bg'), '')
        bg_css = f'background:{own_bg};' if own_bg and own_bg not in ('none', 'transparent') else ''
        pad_css = 'padding:6px 8px;' if bg_css else 'padding:2px 7px;'
        br = _num(st.get('borderRadius'), 6.0 if bg_css else 0.0, 0.0, 64.0)
        br_css = f'border-radius:{br:g}px;' if br > 0 else ''
        stroke = _safe_color(st.get('stroke') or st.get('borderColor'), '')
        sw = _num(st.get('strokeWidth') or st.get('borderWidth'), 0.0, 0.0, 20.0)
        dash = str(st.get('dash') or 'solid').lower()
        dash_css = dash if dash in ('solid', 'dashed', 'dotted') else 'solid'
        border_css = f'border:{sw:g}px {dash_css} {stroke};' if stroke and stroke not in ('none', 'transparent') and sw > 0 else ''
        shadow_css = 'box-shadow:0 4px 14px rgba(15,23,42,0.12);' if st.get('shadow') else ''
        inner = _render_text_inner(block, slide_bg)
        return (
            f'<div style="{pos_css}display:flex;flex-direction:column;justify-content:{jc};'
            f'{bg_css}{pad_css}{br_css}{border_css}{shadow_css}overflow:visible">{inner}</div>'
        )

    if btype == 'image':
        src = str(block.get('src') or block.get('content') or '')
        data_uri = embedder.embed(src)
        br = _num(st.get('borderRadius'), 4.0, 0.0, 100.0)
        shadow_css = 'box-shadow:0 8px 24px rgba(15,23,42,0.18);' if st.get('shadow') else ''
        fit = _safe_fit(st.get('objectFit'))
        size_extra = '' if is_absolute else 'max-height:320px;display:flex;justify-content:center;'
        if data_uri:
            return (
                f'<div style="{pos_css}{size_extra}overflow:hidden">'
                f'<img src="{data_uri}" alt="" style="width:100%;height:100%;object-fit:{fit};'
                f'border-radius:{br:g}px;{shadow_css}display:block"/></div>'
            )
        return (
            f'<div style="{pos_css}{size_extra}display:flex;align-items:center;justify-content:center;'
            f'background:rgba(148,163,184,0.15);border:1px dashed #94a3b8;border-radius:{br:g}px;'
            'color:#64748b;font-size:12px;text-align:center;padding:8px">Изображение недоступно офлайн</div>'
        )

    if btype == 'shape':
        gid = _safe_id(f'{slide_idx}-{block_idx}-{block.get("id", "")}', 'shp')
        extra_dim = '' if is_absolute else 'width:320px;height:140px;'
        return f'<div style="{pos_css}{extra_dim}overflow:visible">{_render_shape_inner(block, gid)}</div>'

    if btype == 'table':
        extra_dim = '' if is_absolute else 'min-height:140px;'
        return f'<div style="{pos_css}{extra_dim}overflow:hidden">{_render_table_inner(block)}</div>'

    if btype == 'chart':
        extra_dim = '' if is_absolute else 'height:260px;'
        return f'<div style="{pos_css}{extra_dim}overflow:hidden">{_render_chart_inner(block)}</div>'

    if btype == 'video':
        url = _safe_http_url(block.get('src') or block.get('content') or '')
        link_html = (
            f'<a href="{_esc(url)}" target="_blank" rel="noopener noreferrer" '
            'style="color:#7dd3fc;text-decoration:underline;word-break:break-all;font-size:12px;margin-top:6px">'
            f'{_esc(url)}</a>'
            if url
            else '<span style="color:#94a3b8;font-size:12px;margin-top:4px">Видео доступно при подключении к интернету</span>'
        )
        extra_dim = '' if is_absolute else 'min-height:120px;'
        return (
            f'<div style="{pos_css}{extra_dim}background:#0f172a;border:1px solid #334155;border-radius:12px;'
            'color:#f8fafc;display:flex;flex-direction:column;align-items:center;justify-content:center;'
            'padding:14px;text-align:center"><div style="font-size:20px;font-weight:700">&#9654; Видео</div>'
            f'{link_html}</div>'
        )

    # Unknown block fallback: escaped text only
    return f'<div style="{pos_css}font-size:18px;color:#1e293b">{_esc(block.get("content") or "")}</div>'


def _render_slide(sdata: dict[str, Any], slide_idx: int, total: int, embedder: _ImageEmbedder) -> tuple[str, str]:
    """Return (slide section HTML, escaped speaker notes string)."""
    w_raw = int(_num(sdata.get('width'), 0, 0, 100000))
    h_raw = int(_num(sdata.get('height'), 0, 0, 100000))
    logical_w = 960
    logical_h = max(360, min(960, round(960 * (h_raw / w_raw)))) if (w_raw > 0 and h_raw > 0) else 540

    bg_css, logical_bg = _slide_bg_css(sdata, embedder)
    content = sdata.get('content') if isinstance(sdata.get('content'), dict) else {}
    blocks = [b for b in (content.get('blocks') or []) if isinstance(b, dict)]

    is_absolute = any(
        isinstance(b.get('style'), dict) and (b['style'].get('x') is not None or b['style'].get('w') is not None)
        for b in blocks
    )

    def _block_z(pair: tuple[int, dict[str, Any]]) -> float:
        st = pair[1].get('style')
        if isinstance(st, dict):
            z_val = st.get('z') if st.get('z') is not None else st.get('zIndex')
            return _num(z_val, pair[0])
        return float(pair[0])

    ordered = sorted(enumerate(blocks), key=_block_z)
    rendered_blocks = [
        _render_block(blk, slide_idx, b_idx, logical_bg, is_absolute, embedder)
        for b_idx, blk in ordered
    ]

    if not rendered_blocks:
        inner_html = (
            '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;'
            'color:#94a3b8;font-size:20px;font-weight:600">Пустой слайд</div>'
        )
    elif is_absolute:
        inner_html = ''.join(rendered_blocks)
    else:
        inner_html = (
            '<div style="position:absolute;inset:0;padding:36px 48px;display:flex;flex-direction:column;'
            'align-items:center;justify-content:center;gap:16px;overflow:hidden">'
            f'{"".join(rendered_blocks)}</div>'
        )

    notes_raw = str(sdata.get('notes') or '').strip()
    active_cls = ' active' if slide_idx == 0 else ''
    notes_div = f'<div class="slide-notes-data" hidden>{_esc(notes_raw)}</div>' if notes_raw else ''
    section_html = (
        f'<section class="slide{active_cls}" data-index="{slide_idx}" data-w="{logical_w}" data-h="{logical_h}" '
        f'aria-label="Слайд {slide_idx + 1} из {total}">'
        f'<div class="slide-canvas" style="width:{logical_w}px;height:{logical_h}px;{bg_css}">'
        f'{inner_html}</div>'
        f'{notes_div}'
        '</section>'
    )
    return section_html, notes_raw


def build_slides_html(
    title: str,
    slides_data: list[dict[str, Any]],
    description: str = '',
    author: str = '',
) -> str:
    """Build a complete self-contained offline HTML presentation player."""
    safe_title = _esc((title or 'Презентация').strip() or 'Презентация')
    safe_desc = _esc((description or '').strip())
    safe_author = _esc((author or 'EduPlatform').strip())

    clean_slides = [s for s in (slides_data or []) if isinstance(s, dict)]
    if not clean_slides:
        clean_slides = [
            {
                'background': '#ffffff',
                'background_type': 'solid',
                'content': {
                    'blocks': [
                        {
                            'type': 'text',
                            'content': title or 'Презентация',
                            'style': {'x': 8, 'y': 35, 'w': 84, 'h': 25, 'fontSize': 40, 'bold': True, 'align': 'center'},
                        }
                    ]
                },
            }
        ]

    embedder = _ImageEmbedder()
    total = len(clean_slides)
    sections: list[str] = []
    has_any_notes = False

    for idx, sdata in enumerate(clean_slides):
        sec_html, notes_txt = _render_slide(sdata, idx, total, embedder)
        sections.append(sec_html)
        if notes_txt:
            has_any_notes = True

    notes_btn = (
        '<button type="button" id="btn-notes" class="tb-btn" title="Заметки докладчика (N)">Заметки</button>'
        if has_any_notes
        else ''
    )

    desc_meta = f'<meta name="description" content="{safe_desc}"/>' if safe_desc else ''
    return f"""<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
<meta name="generator" content="EduPlatform Offline HTML Exporter"/>
{desc_meta}
<title>{safe_title} — EduPlatform</title>
<style>
*,*::before,*::after{{box-sizing:border-box}}
html,body{{margin:0;padding:0;width:100%;height:100%;background:#0b1120;color:#f8fafc;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;overflow:hidden;-webkit-font-smoothing:antialiased}}
.deck-app{{display:flex;flex-direction:column;width:100%;height:100vh;height:100dvh;user-select:none}}
.topbar{{height:48px;padding:0 14px;background:rgba(15,23,42,0.92);border-bottom:1px solid rgba(148,163,184,0.16);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0;z-index:20}}
.tb-title{{font-size:14px;font-weight:700;color:#f1f5f9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}}
.tb-badge{{font-size:11px;font-weight:700;color:#34d399;background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.3);padding:2px 8px;border-radius:999px;white-space:nowrap;flex-shrink:0}}
.tb-left{{display:flex;align-items:center;gap:10px;min-width:0}}
.tb-actions{{display:flex;align-items:center;gap:6px;flex-shrink:0}}
.tb-btn{{background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:background .15s,border-color .15s}}
.tb-btn:hover{{background:#334155;border-color:#475569}}
.tb-btn.active-btn{{background:#4f46e5;border-color:#6366f1;color:#fff}}
.stage-wrap{{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;padding:14px;overflow:hidden;touch-action:pan-y}}
.slide{{display:none;position:relative;align-items:center;justify-content:center}}
.slide.active{{display:flex;animation:slideFade .2s ease-out}}
@keyframes slideFade{{from{{opacity:0;transform:translateY(4px)}}to{{opacity:1;transform:none}}}}
.slide-canvas{{position:relative;overflow:hidden;border-radius:10px;box-shadow:0 22px 60px rgba(0,0,0,0.55);transform-origin:center center;flex-shrink:0;background:#ffffff;color:#1e293b;user-select:text}}
.nav-arrow{{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:999px;background:rgba(15,23,42,0.72);color:#f8fafc;border:1px solid rgba(148,163,184,0.28);font-size:20px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:15;transition:background .15s,opacity .15s}}
.nav-arrow:hover:not(:disabled){{background:rgba(79,70,229,0.92);border-color:#818cf8}}
.nav-arrow:disabled{{opacity:.22;cursor:default}}
.nav-prev{{left:12px}}
.nav-next{{right:12px}}
.notes-drawer{{background:#0f172a;border-top:1px solid #334155;padding:10px 18px;max-height:24vh;overflow:auto;font-size:13px;line-height:1.5;color:#cbd5e1;white-space:pre-wrap;flex-shrink:0}}
.notes-drawer[hidden]{{display:none}}
.notes-label{{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#fbbf24;margin-bottom:4px}}
.footer{{height:48px;padding:0 14px;background:rgba(15,23,42,0.94);border-top:1px solid rgba(148,163,184,0.16);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-shrink:0;position:relative;z-index:20}}
.progress-track{{position:absolute;top:0;left:0;right:0;height:3px;background:rgba(148,163,184,0.18)}}
.progress-bar{{height:100%;background:linear-gradient(90deg,#6366f1,#38bdf8,#34d399);transition:width .22s ease;width:0%}}
.foot-nav{{display:flex;align-items:center;gap:8px}}
.counter{{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;color:#f1f5f9;min-width:60px;text-align:center}}
.kbd-hint{{font-size:11px;color:#94a3b8;white-space:nowrap}}
.overview-modal{{position:fixed;inset:0;background:rgba(2,6,23,0.92);z-index:50;display:flex;flex-direction:column;padding:18px;overflow:auto}}
.overview-modal[hidden]{{display:none}}
.overview-hdr{{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}}
.overview-grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px}}
.ov-card{{background:#1e293b;border:2px solid #334155;border-radius:10px;padding:10px;cursor:pointer;text-align:left;color:#e2e8f0;transition:border-color .15s,transform .15s}}
.ov-card:hover{{border-color:#818cf8;transform:translateY(-2px)}}
.ov-card.current{{border-color:#34d399}}
.ov-num{{font-size:12px;font-weight:700;color:#94a3b8;margin-bottom:4px}}
.ov-snip{{font-size:12px;color:#f1f5f9;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35}}
@media (max-width:640px){{
  .kbd-hint,.tb-badge{{display:none}}
  .nav-arrow{{width:36px;height:36px;font-size:16px}}
  .stage-wrap{{padding:6px}}
  .tb-btn{{padding:5px 8px;font-size:11px}}
}}
@media print{{
  @page{{size:landscape;margin:0}}
  html,body{{background:#ffffff!important;overflow:visible!important;height:auto!important;width:auto!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}}
  .topbar,.footer,.nav-arrow,.notes-drawer,.overview-modal{{display:none!important}}
  .deck-app,.stage-wrap{{display:block!important;height:auto!important;padding:0!important;overflow:visible!important}}
  .slide{{display:flex!important;align-items:center;justify-content:center;width:100vw;height:100vh;page-break-after:always;break-after:page;animation:none!important}}
  .slide:last-child{{page-break-after:auto;break-after:auto}}
  .slide-canvas{{box-shadow:none!important;border-radius:0!important;transform:none!important;width:100%!important;height:100%!important;max-width:100vw;max-height:100vh;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}}
}}
</style>
</head>
<body>
<div class="deck-app" id="deck-app">
  <header class="topbar">
    <div class="tb-left">
      <span class="tb-badge">OFFLINE</span>
      <div class="tb-title" title="{safe_title}">{safe_title}</div>
    </div>
    <div class="tb-actions">
      <button type="button" id="btn-grid" class="tb-btn" title="Все слайды (G)">Сетка</button>
      {notes_btn}
      <button type="button" id="btn-print" class="tb-btn" title="Печать / PDF (1 слайд на страницу)">Печать</button>
      <button type="button" id="btn-fs" class="tb-btn" title="Полный экран (F)">Экран</button>
    </div>
  </header>

  <main class="stage-wrap" id="stage">
    <button type="button" class="nav-arrow nav-prev" id="arrow-prev" aria-label="Предыдущий слайд">&#8249;</button>
    {''.join(sections)}
    <button type="button" class="nav-arrow nav-next" id="arrow-next" aria-label="Следующий слайд">&#8250;</button>
  </main>

  <aside class="notes-drawer" id="notes-drawer" hidden>
    <div class="notes-label">Заметки докладчика</div>
    <div id="notes-body"></div>
  </aside>

  <footer class="footer">
    <div class="progress-track"><div class="progress-bar" id="progress-bar"></div></div>
    <div class="foot-nav">
      <button type="button" id="btn-prev" class="tb-btn" aria-label="Назад">&#8592; Назад</button>
      <span class="counter" id="counter">1 / {total}</span>
      <button type="button" id="btn-next" class="tb-btn" aria-label="Вперёд">Вперёд &#8594;</button>
    </div>
    <div class="kbd-hint">&#8592; &#8594; Пробел · F экран · G сетка · {safe_author}</div>
  </footer>
</div>

<div class="overview-modal" id="overview-modal" hidden>
  <div class="overview-hdr">
    <strong style="font-size:15px">{safe_title} — Слайды ({total})</strong>
    <button type="button" id="btn-close-ov" class="tb-btn">Закрыть (Esc)</button>
  </div>
  <div class="overview-grid" id="overview-grid"></div>
</div>

<script>
(function(){{
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var total = slides.length;
  var current = 0;
  var stage = document.getElementById('stage');
  var counter = document.getElementById('counter');
  var progressBar = document.getElementById('progress-bar');
  var btnPrev = document.getElementById('btn-prev');
  var btnNext = document.getElementById('btn-next');
  var arrowPrev = document.getElementById('arrow-prev');
  var arrowNext = document.getElementById('arrow-next');
  var btnFs = document.getElementById('btn-fs');
  var btnPrint = document.getElementById('btn-print');
  var btnGrid = document.getElementById('btn-grid');
  var btnNotes = document.getElementById('btn-notes');
  var notesDrawer = document.getElementById('notes-drawer');
  var notesBody = document.getElementById('notes-body');
  var ovModal = document.getElementById('overview-modal');
  var ovGrid = document.getElementById('overview-grid');
  var btnCloseOv = document.getElementById('btn-close-ov');
  var notesOpen = false;

  function fitActiveSlide(){{
    if (!slides[current] || !stage) return;
    var sec = slides[current];
    var canvas = sec.querySelector('.slide-canvas');
    if (!canvas) return;
    var lw = parseFloat(sec.getAttribute('data-w')) || 960;
    var lh = parseFloat(sec.getAttribute('data-h')) || 540;
    var cs = window.getComputedStyle(stage);
    var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    var padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    var availW = Math.max(200, stage.clientWidth - padX);
    var availH = Math.max(140, stage.clientHeight - padY);
    var scale = Math.min(availW / lw, availH / lh);
    canvas.style.transform = 'scale(' + scale.toFixed(4) + ')';
  }}

  function updateNotes(){{
    if (!notesDrawer || !notesBody) return;
    var el = slides[current] ? slides[current].querySelector('.slide-notes-data') : null;
    var txt = el ? (el.textContent || '').trim() : '';
    notesBody.textContent = txt || 'Нет заметок для этого слайда.';
    notesDrawer.hidden = !notesOpen;
    if (btnNotes) btnNotes.classList.toggle('active-btn', notesOpen);
  }}

  function showSlide(idx){{
    if (total === 0) return;
    var target = Math.max(0, Math.min(total - 1, idx));
    slides.forEach(function(s, i){{ s.classList.toggle('active', i === target); }});
    current = target;
    if (counter) counter.textContent = (current + 1) + ' / ' + total;
    if (progressBar) progressBar.style.width = (((current + 1) / total) * 100).toFixed(2) + '%';
    var atStart = current === 0;
    var atEnd = current === total - 1;
    if (btnPrev) btnPrev.disabled = atStart;
    if (arrowPrev) arrowPrev.disabled = atStart;
    if (btnNext) btnNext.disabled = atEnd;
    if (arrowNext) arrowNext.disabled = atEnd;
    updateNotes();
    fitActiveSlide();
    try {{ history.replaceState(null, '', '#slide-' + (current + 1)); }} catch (e) {{}}
  }}

  function toggleFullscreen(){{
    var root = document.documentElement;
    if (!document.fullscreenElement) {{
      if (root.requestFullscreen) root.requestFullscreen().catch(function(){{}});
    }} else {{
      if (document.exitFullscreen) document.exitFullscreen().catch(function(){{}});
    }}
  }}

  function openOverview(){{
    if (!ovModal || !ovGrid) return;
    ovGrid.innerHTML = '';
    slides.forEach(function(s, i){{
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ov-card' + (i === current ? ' current' : '');
      var num = document.createElement('div');
      num.className = 'ov-num';
      num.textContent = 'Слайд ' + (i + 1);
      var snip = document.createElement('div');
      snip.className = 'ov-snip';
      var cloneText = (s.querySelector('.slide-canvas') ? s.querySelector('.slide-canvas').textContent : '') || '';
      snip.textContent = cloneText.replace(/\\s+/g, ' ').trim().slice(0, 120) || 'Слайд ' + (i + 1);
      btn.appendChild(num);
      btn.appendChild(snip);
      btn.onclick = function(){{ ovModal.hidden = true; showSlide(i); }};
      ovGrid.appendChild(btn);
    }});
    ovModal.hidden = false;
  }}

  if (btnPrev) btnPrev.onclick = function(){{ showSlide(current - 1); }};
  if (arrowPrev) arrowPrev.onclick = function(){{ showSlide(current - 1); }};
  if (btnNext) btnNext.onclick = function(){{ showSlide(current + 1); }};
  if (arrowNext) arrowNext.onclick = function(){{ showSlide(current + 1); }};
  if (btnFs) btnFs.onclick = toggleFullscreen;
  if (btnPrint) btnPrint.onclick = function(){{ window.print(); }};
  if (btnGrid) btnGrid.onclick = function(){{ if (ovModal.hidden) openOverview(); else ovModal.hidden = true; }};
  if (btnCloseOv) btnCloseOv.onclick = function(){{ ovModal.hidden = true; }};
  if (btnNotes) btnNotes.onclick = function(){{ notesOpen = !notesOpen; updateNotes(); fitActiveSlide(); }};

  document.addEventListener('keydown', function(e){{
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!ovModal.hidden) {{
      if (e.key === 'Escape' || e.key === 'g' || e.key === 'G') {{ e.preventDefault(); ovModal.hidden = true; }}
      return;
    }}
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown' || e.key === 'Enter') {{
      e.preventDefault(); showSlide(current + 1);
    }} else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {{
      e.preventDefault(); showSlide(current - 1);
    }} else if (e.key === 'Home') {{
      e.preventDefault(); showSlide(0);
    }} else if (e.key === 'End') {{
      e.preventDefault(); showSlide(total - 1);
    }} else if (e.key === 'f' || e.key === 'F') {{
      e.preventDefault(); toggleFullscreen();
    }} else if (e.key === 'g' || e.key === 'G') {{
      e.preventDefault(); openOverview();
    }} else if ((e.key === 'n' || e.key === 'N') && btnNotes) {{
      e.preventDefault(); notesOpen = !notesOpen; updateNotes(); fitActiveSlide();
    }}
  }});

  // Touch swipe support for mobile & tablets
  var touchX = 0, touchY = 0, touchActive = false;
  if (stage) {{
    stage.addEventListener('touchstart', function(e){{
      if (e.touches.length !== 1) {{ touchActive = false; return; }}
      touchX = e.touches[0].clientX;
      touchY = e.touches[0].clientY;
      touchActive = true;
    }}, {{ passive: true }});
    stage.addEventListener('touchend', function(e){{
      if (!touchActive || !e.changedTouches.length) return;
      touchActive = false;
      var dx = e.changedTouches[0].clientX - touchX;
      var dy = e.changedTouches[0].clientY - touchY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {{
        if (dx < 0) showSlide(current + 1); else showSlide(current - 1);
      }}
    }}, {{ passive: true }});
  }}

  window.addEventListener('resize', fitActiveSlide);
  document.addEventListener('fullscreenchange', function(){{
    if (btnFs) btnFs.classList.toggle('active-btn', Boolean(document.fullscreenElement));
    setTimeout(fitActiveSlide, 40);
  }});
  if (typeof ResizeObserver !== 'undefined' && stage) {{
    new ResizeObserver(fitActiveSlide).observe(stage);
  }}

  var hashMatch = /^#slide-(\d+)$/.exec(window.location.hash || '');
  var startIdx = hashMatch ? (parseInt(hashMatch[1], 10) - 1) : 0;
  showSlide(isNaN(startIdx) ? 0 : startIdx);
}})();
</script>
</body>
</html>"""


def build_presentation_html(presentation: Any) -> str:
    """Export a Django Presentation instance (with its ordered Slides) to standalone HTML."""
    slides_data = [
        {
            'background': s.background,
            'background_type': s.background_type,
            'gradient': s.gradient,
            'bg_image': s.bg_image,
            'layout': s.layout,
            'transition': s.transition,
            'width': s.width,
            'height': s.height,
            'content': s.content or {},
            'notes': s.notes or '',
        }
        for s in presentation.slides.all().order_by('order', 'id')
    ]
    owner = getattr(presentation, 'owner', None)
    author_name = ''
    if owner is not None:
        full = (f"{getattr(owner, 'first_name', '')} {getattr(owner, 'last_name', '')}").strip()
        author_name = full or getattr(owner, 'username', '') or ''
    return build_slides_html(
        title=getattr(presentation, 'title', '') or 'Презентация',
        slides_data=slides_data,
        description=getattr(presentation, 'description', '') or '',
        author=author_name or 'EduPlatform',
    )
