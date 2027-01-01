import secrets
from django.http import FileResponse, HttpResponse
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import (
    Course,
    LessonNode,
    LearnerProfile,
    NodeCompletion,
    CourseCertificate,
    CourseProgress,
    LevelProgress,
    NativeAudioClip,
)
from .engine import (
    apply_xp_and_streak,
    check_question_answer,
    compute_level_and_progress,
    is_node_unlocked,
    issue_certificate_if_eligible,
)
from .curriculum_1000 import (
    CERT_MILESTONES,
    LEVELS_PER_MODULE,
    STAGES,
    TOTAL_LEVELS,
    decode_question_id,
    get_level_spec,
)
from .seed_data import seed_all_courses
from .tts_service import TTSUnavailableError, phrase_digest, resolve_audio


def _get_profile(request) -> LearnerProfile:
    seed_all_courses()
    user = request.user
    full_name = (getattr(user, 'get_full_name', lambda: '')() or '').strip() or user.username
    profile, _ = LearnerProfile.objects.get_or_create(
        user=user,
        defaults={'name': full_name[:120]},
    )
    if full_name and profile.name in ('Ученик', ''):
        profile.name = full_name[:120]
        profile.save(update_fields=['name'])
    return profile


def _is_teacher_or_admin(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and (
            getattr(user, 'role', '') in ('teacher', 'admin')
            or user.is_staff
            or user.is_superuser
        )
    )


def _profile_payload(profile: LearnerProfile) -> dict:
    lvl, xp_in, xp_next = compute_level_and_progress(profile.total_xp)
    return {
        'name': profile.name,
        'total_xp': profile.total_xp,
        'level': lvl,
        'xp_in_level': xp_in,
        'xp_for_next': xp_next,
        'streak_days': profile.streak_days,
        'hearts': profile.hearts,
    }


