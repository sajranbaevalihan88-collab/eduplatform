from django.db import models
from django.conf import settings

class Test(models.Model):
    title = models.CharField(max_length=300)
    description = models.TextField(blank=True)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name='tests')
    subject = models.ForeignKey('catalog.Subject', on_delete=models.SET_NULL, null=True, blank=True, related_name='tests', help_text='Предмет для раздела «Предметы»')
    # Входная диагностика: один раз на ученика, результат идёт в «путь обучения»
    is_diagnostic = models.BooleanField(default=False, help_text='Тест отмечен как входная диагностика')
    diagnostic_grade = models.CharField(max_length=10, blank=True, default='', help_text='Класс, для которого диагностика: «8», «9» …')
    is_public = models.BooleanField(default=True)
    is_lesson_private = models.BooleanField(default=False, help_text="Создан внутри урока — не показывать в общей ленте")
    lesson = models.ForeignKey('lessons.Lesson', on_delete=models.SET_NULL, null=True, blank=True, related_name='tests', help_text="Урок, внутри которого создан контент. Пока урок не опубликован — видит только владелец")
    pass_score = models.PositiveIntegerField(default=50, help_text="% для прохождения")
    time_limit = models.PositiveIntegerField(default=0, help_text="минуты, 0 = без лимита")
    time_per_question = models.PositiveIntegerField(default=30, help_text="секунд на вопрос при прохождении, 0 = без лимита (антиспид-чит)")
    allow_retake = models.BooleanField(default=False, help_text='Тренировочный режим: можно пересдавать несколько раз')
    max_attempts = models.PositiveSmallIntegerField(default=1, help_text='Максимум попыток (0 = без ограничений при allow_retake=True)')
    show_explanations = models.BooleanField(default=True, help_text='Показывать правильные ответы и пояснения после сдачи')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=['is_public', '-created_at'], name='test_pub_created_idx'),
            models.Index(fields=['is_diagnostic', 'diagnostic_grade'], name='test_diag_grade_idx'),
            models.Index(fields=['is_lesson_private', 'lesson'], name='test_lesson_priv_idx'),
        ]

    def __str__(self):
        return self.title

class Question(models.Model):
    TYPE_CHOICES = [
        ('single', 'Один ответ'),
        ('multiple', 'Несколько ответов'),
        ('true_false', 'Верно/Неверно'),
    ]
    test = models.ForeignKey(Test, on_delete=models.CASCADE, related_name='questions')
    # Привязка вопроса к теме учебной программы → вклад в «карту знаний»
    topic = models.ForeignKey('school.Topic', on_delete=models.SET_NULL, null=True, blank=True, related_name='questions')
    text = models.TextField()
    type = models.CharField(max_length=20, choices=TYPE_CHOICES, default='single')
    points = models.PositiveIntegerField(default=1)
    order = models.PositiveIntegerField(default=0)
    explanation = models.TextField(blank=True)
    image_url = models.CharField(max_length=500, blank=True, default='', help_text='URL картинки к вопросу (MediaBlob / media)')

    class Meta:
        ordering = ['order']
        indexes = [
            models.Index(fields=['test', 'order'], name='question_test_ord_idx'),
        ]

    def __str__(self):
        return f"{self.test.title} - Q{self.order}"

class AnswerOption(models.Model):
    question = models.ForeignKey(Question, on_delete=models.CASCADE, related_name='options')
    text = models.CharField(max_length=500)
    is_correct = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order']
        indexes = [
            models.Index(fields=['question', 'order'], name='ansopt_q_ord_idx'),
        ]

    def __str__(self):
        return self.text

class TestAttempt(models.Model):
    test = models.ForeignKey(Test, on_delete=models.CASCADE, related_name='attempts')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name='attempts')
    attempt_number = models.PositiveSmallIntegerField(default=1)
    score = models.FloatField(default=0)
    max_score = models.FloatField(default=0)
    passed = models.BooleanField(default=False)
    violation_count = models.PositiveIntegerField(default=0, help_text='Попытки скриншота/выхода из вкладки (антиспид-чит)')
    violations = models.JSONField(default=list)  # детали нарушений: [{at, kind}]
    answers = models.JSONField(default=dict, blank=True)  # {question_id: [option_ids] or text}
    # Разбивка по темам: {topic_id: {'earned': x, 'total': y}} — для карты знаний ученика
    topic_scores = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=['test', 'user', '-created_at'], name='attempt_test_usr_dt_idx'),
            models.Index(fields=['user', '-created_at'], name='attempt_usr_dt_idx'),
            models.Index(fields=['test', '-created_at'], name='attempt_test_dt_idx'),
        ]

    def __str__(self):
        return f"Attempt {self.id} - {self.test.title} - {self.score}%"
