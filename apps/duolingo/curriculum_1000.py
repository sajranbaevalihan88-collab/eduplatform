"""Детерминированный генератор 1000 уровней «от А до С» (A1 -> A2 -> B1 -> B2 -> C1 -> C2)."""
import hashlib
from typing import Dict, Any, List, Tuple

from .bank_english import ENGLISH_BANK
from .bank_kyrgyz import KYRGYZ_BANK
from .bank_python import PYTHON_BANK
from .guides import get_topic_guide
from .python_challenges import PYTHON_CODE_CHALLENGES
from .python_syllabus import PYTHON_A1_SYLLABUS

TOTAL_LEVELS = 1000
LEVELS_PER_MODULE = 20

STAGES = [
    {'code': 'A1', 'title': 'Начальный (A1)', 'start': 1, 'end': 160, 'color': 'emerald'},
    {'code': 'A2', 'title': 'Элементарный (A2)', 'start': 161, 'end': 330, 'color': 'teal'},
    {'code': 'B1', 'title': 'Средний (B1)', 'start': 331, 'end': 520, 'color': 'indigo'},
    {'code': 'B2', 'title': 'Выше среднего (B2)', 'start': 521, 'end': 720, 'color': 'purple'},
    {'code': 'C1', 'title': 'Продвинутый (C1)', 'start': 721, 'end': 880, 'color': 'amber'},
    {'code': 'C2', 'title': 'Мастер (C2)', 'start': 881, 'end': 1000, 'color': 'rose'},
]

CERT_MILESTONES = {160: 'A1', 330: 'A2', 520: 'B1', 720: 'B2', 880: 'C1', 1000: 'C2'}

COURSE_BANKS = {
    'english': ENGLISH_BANK,
    'kyrgyz': KYRGYZ_BANK,
    'python': PYTHON_BANK,
}


def stage_for_level(level_num: int) -> Dict[str, Any]:
    lv = max(1, min(TOTAL_LEVELS, int(level_num)))
    for st in STAGES:
        if st['start'] <= lv <= st['end']:
            return st
    return STAGES[0]


def _pick_without_replacement(items: list, pos_in_stage: int, seed_prefix: str):
    """
    Cycle-without-replacement selection:
    - Cycle 0 (first len(items) levels): ordered progression, 0 duplicates guaranteed.
    - Cycle >= 1: deterministic per-cycle permutation, 0 duplicates within each cycle.
    """
    n = len(items)
    cycle = pos_in_stage // n
    offset = pos_in_stage % n
    if cycle == 0:
        return items[offset]
    scored = [
        (hashlib.md5(f"{seed_prefix}:c{cycle}:{idx}".encode('utf-8'), usedforsecurity=False).hexdigest(), item)
        for idx, item in enumerate(items)
    ]
    scored.sort(key=lambda x: x[0])
    return scored[offset][1]


def _pick_vocab_slice(vocab: list, slot_idx: int, count: int = 4) -> list:
    """Pick non-overlapping 4-pair slices across consecutive checkpoint/pair levels."""
    n = len(vocab)
    if n <= count:
        return list(vocab)
    start = (slot_idx * count) % n
    out = []
    for i in range(count):
        out.append(vocab[(start + i) % n])
    return out


def _infer_topic_from_questions(course_slug: str, default_topic: str, questions: List[Dict[str, Any]]) -> str:
    """Ensure the level's topic title and mini-lesson guide match the actual questions on that level."""
    blob = ' '.join((q.get('prompt', '') + ' ' + q.get('explanation', '')).lower() for q in questions)
    if course_slug == 'python':
        if any(k in blob for k in ('**', '//', '%', 'степен', 'остаток', 'умножение', 'модуль')):
            return 'Арифметика (+, -, *, /, //, %)'
        if any(k in blob for k in ('input()', 'ввод', 'преобразования', 'приведения')):
            return 'Ввод input() и приведение типов'
        if any(k in blob for k in ('индекс', 'строк', 'len(', 'конкатенация', 'hello')):
            return 'Строки и конкатенация'
        if any(k in blob for k in ('type(', 'none', 'true', 'false', 'float', 'bool', 'тип данных')):
            return 'Типы int / float / str / bool'
        if 'print' in blob:
            return 'print() и вывод'
        if 'перемен' in blob or '=' in blob:
            return 'Переменные и имена'
    elif course_slug == 'english':
        if any(k in blob for k in ('артикл', 'umbrella', 'apple', 'the sun', 'an ')):
            return 'Артикли a / an / the'
        if any(k in blob for k in ('множествен', 'children', 'boxes', 'cities', 'teeth', 'women', 'men')):
            return 'Множественное число'
        if any(k in blob for k in ('do ', 'does', "don't", "doesn't", 'вопрос', 'отрицан')):
            return 'Вопросы и отрицания'
        if any(k in blob for k in ('to be', 'am / is / are', 'am ready', 'she is')):
            return 'To Be (am / is / are)'
        if any(k in blob for k in ('sister', 'brother', 'mother', 'father', 'her name', 'family')):
            return 'Местоимения и семья'
    elif course_slug == 'kyrgyz':
        if any(k in blob for k in ('сингармонизм', 'көлдө', 'шаарда', 'мектепке', 'окончание')):
            return 'Сингармонизм'
        if any(k in blob for k in ('саламат', 'байке', 'эжеке', 'рахмат', 'ыракмат', 'приветств')):
            return 'Приветствия и знакомство'
        if any(k in blob for k in ('ө', 'ү', 'ң', 'носов', 'губн')):
            return 'Ө, Ү, Ң звуки'
    return default_topic


