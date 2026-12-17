import uuid
from django.db.models import Avg
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .ielts_engine import (
    IELTSListeningService,
    IELTSMockExamService,
    IELTSReadingService,
    IELTSSpeakingService,
    IELTSWritingService,
    KyrgyzTestLexisGrammarService,
    lingua_user_context,
)
from .ielts_en_engine import (
    EnglishGrammarPlacementService,
    EnglishListeningService,
    EnglishMockExamService,
    EnglishReadingService,
    EnglishSpeakingService,
    EnglishWritingService,
)
from .models import (
    LinguaDialogueLog,
    LinguaEssaySubmission,
    LinguaExamAttempt,
    LinguaLessonProgress,
    LinguaUserProfile,
)
from .phonetics_data import ESSAY_TOPICS, PHONETIC_TARGETS
from .services import (
    DialogueTrainerService,
    KyrgyzTestEssayScorer,
    LessonService,
    PhoneticsService,
)
from .vocabulary_data import VOCABULARY


def _student_name(user, override: str = "") -> str:
    val = (override or "").strip()
    if val:
        return val[:160]
    full = f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip()
    return (full or getattr(user, 'username', '') or 'Ученик')[:160]


def _get_profile(user) -> LinguaUserProfile:
    prof, _ = LinguaUserProfile.objects.get_or_create(
        user=user,
        defaults={
            'display_name': _student_name(user),
            'cefr_level': 'A1',
            'mastered_phonemes': [],
            'practice_minutes': 0,
            'vocabulary_count': len(VOCABULARY),
            'target_band': 7.0,
        },
    )
    return prof


def _safe_int(val, default: int = 0, lo: int = 0, hi: int = 86400) -> int:
    try:
        n = int(val)
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, n))


# ==================== LESSONS ====================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def lessons_list_view(request):
    lessons = LessonService.list_lessons()
    done_map = {
        p.lesson_id: {'completed': p.completed, 'score': p.score}
        for p in LinguaLessonProgress.objects.filter(user=request.user)
    }
    enriched = []
    for item in lessons:
        p = done_map.get(item['id'])
        enriched.append({
            **item,
            'completed': bool(p['completed']) if p else False,
            'best_score': p['score'] if p else None,
        })
    return Response(enriched)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def lesson_detail_view(request, lesson_id: str):
    lesson = LessonService.get_lesson(lesson_id)
    if not lesson:
        return Response({'error': 'Урок не найден'}, status=status.HTTP_404_NOT_FOUND)
    return Response(lesson)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def lesson_complete_view(request, lesson_id: str):
    answers = request.data.get('answers')
    if answers is None:
        answers = {}
    if not isinstance(answers, dict):
        return Response({'error': 'answers должен быть словарём'}, status=status.HTTP_400_BAD_REQUEST)
    clean_answers = {}
    for k, v in answers.items():
        try:
            clean_answers[str(k)] = int(v)
        except (TypeError, ValueError):
            continue
    res = LessonService.complete_lesson(lesson_id, clean_answers)
    if not res:
        return Response({'error': 'Урок не найден'}, status=status.HTTP_404_NOT_FOUND)
    prog, created = LinguaLessonProgress.objects.get_or_create(
        user=request.user,
        lesson_id=lesson_id,
        defaults={
            'score': float(res['score']),
            'correct_count': int(res['correct_count']),
            'total': int(res['total']),
            'completed': bool(res['completed']),
        },
    )
    if not created:
        prog.score = max(prog.score, float(res['score']))
        prog.correct_count = max(prog.correct_count, int(res['correct_count']))
        prog.total = int(res['total'])
        prog.completed = prog.completed or bool(res['completed'])
        prog.save(update_fields=['score', 'correct_count', 'total', 'completed', 'updated_at'])
    prof = _get_profile(request.user)
    prof.practice_minutes += 5
    prof.save(update_fields=['practice_minutes', 'updated_at'])
    return Response(res)


