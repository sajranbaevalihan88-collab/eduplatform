from django.core.cache import cache
from django.db.models import Count
from rest_framework import viewsets, permissions
from rest_framework.response import Response
from .models import Subject, Course
from .serializers import SubjectSerializer, CourseSerializer
from apps.accounts.permissions import AdminWriteMixin

SUBJECTS_CACHE_KEY = 'catalog:subjects:list:v1'


class SubjectViewSet(AdminWriteMixin, viewsets.ModelViewSet):
    queryset = Subject.objects.prefetch_related('courses').annotate(courses_count=Count('courses')).all()
    serializer_class = SubjectSerializer
    lookup_field = 'slug'
    permission_classes = [permissions.IsAuthenticated]
    # Для деплоя: предметов 6-20, не пагинируем — фронт всегда получает полный список без ?page
    pagination_class = None

    def list(self, request, *args, **kwargs):
        cached = cache.get(SUBJECTS_CACHE_KEY)
        if cached is not None:
            return Response(cached)
        resp = super().list(request, *args, **kwargs)
        cache.set(SUBJECTS_CACHE_KEY, resp.data, 60)
        return resp

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user if self.request.user.is_authenticated else None)
        cache.delete(SUBJECTS_CACHE_KEY)

    def perform_update(self, serializer):
        obj = self.get_object()
        is_admin = self.request.user.is_staff or getattr(self.request.user,'role',None)=='admin'
        if obj.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Только админ может править общие предметы")
        elif obj.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Только владелец")
        serializer.save()
        cache.delete(SUBJECTS_CACHE_KEY)

    def perform_destroy(self, instance):
        is_admin = self.request.user.is_staff or getattr(self.request.user,'role',None)=='admin'
        if instance.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Только админ")
        elif instance.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Только владелец")
        instance.delete()
        cache.delete(SUBJECTS_CACHE_KEY)

class CourseViewSet(AdminWriteMixin, viewsets.ModelViewSet):
    queryset = Course.objects.all()
    serializer_class = CourseSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        qs = super().get_queryset()
        subject = self.request.query_params.get('subject')
        if subject:
            qs = qs.filter(subject__slug=subject)
        return qs
