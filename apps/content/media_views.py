from rest_framework import viewsets, permissions, status, throttling
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser
from django.conf import settings
from .models import UploadedFile, Presentation, Slide, MediaBlob
from .serializers import UploadedFileSerializer, PresentationSerializer, SlideSerializer
from apps.accounts.permissions import TeacherWriteMixin
import os
import re
import threading
from django.http import HttpResponse, FileResponse, Http404

_SOFFICE_SEM = None
_SOFFICE_SEM_LOCK = threading.Lock()


def _get_soffice_semaphore():
    global _SOFFICE_SEM
    if _SOFFICE_SEM is None:
        with _SOFFICE_SEM_LOCK:
            if _SOFFICE_SEM is None:
                limit = max(1, int(getattr(settings, 'LIBREOFFICE_MAX_CONCURRENT', 2)))
                _SOFFICE_SEM = threading.BoundedSemaphore(limit)
    return _SOFFICE_SEM

_MEDIA_MIME = {'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif',
               '.webp':'image/webp','.pdf':'application/pdf',
               '.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8','.csv':'text/csv; charset=utf-8',
               '.doc':'application/msword',
               '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
               '.xls':'application/vnd.ms-excel',
               '.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
               '.ppt':'application/vnd.ms-powerpoint',
               '.pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation'}

def store_media_blob(rel_path, data):
    """Сохранить байты в MediaBlob (upsert). Не роняет вызывающий код."""
    try:
        if not data:
            return
        ext = os.path.splitext(rel_path)[1].lower()
        MediaBlob.objects.update_or_create(
            key=rel_path,
            defaults={'data': bytes(data),
                      'mime': _MEDIA_MIME.get(ext, 'application/octet-stream'),
                      'size': len(data)})
    except Exception:
        pass

def media_fallback(request, subpath):
    """Раздача /media/pptx_images/* и /media/pptx_pdf/*: сначала диск, при промахе — БД.
    Лечит эфемерный диск Render free: файлы переживают редеплои."""
    try:
        safe = (subpath or '').replace('\\', '/').strip('/')
        if not safe or '..' in safe.split('/') or safe.startswith('/'):
            raise Http404()
        if not (safe.startswith('pptx_images/') or safe.startswith('pptx_pdf/')):
            raise Http404()
        from django.conf import settings as _s
        ext = os.path.splitext(safe)[1].lower()
        # Никогда не раздаём SVG как активный image/svg+xml на том же origin (защита от Stored XSS)
        if ext == '.svg':
            raise Http404()
        ctype = _MEDIA_MIME.get(ext, 'application/octet-stream')
        disk = os.path.join(str(getattr(_s, 'MEDIA_ROOT', 'media')), safe)
        if os.path.isfile(disk):
            resp = FileResponse(open(disk, 'rb'), content_type=ctype)
            resp['Cache-Control'] = 'public, max-age=86400'
            resp['X-Content-Type-Options'] = 'nosniff'
            if ext == '.pdf':
                resp['Content-Security-Policy'] = 'sandbox'
            return resp
        try:
            blob = MediaBlob.objects.filter(key=safe).first()
        except Exception:
            blob = None
        if blob and blob.data:
            try:
                os.makedirs(os.path.dirname(disk), exist_ok=True)
                with open(disk, 'wb') as fh:
                    fh.write(bytes(blob.data))
            except Exception:
                pass
            resp = HttpResponse(bytes(blob.data), content_type=ctype)
            resp['Cache-Control'] = 'public, max-age=86400'
            resp['X-Content-Type-Options'] = 'nosniff'
            if ext == '.pdf':
                resp['Content-Security-Policy'] = 'sandbox'
            return resp
    except Http404:
        pass
    except Exception:
        pass
    raise Http404()

def media_images(request, name=''):
    return media_fallback(request, 'pptx_images/' + (name or ''))

def media_pdf(request, name=''):
    return media_fallback(request, 'pptx_pdf/' + (name or ''))

