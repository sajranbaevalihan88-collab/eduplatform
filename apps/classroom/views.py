import io
import os
import re
import uuid
from django.conf import settings as django_settings
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError, NotFound
from django.contrib.auth import get_user_model
from .models import (
    Classroom, Enrollment, Assignment, Submission,
    Announcement, AnnouncementComment, LabCompletion,
)
from apps.school.views import SchoolMixin
from backend.pagination import DefaultPagination
from .serializers import (
    ClassroomSerializer, EnrollmentSerializer, AssignmentSerializer,
    SubmissionSerializer, AnnouncementSerializer, AnnouncementCommentSerializer,
    LabCompletionSerializer, validate_attachments,
    MAX_SUBMISSION_ATTACHMENTS, MAX_ATTACHMENT_BYTES,
)

User = get_user_model()
_LAB_SLUG_RE = re.compile(r'^[a-z0-9_-]{1,64}$')
_HW_IMG_FORMAT_MAP = {
    'JPEG': ('image/jpeg', '.jpg'),
    'PNG': ('image/png', '.png'),
    'WEBP': ('image/webp', '.webp'),
}


def _clamp_int(val, lo, hi, default=0):
    try:
        n = int(float(val))
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, n))


def _is_admin(u):
    return bool(u and u.is_authenticated and (u.is_staff or getattr(u, 'role', None) == 'admin'))


def _is_teacher(u):
    return bool(u and u.is_authenticated and (u.is_staff or getattr(u, 'role', None) in ('teacher', 'admin')))


def _visible_classrooms(user):
    qs = Classroom.objects.select_related('owner', 'subject').all()
    if not user or not user.is_authenticated:
        return qs.none()
    if _is_admin(user):
        return qs
    if getattr(user, 'role', None) == 'parent':
        return qs.filter(enrollments__student__child_links__parent=user).distinct()
    return qs.filter(Q(owner=user) | Q(enrollments__student=user)).distinct()


def _pay_qr_data_uri(room, include_code=False):
    """QR-код с реквизитами оплаты курса (PNG data-URI). Сканируется любым банковским приложением."""
    try:
        import base64, io
        import qrcode
    except Exception:
        return ''
    try:
        price = str(room.price) if room.price is not None else '0'
        lines = [
            f"Оплата курса «{room.title}» — {price} сом",
            f"Реквизиты: {room.payment_details or 'уточните у учителя'}",
        ]
        if include_code:
            lines.append(f"Код класса: {room.code_fmt}")
        lines.append("EduPlatform")
        text = '\n'.join(lines)
        img = qrcode.make(text, box_size=8, border=2)
        buf = io.BytesIO()
        img.save(buf, format='PNG')
        return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return ''


def _active_enrollments(room):
    """Активные ученики класса (для платного — только с подтверждённой оплатой access_granted=True)."""
    if room.is_paid:
        return room.enrollments.filter(access_granted=True)
    return room.enrollments.all()


def _parse_int_param(val, field_name='id'):
    if val is None or val == '':
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        raise ValidationError({field_name: 'Ожидается целое число'})