# ==================== PHONETICS ====================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def phonetics_targets_view(request):
    return Response(PHONETIC_TARGETS)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def phonetics_analyze_view(request):
    phoneme = str(request.data.get('phoneme') or '').strip()
    if not phoneme:
        return Response({'error': 'Укажите фонему (например: ө, ү, ң)'}, status=status.HTTP_400_BAD_REQUEST)
    raw_samples = request.data.get('audio_samples')
    samples = None
    if isinstance(raw_samples, list) and len(raw_samples) > 0:
        try:
            samples = [float(x) for x in raw_samples[:64000]]
        except (TypeError, ValueError):
            return Response({'error': 'Некорректные аудио-сэмплы'}, status=status.HTTP_400_BAD_REQUEST)
    sample_rate = _safe_int(request.data.get('sample_rate', 16000), default=16000, lo=4000, hi=96000)
    voiced_ms = request.data.get('voiced_duration_ms')
    try:
        voiced_ms_val = float(voiced_ms) if voiced_ms is not None else None
    except (TypeError, ValueError):
        voiced_ms_val = None
    result = PhoneticsService.analyze_audio(
        phoneme=phoneme,
        audio_samples=samples,
        sample_rate=sample_rate,
        voiced_duration_ms=voiced_ms_val,
    )
    prof = _get_profile(request.user)
    prof.practice_minutes += 1
    mastered = list(prof.mastered_phonemes or [])
    if float(result.get('match_score', 0)) >= 75.0 and phoneme not in mastered:
        mastered.append(phoneme)
        prof.mastered_phonemes = mastered
    prof.save(update_fields=['practice_minutes', 'mastered_phonemes', 'updated_at'])
    return Response(result)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def phonetics_spectrogram_view(request):
    phoneme = str(request.data.get('phoneme') or '').strip()
    if not phoneme:
        return Response({'error': 'Укажите фонему'}, status=status.HTTP_400_BAD_REQUEST)
    raw_samples = request.data.get('audio_samples')
    samples = None
    if isinstance(raw_samples, list) and len(raw_samples) > 0:
        try:
            samples = [float(x) for x in raw_samples[:32000]]
        except (TypeError, ValueError):
            samples = None
    sample_rate = _safe_int(request.data.get('sample_rate', 16000), default=16000, lo=4000, hi=96000)
    return Response(PhoneticsService.generate_spectrogram(phoneme, samples, sample_rate))


# ==================== VOCABULARY & DIALOGUES ====================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def vocabulary_list_view(request):
    q = str(request.query_params.get('q') or '').strip().lower()
    items = VOCABULARY
    if q:
        items = [
            w for w in items
            if q in str(w.get('ky', '')).lower()
            or q in str(w.get('ru', '')).lower()
            or q in str(w.get('en', '')).lower()
        ]
    return Response(items)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dialogue_scenarios_view(request):
    return Response(DialogueTrainerService.list_scenarios())


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dialogue_start_view(request, scenario_id: str):
    res = DialogueTrainerService.start_scenario(scenario_id)
    if not res:
        return Response({'error': 'Сценарий не найден'}, status=status.HTTP_404_NOT_FOUND)
    return Response(res)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def dialogue_step_view(request):
    scenario_id = str(request.data.get('scenario_id') or '').strip()
    user_reply = str(request.data.get('user_reply') or '').strip()
    step = _safe_int(request.data.get('step', 1), default=1, lo=1, hi=50)
    if not scenario_id or not user_reply:
        return Response({'error': 'Укажите scenario_id и текст ответа'}, status=status.HTTP_400_BAD_REQUEST)
    res = DialogueTrainerService.step_dialogue(scenario_id, user_reply[:2000], step)
    if not res:
        return Response({'error': 'Сценарий не найден'}, status=status.HTTP_404_NOT_FOUND)
    LinguaDialogueLog.objects.create(
        user=request.user,
        scenario_id=scenario_id[:64],
        step=step,
        user_reply=user_reply[:2000],
        tutor_reply_ky=str(res.get('tutor_reply_ky', ''))[:2000],
        politeness_score=float(res.get('politeness_score', 0.0)),
    )
    prof = _get_profile(request.user)
    prof.practice_minutes += 2
    prof.save(update_fields=['practice_minutes', 'updated_at'])
    return Response(res)


