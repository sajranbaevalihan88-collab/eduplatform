"""HTTPS Email Backends for cloud hosts that block outbound SMTP (e.g. Render Free).

Render Free blocks outbound ports 25, 465, and 587, while HTTPS port 443 is open.
These backends plug cleanly into Django's standard ``send_mail()`` / ``EmailMultiAlternatives``
API so auth OTP codes and parent digests work identically across Render Free, VPS, and local dev.

Supported providers (auto-selected in ``backend/settings.py``):
  1. ``WebhookEmailBackend`` — Google Apps Script Web App or any HTTPS JSON relay
     (``EMAIL_WEBHOOK_URL`` + ``EMAIL_WEBHOOK_SECRET``). Works with personal Gmail
     without a custom domain (genuine Google SPF/DKIM/DMARC, ~100 free emails/day).
  2. ``ResendEmailBackend`` — Resend REST API (``RESEND_API_KEY``).
  3. ``BrevoEmailBackend`` — Brevo REST API (``BREVO_API_KEY``).
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from email.utils import parseaddr
from typing import Iterable

from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend
from django.core.mail.message import EmailMessage

logger = logging.getLogger(__name__)


def _extract_html(message: EmailMessage) -> str:
    """Return HTML body if message is HTML or has a text/html alternative."""
    if getattr(message, 'content_subtype', 'plain') == 'html':
        return message.body or ''
    for alt_content, alt_mime in getattr(message, 'alternatives', []) or []:
        if alt_mime == 'text/html' and alt_content:
            return str(alt_content)
    return ''


def _post_json(url: str, payload: dict, headers: dict[str, str] | None = None, timeout: int = 12) -> tuple[int, str]:
    data = json.dumps(payload).encode('utf-8')
    req_headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'EduPlatform-Mailer/2.0',
    }
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, data=data, headers=req_headers, method='POST')
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 — URL configured strictly by admin env var
        status_code = getattr(resp, 'status', 200)
        body = resp.read().decode('utf-8', errors='replace')
        return status_code, body


def _validate_https_url(url: str) -> str:
    cleaned = (url or '').strip()
    if not cleaned.startswith('https://'):
        raise ValueError('EMAIL_WEBHOOK_URL must use https://')
    return cleaned


class WebhookEmailBackend(BaseEmailBackend):
    """Send emails via HTTPS JSON webhook (e.g. Google Apps Script GmailApp relay)."""

    def send_messages(self, email_messages: Iterable[EmailMessage]) -> int:
        if not email_messages:
            return 0
        url = getattr(settings, 'EMAIL_WEBHOOK_URL', '').strip()
        secret = getattr(settings, 'EMAIL_WEBHOOK_SECRET', '').strip()
        timeout = int(getattr(settings, 'EMAIL_TIMEOUT', 15) or 15)
        from_name = getattr(settings, 'EMAIL_FROM_NAME', 'EduPlatform').strip() or 'EduPlatform'
        if not url or not secret:
            msg = 'EMAIL_WEBHOOK_URL and EMAIL_WEBHOOK_SECRET must both be configured'
            logger.error(msg)
            if not self.fail_silently:
                raise RuntimeError(msg)
            return 0
        _validate_https_url(url)

        sent = 0
        for message in email_messages:
            recipients = list(message.recipients() or [])
            if not recipients:
                continue
            html_body = _extract_html(message)
            text_body = message.body if getattr(message, 'content_subtype', 'plain') != 'html' else ''
            sender_name, _ = parseaddr(message.from_email or settings.DEFAULT_FROM_EMAIL)
            payload = {
                'secret': secret,
                'to': recipients,
                'subject': message.subject or '',
                'text': text_body or '',
                'html': html_body or '',
                'from_name': sender_name or from_name,
            }
            try:
                status_code, body = _post_json(url, payload, timeout=timeout)
                if status_code >= 400:
                    raise RuntimeError(f'Email webhook returned HTTP {status_code}')
                try:
                    parsed = json.loads(body) if body.strip() else {}
                except json.JSONDecodeError:
                    parsed = {}
                if isinstance(parsed, dict) and parsed.get('ok') is False:
                    raise RuntimeError(f"Email webhook rejected request: {parsed.get('error', 'unknown')}")
                sent += 1
            except Exception as exc:
                logger.exception('WebhookEmailBackend failed to send email to %s: %s', recipients, exc)
                if not self.fail_silently:
                    raise
        return sent


class ResendEmailBackend(BaseEmailBackend):
    """Send emails via Resend HTTPS REST API (https://api.resend.com/emails)."""

    API_URL = 'https://api.resend.com/emails'

    def send_messages(self, email_messages: Iterable[EmailMessage]) -> int:
        if not email_messages:
            return 0
        api_key = getattr(settings, 'RESEND_API_KEY', '').strip()
        timeout = int(getattr(settings, 'EMAIL_TIMEOUT', 12) or 12)
        if not api_key:
            if not self.fail_silently:
                raise RuntimeError('RESEND_API_KEY is not configured')
            return 0

        sent = 0
        headers = {'Authorization': f'Bearer {api_key}'}
        for message in email_messages:
            recipients = list(message.recipients() or [])
            if not recipients:
                continue
            payload: dict = {
                'from': message.from_email or settings.DEFAULT_FROM_EMAIL,
                'to': recipients,
                'subject': message.subject or '',
                'text': message.body or '',
            }
            html_body = _extract_html(message)
            if html_body:
                payload['html'] = html_body
            try:
                status_code, _ = _post_json(self.API_URL, payload, headers=headers, timeout=timeout)
                if status_code >= 400:
                    raise RuntimeError(f'Resend API returned HTTP {status_code}')
                sent += 1
            except Exception as exc:
                logger.exception('ResendEmailBackend failed: %s', exc)
                if not self.fail_silently:
                    raise
        return sent


class BrevoEmailBackend(BaseEmailBackend):
    """Send emails via Brevo HTTPS REST API (https://api.brevo.com/v3/smtp/email)."""

    API_URL = 'https://api.brevo.com/v3/smtp/email'

    def send_messages(self, email_messages: Iterable[EmailMessage]) -> int:
        if not email_messages:
            return 0
        api_key = getattr(settings, 'BREVO_API_KEY', '').strip()
        timeout = int(getattr(settings, 'EMAIL_TIMEOUT', 12) or 12)
        if not api_key:
            if not self.fail_silently:
                raise RuntimeError('BREVO_API_KEY is not configured')
            return 0

        sent = 0
        headers = {'api-key': api_key}
        for message in email_messages:
            recipients = list(message.recipients() or [])
            if not recipients:
                continue
            sender_name, sender_email = parseaddr(message.from_email or settings.DEFAULT_FROM_EMAIL)
            payload: dict = {
                'sender': {'name': sender_name or 'EduPlatform', 'email': sender_email or settings.DEFAULT_FROM_EMAIL},
                'to': [{'email': addr} for addr in recipients],
                'subject': message.subject or '',
                'textContent': message.body or '',
            }
            html_body = _extract_html(message)
            if html_body:
                payload['htmlContent'] = html_body
            try:
                status_code, _ = _post_json(self.API_URL, payload, headers=headers, timeout=timeout)
                if status_code >= 400:
                    raise RuntimeError(f'Brevo API returned HTTP {status_code}')
                sent += 1
            except Exception as exc:
                logger.exception('BrevoEmailBackend failed: %s', exc)
                if not self.fail_silently:
                    raise
        return sent
