import hmac
import logging
import re
import secrets
import time
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email as django_validate_email, validate_ipv46_address
from django.db import transaction
from django.utils import timezone
from django.utils.html import escape as html_escape
from rest_framework import generics, permissions, serializers as drf_serializers, status, throttling
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .models import EmailAuthCode, ParentLink
from .permissions import IsAdmin
from .serializers import (
    MeUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
    _clean_person_name,
    normalize_and_validate_email,
    validate_telegram_chat_id_value,
)

User = get_user_model()
_USERNAME_VALIDATOR = UnicodeUsernameValidator()
_auth_logger = logging.getLogger('apps.accounts')
_SIX_DIGIT_RE = re.compile(r'^\d{6}$')

_EMAIL_CODE_COOLDOWN_SEC = 60
_EMAIL_CODE_HOUR_LIMIT = 5
_EMAIL_CODE_HOUR_WINDOW = 3600

# --- Брут-защита по аккаунту: N неудачных входов в окно → блок 15 мин (независимо от IP) ---
_LOGIN_MAX_FAILS = 10
_LOGIN_WINDOW = 15 * 60

def _lock_key(username: str) -> str:
    return 'loginfail:' + (username or '').strip().lower()

def _is_locked(username: str) -> bool:
    from django.core.cache import cache
    try:
        return cache.get(_lock_key(username), 0) >= _LOGIN_MAX_FAILS
    except Exception:
        return False

def _register_login_failure(username: str) -> None:
    from django.core.cache import cache
    try:
        k = _lock_key(username)
        cache.set(k, cache.get(k, 0) + 1, _LOGIN_WINDOW)
    except Exception:
        pass

def _clear_login_failures(username: str) -> None:
    from django.core.cache import cache
    try:
        cache.delete(_lock_key(username))
    except Exception:
        pass

_LOCKED_MSG = 'Слишком много неудачных попыток входа в этот аккаунт — подождите 15 минут'

class _IPScopedThrottle(throttling.AnonRateThrottle):
    """Троттлинг строго по IP, который НЕ отключается при наличии заголовка Authorization."""
    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class RegisterThrottle(_IPScopedThrottle):
    scope = 'register'


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterThrottle]


class LoginThrottle(_IPScopedThrottle):
    # rate НЕ задаём здесь — класс жёстко перебивал THROTTLE_RATES['login'];
    # лимит настраивается в settings (20/мин на IP: хватит классу за NAT, брут меньше)
    scope = 'login'


# Тот же лимит на стандартный jwt/create — иначе там обходной путь для brute force
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as _jwt_settings
from rest_framework_simplejwt.utils import datetime_from_epoch
from .authentication import assert_token_not_revoked_by_password_change