# ==================== ESSAY (KYRGYZTEST) ====================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def essay_topics_view(request):
    return Response(ESSAY_TOPICS)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def essay_evaluate_view(request):
    essay_text = str(request.data.get('essay_text') or '').strip()
    if not essay_text:
        return Response({'error': 'Введите текст эссе'}, status=status.HTTP_400_BAD_REQUEST)
    if len(essay_text) > 15000:
        return Response({'error': 'Текст эссе слишком длинный (макс. 15 000 символов)'}, status=status.HTTP_400_BAD_REQUEST)
    topic = str(request.data.get('topic') or ESSAY_TOPICS[0]['title_ky']).strip()[:300]
    target_level = str(request.data.get('target_level') or '').strip()[:8]
    if not target_level:
        matched_tp = next((tp for tp in ESSAY_TOPICS if tp.get('title_ky') == topic), None)
        if matched_tp:
            target_level = str(matched_tp.get('level') or '')
    sname = _student_name(request.user, request.data.get('student_name', ''))

    result = KyrgyzTestEssayScorer.evaluate_essay(essay_text, topic, sname, target_level=target_level)
    sub_uid = str(result.get('submission_id') or f"ess_{uuid.uuid4().hex[:10]}")[:40]
    LinguaEssaySubmission.objects.create(
        uid=sub_uid,
        user=request.user,
        topic=topic,
        raw_text=essay_text,
        word_count=int(result.get('word_count', 0)),
        score_content=float(result.get('score_content', 0.0)),
        score_structure=float(result.get('score_structure', 0.0)),
        score_lexicon=float(result.get('score_lexicon', 0.0)),
        score_harmony=float(result.get('score_harmony', 0.0)),
        score_syntax=float(result.get('score_syntax', 0.0)),
        total_score=float(result.get('total_score', 0.0)),
        cefr_level=str(result.get('cefr_level', 'A1'))[:32],
        harmony_errors=result.get('harmony_errors') or [],
        feedback=result.get('feedback') or [],
    )
    prof = _get_profile(request.user)
    prof.cefr_level = str(result.get('cefr_level', prof.cefr_level))[:32]
    prof.practice_minutes += 5
    prof.save(update_fields=['cefr_level', 'practice_minutes', 'updated_at'])
    return Response(result)


# ==================== PROGRESS ====================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def progress_view(request):
    prof = _get_profile(request.user)
    essays_qs = LinguaEssaySubmission.objects.filter(user=request.user)
    essays_count = essays_qs.count()
    avg_essay = essays_qs.aggregate(avg=Avg('total_score'))['avg']
    lessons_done = LinguaLessonProgress.objects.filter(user=request.user, completed=True).count()
    attempts_qs = LinguaExamAttempt.objects.filter(user=request.user)[:10]

    recent = []
    for e in essays_qs[:5]:
        recent.append({
            'type': 'essay',
            'title': e.topic,
            'score': f"{e.total_score}/25 ({e.cefr_level})",
            'created_at': e.created_at.isoformat(),
        })
    for a in attempts_qs[:5]:
        recent.append({
            'type': f'ielts_{a.mode}',
            'title': f'Кыргызтест / IELTS-KY ({a.mode})',
            'score': f'Band {a.overall_band} ({a.cefr_level})',
            'created_at': a.created_at.isoformat(),
        })
    recent.sort(key=lambda x: x['created_at'], reverse=True)

    return Response({
        'student_name': prof.display_name or _student_name(request.user),
        'cefr_level': prof.cefr_level,
        'mastered_phonemes': prof.mastered_phonemes or [],
        'essays_evaluated': essays_count,
        'average_essay_score': round(float(avg_essay), 1) if avg_essay is not None else 0.0,
        'lessons_completed': lessons_done,
        'practice_minutes': prof.practice_minutes,
        'vocabulary_volume': len(VOCABULARY),
        'target_band': prof.target_band,
        'recent_activity': recent[:10],
    })


# ==================== IELTS-KY / ENGLISH IELTS ACADEMIC ====================