def media_uploads(request, name=''):
    """Раздача загруженных файлов (books/materials) с проверкой доступа:
    публичные — всем, приватные — только владельцу и админу. 404 вместо 403 (не раскрываем существование)."""
    safe = (name or '').replace('\\', '/').strip('/')
    if not safe or '..' in safe.split('/'):
        raise Http404()
    from .models import UploadedFile
    from django.contrib.auth.models import AnonymousUser
    uf = UploadedFile.objects.filter(file='uploads/' + safe).select_related('owner').first()
    if uf is None:
        raise Http404()
    user = _resolve_media_user(request)
    is_admin = user.is_authenticated and (user.is_staff or getattr(user, 'role', None) == 'admin')
    if not uf.is_public and not is_admin and (not user.is_authenticated or uf.owner_id != user.id):
        raise Http404()
    disk_path = os.path.join(str(getattr(settings, 'MEDIA_ROOT', 'media')), uf.file.name.replace('/', os.sep))
    # mime строго по расширению: uf.mime_type приходит от клиента (Content-Type запроса) и ему нельзя доверять
    ext = os.path.splitext(safe)[1].lower()
    ctype = _MEDIA_MIME.get(ext, 'application/octet-stream')
    resp = None
    try:
        if os.path.isfile(disk_path):
            resp = FileResponse(open(disk_path, 'rb'), content_type=ctype)
        else:
            # диск пуст (эфемерный на Render free) → восстановить из MediaBlob
            blob = MediaBlob.objects.filter(key='uploads/' + safe).first()
            if blob and blob.data:
                raw_bytes = bytes(blob.data)
                try:
                    os.makedirs(os.path.dirname(disk_path), exist_ok=True)
                    with open(disk_path, 'wb') as fh:
                        fh.write(raw_bytes)
                    resp = FileResponse(open(disk_path, 'rb'), content_type=ctype)
                except Exception:
                    resp = HttpResponse(raw_bytes, content_type=ctype)
            else:
                raise Http404()
    except Http404:
        raise
    except Exception:
        raise Http404()
    resp['X-Content-Type-Options'] = 'nosniff'
    resp['Cache-Control'] = 'private, max-age=3600'
    return resp


def _resolve_media_user(request):
    """Извлекает пользователя из сессии или Bearer JWT с проверкой password_changed_at."""
    user = request.user
    if user.is_authenticated:
        return user
    try:
        from apps.accounts.authentication import PasswordStampJWTAuthentication
        from rest_framework.exceptions import AuthenticationFailed
        try:
            result = PasswordStampJWTAuthentication().authenticate(request)
        except AuthenticationFailed:
            result = None
        if result and result[0].is_authenticated:
            return result[0]
    except Exception:
        pass
    return user


def media_achievements(request, name=''):
    """Защищённая раздача файлов достижений (/media/achievements/*):
    доступ только пользователям, которым разрешено смотреть портфолио ученика."""
    safe = (name or '').replace('\\', '/').strip('/')
    if not safe or '..' in safe.split('/'):
        raise Http404()
    user = _resolve_media_user(request)
    if not user or not user.is_authenticated:
        raise Http404()
    from apps.portfolio.models import Achievement
    from apps.portfolio.views import _can_view
    rel = 'achievements/' + safe
    ach = Achievement.objects.filter(file=rel).select_related('student').first()
    if ach is None or not _can_view(user, ach.student):
        raise Http404()
    ext = os.path.splitext(safe)[1].lower()
    if ext == '.svg':
        raise Http404()
    ctype = _MEDIA_MIME.get(ext, 'application/octet-stream')
    disk_path = os.path.join(str(getattr(settings, 'MEDIA_ROOT', 'media')), rel.replace('/', os.sep))
    resp = None
    if os.path.isfile(disk_path):
        resp = FileResponse(open(disk_path, 'rb'), content_type=ctype)
    else:
        blob = MediaBlob.objects.filter(key=rel).first()
        if blob and blob.data:
            resp = HttpResponse(bytes(blob.data), content_type=ctype)
        else:
            raise Http404()
    resp['X-Content-Type-Options'] = 'nosniff'
    resp['Cache-Control'] = 'private, max-age=3600'
    if ext == '.pdf':
        resp['Content-Security-Policy'] = 'sandbox'
    return resp


