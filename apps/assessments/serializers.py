from urllib.parse import urlparse
from django.db.models import Max
from rest_framework import serializers
from .models import Test, Question, AnswerOption, TestAttempt


def validate_safe_image_url(value):
    """Разрешены только безопасные внутренние /api/... или /media/... или https:// URL.
    Запрещаем javascript:, data:, vbscript:, protocol-relative //, переходы .. и управляющие символы."""
    if value is None:
        return ''
    url = str(value).strip()
    if not url:
        return ''
    if len(url) > 500:
        raise serializers.ValidationError("URL картинки слишком длинный (макс. 500 символов)")
    if any(ch in url for ch in ('\r', '\n', '\t', '\x00', '\\', ' ')):
        raise serializers.ValidationError("Недопустимые символы в URL картинки")
    lower = url.lower()
    if lower.startswith(('javascript:', 'vbscript:', 'data:', 'file:', 'blob:')):
        raise serializers.ValidationError("Запрещённая схема URL для картинки")
    if url.startswith('//'):
        raise serializers.ValidationError("Запрещённый protocol-relative URL для картинки")
    if url.startswith('/api/') or url.startswith('/media/'):
        path_only = url.split('?', 1)[0].split('#', 1)[0]
        if '..' in path_only.split('/'):
            raise serializers.ValidationError("Недопустимый путь в URL картинки")
        if path_only.lower().endswith(('.svg', '.html', '.htm', '.js', '.mjs')):
            raise serializers.ValidationError("Запрещённый тип файла для картинки")
        return url
    parsed = urlparse(url)
    if parsed.scheme == 'https' and parsed.netloc:
        return url
    raise serializers.ValidationError(
        "Разрешены только безопасные URL: /api/..., /media/... или https://..."
    )


def compute_can_retake(test, attempts_used: int) -> bool:
    """Может ли пользователь сдать тест повторно."""
    if not getattr(test, 'allow_retake', False):
        return False
    max_att = int(getattr(test, 'max_attempts', 1) or 0)
    if max_att == 0:
        return True
    return attempts_used < max_att


def _user_attempts_stats(serializer, obj):
    """Возвращает (my_attempts_count, best_score) для текущего пользователя без лишних запросов."""
    req = serializer.context.get('request')
    user = req.user if req else None
    if not user or not user.is_authenticated:
        return 0, None
    cnt_ann = getattr(obj, 'my_attempts_count_ann', None)
    best_ann = getattr(obj, 'best_score_ann', None)
    if cnt_ann is not None:
        return int(cnt_ann), (float(best_ann) if best_ann is not None else None)
    qs = TestAttempt.objects.filter(test=obj, user=user)
    cnt = qs.count()
    if cnt == 0:
        return 0, None
    best = qs.aggregate(best=Max('score')).get('best')
    return cnt, (float(best) if best is not None else None)


class AnswerOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AnswerOption
        fields = ['id', 'text', 'is_correct', 'order']
        read_only_fields = ['id']


class AnswerOptionPublicSerializer(serializers.ModelSerializer):
    # для прохождения теста — строго скрываем is_correct
    class Meta:
        model = AnswerOption
        fields = ['id', 'text', 'order']
        read_only_fields = ['id']


class QuestionSerializer(serializers.ModelSerializer):
    options = AnswerOptionSerializer(many=True, required=False)

    def validate_type(self, value):
        allowed = {'single', 'multiple', 'true_false'}
        if value not in allowed:
            raise serializers.ValidationError("Текстовые вопросы отключены. Доступны: single, multiple, true_false")
        return value

    def validate_image_url(self, value):
        return validate_safe_image_url(value)

    class Meta:
        model = Question
        fields = ['id', 'text', 'type', 'topic', 'points', 'order', 'explanation', 'image_url', 'options']
        read_only_fields = ['id']

    def create(self, validated_data):
        options_data = validated_data.pop('options', [])
        question = Question.objects.create(**validated_data)
        for opt in options_data:
            AnswerOption.objects.create(question=question, **opt)
        return question

    def update(self, instance, validated_data):
        from django.db import transaction
        with transaction.atomic():
            options_data = validated_data.pop('options', None)
            for attr, val in validated_data.items():
                setattr(instance, attr, val)
            instance.save()
            if options_data is not None:
                instance.options.all().delete()
                for opt in options_data:
                    AnswerOption.objects.create(question=instance, **opt)
            return instance


class QuestionPublicSerializer(serializers.ModelSerializer):
    # для ученика до сдачи — строго скрываем explanation и is_correct в options
    options = AnswerOptionPublicSerializer(many=True, read_only=True)

    class Meta:
        model = Question
        fields = ['id', 'text', 'type', 'points', 'order', 'image_url', 'options']
        read_only_fields = ['id']


def _lesson_field():
    return serializers.PrimaryKeyRelatedField(
        queryset=__import__('apps.lessons.models', fromlist=['Lesson']).Lesson.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )


def _validate_lesson_owner(serializer, value):
    if value is None:
        return value
    req = serializer.context.get('request')
    user = req.user if req else None
    is_admin = bool(user and user.is_authenticated and (user.is_staff or getattr(user, 'role', None) == 'admin'))
    if not is_admin and (not user or not user.is_authenticated or (value.owner_id is not None and value.owner_id != user.id)):
        raise serializers.ValidationError("Можно привязать только к своему уроку")
    return value


