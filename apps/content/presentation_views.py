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
import traceback
from django.http import HttpResponse, FileResponse, Http404

from .media_views import _get_soffice_semaphore, _MEDIA_MIME, store_media_blob, _validate_upload
from .file_views import IsOwnerOrReadOnly

class PresentationViewSet(TeacherWriteMixin, viewsets.ModelViewSet):
    queryset = Presentation.objects.prefetch_related('slides').all().order_by('-updated_at')
    serializer_class = PresentationSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    teacher_extra_actions = frozenset({'import_pptx', 'slides', 'reorder', 'sync_slides'})

    def get_queryset(self):
        qs = super().get_queryset().select_related('subject', 'lesson')
        user = self.request.user
        from django.db.models import Q
        # гость: публичное + уроковое только из публичных опубликованных уроков
        # зарегистрированный: + своё (черновики/приватное — только владелец)
        if not user.is_authenticated:
            qs = qs.filter(Q(is_public=True) | Q(is_lesson_private=True, lesson__is_published=True, lesson__is_public=True))
        elif not (user.is_staff or getattr(user, 'role', None) == 'admin'):
            qs = qs.filter(Q(owner=user) | Q(is_public=True) | Q(is_lesson_private=True, lesson__is_published=True))
        # фильтр по is_public ?is_public=true/false (для профиля черновиков)
        is_pub = self.request.query_params.get('is_public')
        if is_pub is not None and is_pub != '':
            if is_pub.lower() in ('true','1','yes'):
                qs = qs.filter(is_public=True)
            elif is_pub.lower() in ('false','0','no'):
                qs = qs.filter(is_public=False)
        # фильтр по is_lesson_private
        is_lesson = self.request.query_params.get('is_lesson_private')
        if is_lesson is not None and is_lesson != '':
            if is_lesson.lower() in ('true','1','yes'):
                qs = qs.filter(is_lesson_private=True)
            elif is_lesson.lower() in ('false','0','no'):
                qs = qs.filter(is_lesson_private=False)
        # фильтр по предмету ?subject=slug
        subject_slug = self.request.query_params.get('subject')
        if subject_slug:
            qs = qs.filter(subject__slug=subject_slug)
        # фильтр по владельцу ?owner=me
        owner_filter = self.request.query_params.get('owner')
        if owner_filter == 'me' and user.is_authenticated:
            qs = qs.filter(owner=user)
        return qs

    def perform_create(self, serializer):
        is_pub_raw = self.request.data.get('is_public')
        if is_pub_raw is not None:
            is_pub = str(is_pub_raw).lower() not in ('false','0','no')
        else:
            is_pub = True
        is_lesson_raw = self.request.data.get('is_lesson_private')
        is_lesson = str(is_lesson_raw).lower() in ('true','1','yes') if is_lesson_raw is not None else False
        lesson = serializer.validated_data.get('lesson')
        if lesson is not None:
            self._check_lesson_link(lesson)
        serializer.save(owner=self.request.user if self.request.user.is_authenticated else None, is_public=is_pub, is_lesson_private=is_lesson)

    def _check_lesson_link(self, lesson):
        # привязать контент можно только к своему уроку (админу — к любому)
        user = self.request.user
        is_admin = user.is_authenticated and (user.is_staff or getattr(user, 'role', None) == 'admin')
        if not is_admin and (not user.is_authenticated or (lesson.owner_id is not None and lesson.owner_id != user.id)):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Можно привязать только к своему уроку")

    def perform_update(self, serializer):
        obj = self.get_object()
        is_admin = self.request.user.is_staff or getattr(self.request.user, 'role', None) == 'admin'
        if obj.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Можно редактировать только свои презентации")
        elif obj.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Можно редактировать только свои презентации")
        serializer.save()

    def perform_destroy(self, instance):
        is_admin = self.request.user.is_staff or getattr(self.request.user, 'role', None) == 'admin'
        if instance.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Можно удалять только свои презентации")
        elif instance.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Можно удалять только свои презентации")
        instance.delete()

    @action(detail=False, methods=['post'], url_path='import', parser_classes=[MultiPartParser, FormParser], permission_classes=[permissions.IsAuthenticated])
    def import_pptx(self, request):
        """Загрузка .pptx/.ppt/.pdf как презентации с сохранением оригинального дизайна.
        Делегирует конвейер парсинга в apps.content.services.pptx_import."""
        from .services.pptx_import import import_presentation_file
        return import_presentation_file(self, request)

    @action(detail=True, methods=['get','post'])
    def slides(self, request, pk=None):
        pres = self.get_object()
        if request.method == 'GET':
            slides = pres.slides.all()
            return Response(SlideSerializer(slides, many=True).data)
        # POST create slide — только владелец/админ
        is_admin = request.user.is_authenticated and (request.user.is_staff or getattr(request.user, 'role', None) == 'admin')
        if pres.owner_id is None:
            if not is_admin:
                return Response({'error': 'Нет прав'}, status=403)
        elif not request.user.is_authenticated or (pres.owner_id != request.user.id and not is_admin):
            return Response({'error': 'Нет прав'}, status=403)
        data = request.data.copy()
        data['presentation'] = pres.id
        # auto order
        if 'order' not in data:
            data['order'] = pres.slides.count()
        ser = SlideSerializer(data=data)
        if ser.is_valid():
            ser.save()
            return Response(ser.data, status=201)
        return Response(ser.errors, status=400)

    @action(detail=True, methods=['post'])
    def reorder(self, request, pk=None):
        pres = self.get_object()
        # проверка владельца (owner=None — только админ)
        is_admin = request.user.is_authenticated and (getattr(request.user, 'role', None) == 'admin' or request.user.is_staff)
        if pres.owner_id is None:
            if not is_admin:
                return Response({'error':'Нет прав'}, status=403)
        elif not request.user.is_authenticated or (pres.owner_id != request.user.id and not is_admin):
            return Response({'error':'Нет прав'}, status=403)
        order = request.data.get('order', [])  # list of slide ids
        # валидация: только слайды этой презентации
        valid_ids = set(pres.slides.values_list('id', flat=True))
        for idx, sid in enumerate(order):
            if sid in valid_ids:
                Slide.objects.filter(id=sid, presentation=pres).update(order=idx)
        return Response({'status':'ok'})

    @action(detail=True, methods=['post'], url_path='sync_slides')
    def sync_slides(self, request, pk=None):
        """Атомарная замена всех слайдов презентации в одной транзакции (без риска потери данных при обрыве)."""
        from django.db import transaction
        pres = self.get_object()
        is_admin = request.user.is_authenticated and (getattr(request.user, 'role', None) == 'admin' or request.user.is_staff)
        if pres.owner_id is None:
            if not is_admin:
                return Response({'error': 'Нет прав'}, status=403)
        elif not request.user.is_authenticated or (pres.owner_id != request.user.id and not is_admin):
            return Response({'error': 'Нет прав'}, status=403)
        slides_data = request.data.get('slides')
        if not isinstance(slides_data, list):
            return Response({'error': 'slides должен быть списком'}, status=400)
        if len(slides_data) > 150:
            return Response({'error': 'Слишком много слайдов (макс 150)'}, status=400)
        new_objs = []
        for idx, item in enumerate(slides_data):
            if not isinstance(item, dict):
                continue
            raw_bg_img = str(item.get('bg_image') or '')
            low_bg_img = raw_bg_img.strip().lower()
            if low_bg_img.startswith('javascript:') or low_bg_img.startswith('data:image/svg') or len(raw_bg_img) > 600_000:
                raw_bg_img = ''
            try:
                w = max(0, min(10000, int(item.get('width') or 0)))
            except (TypeError, ValueError):
                w = 0
            try:
                h = max(0, min(10000, int(item.get('height') or 0)))
            except (TypeError, ValueError):
                h = 0
            new_objs.append(Slide(
                presentation=pres,
                order=idx,
                background=str(item.get('background') or '#FFFFFF')[:500],
                background_type=str(item.get('background_type') or 'solid')[:20],
                gradient=str(item.get('gradient') or '')[:1200],
                bg_image=raw_bg_img,
                layout=str(item.get('layout') or 'blank')[:30],
                transition=str(item.get('transition') or 'fade')[:30],
                width=w,
                height=h,
                content=item.get('content') if isinstance(item.get('content'), dict) else {'blocks': []},
                notes=str(item.get('notes') or '')[:5000],
            ))
        with transaction.atomic():
            pres.slides.all().delete()
            if new_objs:
                Slide.objects.bulk_create(new_objs)
        return Response(SlideSerializer(pres.slides.all().order_by('order', 'id'), many=True).data)

    @action(detail=False, methods=['post'], url_path='export_pptx', permission_classes=[permissions.IsAuthenticated], throttle_classes=[throttling.UserRateThrottle])
    def export_pptx_payload(self, request):
        """POST /api/presentations/export_pptx/ — генерирует настоящий файл .pptx прямо из редактора (только авторизованным)."""
        from urllib.parse import quote
        import logging
        from .pptx_export import build_pptx_bytes
        title = str(request.data.get('title') or 'Презентация').strip() or 'Презентация'
        slides_data = request.data.get('slides')
        if not isinstance(slides_data, list):
            return Response({'error': 'slides должен быть списком'}, status=400)
        if len(slides_data) > 120:
            return Response({'error': 'Слишком много слайдов (макс 120)'}, status=400)
        try:
            data = build_pptx_bytes(title, slides_data)
        except Exception:
            logging.getLogger(__name__).exception('export_pptx_payload failed')
            return Response({'error': 'Ошибка экспорта PPTX'}, status=500)
        safe_fname = re.sub(r'[\\/:*?"<>|\r\n]+', '_', title)[:80].strip() or 'presentation'
        resp = HttpResponse(
            data,
            content_type='application/vnd.openxmlformats-officedocument.presentationml.presentation',
        )
        resp['Content-Disposition'] = f"attachment; filename=\"presentation.pptx\"; filename*=UTF-8''{quote(safe_fname + '.pptx')}"
        return resp

    @action(detail=True, methods=['get'], url_path='export_pptx', permission_classes=[permissions.AllowAny])
    def export_pptx(self, request, pk=None):
        """GET /api/presentations/<id>/export_pptx/ — скачать сохранённую презентацию в формате .pptx."""
        from urllib.parse import quote
        import logging
        from .pptx_export import build_pptx_bytes
        pres = self.get_object()
        slides_data = [
            {
                'background': s.background,
                'backgroundType': s.background_type,
                'gradient': s.gradient,
                'bgImage': s.bg_image,
                'content': s.content or {},
                'notes': s.notes or '',
                'layout': s.layout,
                'transition': s.transition,
            }
            for s in pres.slides.all().order_by('order', 'id')
        ]
        try:
            data = build_pptx_bytes(pres.title, slides_data)
        except Exception:
            logging.getLogger(__name__).exception('export_pptx failed pres=%s', pres.id)
            return Response({'error': 'Ошибка экспорта PPTX'}, status=500)
        safe_fname = re.sub(r'[\\/:*?"<>|\r\n]+', '_', pres.title or 'presentation')[:80].strip() or 'presentation'
        resp = HttpResponse(
            data,
            content_type='application/vnd.openxmlformats-officedocument.presentationml.presentation',
        )
        resp['Content-Disposition'] = f"attachment; filename=\"presentation.pptx\"; filename*=UTF-8''{quote(safe_fname + '.pptx')}"
        return resp

    @action(detail=False, methods=['post'], url_path='export-html', permission_classes=[permissions.IsAuthenticated], throttle_classes=[throttling.UserRateThrottle])
    def export_html_payload(self, request):
        """POST /api/presentations/export-html/ — автономный офлайн HTML прямо из редактора."""
        from urllib.parse import quote
        import logging
        from .services.html_export import build_slides_html

        title = str(request.data.get('title') or 'Презентация').strip() or 'Презентация'
        description = str(request.data.get('description') or '').strip()
        slides_data = request.data.get('slides')
        if not isinstance(slides_data, list):
            return Response({'error': 'slides должен быть списком'}, status=400)
        if len(slides_data) > 150:
            return Response({'error': 'Слишком много слайдов (макс 150)'}, status=400)
        author = (f'{request.user.first_name} {request.user.last_name}').strip() or request.user.username
        try:
            html_str = build_slides_html(title=title, slides_data=slides_data, description=description, author=author)
        except Exception:
            logging.getLogger(__name__).exception('export_html_payload failed')
            return Response({'error': 'Ошибка экспорта HTML'}, status=500)
        safe_fname = re.sub(r'[\\/:*?"<>|\r\n]+', '_', title)[:80].strip() or 'presentation'
        resp = HttpResponse(html_str.encode('utf-8'), content_type='text/html; charset=utf-8')
        resp['Content-Disposition'] = (
            f"attachment; filename=\"presentation.html\"; filename*=UTF-8''{quote(safe_fname + '.html')}"
        )
        resp['X-Content-Type-Options'] = 'nosniff'
        return resp

    @action(detail=True, methods=['get'], url_path='export-html', permission_classes=[permissions.AllowAny])
    def export_html(self, request, pk=None):
        """GET /api/presentations/<id>/export-html/ — скачать автономный офлайн HTML-файл презентации."""
        from urllib.parse import quote
        import logging
        from .services.html_export import build_presentation_html

        pres = self.get_object()
        user = request.user
        is_staff_or_admin = bool(
            user and user.is_authenticated and (user.is_staff or getattr(user, 'role', None) == 'admin')
        )
        is_owner = bool(user and user.is_authenticated and pres.owner_id is not None and pres.owner_id == user.id)
        is_public_lesson = bool(
            pres.is_lesson_private
            and pres.lesson_id is not None
            and getattr(pres.lesson, 'is_published', False)
            and (getattr(pres.lesson, 'is_public', False) or (user and user.is_authenticated))
        )
        if not (pres.is_public or is_owner or is_staff_or_admin or is_public_lesson):
            return Response({'error': 'Нет доступа к приватной презентации'}, status=403)

        try:
            html_str = build_presentation_html(pres)
        except Exception:
            logging.getLogger(__name__).exception('export_html failed pres=%s', pres.id)
            return Response({'error': 'Ошибка экспорта HTML'}, status=500)
        safe_fname = re.sub(r'[\\/:*?"<>|\r\n]+', '_', pres.title or 'presentation')[:80].strip() or 'presentation'
        resp = HttpResponse(html_str.encode('utf-8'), content_type='text/html; charset=utf-8')
        resp['Content-Disposition'] = (
            f"attachment; filename=\"presentation.html\"; filename*=UTF-8''{quote(safe_fname + '.html')}"
        )
        resp['X-Content-Type-Options'] = 'nosniff'
        return resp

