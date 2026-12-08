from rest_framework import generics, permissions, status, throttling
from rest_framework.response import Response
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.conf import settings
from .serializers import RegisterSerializer, UserSerializer, MeUpdateSerializer
from .permissions import IsAdmin
from .models import ParentLink

User = get_user_model()
_USERNAME_VALIDATOR = UnicodeUsernameValidator()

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
    text_fields = {'username', 'email', 'first_name', 'last_name', 'bio', 'banner_preset', 'banner_position'}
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
        validate_password(password, user=User(username=username, first_name=first_name))
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    role = 'admin' if kind == 'assistant' else 'teacher'
    u = User.objects.create_user(
        username=username, password=password, role=role, first_name=first_name,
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
    """Админ: все родители + их дети. GET /api/auth/parents/ -> [{id, username, first_name, children:[{id, username}]}]"""
    rows = []
    links = {}
    for l in ParentLink.objects.select_related('parent', 'student').order_by('id'):
        links.setdefault(l.parent_id, []).append({'id': l.student_id, 'username': l.student.username})
    for p in User.objects.filter(role='parent').order_by('id'):
        rows.append({'id': p.id, 'username': p.username, 'first_name': p.first_name,
                     'date_joined': p.date_joined, 'children': links.get(p.id, [])})
    return Response(rows)

@api_view(['POST'])
@permission_classes([IsAdmin])
def parents_create_view(request):
    """Админ создаёт родительский аккаунт: роль жёстко 'parent', ники уникальны."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as _VE
    raw_u = request.data.get('username')
    raw_p = request.data.get('password')
    raw_fn = request.data.get('first_name') or ''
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
        validate_password(password, user=User(username=username, first_name=first_name))
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    u = User.objects.create_user(username=username, password=password, role='parent', first_name=first_name)
    return Response({'status': 'ok', 'user': {'id': u.id, 'username': u.username, 'role': 'parent'}}, status=status.HTTP_201_CREATED)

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
    data = [{'id': u.id, 'username': u.username, 'role': u.role,
             'is_staff': u.is_staff, 'is_superuser': u.is_superuser,
             'date_joined': u.date_joined} for u in users]
    return Response(data)