def get_level_spec(course_slug: str, level_number: int) -> Dict[str, Any]:
    """Return deterministic title, stage, kind, xp_reward, and 3-4 unique questions for any level 1..1000."""
    lv = max(1, min(TOTAL_LEVELS, int(level_number)))
    stage = stage_for_level(lv)
    st_code = stage['code']
    pos_in_stage = lv - stage['start']
    bank = COURSE_BANKS.get(course_slug, ENGLISH_BANK)[st_code]

    topics = bank['topics']
    default_topic = topics[pos_in_stage % len(topics)]

    seed_prefix = f'{course_slug}:{st_code}'
    questions: List[Dict[str, Any]] = []

    # Пошаговая 40-уровневая программа Python A1: теория, вопросы и редактор кода на 100% согласованы!
    if course_slug == 'python' and st_code == 'A1':
        syl = PYTHON_A1_SYLLABUS[pos_in_stage % len(PYTHON_A1_SYLLABUS)]
        q_mcq = syl['mcq']
        q_fill = syl['fill']
        q_bank = syl['bank']
        ch = syl['code_task']
        questions.append({
            'id': lv * 10 + 1,
            'order': 1,
            'kind': 'mcq',
            'prompt': q_mcq[0],
            'payload': {'options': q_mcq[1]},
            'answer': {'correct': q_mcq[2]},
            'explanation': q_mcq[3],
        })
        questions.append({
            'id': lv * 10 + 2,
            'order': 2,
            'kind': 'fill_blank',
            'prompt': q_fill[0],
            'payload': {'placeholder': q_fill[3]},
            'answer': {'accepted': q_fill[1]},
            'explanation': q_fill[2],
        })
        questions.append({
            'id': lv * 10 + 3,
            'order': 3,
            'kind': 'word_bank',
            'prompt': q_bank[0],
            'payload': {'bank': q_bank[1]},
            'answer': {'tokens': q_bank[2]},
            'explanation': q_bank[3],
        })
        questions.append({
            'id': lv * 10 + 5,
            'order': 4,
            'kind': 'code_task',
            'prompt': f"[Практика #{lv}] {ch['title']}: {ch['prompt']}",
            'payload': {
                'title': ch['title'],
                'statement': ch['prompt'],
                'mode': ch['mode'],
                'function_name': ch.get('function_name', ''),
                'starter_code': ch['starter_code'],
                'solution_hint': ch['solution_hint'],
                'solution_code': ch.get('solution_code', ''),
                'visible_tests': ch['visible_tests'],
                'hidden_tests': ch['hidden_tests'],
            },
            'answer': {'requires_tests': True},
            'explanation': ch['explanation'],
        })
        topic = syl['topic']
        if lv == TOTAL_LEVELS:
            kind, title, xp_reward = 'final_exam', f'Финальный экзамен {st_code}', 100
        elif lv in CERT_MILESTONES:
            kind, title, xp_reward = 'final_exam', f'Экзамен ступени {st_code}', 75
        elif lv % 10 == 0:
            kind, title, xp_reward = 'checkpoint', f'Чекпоинт · {topic}', 40
        else:
            kind, title, xp_reward = 'lesson', topic, 25
        return {
            'level_number': lv,
            'stage': st_code,
            'stage_title': stage['title'],
            'kind': kind,
            'title': title,
            'xp_reward': xp_reward,
            'guide': syl['guide'],
            'questions': questions,
        }

    q_mcq = _pick_without_replacement(bank['mcq'], pos_in_stage, seed_prefix + ':mcq')
    questions.append({
        'id': lv * 10 + 1,
        'order': 1,
        'kind': 'mcq',
        'prompt': q_mcq[0],
        'payload': {'options': q_mcq[1], **({'tts': q_mcq[4]} if q_mcq[4] else {})},
        'answer': {'correct': q_mcq[2]},
        'explanation': q_mcq[3],
    })

    q_fill = _pick_without_replacement(bank['fill'], pos_in_stage, seed_prefix + ':fill')
    questions.append({
        'id': lv * 10 + 2,
        'order': 2,
        'kind': 'fill_blank',
        'prompt': q_fill[0],
        'payload': {'placeholder': q_fill[3], **({'tts': q_fill[4]} if q_fill[4] else {})},
        'answer': {'accepted': q_fill[1]},
        'explanation': q_fill[2],
    })

    q_bank = _pick_without_replacement(bank['bank'], pos_in_stage, seed_prefix + ':bank')
    questions.append({
        'id': lv * 10 + 3,
        'order': 3,
        'kind': 'word_bank',
        'prompt': q_bank[0],
        'payload': {'bank': q_bank[1], **({'tts': q_bank[4]} if q_bank[4] else {})},
        'answer': {'tokens': q_bank[2]},
        'explanation': q_bank[3],
    })

    if lv % 5 == 0 and len(bank['vocab']) >= 4:
        slot = (lv // 5) - 1
        chosen = _pick_vocab_slice(bank['vocab'], slot, 4)
        left = [p[0] for p in chosen]
        right = [p[1] for p in reversed(chosen)]
        questions.append({
            'id': lv * 10 + 4,
            'order': 4,
            'kind': 'match_pairs',
            'prompt': f'Соедините пары ({st_code} · набор {slot + 1}):',
            'payload': {'left': left, 'right': right},
            'answer': {'pairs': {p[0]: p[1] for p in chosen}},
            'explanation': f'Словарь ступени {st_code}.',
        })

    # Практическая задача в редакторе кода (как LeetCode) на каждом уровне Python
    if course_slug == 'python':
        ch_list = PYTHON_CODE_CHALLENGES.get(st_code) or PYTHON_CODE_CHALLENGES['A1']
        ch = ch_list[pos_in_stage % len(ch_list)]
        questions.append({
            'id': lv * 10 + 5,
            'order': len(questions) + 1,
            'kind': 'code_task',
            'prompt': f"[Практика #{lv}] {ch['title']}: {ch['prompt']}",
            'payload': {
                'title': ch['title'],
                'statement': ch['prompt'],
                'mode': ch['mode'],
                'function_name': ch.get('function_name', ''),
                'starter_code': ch['starter_code'],
                'solution_hint': ch['solution_hint'],
                'solution_code': ch.get('solution_code', ''),
                'visible_tests': ch['visible_tests'],
                'hidden_tests': ch['hidden_tests'],
            },
            'answer': {'requires_tests': True},
            'explanation': ch['explanation'],
        })
    elif course_slug in ('english', 'kyrgyz'):
        # Чередуем Listening (нечётные уровни) и Speaking (чётные уровни) на живой озвучке
        tts_phrase = q_bank[4] or q_mcq[4] or q_fill[4]
        if tts_phrase:
            if lv % 2 == 1:
                # Listening MCQ: прослушай фразу (можно 0.8x) и выбери правильный текст
                other_phrases = [item[4] for item in bank['bank'] if item[4] and item[4] != tts_phrase]
                distractors = other_phrases[:2] if len(other_phrases) >= 2 else ['—', '...']
                opts = [tts_phrase, distractors[0], distractors[1]]
                # Детерминированное перемешивание
                rot = lv % 3
                opts = opts[rot:] + opts[:rot]
                questions.append({
                    'id': lv * 10 + 5,
                    'order': len(questions) + 1,
                    'kind': 'listening_mcq',
                    'prompt': f'Прослушайте аудио и выберите услышанную фразу (Уровень {lv}):',
                    'payload': {'tts': tts_phrase, 'options': opts},
                    'answer': {'correct': tts_phrase},
                    'explanation': f'В аудио прозвучало: «{tts_phrase}».',
                })
            else:
                # Speaking: произнеси фразу в микрофон (Whisper ASR проверяет пословно)
                questions.append({
                    'id': lv * 10 + 6,
                    'order': len(questions) + 1,
                    'kind': 'speaking',
                    'prompt': f'Произнесите вслух (Уровень {lv}): «{tts_phrase}»',
                    'payload': {'target_text': tts_phrase, 'tts': tts_phrase},
                    'answer': {'target_text': tts_phrase},
                    'explanation': f'Эталонная фраза: «{tts_phrase}».',
                })

    topic = _infer_topic_from_questions(course_slug, default_topic, questions)
    if lv == TOTAL_LEVELS:
        kind = 'final_exam'
        title = f'Финальный экзамен {st_code}'
        xp_reward = 100
    elif lv in CERT_MILESTONES:
        kind = 'final_exam'
        title = f'Экзамен ступени {st_code}'
        xp_reward = 75
    elif lv % 10 == 0:
        kind = 'checkpoint'
        title = f'Чекпоинт · {topic}'
        xp_reward = 40
    else:
        kind = 'lesson'
        title = f'{topic} · шаг {((lv - 1) % 10) + 1}'
        xp_reward = 25

    guide = get_topic_guide(course_slug, st_code, topic, questions)

    return {
        'level_number': lv,
        'stage': st_code,
        'stage_title': stage['title'],
        'kind': kind,
        'title': title,
        'xp_reward': xp_reward,
        'guide': guide,
        'questions': questions,
    }


def decode_question_id(course_slug: str, question_id: int) -> Tuple[int, Dict[str, Any] | None]:
    """Decode virtual question_id = level_number * 10 + order."""
    lv = int(question_id) // 10
    if lv < 1 or lv > TOTAL_LEVELS:
        return 0, None
    spec = get_level_spec(course_slug, lv)
    for q in spec['questions']:
        if q['id'] == int(question_id):
            return lv, q
    return lv, None
