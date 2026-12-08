"""API модуля Э-Күндөлүк (Электронный журнал, четвертные оценки, аналитика КР,
подгруппы, характеристики, БУП/учебники, уведомления, дневник ученика и родителя).

Роутинг: /api/kundoluk/<action>/
"""
import csv
import math
import re
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import URLValidator
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.accounts.models import ParentLink
from apps.catalog.models import Subject
from apps.classroom.models import Classroom, Enrollment
from apps.common.safety import csv_safe
from .kundoluk_serializers import (
    AcademicYearSerializer,
    ClassroomSubgroupSerializer,
    JournalEntrySerializer,
    JournalLessonSerializer,
    QuarterGradeSerializer,
    SchoolNoticeSerializer,
    StudentCharacterizationSerializer,
    TextbookSerializer,
)
from .models import (
    AcademicYear,
    Attendance,
    ClassroomSubgroup,
    HomeworkCheck,
    JournalEntry,
    JournalLesson,
    LessonSlot,
    QuarterGrade,
    QuarterPeriod,
    SchoolNotice,
    StudentCharacterization,
    Substitution,
    Textbook,
    Topic,
    WORK_TYPE_WEIGHTS,
)

User = get_user_model()
_HTTP_URL_VALIDATOR = URLValidator(schemes=['http', 'https'])
_ACADEMIC_YEAR_RE = re.compile(r'^(\d{4})-(\d{4})$')
_SAFE_FNAME_RE = re.compile(r'[^A-Za-z0-9._-]+')

BELL_SLOTS = [
    {'num': 1, 'time': '08:00–08:45'},
    {'num': 2, 'time': '08:50–09:35'},
    {'num': 3, 'time': '09:40–10:25'},
    {'num': 4, 'time': '10:35–11:20'},
    {'num': 5, 'time': '11:25–12:10'},
    {'num': 6, 'time': '12:15–13:00'},
    {'num': 7, 'time': '13:10–13:55'},
    {'num': 8, 'time': '14:00–14:45'},
]

WORK_TYPES_META = [
    {'key': 'regular', 'ru': 'Оценка', 'kg': 'Баа', 'en': 'Regular', 'short_ru': 'Оц', 'short_kg': 'Баа', 'weight': 1.0},
    {'key': 'control', 'ru': 'Контрольная работа', 'kg': 'Текшерүү иши', 'en': 'Control work', 'short_ru': 'КР', 'short_kg': 'ТИ', 'weight': 2.0},
    {'key': 'practical', 'ru': 'Практическая работа', 'kg': 'Практикалык иш', 'en': 'Practical work', 'short_ru': 'ПР', 'short_kg': 'ПИ', 'weight': 1.5},
    {'key': 'test', 'ru': 'Тест', 'kg': 'Тест', 'en': 'Quiz / Test', 'short_ru': 'Тест', 'short_kg': 'Тест', 'weight': 1.5},
    {'key': 'written', 'ru': 'Письменная работа', 'kg': 'Жазуу иши', 'en': 'Written work', 'short_ru': 'Письм', 'short_kg': 'ЖИ', 'weight': 1.5},
    {'key': 'lab', 'ru': 'Лабораторная работа', 'kg': 'Лабораториялык иш', 'en': 'Lab work', 'short_ru': 'Лаб', 'short_kg': 'ЛИ', 'weight': 1.5},
]

KR_BOP_DECREES = [
    {
        'id': 'bop-12y-969',
        'title_ru': 'Базисный учебный план на 2026–2027 уч. год (12-летняя модель, переходный этап)',
        'title_kg': '2026–2027 окуу жылына Базистик окуу планы (12 жылдык модель, өткөөл этап)',
        'title_en': 'Basic Curriculum 2026–2027 (12-year transition model)',
        'order': 'Приказ МОиН КР № 969/1',
        'scope': '1–12 классы (общеобразовательные организации КР)',
        'hours_note': 'Включает государственный, школьный и элективный компоненты, деление на подгруппы при ≥25 уч.',
    },
    {
        'id': 'bop-11y-973',
        'title_ru': 'Базисный учебный план на 2026–2027 уч. год (11-летняя программа)',
        'title_kg': '2026–2027 окуу жылына Базистик окуу планы (11 жылдык программа)',
        'title_en': 'Basic Curriculum 2026–2027 (11-year program)',
        'order': 'Приказ МОиН КР № 973/1',
        'scope': '1–11 классы (кыргызский, русский, узбекский, таджикский языки обучения)',
        'hours_note': 'Минимальное количество оценок для аттестации за четверть — не менее 3 оценок.',
    },
    {
        'id': 'gos-eval-kr',
        'title_ru': 'Государственный образовательный стандарт оценивания (МОиН КР)',
        'title_kg': 'КР ББжИМ баалоонун мамлекеттик билим берүү стандарты',
        'title_en': 'State Educational Assessment Standard (MoES KR)',
        'order': 'Критериальная шкала и весовые коэффициенты',
        'scope': '5-балльная система (85–100% = «5», 70–84% = «4», 50–69% = «3», <50% = «2»)',
        'hours_note': 'Качество знаний = (5+4)/N; Успеваемость = (5+4+3)/N; СОУ (Симонов) = (100·n5 + 64·n4 + 36·n3 + 16·n2 + 7·nНС)/N.',
    },
]

KR_TEXTBOOKS_SEED = [
    ('Математика 5 класс', 'Математика', 'Математикалык', 'Математическая', '5', 'ru', 'Виленкин Н.Я., Жохов В.И.', 'Билим-компьютер', 2024, False, True),
    ('Алгебра 7 класс', 'Математика', 'Математикалык', 'Математическая', '7', 'ru', 'Макарычев Ю.Н., Миндюк Н.Г.', 'Мектеп', 2024, False, True),
    ('Алгебра 8 класс', 'Математика', 'Математикалык', 'Математическая', '8', 'ru', 'Байзаков А.Б., Макарычев Ю.Н.', 'Мектеп', 2025, True, True),
    ('Алгебра 9 класс', 'Математика', 'Математикалык', 'Математическая', '9', 'ru', 'Кыдыралиев С.К., Урдалетова А.Б.', 'Билим', 2025, True, True),
    ('Физика 7 класс', 'Физика', 'Табигый-илимий', 'Естественно-научная', '7', 'ru', 'Мамбетакунов Э., Перышкин А.В.', 'Билим', 2024, False, True),
    ('Физика 8 класс', 'Физика', 'Табигый-илимий', 'Естественно-научная', '8', 'ru', 'Мамбетакунов Э., Мурзаибраимова Б.', 'Билим', 2025, True, True),
    ('Информатика 7–9 класс', 'Информатика', 'Технологиялык', 'Технологическая', '8', 'ru', 'Орускулов Т., Касымалиев М.', 'Учкун', 2025, True, True),
    ('Информатика 8-класс', 'Информатика', 'Технологиялык', 'Технологическая', '8', 'kg', 'Орускулов Т., Касымалиев М.', 'Учкун', 2025, True, True),
    ('Химия 8 класс', 'Химия', 'Табигый-илимий', 'Естественно-научная', '8', 'ru', 'Рыспаева Б., Кудайбергенов Т.', 'Билим', 2024, False, True),
    ('Кыргызстан тарыхы 8-класс', 'История Кыргызстана', 'Социалдык', 'Социальная', '8', 'kg', 'Өмүрбеков Т.Н., Чоротегин Т.К.', 'Кутаалам', 2025, True, True),
    ('История Кыргызстана 9 класс', 'История Кыргызстана', 'Социалдык', 'Социальная', '9', 'ru', 'Осмонов Ө.Ж., Мырзакматова А.', 'Билим', 2025, True, True),
    ('Кыргыз тили 8-класс', 'Кыргызский язык', 'Филологиялык', 'Филологическая', '8', 'kg', 'Мусаев С., Абдувалиев И.', 'Учкун', 2025, True, True),
    ('Русский язык 8 класс', 'Русский язык', 'Филологиялык', 'Филологическая', '8', 'ru', 'Бреусенко Л.М., Матохина Т.А.', 'Билим', 2024, False, True),
    ('English 8 (12-year)', 'Английский язык', 'Филологиялык', 'Филологическая', '8', 'en', 'Fatemeh A., Baltaeva N.', 'Cambridge / МОиН КР', 2025, True, True),
]


def _is_admin(u):
    return bool(u and u.is_authenticated and (u.is_staff or getattr(u, 'role', None) == 'admin'))


def _is_teacher(u):
    return bool(u and u.is_authenticated and (_is_admin(u) or getattr(u, 'role', None) == 'teacher'))


def _is_ascii_digits(s: str) -> bool:
    return bool(s) and s.isascii() and s.isdigit()


def _parse_date(val, field='date', required=True):
    if val is None or str(val).strip() == '':
        if required:
            raise ValidationError({field: 'Укажите дату в формате YYYY-MM-DD'})
        return None
    try:
        return date.fromisoformat(str(val).strip()[:10])
    except (ValueError, TypeError):
        raise ValidationError({field: 'Неверный формат даты (YYYY-MM-DD)'})


def _parse_int(val, field='id', default=None):
    if val is None or val == '' or val == 'null':
        return default
    if isinstance(val, bool):
        raise ValidationError({field: 'Ожидается целое число'})
    if isinstance(val, int):
        return val
    if isinstance(val, float):
        if math.isfinite(val) and val.is_integer():
            return int(val)
        raise ValidationError({field: 'Ожидается целое число'})
    s = str(val).strip()
    if s.startswith('-'):
        if _is_ascii_digits(s[1:]):
            return int(s)
        raise ValidationError({field: 'Ожидается целое число'})
    if _is_ascii_digits(s):
        return int(s)
    raise ValidationError({field: 'Ожидается целое число'})


def _parse_bool(val, default=False) -> bool:
    if val is None:
        return default
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return bool(val)
    s = str(val).strip().lower()
    if s in ('1', 'true', 'yes', 'on'):
        return True
    if s in ('0', 'false', 'no', 'off', ''):
        return False
    return default


def _parse_float(val, field='value', min_val=None, max_val=None, default=None):
    if val is None or val == '' or val == 'null':
        return default
    if isinstance(val, bool):
        raise ValidationError({field: 'Ожидается число'})
    try:
        f = float(str(val).strip().replace(',', '.'))
    except (ValueError, TypeError):
        raise ValidationError({field: 'Ожидается корректное число'})
    if not math.isfinite(f):
        raise ValidationError({field: 'Недопустимое числовое значение'})
    if min_val is not None and f < min_val:
        raise ValidationError({field: f'Значение не может быть меньше {min_val}'})
    if max_val is not None and f > max_val:
        raise ValidationError({field: f'Значение не может быть больше {max_val}'})
    return f


def _full_name(user):
    if not user:
        return ''
    return f'{user.first_name} {user.last_name}'.strip() or user.username


def _round_grade(avg):
    """Официальное школьное округление (half-up): >=4.50 -> 5, >=3.50 -> 4, >=2.50 -> 3."""
    if avg is None:
        return None
    if avg >= 4.5:
        return 5
    if avg >= 3.5:
        return 4
    if avg >= 2.5:
        return 3
    return 2


def _pct_to_kr_grade(pct):
    """Перевод % теста по шкале МОиН КР в 5-балльную оценку."""
    if pct is None:
        return None
    if pct >= 85:
        return 5
    if pct >= 70:
        return 4
    if pct >= 50:
        return 3
    return 2


def _compute_achievement_metrics(n5, n4, n3, n2, n_ns, total_n):
    """Официальные формулы Чейрек Отчет (АИС «Күндөлүк»): % качества, % успеваемости, % СОУ (Симонов)."""
    if total_n <= 0:
        return {'quality_pct': 0.0, 'passing_pct': 0.0, 'sou_pct': 0.0}
    quality = round(((n5 + n4) / total_n) * 100.0, 1)
    passing = round(((n5 + n4 + n3) / total_n) * 100.0, 1)
    sou = round((100 * n5 + 64 * n4 + 36 * n3 + 16 * n2 + 7 * n_ns) / total_n, 1)
    return {'quality_pct': quality, 'passing_pct': passing, 'sou_pct': sou}


def _default_academic_year_name(d: date) -> str:
    y = d.year if d.month >= 9 else d.year - 1
    return f'{y}-{y + 1}'


def _quarter_for_date(d: date, ay: AcademicYear | None = None) -> int:
    if ay is not None:
        for qp in ay.quarters.all():
            if qp.start_date <= d <= qp.end_date:
                return qp.number
    # Согласовано со стандартным календарём _ensure_quarters
    if (d.month == 9) or (d.month == 10) or (d.month == 11 and d.day <= 5):
        return 1
    if (d.month == 11 and d.day > 5) or (d.month == 12):
        return 2
    if d.month in (1, 2) or (d.month == 3 and d.day <= 25):
        return 3
    return 4


def _ensure_quarters(ay: AcademicYear):
    if ay.quarters.count() >= 4:
        return
    y0 = ay.start_date.year
    y1 = y0 + 1
    specs = [
        (1, 'I четверть', 'I чейрек', date(y0, 9, 1), date(y0, 11, 5), date(y0, 10, 25), date(y0, 11, 10)),
        (2, 'II четверть', 'II чейрек', date(y0, 11, 6), date(y0, 12, 31), date(y0, 12, 18), date(y0, 12, 31)),
        (3, 'III четверть', 'III чейрек', date(y1, 1, 1), date(y1, 3, 25), date(y1, 3, 10), date(y1, 3, 25)),
        (4, 'IV четверть', 'IV чейрек', date(y1, 3, 26), date(y1, 5, 31), date(y1, 5, 18), date(y1, 6, 5)),
    ]
    for num, tru, tkg, s, e, gf, gu in specs:
        QuarterPeriod.objects.get_or_create(
            academic_year=ay,
            number=num,
            defaults={
                'title_ru': tru,
                'title_kg': tkg,
                'start_date': s,
                'end_date': e,
                'grading_open_from': gf,
                'grading_open_until': gu,
                'is_locked': False,
                'min_grades_required': 3,
            },
        )


def _ensure_academic_year(year_name: str | None = None, allow_create_custom: bool = False) -> AcademicYear:
    today = timezone.localdate()
    raw = (year_name or '').strip()
    if not raw:
        cur = AcademicYear.objects.filter(is_current=True).first()
        if cur:
            _ensure_quarters(cur)
            return cur
        raw = _default_academic_year_name(today)
        allow_create_custom = True

    m = _ACADEMIC_YEAR_RE.match(raw)
    if not m:
        raise ValidationError({'academic_year': 'Формат учебного года: YYYY-YYYY (например, 2026-2027)'})
    y0, y1 = int(m.group(1)), int(m.group(2))
    if not (2000 <= y0 <= 2100 and y1 == y0 + 1):
        raise ValidationError({'academic_year': 'Некорректный учебный год (ожидается YYYY-(YYYY+1))'})

    ay = AcademicYear.objects.filter(name=raw).first()
    if not ay:
        if not allow_create_custom:
            # Не загрязняем глобальную таблицу случайными GET-запросами
            cur = AcademicYear.objects.filter(is_current=True).first()
            if cur:
                _ensure_quarters(cur)
                return cur
            raw = _default_academic_year_name(today)
            y0 = int(raw.split('-')[0])
        ay, _ = AcademicYear.objects.get_or_create(
            name=raw,
            defaults={
                'start_date': date(y0, 9, 1),
                'end_date': date(y0 + 1, 5, 31),
                'is_current': not AcademicYear.objects.filter(is_current=True).exists(),
            },
        )
    _ensure_quarters(ay)
    return ay