def _course_description(desc: str) -> str:
    return (desc or '').replace('5 модулей, 15 уровней', f'6 ступеней (A1 → C2), {TOTAL_LEVELS} уровней')


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def profile_view(request):
    profile = _get_profile(request)
    if request.method == 'PATCH':
        name = str(request.data.get('name') or '').strip()[:120]
        if name:
            profile.name = name
            profile.save(update_fields=['name'])
    return Response(_profile_payload(profile))


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def courses_list_view(request):
    profile = _get_profile(request)
    out = []
    for c in Course.objects.all():
        done = LevelProgress.objects.filter(profile=profile, course=c).count()
        cp = CourseProgress.objects.filter(profile=profile, course=c).first()
        latest_cert = CourseCertificate.objects.filter(profile=profile, course=c).order_by('-issued_at').first()
        out.append({
            'slug': c.slug,
            'title': c.title,
            'description': _course_description(c.description),
            'icon': c.icon,
            'color': c.color,
            'total_nodes': TOTAL_LEVELS,
            'completed_nodes': done,
            'current_unlocked_level': cp.current_unlocked_level if cp else 1,
            'cert_min_score': c.cert_min_score,
            'certificate_code': latest_cert.verification_code if latest_cert else None,
        })
    return Response({'profile': _profile_payload(profile), 'courses': out})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def course_path_view(request, slug: str):
    profile = _get_profile(request)
    course = Course.objects.filter(slug=slug).first()
    if not course:
        return Response({'error': 'Курс не найден'}, status=status.HTTP_404_NOT_FOUND)

    cp, _ = CourseProgress.objects.get_or_create(profile=profile, course=course, defaults={'current_unlocked_level': 1})
    unlocked_lv = cp.current_unlocked_level

    stages_payload = [{**s, 'unlocked': unlocked_lv >= s['start']} for s in STAGES]
    req_stage = str(request.query_params.get('stage') or '').upper()
    matched_stage = next((s for s in stages_payload if s['code'] == req_stage and s['unlocked']), None)
    active_stage = matched_stage or next((s for s in stages_payload if s['start'] <= unlocked_lv <= s['end']), stages_payload[0])

    modules = []
    st_start, st_end = active_stage['start'], active_stage['end']
    m_idx = 1
    for m_start in range(st_start, st_end + 1, LEVELS_PER_MODULE):
        m_end = min(st_end, m_start + LEVELS_PER_MODULE - 1)
        modules.append({'index': m_idx, 'start': m_start, 'end': m_end, 'label': f'Модуль {m_idx} ({m_start}–{m_end})'})
        m_idx += 1

    try:
        req_mod = int(request.query_params.get('module') or 0)
    except ValueError:
        req_mod = 0
    if 1 <= req_mod <= len(modules):
        active_mod = modules[req_mod - 1]
    else:
        active_mod = next((m for m in modules if m['start'] <= unlocked_lv <= m['end']), modules[0])

    lp_map = {
        lp.level_number: lp
        for lp in LevelProgress.objects.filter(
            profile=profile, course=course, level_number__gte=active_mod['start'], level_number__lte=active_mod['end']
        )
    }
    nodes = []
    for lv in range(active_mod['start'], active_mod['end'] + 1):
        spec = get_level_spec(course.slug, lv)
        lp = lp_map.get(lv)
        nodes.append({
            'id': lv,
            'order': lv,
            'kind': spec['kind'],
            'title': spec['title'],
            'xp_reward': spec['xp_reward'],
            'unlocked': lv <= unlocked_lv,
            'completed': lp is not None,
            'best_score': lp.best_score if lp else 0,
            'stars': lp.stars if lp else 0,
            'question_count': len(spec['questions']),
        })

    total_completed = LevelProgress.objects.filter(profile=profile, course=course).count()
    certs = [
        {
            'verification_code': cert.verification_code,
            'final_score': cert.final_score,
            'level_achieved': cert.level_achieved,
            'issued_at': cert.issued_at,
        }
        for cert in CourseCertificate.objects.filter(profile=profile, course=course).order_by('-issued_at')
    ]

    return Response({
        'profile': _profile_payload(profile),
        'course': {
            'slug': course.slug,
            'title': course.title,
            'description': _course_description(course.description),
            'cert_min_score': course.cert_min_score,
            'total_levels': TOTAL_LEVELS,
            'completed_levels': total_completed,
            'current_unlocked_level': unlocked_lv,
        },
        'stages': stages_payload,
        'active_stage': active_stage,
        'modules': modules,
        'active_module': active_mod,
        'nodes': nodes,
        'certificates': certs,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def course_reset_view(request, slug: str):
    profile = _get_profile(request)
    course = Course.objects.filter(slug=slug).first()
    if not course:
        return Response({'error': 'Курс не найден'}, status=status.HTTP_404_NOT_FOUND)
    cp, _ = CourseProgress.objects.get_or_create(profile=profile, course=course, defaults={'current_unlocked_level': 1})
    cp.current_unlocked_level = 1
    cp.save(update_fields=['current_unlocked_level', 'updated_at'])
    LevelProgress.objects.filter(profile=profile, course=course).delete()
    return Response({'reset': True, 'course_slug': course.slug, 'current_unlocked_level': 1})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def level_detail_view(request, slug: str, level_num: int):
    profile = _get_profile(request)
    course = Course.objects.filter(slug=slug).first()
    if not course:
        return Response({'error': 'Курс не найден'}, status=status.HTTP_404_NOT_FOUND)
    if level_num < 1 or level_num > TOTAL_LEVELS:
        return Response({'error': 'Уровень не найден'}, status=status.HTTP_404_NOT_FOUND)

    cp, _ = CourseProgress.objects.get_or_create(profile=profile, course=course, defaults={'current_unlocked_level': 1})
    if level_num > cp.current_unlocked_level:
        return Response({'error': 'Уровень заблокирован — пройдите предыдущие или сдайте мини-тест уровня'}, status=status.HTTP_403_FORBIDDEN)

    spec = get_level_spec(course.slug, level_num)
    return Response({
        'profile': _profile_payload(profile),
        'node': {
            'id': level_num,
            'title': f"Уровень {level_num} · {spec['title']}",
            'kind': spec['kind'],
            'xp_reward': spec['xp_reward'],
            'course_slug': course.slug,
            'unit_title': spec['stage_title'],
        },
        'guide': spec.get('guide'),
        'questions': [
            {'id': q['id'], 'order': q['order'], 'kind': q['kind'], 'prompt': q['prompt'], 'payload': q['payload']}
            for q in spec['questions']
        ],
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def level_check_question_view(request, slug: str, question_id: int):
    _, q = decode_question_id(slug, question_id)
    if not q:
        return Response({'error': 'Вопрос не найден'}, status=status.HTTP_404_NOT_FOUND)
    user_ans = request.data.get('answer')
    ok = check_question_answer(q['kind'], q['answer'], user_ans, prompt=q.get('prompt', ''))
    ans = q['answer']
    correct_display = (
        ans.get('correct')
        or ans.get('target_text')
        or (' '.join(ans.get('tokens', [])) if q['kind'] == 'word_bank' else None)
        or (ans.get('accepted', [''])[0] if q['kind'] == 'fill_blank' else None)
        or (', '.join(f'{k}→{v}' for k, v in ans.get('pairs', {}).items()) if q['kind'] == 'match_pairs' else None)
        or ('Пройдите все тесты в редакторе кода' if q['kind'] == 'code_task' else '')
    )
    return Response({'is_correct': ok, 'correct_answer': correct_display, 'explanation': q['explanation']})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def level_submit_view(request, slug: str, level_num: int):
    profile = _get_profile(request)
    course = Course.objects.filter(slug=slug).first()
    if not course:
        return Response({'error': 'Курс не найден'}, status=status.HTTP_404_NOT_FOUND)
    cp, _ = CourseProgress.objects.get_or_create(profile=profile, course=course, defaults={'current_unlocked_level': 1})
    if level_num > cp.current_unlocked_level:
        return Response({'error': 'Уровень заблокирован'}, status=status.HTTP_403_FORBIDDEN)

    spec = get_level_spec(course.slug, level_num)
    questions = spec['questions']
    answers = request.data.get('answers') or {}

    correct_count = 0
    streak = 0
    max_combo = 0
    hearts = profile.hearts
    details = []
    for q in questions:
        ans = answers.get(str(q['id']), answers.get(q['id']))
        ok = check_question_answer(q['kind'], q['answer'], ans, prompt=q.get('prompt', ''))
        if ok:
            correct_count += 1
            streak += 1
            max_combo = max(max_combo, streak)
        else:
            streak = 0
            hearts = max(0, hearts - 1)
        details.append({'question_id': q['id'], 'is_correct': ok, 'explanation': q['explanation']})

    score = round((correct_count / len(questions)) * 100)
    passed = score >= (course.cert_min_score if spec['kind'] == 'final_exam' else 60)
    gained_xp = correct_count * 10 + (5 if max_combo >= 3 else 0) + (15 if score == 100 else 0)

    cert_data = None
    if passed:
        gained_xp += spec['xp_reward']
        stars = 3 if score >= 95 else (2 if score >= 75 else 1)
        lp, created = LevelProgress.objects.get_or_create(
            profile=profile, course=course, level_number=level_num,
            defaults={'best_score': score, 'stars': stars},
        )
        if not created:
            lp.best_score = max(lp.best_score, score)
            lp.stars = max(lp.stars, stars)
            lp.save(update_fields=['best_score', 'stars', 'completed_at'])
        if level_num == cp.current_unlocked_level and level_num < TOTAL_LEVELS:
            cp.current_unlocked_level = level_num + 1
            cp.save(update_fields=['current_unlocked_level', 'updated_at'])

        if level_num in CERT_MILESTONES and score >= course.cert_min_score:
            stage_code = CERT_MILESTONES[level_num]
            cert_obj = CourseCertificate.objects.filter(profile=profile, course=course, level_achieved=stage_code).first()
            if not cert_obj:
                code = f"EDU-{course.slug.upper()[:4]}-{stage_code}-{secrets.token_hex(3).upper()}"
                cert_obj = CourseCertificate.objects.create(
                    profile=profile, course=course, verification_code=code, final_score=score, level_achieved=stage_code
                )
            cert_data = {
                'verification_code': cert_obj.verification_code,
                'final_score': cert_obj.final_score,
                'level_achieved': cert_obj.level_achieved,
            }

    xp_info = apply_xp_and_streak(profile, gained_xp, hearts_left=hearts)
    return Response({
        'passed': passed,
        'score': score,
        'correct_count': correct_count,
        'total': len(questions),
        'max_combo': max_combo,
        'xp': xp_info,
        'details': details,
        'certificate': cert_data,
        'unlocked_level': cp.current_unlocked_level,
    })


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def placement_view(request, slug: str):
    profile = _get_profile(request)
    course = Course.objects.filter(slug=slug).first()
    if not course:
        return Response({'error': 'Курс не найден'}, status=status.HTTP_404_NOT_FOUND)

    sample = []
    for st in STAGES:
        spec = get_level_spec(course.slug, st['start'])
        sample.append((st, spec['questions'][0]))

    if request.method == 'GET':
        return Response({
            'profile': _profile_payload(profile),
            'course_slug': course.slug,
            'course_title': course.title,
            'questions': [
                {
                    'id': q['id'],
                    'stage': st['code'],
                    'kind': q['kind'],
                    'prompt': f"[{st['code']}] {q['prompt']}",
                    'payload': q['payload'],
                }
                for st, q in sample
            ],
        })

    answers = request.data.get('answers') or {}
    correct = 0
    highest_stage = STAGES[0]
    for st, q in sample:
        ans = answers.get(str(q['id']), answers.get(q['id']))
        if check_question_answer(q['kind'], q['answer'], ans, prompt=q.get('prompt', '')):
            correct += 1
            highest_stage = st

    target_level = highest_stage['start'] if correct > 0 else 1
    cp, _ = CourseProgress.objects.get_or_create(profile=profile, course=course, defaults={'current_unlocked_level': 1})
    if target_level > cp.current_unlocked_level:
        cp.current_unlocked_level = target_level
        cp.save(update_fields=['current_unlocked_level', 'updated_at'])

    xp_info = apply_xp_and_streak(profile, correct * 20, hearts_left=profile.hearts)
    return Response({
        'correct_count': correct,
        'total': len(sample),
        'stage_unlocked': highest_stage['code'],
        'unlocked_level': cp.current_unlocked_level,
        'unlocked_up_to_unit': highest_stage['code'],
        'xp': xp_info,
    })


@api_view(['GET'])
@permission_classes([AllowAny])
def tts_audio_view(request):
    text = str(request.query_params.get('text') or '').strip()
    lang = str(request.query_params.get('lang') or 'en').strip().lower()
    if not text:
        return Response({'error': 'Укажите параметр text'}, status=status.HTTP_400_BAD_REQUEST)
    clean_text, norm_lang, _ = phrase_digest(text, lang)
    try:
        raw_bytes, file_path, content_type = resolve_audio(text, lang=lang)
    except ValueError as exc:
        return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
    except (TTSUnavailableError, Exception) as exc:
        return Response(
            {
                'ok': False,
                'fallback': 'browser_tts',
                'lang': norm_lang,
                'text': clean_text,
                'reason': str(exc) or 'Server TTS unavailable',
            },
            status=status.HTTP_200_OK,
        )

    if raw_bytes is not None:
        resp = HttpResponse(raw_bytes, content_type=content_type)
    else:
        resp = FileResponse(open(file_path, 'rb'), content_type=content_type)
    resp['Cache-Control'] = 'no-cache'
    return resp


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def asr_check_view(request):
    from .asr_service import evaluate_speech, transcribe_and_evaluate

    audio_file = request.FILES.get('audio')
    target_text = str(request.data.get('target_text') or '').strip()
    transcript = request.data.get('transcript')
    lang = str(request.data.get('lang') or 'en').strip().lower()
    norm_lang = 'en' if lang.startswith('en') else 'ky'

    if not target_text:
        return Response({'error': 'Передайте target_text'}, status=status.HTTP_400_BAD_REQUEST)

    if transcript is not None and not audio_file:
        res = evaluate_speech(str(transcript), target_text)
        res['ok'] = True
        res['engine'] = 'browser-speech-recognition'
        return Response(res)

    if not audio_file:
        return Response({'error': 'Передайте audio или transcript и target_text'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        res = transcribe_and_evaluate(audio_file.read(), audio_file.name or 'speech.webm', norm_lang, target_text)
        return Response(res, status=status.HTTP_200_OK)
    except Exception as exc:
        return Response(
            {
                'ok': False,
                'fallback': 'browser_asr',
                'lang': norm_lang,
                'target_text': target_text,
                'reason': str(exc) or 'Server ASR unavailable',
            },
            status=status.HTTP_200_OK,
        )


@api_view(['GET'])
@permission_classes([AllowAny])
def certificate_verify_view(request, code: str):
    cert = CourseCertificate.objects.select_related('profile', 'course').filter(verification_code=code.strip()).first()
    if not cert:
        return Response({'valid': False, 'error': 'Сертификат с таким кодом не найден'}, status=status.HTTP_404_NOT_FOUND)
    return Response({
        'valid': True,
        'verification_code': cert.verification_code,
        'learner_name': cert.profile.name,
        'course_title': cert.course.title,
        'final_score': cert.final_score,
        'level_achieved': cert.level_achieved,
        'total_xp': cert.profile.total_xp,
        'issued_at': cert.issued_at,
    })


# ==================== /duo-studio (Озвучка фраз живым голосом носителя) ====================

def _collect_kyrgyz_phrases():
    from .bank_kyrgyz import KYRGYZ_BANK
    from .guides import GUIDES

    seen = set()
    ordered = []
    for g in GUIDES.get('kyrgyz', {}).values():
        for ex in g.get('examples', []):
            t = ex.get('tts')
            if t and t not in seen:
                seen.add(t)
                ordered.append({'text': t, 'translation': ex.get('translation', ''), 'stage': 'A1'})
    for st, data in KYRGYZ_BANK.items():
        for k in ('bank', 'mcq', 'fill'):
            for item in data.get(k, []):
                t = item[-1]
                if t and t not in seen:
                    seen.add(t)
                    ordered.append({'text': t, 'translation': item[3] if len(item) > 3 else '', 'stage': st})
    return ordered


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def studio_phrases_view(request):
    if not _is_teacher_or_admin(request.user):
        return Response({'error': 'Доступно только учителям и администраторам'}, status=status.HTTP_403_FORBIDDEN)
    native_hashes = set(NativeAudioClip.objects.filter(lang='ky').values_list('phrase_hash', flat=True))
    items = []
    for p in _collect_kyrgyz_phrases():
        _, _, h = phrase_digest(p['text'], 'ky')
        items.append({**p, 'hash': h, 'has_native': h in native_hashes})
    return Response({'total': len(items), 'recorded': sum(1 for x in items if x['has_native']), 'phrases': items})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def studio_upload_view(request):
    if not _is_teacher_or_admin(request.user):
        return Response({'error': 'Доступно только учителям и администраторам'}, status=status.HTTP_403_FORBIDDEN)
    audio_file = request.FILES.get('audio')
    text = str(request.data.get('text') or '').strip()
    lang = str(request.data.get('lang') or 'ky').strip().lower()
    if not audio_file or not text:
        return Response({'error': 'Передайте audio и text'}, status=status.HTTP_400_BAD_REQUEST)
    raw = audio_file.read()
    if len(raw) > 2 * 1024 * 1024:
        return Response({'error': 'Файл больше 2 МБ'}, status=status.HTTP_400_BAD_REQUEST)
    clean, norm_lang, h = phrase_digest(text, lang)
    NativeAudioClip.objects.update_or_create(
        phrase_hash=h,
        defaults={
            'lang': norm_lang,
            'phrase_text': clean,
            'content_type': audio_file.content_type or 'audio/webm',
            'audio_data': raw,
            'recorded_by': request.user,
        },
    )
    return Response({'saved': True, 'hash': h, 'text': clean})


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def studio_delete_view(request, phrase_hash: str):
    if not _is_teacher_or_admin(request.user):
        return Response({'error': 'Доступно только учителям и администраторам'}, status=status.HTTP_403_FORBIDDEN)
    NativeAudioClip.objects.filter(phrase_hash=phrase_hash).delete()
    return Response({'deleted': True, 'hash': phrase_hash})
