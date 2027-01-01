from django.db import models
from django.conf import settings
import secrets

CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'


def gen_code():
    return ''.join(secrets.choice(CODE_ALPHABET) for _ in range(7))


class Classroom(models.Model):
    title = models.CharField(max_length=300)
    description = models.TextField(blank=True)
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True, related_name='classrooms')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='owned_classrooms')
    invite_code = models.CharField(max_length=12, unique=True, blank=True)
    color = models.CharField(max_length=20, default='#3B82F6')
    created_at = models.DateTimeField(auto_now_add=True)
    # Платный курс: цена и реквизиты для перевода (Мбанк / О!Деньги / карта).
    # Оплата подтверждается вручную владельцем — без платёжных шлюзов.
    is_paid = models.BooleanField(default=False)
    price = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    payment_details = models.CharField(max_length=300, blank=True, default='',
                                       help_text='Реквизиты: «Мбанк 0500123456» / номер карты / Элсом')
    # Настоящий QR из приложения банка (скрин) — ученики сканируют его и платят напрямую
    payment_qr = models.ImageField(upload_to='payment_qr/', null=True, blank=True,
                                   help_text='Скрин QR-кода из приложения банка')

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['-created_at'], name='cls_created_idx'),
            models.Index(fields=['owner', '-created_at'], name='cls_owner_created_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.invite_code:
            for _ in range(20):
                code = gen_code()
                if not Classroom.objects.filter(invite_code=code).exists():
                    self.invite_code = code
                    break
        super().save(*args, **kwargs)

    def is_member(self, user):
        """Видит класс вообще (включая тех, кто ещё не подтвердил оплату, и родителей учеников класса)."""
        if not user or not user.is_authenticated:
            return False
        if user.is_staff or getattr(user, 'role', None) == 'admin':
            return True
        if self.owner_id == user.id:
            return True
        if getattr(user, 'role', None) == 'parent':
            return self.enrollments.filter(student__child_links__parent=user).exists()
        return self.enrollments.filter(student=user).exists()

    def has_access(self, user):
        """Полный доступ к материалам: для платного класса ждём активную оплату."""
        if not user or not user.is_authenticated:
            return False
        if user.is_staff or getattr(user, 'role', None) == 'admin':
            return True
        if self.owner_id == user.id:
            return True
        if getattr(user, 'role', None) == 'parent':
            qs = self.enrollments.filter(student__child_links__parent=user)
            if self.is_paid:
                return qs.filter(access_granted=True).exists()
            return qs.exists()
        e = self.enrollments.filter(student=user).first()
        if not e:
            return False
        # платный класс: доступ только с подтверждённой оплатой
        if self.is_paid:
            return bool(e.access_granted)
        return True

    @property
    def code_fmt(self):
        """Код приглашения в читаемом виде: ABC-1234."""
        c = self.invite_code
        return f'{c[:3]}-{c[3:]}' if len(c) > 3 else c

    def __str__(self):
        return self.title


class Enrollment(models.Model):
    STATUS_CHOICES = [('active', 'Учится'), ('pending', 'Ожидает оплаты')]
    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name='enrollments')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='enrollments')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='active')
    # Для платного класса: True — владелец подтвердил оплату, доступ открыт.
    # null/False у платного класса = «ждёт оплаты». Для бесплатных не используется.
    access_granted = models.BooleanField(null=True, blank=True)
    # Скрин чека/перевода от студента — владелец смотрит и подтверждает
    receipt = models.ImageField(upload_to='payment_receipts/', null=True, blank=True, db_index=True,
                                help_text='Скрин чека об оплате от студента')
    receipt_at = models.DateTimeField(null=True, blank=True)
    # время, когда ученик нажал «Я оплатил» (для очереди подтверждений у учителя)
    paid_requested_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']
        constraints = [
            models.UniqueConstraint(fields=['classroom', 'student'], name='uniq_enrollment'),
        ]
        indexes = [
            models.Index(fields=['classroom', 'access_granted', 'paid_requested_at'], name='enr_cls_acc_paid_idx'),
            models.Index(fields=['student', 'access_granted'], name='enr_stu_acc_idx'),
        ]

    def __str__(self):
        return f"{self.student} @ {self.classroom}"


