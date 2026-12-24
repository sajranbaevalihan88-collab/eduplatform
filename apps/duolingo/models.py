from django.conf import settings
from django.db import models
from django.utils import timezone


class Course(models.Model):
    slug = models.SlugField(unique=True)
    title = models.CharField(max_length=200)
    description = models.TextField()
    icon = models.CharField(max_length=32, default='code')
    color = models.CharField(max_length=32, default='emerald')
    cert_min_score = models.IntegerField(default=80)
    order = models.IntegerField(default=0)

    class Meta:
        ordering = ['order', 'id']

    def __str__(self):
        return self.title


class Unit(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='units')
    order = models.IntegerField(default=1)
    title = models.CharField(max_length=200)
    level_label = models.CharField(max_length=32, default='A1')
    color = models.CharField(max_length=32, default='emerald')

    class Meta:
        ordering = ['order', 'id']

    def __str__(self):
        return f"{self.course.slug} · {self.title}"


class LessonNode(models.Model):
    KIND_CHOICES = [
        ('lesson', 'Урок'),
        ('checkpoint', 'Чекпоинт'),
        ('final_exam', 'Финальный экзамен'),
    ]
    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name='nodes')
    order = models.IntegerField(default=1)
    kind = models.CharField(max_length=20, choices=KIND_CHOICES, default='lesson')
    title = models.CharField(max_length=200)
    xp_reward = models.IntegerField(default=25)

    class Meta:
        ordering = ['order', 'id']

    def __str__(self):
        return f"{self.unit.title} -> {self.title}"


class Question(models.Model):
    KIND_CHOICES = [
        ('mcq', 'Выбор варианта'),
        ('word_bank', 'Сборка из слов'),
        ('fill_blank', 'Вписать ответ'),
        ('match_pairs', 'Соединить пары'),
    ]
    node = models.ForeignKey(LessonNode, on_delete=models.CASCADE, related_name='questions')
    order = models.IntegerField(default=1)
    kind = models.CharField(max_length=20, choices=KIND_CHOICES, default='mcq')
    prompt = models.TextField()
    payload_json = models.JSONField(default=dict)
    answer_json = models.JSONField(default=dict)
    explanation = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['order', 'id']


class LearnerProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='duo_profile',
    )
    name = models.CharField(max_length=120, default='Ученик')
    total_xp = models.IntegerField(default=0)
    level = models.IntegerField(default=1)
    streak_days = models.IntegerField(default=1)
    hearts = models.IntegerField(default=5)
    last_active_date = models.DateField(default=timezone.localdate)

    def __str__(self):
        return f"{self.name} (Lv.{self.level}, {self.total_xp} XP)"


class NodeCompletion(models.Model):
    profile = models.ForeignKey(LearnerProfile, on_delete=models.CASCADE, related_name='completions')
    node = models.ForeignKey(LessonNode, on_delete=models.CASCADE, related_name='completions')
    best_score = models.IntegerField(default=0)
    stars = models.IntegerField(default=1)
    completed_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('profile', 'node')


class CourseProgress(models.Model):
    profile = models.ForeignKey(LearnerProfile, on_delete=models.CASCADE, related_name='course_progresses')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='progresses')
    current_unlocked_level = models.IntegerField(default=1)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('profile', 'course')


class LevelProgress(models.Model):
    profile = models.ForeignKey(LearnerProfile, on_delete=models.CASCADE, related_name='level_progresses')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='level_progresses')
    level_number = models.IntegerField()
    best_score = models.IntegerField(default=0)
    stars = models.IntegerField(default=1)
    completed_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('profile', 'course', 'level_number')


class CourseCertificate(models.Model):
    profile = models.ForeignKey(LearnerProfile, on_delete=models.CASCADE, related_name='certificates')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='certificates')
    verification_code = models.CharField(max_length=32, unique=True)
    final_score = models.IntegerField(default=0)
    level_achieved = models.CharField(max_length=64, default='A1')
    issued_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('profile', 'course', 'level_achieved')


class NativeAudioClip(models.Model):
    """Живая озвучка носителем языка (записывается через /duo-studio и хранится в БД, переживая редеплой Render)."""
    lang = models.CharField(max_length=8, default='ky')
    phrase_hash = models.CharField(max_length=32, unique=True)
    phrase_text = models.CharField(max_length=260)
    content_type = models.CharField(max_length=64, default='audio/webm')
    audio_data = models.BinaryField()
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='duo_native_clips',
    )
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"[{self.lang}] {self.phrase_text[:40]}"
