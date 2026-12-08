from rest_framework import viewsets, permissions, status, throttling
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Test, TestAttempt, Question
from .serializers import TestSerializer, TestDetailSerializer, TestAttemptSerializer, TestPublicSerializer
from apps.accounts.permissions import TeacherWriteMixin

class TestViewSet(TeacherWriteMixin, viewsets.ModelViewSet):
    teacher_extra_actions = frozenset({'generate'})
    queryset = Test.objects.select_related('lesson', 'subject').prefetch_related('questions__options', 'questions__topic').all().order_by('-created_at')
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    throttle_classes = [throttling.UserRateThrottle, throttling.AnonRateThrottle]
    
    def get_serializer_class(self):
        if self.action in ['create','update','partial_update']:
            return TestDetailSerializer
        # для list/retrieve показываем public без is_correct если не владелец/админ
        if self.action in ['list','retrieve']:
            user = self.request.user
            if user.is_authenticated and (user.is_staff or getattr(user,'role',None)=='admin'):
                return TestSerializer
            # владелец теста видит ответы (лёгкая проверка без повторного get_object())
            if self.action == 'retrieve' and user.is_authenticated:
                pk = self.kwargs.get(self.lookup_url_kwarg or self.lookup_field)
                if pk and Test.objects.filter(pk=pk, owner_id=user.id).exists():
                    return TestSerializer
            return TestPublicSerializer
        return TestSerializer

    def get_queryset(self):
        from django.db.models import Count, Q, Subquery
        qs = super().get_queryset().annotate(questions_count_ann=Count('questions', distinct=True))
        user = self.request.user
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
        is_admin = self.request.user.is_staff or getattr(self.request.user,'role',None)=='admin'
        if obj.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Только владелец может редактировать")
        elif obj.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Только владелец может редактировать")
        serializer.save()

    def perform_destroy(self, instance):
        is_admin = self.request.user.is_staff or getattr(self.request.user,'role',None)=='admin'
        if instance.owner_id is None:
            if not is_admin:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Только владелец")
        elif instance.owner_id != self.request.user.id and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Только владелец")
        instance.delete()

    @action(detail=True, methods=['post'], permission_classes=[permissions.AllowAny], throttle_classes=[throttling.AnonRateThrottle, throttling.UserRateThrottle])
    def submit(self, request, pk=None):
        from django.db import IntegrityError, transaction
        import logging
        logger = logging.getLogger(__name__)
        if request.user.is_authenticated and getattr(request.user, 'role', None) == 'parent':
            return Response({'error': 'Родительский аккаунт предназначен для наблюдения — проходить тесты может ученик.'}, status=status.HTTP_403_FORBIDDEN)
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
        # Только одна попытка для авторизованных — как просили "только один раз и всё"
        # (двойная защита: проверка + транзакция + unique на уровне приложения)
        if request.user.is_authenticated and TestAttempt.objects.filter(test=test, user=request.user).exists():
            return Response({'error':'Вы уже проходили этот тест. Повторное прохождение запрещено — только один раз.', 'already_attempted': True}, status=403)
        answers = request.data.get('answers', {})
        if not isinstance(answers, dict):
            return Response({'error':'answers должен быть объектом'}, status=400)
        # лимит размера answers
        if len(str(answers)) > 10000:
            return Response({'error':'Слишком много данных'}, status=400)
        total = 0
        earned = 0
        details = []
        topic_scores = {}
        # используем prefetched options из queryset (prefetch_related), без N+1
        questions = list(test.questions.all())
        # собрать все options одним запросом
        from .models import AnswerOption
        q_ids = [q.id for q in questions]
        opts_by_q = {}
        if q_ids:
            for opt in AnswerOption.objects.filter(question_id__in=q_ids).only('id', 'question_id', 'is_correct', 'text'):
                opts_by_q.setdefault(opt.question_id, []).append(opt)
        for q in questions:
            total += q.points
            # явная проверка ключей: ответ 0/""/[] не должен теряться через `or`
            key_str, key_int = str(q.id), q.id
            if key_str in answers:
                user_answer = answers[key_str]
            elif key_int in answers:
                user_answer = answers[key_int]
            else:
                user_answer = None
            is_correct = False
            try:
                q_opts = opts_by_q.get(q.id, [])
                if q.type == 'single':
                    correct = [o.id for o in q_opts if o.is_correct]
                    if user_answer is not None and user_answer != '':
                        if isinstance(user_answer, list) and len(user_answer) == 1:
                            user_answer = user_answer[0]
                        try:
                            is_correct = int(user_answer) in correct
                        except (TypeError, ValueError):
                            is_correct = False
                elif q.type == 'multiple':
                    correct = {o.id for o in q_opts if o.is_correct}
                    given = set()
                    if user_answer:
                        # нормализация: list | int | str (строку "1,2" парсим, а не разбиваем на символы)
                        if isinstance(user_answer, (list, tuple)):
                            raw = list(user_answer)
                        elif isinstance(user_answer, str):
                            raw = [p.strip() for p in user_answer.replace(';', ',').split(',') if p.strip() != '']
                        else:
                            raw = [user_answer]
                        try:
                            given = {int(x) for x in raw}
                        except (TypeError, ValueError):
                            given = set()
                    is_correct = given == correct and len(given) > 0
                elif q.type == 'true_false':
                    correct = [o.id for o in q_opts if o.is_correct]
                    if user_answer is not None and user_answer != '':
                        if isinstance(user_answer, list) and len(user_answer) == 1:
                            user_answer = user_answer[0]
                        try:
                            is_correct = int(user_answer) in correct
                        except (TypeError, ValueError):
                            is_correct = False
                elif q.type == 'text':
                    # legacy: текстовый тип отключён для новых вопросов,
                    # ветка оставлена чтобы старые тесты продолжали оцениваться
                    correct_opts = [o for o in q_opts if o.is_correct]
                    if correct_opts:
                        correct_texts = [o.text.strip().lower() for o in correct_opts]
                        given = str(user_answer).strip().lower() if user_answer not in (None, '') else ""
                        is_correct = given in correct_texts
                    else:
                        is_correct = bool(user_answer)
            except Exception:
                logger.exception("submit scoring failed q=%s", q.id)
                is_correct = False
            if is_correct:
                earned += q.points
            details.append({'question_id': q.id, 'correct': is_correct, 'points': q.points if is_correct else 0})
            if getattr(q, 'topic_id', None):
                rec = topic_scores.setdefault(str(q.topic_id), {'earned': 0, 'total': 0, 'title': q.topic.title if q.topic else ''})
                rec['total'] += q.points
                if is_correct:
                    rec['earned'] += q.points
        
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

        score_pct = (earned/total*100) if total else 0
        passed = score_pct >= test.pass_score
        with transaction.atomic():
            # повторная проверка внутри транзакции + DB-констрейнт против race двойного сабмита
            if request.user.is_authenticated and TestAttempt.objects.filter(test=test, user=request.user).exists():
                return Response({'error':'Вы уже проходили этот тест. Повторное прохождение запрещено — только один раз.', 'already_attempted': True}, status=403)
            try:
                with transaction.atomic():
                    attempt = TestAttempt.objects.create(
                        test=test,
                        user=request.user if request.user.is_authenticated else None,
                        score=round(score_pct,1),
                        max_score=total,
                        passed=passed,
                        violation_count=violation_count,
                        violations=clean_viols,
                        answers=answers,
                        topic_scores=topic_scores
                    )
            except IntegrityError:
                return Response({'error':'Вы уже проходили этот тест. Повторное прохождение запрещено — только один раз.', 'already_attempted': True}, status=403)
            # Класс-рум: тест назначен заданием — отметка «Сдано» происходит сразу здесь,
            # а не отдельным кликом в классе. Счётчик отдаём фронту для тоста.
            assigned_done = 0
            if request.user.is_authenticated:
                try:
                    with transaction.atomic():
                        from apps.classroom.models import Assignment, Enrollment, Submission
                        from django.db.models import Q
                        from django.utils import timezone as _tz
                        eligible_room_ids = list(
                            Enrollment.objects.filter(student=request.user)
                            .filter(Q(classroom__is_paid=False) | Q(access_granted=True))
                            .values_list('classroom_id', flat=True)
                        )
                        if eligible_room_ids:
                            eligible_assignments = Assignment.objects.filter(
                                kind='test',
                                test=test,
                                classroom_id__in=eligible_room_ids,
                            ).filter(
                                Q(assigned_to__isnull=True) | Q(assigned_to=request.user)
                            ).only('id', 'deadline', 'max_score')
                            for a in eligible_assignments:
                                late = bool(a.deadline and _tz.now() > a.deadline)
                                scaled_score = round((attempt.score / 100.0) * (a.max_score or 100), 1)
                                Submission.objects.update_or_create(
                                    assignment=a, student=request.user,
                                    defaults={'status': 'late' if late else 'submitted',
                                              'score': scaled_score, 'attempt': attempt})
                                assigned_done += 1
                except Exception:
                    logger.exception('classroom auto-submit failed for test %s', test.id)
        return Response({
            'attempt_id': attempt.id,
            'score': attempt.score,
            'earned': earned,
            'total': total,
            'passed': passed,
            'violation_count': attempt.violation_count,
            'details': details,
            'assignments_done': assigned_done
        })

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
            generate_smart_topic_words,
        )
        from .services.gemini_gen import generate_with_gemini
        from django.conf import settings as _dj
        text = request.data.get('text', '')
        lesson_id = request.data.get('lesson_id')
        if lesson_id and not text:
            try:
                from apps.lessons.models import Lesson
                lesson = Lesson.objects.get(id=int(lesson_id))
                user = request.user
                is_admin = user.is_staff or getattr(user, 'role', None) == 'admin'
                if lesson.owner_id is not None and lesson.owner_id != user.id and not is_admin:
                    # чужие уроки тоже можно использовать как источник, если они опубликованы/публичны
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
                import logging as _lg
                _lg.getLogger(__name__).exception("generate lesson load failed")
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
        # Если учитель в самом промпте написал "сделай мне вопросы по пайтону 14 вопросов",
        # приоритет отдаём числу из текста промпта!
        count = extract_requested_count(prompt, fallback=raw_count, min_val=1, max_val=40)
        try:
            api_key = getattr(_dj, 'GEMINI_API_KEY', '')
            model = getattr(_dj, 'GEMINI_MODEL', 'gemini-2.5-flash')
            questions, used = (None, None)
            if api_key:
                questions, used = generate_with_gemini((text or '')[:20000], count, api_key, model, prompt)
            if questions and len(questions) >= count:
                return Response({'questions': questions[:count], 'count': count, 'source': f'gemini:{used}'})
            # Если Gemini вернул меньше count или ключ не задан — генерируем/добираем до РОВНО count вопросов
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
            import logging as _lg2
            _lg2.getLogger(__name__).exception("generate failed")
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
        from django.conf import settings as _dj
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
        api_key = getattr(_dj, 'GEMINI_API_KEY', '')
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
            items, used = generate_text(gprompt, api_key, getattr(_dj, 'GEMINI_MODEL', ''), expect_json=True)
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