def media_payment_receipts(request, name=''):
    """Защищённая раздача чеков об оплате (/media/payment_receipts/*):
    доступ только самому студенту, владельцу класса или администратору. 404 при отказе."""
    safe = (name or '').replace('\\', '/').strip('/')
    if not safe or '..' in safe.split('/'):
        raise Http404()
    user = _resolve_media_user(request)
    if not user or not user.is_authenticated:
        raise Http404()
    from apps.classroom.models import Enrollment
    rel = 'payment_receipts/' + safe
    enr = Enrollment.objects.filter(receipt=rel).select_related('classroom', 'student').first()
    if enr is None:
        raise Http404()
    is_admin = user.is_staff or getattr(user, 'role', None) == 'admin'
    if not is_admin and user.id not in (enr.student_id, enr.classroom.owner_id):
        raise Http404()
    disk_path = os.path.join(str(getattr(settings, 'MEDIA_ROOT', 'media')), rel.replace('/', os.sep))
    ext = os.path.splitext(safe)[1].lower()
    ctype = _MEDIA_MIME.get(ext, 'application/octet-stream')
    if os.path.isfile(disk_path):
        resp = FileResponse(open(disk_path, 'rb'), content_type=ctype)
    else:
        blob = MediaBlob.objects.filter(key=rel).first()
        if blob and blob.data:
            raw = bytes(blob.data)
            try:
                os.makedirs(os.path.dirname(disk_path), exist_ok=True)
                with open(disk_path, 'wb') as fh:
                    fh.write(raw)
            except Exception:
                pass
            resp = HttpResponse(raw, content_type=ctype)
        else:
            raise Http404()
    resp['X-Content-Type-Options'] = 'nosniff'
    resp['Cache-Control'] = 'private, no-store'
    return resp


def _validate_upload(file_obj):
    if not file_obj:
        raise ValueError("Файл не передан")
    if file_obj.size == 0:
        raise ValueError("Пустой файл")
    if file_obj.size > 100 * 1024 * 1024:
        raise ValueError("Файл слишком большой (макс 100MB)")
    ext = os.path.splitext(file_obj.name)[1].lower()
    allowed_ext = getattr(settings, 'ALLOWED_UPLOAD_EXTENSIONS', [])
    if ext not in allowed_ext:
        raise ValueError(f"Недопустимое расширение {ext}. Разрешены: {', '.join(allowed_ext)}")
    # блокируем .html/.svg/.js которые могут содержать XSS
    if ext in ['.svg','.html','.htm','.js']:
        raise ValueError("Тип файла запрещен из соображений безопасности")
    # Проверка магических байтов содержимого (защита от подмены расширения)
    pos = file_obj.tell() if hasattr(file_obj, 'tell') else 0
    try:
        file_obj.seek(0)
        head = file_obj.read(16) or b''
        if ext == '.pdf':
            if not head.startswith(b'%PDF-'):
                raise ValueError("Содержимое файла не соответствует формату PDF")
        elif ext in ('.pptx', '.docx', '.xlsx'):
            if not head.startswith(b'PK\x03\x04') and not head.startswith(b'PK\x05\x06'):
                raise ValueError(f"Содержимое файла не соответствует формату {ext}")
        elif ext in ('.ppt', '.doc', '.xls'):
            if not (head.startswith(b'\xd0\xcf\x11\xe0') or head.startswith(b'PK\x03\x04') or head.startswith(b'PK\x05\x06')):
                raise ValueError(f"Содержимое файла не соответствует формату {ext}")
        elif ext in ('.png', '.jpg', '.jpeg', '.gif', '.webp'):
            from PIL import Image
            file_obj.seek(0)
            try:
                with Image.open(file_obj) as im:
                    im.verify()
                    fmt = (im.format or '').upper()
                if fmt not in ('PNG', 'JPEG', 'GIF', 'WEBP'):
                    raise ValueError("Неподдерживаемый формат изображения")
            except ValueError:
                raise
            except Exception:
                raise ValueError("Файл повреждён или не является корректным изображением")
    finally:
        try:
            file_obj.seek(pos)
        except Exception:
            pass
    return True