class ThrottledTokenObtainPairView(TokenObtainPairView):
    authentication_classes = []
    throttle_classes = [LoginThrottle]

    def post(self, request, *args, **kwargs):
        raw_u = (request.data or {}).get('username')
        username = raw_u if isinstance(raw_u, str) else ''
        if username and _is_locked(username):
            return Response({'detail': _LOCKED_MSG}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        resp = super().post(request, *args, **kwargs)
        if resp.status_code == 200:
            if username:
                _clear_login_failures(username)
        elif username:
            _register_login_failure(username)
        return resp


class PasswordStampTokenRefreshSerializer(TokenRefreshSerializer):
    """Refresh-сериализатор с проверкой password_changed_at, is_active и записью ротированных токенов в OutstandingToken."""

    def validate(self, attrs):
        refresh = self.token_class(attrs['refresh'])
        user_id = refresh.payload.get(_jwt_settings.USER_ID_CLAIM)
        user = User.objects.filter(**{_jwt_settings.USER_ID_FIELD: user_id}).first() if user_id is not None else None
        assert_token_not_revoked_by_password_change(user, refresh.payload)

        data = super().validate(attrs)

        # SimpleJWT 5.3.1 при ROTATE_REFRESH_TOKENS=True не заносит новый refresh в OutstandingToken,
        # из-за чего change_password мог не заблэклистить ротированный токен в ту же секунду.
        new_refresh_raw = data.get('refresh')
        if new_refresh_raw and user is not None:
            try:
                from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
                new_rt = RefreshToken(new_refresh_raw)
                OutstandingToken.objects.get_or_create(
                    jti=new_rt['jti'],
                    defaults={
                        'user': user,
                        'token': str(new_rt),
                        'created_at': datetime_from_epoch(new_rt['iat']),
                        'expires_at': datetime_from_epoch(new_rt['exp']),
                    },
                )
            except Exception:
                pass
        return data


class PasswordStampTokenRefreshView(TokenRefreshView):
    authentication_classes = []
    throttle_classes = [LoginThrottle]
    serializer_class = PasswordStampTokenRefreshSerializer


class PasswordChangeThrottle(throttling.UserRateThrottle):
    scope = 'password_change'


class AnonRateThrottleBootstrap(_IPScopedThrottle):
    scope = 'login'


@api_view(['POST'])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
@throttle_classes([LoginThrottle])
def login_view(request):
    username = request.data.get('username')
    password = request.data.get('password')
    if not isinstance(username, str) or not isinstance(password, str) or not username or not password:
        return Response({'error': 'Укажите username и password'}, status=status.HTTP_400_BAD_REQUEST)
    # простая защита от перебора: username длина
    if len(username) > 150 or len(password) > 128:
        return Response({'error': 'Неверные данные'}, status=status.HTTP_401_UNAUTHORIZED)
    if _is_locked(username):
        return Response({'error': _LOCKED_MSG}, status=status.HTTP_429_TOO_MANY_REQUESTS)
    user = authenticate(username=username, password=password)
    if user:
        _clear_login_failures(username)
        refresh = RefreshToken.for_user(user)
        return Response({'refresh': str(refresh), 'access': str(refresh.access_token), 'user': UserSerializer(user).data})
    _register_login_failure(username)
    return Response({'error': 'Неверные данные'}, status=status.HTTP_401_UNAUTHORIZED)

def _validate_profile_image(uploaded, max_mb: int, label: str):
    """Безопасная проверка и перекодировка фото профиля/баннера через Pillow:
    удаляет EXIF/GPS-метаданные, работает с TemporaryUploadedFile (>2MB) и обезвреживает полиглот-файлы."""
    import io, uuid
    from django.core.files.base import ContentFile
    from PIL import Image, ImageOps
    if uploaded.size > max_mb * 1024 * 1024:
        return None, f'{label}: файл слишком большой (максимум {max_mb} МБ)'
    allowed_formats = {
        'JPEG': ('.jpg', 'JPEG'),
        'MPO': ('.jpg', 'JPEG'),
        'PNG': ('.png', 'PNG'),
        'WEBP': ('.webp', 'WEBP'),
        'GIF': ('.gif', 'GIF'),
        'BMP': ('.png', 'PNG'),
        'TIFF': ('.jpg', 'JPEG'),
    }
    try:
        uploaded.seek(0)
        raw_input = uploaded.read()
        if not raw_input:
            return None, f'{label}: пустой файл изображения'
        with Image.open(io.BytesIO(raw_input)) as img:
            fmt = (img.format or '').upper()
            w, h = img.size
            if w <= 0 or h <= 0 or w * h > 36_000_000:
                return None, f'{label}: недопустимое разрешение изображения'
            img.verify()
        if fmt not in allowed_formats:
            return None, f'{label}: поддерживаются только JPG, PNG, WEBP и GIF'
        ext, save_fmt = allowed_formats[fmt]
        with Image.open(io.BytesIO(raw_input)) as img:
            if fmt != 'GIF':
                img = ImageOps.exif_transpose(img)
                if save_fmt == 'JPEG':
                    if img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info):
                        rgba = img.convert('RGBA')
                        bg = Image.new('RGB', rgba.size, (15, 23, 42))
                        bg.paste(rgba, mask=rgba.split()[3])
                        img = bg
                    elif img.mode != 'RGB':
                        img = img.convert('RGB')
                elif img.mode not in ('RGB', 'RGBA'):
                    img = img.convert('RGBA')
                img.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                save_kwargs = {'quality': 88, 'optimize': True} if save_fmt in ('JPEG', 'WEBP') else {'optimize': True}
                img.save(buf, format=save_fmt, **save_kwargs)
                return ContentFile(buf.getvalue(), name=f'{uuid.uuid4().hex}{ext}'), None
            # Перекодируем GIF через Pillow (снимает полиглот-хвосты и ограничивает кадры/размер)
            from PIL import ImageSequence
            frames = []
            durations = []
            need_resize = img.width > 1280 or img.height > 1280
            for idx, frame in enumerate(ImageSequence.Iterator(img)):
                if idx >= 80:
                    break
                durations.append(int(frame.info.get('duration', 80) or 80))
                if need_resize:
                    fr = frame.convert('RGBA')
                    fr.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
                    frames.append(fr.convert('P', palette=Image.Palette.WEB))
                else:
                    fr = frame.copy()
                    if fr.mode not in ('P', 'L'):
                        fr = fr.convert('P', palette=Image.Palette.WEB)
                    frames.append(fr)
            if not frames:
                return None, f'{label}: пустой GIF-файл'
            buf = io.BytesIO()
            if len(frames) > 1:
                frames[0].save(
                    buf, format='GIF', save_all=True, append_images=frames[1:],
                    duration=durations, loop=int(img.info.get('loop', 0) or 0),
                )
            else:
                frames[0].save(buf, format='GIF', optimize=True)
            return ContentFile(buf.getvalue(), name=f'{uuid.uuid4().hex}{ext}'), None
    except Exception:
        return None, f'{label}: не удалось прочитать изображение — выберите корректный файл JPG/PNG/WEBP/GIF'


def _delete_profile_media(field_file) -> None:
    if not field_file:
        return
    try:
        rel_key = (getattr(field_file, 'name', '') or '').replace('\\', '/').strip('/')
        if rel_key:
            from apps.content.models import MediaBlob
            MediaBlob.objects.filter(key=rel_key).delete()
    except Exception:
        pass
    try:
        field_file.delete(save=False)
    except Exception:
        pass


