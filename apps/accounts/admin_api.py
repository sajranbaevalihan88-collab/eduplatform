"""Расширенные API для родительского кабинета (100% логики) и Центра управления администратора.

Не требует новых миграций БД:
- 15-минутные коды привязки «ученик -> родитель» хранятся в Django cache с автоистечением;
- журнал действий администратора (audit log) хранится в cache + стандартном logger.
"""
import logging
import secrets
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.cache import cache
from django.core.exceptions import ValidationError as _VE
from django.db.models import Avg, Count, Q
from django.utils import timezone
from rest_framework import permissions, serializers as drf_serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .models import ParentLink
from .permissions import IsAdmin
from .serializers import (
    UserSerializer,
    _clean_person_name,
    normalize_and_validate_email,
    validate_telegram_chat_id_value,
)

User = get_user_model()
_USERNAME_VALIDATOR = UnicodeUsernameValidator()
_audit_logger = logging.getLogger('eduplatform.admin_audit')

_AUDIT_CACHE_KEY = 'admin_audit_log_v1'
_AUDIT_MAX_ENTRIES = 150
_PARENT_CODE_TTL = 15 * 60
_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'


def record_admin_audit(actor, action: str, target: str = '', detail: str = '') -> None:
    """Записывает действие администратора в лог и rolling-кэш."""
    entry = {
        'at': timezone.now().isoformat(),
        'actor': getattr(actor, 'username', str(actor or 'system')),
        'action': action,
        'target': target,
        'detail': detail[:240],
    }
    _audit_logger.info("ADMIN_AUDIT actor=%s action=%s target=%s detail=%s", entry['actor'], action, target, detail)
    try:
        items = cache.get(_AUDIT_CACHE_KEY) or []
        if not isinstance(items, list):
            items = []
        items.insert(0, entry)
        cache.set(_AUDIT_CACHE_KEY, items[:_AUDIT_MAX_ENTRIES], 86400 * 14)
    except Exception:
        pass


def _revoke_user_sessions(user) -> None:
    """Мгновенно аннулирует все активные JWT access и refresh токены пользователя."""
    user.password_changed_at = timezone.now()
    user.save(update_fields=['password_changed_at'])
    try:
        from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
        for t in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=t)
    except Exception:
        pass


def _is_admin_user(u) -> bool:
    return bool(u and u.is_authenticated and (u.is_staff or getattr(u, 'role', None) == 'admin'))


