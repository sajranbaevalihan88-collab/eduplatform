"""Школьный слой: учебная программа (темы), посещаемость, расписание и замены.

Темы привязываются к предмету (+ опционально номеру класса «8», «9», ...).
Задания класса могут ссылаться на тему → оценки автоматически агрегируются по темам.
Посещаемость: учитель отмечает класс за дату; родитель видит пропуски ребёнка.
Расписание: недельная сетка класса + замены на конкретную дату.
"""
from django.db import models
from django.conf import settings


class Topic(models.Model):
    """Тема учебной программы КР: предмет + класс + номер по порядку."""
    subject = models.ForeignKey('catalog.Subject', on_delete=models.CASCADE, related_name='topics')
    grade = models.CharField(max_length=10, blank=True, default='',
                             help_text='Класс: «8», «9», «10» … (пусто — общая для предмета)')
    num = models.PositiveIntegerField(default=1, help_text='Номер темы по порядку в программе')
    title = models.CharField(max_length=500)
    description = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='topics_created')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['subject__name', 'num', 'id']
        constraints = [
            models.UniqueConstraint(fields=['subject', 'grade', 'num'], name='uniq_topic_num'),
        ]
        indexes = [
            models.Index(fields=['subject', 'grade', 'num'], name='topic_subj_gr_num_idx'),
        ]

    def __str__(self):
        g = f' ({self.grade})' if self.grade else ''
        return f'{self.subject.name}{g} — {self.num}. {self.title}'


class Attendance(models.Model):
    """Отметка посещаемости за один учебный день (lesson_num=0 — за весь день)."""
    STATUS_CHOICES = [('present', 'Был'), ('absent', 'Не был'), ('late', 'Опоздал'),
                      ('excused', 'Освобождён')]
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, related_name='attendance')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='attendance')
    date = models.DateField()
    lesson_num = models.PositiveSmallIntegerField(default=0, help_text='0 — за весь день, 1..9 — конкретный урок')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES)
    note = models.CharField(max_length=200, blank=True, default='')
    marked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                  null=True, blank=True, related_name='attendance_marks')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-date', 'student_id']
        constraints = [
            models.UniqueConstraint(fields=['classroom', 'student', 'date', 'lesson_num'],
                                    name='uniq_attendance_day'),
        ]
        indexes = [
            models.Index(fields=['classroom', 'date'], name='att_cls_date_idx'),
            models.Index(fields=['student', '-date'], name='att_stu_date_idx'),
        ]

    def __str__(self):
        return f'{self.student} @ {self.classroom} {self.date}: {self.status}'


class LessonSlot(models.Model):
    """Слот недельной сетки расписания класса."""
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, related_name='schedule_slots')
    weekday = models.PositiveSmallIntegerField(help_text='1=Пн … 5=Пт (6=Сб)')
    num = models.PositiveSmallIntegerField(help_text='Номер урока в дне, 1..9')
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='slots')
    room = models.CharField(max_length=50, blank=True, default='')

    class Meta:
        ordering = ['weekday', 'num']
        constraints = [
            models.UniqueConstraint(fields=['classroom', 'weekday', 'num'], name='uniq_slot'),
        ]

    def __str__(self):
        s = self.subject.name if self.subject else '—'
        return f'{self.classroom} д{self.weekday} у{self.num}: {s}'


class Substitution(models.Model):
    """Замена урока на конкретную дату (перекрывает недельную сетку)."""
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, related_name='substitutions')
    date = models.DateField()
    num = models.PositiveSmallIntegerField(help_text='Номер урока 1..9')
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='substitutions')
    note = models.CharField(max_length=200, blank=True, default='')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='substitutions_created')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['date', 'num']
        constraints = [
            models.UniqueConstraint(fields=['classroom', 'date', 'num'], name='uniq_substitution_slot'),
        ]

    def __str__(self):
        s = self.subject.name if self.subject else 'отмена'
        return f'{self.classroom} {self.date} у{self.num}: {s}'


