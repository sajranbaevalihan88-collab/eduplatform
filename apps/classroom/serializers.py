import os
import re
from rest_framework import serializers
from .models import (
    Classroom, Enrollment, Assignment, Submission,
    Announcement, AnnouncementComment, LabCompletion,
)

MAX_SUBMISSION_ATTACHMENTS = 6
MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024
ALLOWED_ATTACHMENT_MIMES = {
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
}
_EXT_TO_ATTACHMENT_MIME = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
}
_SAFE_MEDIA_URL_RE = re.compile(r'^/(?:api/)?media/[A-Za-z0-9_./-]+$')
_SAFE_SLUG_RE = re.compile(r'^[a-zA-Z0-9_-]{1,80}$')


def validate_attachments(raw):
    """Валидация списка вложений ДЗ: [{url, name, mime, size}].
    Разрешены ТОЛЬКО безопасные внутренние /media/... или /api/media/... URL,
    форматы jpeg/png/webp/pdf, макс 6 файлов на сдачу."""
    if raw is None:
        return []
    if not isinstance(raw, list):
        raise serializers.ValidationError('attachments должен быть списком файлов')
    if len(raw) > MAX_SUBMISSION_ATTACHMENTS:
        raise serializers.ValidationError(f'Максимум {MAX_SUBMISSION_ATTACHMENTS} файлов на одну сдачу')
    cleaned = []
    for item in raw:
        if not isinstance(item, dict):
            raise serializers.ValidationError('Каждый файл должен быть объектом {url, name, mime, size}')
        url = str(item.get('url') or '').strip()
        if (
            not url
            or len(url) > 500
            or '//' in url
            or '\\' in url
            or '..' in url.split('/')
            or not _SAFE_MEDIA_URL_RE.match(url)
        ):
            raise serializers.ValidationError(
                'Недопустимый URL вложения: разрешены только внутренние /media/... или /api/media/...'
            )
        ext = os.path.splitext(url)[1].lower()
        inferred_mime = _EXT_TO_ATTACHMENT_MIME.get(ext)
        if not inferred_mime:
            raise serializers.ValidationError('Допустимы только файлы JPEG, PNG, WEBP или PDF')
        mime = str(item.get('mime') or inferred_mime).strip().lower()
        if mime not in ALLOWED_ATTACHMENT_MIMES:
            raise serializers.ValidationError('Допустимы только форматы image/jpeg, image/png, image/webp или application/pdf')
        name = os.path.basename(str(item.get('name') or os.path.basename(url)).strip())[:180] or os.path.basename(url)
        raw_size = item.get('size', 0)
        try:
            size = int(raw_size)
        except (TypeError, ValueError):
            size = 0
        if size < 0 or size > MAX_ATTACHMENT_BYTES:
            raise serializers.ValidationError('Размер файла не должен превышать 8 МБ')
        cleaned.append({'url': url, 'name': name, 'mime': mime, 'size': size})
    return cleaned


class ClassroomSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source='owner.username', read_only=True, default='')
    owner_first_name = serializers.CharField(source='owner.first_name', read_only=True, default='')
    owner_username = serializers.CharField(source='owner.username', read_only=True, default='')
    subject_name = serializers.CharField(source='subject.name', read_only=True, default='')
    members_count = serializers.SerializerMethodField()
    assignments_count = serializers.SerializerMethodField()
    students = serializers.SerializerMethodField()
    my_status = serializers.SerializerMethodField()
    pending_count = serializers.SerializerMethodField()
    # код приглашения видит ТОЛЬКО владелец (как в Google Classroom) — SerializerMethodField
    invite_code = serializers.SerializerMethodField()
    code_fmt = serializers.SerializerMethodField()

    def get_members_count(self, obj):
        return len(obj.enrollments.all())

    def get_assignments_count(self, obj):
        ann = getattr(obj, 'assignments_count_ann', None)
        if ann is not None:
            return ann
        return obj.assignments.count()

    def _is_owner(self, obj):
        u = self.context.get('request').user if self.context.get('request') else None
        return bool(u and u.is_authenticated and (obj.owner_id == u.id or u.is_staff or getattr(u, 'role', None) == 'admin'))

    def get_students(self, obj):
        return [e.student.username for e in obj.enrollments.all() if e.student]

    def get_invite_code(self, obj):
        return obj.invite_code if self._is_owner(obj) else None

    def get_code_fmt(self, obj):
        return obj.code_fmt if self._is_owner(obj) else None

    class Meta:
        model = Classroom
        fields = ['id', 'title', 'description', 'subject', 'subject_name', 'owner', 'owner_name',
                  'owner_first_name', 'owner_username', 'students', 'invite_code', 'code_fmt', 'color', 'created_at',
                  'members_count', 'assignments_count', 'is_paid', 'price', 'payment_details',
                  'payment_qr', 'my_status', 'pending_count']
        read_only_fields = ['id', 'owner', 'invite_code', 'created_at']

    def get_my_status(self, obj):
        """owner | active | pending | None — статус текущего пользователя в классе.
        pending = платный класс и оплата ещё не подтверждена владельцем."""
        u = self.context.get('request').user if self.context.get('request') else None
        if not u or not u.is_authenticated:
            return None
        if obj.owner_id == u.id:
            return 'owner'
        e = next((enr for enr in obj.enrollments.all() if enr.student_id == u.id), None)
        if not e:
            return None
        if obj.is_paid and not e.access_granted:
            return 'pending'
        return 'active'

    def get_pending_count(self, obj):
        if not obj.is_paid:
            return 0
        return sum(1 for enr in obj.enrollments.all() if not enr.access_granted)


class EnrollmentSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.username', read_only=True, default='')
    student_first_name = serializers.CharField(source='student.first_name', read_only=True, default='')
    # статус под платный класс адаптирован: не оплатил -> 'pending' независимо от legacy-поля
    status = serializers.SerializerMethodField()

    class Meta:
        model = Enrollment
        fields = ['id', 'classroom', 'student', 'student_name', 'student_first_name', 'status', 'access_granted',
                  'receipt', 'receipt_at', 'paid_requested_at', 'created_at']
        read_only_fields = ['id', 'created_at']

    def get_status(self, obj):
        if obj.classroom.is_paid and not obj.access_granted:
            return 'pending'
        return obj.status if obj.status == 'active' else 'active'