class ClassroomPagination(DefaultPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 200


class ClassroomViewSet(SchoolMixin, viewsets.ModelViewSet):
    serializer_class = ClassroomSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = ClassroomPagination

    def get_queryset(self):
        qs = _visible_classrooms(self.request.user).prefetch_related('enrollments__student').annotate(
            assignments_count_ann=Count('assignments', distinct=True)
        )
        mine = self.request.query_params.get('mine')
        if mine == 'teach':
            qs = qs.filter(owner=self.request.user)
        elif mine == 'study':
            qs = qs.filter(enrollments__student=self.request.user)

        search = (self.request.query_params.get('search') or
                  self.request.query_params.get('q') or
                  self.request.query_params.get('nickname') or '').strip()
        if search:
            qs = qs.filter(
                Q(owner__username__icontains=search) |
                Q(owner__first_name__icontains=search) |
                Q(owner__last_name__icontains=search) |
                Q(enrollments__student__username__icontains=search) |
                Q(enrollments__student__first_name__icontains=search) |
                Q(enrollments__student__last_name__icontains=search) |
                Q(title__icontains=search)
            ).distinct()
        return qs

    def perform_create(self, serializer):
        if not _is_teacher(self.request.user):
            raise PermissionDenied('Классы создают учителя')
        serializer.save(owner=self.request.user)

    def _get_owned(self):
        obj = self.get_object()
        u = self.request.user
        if not (_is_admin(u) or obj.owner_id == u.id):
            raise PermissionDenied('Только владелец класса')
        return obj

    def perform_update(self, serializer):
        obj = self._get_owned()
        was_paid = bool(obj.is_paid)
        updated = serializer.save()
        # Если класс перевели из платного в бесплатный — снимаем блокировку доступа у учеников
        if was_paid and not updated.is_paid:
            updated.enrollments.exclude(access_granted=True).update(
                access_granted=True, paid_requested_at=None, status='active'
            )

    def perform_destroy(self, instance):
        self._get_owned()
        instance.delete()

    @action(detail=False, methods=['post'])
    def join(self, request):
        """Вход по коду. Нормализуем дефисы (ABC-1234 -> ABC1234) и
        ограничиваем перебор: не больше 15 попыток в час на пользователя."""
        if getattr(request.user, 'role', None) == 'parent':
            raise PermissionDenied('Родители видят классы своих детей автоматически в разделе «Мои дети»')
        from django.core.cache import cache
        key = f'cls-join:{request.user.id}'
        used = cache.get(key, 0)
        if used >= 15:
            raise PermissionDenied('Слишком много попыток. Подожди час и попробуй снова.')
        cache.set(key, used + 1, 3600)
        code = str(request.data.get('code') or '').strip().upper().replace('-', '').replace(' ', '')
        if not code:
            raise ValidationError({'code': 'Введи код приглашения'})
        try:
            room = Classroom.objects.get(invite_code=code)
        except Classroom.DoesNotExist:
            raise NotFound('Класс с таким кодом не найден')
        if room.owner_id == request.user.id:
            return Response(ClassroomSerializer(room, context={'request': request}).data)
        # платный класс: вступивший сразу «ждёт оплаты» (access_granted=False) —
        # увидит QR и кнопку «Я оплатил»; бесплатный — сразу активен
        Enrollment.objects.get_or_create(classroom=room, student=request.user,
                                         defaults={'access_granted': not room.is_paid})
        return Response(ClassroomSerializer(room, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def leave(self, request, pk=None):
        room = self.get_object()
        if room.owner_id == request.user.id:
            raise ValidationError({'detail': 'Владелец не может покинуть свой класс'})
        Enrollment.objects.filter(classroom=room, student=request.user).delete()
        return Response({'ok': True})

    @action(detail=True, methods=['post'])
    def regenerate_code(self, request, pk=None):
        from .models import gen_code
        room = self._get_owned()
        for _ in range(20):
            code = gen_code()
            if not Classroom.objects.filter(invite_code=code).exists():
                room.invite_code = code
                room.save(update_fields=['invite_code'])
                break
        return Response({'invite_code': room.invite_code})

    @action(detail=True, methods=['get'])
    def members(self, request, pk=None):
        room = self.get_object()
        u = request.user
        is_owner_or_admin = _is_admin(u) or room.owner_id == u.id
        if not is_owner_or_admin and not room.has_access(u):
            raise PermissionDenied('Нет доступа к списку участников класса')
        qs = room.enrollments.select_related('student', 'classroom').all()
        data = EnrollmentSerializer(qs, many=True).data
        if not is_owner_or_admin:
            # Скрываем чужие чеки оплаты и статусы оплаты от одноклассников
            for row in data:
                if row.get('student') != u.id:
                    row['receipt'] = None
                    row['receipt_at'] = None
                    row['paid_requested_at'] = None
                    row['access_granted'] = None
        return Response(data)

    @action(detail=True, methods=['post'])
    def add_member(self, request, pk=None):
        room = self._get_owned()
        username = str(request.data.get('username') or '').strip()
        if not username:
            raise ValidationError({'username': 'Введи логин ученика'})
        from django.contrib.auth import get_user_model
        try:
            user = get_user_model().objects.get(username=username)
        except get_user_model().DoesNotExist:
            raise NotFound(f'Пользователь {username} не найден')
        if user.id == room.owner_id:
            raise ValidationError({'username': 'Это владелец класса'})
        if getattr(user, 'role', None) != 'student':
            raise ValidationError({'username': 'В класс можно добавлять только учеников'})
        # Безопасность: чужого ученика не может принудительно зачислить учитель (иначе утекают оценки/портфолио).
        # Зачисление доступно администратору либо если ученик уже учится у этого учителя в другом классе.
        is_admin = _is_admin(request.user)
        my_students = set(Enrollment.objects.filter(classroom__owner=room.owner_id).values_list('student_id', flat=True))
        if not is_admin and user.id not in my_students:
            raise PermissionDenied('Аккаунт уже существует — пусть ученик вступит по коду класса')
        Enrollment.objects.update_or_create(classroom=room, student=user,
                                            defaults={'status': 'active', 'access_granted': True})
        return Response({'ok': True, 'username': user.username})

    @action(detail=True, methods=['get'])
    def pay_info(self, request, pk=None):
        """Информация об оплате + QR-код. Доступно участникам, включая ожидающих оплату."""
        room = self.get_object()
        if not room.is_member(request.user):
            raise PermissionDenied('Ты не участник класса')
        my = 'owner' if room.owner_id == request.user.id else None
        my_receipt = ''
        if not my:
            e = room.enrollments.filter(student=request.user).first()
            if e:
                my = 'pending' if (room.is_paid and not e.access_granted) else 'active'
                my_receipt = e.receipt.url if e.receipt else ''
        is_owner_or_admin = _is_admin(request.user) or room.owner_id == request.user.id
        return Response({
            'is_paid': room.is_paid, 'price': room.price,
            'payment_details': room.payment_details, 'title': room.title,
            'code_fmt': room.code_fmt if is_owner_or_admin else '', 'my_status': my, 'my_receipt': my_receipt,
            # СВОЙ QR учителя приоритетнее: ученики сканируют его в приложении банка
            'payment_qr': (room.payment_qr.url if room.payment_qr else ''),
            'qr': _pay_qr_data_uri(room, include_code=is_owner_or_admin) if room.is_paid else '',
        })

    @action(detail=True, methods=['post'])
    def payment_receipt(self, request, pk=None):
        """Студент отправляет скрин чека/перевода. Многократно: можно заменить."""
        room = self.get_object()
        if not room.is_paid:
            raise ValidationError({'detail': 'Класс бесплатный — чек не нужен'})
        e = room.enrollments.filter(student=request.user).first()
        if not e:
            raise NotFound('Сначала присоединись к классу по коду')
        if e.access_granted:
            raise ValidationError({'detail': 'Оплата уже подтверждена'})
        f = request.FILES.get('file')
        if not f:
            raise ValidationError({'file': 'Приложи скрин чека'})
        from apps.common.safety import validate_image_file
        validate_image_file(f, max_mb=5)
        old_name = e.receipt.name if e.receipt else ''
        raw_bytes = f.read()
        f.seek(0)
        e.receipt = f
        e.receipt_at = timezone.now()
        e.paid_requested_at = e.paid_requested_at or e.receipt_at
        e.save(update_fields=['receipt', 'receipt_at', 'paid_requested_at'])
        try:
            from apps.content.views import store_media_blob
            if raw_bytes and e.receipt and e.receipt.name:
                store_media_blob(e.receipt.name.replace('\\', '/').strip('/'), raw_bytes)
        except Exception:
            pass
        if old_name and old_name != (e.receipt.name if e.receipt else ''):
            try:
                e.receipt.storage.delete(old_name)
            except Exception:
                pass
        return Response({'ok': True, 'receipt': e.receipt.url, 'receipt_at': e.receipt_at})

    @action(detail=True, methods=['post', 'delete'])
    def payment_qr_upload(self, request, pk=None):
        """Загрузить / удалить скрин QR из приложения банка (только владелец).
        POST multipart: file=<изображение>; DELETE — убрать."""
        room = self._get_owned()
        if request.method == 'DELETE':
            if room.payment_qr:
                room.payment_qr.delete(save=True)
            return Response({'ok': True, 'payment_qr': ''})
        f = request.FILES.get('file')
        if not f:
            raise ValidationError({'file': 'Приложи изображение QR'})
        from apps.common.safety import validate_image_file
        validate_image_file(f, max_mb=5)
        old_name = room.payment_qr.name if room.payment_qr else ''
        raw_bytes = f.read()
        f.seek(0)
        room.payment_qr = f
        room.save(update_fields=['payment_qr'])
        try:
            from apps.content.views import store_media_blob
            if raw_bytes and room.payment_qr and room.payment_qr.name:
                store_media_blob(room.payment_qr.name.replace('\\', '/').strip('/'), raw_bytes)
        except Exception:
            pass
        if old_name and old_name != (room.payment_qr.name if room.payment_qr else ''):
            try:
                room.payment_qr.storage.delete(old_name)
            except Exception:
                pass
        return Response({'ok': True, 'payment_qr': room.payment_qr.url})

    @action(detail=True, methods=['post'])
    def request_paid_access(self, request, pk=None):
        """Ученик нажал «Я оплатил» — уходит в очередь подтверждения к учителю."""
        room = self.get_object()
        if not room.is_paid:
            raise ValidationError({'detail': 'Класс бесплатный'})
        e = room.enrollments.filter(student=request.user).first()
        if not e:
            raise NotFound('Сначала присоединись к классу по коду')
        e.paid_requested_at = timezone.now()
        e.save(update_fields=['paid_requested_at'])
        return Response({'ok': True, 'status': e.status})

    @action(detail=True, methods=['get'])
    def pending_payments(self, request, pk=None):
        """Очередь «Я оплатил» для владельца: чек + время, доступ ещё не открыт."""
        room = self._get_owned()
        qs = (room.enrollments.filter(paid_requested_at__isnull=False)
              .filter(Q(access_granted=False) | Q(access_granted__isnull=True))
              .select_related('student').order_by('paid_requested_at'))
        return Response([{'id': e.id, 'student': e.student_id, 'student_name': e.student.username,
                          'paid_requested_at': e.paid_requested_at,
                          'receipt': (e.receipt.url if e.receipt else ''),
                          'receipt_at': e.receipt_at} for e in qs])

    @action(detail=True, methods=['post'])
    def approve_payment(self, request, pk=None):
        """Подтвердить оплату ученика → доступ к курсу."""
        room = self._get_owned()
        sid = _parse_int_param(request.data.get('student'), 'student')
        if sid is None:
            raise ValidationError({'student': 'Укажите id ученика'})
        e = room.enrollments.filter(student_id=sid).first()
        if not e:
            raise NotFound('Ученик не найден')
        e.access_granted = True
        e.status = 'active'
        e.save(update_fields=['access_granted', 'status'])
        return Response({'ok': True, 'student': e.student_id, 'status': 'active'})

    @action(detail=True, methods=['post'])
    def decline_payment(self, request, pk=None):
        """Отклонить (деньги не пришли) — закрываем доступ снова."""
        room = self._get_owned()
        sid = _parse_int_param(request.data.get('student'), 'student')
        if sid is None:
            raise ValidationError({'student': 'Укажите id ученика'})
        e = room.enrollments.filter(student_id=sid).first()
        if not e:
            raise NotFound('Ученик не найден')
        e.access_granted = False
        e.paid_requested_at = None
        e.save(update_fields=['access_granted', 'paid_requested_at'])
        return Response({'ok': True})

    @action(detail=True, methods=['post'])
    def remove_member(self, request, pk=None):
        room = self._get_owned()
        username = str(request.data.get('username') or '').strip()
        from django.contrib.auth import get_user_model
        try:
            user = get_user_model().objects.get(username=username)
        except get_user_model().DoesNotExist:
            raise NotFound(f'Пользователь {username} не найден')
        Enrollment.objects.filter(classroom=room, student=user).delete()
        return Response({'ok': True})

    @action(detail=True, methods=['get'])
    def gradebook(self, request, pk=None):
        room = self._get_owned()
        # в журнал идут только те, кому открыт доступ (для платного — оплатившие)
        students = list(_active_enrollments(room).select_related('student').all())
        assignments = list(room.assignments.select_related('lesson', 'test').order_by('deadline', '-created_at', 'id'))
        # колонки журнала: сначала автозадания с дедлайнами, ручные — после, по порядку создания
        assignments.sort(key=lambda a: (
            1 if a.kind == 'manual' else 0,
            a.deadline.timestamp() if a.deadline else 0,
            a.id))
        subs = Submission.objects.filter(assignment__in=assignments).select_related('student')
        sub_map = {(s.assignment_id, s.student_id): s for s in subs}
        now = timezone.now()
        max_by_a = {a.id: (a.max_score or 100) for a in assignments}
        cells = []
        vals_by_s = {e.student.id: [] for e in students}
        pcts_by_s = {e.student.id: [] for e in students}
        vals_by_a = {a.id: [] for a in assignments}
        for a in assignments:
            a_max = max_by_a[a.id]
            for e in students:
                sid = e.student.id
                sub = sub_map.get((a.id, sid))
                sc = sub.score if sub else None
                cells.append({
                    'assignment': a.id,
                    'student': sid,
                    'status': (sub.status if sub else ('overdue' if (a.deadline and a.deadline < now) else 'pending')),
                    'score': sc,
                    'mark': (sub.mark if sub else ''),
                    'answer': ((sub.answer or '')[:4000] if sub else ''),
                    'attachments': (sub.attachments or [] if sub else []),
                })
                if sc is not None:
                    vals_by_s[sid].append(sc)
                    pcts_by_s[sid].append(round((sc / a_max) * 100, 1))
                    vals_by_a[a.id].append(sc)
        avgs_s = {str(sid): (round(sum(v) / len(v), 1) if v else None) for sid, v in vals_by_s.items()}
        avgs_s_pct = {str(sid): (round(sum(v) / len(v), 1) if v else None) for sid, v in pcts_by_s.items()}
        avgs_a = {str(aid): (round(sum(v) / len(v), 1) if v else None) for aid, v in vals_by_a.items()}
        return Response({
            'students': [{'id': e.student.id, 'username': e.student.username, 'first_name': e.student.first_name or ''} for e in students],
            'assignments': [{'id': a.id, 'title': a.title, 'kind': a.kind,
                             'target_slug': a.target_slug,
                             'deadline': a.deadline, 'max_score': a.max_score} for a in assignments],
            'cells': cells,
            'avg_student': avgs_s,
            'avg_student_pct': avgs_s_pct,
            'avg_assignment': avgs_a,
        })

    @action(detail=True, methods=['post'])
    def gradebook_score(self, request, pk=None):
        """Ручная оценка в журнале: {assignment, student, score|null} (owner-only)."""
        import math
        room = self._get_owned()
        a_id = request.data.get('assignment')
        s_id = request.data.get('student')
        try:
            a = room.assignments.get(pk=int(a_id))
        except (Assignment.DoesNotExist, TypeError, ValueError):
            raise NotFound('Колонка не найдена')
        try:
            e = room.enrollments.get(student_id=int(s_id))
        except (Enrollment.DoesNotExist, TypeError, ValueError):
            raise NotFound('Ученик не найден')
        raw = request.data.get('score')
        # Текстовая пометка («нб», «зч», «осв»…) — вместо цифры. score обнуляем, попытку и ответ не трогаем.
        raw_mark = str(request.data.get('mark') or '').strip()
        if raw_mark:
            if len(raw_mark) > 8:
                raise ValidationError({'mark': 'Не длиннее 8 символов'})
            sub, _ = Submission.objects.update_or_create(
                assignment=a, student=e.student,
                defaults={'status': 'submitted', 'score': None, 'mark': raw_mark})
            return Response(SubmissionSerializer(sub).data)
        if raw is None or raw == '':
            existing = Submission.objects.filter(assignment=a, student=e.student).first()
            if existing:
                if (existing.answer or '').strip() or existing.attempt_id or (existing.attachments or []):
                    existing.score = None
                    existing.mark = ''
                    existing.save(update_fields=['score', 'mark', 'updated_at'])
                else:
                    existing.delete()
            return Response({'ok': True, 'assignment': a.id, 'student': e.student.id, 'score': None})
        try:
            score = float(str(raw).replace(',', '.'))
        except (TypeError, ValueError):
            raise ValidationError({'score': 'Число'})
        if not math.isfinite(score):
            raise ValidationError({'score': 'Введите корректное число'})
        if score < 0:
            raise ValidationError({'score': 'Не меньше 0'})
        if score > (a.max_score or 0):
            raise ValidationError({'score': f'Не больше {a.max_score}'})
        sub, _ = Submission.objects.update_or_create(
            assignment=a, student=e.student,
            defaults={'status': 'submitted', 'score': score, 'mark': ''})
        return Response(SubmissionSerializer(sub).data)

    @action(detail=True, methods=['get'])
    def my_tasks(self, request, pk=None):
        """Задания класса со статусом текущего ученика (или ребёнка родителя: ?student=<ник>).
        Персональные (assigned_to) — только себе/своему ребёнку."""
        room = self.get_object()
        if not room.has_access(request.user):
            raise PermissionDenied('Ты не участник класса')
        assignments = list(room.assignments.exclude(kind='manual').order_by('deadline', '-created_at', 'id'))
        u = request.user
        role = getattr(u, 'role', None)
        target_student = u
        if role == 'parent':
            from apps.accounts.models import ParentLink
            nick = (request.query_params.get('student') or '').strip()
            if nick:
                stu = User.objects.filter(username__iexact=nick).first()
                if not stu or not ParentLink.objects.filter(parent=u, student=stu).exists():
                    raise PermissionDenied('Этот ученик не привязан к вашему аккаунту')
                target_student = stu
            else:
                # первый привязанный ребёнок, состоящий в этом классе
                link = ParentLink.objects.filter(parent=u, student__enrollments__classroom=room).select_related('student').first()
                if link:
                    target_student = link.student
        if role not in ('teacher', 'admin') and not getattr(u, 'is_staff', False):
            assignments = [a for a in assignments if not a.assigned_to_id or a.assigned_to_id == target_student.id]
        sub_map = {s.assignment_id: s for s in Submission.objects.filter(
            assignment__in=assignments, student=target_student)}
        now = timezone.now()
        out = []
        for a in assignments:
            s = sub_map.get(a.id)
            if s:
                st = s.status
            elif a.deadline and a.deadline < now:
                st = 'overdue'
            else:
                st = 'pending'
            out.append({'id': a.id, 'title': a.title, 'kind': a.kind,
                        'object_id': (a.lesson_id if a.kind == 'lesson' else
                                      a.test_id if a.kind == 'test' else a.id),
                        'target_slug': a.target_slug,
                        'target_config': a.target_config,
                        'deadline': a.deadline, 'status': st,
                        'score': s.score if s else None,
                        'attachments_count': len(s.attachments or []) if s else 0})
        return Response(out)

    @action(detail=False, methods=['get'])
    def my_diary(self, request):
        """Дневник ученика: все сдачи с оценками/пометками по всем классам + средние.
        Отдельного расписания нет — дата = момент сдачи/оценки (updated_at).
        Родитель: GET /classrooms/my_diary/?student=<ник> — дневник привязанного ребёнка."""
        u = request.user
        if u.role == 'parent':
            from apps.accounts.models import ParentLink
            nick = (request.query_params.get('student') or '').strip()
            student = User.objects.filter(username__iexact=nick).first() if nick else None
            if not student or not ParentLink.objects.filter(parent=u, student=student).exists():
                return Response({'error': 'Этот ученик не привязан к вашему аккаунту'}, status=403)
        else:
            student = u
        subs = (Submission.objects
                .filter(student=student, status__in=['submitted', 'late'])
                .select_related('assignment__classroom', 'assignment__classroom__subject', 'assignment__lesson', 'assignment__test')
                .order_by('-updated_at'))
        enr_access = dict(
            Enrollment.objects.filter(student=student).values_list('classroom_id', 'access_granted')
        )
        rows = []
        per_class = {}
        for s in subs:
            a = s.assignment
            room = a.classroom
            if room.is_paid and room.owner_id != student.id:
                if not enr_access.get(room.id):
                    continue  # платный класс без доступа — из дневника прячем
            rows.append({
                'classroom_id': room.id, 'classroom_title': room.title, 'classroom_color': room.color,
                'subject': room.subject.name if room.subject_id else '', 'subject_id': room.subject_id,
                'assignment_id': a.id, 'title': a.title, 'kind': a.kind,
                'score': s.score, 'mark': s.mark, 'status': s.status,
                'max_score': a.max_score, 'deadline': a.deadline,
                'date': s.updated_at, 'has_answer': bool(s.answer),
            })
            c = per_class.setdefault(room.id, {'title': room.title, 'color': room.color,
                                               'subject': room.subject.name if room.subject_id else '',
                                               'subject_id': room.subject_id,
                                               'scores': [], 'graded': 0, 'total': 0})
            if s.score is not None:
                c['scores'].append(s.score)
                c['graded'] += 1
            c['total'] += 1
        classes = []
        for cid, c in per_class.items():
            avg = round(sum(c['scores']) / len(c['scores']), 1) if c['scores'] else None
            c_subject, c_subject_id = c['subject'], c['subject_id']
            classes.append({'classroom_id': cid, 'title': c['title'], 'color': c['color'],
                            'subject': c_subject, 'subject_id': c_subject_id,
                            'avg': avg, 'graded': c['graded'], 'total': c['total']})
        return Response({'rows': rows, 'classes': classes})

    @action(detail=True, methods=['post'])
    def ai_report(self, request, pk=None):
        """Отчёт учителю по классу (автогенерация), честный офлайн-фолбэк.
        POST /api/classrooms/{id}/ai_report/ -> {report, source, stats}"""
        room = self._get_owned()
        students = list(_active_enrollments(room).select_related('student').all())
        assignments = list(room.assignments.select_related('lesson', 'test').all())
        subs = list(Submission.objects.filter(assignment__in=assignments).select_related('student', 'assignment'))
        test_ids = [a.test_id for a in assignments if a.kind == 'test' and a.test_id]
        per_student = {e.student_id: {'username': e.student.username, 'scores': [], 'done': 0, 'late': 0, 'missed': 0, 'attempts': []} for e in students}
        done_pairs = set()
        for s in subs:
            done_pairs.add((s.assignment_id, s.student_id))
            ps = per_student.get(s.student_id)
            if not ps:
                continue
            if s.score is not None:
                ps['scores'].append(s.score)
            if s.status == 'submitted':
                ps['done'] += 1
            elif s.status == 'late':
                ps['late'] += 1
        now = timezone.now()
        for a in assignments:
            for e in students:
                if (a.id, e.student_id) not in done_pairs:
                    overdue = bool(a.deadline and a.deadline < now)
                    key = 'missed' if overdue else 'pending'
                    ps = per_student.get(e.student_id)
                    if ps:
                        ps[key] = ps.get(key, 0) + 1
        if test_ids and per_student:
            from apps.assessments.models import TestAttempt
            for att in TestAttempt.objects.filter(test_id__in=test_ids, user_id__in=list(per_student.keys())).order_by('-created_at'):
                ps = per_student.get(att.user_id)
                if ps and att.score is not None and len(ps['attempts']) < 6:
                    ps['attempts'].append(round(att.score, 1))
        stats_students = []
        for sid, ps in per_student.items():
            avg = round(sum(ps['scores']) / len(ps['scores']), 1) if ps['scores'] else None
            stats_students.append({'username': ps['username'], 'avg': avg,
                                   'done': ps['done'], 'late': ps['late'],
                                   'missed': ps.get('missed', 0), 'pending': ps.get('pending', 0),
                                   'recent_attempts': ps['attempts']})
        stats = {'classroom': room.title, 'students_count': len(students),
                 'assignments_count': len(assignments), 'students': stats_students}
        from apps.school.views import _build_teacher_student_analysis
        analysis = _build_teacher_student_analysis(request.user, classroom_id=room.id)
        stats['analysis'] = analysis
        from django.conf import settings as _dj
        from apps.assessments.services.gemini_text import generate_text
        import json as _json
        facts = _json.dumps({
            'classroom': room.title,
            'students': [{
                'username': s['username'],
                'first_name': s['first_name'],
                'avg_pct': s['avg_pct'],
                'kr_grade': s['kr_grade'],
                'grades': [f"{g['title']}: {g['score']}/{g['max_score']}" for g in s['grades'] if g['score'] is not None],
                'gaps': [g['title'] for g in s['gap_topics']],
                'missed': s['missed_count'],
                'absent': s['attendance']['absent'],
                'needs_pull_up': s['needs_pull_up'],
            } for s in analysis['students']],
        }, ensure_ascii=False)
        prompt = (
            "Ты — ассистент учителя. Собери живой аналитический отчёт по классу из данных JSON. "
            "Формат: markdown-lite текст с эмодзи, строго такие секции:\n"
            "🏆 Кто как учится и лидеры (имена, у кого какие оценки и средний балл)\n"
            "⚠️ Кого нужно подтянуть (кто отстаёт, у кого низкие оценки/пропуски и по каким темам)\n"
            "💡 Советы учителю (персональные рекомендации по ученикам и темам для повторения)\n"
            "✅ План действий на следующую неделю (2-3 конкретных шага)\n"
            "Правила: только реальные имена/цифры из данных, БЕЗ выдумок; дружелюбно и по делу.\n\nДАННЫЕ:\n" + facts
        )
        text, used = generate_text(prompt, getattr(_dj, 'GEMINI_API_KEY', ''), getattr(_dj, 'GEMINI_MODEL', ''))
        if text:
            return Response({'report': text[:6000], 'source': f'gemini:{used}', 'stats': stats})
        # офлайн-фолбэк: честные числа, оценки каждого ученика, кого подтянуть и советы
        a_students = analysis['students']
        leaders = [s for s in a_students if s['status_level'] == 'leader']
        pull_up = [s for s in a_students if s['needs_pull_up']]
        lines = [f"📊 Класс «{room.title}»: {len(students)} учеников, заданий {len(assignments)}"]
        if leaders:
            lines.append('🏆 Отличники и лидеры: ' + ', '.join(
                f"{s['first_name'] or s['username']} (ср. {s['avg_pct']}%, оценка «{s['kr_grade']}»)" for s in leaders[:5]
            ))
        if pull_up:
            lines.append('⚠️ Кого нужно подтянуть:')
            for s in pull_up[:8]:
                gr_str = ', '.join(f"{g['title']}: {g['score']}/{g['max_score']}" for g in s['grades'] if g['score'] is not None)[:100]
                lines.append(
                    f"  • {s['first_name'] or s['username']} (@{s['username']}) — "
                    f"ср. {s['avg_pct'] if s['avg_pct'] is not None else 'нет оценок'}% (оценка КР «{s['kr_grade'] or '—'}»). "
                    f"Оценки: {gr_str or 'нет сданных'}. Совет: {s['advice']}"
                )
        late_total = sum(s.get('late', 0) for s in stats_students)
        missed_total = sum(s.get('missed', 0) for s in stats_students)
        lines.append(f"⏰ Сдали с опозданием: {late_total} • пропустили дедлайн: {missed_total}")
        lines.append('💡 Советы учителю: назначьте персональные задания ученикам из списка «Кого нужно подтянуть» и разберите темы с пробелами (<50%).')
        return Response({'report': '\n'.join(lines), 'source': 'offline', 'stats': stats})

    @action(detail=True, methods=['get'])
    def leaderboard(self, request, pk=None):
        """Рейтинг учеников внутри класса (XP по сданным заданиям и среднему баллу)."""
        room = self.get_object()
        if not room.has_access(request.user):
            raise PermissionDenied('Нет доступа к рейтингу этого класса')
        enrollments = list(
            _active_enrollments(room).select_related('student').all()
        )
        assignments = list(room.assignments.all())
        max_by_a = {a.id: (a.max_score or 100) for a in assignments}
        total_tasks = len(assignments)
        subs = Submission.objects.filter(assignment__in=assignments)
        by_student = {}
        for s in subs:
            by_student.setdefault(s.student_id, []).append(s)

        rows = []
        for e in enrollments:
            st = e.student
            st_subs = by_student.get(st.id, [])
            pcts = [
                min(100.0, max(0.0, (s.score / max_by_a.get(s.assignment_id, 100)) * 100.0))
                for s in st_subs if s.score is not None
            ]
            completed = len(st_subs)
            avg_pct = round(sum(pcts) / len(pcts), 1) if pcts else 0.0
            xp = int(round(avg_pct * completed))
            full_name = f"{st.first_name or ''} {st.last_name or ''}".strip()
            rows.append({
                'student_id': st.id,
                'username': st.username,
                'display_name': full_name or st.username,
                'avg_pct': avg_pct,
                'completed': completed,
                'total_tasks': total_tasks,
                'xp': xp,
            })

        rows.sort(key=lambda r: (-r['xp'], -r['avg_pct'], -r['completed'], r['display_name']))
        my_rank = None
        for idx, row in enumerate(rows, start=1):
            row['rank'] = idx
            if row['student_id'] == request.user.id:
                my_rank = idx
        return Response({
            'classroom_id': room.id,
            'classroom_title': room.title,
            'total_tasks': total_tasks,
            'my_rank': my_rank,
            'entries': rows,
        })

    @action(detail=False, methods=['get'])
    def tournament(self, request):
        """Турнирная таблица видимых пользователю классов (средний балл и активность)."""
        rooms = list(_visible_classrooms(request.user).select_related('owner', 'subject')[:50])
        if not rooms:
            return Response({'standings': []})
        room_ids = [r.id for r in rooms]
        enroll_counts = {}
        for e in Enrollment.objects.filter(classroom_id__in=room_ids).filter(Q(classroom__is_paid=False) | Q(access_granted=True)).values('classroom_id'):
            enroll_counts[e['classroom_id']] = enroll_counts.get(e['classroom_id'], 0) + 1
        subs = Submission.objects.filter(
            assignment__classroom_id__in=room_ids, score__isnull=False
        ).select_related('assignment')
        room_pcts = {}
        for s in subs:
            cid = s.assignment.classroom_id
            m = s.assignment.max_score or 100
            pct = min(100.0, max(0.0, (s.score / m) * 100.0))
            room_pcts.setdefault(cid, []).append(pct)

        standings = []
        for r in rooms:
            pcts = room_pcts.get(r.id, [])
            st_cnt = enroll_counts.get(r.id, 0)
            avg_pct = round(sum(pcts) / len(pcts), 1) if pcts else 0.0
            total_xp = int(round(sum(pcts)))
            standings.append({
                'classroom_id': r.id,
                'title': r.title,
                'color': r.color,
                'students_count': st_cnt,
                'submissions_count': len(pcts),
                'avg_pct': avg_pct,
                'points': total_xp,
            })
        standings.sort(key=lambda x: (-x['points'], -x['avg_pct'], -x['students_count'], x['title']))
        for idx, item in enumerate(standings, start=1):
            item['rank'] = idx
        return Response({'standings': standings[:10]})

    @action(detail=False, methods=['get', 'post'], url_path='lab-completions')
    def lab_completions(self, request):
        """GET: список LabCompletion текущего пользователя (или ?student_id=... для учителя/админа/родителя).
        POST: зафиксировать прохождение 3D-лаборатории/симулятора + автозачёт Submission в классе."""
        u = request.user
        if request.method == 'GET':
            target_user = u
            student_id = _parse_int_param(request.query_params.get('student_id'), 'student_id')
            if student_id is not None and student_id != u.id:
                role = getattr(u, 'role', '')
                if _is_admin(u):
                    pass
                elif role == 'teacher':
                    if not Enrollment.objects.filter(classroom__owner=u, student_id=student_id).exists():
                        raise PermissionDenied('Этот ученик не состоит в ваших классах')
                elif role == 'parent':
                    from apps.accounts.models import ParentLink
                    if not ParentLink.objects.filter(parent=u, student_id=student_id).exists():
                        raise PermissionDenied('Этот ученик не привязан к вашему аккаунту')
                else:
                    raise PermissionDenied('Нет доступа к результатам другого ученика')
                target_user = User.objects.filter(pk=student_id).first()
                if not target_user:
                    raise NotFound('Ученик не найден')
            qs = LabCompletion.objects.filter(user=target_user).select_related('user').order_by('-updated_at')
            return Response(LabCompletionSerializer(qs, many=True).data)

        # POST: сохранить прогресс 3D-лаборатории и (если есть задание) автоматически зачесть в LMS
        lab_slug = str(request.data.get('lab_slug') or '').strip().lower()
        if not lab_slug or not _LAB_SLUG_RE.match(lab_slug):
            raise ValidationError({'lab_slug': 'Укажите корректный идентификатор лаборатории'})
        raw_title = str(request.data.get('lab_title') or '').strip()[:200]
        lab_title = raw_title or Assignment.LAB3D_TITLES.get(lab_slug, lab_slug)
        max_score = _clamp_int(request.data.get('max_score', 100), 1, 1000, default=100)
        score = _clamp_int(request.data.get('score', max_score), 0, max_score, default=max_score)
        tasks_completed = _clamp_int(request.data.get('tasks_completed', 0), 0, 1000, default=0)
        total_tasks = _clamp_int(request.data.get('total_tasks', 0), 0, 1000, default=0)
        duration_sec = _clamp_int(request.data.get('duration_sec', 0), 0, 86400, default=0)
        raw_details = request.data.get('details')
        details = raw_details if isinstance(raw_details, dict) else {}

        existing = LabCompletion.objects.filter(user=u, lab_slug=lab_slug).first()
        created = existing is None
        if existing is None:
            completion = LabCompletion.objects.create(
                user=u,
                lab_slug=lab_slug,
                lab_title=lab_title,
                score=score,
                max_score=max_score,
                tasks_completed=tasks_completed,
                total_tasks=total_tasks,
                duration_sec=duration_sec,
                details=details,
            )
        else:
            old_pct = (existing.score / existing.max_score) if existing.max_score else 0
            new_pct = (score / max_score) if max_score else 0
            if new_pct >= old_pct:
                existing.score = score
                existing.max_score = max_score
            if raw_title:
                existing.lab_title = lab_title
            existing.tasks_completed = max(existing.tasks_completed, tasks_completed)
            existing.total_tasks = max(existing.total_tasks, total_tasks)
            existing.duration_sec = max(existing.duration_sec, duration_sec)
            if details:
                merged = dict(existing.details or {})
                merged.update(details)
                existing.details = merged
            existing.save()
            completion = existing

        # Автозачёт задания в классе (Submission)
        credited_assignments = []
        if not _is_admin(u) and getattr(u, 'role', None) != 'parent':
            now = timezone.now()
            explicit_aid = _parse_int_param(request.data.get('assignment_id'), 'assignment_id')
            target_assignments = []
            seen_aids = set()

            if explicit_aid is not None:
                a_exp = Assignment.objects.select_related('classroom').filter(pk=explicit_aid).first()
                if (
                    a_exp
                    and a_exp.kind != 'manual'
                    and a_exp.classroom.owner_id != u.id
                    and a_exp.classroom.has_access(u)
                    and (a_exp.assigned_to_id is None or a_exp.assigned_to_id == u.id)
                ):
                    target_assignments.append((a_exp, True))
                    seen_aids.add(a_exp.id)

            active_room_ids = Enrollment.objects.filter(student=u).filter(
                Q(classroom__is_paid=False) | Q(access_granted=True)
            ).exclude(access_granted=False).values_list('classroom_id', flat=True)
            auto_qs = (
                Assignment.objects.select_related('classroom')
                .filter(classroom_id__in=active_room_ids, kind='lab3d', target_slug=lab_slug)
                .filter(Q(assigned_to__isnull=True) | Q(assigned_to=u))
            )
            for a_auto in auto_qs:
                if a_auto.id not in seen_aids and a_auto.classroom.owner_id != u.id:
                    target_assignments.append((a_auto, False))
                    seen_aids.add(a_auto.id)

            pct = (score / max_score) if max_score > 0 else 1.0
            mins, secs = divmod(duration_sec, 60)
            dur_str = f'{mins} мин {secs} сек' if mins else f'{secs} сек'
            tasks_part = f'Заданий: {tasks_completed}/{total_tasks} · ' if total_tasks > 0 else ''
            report = (
                f'🧪 3D-лаборатория «{completion.lab_title}» выполнена\n'
                f'Результат: {score}/{max_score} ({round(pct * 100)}%) · {tasks_part}Время: {dur_str}'
            )

            for asgn, is_explicit in target_assignments:
                scaled_score = round(pct * (asgn.max_score or 100), 1)
                sub = Submission.objects.filter(assignment=asgn, student=u).first()
                late = bool(asgn.deadline and now > asgn.deadline)
                if sub is None:
                    Submission.objects.create(
                        assignment=asgn,
                        student=u,
                        status='late' if late else 'submitted',
                        score=scaled_score,
                        answer=report,
                    )
                    credited_assignments.append(asgn.id)
                elif is_explicit or sub.score is None or scaled_score > sub.score:
                    old_score = sub.score
                    best_sc = scaled_score if old_score is None else max(old_score, scaled_score)
                    sub.score = best_sc
                    if old_score is None or scaled_score >= old_score or not (sub.answer or '').strip():
                        sub.answer = report
                    sub.save(update_fields=['score', 'answer', 'updated_at'])
                    credited_assignments.append(asgn.id)

        payload = dict(LabCompletionSerializer(completion).data)
        payload['credited_assignments'] = credited_assignments
        return Response(payload, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class AssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = AssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = Assignment.objects.select_related('classroom', 'lesson', 'test', 'topic', 'assigned_to') \
            .filter(classroom__in=_visible_classrooms(self.request.user))
        u = self.request.user
        # платный класс: пока оплата не подтверждена, материалы (задания) не отдаём —
        # ни ученику, ни его родителю (иначе неоплативший видит названия/инструкции/ссылки)
        role = getattr(u, 'role', None)
        if not _is_admin(u):
            if role == 'parent':
                paid_ids = list(Classroom.objects.filter(
                    is_paid=True, enrollments__student__child_links__parent=u
                ).values_list('id', flat=True).distinct())
                if paid_ids:
                    granted = set(Enrollment.objects.filter(
                        student__child_links__parent=u, classroom_id__in=paid_ids, access_granted=True
                    ).values_list('classroom_id', flat=True))
                    hidden = set(paid_ids) - granted
                    if hidden:
                        qs = qs.exclude(classroom_id__in=hidden)
            else:
                paid_ids = list(Classroom.objects.filter(is_paid=True, enrollments__student=u).values_list('id', flat=True))
                if paid_ids:
                    granted = set(Enrollment.objects.filter(student=u, classroom_id__in=paid_ids, access_granted=True).values_list('classroom_id', flat=True))
                    hidden = set(paid_ids) - granted - set(Classroom.objects.filter(owner=u).values_list('id', flat=True))
                    if hidden:
                        qs = qs.exclude(classroom_id__in=hidden)
        # счёт «сдано/оценено» для учителя: классы маленькие, поэтому подзапросы дёшевы,
        # а руками на фронте их не собрать — экономит N лишних fetch'ей
        qs = qs.annotate(
            submitted_count=Count(
                'submissions',
                filter=Q(submissions__status__in=['submitted', 'late']),
                distinct=True),
            graded_count=Count(
                'submissions',
                filter=Q(submissions__status__in=['submitted', 'late'], submissions__score__isnull=False),
                distinct=True),
        )
        # персональные задания (assigned_to): ученик видит общее + личное себе, родитель — общее + личное своим детям. Учителя/админы видят всё.
        u = self.request.user
        role = getattr(u, 'role', None)
        if role == 'parent':
            qs = qs.filter(Q(assigned_to__isnull=True) | Q(assigned_to__child_links__parent=u)).distinct()
        elif role not in ('teacher', 'admin') and not getattr(u, 'is_staff', False):
            qs = qs.filter(Q(assigned_to__isnull=True) | Q(assigned_to=u))
        kind = self.request.query_params.get('kind')
        if kind:
            qs = qs.filter(kind=kind)
        elif getattr(self, 'action', None) == 'list':
            qs = qs.exclude(kind='manual')
        room = _parse_int_param(self.request.query_params.get('classroom'), 'classroom')
        if room is not None:
            qs = qs.filter(classroom_id=room)
        return qs.order_by('deadline', '-created_at', 'id')

    def _owned_room(self, room):
        u = self.request.user
        if not (_is_admin(u) or room.owner_id == u.id):
            raise PermissionDenied('Задания создаёт владелец класса')
        return room

    def _validate_assignment_refs(self, room, validated_data):
        u = self.request.user
        is_adm = _is_admin(u)
        assigned_to = validated_data.get('assigned_to')
        if assigned_to is not None and not Enrollment.objects.filter(classroom=room, student=assigned_to).exists():
            raise ValidationError({'assigned_to': 'Ученик не состоит в этом классе'})
        lesson = validated_data.get('lesson')
        if lesson is not None and not is_adm and not lesson.is_public and lesson.owner_id != u.id:
            raise PermissionDenied('Можно привязывать только свой или публичный урок')
        test = validated_data.get('test')
        if test is not None and not is_adm and not test.is_public and test.owner_id != u.id:
            raise PermissionDenied('Можно привязывать только свой или публичный тест')

    def perform_create(self, serializer):
        room = serializer.validated_data.get('classroom')
        self._owned_room(room)
        self._validate_assignment_refs(room, serializer.validated_data)
        serializer.save()

    def perform_update(self, serializer):
        obj = self.get_object()
        self._owned_room(obj.classroom)
        new_room = serializer.validated_data.get('classroom')
        if new_room is not None and new_room.id != obj.classroom_id:
            self._owned_room(new_room)
        self._validate_assignment_refs(new_room or obj.classroom, serializer.validated_data)
        serializer.save()

    def perform_destroy(self, instance):
        self._owned_room(instance.classroom)
        instance.delete()

    @action(
        detail=True,
        methods=['post'],
        url_path='upload-attachment',
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_attachment(self, request, pk=None):
        """Безопасная загрузка фото тетради / PDF к сдаче ДЗ через MediaBlob.
        Проверки: ученик зачислен с доступом к классу, строго JPEG/PNG/WEBP или PDF,
        размер <= 8 МБ, максимум 6 файлов на сдачу."""
        a = self.get_object()
        u = request.user
        if not a.classroom.has_access(u):
            raise PermissionDenied('Нет доступа к заданиям класса')
        if a.classroom.owner_id == u.id or _is_admin(u) or getattr(u, 'role', None) == 'parent':
            raise PermissionDenied('Загружать файлы к сдаче может только ученик')
        if not Enrollment.objects.filter(classroom=a.classroom, student=u).exists():
            raise PermissionDenied('Вы не зачислены в этот класс')
        if a.kind == 'manual':
            raise PermissionDenied('Ручная колонка журнала не сдаётся учеником')

        current_count_raw = request.data.get('current_count')
        if current_count_raw is not None and str(current_count_raw).strip() != '':
            current_count = _clamp_int(current_count_raw, 0, 100, default=0)
        else:
            existing_sub = Submission.objects.filter(assignment=a, student=u).first()
            current_count = len(existing_sub.attachments or []) if existing_sub else 0
        if current_count >= MAX_SUBMISSION_ATTACHMENTS:
            raise ValidationError({'file': f'Максимум {MAX_SUBMISSION_ATTACHMENTS} файлов на одну сдачу'})

        f = request.FILES.get('file')
        if not f:
            raise ValidationError({'file': 'Выберите фото тетради или PDF-файл'})
        if f.size <= 0:
            raise ValidationError({'file': 'Файл пустой'})
        if f.size > MAX_ATTACHMENT_BYTES:
            raise ValidationError({'file': 'Размер файла не должен превышать 8 МБ'})

        raw = f.read()
        if not raw or len(raw) > MAX_ATTACHMENT_BYTES:
            raise ValidationError({'file': 'Размер файла не должен превышать 8 МБ'})

        # Строгая проверка формата по реальным байтам (магические байты / Pillow)
        mime = None
        ext = None
        if raw.startswith(b'%PDF-'):
            mime = 'application/pdf'
            ext = '.pdf'
        else:
            try:
                from PIL import Image
                with Image.open(io.BytesIO(raw)) as img:
                    fmt = (img.format or '').upper()
                    img.verify()
                if fmt in _HW_IMG_FORMAT_MAP:
                    mime, ext = _HW_IMG_FORMAT_MAP[fmt]
            except Exception:
                mime = None

        if not mime or not ext:
            raise ValidationError({
                'file': 'Допустимы только изображения JPEG, PNG, WEBP или PDF-документы (до 8 МБ)'
            })

        rel_path = f'hw_attachments/{a.classroom_id}/{a.id}/{u.id}/{uuid.uuid4().hex}{ext}'
        from apps.content.models import MediaBlob
        MediaBlob.objects.update_or_create(
            key=rel_path,
            defaults={'data': raw, 'mime': mime, 'size': len(raw)},
        )
        # Дублируем на диск для быстрой раздачи; при эфемерном диске Render файл восстановится из MediaBlob
        try:
            disk_path = os.path.join(str(getattr(django_settings, 'MEDIA_ROOT', 'media')), rel_path.replace('/', os.sep))
            os.makedirs(os.path.dirname(disk_path), exist_ok=True)
            with open(disk_path, 'wb') as fh:
                fh.write(raw)
        except Exception:
            pass

        orig_name = os.path.basename(str(getattr(f, 'name', '') or f'photo{ext}').replace('\\', '/'))[:180]
        return Response({
            'url': f'/media/{rel_path}',
            'name': orig_name,
            'mime': mime,
            'size': len(raw),
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        """Сдача задания учеником. Для теста баллы тянем из последней попытки,
        для письменного задания нужен текст ответа и/или фото тетради (attachments)."""
        a = self.get_object()
        u = request.user
        if not a.classroom.has_access(u):
            raise PermissionDenied('Нет доступа к заданиям класса')
        if a.classroom.owner_id == u.id or _is_admin(u) or getattr(u, 'role', None) == 'parent':
            raise PermissionDenied('Сдавать задания может только ученик')
        if a.kind == 'manual':
            raise PermissionDenied('Ручная колонка журнала не сдаётся учеником')
        answer = str(request.data.get('answer') or '').strip()
        has_attachments_key = 'attachments' in request.data
        attachments = validate_attachments(request.data.get('attachments')) if has_attachments_key else []
        if a.kind == 'write' and not answer and not attachments:
            raise ValidationError({'answer': 'Напиши ответ или прикрепи фото тетради / файл'})
        if answer:
            answer = answer[:5000]
        attempt = None
        # Оценку выставляет ТОЛЬКО учитель (gradebook_score) или автотест.
        # Скор от клиента не принимается никогда — иначе POST {"score": 100} = само-оценка.
        score = None
        if a.kind == 'test' and a.test_id:
            from apps.assessments.models import TestAttempt
            attempt = TestAttempt.objects.filter(test_id=a.test_id, user=u).order_by('-created_at').first()
            if attempt is None:
                raise ValidationError({'detail': 'Сначала пройди тест, чтобы сдать это задание'})
            score = round((attempt.score / 100.0) * (a.max_score or 100), 1)
        now = timezone.now()
        late = bool(a.deadline and now > a.deadline)
        existing = Submission.objects.filter(assignment=a, student=u).first()
        defaults = {'status': 'late' if late else 'submitted',
                    'attempt': attempt, 'answer': answer}
        if has_attachments_key or existing is None:
            defaults['attachments'] = attachments
        if score is not None or existing is None:
            # новая автoоценка; повторная сдача без теста НЕ затирает оценку учителя
            defaults['score'] = score
        sub, _ = Submission.objects.update_or_create(
            assignment=a, student=u, defaults=defaults)
        return Response(SubmissionSerializer(sub).data, status=200)


class SubmissionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = SubmissionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        u = self.request.user
        qs = Submission.objects.select_related('assignment', 'student', 'assignment__classroom').all()
        if _is_admin(u):
            pass
        elif _is_teacher(u):
            qs = qs.filter(Q(assignment__classroom__owner=u) | Q(student=u))
        else:
            # Скрываем сдачи из платных классов без подтверждённой оплаты
            allowed_room_ids = Enrollment.objects.filter(student=u).filter(
                Q(classroom__is_paid=False) | Q(access_granted=True)
            ).values('classroom_id')
            qs = qs.filter(student=u, assignment__classroom_id__in=allowed_room_ids)
        a = _parse_int_param(self.request.query_params.get('assignment'), 'assignment')
        if a is not None:
            qs = qs.filter(assignment_id=a)
        room = _parse_int_param(self.request.query_params.get('classroom'), 'classroom')
        if room is not None:
            qs = qs.filter(assignment__classroom_id=room)
        return qs.order_by('-updated_at')


class AnnouncementViewSet(viewsets.ModelViewSet):
    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        u = self.request.user
        rooms = _visible_classrooms(u)
        if not _is_admin(u):
            if getattr(u, 'role', None) == 'parent':
                rooms = rooms.filter(
                    Q(is_paid=False) | Q(enrollments__student__child_links__parent=u, enrollments__access_granted=True)
                ).distinct()
            else:
                rooms = rooms.filter(
                    Q(owner=u) | Q(is_paid=False) | Q(enrollments__student=u, enrollments__access_granted=True)
                ).distinct()
        qs = Announcement.objects.select_related('author', 'classroom').annotate(
            comments_count_ann=Count('comments')
        ).filter(classroom__in=rooms)
        room = _parse_int_param(self.request.query_params.get('classroom'), 'classroom')
        if room is not None:
            qs = qs.filter(classroom_id=room)
        return qs.order_by('-created_at')

    def perform_create(self, serializer):
        room = serializer.validated_data.get('classroom')
        u = self.request.user
        if not (_is_admin(u) or room.owner_id == u.id):
            raise PermissionDenied('Объявления публикует владелец класса')
        serializer.save(author=u)

    def perform_destroy(self, instance):
        u = self.request.user
        if not (_is_admin(u) or instance.classroom.owner_id == u.id):
            raise PermissionDenied('Только владелец класса')
        instance.delete()


class AnnouncementCommentViewSet(viewsets.ModelViewSet):
    """Комментарии к объявлениям: fullscreen по ?announcement=ID; пишет любой участник класса."""
    serializer_class = AnnouncementCommentSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        u = self.request.user
        rooms = _visible_classrooms(u)
        if not _is_admin(u):
            if getattr(u, 'role', None) == 'parent':
                rooms = rooms.filter(
                    Q(is_paid=False) | Q(enrollments__student__child_links__parent=u, enrollments__access_granted=True)
                ).distinct()
            else:
                rooms = rooms.filter(
                    Q(owner=u) | Q(is_paid=False) | Q(enrollments__student=u, enrollments__access_granted=True)
                ).distinct()
        qs = AnnouncementComment.objects.select_related('author', 'announcement', 'announcement__classroom').filter(
            announcement__classroom__in=rooms)
        ann = _parse_int_param(self.request.query_params.get('announcement'), 'announcement')
        if ann is not None:
            qs = qs.filter(announcement_id=ann)
        return qs.order_by('created_at')

    def perform_create(self, serializer):
        ann = serializer.validated_data['announcement']
        u = self.request.user
        if not ann.classroom.has_access(u):
            raise PermissionDenied('Нет доступа к обсуждению класса')
        text = serializer.validated_data.get('text', '').strip()
        if not text:
            raise ValidationError({'text': 'Пустой комментарий'})
        serializer.validated_data['text'] = text[:2000]
        serializer.save(author=u)

    def perform_destroy(self, instance):
        u = self.request.user
        if not (u.is_staff or getattr(u, 'role', None) == 'admin'
                or instance.author_id == u.id or instance.announcement.classroom.owner_id == u.id):
            raise PermissionDenied('Удалить может автор или владелец класса')
        instance.delete()