@api_view(['GET','PATCH'])
@permission_classes([permissions.IsAuthenticated])
def me_view(request):
    user = request.user
    if request.method == 'GET':
        return Response(UserSerializer(user).data)

    # 1. Сначала валидируем и сохраняем текстовые поля и пресет/позицию баннера
    text_fields = {
        'username', 'email', 'first_name', 'last_name', 'bio',
        'grade', 'school_name', 'region', 'telegram_chat_id',
        'banner_preset', 'banner_position',
    }
    text_payload = {k: request.data.get(k) for k in text_fields if k in request.data}
    if text_payload:
        serializer = MeUpdateSerializer(user, data=text_payload, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        user = serializer.save()

    # 2. Обработка загрузки / удаления фото профиля (avatar) и баннера (banner)
    media_changed = False
    avatar_bytes = None
    banner_bytes = None

    if request.data.get('remove_avatar') in (True, 'true', '1', 1):
        _delete_profile_media(user.avatar)
        user.avatar = None
        media_changed = True
    elif 'avatar' in request.FILES:
        clean_file, err = _validate_profile_image(request.FILES['avatar'], 10, 'Фото профиля')
        if err:
            return Response({'error': err, 'detail': err}, status=status.HTTP_400_BAD_REQUEST)
        avatar_bytes = clean_file.read()
        clean_file.seek(0)
        _delete_profile_media(user.avatar)
        user.avatar = clean_file
        media_changed = True

    if request.data.get('remove_banner') in (True, 'true', '1', 1):
        _delete_profile_media(user.banner)
        user.banner = None
        media_changed = True
    elif 'banner' in request.FILES:
        clean_file, err = _validate_profile_image(request.FILES['banner'], 15, 'Баннер')
        if err:
            return Response({'error': err, 'detail': err}, status=status.HTTP_400_BAD_REQUEST)
        banner_bytes = clean_file.read()
        clean_file.seek(0)
        _delete_profile_media(user.banner)
        user.banner = clean_file
        media_changed = True

    if media_changed:
        user.save(update_fields=['avatar', 'banner'])
        try:
            from apps.content.views import store_media_blob
            if avatar_bytes and user.avatar and getattr(user.avatar, 'name', ''):
                store_media_blob(user.avatar.name.replace('\\', '/').strip('/'), avatar_bytes)
            if banner_bytes and user.banner and getattr(user.banner, 'name', ''):
                store_media_blob(user.banner.name.replace('\\', '/').strip('/'), banner_bytes)
        except Exception:
            pass

    user.refresh_from_db()
    return Response(UserSerializer(user).data)

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def logout_view(request):
    refresh_token = request.data.get('refresh')
    if not refresh_token:
        return Response({'error': 'No refresh token'}, status=400)
    try:
        token = RefreshToken(refresh_token)
        # нельзя ревокать ЧУЖОЙ refresh — только свой
        if str(token.payload.get('user_id')) != str(request.user.id):
            return Response({'error': 'Можно завершить только свою сессию'}, status=403)
        token.blacklist()
    except Exception:
        # невалидный/уже отозванный токен — выход идемпотентен
        pass
    return Response({'status': 'ok'})

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
@throttle_classes([PasswordChangeThrottle])
def change_password_view(request):
    """Смена своего пароля: {old_password, new_password}. Ревокает ВСЕ старые refresh-токены."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as _VE
    old = request.data.get('old_password') or ''
    new = request.data.get('new_password') or ''
    user = request.user
    if not user.check_password(old):
        return Response({'error': 'Текущий пароль неверный'}, status=status.HTTP_400_BAD_REQUEST)
    if old == new:
        return Response({'error': 'Новый пароль совпадает с текущим'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        validate_password(new, user=user)
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    user.set_password_with_stamp(new)
    user.save()
    # ревокация всех ранее выданных refresh: угнанная сессия умирает вместе со сменой пароля
    from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
    for t in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=t)
    # новая пара выдаётся ПОСЛЕ зачистки — иначе заблэклистилась бы сама
    refresh = RefreshToken.for_user(user)
    return Response({'status': 'ok', 'access': str(refresh.access_token), 'refresh': str(refresh)})

def _extract_client_ip(request) -> str | None:
    """Безопасно извлекает IP клиента с валидацией IPv4/IPv6 для GenericIPAddressField."""
    xff = (request.META.get('HTTP_X_FORWARDED_FOR') or '').strip()
    candidates = []
    if xff:
        num_proxies = int(getattr(settings, 'REST_FRAMEWORK', {}).get('NUM_PROXIES', 1) or 1)
        parts = [p.strip() for p in xff.split(',') if p.strip()]
        if parts:
            idx = max(0, len(parts) - num_proxies)
            candidates.append(parts[idx])
    remote = (request.META.get('REMOTE_ADDR') or '').strip()
    if remote:
        candidates.append(remote)
    for cand in candidates:
        try:
            validate_ipv46_address(cand)
            return cand
        except DjangoValidationError:
            continue
    return None


def _build_email_code_messages(code: str, purpose: str, username: str) -> tuple[str, str, str]:
    """Формирует тему, plain-text и HTML письмо (RU/KG) с 6-значным кодом подтверждения."""
    if purpose == 'login':
        subject = 'EduPlatform — Код для входа / Кирүү коду'
        title_ru = 'Вход в EduPlatform по коду'
        title_kg = 'Код аркылуу EduPlatform системасына кирүү'
        lead_ru = 'Используйте этот 6-значный код для входа в аккаунт:'
        lead_kg = 'Аккаунтка кирүү үчүн төмөнкү 6 орундуу кодду киргизиңиз:'
    else:
        subject = 'EduPlatform — Сброс пароля / Сырсөздү калыбына келтирүү'
        title_ru = 'Подтверждение входа или сброса пароля'
        title_kg = 'Кирүү же сырсөздү калыбына келтирүү коду'
        lead_ru = 'Ваш одноразовый 6-значный код для входа или смены пароля:'
        lead_kg = 'Кирүү же сырсөздү жаңылоо үчүн бир жолку 6 орундуу кодуңуз:'

    safe_user = html_escape(username or '')
    plain = (
        f"EduPlatform ({username})\n\n"
        f"{title_ru}\n"
        f"{lead_ru}\n\n"
        f"    {code}\n\n"
        f"Код действует 10 минут (максимум 5 попыток). Никому не сообщайте этот код.\n"
        f"Если вы не запрашивали код — просто проигнорируйте письмо.\n\n"
        f"---\n"
        f"{title_kg}\n"
        f"{lead_kg} {code}\n"
        f"Код 10 мүнөт жарактуу (эң көп 5 аракет). Бул кодду эч кимге айтпаңыз.\n"
    )
    html = (
        '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;'
        'max-width:520px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;">'
        '<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">'
        '<div style="font-size:13px;font-weight:700;color:#4f46e5;letter-spacing:0.04em;">EDUPLATFORM</div>'
        f'<h2 style="margin:8px 0 4px;font-size:20px;color:#0f172a;">{html_escape(title_ru)}</h2>'
        f'<p style="margin:0 0 14px;font-size:13px;color:#64748b;">{html_escape(title_kg)}</p>'
        f'<p style="margin:0 0 16px;font-size:14px;color:#334155;">Здравствуйте, <b>@{safe_user}</b>! {html_escape(lead_ru)}</p>'
        '<div style="text-align:center;margin:20px 0;padding:18px;border-radius:12px;'
        'background:#eef2ff;border:1px solid #c7d2fe;">'
        f'<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;'
        f'font-weight:800;letter-spacing:0.32em;color:#312e81;">{html_escape(code)}</span>'
        '</div>'
        '<p style="margin:0 0 10px;font-size:13px;color:#475569;">'
        'Код действует <b>10 минут</b> (до 5 попыток). Никому не передавайте этот код.'
        '</p>'
        f'<p style="margin:0;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;">'
        f'{html_escape(lead_kg)} Код <b>10 мүнөт</b> жарактуу. Эгер сиз сурабасаңыз, бул катты этибарга албаңыз.'
        '</p>'
        '</div></div>'
    )
    return subject, plain, html


@api_view(['POST'])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
def email_code_request_view(request):
    """POST /api/auth/email-code/request/ ({email, purpose: 'reset' | 'login'}).
    Rate-limit: 1 запрос / 60 сек и 5 / час на email. Анти-перебор: всегда 200 для валидного email."""
    raw_email = (request.data or {}).get('email')
    raw_purpose = (request.data or {}).get('purpose') or 'reset'
    if not isinstance(raw_email, str) or not isinstance(raw_purpose, str):
        return Response({'error': 'Укажите корректный email'}, status=status.HTTP_400_BAD_REQUEST)

    email = raw_email.strip().lower()
    purpose = raw_purpose.strip().lower()
    if purpose not in ('login', 'reset'):
        return Response({'error': 'purpose должен быть login или reset'}, status=status.HTTP_400_BAD_REQUEST)
    if not email or len(email) > 254:
        return Response({'error': 'Введите корректный адрес электронной почты'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        django_validate_email(email)
    except DjangoValidationError:
        return Response({'error': 'Введите корректный адрес электронной почты'}, status=status.HTTP_400_BAD_REQUEST)

    # Rate-limit ДО проверки наличия пользователя в БД — исключаем утечку существования email
    now_ts = time.time()
    cd_key = f'email_code_cd:{email}'
    hr_key = f'email_code_hr:{email}'

    cd_until = cache.get(cd_key)
    if isinstance(cd_until, (int, float)) and cd_until > now_ts:
        retry_after = max(1, int(cd_until - now_ts + 0.99))
        return Response(
            {
                'error': f'Подождите {retry_after} сек. перед повторной отправкой кода',
                'retry_after': retry_after,
            },
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )

    hour_stamps = cache.get(hr_key) or []
    if not isinstance(hour_stamps, list):
        hour_stamps = []
    hour_stamps = [ts for ts in hour_stamps if isinstance(ts, (int, float)) and (now_ts - ts) < _EMAIL_CODE_HOUR_WINDOW]
    if len(hour_stamps) >= _EMAIL_CODE_HOUR_LIMIT:
        oldest = min(hour_stamps)
        retry_after = max(1, int(_EMAIL_CODE_HOUR_WINDOW - (now_ts - oldest) + 0.99))
        return Response(
            {
                'error': 'Превышен лимит запросов кода (максимум 5 в час). Попробуйте позже.',
                'retry_after': retry_after,
            },
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )

    # Фиксируем квоту (для любого валидного email — чтобы анти-перебор был полным)
    cache.set(cd_key, now_ts + _EMAIL_CODE_COOLDOWN_SEC, _EMAIL_CODE_COOLDOWN_SEC)
    hour_stamps.append(now_ts)
    cache.set(hr_key, hour_stamps, _EMAIL_CODE_HOUR_WINDOW)

    user = (
        User.objects.filter(email__iexact=email, is_active=True)
        .order_by('-last_login', 'id')
        .first()
    )
    if user:
        code = f'{secrets.randbelow(900000) + 100000:06d}'
        now = timezone.now()
        EmailAuthCode.objects.filter(email__iexact=email, used_at__isnull=True).update(used_at=now)
        rec = EmailAuthCode.objects.create(
            user=user,
            email=email,
            code_hash=EmailAuthCode.hash_code(email, code),
            purpose=purpose,
            expires_at=now + timedelta(minutes=EmailAuthCode.TTL_MINUTES),
            ip_address=_extract_client_ip(request),
        )
        subject, plain, html = _build_email_code_messages(code, purpose, user.username)
        try:
            send_mail(
                subject=subject,
                message=plain,
                from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@eduplatform.kg'),
                recipient_list=[email],
                html_message=html,
                fail_silently=False,
            )
        except Exception:
            _auth_logger.exception('Failed to send email auth code to %s', email)
            rec.delete()
            return Response(
                {'error': 'Не удалось отправить письмо — проверьте настройки почтового сервера и попробуйте позже'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    return Response({
        'status': 'ok',
        'message': 'Если аккаунт с этой почтой существует, мы отправили 6-значный код. Код действует 10 минут.',
        'cooldown': _EMAIL_CODE_COOLDOWN_SEC,
    })


@api_view(['POST'])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
def email_code_verify_view(request):
    """POST /api/auth/email-code/verify/ ({email, code, mode: 'login' | 'reset', new_password?}).
    Constant-time сверка хэша, TTL 10 мин, лимит 5 попыток (аннулирование на 5-й ошибке)."""
    from django.contrib.auth.password_validation import validate_password

    data = request.data or {}
    raw_email = data.get('email')
    raw_code = data.get('code')
    raw_mode = data.get('mode') or ('reset' if data.get('new_password') else 'login')
    new_password = data.get('new_password')

    if not isinstance(raw_email, str) or not isinstance(raw_code, str) or not isinstance(raw_mode, str):
        return Response({'error': 'Некорректные данные запроса'}, status=status.HTTP_400_BAD_REQUEST)

    email = raw_email.strip().lower()
    code = re.sub(r'[\s\-]+', '', raw_code.strip())
    mode = raw_mode.strip().lower()

    if mode not in ('login', 'reset'):
        return Response({'error': 'mode должен быть login или reset'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        django_validate_email(email)
    except DjangoValidationError:
        return Response({'error': 'Введите корректный email'}, status=status.HTTP_400_BAD_REQUEST)
    if not _SIX_DIGIT_RE.fullmatch(code):
        return Response({'error': 'Введите 6-значный цифровой код'}, status=status.HTTP_400_BAD_REQUEST)
    if mode == 'reset' and (not isinstance(new_password, str) or not new_password):
        return Response({'error': 'Укажите новый пароль'}, status=status.HTTP_400_BAD_REQUEST)

    now = timezone.now()
    with transaction.atomic():
        record = (
            EmailAuthCode.objects.select_for_update()
            .select_related('user')
            .filter(email__iexact=email, used_at__isnull=True)
            .order_by('-created_at')
            .first()
        )
        if not record:
            return Response(
                {'error': 'Код недействителен или уже использован. Запросите новый код.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if now > record.expires_at:
            record.used_at = now
            record.save(update_fields=['used_at'])
            return Response(
                {'error': 'Срок действия кода истёк (10 минут). Запросите новый код.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if record.attempts >= EmailAuthCode.MAX_ATTEMPTS:
            record.used_at = now
            record.save(update_fields=['used_at'])
            return Response(
                {'error': 'Превышено 5 попыток — код аннулирован. Запросите новый.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not record.verify_code(code):
            record.attempts += 1
            if record.attempts >= EmailAuthCode.MAX_ATTEMPTS:
                record.used_at = now
                record.save(update_fields=['attempts', 'used_at'])
                return Response(
                    {
                        'error': 'Неверный код. Превышено 5 попыток — код аннулирован, запросите новый.',
                        'attempts_left': 0,
                        'invalidated': True,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            record.save(update_fields=['attempts'])
            left = EmailAuthCode.MAX_ATTEMPTS - record.attempts
            return Response(
                {'error': f'Неверный код. Осталось попыток: {left}', 'attempts_left': left},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = record.user
        if not user.is_active:
            record.used_at = now
            record.save(update_fields=['used_at'])
            return Response({'error': 'Аккаунт отключён администратором'}, status=status.HTTP_403_FORBIDDEN)

        if mode == 'reset':
            try:
                validate_password(new_password, user=user)
            except DjangoValidationError as exc:
                return Response(
                    {'error': ' '.join(getattr(exc, 'messages', [str(exc)]))},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.set_password_with_stamp(new_password)
            user.last_login = now
            user.save()
            from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
            for t in OutstandingToken.objects.filter(user=user):
                BlacklistedToken.objects.get_or_create(token=t)
        else:
            user.last_login = now
            user.save(update_fields=['last_login'])

        record.used_at = now
        record.save(update_fields=['used_at'])
        _clear_login_failures(user.username)
        refresh = RefreshToken.for_user(user)

    payload = {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': UserSerializer(user).data,
    }
    if mode == 'reset':
        payload['reset'] = True
    return Response(payload)


@api_view(['POST'])
@permission_classes([IsAdmin])
def create_assistant_view(request):
    """Админ создаёт аккаунты: role='teacher' (учитель) или 'assistant' (админ — только суперпользователь).
    Заходят по логину и паролю на обычной странице входа — отдельного входа нет."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as _VE
    raw_u = request.data.get('username')
    raw_p = request.data.get('password')
    raw_fn = request.data.get('first_name') or ''
    raw_kind = request.data.get('role') or 'teacher'
    raw_email = request.data.get('email') or ''
    raw_grade = request.data.get('grade') or ''
    raw_school = request.data.get('school_name') or ''
    raw_region = request.data.get('region') or ''
    if not isinstance(raw_u, str) or not isinstance(raw_p, str) or not isinstance(raw_fn, str) or not isinstance(raw_kind, str):
        return Response({'error': 'Некорректные данные'}, status=status.HTTP_400_BAD_REQUEST)
    username = raw_u.strip()
    password = raw_p
    first_name = raw_fn.strip()[:150]
    kind = raw_kind.strip()
    if kind not in ('teacher', 'assistant'):
        return Response({'error': 'role должен быть teacher или assistant'}, status=status.HTTP_400_BAD_REQUEST)
    if kind == 'assistant' and not request.user.is_superuser:
        return Response({'error': 'Создавать помощников с правами админа может только суперпользователь'}, status=status.HTTP_403_FORBIDDEN)
    if len(username) < 3 or len(username) > 150:
        return Response({'error': 'Ник от 3 до 150 символов'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        _USERNAME_VALIDATOR(username)
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(username__iexact=username).exists():
        return Response({'error': 'Этот ник уже занят — придумай другой'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        email = normalize_and_validate_email(str(raw_email))
        grade = _clean_person_name(str(raw_grade), 'Класс', max_len=16)
        school_name = _clean_person_name(str(raw_school), 'Школа', max_len=160)
        region = _clean_person_name(str(raw_region), 'Область / город', max_len=80)
    except drf_serializers.ValidationError as exc:
        detail = exc.detail[0] if isinstance(exc.detail, list) else exc.detail
        return Response({'error': str(detail)}, status=status.HTTP_400_BAD_REQUEST)
    try:
        validate_password(password, user=User(username=username, email=email, first_name=first_name))
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    role = 'admin' if kind == 'assistant' else 'teacher'
    u = User.objects.create_user(
        username=username,
        email=email,
        password=password,
        role=role,
        first_name=first_name,
        grade=grade,
        school_name=school_name,
        region=region,
        is_staff=(role == 'admin'),
    )
    from .admin_api import record_admin_audit
    record_admin_audit(request.user, 'create_user', u.username, f'Роль: {role}')
    return Response({'status': 'ok', 'user': UserSerializer(u).data}, status=status.HTTP_201_CREATED)

@api_view(['POST'])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
@throttle_classes([AnonRateThrottleBootstrap])
def bootstrap_admin_view(request):
    """Строго одноразовый bootstrap для чистой прод-базы (где ещё нет ни одного суперпользователя).
    Активен ТОЛЬКО если в env задан BOOTSTRAP_ADMIN_KEY (>=24 символов) И суперпользователей нет."""
    from rest_framework import status as _st
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as _VE
    import hmac
    expected = str(getattr(settings, 'BOOTSTRAP_ADMIN_KEY', '') or '')
    key = request.data.get('key')
    if len(expected) < 24 or not isinstance(key, str) or not key or not hmac.compare_digest(key, expected):
        return Response({'error': 'bootstrap disabled'}, status=_st.HTTP_403_FORBIDDEN)
    if User.objects.filter(is_superuser=True).exists():
        return Response({'error': 'bootstrap disabled'}, status=_st.HTTP_403_FORBIDDEN)
    raw_u = request.data.get('username')
    raw_p = request.data.get('password') or ''
    if not isinstance(raw_u, str) or not isinstance(raw_p, str):
        return Response({'error': 'Некорректные данные'}, status=_st.HTTP_400_BAD_REQUEST)
    username = raw_u.strip()
    password = raw_p
    if len(username) < 3 or len(username) > 150:
        return Response({'error': 'username от 3 до 150 символов'}, status=_st.HTTP_400_BAD_REQUEST)
    try:
        _USERNAME_VALIDATOR(username)
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=_st.HTTP_400_BAD_REQUEST)
    u = User.objects.filter(username__iexact=username).first()
    if u:
        u.role = 'admin'
        u.is_staff = True
        u.is_superuser = True
        if password:
            try:
                validate_password(password, user=u)
            except _VE as e:
                return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=_st.HTTP_400_BAD_REQUEST)
            u.set_password_with_stamp(password)
        u.save()
        if password:
            from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
            for t in OutstandingToken.objects.filter(user=u):
                BlacklistedToken.objects.get_or_create(token=t)
        action = 'promoted'
    else:
        try:
            validate_password(password, user=User(username=username))
        except _VE as e:
            return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=_st.HTTP_400_BAD_REQUEST)
        u = User.objects.create_superuser(username=username, email='', password=password, role='admin')
        action = 'created'
    return Response({'status': 'ok', 'action': action, 'user': UserSerializer(u).data})

@api_view(['POST'])
@permission_classes([IsAdmin])
def set_user_password_view(request):
    """Админ задаёт новый пароль пользователю. Смотреть чужой пароль нельзя
    в принципе (хранится хешем) — можно только заменить."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as _VE
    username = (request.data.get('username') or '').strip()
    new = request.data.get('new_password') or ''
    u = User.objects.filter(username__iexact=username).first()
    if not u:
        return Response({'error': 'Пользователь с таким ником не найден'}, status=status.HTTP_404_NOT_FOUND)
    # сотрудники — только для суперпользователя (как при удалении)
    if (u.is_staff or u.role == 'admin' or u.is_superuser) and not request.user.is_superuser:
        return Response({'error': 'Пароль сотрудника может сменить только суперпользователь'}, status=status.HTTP_403_FORBIDDEN)
    try:
        validate_password(new, user=u)
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    u.set_password_with_stamp(new)
    u.save()
    # старые refresh-токены пользователя умирают — сессия на всех устройствах закрывается
    from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
    for t in OutstandingToken.objects.filter(user=u):
        BlacklistedToken.objects.get_or_create(token=t)
    from .admin_api import record_admin_audit
    record_admin_audit(request.user, 'set_password', u.username, 'Пароль сброшен администратором')
    return Response({'status': 'ok', 'username': u.username})

@api_view(['POST'])
@permission_classes([IsAdmin])
def delete_user_view(request):
    """Удаление аккаунта по нику (только админ). Нельзя удалить себя и суперпользователя."""
    username = (request.data.get('username') or '').strip()
    if not username:
        return Response({'error': 'Укажите ник'}, status=status.HTTP_400_BAD_REQUEST)
    if username.lower() == request.user.username.lower():
        return Response({'error': 'Нельзя удалить свой аккаунт'}, status=status.HTTP_400_BAD_REQUEST)
    u = User.objects.filter(username__iexact=username).first()
    if not u:
        return Response({'error': 'Пользователь с таким ником не найден'}, status=status.HTTP_404_NOT_FOUND)
    if u.is_superuser:
        return Response({'error': 'Нельзя удалить суперпользователя'}, status=status.HTTP_403_FORBIDDEN)
    # сотрудников (админов/стафф) может удалять только суперпользователь —
    # иначе помощник-админ смог бы удалить создавшего его администратора
    if (u.is_staff or getattr(u, 'role', None) == 'admin') and not request.user.is_superuser:
        return Response({'error': 'Сотрудников может удалить только суперпользователь'}, status=status.HTTP_403_FORBIDDEN)
    u.delete()
    from .admin_api import record_admin_audit
    record_admin_audit(request.user, 'delete_user', username, 'Аккаунт удалён')
    return Response({'status': 'ok', 'deleted': username})

@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def list_children_view(request):
    """Родитель: список его детей + краткая успеваемость (средний балл, классы).
    GET /api/auth/children/ -> [{id, username, first_name, classes:[{title,color,avg,graded,total}], avg, graded, total}]"""
    u = request.user
    if u.role != 'parent' and not ParentLink.objects.filter(parent=u).exists():
        return Response({'error': 'Только для родительского аккаунта'}, status=status.HTTP_403_FORBIDDEN)
    children = [l.student for l in ParentLink.objects.filter(parent=u).select_related('student').order_by('id')]
    from apps.classroom.models import Submission, Enrollment
    out = []
    for ch in children:
        enr_access = dict(
            Enrollment.objects.filter(student=ch).values_list('classroom_id', 'access_granted')
        )
        subs = Submission.objects.filter(
            student=ch, status__in=['submitted', 'late'],
            assignment__kind__isnull=False,
        ).select_related('assignment__classroom')
        classes_meta = {}
        scores = []
        total = 0
        for s in subs:
            room = s.assignment.classroom
            if room.is_paid and room.owner_id != ch.id:
                if not enr_access.get(room.id):
                    continue  # платный класс без доступа — прячем (согласовано с my_diary)
            total += 1
            c = classes_meta.setdefault(room.id, {'title': room.title, 'color': room.color, 'scores': [], 'total': 0})
            c['total'] += 1
            if s.score is not None:
                c['scores'].append(s.score)
                scores.append(s.score)
        classes = []
        for cid, c in classes_meta.items():
            classes.append({'classroom_id': cid, 'title': c['title'], 'color': c['color'],
                            'avg': round(sum(c['scores'])/len(c['scores']), 1) if c['scores'] else None,
                            'graded': len(c['scores']), 'total': c['total']})
        out.append({'id': ch.id, 'username': ch.username, 'first_name': ch.first_name or ch.username,
                    'total': total, 'graded': len(scores),
                    'avg': round(sum(scores)/len(scores), 1) if scores else None,
                    'classes': classes})
    return Response(out)

@api_view(['GET'])
@permission_classes([IsAdmin])
def parents_list_view(request):
    """Админ: все родители + их дети. GET /api/auth/parents/ -> [{id, username, first_name, email, children:[{id, username}]}]"""
    rows = []
    links = {}
    for l in ParentLink.objects.select_related('parent', 'student').order_by('id'):
        links.setdefault(l.parent_id, []).append({'id': l.student_id, 'username': l.student.username})
    for p in User.objects.filter(role='parent').order_by('id'):
        rows.append({
            'id': p.id,
            'username': p.username,
            'first_name': p.first_name,
            'email': p.email or '',
            'telegram_chat_id': p.telegram_chat_id or '',
            'date_joined': p.date_joined,
            'children': links.get(p.id, []),
        })
    return Response(rows)

@api_view(['POST'])
@permission_classes([IsAdmin])
def parents_create_view(request):
    """Админ создаёт родительский аккаунт: роль жёстко 'parent', ники и email уникальны."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as _VE
    raw_u = request.data.get('username')
    raw_p = request.data.get('password')
    raw_fn = request.data.get('first_name') or ''
    raw_email = request.data.get('email') or ''
    raw_school = request.data.get('school_name') or ''
    raw_region = request.data.get('region') or ''
    raw_tg = request.data.get('telegram_chat_id') or ''
    if not isinstance(raw_u, str) or not isinstance(raw_p, str) or not isinstance(raw_fn, str):
        return Response({'error': 'Некорректные данные'}, status=status.HTTP_400_BAD_REQUEST)
    username = raw_u.strip()
    password = raw_p
    first_name = raw_fn.strip()[:150]
    if len(username) < 3 or len(username) > 150:
        return Response({'error': 'Ник от 3 до 150 символов'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        _USERNAME_VALIDATOR(username)
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(username__iexact=username).exists():
        return Response({'error': 'Этот ник уже занят — придумай другой'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        email = normalize_and_validate_email(str(raw_email))
        school_name = _clean_person_name(str(raw_school), 'Школа', max_len=160)
        region = _clean_person_name(str(raw_region), 'Область / город', max_len=80)
        telegram_chat_id = validate_telegram_chat_id_value(str(raw_tg))
    except drf_serializers.ValidationError as exc:
        detail = exc.detail[0] if isinstance(exc.detail, list) else exc.detail
        return Response({'error': str(detail)}, status=status.HTTP_400_BAD_REQUEST)
    try:
        validate_password(password, user=User(username=username, email=email, first_name=first_name))
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    u = User.objects.create_user(
        username=username,
        email=email,
        password=password,
        role='parent',
        first_name=first_name,
        school_name=school_name,
        region=region,
        telegram_chat_id=telegram_chat_id,
    )
    return Response(
        {'status': 'ok', 'user': {'id': u.id, 'username': u.username, 'email': u.email, 'role': 'parent'}},
        status=status.HTTP_201_CREATED,
    )

@api_view(['POST'])
@permission_classes([IsAdmin])
def parents_link_view(request):
    """Админ привязывает/отвязывает ребёнка к родителю.
    {parent_username, student_username, action: 'link'|'unlink'}"""
    action = (request.data.get('action') or 'link').strip()
    parent_un = (request.data.get('parent_username') or '').strip()
    student_un = (request.data.get('student_username') or '').strip()
    parent = User.objects.filter(username__iexact=parent_un).first()
    student = User.objects.filter(username__iexact=student_un).first()
    if action == 'unlink':
        if not parent or not student:
            return Response({'error': 'Пользователь не найден'}, status=status.HTTP_404_NOT_FOUND)
        deleted, _ = ParentLink.objects.filter(parent=parent, student=student).delete()
        if not deleted:
            return Response({'error': 'Эта связка и так не существует'}, status=status.HTTP_400_BAD_REQUEST)
        from .admin_api import record_admin_audit
        record_admin_audit(request.user, 'parent_unlink', f'{parent.username} -/- {student.username}', 'Отвязка ребёнка')
        return Response({'status': 'ok', 'action': 'unlinked'})
    if not parent or parent.role != 'parent':
        return Response({'error': 'Родитель с таким ником не найден'}, status=status.HTTP_404_NOT_FOUND)
    if not student or student.role != 'student':
        return Response({'error': 'Ученик с таким ником не найден (привязать можно только аккаунт ученика)'}, status=status.HTTP_404_NOT_FOUND)
    link, created = ParentLink.objects.get_or_create(parent=parent, student=student)
    if created:
        from .admin_api import record_admin_audit
        record_admin_audit(request.user, 'parent_link', f'{parent.username} -> {student.username}', 'Привязка ребёнка')
    return Response({'status': 'ok', 'action': 'linked' if created else 'already', 'link_id': link.id})

@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def list_users(request):
    # только для аутентифицированных, скрываем email
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated'}, status=401)
    # не-админ видит только себя, админ — весь список (+поиск по нику ?q=)
    if request.user.role != 'admin' and not request.user.is_staff:
        return Response(UserSerializer([request.user], many=True).data)
    users = User.objects.all().order_by('id')
    q = (request.query_params.get('q') or '').strip()
    if q:
        users = users.filter(username__icontains=q)
    data = [{
        'id': u.id,
        'username': u.username,
        'email': u.email or '',
        'role': u.role,
        'grade': u.grade or '',
        'school_name': u.school_name or '',
        'is_staff': u.is_staff,
        'is_superuser': u.is_superuser,
        'date_joined': u.date_joined,
    } for u in users]
    return Response(data)