def _is_en(request) -> bool:
    lang = str(request.query_params.get('lang') or request.data.get('lang') or 'ky').strip().lower()
    return lang == 'en'


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_grammar_view(request):
    if _is_en(request):
        return Response(EnglishGrammarPlacementService.get_public_test())
    return Response(KyrgyzTestLexisGrammarService.get_public_test())


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ielts_grammar_submit_view(request):
    answers = request.data.get('answers')
    if not isinstance(answers, dict):
        return Response({'error': 'answers должен быть объектом'}, status=status.HTTP_400_BAD_REQUEST)
    sname = _student_name(request.user, request.data.get('student_name', ''))
    dur = _safe_int(request.data.get('duration_seconds', 0))
    with lingua_user_context(request.user):
        if _is_en(request):
            res = EnglishGrammarPlacementService.grade(answers=answers, student_name=sname, duration_seconds=dur)
        else:
            res = KyrgyzTestLexisGrammarService.grade(answers=answers, student_name=sname, duration_seconds=dur)
    return Response(res)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_listening_view(request):
    if _is_en(request):
        return Response(EnglishListeningService.get_public_test())
    return Response(IELTSListeningService.get_public_test())


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ielts_listening_submit_view(request):
    answers = request.data.get('answers')
    if not isinstance(answers, dict):
        return Response({'error': 'answers должен быть объектом'}, status=status.HTTP_400_BAD_REQUEST)
    sname = _student_name(request.user, request.data.get('student_name', ''))
    dur = _safe_int(request.data.get('duration_seconds', 0))
    with lingua_user_context(request.user):
        if _is_en(request):
            res = EnglishListeningService.grade(answers=answers, student_name=sname, duration_seconds=dur)
        else:
            res = IELTSListeningService.grade(answers=answers, student_name=sname, duration_seconds=dur)
    return Response(res)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_reading_view(request):
    if _is_en(request):
        return Response(EnglishReadingService.get_public_test())
    return Response(IELTSReadingService.get_public_test())


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ielts_reading_submit_view(request):
    answers = request.data.get('answers')
    if not isinstance(answers, dict):
        return Response({'error': 'answers должен быть объектом'}, status=status.HTTP_400_BAD_REQUEST)
    sname = _student_name(request.user, request.data.get('student_name', ''))
    dur = _safe_int(request.data.get('duration_seconds', 0))
    with lingua_user_context(request.user):
        if _is_en(request):
            res = EnglishReadingService.grade(answers=answers, student_name=sname, duration_seconds=dur)
        else:
            res = IELTSReadingService.grade(answers=answers, student_name=sname, duration_seconds=dur)
    return Response(res)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_writing_prompts_view(request):
    if _is_en(request):
        return Response(EnglishWritingService.get_prompts())
    return Response(IELTSWritingService.get_prompts())


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ielts_writing_submit_view(request):
    en = _is_en(request)
    t1 = str(request.data.get('task1_text') or '')[:10000]
    t1_id = str(request.data.get('task1_prompt_id') or ('en_w1_energy' if en else 'w1_data'))[:64]
    t2 = str(request.data.get('task2_text') or '')[:15000]
    t2_id = str(request.data.get('task2_prompt_id') or ('en_w2_ai_edu' if en else 'w2_ai_edu'))[:64]
    sname = _student_name(request.user, request.data.get('student_name', ''))
    dur = _safe_int(request.data.get('duration_seconds', 0))
    with lingua_user_context(request.user):
        if en:
            res = EnglishWritingService.evaluate_submission(
                task1_text=t1, task1_prompt_id=t1_id, task2_text=t2, task2_prompt_id=t2_id,
                student_name=sname, duration_seconds=dur,
            )
        else:
            res = IELTSWritingService.evaluate_submission(
                task1_text=t1, task1_prompt_id=t1_id, task2_text=t2, task2_prompt_id=t2_id,
                student_name=sname, duration_seconds=dur,
            )
    return Response(res)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_speaking_view(request):
    if _is_en(request):
        return Response(EnglishSpeakingService.get_sets())
    return Response(IELTSSpeakingService.get_sets())


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ielts_speaking_submit_view(request):
    en = _is_en(request)
    set_id = str(request.data.get('set_id') or ('en_sp1' if en else 'sp_set1'))[:64]
    raw_resps = request.data.get('responses')
    if not isinstance(raw_resps, list):
        return Response({'error': 'responses должен быть списком'}, status=status.HTTP_400_BAD_REQUEST)
    clean_resps = [r for r in raw_resps if isinstance(r, dict)][:30]
    sname = _student_name(request.user, request.data.get('student_name', ''))
    dur = _safe_int(request.data.get('duration_seconds', 0))
    with lingua_user_context(request.user):
        if en:
            res = EnglishSpeakingService.evaluate(
                set_id=set_id, responses=clean_resps, student_name=sname, duration_seconds=dur,
            )
        else:
            res = IELTSSpeakingService.evaluate(
                set_id=set_id, responses=clean_resps, student_name=sname, duration_seconds=dur,
            )
    return Response(res)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ielts_mock_submit_view(request):
    en = _is_en(request)
    d = request.data
    sname = _student_name(request.user, d.get('student_name', ''))
    dur = _safe_int(d.get('duration_seconds', 0))
    with lingua_user_context(request.user):
        if en:
            res = EnglishMockExamService.submit_full_mock(
                student_name=sname,
                listening_answers=d.get('listening_answers') if isinstance(d.get('listening_answers'), dict) else {},
                reading_answers=d.get('reading_answers') if isinstance(d.get('reading_answers'), dict) else {},
                writing_task1_text=str(d.get('writing_task1_text') or '')[:10000],
                writing_task1_prompt_id=str(d.get('writing_task1_prompt_id') or 'en_w1_energy')[:64],
                writing_task2_text=str(d.get('writing_task2_text') or '')[:15000],
                writing_task2_prompt_id=str(d.get('writing_task2_prompt_id') or 'en_w2_ai_edu')[:64],
                speaking_set_id=str(d.get('speaking_set_id') or 'en_sp1')[:64],
                speaking_responses=d.get('speaking_responses') if isinstance(d.get('speaking_responses'), list) else [],
                grammar_answers=d.get('grammar_answers') if isinstance(d.get('grammar_answers'), dict) else None,
                duration_seconds=dur,
            )
        else:
            res = IELTSMockExamService.submit_full_mock(
                student_name=sname,
                listening_answers=d.get('listening_answers') if isinstance(d.get('listening_answers'), dict) else {},
                reading_answers=d.get('reading_answers') if isinstance(d.get('reading_answers'), dict) else {},
                writing_task1_text=str(d.get('writing_task1_text') or '')[:10000],
                writing_task1_prompt_id=str(d.get('writing_task1_prompt_id') or 'w1_data')[:64],
                writing_task2_text=str(d.get('writing_task2_text') or '')[:15000],
                writing_task2_prompt_id=str(d.get('writing_task2_prompt_id') or 'w2_ai_edu')[:64],
                speaking_set_id=str(d.get('speaking_set_id') or 'sp_set1')[:64],
                speaking_responses=d.get('speaking_responses') if isinstance(d.get('speaking_responses'), list) else [],
                grammar_answers=d.get('grammar_answers') if isinstance(d.get('grammar_answers'), dict) else {},
                target_level=str(d.get('target_level') or 'B1')[:8],
                duration_seconds=dur,
            )
    return Response(res)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_attempts_list_view(request):
    with lingua_user_context(request.user):
        return Response(IELTSMockExamService.list_attempts(limit=30, user=request.user))


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_attempt_detail_view(request, attempt_id: str):
    with lingua_user_context(request.user):
        att = IELTSMockExamService.get_attempt(attempt_id, user=request.user)
    if not att:
        return Response({'error': 'Попытка не найдена'}, status=status.HTTP_404_NOT_FOUND)
    return Response(att)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ielts_analytics_view(request):
    with lingua_user_context(request.user):
        return Response(IELTSMockExamService.get_analytics(user=request.user))


@api_view(['GET', 'PUT'])
@permission_classes([IsAuthenticated])
def ielts_settings_view(request):
    if request.method == 'GET':
        with lingua_user_context(request.user):
            return Response(IELTSMockExamService.get_settings(user=request.user))
    sname = _student_name(request.user, request.data.get('student_name', ''))
    try:
        tb = float(request.data.get('target_band', 7.0))
    except (TypeError, ValueError):
        return Response({'error': 'target_band должен быть числом от 1.0 до 9.0'}, status=status.HTTP_400_BAD_REQUEST)
    if tb < 1.0 or tb > 9.0:
        return Response({'error': 'target_band должен быть от 1.0 до 9.0'}, status=status.HTTP_400_BAD_REQUEST)
    with lingua_user_context(request.user):
        return Response(IELTSMockExamService.update_settings(sname, tb, user=request.user))