# =============================================================================
# Э-Күндөлүк / Электронный журнал КР
# =============================================================================

WORK_TYPE_WEIGHTS = {
    'regular': 1.0,
    'control': 2.0,
    'practical': 1.5,
    'test': 1.5,
    'written': 1.5,
    'lab': 1.5,
}


class AcademicYear(models.Model):
    """Учебный год (например, 2026-2027) с настройками четвертей."""
    name = models.CharField(max_length=20, unique=True)
    start_date = models.DateField()
    end_date = models.DateField()
    is_current = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-start_date']

    def __str__(self):
        return self.name


class QuarterPeriod(models.Model):
    """Учебная четверть (I–IV), сроки и правило минимума оценок."""
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='quarters')
    number = models.PositiveSmallIntegerField(help_text='1..4')
    title_ru = models.CharField(max_length=40, default='')
    title_kg = models.CharField(max_length=40, default='')
    start_date = models.DateField()
    end_date = models.DateField()
    grading_open_from = models.DateField(null=True, blank=True)
    grading_open_until = models.DateField(null=True, blank=True)
    is_locked = models.BooleanField(default=False)
    min_grades_required = models.PositiveSmallIntegerField(default=3)

    class Meta:
        ordering = ['academic_year', 'number']
        constraints = [
            models.UniqueConstraint(fields=['academic_year', 'number'], name='uniq_year_quarter'),
        ]

    def __str__(self):
        return f'{self.academic_year.name} · Q{self.number}'


class JournalLesson(models.Model):
    """Урок в календарном электронном журнале: дата, тема (КТП), ДЗ, тип работы, вес и привязка к уроку/тесту."""
    WORK_TYPE_CHOICES = [
        ('regular', 'Оценка / Баа'),
        ('control', 'Контрольная работа / Текшерүү иши'),
        ('practical', 'Практическая работа / Практикалык иш'),
        ('test', 'Тест'),
        ('written', 'Письменная работа / Жазуу иши'),
        ('lab', 'Лабораторная работа / Лабораториялык иш'),
    ]
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, related_name='journal_lessons')
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='journal_lessons')
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='journal_lessons_taught')
    date = models.DateField()
    lesson_num = models.PositiveSmallIntegerField(default=1, help_text='Номер урока 1..9')
    slot_time = models.CharField(max_length=30, blank=True, default='')
    room = models.CharField(max_length=50, blank=True, default='')
    academic_year = models.CharField(max_length=20, default='2026-2027')
    quarter = models.PositiveSmallIntegerField(default=1, help_text='Четверть 1..4')
    topic = models.CharField(max_length=500, blank=True, default='')
    curriculum_topic = models.ForeignKey(Topic, on_delete=models.SET_NULL, null=True, blank=True,
                                         related_name='journal_lessons')
    homework = models.TextField(blank=True, default='')
    homework_due = models.DateField(null=True, blank=True)
    linked_lesson = models.ForeignKey('lessons.Lesson', on_delete=models.SET_NULL, null=True, blank=True,
                                      related_name='journal_lessons')
    linked_test = models.ForeignKey('assessments.Test', on_delete=models.SET_NULL, null=True, blank=True,
                                    related_name='journal_lessons')
    work_type = models.CharField(max_length=20, choices=WORK_TYPE_CHOICES, default='regular')
    weight = models.FloatField(default=1.0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['date', 'lesson_num', 'id']
        constraints = [
            models.UniqueConstraint(fields=['classroom', 'date', 'lesson_num'], name='uniq_jlesson_slot'),
        ]
        indexes = [
            models.Index(fields=['classroom', 'academic_year', 'quarter', 'date'], name='jl_cls_yr_q_dt_idx'),
            models.Index(fields=['teacher', 'date'], name='jl_tchr_dt_idx'),
        ]

    def __str__(self):
        return f'{self.classroom} {self.date} ур.{self.lesson_num}: {self.topic[:40]}'


class JournalEntry(models.Model):
    """Запись в клетке журнала: 1 или 2 оценки (5/4), посещаемость, тип работы, вес и комментарий."""
    ATTENDANCE_CHOICES = [
        ('', 'Присутствовал'),
        ('absent', 'НБ / Кж'),
        ('late', 'Опоз / Кеч'),
        ('sick', 'Бол / Оору'),
        ('excused', 'Уваж / Инф'),
    ]
    lesson = models.ForeignKey(JournalLesson, on_delete=models.CASCADE, related_name='entries')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='journal_entries')
    grade = models.PositiveSmallIntegerField(null=True, blank=True, help_text='Основная оценка 1..5')
    grade2 = models.PositiveSmallIntegerField(null=True, blank=True, help_text='Вторая оценка в клетке (5/4)')
    work_type = models.CharField(max_length=20, choices=JournalLesson.WORK_TYPE_CHOICES, default='regular')
    weight = models.FloatField(default=1.0)
    attendance = models.CharField(max_length=12, choices=ATTENDANCE_CHOICES, blank=True, default='')
    comment = models.CharField(max_length=300, blank=True, default='')
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='journal_entries_updated')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['lesson__date', 'lesson__lesson_num', 'student_id']
        constraints = [
            models.UniqueConstraint(fields=['lesson', 'student'], name='uniq_jentry_lesson_stu'),
        ]
        indexes = [
            models.Index(fields=['student', 'lesson'], name='je_stu_lesson_idx'),
        ]

    def __str__(self):
        g = f'{self.grade}/{self.grade2}' if self.grade2 else (str(self.grade) if self.grade else self.attendance or '—')
        return f'{self.student} @ {self.lesson_id}: {g}'