class Assignment(models.Model):
    KIND_CHOICES = [
        ('lesson', 'Урок'),
        ('test', 'Тест'),
        ('manual', 'Ручная колонка'),
        ('link', 'Ссылка/видео'),
        ('write', 'Письменное задание'),
        ('lab3d', '3D-лаборатория / Симулятор'),
        ('duo', 'Интерактивный курс'),
        ('code', 'Задача по коду'),
    ]
    LAB3D_TITLES = {
        'physics': 'Физическая 3D-лаборатория',
        'circuit': 'Электрическая цепь 3D',
        'chemistry': 'Химическая 3D-лаборатория',
        'tree': 'Строение дерева 3D',
        'cell': 'Строение клетки 3D',
        'earth': 'Земля, Вулкан и Тектоника 3D',
        'economy': 'Симулятор государства 3D',
        'computer': 'Устройство компьютера 3D',
        'solar': 'Солнечная система 3D',
        'math': '3D-Геометрия и развёртки',
        'president-sim': 'Симулятор Президента',
    }
    DUO_TITLES = {
        'kyrgyz': 'Интерактивный курс: Кыргызский язык',
        'english': 'Интерактивный курс: Английский язык',
        'python': 'Интерактивный курс: Python',
    }
    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name='assignments')
    kind = models.CharField(max_length=16, choices=KIND_CHOICES)
    lesson = models.ForeignKey('lessons.Lesson', on_delete=models.SET_NULL, null=True, blank=True, related_name='assignments')
    test = models.ForeignKey('assessments.Test', on_delete=models.SET_NULL, null=True, blank=True, related_name='assignments')
    instructions = models.TextField(blank=True)
    deadline = models.DateTimeField(null=True, blank=True)
    max_score = models.PositiveIntegerField(default=100)
    manual_title = models.CharField(max_length=300, blank=True, help_text="Название для link/write/manual/lab3d/duo/code — колонки журнала")
    url = models.URLField(max_length=500, blank=True, default='', help_text="Ссылка для kind=link: YouTube, видео, материал")
    target_slug = models.CharField(max_length=80, blank=True, default='', help_text="Slug 3D-лаборатории, интерактивного курса или языка/задачи кода")
    target_config = models.JSONField(default=dict, blank=True, help_text="Дополнительная конфигурация интерактивного задания")
    # Привязка задания к теме учебной программы (apps.school.Topic) —
    # через неё считаются «прогресс по темам» и экспорт журнала
    topic = models.ForeignKey('school.Topic', on_delete=models.SET_NULL, null=True, blank=True,
                              related_name='assignments')
    # Персональное задание: только одному ученику (путь обучения — подтянуть тему).
    # null — задание общего доступа для всего класса.
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                    null=True, blank=True, related_name='personal_assignments')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['deadline', '-created_at']
        indexes = [
            models.Index(fields=['classroom', 'kind', 'deadline', 'created_at'], name='asgn_cls_kind_dl_idx'),
            models.Index(fields=['test', 'kind'], name='asgn_test_kind_idx'),
            models.Index(fields=['assigned_to', 'deadline'], name='asgn_stu_dl_idx'),
        ]

    @property
    def title(self):
        if self.kind in ('manual', 'link', 'write'):
            return self.manual_title or 'Задание'
        if self.kind == 'lab3d':
            return self.manual_title or self.LAB3D_TITLES.get(self.target_slug, '3D-лаборатория')
        if self.kind == 'duo':
            return self.manual_title or self.DUO_TITLES.get(self.target_slug, 'Интерактивный курс')
        if self.kind == 'code':
            return self.manual_title or 'Задача по коду'
        if self.kind == 'lesson' and self.lesson:
            return self.lesson.title
        if self.kind == 'test' and self.test:
            return self.test.title
        return 'Задание'

    def __str__(self):
        return f"{self.classroom} — {self.title}"


class Submission(models.Model):
    STATUS_CHOICES = [('submitted', 'Сдано'), ('late', 'Просрочено')]
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name='submissions')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='submissions')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='submitted')
    score = models.FloatField(null=True, blank=True)
    # Текстовая пометка вместо цифры: «нб» (не был), «зч», «осв» и т.п.
    mark = models.CharField(max_length=8, blank=True, default='')
    # Текстовый ответ ученика (kind=write: «реши и напиши»)
    answer = models.TextField(blank=True, default='')
    attachments = models.JSONField(
        default=list, blank=True,
        help_text='Прикреплённые фото тетради / файлы: [{url, name, mime, size}]'
    )
    attempt = models.ForeignKey('assessments.TestAttempt', on_delete=models.SET_NULL, null=True, blank=True, related_name='submissions')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        constraints = [
            models.UniqueConstraint(fields=['assignment', 'student'], name='uniq_submission'),
        ]
        indexes = [
            models.Index(fields=['student', 'status', '-updated_at'], name='sub_stu_st_upd_idx'),
            models.Index(fields=['assignment', 'status', 'score'], name='sub_asgn_st_sc_idx'),
        ]

    def __str__(self):
        return f"{self.student} — {self.assignment}: {self.score}"


class Announcement(models.Model):
    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name='announcements')
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='announcements')
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['classroom', '-created_at'], name='ann_cls_created_idx'),
        ]

    def __str__(self):
        return f"{self.classroom}: {self.text[:50]}"


class AnnouncementComment(models.Model):
    """Комментарий к объявлению — как в Google Classroom."""
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name='comments')
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='announcement_comments')
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['announcement', 'created_at'], name='annc_ann_created_idx'),
        ]

    def __str__(self):
        return f"{self.author}: {self.text[:40]}"


class LabCompletion(models.Model):
    """Результат прохождения 3D-лаборатории или симулятора учеником."""
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='lab_completions',
    )
    lab_slug = models.CharField(max_length=64)
    lab_title = models.CharField(max_length=200)
    score = models.PositiveSmallIntegerField(default=100)
    max_score = models.PositiveSmallIntegerField(default=100)
    tasks_completed = models.PositiveSmallIntegerField(default=0)
    total_tasks = models.PositiveSmallIntegerField(default=0)
    duration_sec = models.PositiveIntegerField(default=0)
    details = models.JSONField(default=dict, blank=True)
    completed_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'lab_slug'], name='uniq_lab_completion_user_slug'),
        ]
        indexes = [
            models.Index(fields=['user', '-updated_at'], name='labc_user_upd_idx'),
            models.Index(fields=['lab_slug', '-updated_at'], name='labc_slug_upd_idx'),
        ]

    def __str__(self):
        return f"{self.user} — {self.lab_slug}: {self.score}/{self.max_score}"