class AssignmentSerializer(serializers.ModelSerializer):
    title = serializers.CharField(read_only=True)
    topic_title = serializers.CharField(source='topic.title', read_only=True, default='')
    topic_criteria = serializers.CharField(source='topic.description', read_only=True, default='')
    assigned_to_name = serializers.CharField(source='assigned_to.username', read_only=True, default='')
    object_id = serializers.SerializerMethodField()
    submitted_count = serializers.IntegerField(read_only=True, default=0)
    graded_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Assignment
        fields = ['id', 'classroom', 'kind', 'lesson', 'test', 'title', 'object_id', 'manual_title', 'url',
                  'target_slug', 'target_config',
                  'topic', 'topic_title', 'topic_criteria', 'assigned_to', 'assigned_to_name', 'instructions', 'deadline',
                  'max_score', 'created_at', 'submitted_count', 'graded_count']
        read_only_fields = ['id', 'created_at']

    def get_object_id(self, obj):
        if obj.kind == 'lesson' and obj.lesson_id:
            return obj.lesson_id
        if obj.kind == 'test' and obj.test_id:
            return obj.test_id
        return None

    def _field(self, attrs, name, default=''):
        """значение поля: из данных, иначе с существующего объекта (update), иначе default"""
        v = attrs.get(name)
        if v is None and self.instance is not None:
            v = getattr(self.instance, name, default)
        return v if v is not None else default

    def validate(self, attrs):
        kind = attrs.get('kind', getattr(self.instance, 'kind', None))
        if 'target_config' in attrs and attrs['target_config'] is not None and not isinstance(attrs['target_config'], dict):
            raise serializers.ValidationError({'target_config': 'Ожидается JSON-объект'})
        if kind == 'manual':
            title = str(self._field(attrs, 'manual_title') or '').strip()
            if not title:
                raise serializers.ValidationError({'manual_title': 'Назови колонку журнала'})
            return attrs
        if kind == 'link':
            if not str(self._field(attrs, 'manual_title') or '').strip():
                attrs['manual_title'] = 'Видео/ссылка'
            if not str(self._field(attrs, 'url') or '').strip():
                raise serializers.ValidationError({'url': 'Вставь ссылку на видео или материал'})
            return attrs
        if kind == 'write':
            if not str(self._field(attrs, 'manual_title') or '').strip():
                raise serializers.ValidationError({'manual_title': 'Назови задание'})
            return attrs
        if kind == 'lab3d':
            slug = str(self._field(attrs, 'target_slug') or '').strip().lower()
            if not slug or not _SAFE_SLUG_RE.match(slug):
                raise serializers.ValidationError({'target_slug': 'Выбери 3D-лабораторию или симулятор'})
            attrs['target_slug'] = slug
            if not str(self._field(attrs, 'manual_title') or '').strip():
                attrs['manual_title'] = Assignment.LAB3D_TITLES.get(slug, '3D-лаборатория')
            return attrs
        if kind == 'duo':
            slug = str(self._field(attrs, 'target_slug') or '').strip().lower()
            if not slug or not _SAFE_SLUG_RE.match(slug):
                raise serializers.ValidationError({'target_slug': 'Выбери интерактивный курс'})
            attrs['target_slug'] = slug
            if not str(self._field(attrs, 'manual_title') or '').strip():
                attrs['manual_title'] = Assignment.DUO_TITLES.get(slug, 'Интерактивный курс')
            return attrs
        if kind == 'code':
            slug = str(self._field(attrs, 'target_slug') or '').strip().lower()
            if slug and not _SAFE_SLUG_RE.match(slug):
                raise serializers.ValidationError({'target_slug': 'Некорректный идентификатор задачи по коду'})
            if slug:
                attrs['target_slug'] = slug
            if not str(self._field(attrs, 'manual_title') or '').strip():
                attrs['manual_title'] = f'Задача по коду ({slug})' if slug else 'Задача по коду'
            return attrs
        lesson = attrs.get('lesson') or (self.instance.lesson if self.instance else None)
        test = attrs.get('test') or (self.instance.test if self.instance else None)
        if kind == 'lesson' and not lesson:
            raise serializers.ValidationError({'lesson': 'Выбери урок для задания'})
        if kind == 'test' and not test:
            raise serializers.ValidationError({'test': 'Выбери тест для задания'})
        if kind not in ('lesson', 'test'):
            raise serializers.ValidationError({'kind': 'kind: lesson, test, manual, link, write, lab3d, duo или code'})
        return attrs


class SubmissionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.username', read_only=True, default='')
    assignment_title = serializers.CharField(source='assignment.title', read_only=True, default='')

    class Meta:
        model = Submission
        fields = ['id', 'assignment', 'student', 'student_name', 'assignment_title',
                  'status', 'score', 'mark', 'answer', 'attachments', 'attempt', 'created_at', 'updated_at']
        read_only_fields = ['id', 'student', 'status', 'score', 'attempt', 'created_at', 'updated_at']

    def validate_attachments(self, value):
        return validate_attachments(value)


class LabCompletionSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True, default='')
    pct = serializers.SerializerMethodField()

    def get_pct(self, obj):
        if not obj.max_score:
            return 100
        return round((obj.score / obj.max_score) * 100)

    class Meta:
        model = LabCompletion
        fields = [
            'id', 'user', 'username', 'lab_slug', 'lab_title',
            'score', 'max_score', 'pct', 'tasks_completed', 'total_tasks',
            'duration_sec', 'details', 'completed_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'username', 'pct', 'completed_at', 'updated_at']


class AnnouncementSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source='author.username', read_only=True, default='')
    comments_count = serializers.SerializerMethodField()

    def get_comments_count(self, obj):
        ann = getattr(obj, 'comments_count_ann', None)
        if ann is not None:
            return ann
        return obj.comments.count()

    class Meta:
        model = Announcement
        fields = ['id', 'classroom', 'author', 'author_name', 'text', 'created_at', 'comments_count']
        read_only_fields = ['id', 'author', 'created_at']


class AnnouncementCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source='author.username', read_only=True, default='')

    class Meta:
        model = AnnouncementComment
        fields = ['id', 'announcement', 'author', 'author_name', 'text', 'created_at']
        read_only_fields = ['id', 'author', 'created_at']