# ═══════════════════════════════════════════════════════════════════════════
# 1. РОДИТЕЛЬСКИЙ ФУНКЦИОНАЛ (100% ЛОГИКИ)
# ═══════════════════════════════════════════════════════════════════════════

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def student_parent_code_view(request):
    """Ученик генерирует одноразовый 15-минутный код привязки для родителя (без передачи пароля)."""
    u = request.user
    if getattr(u, 'role', '') != 'student':
        return Response({'error': 'Код привязки может создать только аккаунт ученика'}, status=status.HTTP_403_FORBIDDEN)

    regen = bool((request.data or {}).get('regenerate'))
    stu_key = f'parent_code_stu:{u.id}'
    existing = cache.get(stu_key)
    if existing and not regen:
        code = existing
    else:
        if existing:
            cache.delete(f'parent_code:{existing}')
        code = ''.join(secrets.choice(_CODE_ALPHABET) for _ in range(6))
        cache.set(f'parent_code:{code}', u.id, _PARENT_CODE_TTL)
        cache.set(stu_key, code, _PARENT_CODE_TTL)

    return Response({
        'code': code,
        'formatted': f'{code[:3]}-{code[3:]}',
        'expires_in': _PARENT_CODE_TTL,
        'student_username': u.username,
    })


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def parent_link_by_code_view(request):
    """Родитель привязывает ребёнка по 6-значному одноразовому коду от ученика."""
    u = request.user
    if getattr(u, 'role', '') != 'parent':
        return Response({'error': 'Только для родительского аккаунта'}, status=status.HTTP_403_FORBIDDEN)

    # Защита от перебора кодов: макс 10 попыток за 15 минут
    rl_key = f'parent_code_try:{u.id}'
    tries = cache.get(rl_key, 0)
    if tries >= 10:
        return Response({'error': 'Слишком много попыток — подождите 15 минут'}, status=status.HTTP_429_TOO_MANY_REQUESTS)

    raw_code = str((request.data or {}).get('code') or '').upper().replace('-', '').replace(' ', '').strip()
    if len(raw_code) != 6:
        cache.set(rl_key, tries + 1, _PARENT_CODE_TTL)
        return Response({'error': 'Введите 6-значный код (например 7K4-M9P)'}, status=status.HTTP_400_BAD_REQUEST)

    student_id = cache.get(f'parent_code:{raw_code}')
    if not student_id:
        cache.set(rl_key, tries + 1, _PARENT_CODE_TTL)
        return Response({'error': 'Код не найден или истёк — попросите ученика сгенерировать новый код в профиле'}, status=status.HTTP_404_NOT_FOUND)

    student = User.objects.filter(pk=student_id, role='student', is_active=True).first()
    if not student:
        return Response({'error': 'Аккаунт ученика не найден'}, status=status.HTTP_404_NOT_FOUND)

    link, created = ParentLink.objects.get_or_create(parent=u, student=student)
    # Одноразовый код сразу гасится после успешной привязки
    cache.delete(f'parent_code:{raw_code}')
    cache.delete(f'parent_code_stu:{student.id}')
    cache.delete(rl_key)
    record_admin_audit(u, 'parent_self_link', student.username, f'Привязка по коду -> {u.username}')

    return Response({
        'status': 'ok',
        'action': 'linked' if created else 'already',
        'student': {'id': student.id, 'username': student.username, 'first_name': student.first_name or student.username},
    }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def parent_unlink_child_view(request):
    """Родитель отвязывает ребёнка из своего списка."""
    u = request.user
    if getattr(u, 'role', '') != 'parent' and not ParentLink.objects.filter(parent=u).exists():
        return Response({'error': 'Только для родительского аккаунта'}, status=status.HTTP_403_FORBIDDEN)
    nick = str((request.data or {}).get('student_username') or '').strip()
    student = User.objects.filter(username__iexact=nick).first() if nick else None
    if not student:
        return Response({'error': 'Ученик не найден'}, status=status.HTTP_404_NOT_FOUND)
    deleted, _ = ParentLink.objects.filter(parent=u, student=student).delete()
    if not deleted:
        return Response({'error': 'Этот ученик не привязан к вашему аккаунту'}, status=status.HTTP_400_BAD_REQUEST)
    return Response({'status': 'ok', 'unlinked': student.username})


@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def child_overview_view(request, username: str):
    """Полная 360-сводка ребёнка для родителя (или админа):
    просроченные/текущие ДЗ, результаты тестов и античит, посещаемость, учителя (для 1-клик чата), расписание и умные алерты."""
    u = request.user
    student = User.objects.filter(username__iexact=(username or '').strip()).first()
    if not student:
        return Response({'error': 'Ученик не найден'}, status=status.HTTP_404_NOT_FOUND)

    if not _is_admin_user(u):
        if getattr(u, 'role', '') != 'parent' or not ParentLink.objects.filter(parent=u, student=student).exists():
            return Response({'error': 'Этот ученик не привязан к вашему аккаунту'}, status=status.HTTP_403_FORBIDDEN)

    from apps.classroom.models import Assignment, Enrollment, Submission
    from apps.assessments.models import TestAttempt
    from apps.school.models import Attendance, LessonSlot

    now = timezone.now()
    # Активные классы ребёнка (платные без доступа скрываем, как в my_diary)
    enrolls = list(
        Enrollment.objects.filter(student=student)
        .select_related('classroom', 'classroom__owner', 'classroom__subject')
        .order_by('classroom__title')
    )
    visible_rooms = []
    for e in enrolls:
        rm = e.classroom
        if rm.is_paid and rm.owner_id != student.id and not e.access_granted:
            continue
        visible_rooms.append(rm)
    room_ids = [r.id for r in visible_rooms]
    room_map = {r.id: r for r in visible_rooms}

    # Все задания в классах ребёнка (только общие и личные для него, без ручных колонок журнала) + его сдачи
    all_assignments = list(
        Assignment.objects.filter(classroom_id__in=room_ids)
        .filter(Q(assigned_to__isnull=True) | Q(assigned_to=student))
        .exclude(kind='manual')
        .select_related('classroom', 'classroom__owner', 'lesson', 'test')
        .order_by('deadline', '-created_at')
    )
    subs_by_asg = {}
    for s in Submission.objects.filter(student=student, assignment_id__in=[a.id for a in all_assignments]):
        subs_by_asg[s.assignment_id] = s

    pending_tasks = []
    overdue_count = 0
    submitted_count = 0
    scores = []

    for a in all_assignments:
        sub = subs_by_asg.get(a.id)
        if sub and sub.status in ('submitted', 'late'):
            submitted_count += 1
            if sub.score is not None:
                scores.append(float(sub.score))
        else:
            is_overdue = bool(a.deadline and a.deadline < now)
            if is_overdue:
                overdue_count += 1
            pending_tasks.append({
                'id': a.id,
                'title': a.title,
                'kind': a.kind,
                'classroom_id': a.classroom_id,
                'classroom_title': a.classroom.title,
                'classroom_color': a.classroom.color,
                'deadline': a.deadline.isoformat() if a.deadline else None,
                'max_score': a.max_score,
                'is_overdue': is_overdue,
                'teacher_id': a.classroom.owner_id,
                'teacher_name': (a.classroom.owner.first_name or a.classroom.owner.username) if a.classroom.owner else '',
            })

    # Просроченные наверх, затем ближайшие по дедлайну
    pending_tasks.sort(key=lambda x: (0 if x['is_overdue'] else 1, x['deadline'] or '9999'))

    # Результаты тестов и флаги античита ShotGuard
    attempts = list(
        TestAttempt.objects.filter(user=student)
        .select_related('test')
        .order_by('-created_at')[:20]
    )
    recent_tests = []
    test_scores = []
    anticheat_alerts = 0
    for att in attempts:
        pct = round(float(att.score), 1)
        test_scores.append(pct)
        if att.violation_count > 0:
            anticheat_alerts += 1
        recent_tests.append({
            'id': att.id,
            'test_id': att.test_id,
            'test_title': att.test.title if att.test else 'Тест',
            'score': pct,
            'max_score': att.max_score,
            'passed': att.passed,
            'violation_count': att.violation_count,
            'created_at': att.created_at.isoformat(),
        })

    # Посещаемость за последние 90 дней
    since_90 = timezone.localdate() - timedelta(days=90)
    since_14 = timezone.localdate() - timedelta(days=14)
    att_rows = list(Attendance.objects.filter(student=student, classroom_id__in=room_ids, date__gte=since_90))
    present_days = sum(1 for r in att_rows if r.status == 'present')
    absent_days = sum(1 for r in att_rows if r.status == 'absent')
    late_days = sum(1 for r in att_rows if r.status == 'late')
    recent_absences = sum(1 for r in att_rows if r.status == 'absent' and r.date >= since_14)
    total_att = present_days + absent_days + late_days
    attendance_pct = round(((present_days + late_days) / total_att) * 100) if total_att else None

    # Учителя ребёнка (для кнопки «Написать учителю» в 1 клик)
    teachers_map = {}
    for rm in visible_rooms:
        if rm.owner and getattr(rm.owner, 'role', '') in ('teacher', 'admin'):
            rec = teachers_map.setdefault(rm.owner_id, {
                'id': rm.owner_id,
                'username': rm.owner.username,
                'first_name': rm.owner.first_name or rm.owner.username,
                'classrooms': [],
            })
            rec['classrooms'].append(rm.title)

    # Недельное расписание по классам ребёнка
    slots = list(
        LessonSlot.objects.filter(classroom_id__in=room_ids)
        .select_related('classroom', 'subject')
        .order_by('weekday', 'num')
    )
    schedule = [
        {
            'weekday': sl.weekday,
            'num': sl.num,
            'subject': sl.subject.name if sl.subject else sl.classroom.title,
            'classroom_title': sl.classroom.title,
            'classroom_color': sl.classroom.color,
            'room': sl.room,
        }
        for sl in slots
    ]

    # Умные уведомления для родителя
    alerts = []
    if overdue_count > 0:
        alerts.append({
            'level': 'danger',
            'title': f'Просроченных заданий: {overdue_count}',
            'detail': 'Проверьте список несданных работ ниже и напомните ребёнку сдать их.',
        })
    if recent_absences > 0:
        alerts.append({
            'level': 'warn',
            'title': f'Пропуски за последние 14 дней: {recent_absences}',
            'detail': 'При необходимости уточните причину у классного руководителя в сообщениях.',
        })
    if anticheat_alerts > 0:
        alerts.append({
            'level': 'warn',
            'title': f'Срабатывания античита ShotGuard в тестах: {anticheat_alerts}',
            'detail': 'Во время прохождения теста фиксировался выход со страницы или попытка скриншота.',
        })
    if not alerts and (scores or test_scores):
        alerts.append({
            'level': 'ok',
            'title': 'Всё идёт отлично',
            'detail': 'Просроченных заданий и пропусков за последние 2 недели нет.',
        })

    return Response({
        'student': {
            'id': student.id,
            'username': student.username,
            'first_name': student.first_name or student.username,
            'last_name': student.last_name or '',
            'last_login': student.last_login.isoformat() if student.last_login else None,
            'date_joined': student.date_joined.isoformat() if student.date_joined else None,
        },
        'summary': {
            'avg': round(sum(scores) / len(scores), 1) if scores else None,
            'graded': len(scores),
            'submitted': submitted_count,
            'pending_count': len(pending_tasks),
            'overdue_count': overdue_count,
            'attendance_pct': attendance_pct,
            'present_days': present_days,
            'absent_days': absent_days,
            'late_days': late_days,
            'tests_count': len(recent_tests),
            'tests_avg': round(sum(test_scores) / len(test_scores), 1) if test_scores else None,
            'anticheat_alerts': anticheat_alerts,
            'classes_count': len(visible_rooms),
        },
        'alerts': alerts,
        'pending_tasks': pending_tasks[:30],
        'recent_tests': recent_tests,
        'teachers': list(teachers_map.values()),
        'schedule': schedule,
        'classrooms': [
            {
                'id': r.id,
                'title': r.title,
                'color': r.color,
                'subject': r.subject.name if r.subject else '',
                'teacher_name': (r.owner.first_name or r.owner.username) if r.owner else '',
            }
            for r in visible_rooms
        ],
    })


# ═══════════════════════════════════════════════════════════════════════════
# 2. АДМИНИСТРАТОРСКИЕ ПОЛНОМОЧИЯ (ЦЕНТР УПРАВЛЕНИЯ)
# ═══════════════════════════════════════════════════════════════════════════

@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_overview_view(request):
    """Сводная аналитика платформы + античит-флаги + последние действия админов."""
    from apps.classroom.models import Classroom, Submission
    from apps.lessons.models import Lesson
    from apps.assessments.models import Test, TestAttempt
    from apps.messages.models import Message

    week_ago = timezone.now() - timedelta(days=7)
    role_counts = {
        r['role']: r['c']
        for r in User.objects.filter(is_staff=False, is_superuser=False).values('role').annotate(c=Count('id'))
    }

    flagged = list(
        TestAttempt.objects.filter(violation_count__gt=0)
        .select_related('user', 'test')
        .order_by('-created_at')[:15]
    )

    return Response({
        'users': {
            'total': User.objects.count(),
            'students': role_counts.get('student', 0),
            'teachers': role_counts.get('teacher', 0),
            'parents': role_counts.get('parent', 0),
            'admins': User.objects.filter(Q(role='admin') | Q(is_staff=True) | Q(is_superuser=True)).distinct().count(),
            'banned': User.objects.filter(is_active=False).count(),
            'new_7d': User.objects.filter(date_joined__gte=week_ago).count(),
            'active_7d': User.objects.filter(last_login__gte=week_ago).count(),
        },
        'content': {
            'classrooms': Classroom.objects.count(),
            'lessons_total': Lesson.objects.count(),
            'lessons_published': Lesson.objects.filter(is_published=True).count(),
            'tests_total': Test.objects.count(),
            'attempts_total': TestAttempt.objects.count(),
            'submissions_total': Submission.objects.count(),
            'parent_links': ParentLink.objects.count(),
            'messages_total': Message.objects.count(),
        },
        'anticheat_flagged': [
            {
                'id': a.id,
                'student_username': a.user.username if a.user else 'Гость',
                'student_name': (a.user.first_name or a.user.username) if a.user else 'Гость',
                'test_id': a.test_id,
                'test_title': a.test.title if a.test else 'Тест',
                'score': round(float(a.score), 1),
                'violation_count': a.violation_count,
                'violations': (a.violations or [])[:5],
                'created_at': a.created_at.isoformat(),
            }
            for a in flagged
        ],
        'audit_log': (cache.get(_AUDIT_CACHE_KEY) or [])[:25],
    })


@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_users_list_view(request):
    """Расширенный список всех пользователей с фильтрами (?q=, ?role=, ?active=0|1)."""
    from apps.accounts.views import _is_locked
    from apps.classroom.models import Classroom, Enrollment

    qs = User.objects.all().order_by('-date_joined', 'id')
    q = (request.query_params.get('q') or '').strip()
    role = (request.query_params.get('role') or '').strip()
    active = (request.query_params.get('active') or '').strip()

    if q:
        qs = qs.filter(
            Q(username__icontains=q)
            | Q(first_name__icontains=q)
            | Q(last_name__icontains=q)
            | Q(email__icontains=q)
            | Q(grade__icontains=q)
            | Q(school_name__icontains=q)
            | Q(region__icontains=q)
        )
    if role == 'admin':
        qs = qs.filter(Q(role='admin') | Q(is_staff=True) | Q(is_superuser=True))
    elif role in ('student', 'teacher', 'parent'):
        qs = qs.filter(role=role, is_staff=False, is_superuser=False)
    if active == '1':
        qs = qs.filter(is_active=True)
    elif active == '0':
        qs = qs.filter(is_active=False)

    users = list(qs[:300])
    uids = [u.id for u in users]

    children_counts = dict(ParentLink.objects.filter(parent_id__in=uids).values_list('parent_id').annotate(c=Count('id')))
    parents_counts = dict(ParentLink.objects.filter(student_id__in=uids).values_list('student_id').annotate(c=Count('id')))
    owned_cls = dict(Classroom.objects.filter(owner_id__in=uids).values_list('owner_id').annotate(c=Count('id')))
    joined_cls = dict(Enrollment.objects.filter(student_id__in=uids).values_list('student_id').annotate(c=Count('id')))

    return Response([
        {
            'id': u.id,
            'username': u.username,
            'first_name': u.first_name or '',
            'last_name': u.last_name or '',
            'email': u.email or '',
            'grade': u.grade or '',
            'school_name': u.school_name or '',
            'region': u.region or '',
            'telegram_chat_id': u.telegram_chat_id or '',
            'role': u.role,
            'is_active': u.is_active,
            'is_staff': u.is_staff,
            'is_superuser': u.is_superuser,
            'date_joined': u.date_joined.isoformat() if u.date_joined else None,
            'last_login': u.last_login.isoformat() if u.last_login else None,
            'children_count': children_counts.get(u.id, 0),
            'parents_count': parents_counts.get(u.id, 0),
            'classes_count': owned_cls.get(u.id, 0) + joined_cls.get(u.id, 0),
            'is_locked': _is_locked(u.username),
        }
        for u in users
    ])


@api_view(['POST'])
@permission_classes([IsAdmin])
def admin_user_create_view(request):
    """Админ создаёт пользователя любой роли (student/teacher/parent; admin — только суперпользователь)."""
    raw_u = request.data.get('username')
    raw_p = request.data.get('password')
    raw_fn = request.data.get('first_name') or ''
    raw_ln = request.data.get('last_name') or ''
    raw_email = request.data.get('email') or ''
    raw_grade = request.data.get('grade') or ''
    raw_school = request.data.get('school_name') or ''
    raw_region = request.data.get('region') or ''
    raw_tg = request.data.get('telegram_chat_id') or ''
    raw_role = (request.data.get('role') or 'student').strip()

    if not isinstance(raw_u, str) or not isinstance(raw_p, str):
        return Response({'error': 'Укажите логин и пароль'}, status=status.HTTP_400_BAD_REQUEST)
    username = raw_u.strip()
    if len(username) < 3 or len(username) > 150:
        return Response({'error': 'Логин должен быть от 3 до 150 символов'}, status=status.HTTP_400_BAD_REQUEST)
    if raw_role not in ('student', 'teacher', 'parent', 'admin'):
        return Response({'error': 'Недопустимая роль'}, status=status.HTTP_400_BAD_REQUEST)
    if raw_role == 'admin' and not request.user.is_superuser:
        return Response({'error': 'Создавать администраторов может только суперпользователь'}, status=status.HTTP_403_FORBIDDEN)
    try:
        _USERNAME_VALIDATOR(username)
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(username__iexact=username).exists():
        return Response({'error': 'Этот логин уже занят'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        email = normalize_and_validate_email(str(raw_email))
        first_name = _clean_person_name(str(raw_fn), 'Имя', max_len=150)
        last_name = _clean_person_name(str(raw_ln), 'Фамилия', max_len=150)
        grade = _clean_person_name(str(raw_grade), 'Класс', max_len=16)
        school_name = _clean_person_name(str(raw_school), 'Школа', max_len=160)
        region = _clean_person_name(str(raw_region), 'Область / город', max_len=80)
        telegram_chat_id = validate_telegram_chat_id_value(str(raw_tg))
    except drf_serializers.ValidationError as exc:
        detail = exc.detail[0] if isinstance(exc.detail, list) else exc.detail
        return Response({'error': str(detail)}, status=status.HTTP_400_BAD_REQUEST)
    try:
        validate_password(raw_p, user=User(username=username, email=email, first_name=first_name))
    except _VE as e:
        return Response({'error': ' '.join(getattr(e, 'messages', [str(e)]))}, status=status.HTTP_400_BAD_REQUEST)

    u = User.objects.create_user(
        username=username,
        email=email,
        password=raw_p,
        role=raw_role,
        first_name=first_name,
        last_name=last_name,
        grade=grade,
        school_name=school_name,
        region=region,
        telegram_chat_id=telegram_chat_id,
        is_staff=(raw_role == 'admin'),
    )
    record_admin_audit(request.user, 'create_user', u.username, f'Роль: {raw_role}')
    return Response({'status': 'ok', 'user': UserSerializer(u).data}, status=status.HTTP_201_CREATED)


@api_view(['PATCH'])
@permission_classes([IsAdmin])
def admin_user_update_view(request, user_id: int):
    """Админ обновляет роль, статус блокировки (бан/разбан), имя или снимает блокировку входа."""
    from apps.accounts.views import _clear_login_failures

    target = User.objects.filter(pk=user_id).first()
    if not target:
        return Response({'error': 'Пользователь не найден'}, status=status.HTTP_404_NOT_FOUND)

    is_target_staff = bool(target.is_superuser or target.is_staff or target.role == 'admin')
    if target.is_superuser and not request.user.is_superuser:
        return Response({'error': 'Нельзя изменять суперпользователя'}, status=status.HTTP_403_FORBIDDEN)
    if is_target_staff and not request.user.is_superuser and target.id != request.user.id:
        return Response({'error': 'Изменять администраторов может только суперпользователь'}, status=status.HTTP_403_FORBIDDEN)

    data = request.data or {}
    changes = []

    if 'role' in data:
        new_role = str(data.get('role') or '').strip()
        if new_role not in ('student', 'teacher', 'parent', 'admin'):
            return Response({'error': 'Недопустимая роль'}, status=status.HTTP_400_BAD_REQUEST)
        if target.id == request.user.id and new_role != target.role:
            return Response({'error': 'Нельзя изменить собственную роль'}, status=status.HTTP_400_BAD_REQUEST)
        if new_role == 'admin' and not request.user.is_superuser:
            return Response({'error': 'Назначать роль администратора может только суперпользователь'}, status=status.HTTP_403_FORBIDDEN)
        if target.role != new_role:
            old_role = target.role
            target.role = new_role
            if not target.is_superuser:
                target.is_staff = (new_role == 'admin')
            changes.append(f'роль: {old_role} -> {new_role}')

    if 'is_active' in data:
        new_active = bool(data.get('is_active'))
        if target.id == request.user.id and not new_active:
            return Response({'error': 'Нельзя заблокировать собственный аккаунт'}, status=status.HTTP_400_BAD_REQUEST)
        if target.is_superuser and not new_active:
            return Response({'error': 'Нельзя заблокировать суперпользователя'}, status=status.HTTP_403_FORBIDDEN)
        if target.is_active != new_active:
            target.is_active = new_active
            changes.append('разблокирован' if new_active else 'заблокирован (бан)')

    if 'email' in data and isinstance(data['email'], str):
        try:
            new_email = normalize_and_validate_email(data['email'], exclude_user_id=target.pk)
        except drf_serializers.ValidationError as exc:
            detail = exc.detail[0] if isinstance(exc.detail, list) else exc.detail
            return Response({'error': str(detail)}, status=status.HTTP_400_BAD_REQUEST)
        if target.email != new_email:
            target.email = new_email
            changes.append('email обновлён')

    if 'telegram_chat_id' in data and isinstance(data['telegram_chat_id'], str):
        try:
            new_tg = validate_telegram_chat_id_value(data['telegram_chat_id'])
        except drf_serializers.ValidationError as exc:
            detail = exc.detail[0] if isinstance(exc.detail, list) else exc.detail
            return Response({'error': str(detail)}, status=status.HTTP_400_BAD_REQUEST)
        if target.telegram_chat_id != new_tg:
            target.telegram_chat_id = new_tg
            changes.append('telegram_chat_id обновлён')

    field_specs = (
        ('first_name', 'Имя', 150),
        ('last_name', 'Фамилия', 150),
        ('grade', 'Класс', 16),
        ('school_name', 'Школа', 160),
        ('region', 'Область / город', 80),
    )
    for field, label, max_len in field_specs:
        if field in data and isinstance(data[field], str):
            try:
                val = _clean_person_name(data[field], label, max_len=max_len)
            except drf_serializers.ValidationError as exc:
                detail = exc.detail[0] if isinstance(exc.detail, list) else exc.detail
                return Response({'error': str(detail)}, status=status.HTTP_400_BAD_REQUEST)
            if getattr(target, field) != val:
                setattr(target, field, val)
                changes.append(f'{field} обновлён')

    if changes:
        target.save()
        # Если роль поменяли — подчищаем осиротевшие связи ParentLink
        if any(c.startswith('роль:') for c in changes):
            if target.role != 'parent':
                ParentLink.objects.filter(parent=target).delete()
            if target.role != 'student':
                ParentLink.objects.filter(student=target).delete()
        # Если пользователя забанили или понизили роль — сразу разрываем все активные JWT-сессии!
        if not target.is_active or any(c.startswith('роль:') for c in changes):
            _revoke_user_sessions(target)
        record_admin_audit(request.user, 'update_user', target.username, '; '.join(changes))

    if data.get('unlock_login'):
        _clear_login_failures(target.username)
        record_admin_audit(request.user, 'unlock_login', target.username, 'Снята блокировка брутфорса входа')

    return Response({
        'status': 'ok',
        'user': {
            'id': target.id,
            'username': target.username,
            'first_name': target.first_name or '',
            'last_name': target.last_name or '',
            'email': target.email or '',
            'grade': target.grade or '',
            'school_name': target.school_name or '',
            'region': target.region or '',
            'telegram_chat_id': target.telegram_chat_id or '',
            'role': target.role,
            'is_active': target.is_active,
            'is_staff': target.is_staff,
            'is_superuser': target.is_superuser,
        },
        'changes': changes,
    })


@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_moderation_list_view(request):
    """Модерация всего контента школы: классы, уроки, тесты и флаги античита."""
    from apps.classroom.models import Classroom
    from apps.lessons.models import Lesson
    from apps.assessments.models import Test, TestAttempt

    kind = (request.query_params.get('kind') or 'classrooms').strip()
    q = (request.query_params.get('q') or '').strip()

    if kind == 'classrooms':
        qs = Classroom.objects.select_related('owner', 'subject').annotate(
            students_count=Count('enrollments', distinct=True),
            assignments_count=Count('assignments', distinct=True),
        ).order_by('-created_at')
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(owner__username__icontains=q) | Q(invite_code__icontains=q))
        return Response([
            {
                'id': r.id,
                'title': r.title,
                'code': r.invite_code,
                'owner': r.owner.username if r.owner else '—',
                'subject': r.subject.name if r.subject else '',
                'students_count': r.students_count,
                'assignments_count': r.assignments_count,
                'is_paid': r.is_paid,
                'created_at': r.created_at.isoformat() if r.created_at else None,
            }
            for r in qs[:150]
        ])

    if kind == 'lessons':
        qs = Lesson.objects.select_related('owner', 'subject').order_by('-created_at')
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(owner__username__icontains=q))
        return Response([
            {
                'id': l.id,
                'title': l.title,
                'owner': l.owner.username if l.owner else 'Система',
                'subject': l.subject.name if l.subject else '',
                'is_published': l.is_published,
                'created_at': l.created_at.isoformat() if l.created_at else None,
            }
            for l in qs[:150]
        ])

    if kind == 'tests':
        qs = Test.objects.select_related('owner', 'subject').annotate(
            questions_count=Count('questions', distinct=True),
            attempts_count=Count('attempts', distinct=True),
        ).order_by('-created_at')
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(owner__username__icontains=q))
        return Response([
            {
                'id': t.id,
                'title': t.title,
                'owner': t.owner.username if t.owner else 'Система',
                'subject': t.subject.name if t.subject else '',
                'is_public': t.is_public,
                'questions_count': t.questions_count,
                'attempts_count': t.attempts_count,
                'created_at': t.created_at.isoformat() if t.created_at else None,
            }
            for t in qs[:150]
        ])

    if kind == 'anticheat':
        qs = TestAttempt.objects.filter(violation_count__gt=0).select_related('user', 'test').order_by('-created_at')
        if q:
            qs = qs.filter(Q(user__username__icontains=q) | Q(test__title__icontains=q))
        return Response([
            {
                'id': a.id,
                'student_username': a.user.username if a.user else 'Гость',
                'student_name': (a.user.first_name or a.user.username) if a.user else 'Гость',
                'test_id': a.test_id,
                'test_title': a.test.title if a.test else 'Тест',
                'score': round(float(a.score), 1),
                'violation_count': a.violation_count,
                'violations': (a.violations or [])[:6],
                'created_at': a.created_at.isoformat(),
            }
            for a in qs[:100]
        ])

    return Response({'error': 'Неизвестный тип kind'}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([IsAdmin])
def admin_moderation_action_view(request):
    """Действия модерации: удаление спама/класса/урока/теста, переключение публикации, сброс попытки."""
    from apps.classroom.models import Classroom
    from apps.lessons.models import Lesson
    from apps.assessments.models import Test, TestAttempt

    act = str((request.data or {}).get('action') or '').strip()
    obj_id = (request.data or {}).get('id')
    if not obj_id or not str(obj_id).isdigit():
        return Response({'error': 'Укажите корректный id'}, status=status.HTTP_400_BAD_REQUEST)
    oid = int(obj_id)

    if act == 'delete_classroom':
        obj = Classroom.objects.filter(pk=oid).first()
        if not obj: return Response({'error': 'Класс не найден'}, status=404)
        title = obj.title
        obj.delete()
        record_admin_audit(request.user, 'delete_classroom', f'#{oid}', title)
        return Response({'status': 'ok'})

    if act == 'delete_lesson':
        obj = Lesson.objects.filter(pk=oid).first()
        if not obj: return Response({'error': 'Урок не найден'}, status=404)
        title = obj.title
        obj.delete()
        record_admin_audit(request.user, 'delete_lesson', f'#{oid}', title)
        return Response({'status': 'ok'})

    if act == 'toggle_lesson_publish':
        obj = Lesson.objects.filter(pk=oid).first()
        if not obj: return Response({'error': 'Урок не найден'}, status=404)
        obj.is_published = not obj.is_published
        obj.save(update_fields=['is_published'])
        record_admin_audit(request.user, 'toggle_lesson_publish', f'#{oid}', f'{obj.title} -> {"опубликован" if obj.is_published else "черновик"}')
        return Response({'status': 'ok', 'is_published': obj.is_published})

    if act == 'delete_test':
        obj = Test.objects.filter(pk=oid).first()
        if not obj: return Response({'error': 'Тест не найден'}, status=404)
        title = obj.title
        obj.delete()
        record_admin_audit(request.user, 'delete_test', f'#{oid}', title)
        return Response({'status': 'ok'})

    if act == 'toggle_test_public':
        obj = Test.objects.filter(pk=oid).first()
        if not obj: return Response({'error': 'Тест не найден'}, status=404)
        obj.is_public = not obj.is_public
        obj.save(update_fields=['is_public'])
        record_admin_audit(request.user, 'toggle_test_public', f'#{oid}', f'{obj.title} -> {"публичный" if obj.is_public else "приватный"}')
        return Response({'status': 'ok', 'is_public': obj.is_public})

    if act == 'delete_attempt':
        obj = TestAttempt.objects.filter(pk=oid).first()
        if not obj: return Response({'error': 'Попытка не найдена'}, status=404)
        who = obj.user.username if obj.user else 'Гость'
        t_title = obj.test.title if obj.test else ''
        obj.delete()
        record_admin_audit(request.user, 'delete_attempt', who, f'Сброшена попытка теста «{t_title}»')
        return Response({'status': 'ok'})

    return Response({'error': 'Неизвестное действие модерации'}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
@permission_classes([IsAdmin])
def admin_audit_list_view(request):
    return Response(cache.get(_AUDIT_CACHE_KEY) or [])