class QuarterGrade(models.Model):
    """Итоговая оценка: I–IV четверти, годовая, переводной/гос. экзамен, итоговая аттестационная."""
    PERIOD_CHOICES = [
        ('q1', 'I четверть / I чейрек'),
        ('q2', 'II четверть / II чейрек'),
        ('q3', 'III четверть / III чейрек'),
        ('q4', 'IV четверть / IV чейрек'),
        ('annual', 'Годовая / Жылдык баа'),
        ('transfer_exam', 'Переводной экзамен / Көчүрүү экзамен'),
        ('state_exam', 'Гос. экзамен / Мамлекеттик экзамен'),
        ('final', 'Итоговая (Аттестат)'),
    ]
    SPECIAL_CHOICES = [
        ('', '—'),
        ('osv', 'Осв'),
        ('ns', 'НС'),
        ('no', 'Н/О'),
    ]
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, related_name='quarter_grades')
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='quarter_grades')
    subject_key = models.CharField(max_length=40, default='main', db_index=True)
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='quarter_grades')
    academic_year = models.CharField(max_length=20, default='2026-2027')
    period = models.CharField(max_length=20, choices=PERIOD_CHOICES)
    grade = models.PositiveSmallIntegerField(null=True, blank=True, help_text='2..5')
    special_code = models.CharField(max_length=8, choices=SPECIAL_CHOICES, blank=True, default='')
    weighted_avg = models.FloatField(null=True, blank=True)
    grades_count = models.PositiveSmallIntegerField(default=0)
    is_vacant_override = models.BooleanField(default=False)
    comment = models.CharField(max_length=200, blank=True, default='')
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='quarter_grades_updated')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['academic_year', 'period', 'student_id']
        constraints = [
            models.UniqueConstraint(
                fields=['classroom', 'subject_key', 'student', 'academic_year', 'period'],
                name='uniq_qgrade_row',
            ),
        ]
        indexes = [
            models.Index(fields=['classroom', 'academic_year', 'period'], name='qg_cls_yr_per_idx'),
            models.Index(fields=['student', 'academic_year'], name='qg_stu_yr_idx'),
        ]

    def save(self, *args, **kwargs):
        self.subject_key = str(self.subject_id) if self.subject_id else 'main'
        super().save(*args, **kwargs)

    def __str__(self):
        val = self.grade if self.grade is not None else (self.special_code or '—')
        return f'{self.student} {self.academic_year} {self.period}: {val}'