def _check_quarter_unlocked(user, ay: AcademicYear, quarter_num: int | None):
    if _is_admin(user) or not quarter_num:
        return
    qp = ay.quarters.filter(number=quarter_num).first()
    if qp and qp.is_locked:
        raise PermissionDenied(f'Четверть {quarter_num} ({ay.name}) закрыта для редактирования')


def _visible_classrooms(user):
    qs = Classroom.objects.select_related('owner', 'subject').all()
    if not user or not user.is_authenticated:
        return qs.none()
    if _is_admin(user):
        return qs
    role = getattr(user, 'role', None)
    if role == 'teacher':
        return qs.filter(owner=user)
    if role == 'parent':
        return qs.filter(
            Q(enrollments__student__child_links__parent=user)
            & (Q(is_paid=False) | Q(enrollments__access_granted=True))
        ).distinct()
    # student
    return qs.filter(
        Q(enrollments__student=user) & (Q(is_paid=False) | Q(enrollments__access_granted=True))
    ).distinct()


def _owned_classroom(user, room_id) -> Classroom:
    rid = _parse_int(room_id, 'classroom')
    if not rid:
        raise ValidationError({'classroom': 'Укажите classroom'})
    room = Classroom.objects.select_related('owner', 'subject').filter(pk=rid).first()
    if not room:
        raise NotFound('Класс не найден')
    if not (_is_admin(user) or room.owner_id == user.id):
        raise PermissionDenied('Редактировать журнал может только учитель этого класса или админ')
    return room


def _readable_classroom(user, room_id) -> Classroom:
    rid = _parse_int(room_id, 'classroom')
    if not rid:
        raise ValidationError({'classroom': 'Укажите classroom'})
    room = Classroom.objects.select_related('owner', 'subject').filter(pk=rid).first()
    if not room:
        raise NotFound('Класс не найден')
    if not (_is_admin(user) or room.owner_id == user.id or room.has_access(user)):
        raise PermissionDenied('Нет доступа к этому классу')
    return room


def _active_students(room: Classroom):
    qs = room.enrollments.filter(access_granted=True) if room.is_paid else room.enrollments.all()
    return [e.student for e in qs.select_related('student').order_by('student__first_name', 'student__username')]


def _active_students_by_room(rooms):
    """Пакетная загрузка активных учеников для списка классов (1 запрос вместо N+1)."""
    room_map = {r.id: r for r in rooms}
    out = {rid: [] for rid in room_map}
    if not room_map:
        return out
    enrolls = (
        Enrollment.objects.filter(classroom_id__in=list(room_map.keys()))
        .select_related('student')
        .order_by('student__first_name', 'student__username')
    )
    for e in enrolls:
        rm = room_map.get(e.classroom_id)
        if rm and rm.is_paid and not e.access_granted:
            continue
        out[e.classroom_id].append(e.student)
    return out


def _lessons_for_subject(qs, room: Classroom, subj_id: int | None):
    """Единая логика фильтрации уроков класса по предмету (избегает расхождений journal vs quarter_grades)."""
    if not subj_id:
        return qs
    if room.subject_id and subj_id == room.subject_id:
        return qs.filter(Q(subject_id=subj_id) | Q(subject__isnull=True))
    return qs.filter(subject_id=subj_id)


def _validate_lesson_refs(user, linked_lesson_id=None, linked_test_id=None, subject_id=None, curriculum_topic_id=None):
    """Проверяет существование и права доступа (IDOR-защита) для ссылок JournalLesson."""
    if subject_id is not None:
        if not Subject.objects.filter(pk=subject_id).exists():
            raise ValidationError({'subject': 'Предмет не найден'})
    if curriculum_topic_id is not None:
        if not Topic.objects.filter(pk=curriculum_topic_id).exists():
            raise ValidationError({'curriculum_topic': 'Тема программы не найдена'})
    if linked_lesson_id is not None:
        from apps.lessons.models import Lesson
        les = Lesson.objects.filter(pk=linked_lesson_id).first()
        if not les:
            raise ValidationError({'linked_lesson': 'Урок EduPlatform не найден'})
        if not (_is_admin(user) or les.owner_id == user.id or (les.is_public and les.is_published)):
            raise PermissionDenied('Нет доступа к приватному уроку другого автора')
    if linked_test_id is not None:
        from apps.assessments.models import Test
        tst = Test.objects.filter(pk=linked_test_id).first()
        if not tst:
            raise ValidationError({'linked_test': 'Тест EduPlatform не найден'})
        if not (_is_admin(user) or tst.owner_id == user.id or (tst.is_public and not tst.is_lesson_private)):
            raise PermissionDenied('Нет доступа к приватному тесту другого автора')


def _sync_attendance_from_entry(lesson: JournalLesson, student_id: int, attendance: str, has_grade: bool, actor):
    """Синхронизирует отметку посещаемости из клетки журнала в apps.school.Attendance (включая очистку)."""
    att_map = {
        'absent': 'absent',
        'late': 'late',
        'sick': 'excused',
        'excused': 'excused',
    }
    lnum = max(0, min(9, lesson.lesson_num or 1))
    if attendance in att_map:
        note = 'Болезнь' if attendance == 'sick' else ('Уважительная' if attendance == 'excused' else '')
        Attendance.objects.update_or_create(
            classroom=lesson.classroom,
            student_id=student_id,
            date=lesson.date,
            lesson_num=lnum,
            defaults={'status': att_map[attendance], 'note': note, 'marked_by': actor},
        )
    elif has_grade:
        Attendance.objects.filter(
            classroom=lesson.classroom,
            student_id=student_id,
            date=lesson.date,
            lesson_num=lnum,
        ).exclude(status='present').update(status='present', note='', marked_by=actor)
    else:
        # Очистка отметки пропуска: удаляем синхронизированную запись посещаемости
        Attendance.objects.filter(
            classroom=lesson.classroom,
            student_id=student_id,
            date=lesson.date,
            lesson_num=lnum,
        ).delete()


def _calc_student_quarter_stats(entries, min_grades=3):
    """Точный расчёт средневзвешенного балла и разбивки по типам работ (как в АИС «Күндөлүк»)."""
    by_type = {}
    total_cnt = 0
    total_w_sum = 0.0
    total_w = 0.0
    absences = 0
    lates = 0
    sick = 0
    excused = 0

    for e in entries:
        if e.attendance == 'absent':
            absences += 1
        elif e.attendance == 'late':
            lates += 1
        elif e.attendance == 'sick':
            sick += 1
        elif e.attendance == 'excused':
            excused += 1

        wtype = e.work_type or (e.lesson.work_type if e.lesson_id else 'regular') or 'regular'
        weight = float(e.weight or (e.lesson.weight if e.lesson_id else 1.0) or WORK_TYPE_WEIGHTS.get(wtype, 1.0))
        if not math.isfinite(weight) or weight <= 0:
            weight = 1.0

        for g in (e.grade, e.grade2):
            if g is not None and 1 <= g <= 5:
                rec = by_type.setdefault(wtype, {'count': 0, 'sum': 0.0, 'weighted_sum': 0.0, 'weight_sum': 0.0})
                rec['count'] += 1
                rec['sum'] += g
                rec['weighted_sum'] += g * weight
                rec['weight_sum'] += weight
                total_cnt += 1
                total_w_sum += g * weight
                total_w += weight

    for rec in by_type.values():
        rec['avg'] = round(rec['sum'] / rec['count'], 2) if rec['count'] else None
        rec['weighted_sum'] = round(rec['weighted_sum'], 2)
        rec['weight_sum'] = round(rec['weight_sum'], 2)

    weighted_avg = round(total_w_sum / total_w, 2) if total_w > 0 else None
    suggested = _round_grade(weighted_avg)

    return {
        'by_type': by_type,
        'grades_count': total_cnt,
        'meets_min_grades': total_cnt >= min_grades,
        'needs_more_grades': max(0, min_grades - total_cnt),
        'weighted_sum': round(total_w_sum, 2),
        'weight_total': round(total_w, 2),
        'weighted_avg': weighted_avg,
        'suggested_grade': suggested,
        'absences': absences,
        'lates': lates,
        'sick': sick,
        'excused': excused,
    }


def _calc_non_quarter_stats(smap: dict, period: str):
    """Единый расчёт годовой / экзаменационной / итоговой (аттестат) оценки для превью и автозаполнения."""
    q_vals = [smap[p].grade for p in ('q1', 'q2', 'q3', 'q4') if p in smap and smap[p].grade is not None]
    if period == 'final':
        base = []
        if 'annual' in smap and smap['annual'].grade is not None:
            base.append(smap['annual'].grade)
        if 'state_exam' in smap and smap['state_exam'].grade is not None:
            base.append(smap['state_exam'].grade)
        elif 'transfer_exam' in smap and smap['transfer_exam'].grade is not None:
            base.append(smap['transfer_exam'].grade)
        vals = base if base else q_vals
    else:
        vals = q_vals
    avg_v = round(sum(vals) / len(vals), 2) if vals else None
    return {
        'by_type': {},
        'grades_count': len(vals),
        'meets_min_grades': len(vals) >= 1,
        'needs_more_grades': 0 if vals else 1,
        'weighted_sum': round(sum(vals), 2),
        'weight_total': float(len(vals)),
        'weighted_avg': avg_v,
        'suggested_grade': _round_grade(avg_v),
        'absences': 0, 'lates': 0, 'sick': 0, 'excused': 0,
    }


def _resolve_target_student(request):
    """Определяет ученика с жёсткой fail-closed проверкой прав доступа."""
    u = request.user
    role = getattr(u, 'role', None)
    raw = (request.query_params.get('student') or '').strip()

    if role == 'student':
        return u

    if role == 'parent':
        links = list(ParentLink.objects.filter(parent=u).select_related('student'))
        if not links:
            raise PermissionDenied('К вашему аккаунту родителя пока не привязаны дети')
        if not raw:
            return links[0].student
        for lk in links:
            if str(lk.student_id) == raw or lk.student.username.lower() == raw.lower():
                return lk.student
        raise PermissionDenied('Этот ученик не привязан к вашему аккаунту')

    if not _is_teacher(u):
        raise PermissionDenied('Недостаточно прав для просмотра дневника')

    if not raw:
        raise ValidationError({'student': 'Укажите id или логин ученика'})
    if _is_ascii_digits(raw):
        stu = User.objects.filter(pk=int(raw)).first()
    else:
        stu = User.objects.filter(username__iexact=raw).first()
    if not stu:
        raise NotFound('Ученик не найден')
    if not _is_admin(u):
        has_active = Enrollment.objects.filter(
            classroom__owner=u, student=stu
        ).filter(Q(classroom__is_paid=False) | Q(access_granted=True)).exists()
        if not has_active:
            raise PermissionDenied('Этот ученик не числится в ваших активных классах')
    return stu


