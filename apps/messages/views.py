from django.contrib.auth import get_user_model
from django.db import models
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import viewsets, permissions, status, throttling
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response

from .models import Message
from .serializers import MessageSerializer


def _active_student_enrollments_q():
    """Условие активного зачисления (для платного класса — доступ подтверждён)."""
    return models.Q(classroom__is_paid=False) | models.Q(access_granted=True)


def _allowed_partners(user):
    """С кем user может переписываться:
    - student: СТРОГО ТОЛЬКО преподаватели (owner) классов, в которых ученик зачислен.
    - teacher: родители учеников своих классов + активные ученики своих классов + коллеги + админы.
    - parent: учителя классов своих детей + админы.
    - admin: учителя, родители, админы.
    """
    U = get_user_model()
    role = getattr(user, 'role', '')
    me = models.Q(pk=user.pk)
    if user.is_staff or role == 'admin':
        return U.objects.filter(role__in=('teacher', 'parent', 'admin')).exclude(me).distinct()
    if role == 'student':
        from apps.classroom.models import Enrollment
        teacher_ids = (
            Enrollment.objects.filter(student=user)
            .exclude(access_granted=False)
            .filter(_active_student_enrollments_q())
            .values('classroom__owner_id')
        )
        return U.objects.filter(pk__in=models.Subquery(teacher_ids)).exclude(me).distinct()
    if role == 'teacher':
        from apps.classroom.models import Enrollment
        # родители учеников моих классов + активные ученики моих классов + коллеги-учителя + админы
        stu_ids = (
            Enrollment.objects.filter(classroom__owner=user)
            .exclude(access_granted=False)
            .filter(_active_student_enrollments_q())
            .values('student_id')
        )
        students = U.objects.filter(pk__in=models.Subquery(stu_ids), role='student')
        parents = U.objects.filter(parent_links__student_id__in=models.Subquery(stu_ids))
        colleagues = U.objects.filter(role__in=('teacher', 'admin'))
        return (students | parents | colleagues).exclude(me).distinct()
    if role == 'parent':
        from apps.classroom.models import Enrollment
        # учителя классов моих детей + админы
        child_ids = user.parent_links.values('student_id')
        teacher_ids = (
            Enrollment.objects.filter(student_id__in=models.Subquery(child_ids))
            .exclude(access_granted=False)
            .filter(_active_student_enrollments_q())
            .values('classroom__owner_id')
        )
        teachers = U.objects.filter(pk__in=models.Subquery(teacher_ids))
        return (teachers | U.objects.filter(role='admin')).exclude(me).distinct()
    return U.objects.none()


def _check_peer(user, peer_id):
    """peer в списке разрешённых? Иначе 403 с понятной ошибкой."""
    if _allowed_partners(user).filter(pk=peer_id).exists():
        return None
    if getattr(user, 'role', '') == 'student':
        raise PermissionDenied('Вы можете писать только преподавателю вашего класса')
    raise PermissionDenied('Вы не можете переписываться с этим пользователем '
                           '(ученик ↔ преподаватель класса / родитель ↔ учитель / админ)')


def _via_children_map(user, partner_objs):
    """Для удобства в чате: к каким ученикам или общим классам относится собеседник."""
    from apps.classroom.models import Enrollment
    role = getattr(user, 'role', '')
    out = {}
    if role == 'student':
        teacher_ids = [p.id for p in partner_objs]
        if teacher_ids:
            enr = (
                Enrollment.objects.filter(student=user, classroom__owner_id__in=teacher_ids)
                .exclude(access_granted=False)
                .filter(_active_student_enrollments_q())
                .select_related('classroom')
            )
            for e in enr:
                lst = out.setdefault(e.classroom.owner_id, [])
                if e.classroom.title not in lst:
                    lst.append(e.classroom.title)
    elif role == 'parent':
        links = list(user.parent_links.select_related('student'))
        for p in partner_objs:
            if getattr(p, 'role', '') != 'teacher':
                continue
            kids = []
            for ln in links:
                if (Enrollment.objects.filter(classroom__owner=p, student_id=ln.student_id)
                        .exclude(access_granted=False)
                        .filter(_active_student_enrollments_q())
                        .exists()):
                    kids.append(ln.student.first_name or ln.student.username)
            if kids:
                out[p.id] = kids
    elif role == 'teacher':
        enr = list(
            Enrollment.objects.filter(classroom__owner=user)
            .exclude(access_granted=False)
            .filter(_active_student_enrollments_q())
            .select_related('student', 'classroom')
        )
        parent_ids = [p.id for p in partner_objs if getattr(p, 'role', '') == 'parent']
        if parent_ids:
            stu_map = {}
            for e in enr:
                stu_map.setdefault(e.student_id, []).append(
                    f"{e.student.first_name or e.student.username} ({e.classroom.title})"
                )
            from apps.accounts.models import ParentLink
            for pl in ParentLink.objects.filter(parent_id__in=parent_ids, student_id__in=stu_map.keys()):
                out.setdefault(pl.parent_id, []).extend(stu_map.get(pl.student_id, []))
        student_partner_ids = {p.id for p in partner_objs if getattr(p, 'role', '') == 'student'}
        if student_partner_ids:
            for e in enr:
                if e.student_id in student_partner_ids:
                    lst = out.setdefault(e.student_id, [])
                    if e.classroom.title not in lst:
                        lst.append(e.classroom.title)
    return out


class MessageViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /messages/?with_user=<id> — переписка; POST /messages/ — отправить;
    PATCH /messages/<id>/ — редактировать своё сообщение; DELETE /messages/<id>/ — удалить;
    /messages/threads/ — список диалогов; /messages/contacts/ — кому можно писать."""
    serializer_class = MessageSerializer
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [throttling.UserRateThrottle, throttling.AnonRateThrottle]

    def get_queryset(self):
        u = self.request.user
        qs = Message.objects.filter(models.Q(sender=u) | models.Q(recipient=u))
        return (qs.exclude(models.Q(sender=u, del_for_sender=True) |
                           models.Q(recipient=u, del_for_recipient=True))
                .select_related('sender', 'recipient').order_by('created_at'))

    def list(self, request, *args, **kwargs):
        peer = (request.query_params.get('with_user') or '').strip()
        if not peer or not peer.isdigit():
            raise ValidationError({'with_user': 'Укажите ?with_user=<id>'})
        peer_id = int(peer)
        _check_peer(request.user, peer_id)
        qs = self.get_queryset().filter(
            models.Q(sender_id=peer_id) | models.Q(recipient_id=peer_id))[:500]
        data = self.get_serializer(qs, many=True).data
        now = timezone.now()
        (Message.objects.filter(recipient=request.user, sender_id=peer_id, read_at__isnull=True)
         .update(read_at=now,
                 delivered_at=Coalesce(models.F('delivered_at'), models.Value(now))))
        return Response(data)

    def create(self, request, *args, **kwargs):
        peer = request.data.get('recipient')
        text = (request.data.get('text') or '').strip()
        if not peer or not str(peer).isdigit():
            return Response({'recipient': 'Укажите получателя'}, status=status.HTTP_400_BAD_REQUEST)
        if not text:
            return Response({'text': 'Пустое сообщение'}, status=status.HTTP_400_BAD_REQUEST)
        if len(text) > 3000:
            return Response({'text': 'Не длиннее 3000 символов'}, status=status.HTTP_400_BAD_REQUEST)
        _check_peer(request.user, int(peer))
        peer_user = get_user_model().objects.get(pk=int(peer))
        msg = Message.objects.create(sender=request.user, recipient=peer_user, text=text)
        return Response(self.get_serializer(msg).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, pk=None):
        """PATCH /messages/<pk>/ {text} — редактирование своего сообщения."""
        u = request.user
        msg = get_object_or_404(Message, sender=u, pk=pk)
        if msg.is_deleted:
            return Response({'error': 'Нельзя редактировать удалённое сообщение'}, status=status.HTTP_400_BAD_REQUEST)
        new_text = (request.data.get('text') or '').strip()
        if not new_text:
            return Response({'text': 'Пустое сообщение'}, status=status.HTTP_400_BAD_REQUEST)
        if len(new_text) > 3000:
            return Response({'text': 'Не длиннее 3000 символов'}, status=status.HTTP_400_BAD_REQUEST)
        msg.text = new_text
        msg.save(update_fields=['text'])
        return Response(self.get_serializer(msg).data)

    @action(detail=False, methods=['get'])
    def threads(self, request):
        """Диалоги текущего пользователя: партнёр, имя, последнее сообщение, статус, непрочитанные."""
        u = request.user
        Message.objects.filter(recipient=u, delivered_at__isnull=True).update(
            delivered_at=timezone.now())
        msgs = list(self.get_queryset())
        conv = {}
        for m in msgs:
            partner_id = m.recipient_id if m.sender_id == u.id else m.sender_id
            rec = conv.setdefault(partner_id, {'last': m, 'unread': 0})
            if m.created_at > rec['last'].created_at:
                rec['last'] = m
            if m.recipient_id == u.id and m.read_at is None and not m.is_deleted:
                rec['unread'] += 1
        partners = get_user_model().objects.in_bulk([cid for cid in conv])
        via_map = _via_children_map(u, list(partners.values()))
        data = []
        for pid, rec in conv.items():
            p = partners.get(pid)
            if not p:
                continue
            last = rec['last']
            last_status = 'read' if last.read_at else 'delivered' if last.delivered_at else 'sent'
            data.append({
                'user': p.id,
                'username': p.username,
                'first_name': getattr(p, 'first_name', '') or '',
                'role': getattr(p, 'role', ''),
                'last_text': '' if last.is_deleted else last.text[:200],
                'last_sender': last.sender_id,
                'last_status': last_status,
                'last_at': last.created_at,
                'unread': rec['unread'],
                'via_children': via_map.get(p.id, []),
            })
        data.sort(key=lambda r: r['last_at'] or r['last_at'], reverse=True)
        total_unread = sum(r['unread'] for r in data)
        return Response({'threads': data, 'unread_total': total_unread})

    def destroy(self, request, pk=None):
        """DELETE /messages/<pk>/[?for_all=1] — удалить у себя или у всех (только отправитель)."""
        u = request.user
        msg = get_object_or_404(Message, models.Q(sender=u) | models.Q(recipient=u), pk=pk)
        for_all = (request.query_params.get('for_all') or '').lower() in ('1', 'true')
        if for_all:
            if msg.sender_id != u.id:
                raise PermissionDenied('Удалить у всех может только отправитель')
            msg.is_deleted = True
            msg.text = ''
            msg.save(update_fields=['is_deleted', 'text'])
        else:
            field = 'del_for_sender' if msg.sender_id == u.id else 'del_for_recipient'
            setattr(msg, field, True)
            msg.save(update_fields=[field])
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['get'])
    def contacts(self, request):
        """Кому мне можно написать (для выбора получателя)."""
        qs = list(_allowed_partners(request.user).order_by('role', 'first_name', 'username'))
        via_map = _via_children_map(request.user, qs)
        data = []
        for p in qs:
            item = {
                'id': p.id,
                'username': p.username,
                'role': p.role,
                'first_name': p.first_name or '',
            }
            if via_map.get(p.id):
                item['via_children'] = via_map[p.id]
            data.append(item)
        return Response(data)
