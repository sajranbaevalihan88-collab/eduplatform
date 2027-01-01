import io
import logging
import os
import uuid

from django.conf import settings as dj_settings
from django.db import transaction
from django.db.models import Count, Max, Q, Subquery
from rest_framework import permissions, status, throttling, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import TeacherWriteMixin
from .models import AnswerOption, Question, Test, TestAttempt
from .serializers import (
    TestAttemptSerializer,
    TestDetailSerializer,
    TestPublicSerializer,
    TestSerializer,
    compute_can_retake,
)

logger = logging.getLogger(__name__)

_MAX_QUESTION_IMAGE_BYTES = 5 * 1024 * 1024
_ALLOWED_IMAGE_EXTS = {'.png', '.jpg', '.jpeg', '.gif', '.webp'}
_FORMAT_TO_EXT_MIME = {
    'PNG': ('.png', 'image/png'),
    'JPEG': ('.jpg', 'image/jpeg'),
    'GIF': ('.gif', 'image/gif'),
    'WEBP': ('.webp', 'image/webp'),
}


def _fetch_options_by_question(questions):
    q_ids = [q.id for q in questions]
    opts_by_q = {}
    if q_ids:
        for opt in (
            AnswerOption.objects.filter(question_id__in=q_ids)
            .only('id', 'question_id', 'is_correct', 'text', 'order')
            .order_by('order', 'id')
        ):
            opts_by_q.setdefault(opt.question_id, []).append(opt)
    return opts_by_q


def _grade_and_build_review(questions, opts_by_q, answers):
    """Оценивает ответы и формирует подробный массив review для разбора ошибок."""
    answers = answers if isinstance(answers, dict) else {}
    total = 0
    earned = 0
    details = []
    topic_scores = {}
    review = []

    for q in questions:
        total += q.points
        key_str, key_int = str(q.id), q.id
        if key_str in answers:
            user_answer = answers[key_str]
        elif key_int in answers:
            user_answer = answers[key_int]
        else:
            user_answer = None

        q_opts = opts_by_q.get(q.id, [])
        correct_option_ids = [o.id for o in q_opts if o.is_correct]
        selected_option_ids = []
        is_correct = False

        try:
            if q.type in ('single', 'true_false'):
                if user_answer is not None and user_answer != '':
                    val = user_answer[0] if isinstance(user_answer, list) and len(user_answer) == 1 else user_answer
                    try:
                        parsed_id = int(val)
                        selected_option_ids = [parsed_id]
                        is_correct = parsed_id in correct_option_ids
                    except (TypeError, ValueError):
                        selected_option_ids = []
                        is_correct = False
            elif q.type == 'multiple':
                if user_answer:
                    if isinstance(user_answer, (list, tuple)):
                        raw = list(user_answer)
                    elif isinstance(user_answer, str):
                        raw = [p.strip() for p in user_answer.replace(';', ',').split(',') if p.strip() != '']
                    else:
                        raw = [user_answer]
                    seen = set()
                    parsed_list = []
                    try:
                        for x in raw:
                            ix = int(x)
                            if ix not in seen:
                                seen.add(ix)
                                parsed_list.append(ix)
                    except (TypeError, ValueError):
                        parsed_list = []
                        seen = set()
                    selected_option_ids = parsed_list
                    is_correct = seen == set(correct_option_ids) and len(seen) > 0
            elif q.type == 'text':
                # legacy: текстовый тип отключён для новых вопросов,
                # ветка оставлена чтобы старые тесты продолжали оцениваться
                correct_opts = [o for o in q_opts if o.is_correct]
                if correct_opts:
                    correct_texts = [o.text.strip().lower() for o in correct_opts]
                    given = str(user_answer).strip().lower() if user_answer not in (None, '') else ''
                    is_correct = given in correct_texts
                else:
                    is_correct = bool(user_answer)
        except Exception:
            logger.exception("submit scoring failed q=%s", q.id)
            is_correct = False

        points_earned = q.points if is_correct else 0
        if is_correct:
            earned += q.points

        details.append({'question_id': q.id, 'correct': is_correct, 'points': points_earned})
        review.append({
            'question_id': q.id,
            'text': q.text,
            'image_url': q.image_url or '',
            'selected_option_ids': selected_option_ids,
            'correct_option_ids': correct_option_ids,
            'is_correct': is_correct,
            'explanation': q.explanation or '',
            'points_earned': points_earned,
            'max_points': q.points,
            'options': [
                {'id': o.id, 'text': o.text, 'is_correct': bool(o.is_correct)}
                for o in q_opts
            ],
        })

        if getattr(q, 'topic_id', None):
            rec = topic_scores.setdefault(
                str(q.topic_id),
                {'earned': 0, 'total': 0, 'title': q.topic.title if q.topic else ''},
            )
            rec['total'] += q.points
            if is_correct:
                rec['earned'] += q.points

    return earned, total, details, topic_scores, review