class KundolukViewSet(viewsets.ViewSet):
    """Единый API-контроллер модуля Э-Күндөлүк."""
    permission_classes = [permissions.IsAuthenticated]

    # ------------------------------------------------------------------
    # 1. Bootstrap & Teacher Today Hub
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def bootstrap(self, request):
        u = request.user
        cur_year = _ensure_academic_year()
        today = timezone.localdate()
        cur_q = _quarter_for_date(today, cur_year)

        years = AcademicYearSerializer(
            AcademicYear.objects.prefetch_related('quarters').all(), many=True
        ).data

        rooms = list(
            _visible_classrooms(u).annotate(
                active_students_count=Count(
                    'enrollments',
                    filter=Q(is_paid=False) | Q(enrollments__access_granted=True),
                    distinct=True,
                )
            )
        )
        classrooms_out = []
        for rm in rooms:
            classrooms_out.append({
                'id': rm.id,
                'title': rm.title,
                'color': rm.color,
                'subject_id': rm.subject_id,
                'subject_name': rm.subject.name if rm.subject_id else '',
                'subject_icon': rm.subject.icon if rm.subject_id else '📘',
                'owner_id': rm.owner_id,
                'owner_name': _full_name(rm.owner),
                'students_count': rm.active_students_count,
                'is_owner': _is_admin(u) or rm.owner_id == u.id,
            })

        subjects_out = [
            {'id': s.id, 'name': s.name, 'slug': s.slug, 'icon': s.icon or '📘', 'color': s.color or '#3B82F6'}
            for s in Subject.objects.all().order_by('name')
        ]

        children_out = []
        if getattr(u, 'role', None) == 'parent':
            for lk in ParentLink.objects.filter(parent=u).select_related('student'):
                children_out.append({
                    'id': lk.student_id,
                    'username': lk.student.username,
                    'full_name': _full_name(lk.student),
                })

        return Response({
            'role': 'admin' if _is_admin(u) else (getattr(u, 'role', 'student') or 'student'),
            'can_edit': _is_teacher(u),
            'user': {'id': u.id, 'username': u.username, 'full_name': _full_name(u)},
            'academic_years': years,
            'current_year': cur_year.name,
            'current_quarter': cur_q,
            'today': today.isoformat(),
            'classrooms': classrooms_out,
            'subjects': subjects_out,
            'work_types': WORK_TYPES_META,
            'bell_slots': BELL_SLOTS,
            'children': children_out,
        })

    @action(detail=False, methods=['get'])
    def today_hub(self, request):
        """Умная сводка дня для учителя/админа: уроки сегодня, алерты <3 оценок, незаполненные темы/ДЗ, уведомления."""
        u = request.user
        if not _is_teacher(u):
            raise PermissionDenied('Только для учителей и администрации')
        today = timezone.localdate()
        cur_year = _ensure_academic_year(request.query_params.get('academic_year'))
        cur_q = _parse_int(request.query_params.get('quarter'), 'quarter', _quarter_for_date(today, cur_year))
        cur_q = max(1, min(4, cur_q or 1))
        q_period = cur_year.quarters.filter(number=cur_q).first()
        min_req = q_period.min_grades_required if q_period else 3

        rooms = list(_visible_classrooms(u))
        room_ids = [r.id for r in rooms]
        wd = today.isoweekday()
        bell_map = {b['num']: b['time'] for b in BELL_SLOTS}

        slots = list(
            LessonSlot.objects.filter(classroom_id__in=room_ids, weekday=wd)
            .select_related('classroom', 'subject', 'classroom__subject')
        )
        subs_map = {
            (s.classroom_id, s.num): s
            for s in Substitution.objects.filter(classroom_id__in=room_ids, date=today).select_related('subject')
        }
        jlessons_today = {
            (jl.classroom_id, jl.lesson_num): jl
            for jl in JournalLesson.objects.filter(classroom_id__in=room_ids, date=today)
            .select_related('classroom', 'subject', 'classroom__subject')
        }

        today_lessons = []
        seen = set()
        for sl in slots:
            key = (sl.classroom_id, sl.num)
            seen.add(key)
            sub = subs_map.get(key)
            is_cancelled = bool(sub and sub.subject_id is None)
            if is_cancelled:
                continue
            eff_subj = sub.subject if sub else sl.subject
            jl = jlessons_today.get(key)
            today_lessons.append({
                'classroom_id': sl.classroom_id,
                'classroom_title': sl.classroom.title,
                'classroom_color': sl.classroom.color,
                'date': today.isoformat(),
                'lesson_num': sl.num,
                'slot_time': (jl.slot_time if jl and jl.slot_time else bell_map.get(sl.num, '')),
                'subject_id': eff_subj.id if eff_subj else sl.classroom.subject_id,
                'subject_name': (eff_subj.name if eff_subj else (sl.classroom.subject.name if sl.classroom.subject_id else 'Урок')),
                'room': sl.room or (jl.room if jl else ''),
                'is_substitution': bool(sub),
                'journal_lesson_id': jl.id if jl else None,
                'topic': jl.topic if jl else '',
                'has_homework': bool(jl and jl.homework.strip()),
            })
        for key, jl in jlessons_today.items():
            if key in seen:
                continue
            today_lessons.append({
                'classroom_id': jl.classroom_id,
                'classroom_title': jl.classroom.title,
                'classroom_color': jl.classroom.color,
                'date': today.isoformat(),
                'lesson_num': jl.lesson_num,
                'slot_time': jl.slot_time or bell_map.get(jl.lesson_num, ''),
                'subject_id': jl.subject_id or jl.classroom.subject_id,
                'subject_name': (jl.subject.name if jl.subject_id else (jl.classroom.subject.name if jl.classroom.subject_id else 'Урок')),
                'room': jl.room,
                'is_substitution': False,
                'journal_lesson_id': jl.id,
                'topic': jl.topic,
                'has_homework': bool(jl.homework.strip()),
            })
        today_lessons.sort(key=lambda x: (x['lesson_num'], x['classroom_title']))

        q_lessons = list(
            JournalLesson.objects.filter(
                classroom_id__in=room_ids, academic_year=cur_year.name, quarter=cur_q
            ).only('id', 'classroom_id', 'topic', 'homework')
        )
        unfilled_topics = sum(1 for jl in q_lessons if not jl.topic.strip())
        unfilled_hw = sum(1 for jl in q_lessons if not jl.homework.strip())

        lesson_ids = [jl.id for jl in q_lessons]
        entries = list(JournalEntry.objects.filter(lesson_id__in=lesson_ids).select_related('lesson'))
        by_room_stu = {}
        for e in entries:
            cnt = (1 if e.grade is not None else 0) + (1 if e.grade2 is not None else 0)
            k = (e.lesson.classroom_id, e.student_id)
            by_room_stu[k] = by_room_stu.get(k, 0) + cnt

        stus_by_room = _active_students_by_room(rooms)
        low_grades_alerts = []
        total_students = 0
        for rm in rooms:
            stus = stus_by_room.get(rm.id, [])
            total_students += len(stus)
            for st in stus:
                cnt = by_room_stu.get((rm.id, st.id), 0)
                if cnt < min_req:
                    low_grades_alerts.append({
                        'classroom_id': rm.id,
                        'classroom_title': rm.title,
                        'student_id': st.id,
                        'student_name': _full_name(st),
                        'grades_count': cnt,
                        'min_required': min_req,
                    })

        week_ago = today - timedelta(days=7)
        recent_absences = JournalEntry.objects.filter(
            lesson__classroom_id__in=room_ids,
            lesson__date__gte=week_ago,
            attendance='absent',
        ).count()

        notices_qs = SchoolNotice.objects.filter(
            Q(valid_until__isnull=True) | Q(valid_until__gte=today)
        ).filter(
            Q(created_by__is_staff=True) | Q(created_by__role='admin')
            | Q(created_by=u) | Q(classroom_id__in=room_ids)
        ).select_related('classroom', 'created_by')[:5]

        return Response({
            'date': today.isoformat(),
            'academic_year': cur_year.name,
            'quarter': cur_q,
            'min_grades_required': min_req,
            'today_lessons': today_lessons,
            'stats': {
                'classes_count': len(rooms),
                'students_count': total_students,
                'lessons_in_quarter': len(q_lessons),
                'unfilled_topics': unfilled_topics,
                'unfilled_hw': unfilled_hw,
                'low_grades_count': len(low_grades_alerts),
                'recent_absences_7d': recent_absences,
            },
            'low_grades_alerts': low_grades_alerts[:15],
            'notices': SchoolNoticeSerializer(notices_qs, many=True).data,
        })

    # ------------------------------------------------------------------
    # 2. Weekly Schedule + 1-Click Open Lesson
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def schedule(self, request):
        u = request.user
        ref_date = _parse_date(request.query_params.get('week_start') or timezone.localdate().isoformat(), 'week_start')
        monday = ref_date - timedelta(days=ref_date.isoweekday() - 1)
        days = [monday + timedelta(days=i) for i in range(6)]
        sat = days[-1]

        room_id = _parse_int(request.query_params.get('classroom'), 'classroom')
        rooms_qs = _visible_classrooms(u)
        if room_id:
            rooms_qs = rooms_qs.filter(pk=room_id)
        rooms = list(rooms_qs)
        room_ids = [r.id for r in rooms]
        bell_map = {b['num']: b['time'] for b in BELL_SLOTS}

        slots = list(LessonSlot.objects.filter(classroom_id__in=room_ids).select_related('classroom', 'subject', 'classroom__subject'))
        subs = {
            (s.classroom_id, s.date, s.num): s
            for s in Substitution.objects.filter(
                classroom_id__in=room_ids, date__gte=monday, date__lte=sat
            ).select_related('subject')
        }
        jlessons = list(
            JournalLesson.objects.filter(
                classroom_id__in=room_ids, date__gte=monday, date__lte=sat
            ).select_related('classroom', 'subject', 'classroom__subject')
        )
        jl_map = {(jl.classroom_id, jl.date, jl.lesson_num): jl for jl in jlessons}

        jl_ids = [jl.id for jl in jlessons]
        graded_counts = {}
        if jl_ids:
            for lid in JournalEntry.objects.filter(lesson_id__in=jl_ids).filter(
                Q(grade__isnull=False) | ~Q(attendance='')
            ).values_list('lesson_id', flat=True):
                graded_counts[lid] = graded_counts.get(lid, 0) + 1

        cells = []
        seen = set()
        for d in days:
            wd = d.isoweekday()
            for sl in slots:
                if sl.weekday != wd:
                    continue
                key = (sl.classroom_id, d, sl.num)
                seen.add(key)
                sub = subs.get(key)
                jl = jl_map.get(key)
                is_cancelled = bool(sub and sub.subject_id is None)
                if is_cancelled:
                    eff_subj = None
                    subj_name = 'Отмена урока'
                else:
                    eff_subj = sub.subject if sub else (jl.subject if jl and jl.subject_id else sl.subject)
                    subj_name = (eff_subj.name if eff_subj else (sl.classroom.subject.name if sl.classroom.subject_id else ''))
                cells.append({
                    'date': d.isoformat(),
                    'weekday': wd,
                    'lesson_num': sl.num,
                    'slot_time': (jl.slot_time if jl and jl.slot_time else bell_map.get(sl.num, '')),
                    'classroom_id': sl.classroom_id,
                    'classroom_title': sl.classroom.title,
                    'classroom_color': sl.classroom.color,
                    'subject_id': eff_subj.id if eff_subj else (None if is_cancelled else sl.classroom.subject_id),
                    'subject_name': subj_name,
                    'room': (jl.room if jl and jl.room else sl.room) or '',
                    'is_substitution': bool(sub),
                    'is_cancelled': is_cancelled,
                    'substitution_note': sub.note if sub else '',
                    'journal_lesson_id': jl.id if jl else None,
                    'topic': jl.topic if jl else '',
                    'homework': jl.homework if jl else '',
                    'work_type': jl.work_type if jl else 'regular',
                    'graded_count': graded_counts.get(jl.id, 0) if jl else 0,
                })
        for jl in jlessons:
            key = (jl.classroom_id, jl.date, jl.lesson_num)
            if key in seen:
                continue
            cells.append({
                'date': jl.date.isoformat(),
                'weekday': jl.date.isoweekday(),
                'lesson_num': jl.lesson_num,
                'slot_time': jl.slot_time or bell_map.get(jl.lesson_num, ''),
                'classroom_id': jl.classroom_id,
                'classroom_title': jl.classroom.title,
                'classroom_color': jl.classroom.color,
                'subject_id': jl.subject_id or jl.classroom.subject_id,
                'subject_name': (jl.subject.name if jl.subject_id else (jl.classroom.subject.name if jl.classroom.subject_id else '')),
                'room': jl.room or '',
                'is_substitution': False,
                'is_cancelled': False,
                'substitution_note': '',
                'journal_lesson_id': jl.id,
                'topic': jl.topic,
                'homework': jl.homework,
                'work_type': jl.work_type,
                'graded_count': graded_counts.get(jl.id, 0),
            })

        return Response({
            'week_start': monday.isoformat(),
            'week_end': sat.isoformat(),
            'days': [
                {'date': d.isoformat(), 'weekday': d.isoweekday(), 'is_today': d == timezone.localdate()}
                for d in days
            ],
            'bell_slots': BELL_SLOTS,
            'cells': cells,
        })

    @action(detail=False, methods=['post'])
    def open_lesson(self, request):
        """1 клик по карточке расписания -> получить или создать JournalLesson."""
        room = _owned_classroom(request.user, request.data.get('classroom'))
        d = _parse_date(request.data.get('date'))
        num = max(1, min(9, _parse_int(request.data.get('lesson_num'), 'lesson_num', 1) or 1))
        subj_id = _parse_int(request.data.get('subject'), 'subject') or room.subject_id
        _validate_lesson_refs(request.user, subject_id=subj_id)
        ay = _ensure_academic_year(request.data.get('academic_year'), allow_create_custom=_is_admin(request.user))
        quarter = max(1, min(4, _parse_int(request.data.get('quarter'), 'quarter') or _quarter_for_date(d, ay)))
        _check_quarter_unlocked(request.user, ay, quarter)
        bell_map = {b['num']: b['time'] for b in BELL_SLOTS}

        jl, created = JournalLesson.objects.get_or_create(
            classroom=room,
            date=d,
            lesson_num=num,
            defaults={
                'subject_id': subj_id,
                'teacher': request.user,
                'slot_time': str(request.data.get('slot_time') or bell_map.get(num, ''))[:30],
                'room': str(request.data.get('room') or '')[:50],
                'academic_year': ay.name[:20],
                'quarter': quarter,
                'work_type': 'regular',
                'weight': 1.0,
            },
        )
        return Response({'lesson': JournalLessonSerializer(jl).data, 'created': created})

    # ------------------------------------------------------------------
    # 3. Interactive Electronic Journal Grid + Lesson CRUD + Test Sync
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def journal(self, request):
        room = _readable_classroom(request.user, request.query_params.get('classroom'))
        ay = _ensure_academic_year(request.query_params.get('academic_year'))
        quarter = max(1, min(4, _parse_int(request.query_params.get('quarter'), 'quarter', _quarter_for_date(timezone.localdate(), ay)) or 1))
        subj_id = _parse_int(request.query_params.get('subject'), 'subject')
        subgroup_id = _parse_int(request.query_params.get('subgroup'), 'subgroup')
        is_owner = _is_admin(request.user) or room.owner_id == request.user.id

        q_period = ay.quarters.filter(number=quarter).first()
        min_req = q_period.min_grades_required if q_period else 3

        students = _active_students(room)
        if not is_owner:
            if getattr(request.user, 'role', None) == 'parent':
                kid_ids = set(ParentLink.objects.filter(parent=request.user).values_list('student_id', flat=True))
                students = [s for s in students if s.id in kid_ids]
            else:
                students = [s for s in students if s.id == request.user.id]

        subgroups_list = list(
            ClassroomSubgroup.objects.filter(classroom=room)
            .select_related('subject', 'teacher')
            .prefetch_related('students')
        )
        if subgroup_id:
            sg = next((x for x in subgroups_list if x.id == subgroup_id), None)
            if sg:
                sg_ids = {st.id for st in sg.students.all()}
                students = [s for s in students if s.id in sg_ids]

        eff_subj_id = subj_id or room.subject_id
        lessons_qs = _lessons_for_subject(
            JournalLesson.objects.filter(classroom=room, academic_year=ay.name, quarter=quarter),
            room,
            subj_id if subj_id else None,
        ).select_related('subject', 'classroom__subject', 'teacher', 'curriculum_topic', 'linked_lesson', 'linked_test')
        lessons = list(lessons_qs.order_by('date', 'lesson_num', 'id'))
        lesson_ids = [l.id for l in lessons]

        stu_ids = [s.id for s in students]
        entries_qs = JournalEntry.objects.filter(lesson_id__in=lesson_ids, student_id__in=stu_ids).select_related('lesson')
        entries_map = {}
        entries_by_stu = {sid: [] for sid in stu_ids}
        for e in entries_qs:
            entries_map[f'{e.lesson_id}:{e.student_id}'] = {
                'id': e.id,
                'lesson': e.lesson_id,
                'student': e.student_id,
                'grade': e.grade,
                'grade2': e.grade2,
                'work_type': e.work_type,
                'weight': e.weight,
                'attendance': e.attendance,
                'comment': e.comment,
            }
            entries_by_stu[e.student_id].append(e)

        eff_subj_key = str(eff_subj_id) if eff_subj_id else 'main'
        qgrades_map = {
            qg.student_id: qg
            for qg in QuarterGrade.objects.filter(
                classroom=room,
                subject_key=eff_subj_key,
                academic_year=ay.name,
                period=f'q{quarter}',
                student_id__in=stu_ids,
            )
        }

        student_stats = {}
        for s in students:
            st = _calc_student_quarter_stats(entries_by_stu.get(s.id, []), min_grades=min_req)
            qg = qgrades_map.get(s.id)
            st['quarter_grade'] = {
                'grade': qg.grade if qg else None,
                'special_code': qg.special_code if qg else '',
                'comment': qg.comment if qg else '',
            }
            student_stats[str(s.id)] = st

        topics_qs = Topic.objects.select_related('subject').all()
        if eff_subj_id:
            topics_qs = topics_qs.filter(subject_id=eff_subj_id)
        ktp_topics = [
            {'id': t.id, 'num': t.num, 'grade': t.grade, 'title': t.title, 'subject_name': t.subject.name}
            for t in topics_qs.order_by('grade', 'num')[:120]
        ]

        teacher_lessons, teacher_tests = [], []
        if is_owner:
            from apps.assessments.models import Test
            from apps.lessons.models import Lesson
            les_filter = Q() if _is_admin(request.user) else (Q(owner=request.user) | Q(is_public=True, is_published=True))
            tst_filter = Q() if _is_admin(request.user) else (Q(owner=request.user) | Q(is_public=True, is_lesson_private=False))
            teacher_lessons = [
                {'id': l.id, 'title': l.title}
                for l in Lesson.objects.filter(les_filter).order_by('-id')[:60]
            ]
            teacher_tests = [
                {'id': t.id, 'title': t.title}
                for t in Test.objects.filter(tst_filter).order_by('-id')[:60]
            ]

        return Response({
            'classroom': {
                'id': room.id,
                'title': room.title,
                'color': room.color,
                'subject_id': room.subject_id,
                'subject_name': room.subject.name if room.subject_id else '',
                'is_owner': is_owner,
            },
            'academic_year': ay.name,
            'quarter': quarter,
            'quarter_info': {
                'title_ru': q_period.title_ru if q_period else f'{quarter} четверть',
                'title_kg': q_period.title_kg if q_period else f'{quarter} чейрек',
                'start_date': q_period.start_date.isoformat() if q_period else None,
                'end_date': q_period.end_date.isoformat() if q_period else None,
                'grading_open_from': q_period.grading_open_from.isoformat() if q_period and q_period.grading_open_from else None,
                'grading_open_until': q_period.grading_open_until.isoformat() if q_period and q_period.grading_open_until else None,
                'is_locked': bool(q_period.is_locked) if q_period else False,
                'min_grades_required': min_req,
            },
            'students': [
                {'id': s.id, 'username': s.username, 'full_name': _full_name(s)}
                for s in students
            ],
            'lessons': JournalLessonSerializer(lessons, many=True).data,
            'entries': entries_map,
            'student_stats': student_stats,
            'subgroups': ClassroomSubgroupSerializer(subgroups_list, many=True).data if is_owner else [],
            'curriculum_topics': ktp_topics,
            'teacher_lessons': teacher_lessons,
            'teacher_tests': teacher_tests,
        })

    @action(detail=False, methods=['post'])
    def lesson_save(self, request):
        """Создать или обновить урок в журнале (с IDOR-проверкой ссылок и проверкой блокировки четверти)."""
        lid = _parse_int(request.data.get('id'), 'id')
        if lid:
            jl = JournalLesson.objects.select_related('classroom').filter(pk=lid).first()
            if not jl:
                raise NotFound('Урок не найден')
            room = _owned_classroom(request.user, jl.classroom_id)
        else:
            room = _owned_classroom(request.user, request.data.get('classroom'))
            d = _parse_date(request.data.get('date') or timezone.localdate().isoformat())
            num = max(1, min(9, _parse_int(request.data.get('lesson_num'), 'lesson_num', 1) or 1))
            jl = JournalLesson.objects.filter(classroom=room, date=d, lesson_num=num).first()
            if not jl:
                jl = JournalLesson(classroom=room, date=d, lesson_num=num, teacher=request.user)

        if 'date' in request.data and request.data.get('date'):
            jl.date = _parse_date(request.data.get('date'))
        if 'lesson_num' in request.data and request.data.get('lesson_num') is not None:
            jl.lesson_num = max(1, min(9, _parse_int(request.data.get('lesson_num'), 'lesson_num', 1) or 1))

        new_subj = _parse_int(request.data.get('subject'), 'subject') if 'subject' in request.data else (jl.subject_id or room.subject_id)
        new_ctopic = _parse_int(request.data.get('curriculum_topic'), 'curriculum_topic') if 'curriculum_topic' in request.data else None
        new_ll = _parse_int(request.data.get('linked_lesson'), 'linked_lesson') if 'linked_lesson' in request.data else None
        new_lt = _parse_int(request.data.get('linked_test'), 'linked_test') if 'linked_test' in request.data else None

        _validate_lesson_refs(
            request.user,
            linked_lesson_id=new_ll,
            linked_test_id=new_lt,
            subject_id=new_subj,
            curriculum_topic_id=new_ctopic,
        )

        if 'subject' in request.data:
            jl.subject_id = new_subj if new_subj else room.subject_id
        elif not jl.subject_id:
            jl.subject_id = room.subject_id

        ay = _ensure_academic_year(request.data.get('academic_year') or jl.academic_year or None, allow_create_custom=_is_admin(request.user))
        jl.academic_year = ay.name[:20]

        if 'quarter' in request.data and request.data.get('quarter') is not None:
            jl.quarter = max(1, min(4, _parse_int(request.data.get('quarter'), 'quarter', 1) or 1))
        elif not jl.pk:
            jl.quarter = _quarter_for_date(jl.date, ay)

        _check_quarter_unlocked(request.user, ay, jl.quarter)

        if 'topic' in request.data:
            jl.topic = str(request.data.get('topic') or '')[:500]
        if 'curriculum_topic' in request.data:
            jl.curriculum_topic_id = new_ctopic
            if new_ctopic and not jl.topic.strip():
                tp = Topic.objects.filter(pk=new_ctopic).first()
                if tp:
                    jl.topic = tp.title[:500]
        if 'homework' in request.data:
            jl.homework = str(request.data.get('homework') or '')[:4000]
        if 'homework_due' in request.data:
            jl.homework_due = _parse_date(request.data.get('homework_due'), 'homework_due', required=False)
        if 'linked_lesson' in request.data:
            jl.linked_lesson_id = new_ll
        if 'linked_test' in request.data:
            jl.linked_test_id = new_lt
        if 'room' in request.data:
            jl.room = str(request.data.get('room') or '')[:50]
        if 'slot_time' in request.data:
            jl.slot_time = str(request.data.get('slot_time') or '')[:30]

        weight_provided = 'weight' in request.data and request.data.get('weight') not in (None, '', 'null')
        if 'work_type' in request.data:
            wt = str(request.data.get('work_type') or 'regular')
            jl.work_type = wt if wt in WORK_TYPE_WEIGHTS else 'regular'
            if not weight_provided:
                jl.weight = WORK_TYPE_WEIGHTS.get(jl.work_type, 1.0)
        if weight_provided:
            jl.weight = round(_parse_float(request.data.get('weight'), 'weight', min_val=0.1, max_val=5.0), 2)
        if not jl.teacher_id:
            jl.teacher = request.user

        conflict = JournalLesson.objects.filter(
            classroom=room, date=jl.date, lesson_num=jl.lesson_num
        ).exclude(pk=jl.pk).first()
        if conflict:
            raise ValidationError({'lesson_num': f'На {jl.date} урок №{jl.lesson_num} уже существует в журнале'})

        jl.save()
        return Response(JournalLessonSerializer(jl).data)

    @action(detail=False, methods=['post'])
    def lesson_delete(self, request):
        lid = _parse_int(request.data.get('id'), 'id')
        jl = JournalLesson.objects.select_related('classroom').filter(pk=lid).first()
        if not jl:
            raise NotFound('Урок не найден')
        _owned_classroom(request.user, jl.classroom_id)
        ay = _ensure_academic_year(jl.academic_year)
        _check_quarter_unlocked(request.user, ay, jl.quarter)
        lnum = max(0, min(9, jl.lesson_num or 1))
        with transaction.atomic():
            Attendance.objects.filter(classroom=jl.classroom, date=jl.date, lesson_num=lnum).delete()
            jl.delete()
        return Response({'ok': True})

    @action(detail=False, methods=['post'])
    def generate_lessons(self, request):
        """Автогенерация колонок журнала на период с валидацией дней недели и авто-определением четверти по дате."""
        room = _owned_classroom(request.user, request.data.get('classroom'))
        start_d = _parse_date(request.data.get('start_date') or timezone.localdate().isoformat(), 'start_date')
        end_d = _parse_date(request.data.get('end_date') or (start_d + timedelta(days=13)).isoformat(), 'end_date')
        if end_d < start_d:
            start_d, end_d = end_d, start_d
        if (end_d - start_d).days > 95:
            raise ValidationError({'end_date': 'Максимум 95 дней за одну генерацию'})

        ay = _ensure_academic_year(request.data.get('academic_year'), allow_create_custom=_is_admin(request.user))
        explicit_q = _parse_int(request.data.get('quarter'), 'quarter')
        subj_id = _parse_int(request.data.get('subject'), 'subject') or room.subject_id
        _validate_lesson_refs(request.user, subject_id=subj_id)

        raw_wds = request.data.get('weekdays')
        parsed_wds = None
        if raw_wds is not None:
            if not isinstance(raw_wds, list) or not raw_wds:
                raise ValidationError({'weekdays': 'Укажите список дней недели от 1 (Пн) до 6 (Сб)'})
            parsed_wds = set()
            for x in raw_wds:
                wd_v = _parse_int(x, 'weekdays')
                if wd_v is None or not (1 <= wd_v <= 6):
                    raise ValidationError({'weekdays': 'Допустимы дни недели 1..6 (Пн–Сб)'})
                parsed_wds.add(wd_v)

        bell_map = {b['num']: b['time'] for b in BELL_SLOTS}
        slots_qs = LessonSlot.objects.filter(classroom=room)
        if subj_id:
            matching = slots_qs.filter(subject_id=subj_id)
            if matching.exists():
                slots_qs = matching
        slots_by_wd = {}
        for s in slots_qs:
            slots_by_wd.setdefault(s.weekday, []).append(s)

        created = 0
        cur = start_d
        with transaction.atomic():
            while cur <= end_d:
                wd = cur.isoweekday()
                q_for_day = max(1, min(4, explicit_q if explicit_q else _quarter_for_date(cur, ay)))
                if parsed_wds is not None:
                    if wd in parsed_wds:
                        _check_quarter_unlocked(request.user, ay, q_for_day)
                        _, was = JournalLesson.objects.get_or_create(
                            classroom=room, date=cur, lesson_num=1,
                            defaults={
                                'subject_id': subj_id,
                                'teacher': request.user,
                                'slot_time': bell_map.get(1, ''),
                                'academic_year': ay.name,
                                'quarter': q_for_day,
                            },
                        )
                        if was:
                            created += 1
                elif wd in slots_by_wd:
                    _check_quarter_unlocked(request.user, ay, q_for_day)
                    for sl in slots_by_wd[wd]:
                        _, was = JournalLesson.objects.get_or_create(
                            classroom=room, date=cur, lesson_num=sl.num,
                            defaults={
                                'subject_id': sl.subject_id or subj_id,
                                'teacher': request.user,
                                'slot_time': bell_map.get(sl.num, ''),
                                'room': sl.room or '',
                                'academic_year': ay.name,
                                'quarter': q_for_day,
                            },
                        )
                        if was:
                            created += 1
                cur += timedelta(days=1)

        return Response({'ok': True, 'created': created})

    @action(detail=False, methods=['post'])
    def sync_test_grades(self, request):
        """Импорт результатов привязанного теста EduPlatform в колонку журнала.
        TestAttempt.score в EduPlatform уже хранит процент (0..100%)."""
        lid = _parse_int(request.data.get('lesson_id'), 'lesson_id')
        jl = JournalLesson.objects.select_related('classroom', 'linked_test').filter(pk=lid).first()
        if not jl:
            raise NotFound('Урок не найден')
        room = _owned_classroom(request.user, jl.classroom_id)
        ay = _ensure_academic_year(jl.academic_year)
        _check_quarter_unlocked(request.user, ay, jl.quarter)

        if not jl.linked_test_id:
            raise ValidationError({'linked_test': 'Сначала прикрепите тест EduPlatform к этому уроку'})
        # Повторная IDOR-проверка доступа к прикреплённому тесту
        _validate_lesson_refs(request.user, linked_test_id=jl.linked_test_id)

        from apps.assessments.models import TestAttempt
        students = _active_students(room)
        stu_ids = [s.id for s in students]
        attempts = (
            TestAttempt.objects.filter(test_id=jl.linked_test_id, user_id__in=stu_ids)
            .order_by('user_id', '-score', '-created_at')
        )
        best_by_stu = {}
        for att in attempts:
            if att.user_id not in best_by_stu:
                best_by_stu[att.user_id] = att

        synced = 0
        with transaction.atomic():
            for sid, att in best_by_stu.items():
                raw_score = float(att.score or 0.0)
                if not math.isfinite(raw_score):
                    raw_score = 0.0
                pct = round(max(0.0, min(100.0, raw_score)), 1)
                kr_g = _pct_to_kr_grade(pct)
                JournalEntry.objects.update_or_create(
                    lesson=jl,
                    student_id=sid,
                    defaults={
                        'grade': kr_g,
                        'grade2': None,
                        'attendance': '',
                        'work_type': 'test',
                        'weight': WORK_TYPE_WEIGHTS['test'],
                        'comment': f'Тест «{jl.linked_test.title[:40]}»: {round(pct)}%',
                        'updated_by': request.user,
                    },
                )
                _sync_attendance_from_entry(jl, sid, '', has_grade=True, actor=request.user)
                synced += 1

        if jl.work_type == 'regular':
            jl.work_type = 'test'
            jl.weight = WORK_TYPE_WEIGHTS['test']
            jl.save(update_fields=['work_type', 'weight', 'updated_at'])

        return Response({'ok': True, 'synced': synced, 'total_students': len(stu_ids)})

    # ------------------------------------------------------------------
    # 4. Inline & Bulk Journal Cell Grading
    # ------------------------------------------------------------------
    def _save_single_entry(self, lesson: JournalLesson, active_sids: set, payload: dict, actor):
        if not isinstance(payload, dict):
            raise ValidationError({'entries': 'Каждый элемент должен быть объектом'})
        sid = _parse_int(payload.get('student'), 'student')
        if sid not in active_sids:
            raise ValidationError({'student': f'Ученик #{sid} не числится в классе'})

        def _clean_grade(v, fld='grade'):
            if v in (None, '', 'null'):
                return None
            iv = _parse_int(v, fld)
            if iv is not None and not (1 <= iv <= 5):
                raise ValidationError({fld: 'Оценка должна быть от 1 до 5'})
            return iv

        g1 = _clean_grade(payload.get('grade'), 'grade')
        g2 = _clean_grade(payload.get('grade2'), 'grade2')
        # Если указали только grade2 без grade — автоматически повышаем до основной оценки
        if g1 is None and g2 is not None:
            g1, g2 = g2, None

        att = str(payload.get('attendance') or '').strip()
        if att not in ('', 'absent', 'late', 'sick', 'excused'):
            raise ValidationError({'attendance': 'Допустимо: absent, late, sick, excused или пусто'})
        comment = str(payload.get('comment') or '').strip()[:300]

        wtype = str(payload.get('work_type') or lesson.work_type or 'regular')
        if wtype not in WORK_TYPE_WEIGHTS:
            wtype = 'regular'

        raw_w = payload.get('weight')
        if raw_w not in (None, '', 'null'):
            weight = _parse_float(raw_w, 'weight', min_val=0.1, max_val=5.0)
        elif wtype != (lesson.work_type or 'regular'):
            weight = WORK_TYPE_WEIGHTS.get(wtype, 1.0)
        else:
            weight = float(lesson.weight or WORK_TYPE_WEIGHTS.get(wtype, 1.0))

        # Полная очистка пустой клетки + очистка синхронизированной посещаемости
        if g1 is None and g2 is None and not att and not comment:
            JournalEntry.objects.filter(lesson=lesson, student_id=sid).delete()
            _sync_attendance_from_entry(lesson, sid, '', has_grade=False, actor=actor)
            return None

        entry, _ = JournalEntry.objects.update_or_create(
            lesson=lesson,
            student_id=sid,
            defaults={
                'grade': g1,
                'grade2': g2,
                'work_type': wtype,
                'weight': round(weight, 2),
                'attendance': att,
                'comment': comment,
                'updated_by': actor,
            },
        )
        _sync_attendance_from_entry(lesson, sid, att, has_grade=(g1 is not None), actor=actor)
        return entry

    @action(detail=False, methods=['post'])
    def entry_save(self, request):
        lid = _parse_int(request.data.get('lesson'), 'lesson')
        jl = JournalLesson.objects.select_related('classroom').filter(pk=lid).first()
        if not jl:
            raise NotFound('Урок не найден')
        room = _owned_classroom(request.user, jl.classroom_id)
        ay = _ensure_academic_year(jl.academic_year)
        _check_quarter_unlocked(request.user, ay, jl.quarter)
        active_sids = {s.id for s in _active_students(room)}
        entry = self._save_single_entry(jl, active_sids, request.data, request.user)
        return Response({
            'ok': True,
            'cleared': entry is None,
            'entry': JournalEntrySerializer(entry).data if entry else None,
        })

    @action(detail=False, methods=['post'])
    def entries_bulk(self, request):
        """Массовое выставление оценок/посещаемости (до 200 записей за запрос)."""
        lid = _parse_int(request.data.get('lesson'), 'lesson')
        jl = JournalLesson.objects.select_related('classroom').filter(pk=lid).first()
        if not jl:
            raise NotFound('Урок не найден')
        room = _owned_classroom(request.user, jl.classroom_id)
        ay = _ensure_academic_year(jl.academic_year)
        _check_quarter_unlocked(request.user, ay, jl.quarter)
        active_sids = {s.id for s in _active_students(room)}
        items = request.data.get('entries')
        if not isinstance(items, list):
            raise ValidationError({'entries': 'Ожидается список entries'})
        if len(items) > 200:
            raise ValidationError({'entries': 'Максимум 200 записей за один запрос'})
        saved = 0
        with transaction.atomic():
            for item in items:
                self._save_single_entry(jl, active_sids, item, request.user)
                saved += 1
        return Response({'ok': True, 'saved': saved})

    # ------------------------------------------------------------------
    # 5. Quarter / Annual / Exam / Attestat Final Grades
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def quarter_grades(self, request):
        room = _readable_classroom(request.user, request.query_params.get('classroom'))
        ay = _ensure_academic_year(request.query_params.get('academic_year'))
        period = (request.query_params.get('period') or 'q1').strip()
        if period not in {p[0] for p in QuarterGrade.PERIOD_CHOICES}:
            period = 'q1'
        req_subj = _parse_int(request.query_params.get('subject'), 'subject')
        subj_id = req_subj or room.subject_id
        subj_key = str(subj_id) if subj_id else 'main'
        is_owner = _is_admin(request.user) or room.owner_id == request.user.id

        students = _active_students(room)
        if not is_owner:
            if getattr(request.user, 'role', None) == 'parent':
                kid_ids = set(ParentLink.objects.filter(parent=request.user).values_list('student_id', flat=True))
                students = [s for s in students if s.id in kid_ids]
            else:
                students = [s for s in students if s.id == request.user.id]
        stu_ids = [s.id for s in students]

        q_num = int(period[1]) if period in ('q1', 'q2', 'q3', 'q4') else None
        q_period = ay.quarters.filter(number=q_num).first() if q_num else None
        min_req = q_period.min_grades_required if q_period else 3

        all_qgs = QuarterGrade.objects.filter(
            classroom=room, subject_key=subj_key, academic_year=ay.name, student_id__in=stu_ids
        )
        qg_by_stu_per = {}
        for qg in all_qgs:
            qg_by_stu_per.setdefault(qg.student_id, {})[qg.period] = qg

        entries_by_stu = {sid: [] for sid in stu_ids}
        if q_num:
            lqs = _lessons_for_subject(
                JournalLesson.objects.filter(classroom=room, academic_year=ay.name, quarter=q_num),
                room,
                req_subj if req_subj else None,
            )
            lids = list(lqs.values_list('id', flat=True))
            for e in JournalEntry.objects.filter(lesson_id__in=lids, student_id__in=stu_ids).select_related('lesson'):
                entries_by_stu[e.student_id].append(e)

        rows = []
        for s in students:
            smap = qg_by_stu_per.get(s.id, {})
            cur_qg = smap.get(period)
            if q_num:
                st = _calc_student_quarter_stats(entries_by_stu.get(s.id, []), min_grades=min_req)
            else:
                st = _calc_non_quarter_stats(smap, period)

            rows.append({
                'student_id': s.id,
                'username': s.username,
                'full_name': _full_name(s),
                'stats': st,
                'saved': {
                    'id': cur_qg.id if cur_qg else None,
                    'grade': cur_qg.grade if cur_qg else None,
                    'special_code': cur_qg.special_code if cur_qg else '',
                    'is_vacant_override': cur_qg.is_vacant_override if cur_qg else False,
                    'comment': cur_qg.comment if cur_qg else '',
                },
                'periods': {
                    p: (smap[p].grade if p in smap and smap[p].grade is not None else (smap[p].special_code if p in smap else ''))
                    for p in ('q1', 'q2', 'q3', 'q4', 'annual', 'transfer_exam', 'state_exam', 'final')
                },
            })

        avgs = [r['stats']['weighted_avg'] for r in rows if r['stats']['weighted_avg'] is not None]
        class_avg = round(sum(avgs) / len(avgs), 2) if avgs else None

        return Response({
            'classroom_id': room.id,
            'classroom_title': room.title,
            'subject_id': subj_id,
            'academic_year': ay.name,
            'period': period,
            'is_owner': is_owner,
            'min_grades_required': min_req,
            'quarter_info': {
                'grading_open_from': q_period.grading_open_from.isoformat() if q_period and q_period.grading_open_from else None,
                'grading_open_until': q_period.grading_open_until.isoformat() if q_period and q_period.grading_open_until else None,
                'is_locked': bool(q_period.is_locked) if q_period else False,
            },
            'class_avg': class_avg,
            'rows': rows,
        })

    @action(detail=False, methods=['post'])
    def quarter_grade_save(self, request):
        room = _owned_classroom(request.user, request.data.get('classroom'))
        ay = _ensure_academic_year(request.data.get('academic_year'), allow_create_custom=_is_admin(request.user))
        period = str(request.data.get('period') or 'q1').strip()
        if period not in {p[0] for p in QuarterGrade.PERIOD_CHOICES}:
            raise ValidationError({'period': 'Неверный период'})
        q_num = int(period[1]) if period in ('q1', 'q2', 'q3', 'q4') else None
        _check_quarter_unlocked(request.user, ay, q_num)

        sid = _parse_int(request.data.get('student'), 'student')
        if sid not in {s.id for s in _active_students(room)}:
            raise ValidationError({'student': 'Ученик не числится в классе'})
        subj_id = _parse_int(request.data.get('subject'), 'subject') or room.subject_id
        _validate_lesson_refs(request.user, subject_id=subj_id)
        subj_key = str(subj_id) if subj_id else 'main'

        raw_g = request.data.get('grade')
        grade = None
        if raw_g not in (None, '', 'null'):
            grade = _parse_int(raw_g, 'grade')
            if not (2 <= grade <= 5):
                raise ValidationError({'grade': 'Итоговая оценка: от 2 до 5'})
        special = str(request.data.get('special_code') or '').strip().lower()
        if special not in ('', 'osv', 'ns', 'no'):
            raise ValidationError({'special_code': 'Допустимо: osv, ns, no или пусто'})
        if special:
            grade = None

        w_avg = _parse_float(request.data.get('weighted_avg'), 'weighted_avg', min_val=1.0, max_val=5.0, default=None)
        if w_avg is not None:
            w_avg = round(w_avg, 2)
        g_cnt = _parse_int(request.data.get('grades_count'), 'grades_count', 0) or 0
        if not (0 <= g_cnt <= 1000):
            raise ValidationError({'grades_count': 'Количество оценок должно быть от 0 до 1000'})

        comment = str(request.data.get('comment') or '').strip()[:200]
        vacant = _parse_bool(request.data.get('is_vacant_override'), False)

        if grade is None and not special and not comment:
            QuarterGrade.objects.filter(
                classroom=room, subject_key=subj_key, student_id=sid, academic_year=ay.name, period=period
            ).delete()
            return Response({'ok': True, 'cleared': True})

        qg, _ = QuarterGrade.objects.update_or_create(
            classroom=room,
            subject_key=subj_key,
            student_id=sid,
            academic_year=ay.name,
            period=period,
            defaults={
                'subject_id': subj_id,
                'grade': grade,
                'special_code': special,
                'weighted_avg': w_avg,
                'grades_count': g_cnt,
                'is_vacant_override': vacant,
                'comment': comment,
                'updated_by': request.user,
            },
        )
        return Response({'ok': True, 'quarter_grade': QuarterGradeSerializer(qg).data})

    @action(detail=False, methods=['post'])
    def quarter_auto_fill(self, request):
        """Автоматически выставить четвертные/годовые/итоговые оценки, сохраняя существующие статусы Осв/НС/Н/О."""
        room = _owned_classroom(request.user, request.data.get('classroom'))
        ay = _ensure_academic_year(request.data.get('academic_year'), allow_create_custom=_is_admin(request.user))
        period = str(request.data.get('period') or 'q1').strip()
        if period not in {p[0] for p in QuarterGrade.PERIOD_CHOICES}:
            raise ValidationError({'period': 'Неверный период'})
        q_num = int(period[1]) if period in ('q1', 'q2', 'q3', 'q4') else None
        _check_quarter_unlocked(request.user, ay, q_num)

        req_subj = _parse_int(request.data.get('subject'), 'subject')
        subj_id = req_subj or room.subject_id
        _validate_lesson_refs(request.user, subject_id=subj_id)
        subj_key = str(subj_id) if subj_id else 'main'
        force = _parse_bool(request.data.get('force'), False)
        vacant = _parse_bool(request.data.get('is_vacant_override'), False)
        overwrite_special = _parse_bool(request.data.get('overwrite_special'), False)

        q_period = ay.quarters.filter(number=q_num).first() if q_num else None
        min_req = q_period.min_grades_required if q_period else 3

        students = _active_students(room)
        stu_ids = [s.id for s in students]
        applied, skipped_low, skipped_special = 0, 0, 0

        entries_by_stu = {sid: [] for sid in stu_ids}
        if q_num:
            lqs = _lessons_for_subject(
                JournalLesson.objects.filter(classroom=room, academic_year=ay.name, quarter=q_num),
                room,
                req_subj if req_subj else None,
            )
            lids = list(lqs.values_list('id', flat=True))
            for e in JournalEntry.objects.filter(lesson_id__in=lids, student_id__in=stu_ids).select_related('lesson'):
                entries_by_stu[e.student_id].append(e)

        all_qgs = {}
        for qg in QuarterGrade.objects.filter(
            classroom=room, subject_key=subj_key, academic_year=ay.name, student_id__in=stu_ids
        ):
            all_qgs.setdefault(qg.student_id, {})[qg.period] = qg

        with transaction.atomic():
            for s in students:
                smap = all_qgs.get(s.id, {})
                existing = smap.get(period)
                if existing and existing.special_code and not overwrite_special:
                    skipped_special += 1
                    continue

                if q_num:
                    st = _calc_student_quarter_stats(entries_by_stu.get(s.id, []), min_grades=min_req)
                    if st['suggested_grade'] is None:
                        skipped_low += 1
                        continue
                    if not st['meets_min_grades'] and not force:
                        skipped_low += 1
                        continue
                else:
                    st = _calc_non_quarter_stats(smap, period)
                    if st['suggested_grade'] is None:
                        skipped_low += 1
                        continue

                QuarterGrade.objects.update_or_create(
                    classroom=room,
                    subject_key=subj_key,
                    student=s,
                    academic_year=ay.name,
                    period=period,
                    defaults={
                        'subject_id': subj_id,
                        'grade': st['suggested_grade'],
                        'special_code': '',
                        'weighted_avg': st['weighted_avg'],
                        'grades_count': st['grades_count'],
                        'is_vacant_override': vacant,
                        'updated_by': request.user,
                    },
                )
                applied += 1

        return Response({
            'ok': True,
            'applied': applied,
            'skipped_low_grades': skipped_low,
            'skipped_special': skipped_special,
            'min_grades_required': min_req,
        })

    # ------------------------------------------------------------------
    # 6. Subgroups (Класстын подгруппасы)
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def subgroups(self, request):
        room = _owned_classroom(request.user, request.query_params.get('classroom'))
        qs = ClassroomSubgroup.objects.filter(classroom=room).select_related('subject', 'teacher').prefetch_related('students')
        return Response(ClassroomSubgroupSerializer(qs, many=True).data)

    @action(detail=False, methods=['post'])
    def subgroup_save(self, request):
        sg_id = _parse_int(request.data.get('id'), 'id')
        if sg_id:
            sg = ClassroomSubgroup.objects.filter(pk=sg_id).first()
            if not sg:
                raise NotFound('Подгруппа не найдена')
            room = _owned_classroom(request.user, sg.classroom_id)
        else:
            room = _owned_classroom(request.user, request.data.get('classroom'))
            sg = ClassroomSubgroup(classroom=room, teacher=request.user)

        name = str(request.data.get('name') or sg.name or 'Подгруппа 1').strip()[:60]
        if not name:
            raise ValidationError({'name': 'Укажите название подгруппы'})
        sg.name = name
        if 'subject' in request.data:
            sid = _parse_int(request.data.get('subject'), 'subject') or room.subject_id
            _validate_lesson_refs(request.user, subject_id=sid)
            sg.subject_id = sid
        elif not sg.subject_id:
            sg.subject_id = room.subject_id
        sg.save()

        if 'student_ids' in request.data and isinstance(request.data['student_ids'], list):
            active_sids = {s.id for s in _active_students(room)}
            valid_ids = []
            for x in request.data['student_ids']:
                try:
                    iv = _parse_int(x, 'student_ids')
                except ValidationError:
                    continue
                if iv in active_sids:
                    valid_ids.append(iv)
            sg.students.set(valid_ids)

        return Response(ClassroomSubgroupSerializer(sg).data)

    @action(detail=False, methods=['post'])
    def subgroup_delete(self, request):
        sg_id = _parse_int(request.data.get('id'), 'id')
        sg = ClassroomSubgroup.objects.filter(pk=sg_id).first()
        if not sg:
            raise NotFound('Подгруппа не найдена')
        _owned_classroom(request.user, sg.classroom_id)
        sg.delete()
        return Response({'ok': True})

    # ------------------------------------------------------------------
    # 7. Homeroom Hub (Менин классым: Табель, Аттестат, Характеристики)
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def homeroom(self, request):
        room = _owned_classroom(request.user, request.query_params.get('classroom'))
        ay = _ensure_academic_year(request.query_params.get('academic_year'))
        students = _active_students(room)
        stu_ids = [s.id for s in students]

        # Защита от утечки оценок из чужих классов: не-админ видит только оценки по своим классам
        qgs_qs = QuarterGrade.objects.filter(student_id__in=stu_ids, academic_year=ay.name).select_related(
            'subject', 'classroom', 'classroom__subject'
        )
        if not _is_admin(request.user):
            qgs_qs = qgs_qs.filter(classroom__owner=request.user)
        qgs = list(qgs_qs)

        subj_meta = {}
        stu_subj = {sid: {} for sid in stu_ids}
        for qg in qgs:
            sname = (qg.subject.name if qg.subject_id else (qg.classroom.subject.name if qg.classroom.subject_id else qg.classroom.title))
            # Уникальный ключ по классу+предмету, чтобы разные классы с тем же предметом не перезаписывались
            skey = f'{qg.classroom_id}:{qg.subject_key}'
            label = sname if qg.classroom_id == room.id else f'{sname} ({qg.classroom.title})'
            subj_meta[skey] = label
            rec = stu_subj[qg.student_id].setdefault(skey, {})
            rec[qg.period] = qg.grade if qg.grade is not None else qg.special_code

        subjects_list = [{'key': k, 'name': v} for k, v in sorted(subj_meta.items(), key=lambda x: x[1])]

        chars = {
            c.student_id: StudentCharacterizationSerializer(c).data
            for c in StudentCharacterization.objects.filter(
                classroom=room, academic_year=ay.name, student_id__in=stu_ids
            ).select_related('student', 'created_by')
        }

        subgroups = ClassroomSubgroupSerializer(
            ClassroomSubgroup.objects.filter(classroom=room).select_related('subject', 'teacher').prefetch_related('students'),
            many=True,
        ).data

        rows = []
        for s in students:
            s_grades = stu_subj.get(s.id, {})
            final_nums = []
            counts = {'5': 0, '4': 0, '3': 0, '2': 0, 'osv': 0, 'ns': 0, 'no': 0}
            for skey in subj_meta:
                pmap = s_grades.get(skey, {})
                val = pmap.get('final') or pmap.get('annual') or pmap.get('q4') or pmap.get('q3') or pmap.get('q2') or pmap.get('q1')
                if isinstance(val, int):
                    final_nums.append(val)
                    counts[str(val)] = counts.get(str(val), 0) + 1
                elif isinstance(val, str) and val in counts:
                    counts[val] += 1
            avg_f = round(sum(final_nums) / len(final_nums), 2) if final_nums else None
            honors = ''
            if final_nums:
                if all(v == 5 for v in final_nums):
                    honors = 'gold'
                elif all(v >= 4 for v in final_nums):
                    honors = 'good'
                elif any(v == 2 for v in final_nums):
                    honors = 'risk'

            rows.append({
                'student_id': s.id,
                'username': s.username,
                'full_name': _full_name(s),
                'grades': s_grades,
                'counts': counts,
                'avg': avg_f,
                'honors': honors,
                'characterization': chars.get(s.id),
            })

        return Response({
            'classroom': {'id': room.id, 'title': room.title, 'subject_name': room.subject.name if room.subject_id else ''},
            'academic_year': ay.name,
            'subjects': subjects_list,
            'students': rows,
            'subgroups': subgroups,
        })

    @action(detail=False, methods=['post'])
    def characterization_save(self, request):
        room = _owned_classroom(request.user, request.data.get('classroom'))
        ay = _ensure_academic_year(request.data.get('academic_year'), allow_create_custom=_is_admin(request.user))
        sid = _parse_int(request.data.get('student'), 'student')
        if sid not in {s.id for s in _active_students(room)}:
            raise ValidationError({'student': 'Ученик не числится в классе'})
        text = str(request.data.get('text') or '').strip()
        if not text:
            raise ValidationError({'text': 'Введите текст характеристики'})
        obj, _ = StudentCharacterization.objects.update_or_create(
            student_id=sid,
            classroom=room,
            academic_year=ay.name,
            defaults={'text': text[:5000], 'created_by': request.user},
        )
        return Response(StudentCharacterizationSerializer(obj).data)

    @action(detail=False, methods=['post'])
    def characterization_delete(self, request):
        cid = _parse_int(request.data.get('id'), 'id')
        obj = StudentCharacterization.objects.filter(pk=cid).first()
        if not obj:
            raise NotFound('Характеристика не найдена')
        _owned_classroom(request.user, obj.classroom_id)
        obj.delete()
        return Response({'ok': True})

    # ------------------------------------------------------------------
    # 8. Student & Parent E-Kundoluk Diary + Teacher Student Drill-Down
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def student_diary(self, request):
        """Электронный дневник ученика / ребёнка (с полной сеткой расписания, включая LessonSlot!)."""
        stu = _resolve_target_student(request)
        ay = _ensure_academic_year(request.query_params.get('academic_year'))
        today = timezone.localdate()
        quarter = max(1, min(4, _parse_int(request.query_params.get('quarter'), 'quarter', _quarter_for_date(today, ay)) or 1))
        q_period = ay.quarters.filter(number=quarter).first()
        min_req = q_period.min_grades_required if q_period else 3

        enrolls_qs = (
            Enrollment.objects.filter(student=stu)
            .filter(Q(classroom__is_paid=False) | Q(access_granted=True))
            .select_related('classroom', 'classroom__subject', 'classroom__owner')
        )
        # Приватность: учитель видит только классы, которыми сам владеет (не чужие классы ученика!)
        if getattr(request.user, 'role', None) == 'teacher' and not _is_admin(request.user):
            enrolls_qs = enrolls_qs.filter(classroom__owner=request.user)
        enrolls = list(enrolls_qs)
        room_ids = [e.classroom_id for e in enrolls]
        teacher_ids = list({e.classroom.owner_id for e in enrolls if e.classroom.owner_id})

        entries = list(
            JournalEntry.objects.filter(
                student=stu,
                lesson__classroom_id__in=room_ids,
                lesson__academic_year=ay.name,
                lesson__quarter=quarter,
            )
            .select_related('lesson', 'lesson__classroom', 'lesson__subject', 'lesson__classroom__subject')
            .order_by('-lesson__date', '-lesson__lesson_num')
        )

        daily_marks = []
        marks_by_subj = {}
        graded_days = set()
        all_mark_vals = []

        att_rows = []
        missed_by_subj = {}
        absent_days = set()
        att_totals = {'absent': 0, 'late': 0, 'sick': 0, 'excused': 0}

        entries_by_room = {}
        for e in entries:
            l = e.lesson
            sname = (l.subject.name if l.subject_id else (l.classroom.subject.name if l.classroom.subject_id else l.classroom.title))
            entries_by_room.setdefault(l.classroom_id, []).append(e)

            if e.grade is not None:
                graded_days.add(l.date.isoformat())
                all_mark_vals.append(e.grade)
                if e.grade2 is not None:
                    all_mark_vals.append(e.grade2)
                marks_by_subj[sname] = marks_by_subj.get(sname, 0) + (2 if e.grade2 is not None else 1)
                daily_marks.append({
                    'id': e.id,
                    'date': l.date.isoformat(),
                    'lesson_num': l.lesson_num,
                    'classroom_id': l.classroom_id,
                    'classroom_title': l.classroom.title,
                    'subject_name': sname,
                    'topic': l.topic,
                    'grade': e.grade,
                    'grade2': e.grade2,
                    'work_type': e.work_type,
                    'weight': e.weight,
                    'comment': e.comment,
                })

            if e.attendance:
                if e.attendance in att_totals:
                    att_totals[e.attendance] += 1
                if e.attendance in ('absent', 'sick', 'excused'):
                    absent_days.add(l.date.isoformat())
                    missed_by_subj[sname] = missed_by_subj.get(sname, 0) + 1
                att_rows.append({
                    'id': e.id,
                    'date': l.date.isoformat(),
                    'lesson_num': l.lesson_num,
                    'subject_name': sname,
                    'classroom_title': l.classroom.title,
                    'attendance': e.attendance,
                    'comment': e.comment,
                })

        qgs = list(
            QuarterGrade.objects.filter(student=stu, classroom_id__in=room_ids, academic_year=ay.name)
            .select_related('subject', 'classroom', 'classroom__subject')
        )
        qg_by_room = {}
        for qg in qgs:
            # приоритет — основному предмету класса
            key_match = str(qg.classroom.subject_id) if qg.classroom.subject_id else 'main'
            rec = qg_by_room.setdefault(qg.classroom_id, {})
            if qg.subject_key == key_match or qg.period not in rec:
                rec[qg.period] = qg.grade if qg.grade is not None else qg.special_code

        tabel_rows = []
        for enr in enrolls:
            rm = enr.classroom
            sname = rm.subject.name if rm.subject_id else rm.title
            st = _calc_student_quarter_stats(entries_by_room.get(rm.id, []), min_grades=min_req)
            pmap = qg_by_room.get(rm.id, {})
            tabel_rows.append({
                'classroom_id': rm.id,
                'classroom_title': rm.title,
                'classroom_color': rm.color,
                'subject_name': sname,
                'teacher_name': _full_name(rm.owner),
                'current_avg': st['weighted_avg'],
                'current_count': st['grades_count'],
                'needs_more_grades': st['needs_more_grades'],
                'suggested_grade': st['suggested_grade'],
                'q1': pmap.get('q1', ''),
                'q2': pmap.get('q2', ''),
                'q3': pmap.get('q3', ''),
                'q4': pmap.get('q4', ''),
                'annual': pmap.get('annual', ''),
                'state_exam': pmap.get('state_exam', '') or pmap.get('transfer_exam', ''),
                'final': pmap.get('final', ''),
            })

        # 4) Недельные уроки: объединяем JournalLesson + плановые LessonSlot + Substitution!
        ref_d = _parse_date(request.query_params.get('week_start') or today.isoformat(), 'week_start')
        monday = ref_d - timedelta(days=ref_d.isoweekday() - 1)
        days = [monday + timedelta(days=i) for i in range(6)]
        sat = days[-1]
        bell_map = {b['num']: b['time'] for b in BELL_SLOTS}

        week_lessons = list(
            JournalLesson.objects.filter(classroom_id__in=room_ids, date__gte=monday, date__lte=sat)
            .select_related('classroom', 'subject', 'classroom__subject', 'linked_lesson', 'linked_test')
            .order_by('date', 'lesson_num')
        )
        wl_ids = [w.id for w in week_lessons]
        week_entry_map = {
            e.lesson_id: e
            for e in JournalEntry.objects.filter(lesson_id__in=wl_ids, student=stu)
        }
        week_slots = list(
            LessonSlot.objects.filter(classroom_id__in=room_ids)
            .select_related('classroom', 'subject', 'classroom__subject')
        )
        week_subs = {
            (s.classroom_id, s.date, s.num): s
            for s in Substitution.objects.filter(classroom_id__in=room_ids, date__gte=monday, date__lte=sat).select_related('subject')
        }

        hw_lessons = list(
            JournalLesson.objects.filter(classroom_id__in=room_ids, academic_year=ay.name, quarter=quarter)
            .filter(~Q(homework='') | Q(linked_lesson__isnull=False) | Q(linked_test__isnull=False))
            .select_related('classroom', 'subject', 'classroom__subject', 'linked_lesson', 'linked_test')
            .order_by('-date', '-lesson_num')[:25]
        )
        all_hw_lesson_ids = {w.id for w in week_lessons} | {h.id for h in hw_lessons}
        hw_done_ids = set(
            HomeworkCheck.objects.filter(student=stu, lesson_id__in=all_hw_lesson_ids, is_done=True)
            .values_list('lesson_id', flat=True)
        ) if all_hw_lesson_ids else set()

        week_schedule = []
        seen_slots = set()
        for w in week_lessons:
            seen_slots.add((w.classroom_id, w.date, w.lesson_num))
            e = week_entry_map.get(w.id)
            week_schedule.append({
                'id': f'jl-{w.id}',
                'lesson_id': w.id,
                'date': w.date.isoformat(),
                'weekday': w.date.isoweekday(),
                'lesson_num': w.lesson_num,
                'slot_time': w.slot_time or bell_map.get(w.lesson_num, ''),
                'room': w.room,
                'classroom_id': w.classroom_id,
                'classroom_title': w.classroom.title,
                'classroom_color': w.classroom.color,
                'subject_name': (w.subject.name if w.subject_id else (w.classroom.subject.name if w.classroom.subject_id else w.classroom.title)),
                'topic': w.topic,
                'homework': w.homework,
                'homework_due': w.homework_due.isoformat() if w.homework_due else None,
                'hw_done': w.id in hw_done_ids,
                'linked_lesson_id': w.linked_lesson_id,
                'linked_lesson_title': w.linked_lesson.title if w.linked_lesson_id else '',
                'linked_test_id': w.linked_test_id,
                'linked_test_title': w.linked_test.title if w.linked_test_id else '',
                'grade': e.grade if e else None,
                'grade2': e.grade2 if e else None,
                'attendance': e.attendance if e else '',
                'comment': e.comment if e else '',
            })
        # Добавляем плановые уроки расписания, по которым учитель ещё не создал JournalLesson
        for d in days:
            wd = d.isoweekday()
            for sl in week_slots:
                if sl.weekday != wd:
                    continue
                key = (sl.classroom_id, d, sl.num)
                if key in seen_slots:
                    continue
                sub = week_subs.get(key)
                if sub and sub.subject_id is None:
                    continue  # отмена урока
                eff_subj = sub.subject if sub else sl.subject
                week_schedule.append({
                    'id': f'slot-{sl.classroom_id}-{d.isoformat()}-{sl.num}',
                    'lesson_id': None,
                    'date': d.isoformat(),
                    'weekday': wd,
                    'lesson_num': sl.num,
                    'slot_time': bell_map.get(sl.num, ''),
                    'room': sl.room or '',
                    'classroom_id': sl.classroom_id,
                    'classroom_title': sl.classroom.title,
                    'classroom_color': sl.classroom.color,
                    'subject_name': (eff_subj.name if eff_subj else (sl.classroom.subject.name if sl.classroom.subject_id else sl.classroom.title)),
                    'topic': '',
                    'homework': '',
                    'homework_due': None,
                    'hw_done': False,
                    'linked_lesson_id': None,
                    'linked_lesson_title': '',
                    'linked_test_id': None,
                    'linked_test_title': '',
                    'grade': None,
                    'grade2': None,
                    'attendance': '',
                    'comment': '',
                })
        week_schedule.sort(key=lambda x: (x['date'], x['lesson_num'], x['subject_name']))

        homeworks = [
            {
                'id': h.id,
                'lesson_id': h.id,
                'date': h.date.isoformat(),
                'homework_due': h.homework_due.isoformat() if h.homework_due else None,
                'hw_done': h.id in hw_done_ids,
                'subject_name': (h.subject.name if h.subject_id else (h.classroom.subject.name if h.classroom.subject_id else h.classroom.title)),
                'classroom_id': h.classroom_id,
                'classroom_title': h.classroom.title,
                'topic': h.topic,
                'homework': h.homework,
                'linked_lesson_id': h.linked_lesson_id,
                'linked_lesson_title': h.linked_lesson.title if h.linked_lesson_id else '',
                'linked_test_id': h.linked_test_id,
                'linked_test_title': h.linked_test.title if h.linked_test_id else '',
            }
            for h in hw_lessons
        ]

        # Уведомления: только от админов или учителей классов этого ученика (без утечки от чужих учителей!)
        role = getattr(request.user, 'role', 'student')
        scopes = ['all', 'parents'] if role == 'parent' else ['all', 'students']
        notices = (
            SchoolNotice.objects.filter(Q(valid_until__isnull=True) | Q(valid_until__gte=today))
            .filter(
                (Q(target_scope__in=scopes) & (Q(created_by__is_staff=True) | Q(created_by__role='admin') | Q(created_by_id__in=teacher_ids)))
                | Q(classroom_id__in=room_ids)
            )
            .select_related('classroom', 'created_by')[:10]
        )

        return Response({
            'student': {'id': stu.id, 'username': stu.username, 'full_name': _full_name(stu)},
            'academic_year': ay.name,
            'quarter': quarter,
            'week_start': monday.isoformat(),
            'week_end': sat.isoformat(),
            'daily_marks': {
                'kpi': {
                    'total_marks': len(all_mark_vals),
                    'graded_days': len(graded_days),
                    'subjects_count': len(marks_by_subj),
                    'avg_grade': round(sum(all_mark_vals) / len(all_mark_vals), 2) if all_mark_vals else None,
                },
                'by_subject': [{'subject': k, 'count': v} for k, v in sorted(marks_by_subj.items())],
                'rows': daily_marks,
            },
            'attendance': {
                'kpi': {
                    'total_missed': att_totals['absent'] + att_totals['sick'] + att_totals['excused'],
                    'days_absent': len(absent_days),
                    'affected_subjects': len(missed_by_subj),
                    'absent': att_totals['absent'],
                    'late': att_totals['late'],
                    'sick': att_totals['sick'],
                    'excused': att_totals['excused'],
                },
                'by_subject': [{'subject': k, 'count': v} for k, v in sorted(missed_by_subj.items())],
                'rows': att_rows,
            },
            'tabel': tabel_rows,
            'week_schedule': week_schedule,
            'homeworks': homeworks,
            'notices': SchoolNoticeSerializer(notices, many=True).data,
        })

    @action(detail=False, methods=['post'])
    def homework_toggle(self, request):
        """Отметить/снять отметку о выполнении ДЗ (только ученик, записанный в этот класс)."""
        u = request.user
        if getattr(u, 'role', 'student') != 'student':
            raise PermissionDenied('Отмечать выполнение ДЗ может только ученик')
        lid = _parse_int(request.data.get('lesson_id'), 'lesson_id')
        if not lid:
            raise ValidationError({'lesson_id': 'Укажите урок'})
        jl = JournalLesson.objects.select_related('classroom').filter(pk=lid).first()
        if not jl:
            raise NotFound('Урок не найден')
        enr_qs = Enrollment.objects.filter(classroom_id=jl.classroom_id, student=u)
        if jl.classroom.is_paid:
            enr_qs = enr_qs.filter(access_granted=True)
        if not enr_qs.exists():
            raise PermissionDenied('Вы не записаны в этот класс')

        existing = HomeworkCheck.objects.filter(student=u, lesson=jl).first()
        if 'is_done' in request.data and request.data.get('is_done') is not None:
            new_val = _parse_bool(request.data.get('is_done'), True)
        else:
            new_val = not (existing.is_done if existing else False)

        obj, _ = HomeworkCheck.objects.update_or_create(
            student=u, lesson=jl, defaults={'is_done': new_val}
        )
        return Response({'ok': True, 'lesson_id': jl.id, 'is_done': obj.is_done})

    # ------------------------------------------------------------------
    # 9. Official Quarter Analytics (Чейрек Отчет: Жетишкендик, СОУ, Баалоо %, Катышуу)
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def analytics(self, request):
        u = request.user
        if not _is_teacher(u):
            raise PermissionDenied('Аналитика доступна учителям и администрации')
        ay = _ensure_academic_year(request.query_params.get('academic_year'))
        quarter = max(1, min(4, _parse_int(request.query_params.get('quarter'), 'quarter', _quarter_for_date(timezone.localdate(), ay)) or 1))
        period = f'q{quarter}'
        subj_filter = _parse_int(request.query_params.get('subject'), 'subject')

        rooms_qs = _visible_classrooms(u)
        if subj_filter:
            rooms_qs = rooms_qs.filter(subject_id=subj_filter)
        rooms = list(rooms_qs.order_by('title'))
        room_ids = [r.id for r in rooms]
        stus_by_room = _active_students_by_room(rooms)
        stu_sets = {rid: {s.id for s in stus} for rid, stus in stus_by_room.items()}

        all_qgs = list(QuarterGrade.objects.filter(classroom_id__in=room_ids, academic_year=ay.name))
        qg_by_room_per = {}
        for qg in all_qgs:
            if qg.student_id not in stu_sets.get(qg.classroom_id, set()):
                continue
            qg_by_room_per.setdefault((qg.classroom_id, qg.period), []).append(qg)

        q_lessons = list(
            JournalLesson.objects.filter(classroom_id__in=room_ids, academic_year=ay.name, quarter=quarter)
            .only('id', 'classroom_id')
        )
        lessons_count_by_room = {}
        for l in q_lessons:
            lessons_count_by_room[l.classroom_id] = lessons_count_by_room.get(l.classroom_id, 0) + 1
        q_lids = [l.id for l in q_lessons]
        q_entries = list(JournalEntry.objects.filter(lesson_id__in=q_lids).select_related('lesson'))
        entries_by_room = {}
        for e in q_entries:
            if e.student_id not in stu_sets.get(e.lesson.classroom_id, set()):
                continue
            entries_by_room.setdefault(e.lesson.classroom_id, []).append(e)

        achievement_rows = []
        grading_pct_rows = []
        attendance_rows = []

        tot = {'students': 0, 'n5': 0, 'n4': 0, 'n3': 0, 'n2': 0, 'n_ns': 0, 'n_osv': 0}
        tot_exp, tot_sub = 0, 0
        tot_att_all, tot_att_ok, tot_att_abs, tot_att_late, tot_att_sick = 0, 0, 0, 0, 0

        for rm in rooms:
            stus = stus_by_room.get(rm.id, [])
            n_stu = len(stus)
            main_skey = str(rm.subject_id) if rm.subject_id else 'main'
            raw_rm_qgs = qg_by_room_per.get((rm.id, period), [])
            # дедупликация по ученику (приоритет основному предмету класса), чтобы % никогда не превышал 100%
            by_stu_qg = {}
            for q in raw_rm_qgs:
                if q.student_id not in by_stu_qg or q.subject_key == main_skey:
                    by_stu_qg[q.student_id] = q
            rm_qgs = list(by_stu_qg.values())

            expected = n_stu
            submitted = sum(1 for q in rm_qgs if q.grade is not None or q.special_code)
            comp_pct = round((submitted / expected) * 100.0, 1) if expected else 0.0
            tot_exp += expected
            tot_sub += submitted
            grading_pct_rows.append({
                'classroom_id': rm.id,
                'classroom_title': rm.title,
                'subject_name': rm.subject.name if rm.subject_id else '—',
                'teacher_name': _full_name(rm.owner),
                'students_count': n_stu,
                'expected': expected,
                'submitted': submitted,
                'completion_pct': comp_pct,
            })

            n5 = n4 = n3 = n2 = n_ns = n_osv = 0
            source_mode = 'quarter'
            if submitted > 0:
                for q in rm_qgs:
                    if q.grade == 5:
                        n5 += 1
                    elif q.grade == 4:
                        n4 += 1
                    elif q.grade == 3:
                        n3 += 1
                    elif q.grade == 2:
                        n2 += 1
                    elif q.special_code == 'osv':
                        n_osv += 1
                    elif q.special_code in ('ns', 'no'):
                        n_ns += 1
                denom = n5 + n4 + n3 + n2 + n_ns
            else:
                source_mode = 'live'
                by_s = {}
                for e in entries_by_room.get(rm.id, []):
                    by_s.setdefault(e.student_id, []).append(e)
                for st in stus:
                    calc = _calc_student_quarter_stats(by_s.get(st.id, []), min_grades=1)
                    sg = calc['suggested_grade']
                    if sg == 5:
                        n5 += 1
                    elif sg == 4:
                        n4 += 1
                    elif sg == 3:
                        n3 += 1
                    elif sg == 2:
                        n2 += 1
                denom = n5 + n4 + n3 + n2

            metrics = _compute_achievement_metrics(n5, n4, n3, n2, n_ns, denom)
            achievement_rows.append({
                'classroom_id': rm.id,
                'classroom_title': rm.title,
                'subject_name': rm.subject.name if rm.subject_id else '—',
                'students_count': n_stu,
                'graded_count': denom,
                'n5': n5, 'n4': n4, 'n3': n3, 'n2': n2, 'n_ns': n_ns, 'n_osv': n_osv,
                'source': source_mode,
                **metrics,
            })
            tot['students'] += n_stu
            tot['n5'] += n5
            tot['n4'] += n4
            tot['n3'] += n3
            tot['n2'] += n2
            tot['n_ns'] += n_ns
            tot['n_osv'] += n_osv

            rm_lessons_cnt = lessons_count_by_room.get(rm.id, 0)
            rm_entries = entries_by_room.get(rm.id, [])
            c_abs = sum(1 for e in rm_entries if e.attendance == 'absent')
            c_late = sum(1 for e in rm_entries if e.attendance == 'late')
            c_sick = sum(1 for e in rm_entries if e.attendance in ('sick', 'excused'))
            total_slots = rm_lessons_cnt * n_stu
            present_est = max(0, total_slots - c_abs - c_sick)
            att_pct = round((present_est / total_slots) * 100.0, 1) if total_slots > 0 else None
            tot_att_all += total_slots
            tot_att_ok += present_est
            tot_att_abs += c_abs
            tot_att_late += c_late
            tot_att_sick += c_sick
            attendance_rows.append({
                'classroom_id': rm.id,
                'classroom_title': rm.title,
                'students_count': n_stu,
                'lessons_count': rm_lessons_cnt,
                'absent': c_abs,
                'late': c_late,
                'sick_excused': c_sick,
                'attendance_pct': att_pct,
            })

        tot_denom = tot['n5'] + tot['n4'] + tot['n3'] + tot['n2'] + tot['n_ns']
        tot_metrics = _compute_achievement_metrics(tot['n5'], tot['n4'], tot['n3'], tot['n2'], tot['n_ns'], tot_denom)

        quarter_trends = []
        for qn in (1, 2, 3, 4):
            p = f'q{qn}'
            q5 = q4 = q3 = q2 = qns = 0
            for rm in rooms:
                for q in qg_by_room_per.get((rm.id, p), []):
                    if q.grade == 5:
                        q5 += 1
                    elif q.grade == 4:
                        q4 += 1
                    elif q.grade == 3:
                        q3 += 1
                    elif q.grade == 2:
                        q2 += 1
                    elif q.special_code in ('ns', 'no'):
                        qns += 1
            dn = q5 + q4 + q3 + q2 + qns
            quarter_trends.append({
                'quarter': qn,
                'label': f'{["I", "II", "III", "IV"][qn - 1]} четв.',
                'graded': dn,
                **_compute_achievement_metrics(q5, q4, q3, q2, qns, dn),
            })

        return Response({
            'academic_year': ay.name,
            'quarter': quarter,
            'achievement': {
                'rows': achievement_rows,
                'totals': {**tot, 'graded_count': tot_denom, **tot_metrics},
            },
            'grading_percentage': {
                'rows': grading_pct_rows,
                'totals': {
                    'expected': tot_exp,
                    'submitted': tot_sub,
                    'completion_pct': round((tot_sub / tot_exp) * 100.0, 1) if tot_exp else 0.0,
                },
            },
            'attendance': {
                'rows': attendance_rows,
                'totals': {
                    'absent': tot_att_abs,
                    'late': tot_att_late,
                    'sick_excused': tot_att_sick,
                    'attendance_pct': round((tot_att_ok / tot_att_all) * 100.0, 1) if tot_att_all > 0 else None,
                },
            },
            'quarter_trends': quarter_trends,
        })

    # ------------------------------------------------------------------
    # 10. БОП / БУП (Учебники, Предметы, Стандарты) + Уведомления (Эскертмелер)
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def bop(self, request):
        q = (request.query_params.get('q') or '').strip()
        grade = (request.query_params.get('grade') or '').strip()
        lang = (request.query_params.get('language') or '').strip()
        only_12 = request.query_params.get('is_12_year')

        tb_qs = Textbook.objects.select_related('subject').all()
        if q:
            tb_qs = tb_qs.filter(Q(title__icontains=q) | Q(author__icontains=q) | Q(subject_name__icontains=q))
        if grade:
            tb_qs = tb_qs.filter(grade=grade)
        if lang:
            tb_qs = tb_qs.filter(language=lang)
        if only_12 in ('1', 'true', 'yes'):
            tb_qs = tb_qs.filter(is_12_year=True)

        subjects = [
            {'id': s.id, 'name': s.name, 'slug': s.slug, 'icon': s.icon or '📘', 'color': s.color or '#3B82F6'}
            for s in Subject.objects.all().order_by('name')
        ]

        tb_list = list(tb_qs[:200])
        is_adm = _is_admin(request.user)
        tb_data = TextbookSerializer(tb_list, many=True).data
        for item, obj in zip(tb_data, tb_list):
            item['can_delete'] = is_adm or (obj.created_by_id is not None and obj.created_by_id == request.user.id and not obj.is_core)

        return Response({
            'decrees': KR_BOP_DECREES,
            'subjects': subjects,
            'textbooks': tb_data,
            'can_edit': _is_teacher(request.user),
        })

    @action(detail=False, methods=['post'])
    def textbook_save(self, request):
        if not _is_teacher(request.user):
            raise PermissionDenied('Только для учителей и администрации')
        tid = _parse_int(request.data.get('id'), 'id')
        tb = Textbook.objects.filter(pk=tid).first() if tid else Textbook(created_by=request.user)
        if tid and not tb:
            raise NotFound('Учебник не найден')
        if tid and not (_is_admin(request.user) or (tb.created_by_id and tb.created_by_id == request.user.id and not tb.is_core)):
            raise PermissionDenied('Можно редактировать только добавленные вами учебники')

        title = str(request.data.get('title') or '').strip()[:300]
        if not title:
            raise ValidationError({'title': 'Укажите название учебника'})

        subj_id = _parse_int(request.data.get('subject'), 'subject')
        if subj_id is not None and not Subject.objects.filter(pk=subj_id).exists():
            raise ValidationError({'subject': 'Предмет не найден'})

        lang_val = str(request.data.get('language') or 'ru').strip()[:8]
        if lang_val not in {c[0] for c in Textbook.LANG_CHOICES}:
            raise ValidationError({'language': 'Неподдерживаемый язык учебника'})

        yr = _parse_int(request.data.get('year'), 'year')
        if yr is not None and not (1900 <= yr <= 2100):
            raise ValidationError({'year': 'Укажите корректный год издания (1900–2100)'})

        raw_url = str(request.data.get('url') or '').strip()[:500]
        if raw_url:
            try:
                _HTTP_URL_VALIDATOR(raw_url)
            except DjangoValidationError:
                raise ValidationError({'url': 'Допустимы только ссылки http:// или https://'})

        tb.title = title
        tb.subject_id = subj_id
        tb.subject_name = str(request.data.get('subject_name') or '').strip()[:150]
        if tb.subject_id and not tb.subject_name:
            s = Subject.objects.filter(pk=tb.subject_id).first()
            if s:
                tb.subject_name = s.name
        tb.edu_domain_ru = str(request.data.get('edu_domain_ru') or '').strip()[:150]
        tb.edu_domain_kg = str(request.data.get('edu_domain_kg') or '').strip()[:150]
        tb.grade = str(request.data.get('grade') or '').strip()[:12]
        tb.language = lang_val
        tb.author = str(request.data.get('author') or '').strip()[:250]
        tb.publisher = str(request.data.get('publisher') or '').strip()[:200]
        tb.year = yr
        tb.url = raw_url
        tb.is_12_year = _parse_bool(request.data.get('is_12_year'), False)
        tb.is_core = _parse_bool(request.data.get('is_core'), True) if _is_admin(request.user) else False
        tb.save()
        return Response(TextbookSerializer(tb).data)

    @action(detail=False, methods=['post'])
    def textbook_delete(self, request):
        if not _is_teacher(request.user):
            raise PermissionDenied('Только для учителей и администрации')
        tid = _parse_int(request.data.get('id'), 'id')
        tb = Textbook.objects.filter(pk=tid).first()
        if not tb:
            raise NotFound('Учебник не найден')
        if not (_is_admin(request.user) or (tb.created_by_id and tb.created_by_id == request.user.id and not tb.is_core)):
            raise PermissionDenied('Общий справочник КР меняет администратор; учитель может удалять только свои записи')
        tb.delete()
        return Response({'ok': True})

    @action(detail=False, methods=['post'])
    def seed_bop(self, request):
        """Безопасное заполнение официального справочника учебников КР (created_by=None — защищено от подмены)."""
        if not _is_teacher(request.user):
            raise PermissionDenied('Только для учителей и администрации')
        created = 0
        for title, sname, dom_kg, dom_ru, gr, lang, author, pub, yr, is12, core in KR_TEXTBOOKS_SEED:
            existing = Textbook.objects.filter(title=title, grade=gr, language=lang).first()
            if existing:
                if existing.is_core and existing.created_by_id is not None:
                    existing.created_by = None
                    existing.save(update_fields=['created_by'])
                continue
            subj = Subject.objects.filter(name__iexact=sname).first()
            Textbook.objects.create(
                title=title,
                grade=gr,
                language=lang,
                subject=subj,
                subject_name=sname,
                edu_domain_kg=dom_kg,
                edu_domain_ru=dom_ru,
                author=author,
                publisher=pub,
                year=yr,
                is_12_year=is12,
                is_core=core,
                created_by=None,  # общий системный справочник — не принадлежит одному учителю
            )
            created += 1
        return Response({'ok': True, 'created': created, 'total': Textbook.objects.count()})

    @action(detail=False, methods=['get'])
    def notices(self, request):
        u = request.user
        rooms_list = list(_visible_classrooms(u))
        room_ids = [r.id for r in rooms_list]
        teacher_ids = list({r.owner_id for r in rooms_list if r.owner_id})
        qs = SchoolNotice.objects.select_related('classroom', 'created_by').all()
        if not _is_admin(u):
            role = getattr(u, 'role', 'student')
            admin_author = Q(created_by__is_staff=True) | Q(created_by__role='admin')
            if role == 'teacher':
                qs = qs.filter(
                    (Q(target_scope__in=['all', 'teachers']) & admin_author)
                    | Q(classroom_id__in=room_ids)
                    | Q(created_by=u)
                )
            elif role == 'parent':
                qs = qs.filter(
                    (Q(target_scope__in=['all', 'parents']) & (admin_author | Q(created_by_id__in=teacher_ids)))
                    | Q(classroom_id__in=room_ids)
                )
            else:
                qs = qs.filter(
                    (Q(target_scope__in=['all', 'students']) & (admin_author | Q(created_by_id__in=teacher_ids)))
                    | Q(classroom_id__in=room_ids)
                )
        only_active = request.query_params.get('active')
        if only_active in ('1', 'true', 'yes'):
            today = timezone.localdate()
            qs = qs.filter(Q(valid_until__isnull=True) | Q(valid_until__gte=today))
        return Response(SchoolNoticeSerializer(qs[:100], many=True).data)

    @action(detail=False, methods=['post'])
    def notice_save(self, request):
        if not _is_teacher(request.user):
            raise PermissionDenied('Уведомления создают учителя и администрация')
        nid = _parse_int(request.data.get('id'), 'id')
        n = SchoolNotice.objects.filter(pk=nid).first() if nid else SchoolNotice(created_by=request.user)
        if nid and not n:
            raise NotFound('Уведомление не найдено')
        if nid and not (_is_admin(request.user) or n.created_by_id == request.user.id):
            raise PermissionDenied('Редактировать может только автор или админ')

        title = str(request.data.get('title') or '').strip()[:300]
        if not title:
            raise ValidationError({'title': 'Введите заголовок уведомления'})
        scope = str(request.data.get('target_scope') or 'all')
        if scope not in {s[0] for s in SchoolNotice.SCOPE_CHOICES}:
            scope = 'all'
        room_id = _parse_int(request.data.get('classroom'), 'classroom')
        if scope == 'classroom':
            if not room_id:
                raise ValidationError({'classroom': 'Выберите класс для уведомления'})
            _owned_classroom(request.user, room_id)
        else:
            room_id = None

        ntype = str(request.data.get('notice_type') or 'info')
        if ntype not in {t[0] for t in SchoolNotice.TYPE_CHOICES}:
            ntype = 'info'

        n.title = title
        n.body = str(request.data.get('body') or '').strip()[:3000]
        n.notice_type = ntype
        n.target_scope = scope
        n.classroom_id = room_id
        n.valid_until = _parse_date(request.data.get('valid_until'), 'valid_until', required=False)
        n.save()
        return Response(SchoolNoticeSerializer(n).data)

    @action(detail=False, methods=['post'])
    def notice_delete(self, request):
        if not _is_teacher(request.user):
            raise PermissionDenied('Только для учителей и администрации')
        nid = _parse_int(request.data.get('id'), 'id')
        n = SchoolNotice.objects.filter(pk=nid).first()
        if not n:
            raise NotFound('Уведомление не найдено')
        if not (_is_admin(request.user) or n.created_by_id == request.user.id):
            raise PermissionDenied('Удалять может только автор или админ')
        n.delete()
        return Response({'ok': True})

    # ------------------------------------------------------------------
    # 11. CSV / Excel Export (UTF-8 BOM, ; delimiter, csv_safe, strict owner check)
    # ------------------------------------------------------------------
    @action(detail=False, methods=['get'])
    def export_csv(self, request):
        if not _is_teacher(request.user):
            raise PermissionDenied('Экспорт доступен учителям и администрации')
        ttype = (request.query_params.get('type') or 'journal').strip()
        ay = _ensure_academic_year(request.query_params.get('academic_year'))
        quarter = max(1, min(4, _parse_int(request.query_params.get('quarter'), 'quarter', 1) or 1))
        today = timezone.localdate().isoformat()

        if ttype in ('journal', 'topics', 'quarter', 'tabel'):
            _owned_classroom(request.user, request.query_params.get('classroom'))

        safe_type = _SAFE_FNAME_RE.sub('_', ttype)[:24]
        safe_year = _SAFE_FNAME_RE.sub('_', ay.name)[:12]
        resp = HttpResponse(content_type='text/csv; charset=utf-8')
        resp['Content-Disposition'] = f'attachment; filename="kundoluk-{safe_type}-{safe_year}-q{quarter}-{today}.csv"'
        resp.write('\ufeff')
        w = csv.writer(resp, delimiter=';')

        if ttype == 'journal':
            data = self.journal(request).data
            lessons = data['lessons']
            header = ['№', 'Ученик'] + [f"{l['date']} (ур.{l['lesson_num']})" for l in lessons] + ['Оценок', 'Ср. взв.', 'Прогноз', 'Четверть']
            w.writerow(header)
            entries = data['entries']
            stats = data['student_stats']
            for idx, s in enumerate(data['students'], start=1):
                row = [idx, csv_safe(s['full_name'])]
                for l in lessons:
                    e = entries.get(f"{l['id']}:{s['id']}")
                    if not e:
                        row.append('')
                    elif e['grade'] is not None:
                        val = f"{e['grade']}/{e['grade2']}" if e.get('grade2') else str(e['grade'])
                        if e.get('attendance'):
                            val += f" ({e['attendance']})"
                        row.append(csv_safe(val))
                    else:
                        row.append(csv_safe(e.get('attendance', '')))
                st = stats.get(str(s['id']), {})
                qg = st.get('quarter_grade') or {}
                row.extend([
                    st.get('grades_count', 0),
                    st.get('weighted_avg') if st.get('weighted_avg') is not None else '',
                    st.get('suggested_grade') or '',
                    csv_safe(qg.get('grade') or qg.get('special_code') or ''),
                ])
                w.writerow(row)

        elif ttype == 'topics':
            data = self.journal(request).data
            w.writerow(['№', 'Дата', 'Урок', 'Тип работы', 'Вес', 'Тема урока', 'Домашнее задание', 'Срок ДЗ'])
            for idx, l in enumerate(data['lessons'], start=1):
                w.writerow([
                    idx, l['date'], l['lesson_num'], l['work_type'], l['weight'],
                    csv_safe(l['topic']), csv_safe(l['homework']), l.get('homework_due') or '',
                ])

        elif ttype == 'quarter':
            data = self.quarter_grades(request).data
            w.writerow(['№', 'Ученик', 'I четв.', 'II четв.', 'III четв.', 'IV четв.', 'Годовая', 'Экзамен', 'Итоговая', 'Оценок', 'Ср. взв.', 'Выставлено'])
            for idx, r in enumerate(data['rows'], start=1):
                p = r['periods']
                sv = r['saved']
                w.writerow([
                    idx, csv_safe(r['full_name']),
                    p.get('q1', ''), p.get('q2', ''), p.get('q3', ''), p.get('q4', ''),
                    p.get('annual', ''), p.get('state_exam', '') or p.get('transfer_exam', ''), p.get('final', ''),
                    r['stats']['grades_count'],
                    r['stats']['weighted_avg'] if r['stats']['weighted_avg'] is not None else '',
                    csv_safe(sv.get('grade') or sv.get('special_code') or ''),
                ])

        elif ttype == 'achievement':
            data = self.analytics(request).data
            w.writerow(['№', 'Класс', 'Предмет', 'Учеников', '5', '4', '3', '2', 'НС', 'Осв', '% качества', '% успеваемости', '% СОУ'])
            for idx, r in enumerate(data['achievement']['rows'], start=1):
                w.writerow([
                    idx, csv_safe(r['classroom_title']), csv_safe(r['subject_name']), r['students_count'],
                    r['n5'], r['n4'], r['n3'], r['n2'], r['n_ns'], r['n_osv'],
                    r['quality_pct'], r['passing_pct'], r['sou_pct'],
                ])
            t = data['achievement']['totals']
            w.writerow(['', 'ИТОГО', '', t['students'], t['n5'], t['n4'], t['n3'], t['n2'], t['n_ns'], t['n_osv'], t['quality_pct'], t['passing_pct'], t['sou_pct']])

        elif ttype == 'grading':
            data = self.analytics(request).data
            w.writerow(['№', 'Класс', 'Предмет', 'Учитель', 'Ожидалось', 'Выставлено', 'Заполняемость %'])
            for idx, r in enumerate(data['grading_percentage']['rows'], start=1):
                w.writerow([
                    idx, csv_safe(r['classroom_title']), csv_safe(r['subject_name']), csv_safe(r['teacher_name']),
                    r['expected'], r['submitted'], r['completion_pct'],
                ])
            t = data['grading_percentage']['totals']
            w.writerow(['', 'ИТОГО', '', '', t['expected'], t['submitted'], t['completion_pct']])

        elif ttype == 'attendance':
            data = self.analytics(request).data
            w.writerow(['№', 'Класс', 'Учеников', 'Уроков', 'Пропуски (НБ)', 'Опоздания', 'Болезнь/Уваж', 'Посещаемость %'])
            for idx, r in enumerate(data['attendance']['rows'], start=1):
                w.writerow([
                    idx, csv_safe(r['classroom_title']), r['students_count'], r['lessons_count'],
                    r['absent'], r['late'], r['sick_excused'],
                    r['attendance_pct'] if r['attendance_pct'] is not None else '—',
                ])

        elif ttype == 'tabel':
            data = self.homeroom(request).data
            subjs = data['subjects']
            w.writerow(['№', 'Ученик'] + [csv_safe(s['name']) for s in subjs] + ['Средний', '5', '4', '3', '2'])
            for idx, s in enumerate(data['students'], start=1):
                vals = []
                for su in subjs:
                    pm = s['grades'].get(su['key'], {})
                    vals.append(csv_safe(pm.get(f'q{quarter}') or pm.get('final') or pm.get('annual') or ''))
                w.writerow([
                    idx, csv_safe(s['full_name']), *vals,
                    s['avg'] if s['avg'] is not None else '',
                    s['counts'].get('5', 0), s['counts'].get('4', 0),
                    s['counts'].get('3', 0), s['counts'].get('2', 0),
                ])
        else:
            raise ValidationError({'type': 'Неизвестный тип экспорта'})

        return resp
