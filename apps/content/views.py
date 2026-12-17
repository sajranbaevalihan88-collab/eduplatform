"""Фасад обратной совместимости для apps.content.views.

Логика разбита по доменным модулям:
- media_views.py — раздача медиа с проверкой прав, MediaBlob, валидация загрузок
- file_views.py — UploadedFileViewSet и превью PDF/DOCX/Excel
- presentation_views.py — PresentationViewSet, SlideViewSet, импорт/экспорт PPTX
"""
from .media_views import (  # noqa: F401
    _MEDIA_MIME,
    _get_soffice_semaphore,
    _resolve_media_user,
    _validate_upload,
    media_achievements,
    media_fallback,
    media_images,
    media_payment_receipts,
    media_pdf,
    media_uploads,
    store_media_blob,
)
from .file_views import (  # noqa: F401
    IsOwnerOrReadOnly,
    UploadedFileViewSet,
)
from .presentation_views import (  # noqa: F401
    PresentationViewSet,
    SlideViewSet,
)