class TestViewSet(TeacherWriteMixin, viewsets.ModelViewSet):
    teacher_extra_actions = frozenset({'generate', 'clone', 'upload_image'})
    queryset = (
        Test.objects.select_related('lesson', 'subject')
        .prefetch_related('questions__options', 'questions__topic')
        .all()
        .order_by('-created_at')
    )
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    throttle_classes = [throttling.UserRateThrottle, throttling.AnonRateThrottle]

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return TestDetailSerializer
        # для list/retrieve показываем public без is_correct и explanation если не владелец/админ
        if self.action in ['list', 'retrieve']:
            user = self.request.user
            if user.is_authenticated and (user.is_staff or getattr(user, 'role', None) == 'admin'):
                return TestSerializer
            # владелец теста видит ответы (лёгкая проверка без повторного get_object())
            if self.action == 'retrieve' and user.is_authenticated:
                pk = self.kwargs.get(self.lookup_url_kwarg or self.lookup_field)
                if pk and Test.objects.filter(pk=pk, owner_id=user.id).exists():
                    return TestSerializer
            return TestPublicSerializer
        return TestSerializer

    def get_queryset(self):
        qs = super().get_queryset().annotate(questions_count_ann=Count('questions', distinct=True))
        user = self.request.user
        if user.is_authenticated:
            qs = qs.annotate(
                my_attempts_count_ann=Count('attempts', filter=Q(attempts__user=user), distinct=True),
                best_score_ann=Max('attempts__score', filter=Q(attempts__user=user)),
            )
        # гость: публичное + уроковое только из публичных опубликованных уроков (ответы скрывает сериалайзер)
        # зарегистрированный: + своё + тесты, назначенные в классы с активным доступом
        if not user.is_authenticated:
            qs = qs.filter(Q(is_public=True) | Q(is_lesson_private=True, lesson__is_published=True, lesson__is_public=True))
        elif not (user.is_staff or getattr(user, 'role', None) == 'admin'):
            from apps.classroom.models import Assignment as _Asgn, Enrollment as _Enr
            role = getattr(user, 'role', None)
            if role == 'parent':
                room_ids = _Enr.objects.filter(
                    student__child_links__parent=user
                ).filter(Q(classroom__is_paid=False) | Q(access_granted=True)).values('classroom_id')
                asgn_qs = _Asgn.objects.filter(
                    kind='test', test_id__isnull=False, classroom_id__in=Subquery(room_ids)
                ).filter(Q(assigned_to__isnull=True) | Q(assigned_to__child_links__parent=user))
            else:
                room_ids = _Enr.objects.filter(
                    student=user
                ).filter(Q(classroom__is_paid=False) | Q(access_granted=True)).values('classroom_id')
                asgn_qs = _Asgn.objects.filter(
                    kind='test', test_id__isnull=False, classroom_id__in=Subquery(room_ids)
                ).filter(Q(assigned_to__isnull=True) | Q(assigned_to=user))
            qs = qs.filter(
                Q(owner=user)
                | Q(is_public=True)
                | Q(is_lesson_private=True, lesson__is_published=True, lesson__is_public=True)
                | Q(id__in=Subquery(asgn_qs.values('test_id')))
            )
        is_pub = self.request.query_params.get('is_public')
        if is_pub is not None and is_pub != '':
            if is_pub.lower() in ('true', '1', 'yes'):
                qs = qs.filter(is_public=True)
            elif is_pub.lower() in ('false', '0', 'no'):
                qs = qs.filter(is_public=False)
        is_lesson = self.request.query_params.get('is_lesson_private')
        if is_lesson is not None and is_lesson != '':
            if is_lesson.lower() in ('true', '1', 'yes'):
                qs = qs.filter(is_lesson_private=True)
            elif is_lesson.lower() in ('false', '0', 'no'):
                qs = qs.filter(is_lesson_private=False)
        owner = self.request.query_params.get('owner')
        if owner == 'me' and user.is_authenticated:
            qs = qs.filter(owner=user)
        subject = self.request.query_params.get('subject')
        if subject:
            qs = qs.filter(subject__slug=subject)
        diag = self.request.query_params.get('diagnostic')
        if diag is not None and diag != '':
            qs = qs.filter(is_diagnostic=(diag.lower() in ('true', '1', 'yes')))
        grade = (self.request.query_params.get('grade') or '').strip()
        if grade:
            qs = qs.filter(diagnostic_grade=grade)
        return qs

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user if self.request.user.is_authenticated else None)

    def perform_update(self, serializer):
        obj = self.get_object()
        is_admin = self.request.user.is_staff or getattr(self.request.user, 'role', None) == 'admin'
        if obj.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Только владелец может редактировать")
        elif obj.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Только владелец может редактировать")
        serializer.save()

    def perform_destroy(self, instance):
        is_admin = self.request.user.is_staff or getattr(self.request.user, 'role', None) == 'admin'
        if instance.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Только владелец")
        elif instance.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Только владелец")
        instance.delete()

    @action(
        detail=True,
        methods=['post'],
        permission_classes=[permissions.AllowAny],
        throttle_classes=[throttling.AnonRateThrottle, throttling.UserRateThrottle],
    )
    def submit(self, request, pk=None):
        if request.user.is_authenticated and getattr(request.user, 'role', None) == 'parent':
            return Response(
                {'error': 'Родительский аккаунт предназначен для наблюдения — проходить тесты может ученик.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        test = self.get_object()
        # Защита от подбора ключей анонимными запросами (answer-key oracle):
        # диагностические и назначенные в классах тесты сдают ТОЛЬКО авторизованные пользователи.
        from apps.classroom.models import Assignment as _ClassroomAssignment
        is_graded_test = bool(test.is_diagnostic or _ClassroomAssignment.objects.filter(test=test).exists())
        if is_graded_test and not request.user.is_authenticated:
            return Response(
                {'error': 'Войдите в аккаунт, чтобы сдать оцениваемый или диагностический тест.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        answers = request.data.get('answers', {})
        if not isinstance(answers, dict):
            return Response({'error': 'answers должен быть объектом'}, status=400)
        # лимит размера answers
        if len(str(answers)) > 10000:
            return Response({'error': 'Слишком много данных'}, status=400)

        questions = list(test.questions.all())
        opts_by_q = _fetch_options_by_question(questions)
        earned, total, details, topic_scores, review = _grade_and_build_review(questions, opts_by_q, answers)

        # Античит ShotGuard: валидируем и сохраняем нарушения в TestAttempt
        raw_viols = request.data.get('violations')
        clean_viols = []
        if isinstance(raw_viols, list):
            for item in raw_viols[:50]:
                if isinstance(item, dict):
                    kind = str(item.get('kind') or item.get('reason') or 'violation').strip()[:80]
                    at = str(item.get('at') or '')[:40]
                    if kind:
                        clean_viols.append({'kind': kind, 'at': at})
                elif isinstance(item, str) and item.strip():
                    clean_viols.append({'kind': item.strip()[:80], 'at': ''})
        try:
            raw_vcount = int(request.data.get('violation_count') or 0)
        except (TypeError, ValueError):
            raw_vcount = 0
        violation_count = max(len(clean_viols), min(50, max(0, raw_vcount)))

        score_pct = (earned / total * 100) if total else 0
        passed = score_pct >= test.pass_score

        with transaction.atomic():
            if request.user.is_authenticated:
                # Блокируем строку теста + попытки пользователя, чтобы исключить гонку параллельных сабмитов
                Test.objects.select_for_update().filter(pk=test.pk).exists()
                existing_count = TestAttempt.objects.select_for_update().filter(test=test, user=request.user).count()
                if not test.allow_retake and existing_count >= 1:
                    return Response(
                        {
                            'error': 'Этот тест можно пройти только 1 раз (экзаменационный режим)',
                            'already_attempted': True,
                            'attempts_used': existing_count,
                            'max_attempts': 1,
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )
                if test.allow_retake and test.max_attempts > 0 and existing_count >= test.max_attempts:
                    return Response(
                        {
                            'error': f'Исчерпан лимит попыток ({test.max_attempts})',
                            'already_attempted': True,
                            'attempts_used': existing_count,
                            'max_attempts': test.max_attempts,
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )
                attempt_number = existing_count + 1
            else:
                attempt_number = 1

            attempt = TestAttempt.objects.create(
                test=test,
                user=request.user if request.user.is_authenticated else None,
                attempt_number=attempt_number,
                score=round(score_pct, 1),
                max_score=total,
                passed=passed,
                violation_count=violation_count,
                violations=clean_viols,
                answers=answers,
                topic_scores=topic_scores,
            )

            # Класс-рум: тест назначен заданием — отметка «Сдано» происходит сразу здесь,
            # а не отдельным кликом в классе. Для тренировочных пересдач сохраняем лучший результат.
            assigned_done = 0
            if request.user.is_authenticated:
                try:
                    with transaction.atomic():
                        from apps.classroom.models import Assignment, Enrollment, Submission
                        from django.utils import timezone as _tz
                        eligible_room_ids = list(
                            Enrollment.objects.filter(student=request.user)
                            .filter(Q(classroom__is_paid=False) | Q(access_granted=True))
                            .values_list('classroom_id', flat=True)
                        )
                        if eligible_room_ids:
                            eligible_assignments = (
                                Assignment.objects.filter(
                                    kind='test',
                                    test=test,
                                    classroom_id__in=eligible_room_ids,
                                )
                                .filter(Q(assigned_to__isnull=True) | Q(assigned_to=request.user))
                                .only('id', 'deadline', 'max_score')
                            )
                            for a in eligible_assignments:
                                late = bool(a.deadline and _tz.now() > a.deadline)
                                scaled_score = round((attempt.score / 100.0) * (a.max_score or 100), 1)
                                existing_sub = Submission.objects.filter(assignment=a, student=request.user).first()
                                if existing_sub is None:
                                    Submission.objects.create(
                                        assignment=a,
                                        student=request.user,
                                        status='late' if late else 'submitted',
                                        score=scaled_score,
                                        attempt=attempt,
                                    )
                                elif existing_sub.score is None or scaled_score >= existing_sub.score:
                                    existing_sub.score = scaled_score
                                    existing_sub.attempt = attempt
                                    if existing_sub.status not in ('submitted', 'late', 'graded'):
                                        existing_sub.status = 'late' if late else 'submitted'
                                    existing_sub.save(update_fields=['score', 'attempt', 'status'])
                                assigned_done += 1
                except Exception:
                    logger.exception('classroom auto-submit failed for test %s', test.id)

        attempts_used = attempt_number
        can_retake = compute_can_retake(test, attempts_used)
        is_owner_or_staff = bool(
            request.user.is_authenticated
            and (
                request.user.is_staff
                or getattr(request.user, 'role', None) == 'admin'
                or test.owner_id == request.user.id
            )
        )
        can_see_explanations = bool(test.show_explanations or is_owner_or_staff)

        resp_data = {
            'attempt_id': attempt.id,
            'attempt_number': attempt.attempt_number,
            'attempts_used': attempts_used,
            'max_attempts': test.max_attempts,
            'allow_retake': test.allow_retake,
            'can_retake': can_retake,
            'show_explanations': test.show_explanations,
            'score': attempt.score,
            'earned': earned,
            'total': total,
            'passed': passed,
            'violation_count': attempt.violation_count,
            'details': details,
            'assignments_done': assigned_done,
        }
        if can_see_explanations:
            resp_data['review'] = review
        return Response(resp_data)

    @action(
        detail=True,
        methods=['get'],
        url_path='my-attempts',
        permission_classes=[permissions.IsAuthenticated],
        throttle_classes=[throttling.UserRateThrottle],
    )
    def my_attempts(self, request, pk=None):
        """Список попыток текущего ученика по тесту + лучший результат + разбор последней попытки."""
        test = self.get_object()
        attempts = list(
            TestAttempt.objects.filter(test=test, user=request.user).order_by('-attempt_number', '-created_at', '-id')
        )
        attempts_used = len(attempts)
        best_score = max((a.score for a in attempts), default=None)
        can_retake = compute_can_retake(test, attempts_used)
        is_owner_or_staff = bool(
            request.user.is_staff
            or getattr(request.user, 'role', None) == 'admin'
            or test.owner_id == request.user.id
        )
        can_see_explanations = bool(test.show_explanations or is_owner_or_staff)

        attempts_data = [
            {
                'id': a.id,
                'attempt_number': a.attempt_number,
                'score': a.score,
                'max_score': a.max_score,
                'passed': a.passed,
                'violation_count': a.violation_count,
                'created_at': a.created_at,
            }
            for a in attempts
        ]

        last_attempt_data = None
        last_review = None
        if attempts:
            latest = attempts[0]
            questions = list(test.questions.all())
            opts_by_q = _fetch_options_by_question(questions)
            earned, total, _, _, review = _grade_and_build_review(questions, opts_by_q, latest.answers)
            last_attempt_data = {
                'id': latest.id,
                'attempt_number': latest.attempt_number,
                'score': latest.score,
                'earned': earned if total == latest.max_score else round(latest.score * latest.max_score / 100.0, 1),
                'total': latest.max_score,
                'max_score': latest.max_score,
                'passed': latest.passed,
                'violation_count': latest.violation_count,
                'created_at': latest.created_at,
            }
            if can_see_explanations:
                last_review = review

        payload = {
            'test_id': test.id,
            'allow_retake': test.allow_retake,
            'max_attempts': test.max_attempts,
            'show_explanations': test.show_explanations,
            'attempts_used': attempts_used,
            'best_score': best_score,
            'can_retake': can_retake,
            'attempts': attempts_data,
            'last_attempt': last_attempt_data,
        }
        if last_review is not None:
            payload['review'] = last_review
            payload['last_review'] = last_review
        return Response(payload)

    @action(
        detail=True,
        methods=['post'],
        url_path='clone',
        throttle_classes=[throttling.UserRateThrottle],
    )
    def clone(self, request, pk=None):
        """Копирование публичного (или своего) теста со всеми вопросами, вариантами и картинками в библиотеку учителя."""
        src = self.get_object()
        is_admin = request.user.is_staff or getattr(request.user, 'role', None) == 'admin'
        if not src.is_public and src.owner_id != request.user.id and not is_admin:
            return Response(
                {'error': 'Можно копировать только публичные или собственные тесты'},
                status=status.HTTP_403_FORBIDDEN,
            )
        custom_title = str(request.data.get('title') or '').strip() if isinstance(request.data, dict) else ''
        new_title = (custom_title or f"{src.title[:285]} (копия)")[:300]

        with transaction.atomic():
            cloned = Test.objects.create(
                title=new_title,
                description=src.description,
                owner=request.user,
                subject=src.subject,
                is_diagnostic=False,
                diagnostic_grade='',
                is_public=False,
                is_lesson_private=False,
                lesson=None,
                pass_score=src.pass_score,
                time_limit=src.time_limit,
                time_per_question=src.time_per_question,
                allow_retake=src.allow_retake,
                max_attempts=src.max_attempts,
                show_explanations=src.show_explanations,
            )
            src_questions = list(src.questions.prefetch_related('options').order_by('order', 'id'))
            for q in src_questions:
                new_q = Question.objects.create(
                    test=cloned,
                    topic=q.topic,
                    text=q.text,
                    type=q.type,
                    points=q.points,
                    order=q.order,
                    explanation=q.explanation,
                    image_url=q.image_url,
                )
                opts = list(q.options.order_by('order', 'id'))
                if opts:
                    AnswerOption.objects.bulk_create([
                        AnswerOption(
                            question=new_q,
                            text=o.text,
                            is_correct=o.is_correct,
                            order=o.order,
                        )
                        for o in opts
                    ])
        cloned = Test.objects.select_related('lesson', 'subject').prefetch_related('questions__options').get(pk=cloned.pk)
        ser = TestSerializer(cloned, context={'request': request})
        return Response(ser.data, status=status.HTTP_201_CREATED)

    @action(
        detail=False,
        methods=['post'],
        url_path='upload-image',
        parser_classes=[MultiPartParser, FormParser],
        throttle_classes=[throttling.UserRateThrottle],
    )
    def upload_image(self, request):
        """Загрузка картинки к вопросу теста (PNG/JPG/GIF/WEBP до 5 МБ, с дублированием в MediaBlob)."""
        file_obj = request.FILES.get('file') or request.FILES.get('image')
        if not file_obj:
            return Response({'error': 'Файл изображения не передан'}, status=status.HTTP_400_BAD_REQUEST)
        if file_obj.size <= 0:
            return Response({'error': 'Пустой файл'}, status=status.HTTP_400_BAD_REQUEST)
        if file_obj.size > _MAX_QUESTION_IMAGE_BYTES:
            return Response({'error': 'Размер картинки не должен превышать 5 МБ'}, status=status.HTTP_400_BAD_REQUEST)

        orig_ext = os.path.splitext(file_obj.name or '')[1].lower()
        if orig_ext not in _ALLOWED_IMAGE_EXTS:
            return Response(
                {'error': 'Разрешены только изображения PNG, JPG, GIF или WEBP'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_bytes = file_obj.read()
        if not raw_bytes or len(raw_bytes) > _MAX_QUESTION_IMAGE_BYTES:
            return Response({'error': 'Размер картинки не должен превышать 5 МБ'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            from PIL import Image
            with Image.open(io.BytesIO(raw_bytes)) as im:
                im.verify()
                fmt = (im.format or '').upper()
        except Exception:
            return Response({'error': 'Файл повреждён или не является корректным изображением'}, status=status.HTTP_400_BAD_REQUEST)

        if fmt not in _FORMAT_TO_EXT_MIME:
            return Response({'error': 'Неподдерживаемый формат изображения'}, status=status.HTTP_400_BAD_REQUEST)

        ext, mime = _FORMAT_TO_EXT_MIME[fmt]
        rel_path = f"test_images/{uuid.uuid4().hex}{ext}"

        disk_path = os.path.join(str(getattr(dj_settings, 'MEDIA_ROOT', 'media')), rel_path.replace('/', os.sep))
        try:
            os.makedirs(os.path.dirname(disk_path), exist_ok=True)
            with open(disk_path, 'wb') as fh:
                fh.write(raw_bytes)
        except Exception:
            logger.exception("failed to write test image to disk: %s", rel_path)

        from apps.content.media_views import store_media_blob
        store_media_blob(rel_path, raw_bytes)

        return Response(
            {'url': f'/media/{rel_path}', 'size': len(raw_bytes), 'mime': mime},
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated], throttle_classes=[throttling.UserRateThrottle])
    def answer(self, request, pk=None):
        """Проверка одного ответа для игр (Аркан): POST {question_id, option_id} -> {correct}.
        Защита от перебора ответов: поштучная проверка ЗАПРЕЩЕНА для тестов, которые назначены в классах
        или являются входной диагностикой (иначе ученик подбирает ключ перед сдачей задания)."""
        test = self.get_object()
        from apps.classroom.models import Assignment
        if test.is_diagnostic or Assignment.objects.filter(test=test).exists():
            return Response({'error': 'Поштучная проверка ответов недоступна для оцениваемых и диагностических тестов'}, status=status.HTTP_403_FORBIDDEN)
        try:
            qid = int(request.data.get('question_id'))
            oid = int(request.data.get('option_id'))
        except Exception:
            return Response({'error': 'question_id и option_id обязательны'}, status=400)
        try:
            q = test.questions.get(id=qid)
        except Question.DoesNotExist:
            return Response({'error': 'Вопрос не из этого теста'}, status=400)
        if q.type not in ('single', 'true_false'):
            return Response({'error': 'В игре только вопросы с вариантами'}, status=400)
        try:
            opt = q.options.get(id=oid)
        except Exception:
            return Response({'error': 'Нет такого варианта'}, status=400)
        return Response({'correct': bool(opt.is_correct)})

    @action(detail=False, methods=['post'], permission_classes=[permissions.IsAuthenticated], throttle_classes=[throttling.UserRateThrottle])
    def generate(self, request):
        """Генерация вопросов из текста урока (только учителя и администраторы, с лимитом запросов).
        POST /api/tests/generate/ {lesson_id?, text?, count?, prompt?} -> {questions:[...], source}.
        Вопросы НЕ сохраняются — учитель правит их в конструкторе и сохраняет как обычно."""
        u = request.user
        if not (u.is_staff or getattr(u, 'role', None) in ('teacher', 'admin')):
            return Response({'error': 'Генерация тестов доступна только учителям и администраторам'}, status=status.HTTP_403_FORBIDDEN)
        from .services.generator import (
            extract_requested_count,
            generate_smart_topic_questions,
        )
        from .services.gemini_gen import generate_with_gemini
        text = request.data.get('text', '')
        lesson_id = request.data.get('lesson_id')
        if lesson_id and not text:
            try:
                from apps.lessons.models import Lesson
                lesson = Lesson.objects.get(id=int(lesson_id))
                user = request.user
                is_admin = user.is_staff or getattr(user, 'role', None) == 'admin'
                if lesson.owner_id is not None and lesson.owner_id != user.id and not is_admin:
                    if not getattr(lesson, 'is_published', False):
                        return Response({'error': 'Нет доступа к уроку'}, status=403)
                parts = []
                for b in (lesson.blocks or []):
                    if isinstance(b, dict) and b.get('type') == 'text':
                        d = b.get('data') or {}
                        if d.get('title'):
                            parts.append(str(d['title']))
                        if d.get('content'):
                            parts.append(str(d['content']))
                text = '\n'.join(parts)
            except Lesson.DoesNotExist:
                return Response({'error': 'Урок не найден'}, status=404)
            except Exception:
                logger.exception("generate lesson load failed")
                return Response({'error': 'Не удалось загрузить урок'}, status=400)
        prompt = request.data.get('prompt', '')
        if not isinstance(prompt, str):
            prompt = ''
        prompt = prompt.strip()[:2000]
        has_text = isinstance(text, str) and len(text.strip()) >= 40
        has_prompt = len(prompt) >= 2
        if not has_text and not has_prompt:
            return Response({'error': 'Напиши тему или указание (например: «сделай мне вопросы по пайтону 14 вопросов») либо выбери урок'}, status=400)
        try:
            raw_count = int(request.data.get('count') or 5)
        except Exception:
            raw_count = 5
        count = extract_requested_count(prompt, fallback=raw_count, min_val=1, max_val=40)
        try:
            api_key = getattr(dj_settings, 'GEMINI_API_KEY', '')
            model = getattr(dj_settings, 'GEMINI_MODEL', 'gemini-2.5-flash')
            questions, used = (None, None)
            if api_key:
                questions, used = generate_with_gemini((text or '')[:20000], count, api_key, model, prompt)
            if questions and len(questions) >= count:
                return Response({'questions': questions[:count], 'count': count, 'source': f'gemini:{used}'})
            smart_qs = generate_smart_topic_questions(prompt=prompt, text=(text or '')[:20000], count=count)
            if questions:
                seen_t = {(q.get('text') or '').strip() for q in questions}
                for sq in smart_qs:
                    if len(questions) >= count:
                        break
                    if (sq.get('text') or '').strip() not in seen_t:
                        questions.append(sq)
                        seen_t.add((sq.get('text') or '').strip())
                return Response({'questions': questions[:count], 'count': len(questions[:count]), 'source': f'gemini:{used}'})
            if not smart_qs:
                return Response({'error': 'Не удалось сгенерировать вопросы по этой теме'}, status=400)
            return Response({'questions': smart_qs[:count], 'count': len(smart_qs[:count]), 'source': 'smart-ai'})
        except Exception:
            logger.exception("generate failed")
            return Response({'error': 'Не удалось сгенерировать вопросы, попробуй позже'}, status=500)


class AttemptViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = TestAttempt.objects.select_related('test').all().order_by('-created_at')
    serializer_class = TestAttemptSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        mine = (self.request.query_params.get('mine') or '').strip().lower() in ('1', 'true', 'yes')
        if mine or not (user.is_staff or getattr(user, 'role', None) == 'admin'):
            qs = qs.filter(user=user)
        test_id = (self.request.query_params.get('test') or '').strip()
        if test_id:
            if test_id.isdigit():
                qs = qs.filter(test_id=int(test_id))
            else:
                return qs.none()
        return qs


class WordGenView(APIView):
    """Подбор СЛОВ для игр (Найди слово / Виселица): тема -> список слов. Только для учителей.
    POST /api/ai/words/ {prompt, count} -> {words:[...], source}."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        u = request.user
        if not (u.is_staff or getattr(u, 'role', None) in ('teacher', 'admin')):
            return Response({'error': 'ИИ-генератор доступен только учителям'}, status=403)
        from .services.gemini_text import generate_text
        from .services.generator import extract_requested_count, generate_smart_topic_words
        prompt = str(request.data.get('prompt') or '').strip()[:300]
        if len(prompt) < 2:
            return Response({'error': 'Напиши тему минимум из 2 символов'}, status=400)
        try:
            raw_count = int(request.data.get('count') or 10)
        except Exception:
            raw_count = 10
        count = extract_requested_count(prompt, fallback=raw_count, min_val=3, max_val=20)
        api_key = getattr(dj_settings, 'GEMINI_API_KEY', '')
        words = []
        used = None
        if api_key:
            gprompt = (
                f"Дай РОВНО {count} отдельных коротких СЛОВ по теме: «{prompt}». "
                "Это для школьной игры «угадай слово». Правила: только реальные существительные/имена; "
                "Маленькими буквами; каждое слово отдельно; БЕЗ фраз из нескольких слов, БЕЗ знаков препинания; "
                "длина 3-12 букв; дубликаты запрещены; язык роли — как в теме (русский/кыргызский/английский). "
                "Ответ — ТОЛЬКО JSON-массив строк, без пояснений."
            )
            items, used = generate_text(gprompt, api_key, getattr(dj_settings, 'GEMINI_MODEL', ''), expect_json=True)
            import re as _re
            seen = set()
            if isinstance(items, list):
                for it in items:
                    w = _re.sub(r'[^\w\u0400-\u04FF\u0600-\u06FF\u0900-\u097F]', '', str(it)).strip().lower() if isinstance(it, str) else ''
                    if 3 <= len(w) <= 12 and w not in seen:
                        words.append(w)
                        seen.add(w)
                    if len(words) >= count:
                        break
        if len(words) < count:
            smart_words = generate_smart_topic_words(prompt, count)
            for sw in smart_words:
                if sw not in words and len(words) < count:
                    words.append(sw)
        if not words:
            return Response({'error': 'Не удалось подобрать слова — попробуй другую тему'}, status=502)
        return Response({'words': words[:count], 'count': len(words[:count]), 'source': f'gemini:{used}' if used else 'smart-ai'})