class ClassroomSubgroup(models.Model):
    """Подгруппа класса по предмету (Класстын подгруппасы: Подгруппа 1 / 2)."""
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, related_name='subgroups')
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='classroom_subgroups')
    name = models.CharField(max_length=60, default='Подгруппа 1')
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='taught_subgroups')
    students = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name='classroom_subgroups')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['classroom_id', 'subject_id', 'name']

    def __str__(self):
        return f'{self.classroom} · {self.name}'


class StudentCharacterization(models.Model):
    """Характеристика ученика (Мүнөздөмө) по учебному году."""
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='characterizations')
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, related_name='characterizations')
    academic_year = models.CharField(max_length=20, default='2026-2027')
    text = models.TextField()
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='characterizations_written')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-academic_year', '-updated_at']
        constraints = [
            models.UniqueConstraint(
                fields=['student', 'classroom', 'academic_year'],
                name='uniq_student_char_year',
            ),
        ]

    def __str__(self):
        return f'{self.student} ({self.academic_year})'


class Textbook(models.Model):
    """Справочник БОП / БУП: утверждённые учебники и предметные области КР."""
    LANG_CHOICES = [('kg', 'Кыргызча'), ('ru', 'Русский'), ('uz', 'Өзбекче'), ('tj', 'Тажикче'), ('en', 'English')]
    title = models.CharField(max_length=300)
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='textbooks')
    subject_name = models.CharField(max_length=150, blank=True, default='')
    edu_domain_ru = models.CharField(max_length=150, blank=True, default='')
    edu_domain_kg = models.CharField(max_length=150, blank=True, default='')
    grade = models.CharField(max_length=12, blank=True, default='')
    language = models.CharField(max_length=8, choices=LANG_CHOICES, default='ru')
    author = models.CharField(max_length=250, blank=True, default='')
    publisher = models.CharField(max_length=200, blank=True, default='')
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    url = models.URLField(max_length=500, blank=True, default='')
    is_12_year = models.BooleanField(default=False)
    is_core = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='textbooks_created')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['grade', 'subject_name', 'title']

    def __str__(self):
        return f'{self.grade} кл. · {self.title}'


class SchoolNotice(models.Model):
    """Уведомления / Эскертмелер школы и класса."""
    TYPE_CHOICES = [
        ('info', 'Информация / Маалымат'),
        ('warning', 'Важно / Маанилүү'),
        ('exam', 'Экзамен / Экзамен'),
        ('meeting', 'Собрание / Жыйналыш'),
        ('holiday', 'Каникулы / Каникул'),
    ]
    SCOPE_CHOICES = [
        ('all', 'Вся школа / Бүт мектеп'),
        ('teachers', 'Учителя / Мугалимдер'),
        ('students', 'Ученики / Окуучулар'),
        ('parents', 'Родители / Ата-энелер'),
        ('classroom', 'Класс / Класс'),
    ]
    title = models.CharField(max_length=300)
    body = models.TextField(blank=True, default='')
    notice_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default='info')
    target_scope = models.CharField(max_length=20, choices=SCOPE_CHOICES, default='all')
    classroom = models.ForeignKey('classroom.Classroom', on_delete=models.CASCADE, null=True, blank=True,
                                  related_name='school_notices')
    valid_until = models.DateField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='school_notices_created')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.title


class HomeworkCheck(models.Model):
    """Отметка ученика о выполнении домашнего задания (синхронизируется между устройствами и видна родителю)."""
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='homework_checks')
    lesson = models.ForeignKey(JournalLesson, on_delete=models.CASCADE, related_name='homework_checks')
    is_done = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('student', 'lesson')
        indexes = [
            models.Index(fields=['student', 'is_done'], name='hwchk_stu_done_idx'),
        ]

    def __str__(self):
        return f'{self.student_id}:{self.lesson_id}={self.is_done}'
