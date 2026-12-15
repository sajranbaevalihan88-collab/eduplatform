from django.conf import settings
from django.db import models


class LinguaUserProfile(models.Model):
    """Персональный прогресс и настройки BilimLingua / Кыргызтест пользователя."""
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='lingua_profile',
    )
    display_name = models.CharField(max_length=160, blank=True, default='')
    cefr_level = models.CharField(max_length=32, default='A1')
    mastered_phonemes = models.JSONField(default=list, blank=True)
    practice_minutes = models.PositiveIntegerField(default=0)
    vocabulary_count = models.PositiveIntegerField(default=0)
    target_band = models.FloatField(default=7.0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"LinguaProfile({self.user_id}, {self.cefr_level})"


class LinguaLessonProgress(models.Model):
    """Прохождение интерактивных уроков BilimLingua."""
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='lingua_lessons',
    )
    lesson_id = models.CharField(max_length=64)
    score = models.FloatField(default=0.0)
    correct_count = models.PositiveIntegerField(default=0)
    total = models.PositiveIntegerField(default=0)
    completed = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [('user', 'lesson_id')]
        indexes = [models.Index(fields=['user', 'lesson_id'])]


class LinguaEssaySubmission(models.Model):
    """Оценённые эссе по стандарту «Кыргызтест»."""
    uid = models.CharField(max_length=40, unique=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='lingua_essays',
    )
    topic = models.CharField(max_length=300)
    raw_text = models.TextField()
    word_count = models.PositiveIntegerField(default=0)
    score_content = models.FloatField(default=0.0)
    score_structure = models.FloatField(default=0.0)
    score_lexicon = models.FloatField(default=0.0)
    score_harmony = models.FloatField(default=0.0)
    score_syntax = models.FloatField(default=0.0)
    total_score = models.FloatField(default=0.0)
    cefr_level = models.CharField(max_length=32, default='A1')
    harmony_errors = models.JSONField(default=list, blank=True)
    feedback = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class LinguaDialogueLog(models.Model):
    """История диалогов тренажёра вежливости на кыргызском языке."""
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='lingua_dialogues',
    )
    scenario_id = models.CharField(max_length=64)
    step = models.PositiveIntegerField(default=1)
    user_reply = models.TextField()
    tutor_reply_ky = models.TextField()
    politeness_score = models.FloatField(default=0.0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class LinguaExamAttempt(models.Model):
    """Попытки сдачи секций и полного пробного экзамена IELTS-KY / Кыргызтест."""
    uid = models.CharField(max_length=40, unique=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='lingua_attempts',
    )
    student_name = models.CharField(max_length=160, default='')
    mode = models.CharField(max_length=32)  # grammar, listening, reading, writing, speaking, full_mock
    listening_band = models.FloatField(null=True, blank=True)
    reading_band = models.FloatField(null=True, blank=True)
    writing_band = models.FloatField(null=True, blank=True)
    speaking_band = models.FloatField(null=True, blank=True)
    overall_band = models.FloatField(default=0.0)
    cefr_level = models.CharField(max_length=32, default='A1')
    duration_seconds = models.PositiveIntegerField(default=0)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['user', '-created_at'])]
