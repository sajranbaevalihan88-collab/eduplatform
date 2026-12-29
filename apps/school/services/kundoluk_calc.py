"""Pure domain constants and calculation engine for Э-Күндөлүк (MoES KR standards).

Contains:
- Bell schedule slots, official work-type weights, MoES KR BOP decrees & textbook catalog seed.
- Half-up grade rounding, MoES KR percentage-to-grade mapping, Simonov SOU / quality / passing formulas.
- Weighted quarter average & annual/exam/final grade calculators.
"""
from __future__ import annotations

import math
from datetime import date

from apps.school.models import WORK_TYPE_WEIGHTS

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


def round_grade(avg: float | None) -> int | None:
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


def pct_to_kr_grade(pct: float | None) -> int | None:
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


def compute_achievement_metrics(n5: int, n4: int, n3: int, n2: int, n_ns: int, total_n: int) -> dict[str, float]:
    """Официальные формулы Чейрек Отчет (АИС «Күндөлүк»): % качества, % успеваемости, % СОУ (Симонов)."""
    if total_n <= 0:
        return {'quality_pct': 0.0, 'passing_pct': 0.0, 'sou_pct': 0.0}
    quality = round(((n5 + n4) / total_n) * 100.0, 1)
    passing = round(((n5 + n4 + n3) / total_n) * 100.0, 1)
    sou = round((100 * n5 + 64 * n4 + 36 * n3 + 16 * n2 + 7 * n_ns) / total_n, 1)
    return {'quality_pct': quality, 'passing_pct': passing, 'sou_pct': sou}


def default_academic_year_name(d: date) -> str:
    y = d.year if d.month >= 9 else d.year - 1
    return f'{y}-{y + 1}'


def quarter_for_date(d: date, ay=None) -> int:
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


def calc_student_quarter_stats(entries, min_grades: int = 3) -> dict:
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
    suggested = round_grade(weighted_avg)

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


def calc_non_quarter_stats(smap: dict, period: str) -> dict:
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
        'suggested_grade': round_grade(avg_v),
        'absences': 0, 'lates': 0, 'sick': 0, 'excused': 0,
    }