class _UserAttemptStatsMixin(serializers.Serializer):
    my_attempts_count = serializers.SerializerMethodField()
    best_score = serializers.SerializerMethodField()
    can_retake = serializers.SerializerMethodField()

    def get_my_attempts_count(self, obj):
        cnt, _ = _user_attempts_stats(self, obj)
        return cnt

    def get_best_score(self, obj):
        _, best = _user_attempts_stats(self, obj)
        return best

    def get_can_retake(self, obj):
        cnt, _ = _user_attempts_stats(self, obj)
        return compute_can_retake(obj, cnt)


class TestSerializer(_UserAttemptStatsMixin, serializers.ModelSerializer):
    questions = QuestionSerializer(many=True, read_only=True)
    questions_count = serializers.SerializerMethodField()
    lesson = _lesson_field()
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    subject_slug = serializers.CharField(source='subject.slug', read_only=True)

    def get_questions_count(self, obj):
        ann = getattr(obj, 'questions_count_ann', None)
        if ann is not None:
            return ann
        return len(obj.questions.all())

    def validate_lesson(self, value):
        return _validate_lesson_owner(self, value)

    class Meta:
        model = Test
        fields = [
            'id', 'title', 'description', 'subject', 'subject_name', 'subject_slug',
            'is_diagnostic', 'diagnostic_grade', 'pass_score', 'time_limit', 'time_per_question',
            'allow_retake', 'max_attempts', 'show_explanations',
            'my_attempts_count', 'best_score', 'can_retake',
            'is_public', 'is_lesson_private', 'lesson', 'owner',
            'questions', 'questions_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'owner', 'my_attempts_count', 'best_score', 'can_retake']


class TestPublicSerializer(_UserAttemptStatsMixin, serializers.ModelSerializer):
    questions = QuestionPublicSerializer(many=True, read_only=True)
    questions_count = serializers.SerializerMethodField()
    lesson = _lesson_field()
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    subject_slug = serializers.CharField(source='subject.slug', read_only=True)

    def get_questions_count(self, obj):
        ann = getattr(obj, 'questions_count_ann', None)
        if ann is not None:
            return ann
        return len(obj.questions.all())

    class Meta:
        model = Test
        fields = [
            'id', 'title', 'description', 'subject', 'subject_name', 'subject_slug',
            'pass_score', 'time_limit', 'time_per_question',
            'allow_retake', 'max_attempts', 'show_explanations',
            'my_attempts_count', 'best_score', 'can_retake',
            'is_public', 'is_lesson_private', 'lesson', 'owner',
            'questions', 'questions_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'owner', 'my_attempts_count', 'best_score', 'can_retake']


class TestDetailSerializer(_UserAttemptStatsMixin, serializers.ModelSerializer):
    questions = QuestionSerializer(many=True)
    lesson = _lesson_field()

    def validate_lesson(self, value):
        return _validate_lesson_owner(self, value)

    def validate_max_attempts(self, value):
        if value < 0 or value > 100:
            raise serializers.ValidationError("Максимум попыток должен быть от 0 до 100")
        return value

    def validate(self, attrs):
        allow_retake = attrs.get(
            'allow_retake',
            self.instance.allow_retake if self.instance is not None else False,
        )
        if not allow_retake:
            attrs['max_attempts'] = 1
        return attrs

    class Meta:
        model = Test
        fields = [
            'id', 'title', 'description', 'subject', 'pass_score', 'time_limit', 'time_per_question',
            'allow_retake', 'max_attempts', 'show_explanations',
            'my_attempts_count', 'best_score', 'can_retake',
            'is_public', 'is_lesson_private', 'is_diagnostic', 'diagnostic_grade',
            'lesson', 'owner', 'questions', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'owner', 'my_attempts_count', 'best_score', 'can_retake']

    def create(self, validated_data):
        from django.db import transaction
        with transaction.atomic():
            questions_data = validated_data.pop('questions', [])
            test = Test.objects.create(**validated_data)
            for q_data in questions_data:
                opts = q_data.pop('options', [])
                q = Question.objects.create(test=test, **q_data)
                for o in opts:
                    AnswerOption.objects.create(question=q, **o)
            return test

    def update(self, instance, validated_data):
        from django.db import transaction
        with transaction.atomic():
            # вложенные вопросы: id в validated_data нет (read-only),
            # поэтому честно пересоздаём набор (старые попытки хранят свой слепок).
            questions_data = validated_data.pop('questions', None)
            for attr, val in validated_data.items():
                setattr(instance, attr, val)
            instance.save()
            if questions_data is not None:
                instance.questions.all().delete()
                for q_data in questions_data:
                    opts = q_data.pop('options', [])
                    q = Question.objects.create(test=instance, **q_data)
                    for o in opts:
                        AnswerOption.objects.create(question=q, **o)
            return instance


class TestAttemptSerializer(serializers.ModelSerializer):
    class Meta:
        model = TestAttempt
        fields = [
            'id', 'test', 'attempt_number', 'score', 'max_score', 'passed',
            'violation_count', 'violations', 'answers', 'topic_scores', 'created_at',
        ]
        read_only_fields = [
            'id', 'attempt_number', 'score', 'max_score', 'passed',
            'violation_count', 'violations', 'created_at',
        ]
