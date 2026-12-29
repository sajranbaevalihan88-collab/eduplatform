"""Production security headers, Request-ID correlation, JSON logging, and admin login throttling."""
from __future__ import annotations

import contextvars
import json
import logging
import re
import time
import uuid
from datetime import datetime, timezone

from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse

_request_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar('request_id', default='-')
_REQ_ID_SAFE_RE = re.compile(r'^[A-Za-z0-9._-]{4,64}$')
_req_logger = logging.getLogger('backend.request')


def get_current_request_id() -> str:
    return _request_id_ctx.get()


class RequestIDFilter(logging.Filter):
    """Injects the current request_id into every log record."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = _request_id_ctx.get()
        return True


class JsonLogFormatter(logging.Formatter):
    """Structured single-line JSON log formatter for production log aggregation."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            'ts': datetime.now(timezone.utc).isoformat(timespec='milliseconds'),
            'level': record.levelname,
            'logger': record.name,
            'request_id': getattr(record, 'request_id', _request_id_ctx.get()),
            'msg': record.getMessage(),
        }
        if record.exc_info:
            payload['exc'] = self.formatException(record.exc_info)
        for extra_key in ('method', 'path', 'status_code', 'duration_ms', 'client_ip'):
            val = getattr(record, extra_key, None)
            if val is not None:
                payload[extra_key] = val
        return json.dumps(payload, ensure_ascii=False)


def _client_ip(request) -> str:
    xff = (request.META.get('HTTP_X_FORWARDED_FOR') or '').strip()
    if xff:
        num_proxies = int(getattr(settings, 'REST_FRAMEWORK', {}).get('NUM_PROXIES', 1) or 1)
        parts = [p.strip() for p in xff.split(',') if p.strip()]
        if parts:
            idx = max(0, len(parts) - num_proxies)
            return parts[idx]
    return request.META.get('REMOTE_ADDR') or 'unknown'


class RequestIDMiddleware:
    """Assigns X-Request-ID, logs slow requests, and binds correlation ID to contextvars."""

    def __init__(self, get_response):
        self.get_response = get_response
        self.slow_ms = int(getattr(settings, 'SLOW_REQUEST_THRESHOLD_MS', 1500))

    def __call__(self, request):
        incoming = (request.META.get('HTTP_X_REQUEST_ID') or '').strip()
        req_id = incoming if _REQ_ID_SAFE_RE.match(incoming) else uuid.uuid4().hex[:16]
        token = _request_id_ctx.set(req_id)
        request.request_id = req_id
        t0 = time.monotonic()
        try:
            response = self.get_response(request)
            elapsed_ms = round((time.monotonic() - t0) * 1000, 1)
            response['X-Request-ID'] = req_id
            if elapsed_ms >= self.slow_ms and not (request.path or '').startswith('/static/'):
                _req_logger.warning(
                    'Slow request detected',
                    extra={
                        'method': request.method,
                        'path': request.path,
                        'status_code': getattr(response, 'status_code', 0),
                        'duration_ms': elapsed_ms,
                        'client_ip': _client_ip(request),
                    },
                )
            return response
        finally:
            _request_id_ctx.reset(token)


class AdminLoginThrottleMiddleware:
    """Protects Django Admin login endpoint from brute-force password guessing."""

    def __init__(self, get_response):
        self.get_response = get_response
        self.limit = int(getattr(settings, 'ADMIN_LOGIN_RATE_LIMIT', 10))
        self.window_sec = int(getattr(settings, 'ADMIN_LOGIN_RATE_WINDOW', 300))

    def __call__(self, request):
        admin_prefix = '/' + getattr(settings, 'ADMIN_URL_PATH', 'admin/').lstrip('/')
        if request.method == 'POST' and (request.path or '').startswith(admin_prefix + 'login'):
            ip = _client_ip(request)
            key = f'admin_login_rl:{ip}'
            try:
                count = int(cache.get(key) or 0)
                if count >= self.limit:
                    _req_logger.warning(
                        'Admin login rate limit exceeded',
                        extra={'method': 'POST', 'path': request.path, 'status_code': 429, 'client_ip': ip},
                    )
                    return JsonResponse(
                        {'detail': 'Слишком много попыток входа в админ-панель. Повторите позже.'},
                        status=429,
                    )
                cache.set(key, count + 1, self.window_sec)
            except Exception:
                _req_logger.warning('Admin login throttle cache unavailable', exc_info=True)
        return self.get_response(request)


class SecurityHeadersMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        # Keep microphone=(self) consistent with Caddyfile for BilimLingua & Duolingo speaking practice
        response.setdefault(
            'Permissions-Policy',
            'camera=(), microphone=(self), geolocation=(), payment=(), usb=()',
        )
        response.setdefault('X-Permitted-Cross-Domain-Policies', 'none')

        path = request.path or ''
        private_media_prefixes = (
            '/media/payment_receipts/',
            '/media/uploads/',
            '/media/achievements/',
        )
        if path.startswith(private_media_prefixes):
            response.setdefault('Cross-Origin-Resource-Policy', 'same-origin')
        elif path.startswith('/media/'):
            response.setdefault('Cross-Origin-Resource-Policy', 'cross-origin')
        else:
            response.setdefault('Cross-Origin-Resource-Policy', 'same-site')

        # Never cache authentication or token responses on shared school computers/proxies
        if path.startswith('/api/auth/'):
            response['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
            response['Pragma'] = 'no-cache'

        return response
