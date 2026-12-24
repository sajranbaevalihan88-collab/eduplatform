import secrets
from typing import Dict, Any, List, Tuple
from django.utils import timezone

from .models import Course, Unit, LessonNode, LearnerProfile, NodeCompletion, CourseCertificate


def xp_for_next_level(level: int) -> int:
    """XP required to advance from `level` to `level + 1`."""
    return max(100, int(level) * 100)


def compute_level_and_progress(total_xp: int) -> Tuple[int, int, int]:
    """Return (level, xp_into_current_level, xp_needed_for_next_level)."""
    xp = max(0, int(total_xp))
    level = 1
    while xp >= xp_for_next_level(level):
        xp -= xp_for_next_level(level)
        level += 1
    return level, xp, xp_for_next_level(level)


def _norm_ws(s: str) -> str:
    return ' '.join(str(s or '').strip().lower().split())


def check_question_answer(question_kind: str, answer_json: Dict[str, Any], user_answer: Any, prompt: str = '') -> bool:
    if question_kind in ('mcq', 'listening_mcq'):
        return str(user_answer).strip() == str(answer_json.get('correct', '')).strip()
    if question_kind == 'code_task':
        if isinstance(user_answer, dict):
            return bool(user_answer.get('passed_tests')) and bool(str(user_answer.get('code') or '').strip())
        return False
    if question_kind == 'speaking':
        if isinstance(user_answer, dict):
            return bool(user_answer.get('passed') or user_answer.get('skipped'))
        return _norm_ws(user_answer) == _norm_ws(answer_json.get('target_text', ''))
    if question_kind == 'word_bank':
        expected = [str(w).strip() for w in answer_json.get('tokens', [])]
        actual = [str(w).strip() for w in (user_answer if isinstance(user_answer, list) else [])]
        return expected == actual
    if question_kind == 'fill_blank':
        accepted = [_norm_ws(a) for a in answer_json.get('accepted', [])]
        actual = _norm_ws(user_answer)
        if actual in accepted:
            return True
        # Also accept if the learner typed the full filled template (e.g. "2 ** 3 == 8" for "...: 2 ____ 3 == 8")
        if prompt and '____' in prompt:
            tail = prompt.split(':', 1)[1].strip() if ':' in prompt else prompt.strip()
            for a in accepted:
                if actual == _norm_ws(tail.replace('____', a)) or actual == _norm_ws(prompt.replace('____', a)):
                    return True
        return False
    if question_kind == 'match_pairs':
        expected = answer_json.get('pairs', {})
        if not isinstance(user_answer, dict) or len(user_answer) != len(expected):
            return False
        return all(str(user_answer.get(k, '')).strip() == str(v).strip() for k, v in expected.items())
    return False


def ordered_course_nodes(course: Course) -> List[LessonNode]:
    nodes: List[LessonNode] = []
    for unit in course.units.order_by('order', 'id'):
        nodes.extend(list(unit.nodes.order_by('order', 'id')))
    return nodes


def is_node_unlocked(profile: LearnerProfile, course: Course, target_node: LessonNode) -> bool:
    nodes = ordered_course_nodes(course)
    if not nodes:
        return False
    if nodes[0].id == target_node.id:
        return True
    completed_ids = set(
        NodeCompletion.objects.filter(profile=profile, node__unit__course=course)
        .values_list('node_id', flat=True)
    )
    for idx, n in enumerate(nodes):
        if n.id == target_node.id:
            return nodes[idx - 1].id in completed_ids
    return False


def apply_xp_and_streak(profile: LearnerProfile, gained_xp: int, hearts_left: int = 5) -> Dict[str, Any]:
    today = timezone.localdate()
    if profile.last_active_date != today:
        if (today - profile.last_active_date).days == 1:
            profile.streak_days += 1
        elif (today - profile.last_active_date).days > 1:
            profile.streak_days = 1
        profile.last_active_date = today

    old_level = profile.level
    profile.total_xp = max(0, profile.total_xp + max(0, int(gained_xp)))
    new_level, xp_in_lvl, xp_next = compute_level_and_progress(profile.total_xp)
    profile.level = new_level
    profile.hearts = max(0, min(5, int(hearts_left)))
    profile.save()

    return {
        'gained_xp': gained_xp,
        'total_xp': profile.total_xp,
        'old_level': old_level,
        'new_level': new_level,
        'leveled_up': new_level > old_level,
        'xp_in_level': xp_in_lvl,
        'xp_for_next': xp_next,
        'streak_days': profile.streak_days,
        'hearts': profile.hearts,
    }


def issue_certificate_if_eligible(profile: LearnerProfile, course: Course, final_score: int) -> CourseCertificate | None:
    if final_score < course.cert_min_score:
        return None
    existing = CourseCertificate.objects.filter(profile=profile, course=course).first()
    if existing:
        if final_score > existing.final_score:
            existing.final_score = final_score
            existing.save(update_fields=['final_score'])
        return existing
    prefix = course.slug.upper()[:4]
    code = f"EDU-{prefix}-2026-{secrets.token_hex(3).upper()}"
    last_unit = course.units.order_by('-order').first()
    level_achieved = last_unit.level_label if last_unit else 'Certified'
    return CourseCertificate.objects.create(
        profile=profile,
        course=course,
        verification_code=code,
        final_score=final_score,
        level_achieved=level_achieved,
    )
