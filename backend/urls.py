import os
import posixpath
from django.contrib import admin
from django.http import Http404, HttpResponse, FileResponse
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.views.static import serve as static_serve
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    from django.db import connection
    from django.core.cache import cache
    db_ok = False
    cache_ok = False
    try:
        with connection.cursor() as cur:
            cur.execute('SELECT 1')
            cur.fetchone()
        db_ok = True
    except Exception:
        db_ok = False
    try:
        cache.set('health_probe', '1', 10)
        cache_ok = cache.get('health_probe') == '1'
    except Exception:
        cache_ok = False
    http_status = 200 if db_ok else 503
    return Response({
        "status": "ok" if db_ok else "degraded",
        "service": "EduPlatform API",
        "version": getattr(settings, 'APP_VERSION', '2.0.0'),
        "db": "ok" if db_ok else "error",
        "cache": "ok" if cache_ok else "degraded",
    }, status=http_status)


@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([])
def health_ready(request):
    """Readiness probe для оркестратора и безопасного деплоя: БД + Redis/кэш + отсутствие неприменённых миграций."""
    from django.db import connection
    from django.db.migrations.executor import MigrationExecutor
    from django.core.cache import cache

    db_ok = False
    cache_ok = False
    pending_migrations: int | None = None
    try:
        with connection.cursor() as cur:
            cur.execute('SELECT 1')
            cur.fetchone()
        db_ok = True
        executor = MigrationExecutor(connection)
        plan = executor.migration_plan(executor.loader.graph.leaf_nodes())
        pending_migrations = len(plan)
    except Exception:
        db_ok = False

    try:
        cache.set('health_ready_probe', '1', 10)
        cache_ok = cache.get('health_ready_probe') == '1'
    except Exception:
        cache_ok = False

    ready = db_ok and (pending_migrations == 0)
    return Response({
        "status": "ready" if ready else "not_ready",
        "service": "EduPlatform API",
        "version": getattr(settings, 'APP_VERSION', '2.0.0'),
        "db": "ok" if db_ok else "error",
        "cache": "ok" if cache_ok else "degraded",
        "pending_migrations": pending_migrations,
        "pgbouncer": bool(getattr(settings, 'USE_PGBOUNCER', False)),
    }, status=200 if ready else 503)


_PRIVATE_MEDIA_ROOTS = {'payment_receipts', 'uploads', 'achievements'}
_BLOCKED_MEDIA_EXTS = {'.svg', '.html', '.htm', '.js', '.mjs'}


def safe_public_media(request, subpath=''):
    """Безопасная раздача публичных медиа (аватары, баннеры и т.п.):
    нормализует путь, блокирует обход auth через /media/./payment_receipts/... и активные SVG/HTML.
    При промахе на диске (эфемерный диск Render после редеплоя) отдаёт файл из MediaBlob и восстанавливает на диск."""
    norm = posixpath.normpath('/' + (subpath or '').replace('\\', '/')).lstrip('/')
    if not norm or norm.startswith('..') or '/..' in norm:
        raise Http404()
    top = norm.split('/', 1)[0].lower()
    if top in _PRIVATE_MEDIA_ROOTS:
        raise Http404()
    ext = os.path.splitext(norm)[1].lower()
    if ext in _BLOCKED_MEDIA_EXTS:
        raise Http404()
    disk = os.path.join(str(getattr(settings, 'MEDIA_ROOT', 'media')), norm.replace('/', os.sep))
    if os.path.isfile(disk):
        resp = static_serve(request, norm, document_root=settings.MEDIA_ROOT)
        resp['X-Content-Type-Options'] = 'nosniff'
        resp['Cache-Control'] = 'public, max-age=86400'
        return resp
    try:
        from apps.content.models import MediaBlob
        from apps.content.views import _MEDIA_MIME
        blob = MediaBlob.objects.filter(key=norm).first()
        if blob and blob.data:
            raw = bytes(blob.data)
            try:
                os.makedirs(os.path.dirname(disk), exist_ok=True)
                with open(disk, 'wb') as fh:
                    fh.write(raw)
            except Exception:
                pass
            ctype = _MEDIA_MIME.get(ext, blob.mime or 'application/octet-stream')
            resp = HttpResponse(raw, content_type=ctype)
            resp['X-Content-Type-Options'] = 'nosniff'
            resp['Cache-Control'] = 'public, max-age=86400'
            return resp
    except Exception:
        pass
    raise Http404()


_docs_perms = [AllowAny] if (settings.DEBUG or getattr(settings, 'ENABLE_API_DOCS', False)) else [IsAdminUser]

urlpatterns = [
    path(getattr(settings, 'ADMIN_URL_PATH', 'admin/'), admin.site.urls),
    path('api/health/', health),
    path('api/health/ready/', health_ready),
    path('api/schema/', SpectacularAPIView.as_view(permission_classes=_docs_perms), name='api-schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='api-schema', permission_classes=_docs_perms), name='api-docs'),
    path('api/', include('apps.urls')),
]

# DB-backed медиа (переживает редеплои Render free): раньше fallback, иначе 404 с диска
# media_uploads, media_payment_receipts и media_achievements — приватные файлы строго за auth!
from apps.content.views import media_images, media_pdf, media_uploads, media_payment_receipts, media_achievements
urlpatterns += [
    path('media/pptx_images/<path:name>', media_images),
    path('media/pptx_pdf/<path:name>', media_pdf),
    path('media/uploads/<path:name>', media_uploads),
    path('media/payment_receipts/<path:name>', media_payment_receipts),
    path('media/achievements/<path:name>', media_achievements),
    path('media/<path:subpath>', safe_public_media),
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