class SlideViewSet(TeacherWriteMixin, viewsets.ModelViewSet):
    queryset = Slide.objects.select_related('presentation', 'presentation__lesson').all()
    serializer_class = SlideSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        from django.db.models import Q
        if not user.is_authenticated:
            return qs.filter(
                Q(presentation__is_public=True)
                | Q(presentation__is_lesson_private=True, presentation__lesson__is_published=True, presentation__lesson__is_public=True)
            )
        if user.is_staff or getattr(user, 'role', None) == 'admin':
            return qs
        return qs.filter(
            Q(presentation__owner=user)
            | Q(presentation__is_public=True)
            | Q(presentation__is_lesson_private=True, presentation__lesson__is_published=True)
        )

    def perform_create(self, serializer):
        pres = serializer.validated_data.get('presentation')
        is_admin = self.request.user.is_authenticated and (getattr(self.request.user, 'role', None) == 'admin' or self.request.user.is_staff)
        if pres is not None:
            if pres.owner_id is None:
                if not is_admin:
                    from rest_framework.exceptions import PermissionDenied
                    raise PermissionDenied("Нет прав на добавление слайдов")
            elif not self.request.user.is_authenticated or (pres.owner_id != self.request.user.id and not is_admin):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Нет прав на добавление слайдов")
        serializer.save()

    def perform_update(self, serializer):
        obj = self.get_object()
        is_admin = self.request.user.is_authenticated and (getattr(self.request.user, 'role', None) == 'admin' or self.request.user.is_staff)
        for target_pres in (obj.presentation, serializer.validated_data.get('presentation')):
            if target_pres is None:
                continue
            owner_id = target_pres.owner_id
            if owner_id is None:
                if not is_admin:
                    from rest_framework.exceptions import PermissionDenied
                    raise PermissionDenied("Нет прав")
            elif not self.request.user.is_authenticated or (owner_id != self.request.user.id and not is_admin):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Нет прав")
        serializer.save()

    def perform_destroy(self, instance):
        is_admin = self.request.user.is_authenticated and (getattr(self.request.user, 'role', None) == 'admin' or self.request.user.is_staff)
        owner_id = instance.presentation.owner_id if instance.presentation else None
        if owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Нет прав")
        elif not self.request.user.is_authenticated or (owner_id != self.request.user.id and not is_admin):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Нет прав")
        instance.delete()
