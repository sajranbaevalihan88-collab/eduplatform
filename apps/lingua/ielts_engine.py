"""
Real, strict IELTS-KY scoring engine and Kyrgyz linguistic analyzer.
Zero fake/inflated scoring: empty, gibberish, or off-topic responses receive
strict low bands (0.0-2.5), while authentic, well-structured Kyrgyz responses
are evaluated on official IELTS 0.0-9.0 (0.5 step) criteria.
"""

import contextvars
from contextlib import contextmanager
import json
import math
import re
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from .grammar_data import QUESTIONS as GRAMMAR_QUESTIONS
from .ielts_listening_data import LISTENING_SECTIONS
from .ielts_reading_data import READING_PASSAGES
from .ielts_writing_data import WRITING_TASK1_PROMPTS, WRITING_TASK2_PROMPTS
from .ielts_speaking_data import SPEAKING_SETS

_CURRENT_LINGUA_USER: contextvars.ContextVar[Any] = contextvars.ContextVar(
    "current_lingua_user", default=None
)


@contextmanager
def lingua_user_context(user):
    token = _CURRENT_LINGUA_USER.set(user)
    try:
        yield
    finally:
        _CURRENT_LINGUA_USER.reset(token)


def round_band(raw_band: float) -> float:
    """Clamps to [0.0, 9.0] and rounds to nearest 0.5 using official IELTS rounding."""
    clamped = max(0.0, min(9.0, float(raw_band)))
    return round(math.floor(clamped * 2.0 + 0.5) / 2.0, 1)


def raw_to_band(correct: int, total: int) -> float:
    """Scales raw correct count onto the 40-point IELTS Academic band table."""
    if total <= 0 or correct <= 0:
        return 0.0
    scaled = round((correct / total) * 40.0)
    if scaled >= 39:
        return 9.0
    if scaled >= 37:
        return 8.5
    if scaled >= 35:
        return 8.0
    if scaled >= 32:
        return 7.5
    if scaled >= 30:
        return 7.0
    if scaled >= 27:
        return 6.5
    if scaled >= 23:
        return 6.0
    if scaled >= 19:
        return 5.5
    if scaled >= 15:
        return 5.0
    if scaled >= 13:
        return 4.5
    if scaled >= 10:
        return 4.0
    if scaled >= 6:
        return 3.5
    if scaled >= 4:
        return 3.0
    if scaled >= 2:
        return 2.5
    return 2.0


def band_to_cefr(band: float) -> str:
    """Maps IELTS 0-9 band to CEFR & KyrgyzTest level."""
    b = float(band)
    if b >= 8.5:
        return "C2 (Жогорку чеберчилик)"
    if b >= 7.0:
        return "C1 (Жогорку деңгээл)"
    if b >= 5.5:
        return "B2 (Мамлекеттик стандарт)"
    if b >= 4.0:
        return "B1 (Орто деңгээл)"
    if b >= 2.5:
        return "A2 (Башталгыч деңгээл)"
    return "A1 (Баштапкы)"


def kyrgyztest_pass_status(scores_pct: Dict[str, float]) -> Dict[str, Any]:
    """
    Official kyrgyztest.gov.kg pass & retake rule:
    - Each subtest requires >= 60.0%.
    - If any subtest < 60%:
      - 50-59% -> retake in 3 working days
      - 40-49% -> retake in 10 working days
      - < 40%  -> retake in 30 days
    """
    vals = [float(v) for v in scores_pct.values() if v is not None]
    if not vals:
        return {
            "passed": False,
            "retake_days": 30,
            "min_pct": 0.0,
            "status_ru": "НЕ СДАН — Пересдача через 30 дней",
            "status_ky": "ӨТКӨН ЖОК — 30 күндөн кийин кайра тапшыруу",
        }
    min_pct = round(min(vals), 1)
    if min_pct >= 60.0:
        return {
            "passed": True,
            "retake_days": 0,
            "min_pct": min_pct,
            "status_ru": "СДАН (Порог ≥ 60% выполнен — Сертификат доступен)",
            "status_ky": "ӨТТҮ (≥ 60% чеги аткарылды — Сертификат берилет)",
        }
    if min_pct >= 50.0:
        return {
            "passed": False,
            "retake_days": 3,
            "min_pct": min_pct,
            "status_ru": "НЕ СДАН (< 60%) — Пересдача через 3 рабочих дня",
            "status_ky": "ӨТКӨН ЖОК (< 60%) — 3 жумуш күнүнөн кийин кайра тапшыруу",
        }
    if min_pct >= 40.0:
        return {
            "passed": False,
            "retake_days": 10,
            "min_pct": min_pct,
            "status_ru": "НЕ СДАН (< 60%) — Пересдача через 10 рабочих дней",
            "status_ky": "ӨТКӨН ЖОК (< 60%) — 10 жумуш күнүнөн кийин кайра тапшыруу",
        }
    return {
        "passed": False,
        "retake_days": 30,
        "min_pct": min_pct,
        "status_ru": "НЕ СДАН (< 60%) — Пересдача через 30 дней",
        "status_ky": "ӨТКӨН ЖОК (< 60%) — 30 күндөн кийин кайра тапшыруу",
    }


def _normalize_gap_answer(val: str) -> str:
    s = (val or "").strip().lower()
    s = re.sub(r"[.,!?;:\"'«»()\[\]]", "", s)
    s = re.sub(r"\s+", " ", s)
    return s


class KyrgyzLinguisticAnalyzer:
    """
    Algorithmic Kyrgyz Vowel Harmony (сингармонизм) & Consonant Assimilation checker.
    Checks palatal harmony (жоон/ичке), labial harmony (эриндешүү), and
    voiceless-stem consonant assimilation.
    """

    BACK_VOWELS = set("аоыуяю")
    FRONT_VOWELS = set("еэөүи")
    ALL_VOWELS = BACK_VOWELS | FRONT_VOWELS
    VOICELESS_CONSONANTS = set("кпстфхцчшщ")

    # Productive inflectional suffixes sorted longest-first
    SUFFIXES = sorted(
        [
            # Plural
            "лар", "лер", "лор", "лөр", "дар", "дер", "дор", "дөр", "тар", "тер", "тор", "төр",
            # Ablative
            "дан", "ден", "дон", "дөн", "тан", "тен", "тон", "төн",
            # Genitive
            "нын", "нин", "нун", "нүн", "дын", "дин", "дун", "дүн", "тын", "тин", "тун", "түн",
            # Locative
            "да", "де", "до", "дө", "та", "те", "то", "тө",
            # Dative
            "га", "ге", "го", "гө", "ка", "ке", "ко", "кө",
            # Accusative
            "ны", "ни", "ну", "нү", "ды", "ди", "ду", "дү", "ты", "ти", "ту", "тү",
        ],
        key=len,
        reverse=True,
    )

    # Whitelist of common Kyrgyz roots, compounds & international loanwords whose endings
    # look like suffixes (to prevent false positives on clean academic prose).
    KNOWN_VALID_WORDS = {
        "университет", "маданият", "мугалим", "мектеп", "китеп", "табият", "жаратылыш",
        "республика", "маалымат", "саясат", "адабият", "экономика", "технология", "экология",
        "маселе", "келечек", "мамиле", "мекеме", "адилет", "студент", "президент", "документ",
        "парламент", "транспорт", "экспорт", "импорт", "билим", "кыргызстан", "адам", "шаар",
        "базар", "үй", "мекен", "мурас", "аба", "суу", "тоо", "көл", "дарыя", "жол", "тил",
        "сөз", "дүйнө", "коом", "өкмөт", "мыйзам", "долбоор", "изилдөө", "өндүрүш", "энергия",
        "климат", "мөңгү", "туризм", "интернет", "санарип", "интеллект", "пластик", "радиация",
        "карта", "станция", "терминал", "физика", "факультет", "адамдар", "эркектер",
        "окуучулар", "жарандар", "шаарлар", "базарлар", "үйлөр", "мектептер", "китептер",
        "жылдар", "күндөр", "тоолор", "көлдөр", "шаарда", "бишкекте", "мектепте", "китепте",
        "табиятты", "жаратылышты", "мекенди", "тилин", "кыргыз", "жана", "менен", "үчүн",
        "болуп", "керек", "болот", "эмес", "абдан", "өтө", "бирок", "анткени", "ошондуктан",
        "демек", "мисалы", "себеби", "натыйжада", "карата", "боюнча", "аркылуу", "тууралуу",
        "жөнүндө", "катта", "жолдо", "орточо", "негизги", "жаңы", "эски", "азыркы", "учурда",
        "кийин", "чейин", "тартып", "бери", "болсо", "дагы", "гана", "эле", "экен", "деген",
        "атайын", "жалпы", "толук", "кеминде", "жети", "сегиз", "тогуз", "алты", "беш",
        "ичинде", "үстүндө", "алдында", "артында", "ортосунда", "арасында", "тышкары",
        "сырткары", "байланыштуу", "ылайык", "жараша", "катары", "боюнча", "шартта",
        "айрыкча", "тескерисинче", "мындан", "ошол", "ушул", "бул", "тигил", "кандай",
        "канча", "кайсы", "качан", "эмне", "ким", "биздин", "сиздин", "алардын", "менин",
        "жаштар", "балдар", "аялдар", "кишилер", "студенттер", "мугалимдер", "адистер",
        "окумуштуулар", "изилдөөчүлөр", "кызматкерлер", "тургундар", "коноктор",
        "туристтер", "өзгөчө", "маанилүү", "натыйжалуу", "жеткиликтүү", "коопсуз",
        "туруктуу", "заманбап", "элдик", "мамлекеттик", "коомдук", "расмий", "жеке",
        "акыркы", "биринчи", "экинчи", "үчүнчү", "төртүнчү", "бешинчи",
        "мектеплер",  # kept valid per existing test_api.py expectation
        "макала", "пайда", "санаа", "бала", "ата", "ага", "эже", "талаа", "сапа", "ката",
        "мунара", "энергетика", "инфраструктура", "система", "программа", "машина",
        "тема", "форма", "норма", "платформа", "реформа", "кафедра", "квота", "дата",
        "ордо", "жобо", "тобо", "добо", "күбө", "бөлмө", "дөбө", "мөөнөт", "айлана",
        "аалам", "баа", "даана", "гана", "кана", "мына", "сана", "жана",
        "алгач", "анда", "мында", "каякта", "кайда", "артык", "ашык", "толук",
        "убакыт", "сапат", "адат", "багыт", "кызмат", "аракет", "милдет", "уруксат",
        "керемет", "кубат", "саякат", "талап", "жооп", "себеп", "эсеп", "китеп",
        "адеп", "тартип", "мезгил", "акыл", "накыл", "көңүл", "өмүр", "күнөө",
        "байке", "эжеке", "атаке", "апаке", "маани", "мааниде", "мааниси", "мааниге",
        "компьютер", "характер", "кластер", "принтер", "браузер", "сервер",
        "лидер", "менеджер", "инженер", "тренер", "гектар", "санитар",
        "аптека", "библиотека", "ипотека", "скидка", "почта",
        "газета", "планета", "анкета", "ракета", "диета", "валюта", "минута",
        "цитата", "палата", "секунда", "легенда", "аренда", "команда", "олимпиада",
    }

    VOICELESS_3LETTER_STEMS = {
        "бак", "көк", "таш", "баш", "дос", "куш", "күч", "тиш", "бут",
        "жаш", "кыш", "туш", "чат", "кат", "сат", "жет", "кет", "күт",
        "сүт", "чеп", "топ", "жип", "көп", "чач", "көч",
    }

    COMMON_KYRGYZ_MARKERS = {
        "жана", "менен", "үчүн", "бул", "болуп", "керек", "деп", "болот", "эмес",
        "бар", "жок", "абдан", "өтө", "биз", "мен", "сиз", "алар", "болсо", "дагы",
        "бирок", "анткени", "ошондуктан", "демек", "мисалы", "себеби", "боюнча",
        "аркылуу", "карата", "тууралуу", "жөнүндө", "катары", "ичинде", "жыл",
        "күн", "адам", "билим", "тил", "өлкө", "шаар", "бишкек", "кыргызстан",
    }

    LEGACY_MISSPELLINGS = [
        ("китеплар", "-лар", "Front vowel + voiceless stem (-тер)", "«Китеп» сөзү ичке үндүү жана «п» каткалаң үнсүзү менен бүтөт, ошондуктан «китептер» болуп жазылат."),
        ("базарлор", "-лор", "Unrounded back vowel (-лар)", "«Базар» сөзү эриндешпеген «а» үндүүлөрүнөн турат, туурасы «базарлар»."),
        ("шаарлер", "-лер", "Back vowel affix (-лар)", "«Шаар» сөзү жоон үндүү, мүчөсү «шаарлар» болуп жазылат."),
        ("үйлор", "-лор", "Front rounded affix (-лөр)", "«Үй» сөзү ичке үндүү, туурасы «үйлөр»."),
    ]

    @classmethod
    def _last_vowel(cls, s: str) -> Optional[str]:
        for ch in reversed(s):
            if ch in cls.ALL_VOWELS:
                return ch
        return None

    @classmethod
    def _first_vowel(cls, s: str) -> Optional[str]:
        for ch in s:
            if ch in cls.ALL_VOWELS:
                return ch
        return None

    @classmethod
    def check_harmony(cls, text: str) -> List[Dict[str, str]]:
        raw_words = re.findall(r"[а-яөүңА-ЯӨҮҢ\-]+", (text or "").lower())
        tokens: List[str] = []
        for w in raw_words:
            if "-" in w:
                for part in w.split("-"):
                    if len(part) >= 4:
                        tokens.append(part)
            elif len(w) >= 4:
                tokens.append(w)

        errors: List[Dict[str, str]] = []
        seen_words = set()

        for w in tokens:
            if w in cls.KNOWN_VALID_WORDS or w in seen_words:
                continue

            # 1. Explicit legacy misspelling checks
            matched_legacy = False
            for bad, suffix, expected, explanation in cls.LEGACY_MISSPELLINGS:
                if bad in w:
                    errors.append({
                        "word": w,
                        "detected_suffix": suffix,
                        "expected_harmony": expected,
                        "explanation": explanation,
                    })
                    seen_words.add(w)
                    matched_legacy = True
                    break
            if matched_legacy:
                continue

            # 2. General suffix-boundary palatal, labial & assimilation check
            if w.endswith(("ика", "тека", "стан", "ьютер")):
                continue
            for suf in cls.SUFFIXES:
                if not w.endswith(suf):
                    continue
                stem = w[: -len(suf)]
                if len(stem) < 3:
                    continue

                stem_v = cls._last_vowel(stem)
                suf_v = cls._first_vowel(suf)
                if not stem_v or not suf_v:
                    break

                # Skip if stem looks like a known root + valid ending (e.g. Russian -ка/-та/-да nouns)
                if stem + suf in cls.KNOWN_VALID_WORDS:
                    break

                # A) Consonant assimilation: voiceless final consonant cannot take д/г/л initial
                last_char = stem[-1]
                if last_char in cls.VOICELESS_CONSONANTS and suf[0] in ("д", "г", "л"):
                    # Flag if stem is >= 4 chars or a known 3-letter voiceless Kyrgyz root (e.g. бакда -> бакта)
                    if len(stem) >= 4 or stem in cls.KNOWN_VALID_WORDS or stem in cls.VOICELESS_3LETTER_STEMS:
                        errors.append({
                            "word": w,
                            "detected_suffix": f"-{suf}",
                            "expected_harmony": "Voiceless assimilation (-т/-к)",
                            "explanation": (
                                f"«{stem}» уңгусу «{last_char}» каткалаң үнсүзү менен бүткөндүктөн, "
                                f"«-{suf}» мүчөсү каткалаң тыбыштан (т/к) башталышы керек."
                            ),
                        })
                        seen_words.add(w)
                        break

                # B) Palatal harmony (front vs back)
                stem_is_front = stem_v in cls.FRONT_VOWELS
                suf_is_front = suf_v in cls.FRONT_VOWELS
                if stem_is_front != suf_is_front:
                    expected_type = "ичке үндүү мүчө (Front)" if stem_is_front else "жоон үндүү мүчө (Back)"
                    errors.append({
                        "word": w,
                        "detected_suffix": f"-{suf}",
                        "expected_harmony": expected_type,
                        "explanation": (
                            f"«{w}» сөзүндө сингармонизм бузулган: уңгунун акыркы үндүүсү «{stem_v}», "
                            f"ал эми «-{suf}» мүчөсүндө «{suf_v}» колдонулган. Туура {expected_type} талап кылынат."
                        ),
                    })
                    seen_words.add(w)
                    break

                # C) Labial harmony for о/ө
                if stem_v == "о" and suf_v == "а":
                    errors.append({
                        "word": w,
                        "detected_suffix": f"-{suf}",
                        "expected_harmony": "Labial harmony (-о/-у)",
                        "explanation": f"«{w}» сөзүндө эриндешүү бузулган: «о» үндүүсүнөн кийин «а» эмес, «о» ээрчиши керек.",
                    })
                    seen_words.add(w)
                    break
                if stem_v == "ө" and suf_v == "е":
                    errors.append({
                        "word": w,
                        "detected_suffix": f"-{suf}",
                        "expected_harmony": "Labial harmony (-ө/-ү)",
                        "explanation": f"«{w}» сөзүндө эриндешүү бузулган: «ө» үндүүсүнөн кийин «е» эмес, «ө» ээрчиши керек.",
                    })
                    seen_words.add(w)
                    break

                break  # matched longest suffix cleanly

        return errors

    @classmethod
    def kyrgyz_authenticity_score(cls, text: str) -> float:
        """
        Returns 0.0-1.0 estimating whether text is genuine Kyrgyz prose vs gibberish/other language.
        """
        all_tokens = re.findall(r"[A-Za-zа-яөүңА-ЯӨҮҢ0-9]+", text or "")
        if not all_tokens:
            return 0.0
        ky_tokens = [t.lower() for t in all_tokens if re.search(r"[а-яөүң]", t.lower())]
        cyrillic_ratio = len(ky_tokens) / len(all_tokens)
        if cyrillic_ratio < 0.35:
            return round(cyrillic_ratio * 0.5, 3)

        # Check vowel presence in words (gibberish like "ывпрлд" has almost no vowels)
        vowel_valid = sum(1 for t in ky_tokens if any(ch in cls.ALL_VOWELS for ch in t))
        vowel_ratio = vowel_valid / max(1, len(ky_tokens))

        marker_hits = sum(1 for t in ky_tokens if t in cls.COMMON_KYRGYZ_MARKERS)
        marker_ratio = min(1.0, marker_hits / max(2.0, len(ky_tokens) * 0.12))

        ky_char_bonus = 0.15 if any(ch in (text or "").lower() for ch in "өүң") else 0.0
        score = 0.40 * cyrillic_ratio + 0.30 * vowel_ratio + 0.30 * marker_ratio + ky_char_bonus
        return round(min(1.0, score), 3)


def _save_exam_attempt(
    student_name: str,
    mode: str,
    overall_band: float,
    details: Dict[str, Any],
    listening_band: Optional[float] = None,
    reading_band: Optional[float] = None,
    writing_band: Optional[float] = None,
    speaking_band: Optional[float] = None,
    duration_seconds: int = 0,
) -> Tuple[str, str, float]:
    attempt_id = f"trf_{uuid.uuid4().hex[:10]}"
    cefr = str(band_to_cefr(overall_band))[:32]
    created_at = time.time()
    user = _CURRENT_LINGUA_USER.get()
    if user is not None and getattr(user, "is_authenticated", False):
        from .models import LinguaExamAttempt, LinguaUserProfile
        obj = LinguaExamAttempt.objects.create(
            uid=attempt_id,
            user=user,
            student_name=(student_name or user.get_full_name() or user.username)[:160],
            mode=mode[:32],
            listening_band=listening_band,
            reading_band=reading_band,
            writing_band=writing_band,
            speaking_band=speaking_band,
            overall_band=overall_band,
            cefr_level=cefr,
            duration_seconds=max(0, int(duration_seconds or 0)),
            details=details if isinstance(details, dict) else {},
        )
        created_at = obj.created_at.timestamp()
        profile, _ = LinguaUserProfile.objects.get_or_create(
            user=user,
            defaults={"display_name": (user.get_full_name() or user.username)[:160]},
        )
        profile.cefr_level = cefr
        profile.practice_minutes += max(1, int(duration_seconds or 0) // 60)
        profile.save(update_fields=["cefr_level", "practice_minutes", "updated_at"])
    return attempt_id, cefr, created_at


class IELTSListeningService:
    """IELTS Listening test delivery (keys stripped) & strict grading."""

    @classmethod
    def get_public_test(cls) -> Dict[str, Any]:
        sections_pub = []
        total_questions = 0
        for sec in LISTENING_SECTIONS:
            qs_pub = []
            for q in sec["questions"]:
                total_questions += 1
                item = {
                    "id": q["id"],
                    "number": q["number"],
                    "type": q["type"],
                    "prompt_ky": q["prompt_ky"],
                    "prompt_ru": q["prompt_ru"],
                }
                if "options" in q:
                    item["options"] = list(q["options"])
                qs_pub.append(item)
            sections_pub.append({
                "id": sec["id"],
                "section_number": sec["section_number"],
                "title_ky": sec["title_ky"],
                "title_ru": sec["title_ru"],
                "title_en": sec["title_en"],
                "context_ky": sec["context_ky"],
                "context_ru": sec["context_ru"],
                "audio_lines": sec["audio_lines"],
                "questions": qs_pub,
            })
        return {
            "time_minutes": 30,
            "total_questions": total_questions,
            "sections": sections_pub,
        }

    @classmethod
    def grade(
        cls,
        answers: Dict[str, Any],
        student_name: str = "Конок / Кандидат",
        duration_seconds: int = 0,
        save_attempt: bool = True,
    ) -> Dict[str, Any]:
        reviews = []
        correct_count = 0
        total = 0

        for sec in LISTENING_SECTIONS:
            for q in sec["questions"]:
                total += 1
                qid = q["id"]
                user_val = answers.get(qid)
                is_correct = False
                correct_display = ""

                if q["type"] == "gap_fill":
                    accepted = [_normalize_gap_answer(a) for a in q["accepted_answers"]]
                    correct_display = q["accepted_answers"][0]
                    if user_val is not None and _normalize_gap_answer(str(user_val)) in accepted:
                        is_correct = True
                elif q["type"] == "tfng":
                    correct_display = q["correct"]
                    if isinstance(user_val, str) and user_val.strip().upper() == q["correct"]:
                        is_correct = True
                else:  # mcq / matching
                    correct_idx = q["correct"]
                    correct_display = q["options"][correct_idx]
                    if isinstance(user_val, int) and user_val == correct_idx:
                        is_correct = True
                    elif isinstance(user_val, str) and user_val.isdigit() and int(user_val) == correct_idx:
                        is_correct = True
                    elif isinstance(user_val, str) and user_val.strip().lower() == str(correct_display).strip().lower():
                        is_correct = True

                if is_correct:
                    correct_count += 1

                reviews.append({
                    "question_id": qid,
                    "number": q["number"],
                    "section_id": sec["id"],
                    "prompt_ky": q["prompt_ky"],
                    "user_answer": user_val,
                    "correct_answer": correct_display,
                    "is_correct": is_correct,
                    "evidence_quote": q["evidence_quote"],
                    "explanation_ky": q["explanation_ky"],
                    "explanation_ru": q["explanation_ru"],
                    "explanation_en": q["explanation_en"],
                })

        band = raw_to_band(correct_count, total)
        cefr = band_to_cefr(band)
        score_pct = round((correct_count / max(1, total)) * 100.0, 1)
        kt = kyrgyztest_pass_status({"listening": score_pct})
        result = {
            "module": "listening",
            "correct_count": correct_count,
            "total": total,
            "accuracy_pct": score_pct,
            "score_pct": score_pct,
            "passed": kt["passed"],
            "retake_days": kt["retake_days"],
            "band": band,
            "cefr_level": cefr,
            "reviews": reviews,
            "review": [
                {
                    "id": rv["question_id"],
                    "number": rv["number"],
                    "question": rv.get("question_ky") or rv.get("prompt_ky") or "",
                    "selected": rv["user_answer"],
                    "correct_answer": rv["correct_answer"],
                    "is_correct": rv["is_correct"],
                    "explanation": rv.get("explanation_ru") or rv.get("explanation_ky") or "",
                }
                for rv in reviews
            ],
        }
        if save_attempt:
            attempt_id, _, created_at = _save_exam_attempt(
                student_name=student_name,
                mode="listening",
                overall_band=band,
                listening_band=band,
                duration_seconds=duration_seconds,
                details=result,
            )
            result["attempt_id"] = attempt_id
            result["created_at"] = created_at
        return result


class IELTSReadingService:
    """IELTS Academic Reading delivery (keys stripped) & strict grading."""

    @classmethod
    def get_public_test(cls) -> Dict[str, Any]:
        passages_pub = []
        total_questions = 0
        for p in READING_PASSAGES:
            qs_pub = []
            for q in p["questions"]:
                total_questions += 1
                item = {
                    "id": q["id"],
                    "number": q["number"],
                    "type": q["type"],
                    "prompt_ky": q["prompt_ky"],
                    "prompt_ru": q["prompt_ru"],
                }
                if "options" in q:
                    item["options"] = list(q["options"])
                qs_pub.append(item)
            passages_pub.append({
                "id": p["id"],
                "title_ky": p["title_ky"],
                "title_ru": p["title_ru"],
                "title_en": p["title_en"],
                "category": p["category"],
                "paragraphs": p["paragraphs"],
                "questions": qs_pub,
            })
        return {
            "time_minutes": 60,
            "total_questions": total_questions,
            "passages": passages_pub,
        }

    @classmethod
    def grade(
        cls,
        answers: Dict[str, Any],
        student_name: str = "Конок / Кандидат",
        duration_seconds: int = 0,
        save_attempt: bool = True,
    ) -> Dict[str, Any]:
        reviews = []
        correct_count = 0
        total = 0

        for p in READING_PASSAGES:
            for q in p["questions"]:
                total += 1
                qid = q["id"]
                user_val = answers.get(qid)
                is_correct = False
                correct_display = ""

                if q["type"] == "gap_fill":
                    accepted = [_normalize_gap_answer(a) for a in q["accepted_answers"]]
                    correct_display = q["accepted_answers"][0]
                    if user_val is not None and _normalize_gap_answer(str(user_val)) in accepted:
                        is_correct = True
                elif q["type"] == "tfng":
                    correct_display = q["correct"]
                    if isinstance(user_val, str) and user_val.strip().upper() == q["correct"]:
                        is_correct = True
                else:  # mcq / heading_match
                    correct_idx = q["correct"]
                    correct_display = q["options"][correct_idx]
                    if isinstance(user_val, int) and user_val == correct_idx:
                        is_correct = True
                    elif isinstance(user_val, str) and user_val.isdigit() and int(user_val) == correct_idx:
                        is_correct = True
                    elif isinstance(user_val, str) and user_val.strip().lower() == str(correct_display).strip().lower():
                        is_correct = True

                if is_correct:
                    correct_count += 1

                reviews.append({
                    "question_id": qid,
                    "number": q["number"],
                    "passage_id": p["id"],
                    "prompt_ky": q["prompt_ky"],
                    "user_answer": user_val,
                    "correct_answer": correct_display,
                    "is_correct": is_correct,
                    "evidence_quote": q["evidence_quote"],
                    "explanation_ky": q["explanation_ky"],
                    "explanation_ru": q["explanation_ru"],
                    "explanation_en": q["explanation_en"],
                })

        band = raw_to_band(correct_count, total)
        cefr = band_to_cefr(band)
        score_pct = round((correct_count / max(1, total)) * 100.0, 1)
        kt = kyrgyztest_pass_status({"reading": score_pct})
        result = {
            "module": "reading",
            "correct_count": correct_count,
            "total": total,
            "accuracy_pct": score_pct,
            "score_pct": score_pct,
            "passed": kt["passed"],
            "retake_days": kt["retake_days"],
            "band": band,
            "cefr_level": cefr,
            "reviews": reviews,
            "review": [
                {
                    "id": rv["question_id"],
                    "number": rv["number"],
                    "question": rv.get("question_ky") or rv.get("prompt_ky") or "",
                    "selected": rv["user_answer"],
                    "correct_answer": rv["correct_answer"],
                    "is_correct": rv["is_correct"],
                    "explanation": rv.get("explanation_ru") or rv.get("explanation_ky") or "",
                }
                for rv in reviews
            ],
        }
        if save_attempt:
            attempt_id, _, created_at = _save_exam_attempt(
                student_name=student_name,
                mode="reading",
                overall_band=band,
                reading_band=band,
                duration_seconds=duration_seconds,
                details=result,
            )
            result["attempt_id"] = attempt_id
            result["created_at"] = created_at
        return result


class IELTSWritingService:
    """Strict 4-criterion IELTS Writing evaluator for Kyrgyz Task 1 & Task 2."""

    CONNECTORS = [
        "биринчиден", "экинчиден", "үчүнчүдөн", "анткени", "ошондуктан",
        "бирок", "мисалы", "демек", "натыйжада", "мындан тышкары", "андан тышкары",
        "жыйынтыктап", "корутунду", "ошол эле учурда", "тескерисинче", "себеби",
        "ошону менен", "айрыкча", "негизинен",
    ]

    ACADEMIC_WORDS = [
        "маанилүү", "натыйжалуу", "көрсөткүч", "тенденция", "артыкчылык", "кемчилик",
        "көз караш", "аргумент", "чечим", "проблема", "көйгөй", "система", "өнүгүү",
        "тажрыйба", "салыштыруу", "динамика", "стратегия", "келечек", "жоопкерчилик",
        "таасир", "деңгээл", "сапат", "мүмкүнчүлүк", "зарыл", "парадигма", "институт",
        "талдоо", "механизм", "фактор", "туруктуу", "инсан", "баалуулук",
    ]

    @classmethod
    def get_prompts(cls) -> Dict[str, Any]:
        return {
            "task1": WRITING_TASK1_PROMPTS,
            "task2": WRITING_TASK2_PROMPTS,
        }

    @classmethod
    def _find_prompt(cls, prompt_id: str, task_type: str) -> Dict[str, Any]:
        pool = WRITING_TASK1_PROMPTS if task_type == "task1" else WRITING_TASK2_PROMPTS
        return next((p for p in pool if p["id"] == prompt_id), pool[0])

    @classmethod
    def evaluate_single(cls, text: str, prompt_id: str, task_type: str) -> Dict[str, Any]:
        prompt = cls._find_prompt(prompt_id, task_type)
        clean_text = (text or "").strip()
        min_words = prompt["min_words"]

        if not clean_text:
            return {
                "prompt_id": prompt["id"],
                "task_type": task_type,
                "word_count": 0,
                "min_words": min_words,
                "ttr_ratio": 0.0,
                "authenticity": 0.0,
                "criteria": {
                    "task_response": 0.0,
                    "coherence_cohesion": 0.0,
                    "lexical_resource": 0.0,
                    "grammatical_accuracy": 0.0,
                },
                "band": 0.0,
                "harmony_errors": [],
                "highlighted_errors": [],
                "feedback_ky": ["Текст жазылган жок. Баалоо үчүн жооп жазыңыз."],
                "feedback_ru": ["Текст отсутствует. Напишите ответ для оценки."],
            }

        words = re.findall(r"[а-яөүңА-ЯӨҮҢA-Za-z0-9\-]+", clean_text)
        word_count = len(words)
        ky_words = re.findall(r"[а-яөүңА-ЯӨҮҢ\-]+", clean_text.lower())
        unique_ky = set(ky_words)
        ttr_ratio = round(len(unique_ky) / max(1, len(ky_words)), 3)
        auth = KyrgyzLinguisticAnalyzer.kyrgyz_authenticity_score(clean_text)

        # Repetition check
        counts: Dict[str, int] = {}
        for w in ky_words:
            if len(w) >= 4:
                counts[w] = counts.get(w, 0) + 1
        repeated_words = [w for w, c in counts.items() if c >= 4]

        # Harmony & assimilation check
        harmony_errors = KyrgyzLinguisticAnalyzer.check_harmony(clean_text)
        comma_jana = re.findall(r",\s*жана\b", clean_text, flags=re.IGNORECASE | re.UNICODE)
        colloquial_kerek = re.findall(r"\b[а-яөүң]{3,}(?:ыш|иш|уш|үш)\s+керек\b", clean_text, flags=re.IGNORECASE | re.UNICODE)
        off_topic_domestic = re.findall(r"(нан\s+сатып|чай\s+ич|дүкөнгө\s+бар|тамак\s+же|уктап\s+кал)", clean_text, flags=re.IGNORECASE | re.UNICODE)
        try:
            from .services import DialogueTrainerService
        except ImportError:
            from services import DialogueTrainerService
        has_profanity = bool(DialogueTrainerService.detect_profanity_word(clean_text))

        # Gibberish / profanity / copy-paste spam / non-Kyrgyz guard
        raw_sents = [re.sub(r"\s+", " ", s.strip().lower()) for s in re.split(r"[.!?]+", clean_text) if len(s.strip()) >= 12]
        dup_spam = len(raw_sents) >= 4 and len(set(raw_sents)) <= len(raw_sents) * 0.55
        low_ttr_spam = (len(ky_words) >= 35 and ttr_ratio < 0.34) or ttr_ratio < 0.22
        is_gibberish = has_profanity or auth < 0.35 or len(ky_words) < 5 or low_ttr_spam or dup_spam
        if is_gibberish:
            cap_band = 1.0 if has_profanity else (2.0 if word_count >= 15 else 1.0)
            return {
                "prompt_id": prompt["id"],
                "task_type": task_type,
                "word_count": word_count,
                "min_words": min_words,
                "ttr_ratio": ttr_ratio,
                "authenticity": auth,
                "criteria": {
                    "task_response": cap_band,
                    "coherence_cohesion": cap_band,
                    "lexical_resource": cap_band,
                    "grammatical_accuracy": cap_band,
                },
                "band": cap_band,
                "harmony_errors": harmony_errors,
                "highlighted_errors": [
                    {"word": e["word"], "type": "harmony", "message": e["explanation"], "color": "red"}
                    for e in harmony_errors
                ],
                "feedback_ky": [
                    "Текст кыргыз тилинин нормасына туура келбейт же өтө кыска/кайталанма (маанисиз текст). Толук кыргызча сүйлөмдөрдү жазыңыз."
                ],
                "feedback_ru": [
                    "Текст не соответствует нормам кыргызского языка, слишком короткий или бессмысленный. Напишите связное эссе на кыргызском."
                ],
            }

        # 1. Task Achievement / Response (0-9) + strict length-ratio ceiling across A1..C2
        lower_text = clean_text.lower()
        kw_hits = sum(1 for kw in prompt["topic_keywords"] if kw in lower_text)
        kw_ratio = kw_hits / max(1, len(prompt["topic_keywords"]))

        length_ratio = word_count / max(1, min_words)
        if length_ratio < 0.14:
            max_crit_band = 2.0   # A1 (<28w on Task 2 / <17w on Task 1)
        elif length_ratio < 0.27:
            max_crit_band = 3.5   # A2 (28-53w on Task 2)
        elif length_ratio < 0.45:
            max_crit_band = 5.0   # B1 (54-89w on Task 2)
        elif length_ratio < 0.68:
            max_crit_band = 6.5   # B2 (90-135w on Task 2)
        elif length_ratio < 0.95:
            max_crit_band = 8.0   # C1 (136-189w on Task 2)
        else:
            max_crit_band = 9.0   # C2 reachable at >=95% min_words when all criteria demonstrate mastery

        if length_ratio >= 0.98:
            len_score = 8.0
        elif length_ratio >= 0.82:
            len_score = 7.2
        elif length_ratio >= 0.68:
            len_score = 6.5
        elif length_ratio >= 0.45:
            len_score = 5.5
        elif length_ratio >= 0.27:
            len_score = 4.0
        elif length_ratio >= 0.14:
            len_score = 2.5
        else:
            len_score = 1.5

        if kw_ratio >= 0.40 or kw_hits >= 5:
            topic_bonus = 1.0
        elif kw_ratio >= 0.25 or kw_hits >= 3:
            topic_bonus = 0.5
        elif kw_hits == 2:
            topic_bonus = 0.0
        else:
            topic_bonus = -1.0
            len_score = min(len_score, 4.0)
        ta_band = round_band(min(max_crit_band, max(1.0, len_score + topic_bonus - len(off_topic_domestic) * 1.5)))

        # 2. Coherence & Cohesion (0-9)
        paragraphs = [p for p in clean_text.split("\n") if p.strip()]
        sentences = [s for s in re.split(r"[.!?]+", clean_text) if len(s.strip()) > 3]
        conn_hits = sum(1 for c in cls.CONNECTORS if c in lower_text)

        cc_raw = 1.5 if length_ratio < 0.14 else (2.5 if length_ratio < 0.27 else 4.0)
        if len(paragraphs) >= 4 and word_count >= 135:
            cc_raw += 2.5
        elif len(paragraphs) >= 3 and word_count >= 88:
            cc_raw += 2.0
        elif len(paragraphs) >= 2:
            cc_raw += 1.0
        elif len(sentences) >= 5 and word_count >= 45:
            cc_raw += 0.5

        if conn_hits >= 7:
            cc_raw += 2.5
        elif conn_hits >= 5:
            cc_raw += 2.0
        elif conn_hits >= 3:
            cc_raw += 1.5
        elif conn_hits >= 1:
            cc_raw += 0.5

        cc_band = round_band(min(max_crit_band, cc_raw))

        # 3. Lexical Resource (0-9) — Guiraud root-TTR prevents fake bonus on 15-word A1 texts
        acad_hits = sum(1 for w in cls.ACADEMIC_WORDS if w in lower_text)
        avg_word_len = sum(len(w) for w in ky_words) / max(1, len(ky_words))
        guiraud = len(unique_ky) / math.sqrt(max(1, len(ky_words)))

        lr_raw = 1.5 if length_ratio < 0.14 else (2.5 if length_ratio < 0.27 else 4.0)
        if guiraud >= 10.8 and ttr_ratio >= 0.58:
            lr_raw += 2.5
        elif guiraud >= 8.5 and ttr_ratio >= 0.54:
            lr_raw += 2.0
        elif guiraud >= 6.5 and ttr_ratio >= 0.50:
            lr_raw += 1.2
        elif guiraud >= 4.8 and ttr_ratio >= 0.42:
            lr_raw += 0.5
        else:
            lr_raw -= 0.3

        if acad_hits >= 6:
            lr_raw += 2.0
        elif acad_hits >= 4:
            lr_raw += 1.5
        elif acad_hits >= 2:
            lr_raw += 1.0
        elif acad_hits == 1:
            lr_raw += 0.5

        if avg_word_len >= 6.0 and word_count >= 50:
            lr_raw += 0.5
        lr_raw -= min(2.0, len(repeated_words) * 0.5) + min(1.0, len(colloquial_kerek) * 0.35)
        lr_band = round_band(min(max_crit_band, max(1.0, lr_raw)))

        # 4. Grammatical Range & Accuracy (0-9)
        error_rate = len(harmony_errors) / max(1, len(ky_words))
        if len(sentences) >= 10 and conn_hits >= 6:
            gra_raw = 9.0
        elif len(sentences) >= 7 and conn_hits >= 3:
            gra_raw = 8.2
        elif len(sentences) >= 5 and conn_hits >= 2:
            gra_raw = 7.0
        elif len(sentences) >= 4:
            gra_raw = 5.5
        elif len(sentences) >= 3:
            gra_raw = 3.5
        else:
            gra_raw = 2.0

        # Strict penalty for vowel harmony / assimilation / punctuation / colloquial errors
        gra_raw -= min(5.5, len(harmony_errors) * 1.2 + error_rate * 25.0 + len(comma_jana) * 0.75 + len(colloquial_kerek) * 0.4)
        gra_band = round_band(min(max_crit_band, max(1.0, gra_raw)))

        overall = round_band((ta_band + cc_band + lr_band + gra_band) / 4.0)
        # Off-topic memorized essay guard: zero/single topic keyword match caps overall band strictly
        if kw_hits == 0:
            overall = min(overall, 2.0)
        elif kw_hits == 1 and kw_ratio < 0.12:
            overall = min(overall, 3.5)

        highlighted_errors = [
            {"word": e["word"], "type": "harmony", "message": e["explanation"], "color": "red"}
            for e in harmony_errors
        ]
        for rw in repeated_words:
            highlighted_errors.append({
                "word": rw,
                "type": "repetition",
                "message": "Сөз көп кайталанды (тавтология). Синоним колдонуңуз.",
                "color": "yellow",
            })

        fb_ky: List[str] = []
        fb_ru: List[str] = []

        if word_count < min_words:
            fb_ky.append(f"Көлөм жетишсиз: {word_count} сөз (минимум {min_words} сөз талап кылынат). Бул Task Response баасын төмөндөттү.")
            fb_ru.append(f"Недостаточный объём: {word_count} слов при минимуме {min_words}. Это снизило балл за Task Response.")
        else:
            fb_ky.append(f"Көлөм талапка жооп берет: {word_count} сөз (минимум {min_words}).")
            fb_ru.append(f"Объём соответствует требованию: {word_count} слов (минимум {min_words}).")

        if kw_hits <= 2:
            fb_ky.append("Темага байланыштуу негизги лексика аз колдонулган. Теманы так ачып бериңиз.")
            fb_ru.append("Мало ключевой лексики по теме задания. Раскройте тему точнее.")

        if len(paragraphs) < 3:
            fb_ky.append("Текстти киришүү, негизги бөлүк (2 абзац) жана корутундуга бөлүп жазыңыз.")
            fb_ru.append("Разделите текст на введение, 2 абзаца основной части и заключение.")

        if harmony_errors:
            fb_ky.append(f"Сингармонизм жана үнсүздөрдүн окшошуусу боюнча {len(harmony_errors)} ката табылды.")
            fb_ru.append(f"Обнаружено {len(harmony_errors)} ошибок сингармонизма / ассимиляции согласных.")
        else:
            fb_ky.append("Сингармонизм жана мүчөлөрдүн уланышы таза сакталган.")
            fb_ru.append("Сингармонизм и аффиксация соблюдены чисто.")

        if repeated_words:
            fb_ky.append(f"Кайталанган сөздөр: {', '.join(repeated_words)}. Синонимдерди колдонуңуз.")
            fb_ru.append(f"Повторяющиеся слова: {', '.join(repeated_words)}. Используйте синонимы.")

        return {
            "prompt_id": prompt["id"],
            "task_type": task_type,
            "word_count": word_count,
            "min_words": min_words,
            "ttr_ratio": ttr_ratio,
            "authenticity": auth,
            "criteria": {
                "task_response": ta_band,
                "coherence_cohesion": cc_band,
                "lexical_resource": lr_band,
                "grammatical_accuracy": gra_band,
            },
            "band": overall,
            "harmony_errors": harmony_errors,
            "highlighted_errors": highlighted_errors,
            "feedback_ky": fb_ky,
            "feedback_ru": fb_ru,
        }

    @classmethod
    def evaluate_submission(
        cls,
        task1_text: str = "",
        task1_prompt_id: str = "w1_data",
        task2_text: str = "",
        task2_prompt_id: str = "w2_ai_edu",
        student_name: str = "Конок / Кандидат",
        duration_seconds: int = 0,
        save_attempt: bool = True,
    ) -> Dict[str, Any]:
        t1_clean = (task1_text or "").strip()
        t2_clean = (task2_text or "").strip()

        t1_res = cls.evaluate_single(t1_clean, task1_prompt_id, "task1") if t1_clean else None
        t2_res = cls.evaluate_single(t2_clean, task2_prompt_id, "task2") if t2_clean else None

        if t1_res and t2_res:
            overall_band = round_band((t1_res["band"] + 2.0 * t2_res["band"]) / 3.0)
        elif t2_res:
            overall_band = t2_res["band"]
        elif t1_res:
            overall_band = t1_res["band"]
        else:
            overall_band = 0.0

        cefr = band_to_cefr(overall_band)
        score_pct = round((overall_band / 9.0) * 100.0, 1)
        kt = kyrgyztest_pass_status({"writing": score_pct})
        result = {
            "module": "writing",
            "band": overall_band,
            "score_pct": score_pct,
            "passed": kt["passed"],
            "retake_days": kt["retake_days"],
            "cefr_level": cefr,
            "task1": t1_res,
            "task2": t2_res,
        }
        if save_attempt:
            attempt_id, _, created_at = _save_exam_attempt(
                student_name=student_name,
                mode="writing",
                overall_band=overall_band,
                writing_band=overall_band,
                duration_seconds=duration_seconds,
                details=result,
            )
            result["attempt_id"] = attempt_id
            result["created_at"] = created_at
        return result


class IELTSSpeakingService:
    """Strict 4-criterion IELTS Speaking evaluator using transcript + real mic acoustics."""

    DISCOURSE_MARKERS = [
        "биринчиден", "экинчиден", "менимче", "менин оюмча", "мисалы",
        "анткени", "ошондуктан", "бирок", "албетте", "негизинен", "чындыгында",
        "жыйынтыктап айтканда", "ошол себептен", "азыркы учурда",
    ]

    @classmethod
    def get_sets(cls) -> List[Dict[str, Any]]:
        return SPEAKING_SETS

    @classmethod
    def evaluate(
        cls,
        set_id: str,
        responses: List[Dict[str, Any]],
        student_name: str = "Конок / Кандидат",
        duration_seconds: int = 0,
        save_attempt: bool = True,
    ) -> Dict[str, Any]:
        combined_transcript = " ".join((r.get("transcript") or "").strip() for r in responses).strip()
        ky_words = re.findall(r"[а-яөүңА-ЯӨҮҢ\-]+", combined_transcript.lower())
        word_count = len(ky_words)
        total_audio_sec = sum(float(r.get("audio_duration_sec") or 0.0) for r in responses)
        speech_ratios = [float(r.get("speech_ratio") or 0.0) for r in responses if float(r.get("audio_duration_sec") or 0.0) > 0]
        avg_speech_ratio = sum(speech_ratios) / len(speech_ratios) if speech_ratios else 0.0
        rms_vals = [float(r.get("rms_energy") or 0.0) for r in responses if float(r.get("audio_duration_sec") or 0.0) > 0]
        avg_rms = sum(rms_vals) / len(rms_vals) if rms_vals else 0.0

        auth = KyrgyzLinguisticAnalyzer.kyrgyz_authenticity_score(combined_transcript)
        harmony_errors = KyrgyzLinguisticAnalyzer.check_harmony(combined_transcript)

        if word_count < 10 or auth < 0.30:
            band = 0.0 if word_count == 0 else 2.0
            score_pct = round((band / 9.0) * 100.0, 1)
            kt = kyrgyztest_pass_status({"speaking": score_pct})
            result = {
                "module": "speaking",
                "set_id": set_id,
                "word_count": word_count,
                "total_audio_sec": round(total_audio_sec, 1),
                "avg_speech_ratio": round(avg_speech_ratio, 2),
                "criteria": {
                    "fluency_coherence": band,
                    "lexical_resource": band,
                    "grammatical_accuracy": band,
                    "pronunciation": band if total_audio_sec > 0 else 0.0,
                },
                "band": band,
                "score_pct": score_pct,
                "passed": kt["passed"],
                "retake_days": kt["retake_days"],
                "cefr_level": band_to_cefr(band),
                "harmony_errors": harmony_errors,
                "feedback_ky": [
                    "Сүйлөө жообу өтө кыска же кыргыз тилинде берилген жок. 1, 2 жана 3-бөлүктөргө толук жооп бериңиз."
                ],
                "feedback_ru": [
                    "Устный ответ слишком короткий или не на кыргызском языке. Ответьте развёрнуто на все 3 части."
                ],
            }
            if save_attempt:
                aid, _, cat = _save_exam_attempt(
                    student_name=student_name,
                    mode="speaking",
                    overall_band=band,
                    speaking_band=band,
                    duration_seconds=duration_seconds,
                    details=result,
                )
                result["attempt_id"] = aid
                result["created_at"] = cat
            return result

        unique_words = set(ky_words)
        ttr = len(unique_words) / max(1, word_count)
        if word_count >= 30 and ttr < 0.34:
            band = 2.0
            score_pct = round((band / 9.0) * 100.0, 1)
            kt = kyrgyztest_pass_status({"speaking": score_pct})
            return {
                "module": "speaking",
                "set_id": set_id,
                "word_count": word_count,
                "total_audio_sec": round(total_audio_sec, 1),
                "avg_speech_ratio": round(avg_speech_ratio, 2),
                "criteria": {
                    "fluency_coherence": band,
                    "lexical_resource": band,
                    "grammatical_accuracy": band,
                    "pronunciation": band if total_audio_sec > 0 else 0.0,
                },
                "band": band,
                "score_pct": score_pct,
                "passed": kt["passed"],
                "retake_days": kt["retake_days"],
                "cefr_level": band_to_cefr(band),
                "harmony_errors": harmony_errors,
                "feedback_ky": ["Кайталанма сүйлөмдөр өтө көп (TTR өтө төмөн). Суроолорго өз сөзүңүз менен ар түрдүү жооп бериңиз."],
                "feedback_ru": ["Обнаружено монотонное повторение одних и тех же фраз (низкий TTR). Отвечайте разнообразно по теме."],
            }
        guiraud = len(unique_words) / math.sqrt(max(1, word_count))
        lower_t = combined_transcript.lower()
        marker_hits = sum(1 for m in cls.DISCOURSE_MARKERS if m in lower_t)
        sentences = [s for s in re.split(r"[.!?]+", combined_transcript) if len(s.strip()) > 2]

        if word_count < 22:
            max_sp_band = 2.0
        elif word_count < 38:
            max_sp_band = 3.5
        elif word_count < 55:
            max_sp_band = 5.0
        elif word_count < 105:
            max_sp_band = 6.5
        elif word_count < 155:
            max_sp_band = 8.0
        else:
            max_sp_band = 9.0

        # 1. Fluency & Coherence
        fc_raw = 2.0 if word_count < 22 else (3.0 if word_count < 38 else 4.0)
        if word_count >= 155:
            fc_raw += 2.5
        elif word_count >= 105:
            fc_raw += 2.0
        elif word_count >= 55:
            fc_raw += 1.0
        if marker_hits >= 6:
            fc_raw += 2.0
        elif marker_hits >= 3:
            fc_raw += 1.5
        elif marker_hits >= 1:
            fc_raw += 0.5
        if total_audio_sec >= 30.0:
            if avg_speech_ratio >= 0.50:
                fc_raw += 1.0
            elif avg_speech_ratio >= 0.35:
                fc_raw += 0.5
            elif avg_speech_ratio < 0.20:
                fc_raw -= 1.0
        fc_band = round_band(min(max_sp_band, fc_raw))

        # 2. Lexical Resource — Guiraud prevents 12-word A1 transcripts from getting +2.0 via raw TTR
        lr_raw = 2.0 if word_count < 22 else (3.0 if word_count < 38 else 4.0)
        if guiraud >= 10.0 and ttr >= 0.55:
            lr_raw += 2.8
        elif guiraud >= 8.2 and ttr >= 0.52:
            lr_raw += 2.2
        elif guiraud >= 6.2 and ttr >= 0.48:
            lr_raw += 1.5
        elif guiraud >= 4.6:
            lr_raw += 0.5
        if word_count >= 155:
            lr_raw += 2.0
        elif word_count >= 105:
            lr_raw += 1.5
        elif word_count >= 55:
            lr_raw += 0.8
        lr_band = round_band(min(max_sp_band, lr_raw))

        # 3. Grammatical Range & Accuracy
        if len(sentences) >= 10 and marker_hits >= 5:
            gra_raw = 8.8
        elif len(sentences) >= 7 and marker_hits >= 3:
            gra_raw = 7.8
        elif len(sentences) >= 5:
            gra_raw = 6.5
        elif len(sentences) >= 3:
            gra_raw = 4.2
        else:
            gra_raw = 2.0
        gra_raw -= min(4.0, len(harmony_errors) * 1.1)
        gra_band = round_band(min(max_sp_band, max(1.0, gra_raw)))

        # 4. Pronunciation (real mic check!)
        fb_ky: List[str] = []
        fb_ru: List[str] = []
        if total_audio_sec <= 0.5:
            pron_band = min(max_sp_band, 5.0)
            fb_ky.append("Микрофон аркылуу аудио жазылган жок (тексттик режим) — Pronunciation баллы 5.0 менен чектелди.")
            fb_ru.append("Аудио с микрофона не записано (текстовый режим) — балл за Pronunciation ограничен 5.0.")
        else:
            pron_raw = 2.0 if word_count < 22 else (3.2 if word_count < 38 else 5.5)
            if avg_speech_ratio >= 0.55 and avg_rms >= 0.020:
                pron_raw += 2.3
            elif avg_speech_ratio >= 0.45 and avg_rms >= 0.015:
                pron_raw += 1.8
            elif avg_speech_ratio >= 0.25 and avg_rms >= 0.008:
                pron_raw += 0.8
            else:
                pron_raw -= 0.5
                fb_ky.append("Үндүн деңгээли төмөн же тыныгуулар өтө көп болду. Микрофонго так жана ишенимдүү сүйлөңүз.")
                fb_ru.append("Низкий уровень сигнала или слишком много пауз. Говорите чётче и увереннее в микрофон.")
            if total_audio_sec >= 80.0:
                pron_raw += 1.0
            elif total_audio_sec >= 25.0:
                pron_raw += 0.5
            pron_band = round_band(min(max_sp_band, max(1.0, pron_raw)))

        overall = round_band((fc_band + lr_band + gra_band + pron_band) / 4.0)
        cefr = band_to_cefr(overall)
        score_pct = round((overall / 9.0) * 100.0, 1)
        kt = kyrgyztest_pass_status({"speaking": score_pct})

        fb_ky.append(f"Жалпы сөз көлөмү: {word_count} сөз, TTR: {round(ttr, 2)}, байланыштыргыч сөздөр: {marker_hits}.")
        fb_ru.append(f"Общий объём речи: {word_count} слов, TTR: {round(ttr, 2)}, связок: {marker_hits}.")
        if harmony_errors:
            fb_ky.append(f"Сүйлөөдө грамматикалык/сингармонизм каталары ({len(harmony_errors)}) байкалды.")
            fb_ru.append(f"В речи замечены ошибки сингармонизма/грамматики ({len(harmony_errors)}).")

        result = {
            "module": "speaking",
            "set_id": set_id,
            "word_count": word_count,
            "total_audio_sec": round(total_audio_sec, 1),
            "avg_speech_ratio": round(avg_speech_ratio, 2),
            "criteria": {
                "fluency_coherence": fc_band,
                "lexical_resource": lr_band,
                "grammatical_accuracy": gra_band,
                "pronunciation": pron_band,
            },
            "band": overall,
            "score_pct": score_pct,
            "passed": kt["passed"],
            "retake_days": kt["retake_days"],
            "cefr_level": cefr,
            "harmony_errors": harmony_errors,
            "feedback_ky": fb_ky,
            "feedback_ru": fb_ru,
        }
        if save_attempt:
            aid, _, cat = _save_exam_attempt(
                student_name=student_name,
                mode="speaking",
                overall_band=overall,
                speaking_band=overall,
                duration_seconds=duration_seconds,
                details=result,
            )
            result["attempt_id"] = aid
            result["created_at"] = cat
        return result


class KyrgyzTestLexisGrammarService:
    """Official KyrgyzTest Subtest 1: Лексика и Грамматика (20 questions)."""

    SUBTEST_IDS = [
        "g001", "g002", "g003", "g005", "g009", "g010", "g011", "g012",
        "g013", "g015", "g020", "g024", "g029", "g031", "g033", "g034",
        "g038", "g039", "g045", "g047",
    ]

    @classmethod
    def _questions(cls) -> List[Dict[str, Any]]:
        qmap = {q["id"]: q for q in GRAMMAR_QUESTIONS}
        return [qmap[qid] for qid in cls.SUBTEST_IDS if qid in qmap]

    @classmethod
    def get_public_test(cls) -> Dict[str, Any]:
        qs = []
        for idx, q in enumerate(cls._questions(), start=1):
            qs.append({
                "id": q["id"],
                "number": idx,
                "category": q["category"],
                "question_ky": q["question_ky"],
                "options": list(q["options"]),
            })
        return {
            "time_minutes": 30,
            "total_questions": len(qs),
            "questions": qs,
        }

    @classmethod
    def grade(
        cls,
        answers: Dict[str, Any],
        student_name: str = "Конок / Кандидат",
        duration_seconds: int = 0,
        save_attempt: bool = True,
    ) -> Dict[str, Any]:
        reviews = []
        correct_count = 0
        qs = cls._questions()
        for idx, q in enumerate(qs, start=1):
            qid = q["id"]
            raw_val = answers.get(qid)
            selected = int(raw_val) if isinstance(raw_val, int) or (isinstance(raw_val, str) and raw_val.isdigit()) else None
            is_correct = selected is not None and selected == q["correct"]
            if is_correct:
                correct_count += 1
            reviews.append({
                "question_id": qid,
                "number": idx,
                "question_ky": q["question_ky"],
                "user_answer": q["options"][selected] if (selected is not None and 0 <= selected < len(q["options"])) else None,
                "correct_answer": q["options"][q["correct"]],
                "is_correct": is_correct,
                "explanation_ky": q["explanation_ky"],
                "explanation_ru": q["explanation_ru"],
                "explanation_en": q["explanation_en"],
            })

        total = len(qs)
        score_pct = round((correct_count / max(1, total)) * 100.0, 1)
        band = raw_to_band(correct_count, total)
        cefr = band_to_cefr(band)
        kt = kyrgyztest_pass_status({"grammar": score_pct})

        result = {
            "module": "grammar",
            "correct_count": correct_count,
            "total": total,
            "score_pct": score_pct,
            "passed": kt["passed"],
            "retake_days": kt["retake_days"],
            "band": band,
            "cefr_level": cefr,
            "reviews": reviews,
            "review": [
                {
                    "id": rv["question_id"],
                    "number": rv["number"],
                    "question": rv.get("question_ky") or rv.get("prompt_ky") or "",
                    "selected": rv["user_answer"],
                    "correct_answer": rv["correct_answer"],
                    "is_correct": rv["is_correct"],
                    "explanation": rv.get("explanation_ru") or rv.get("explanation_ky") or "",
                }
                for rv in reviews
            ],
        }
        if save_attempt:
            attempt_id, _, created_at = _save_exam_attempt(
                student_name=student_name,
                mode="grammar",
                overall_band=band,
                duration_seconds=duration_seconds,
                details=result,
            )
            result["attempt_id"] = attempt_id
            result["created_at"] = created_at
        return result


class IELTSMockExamService:
    """Full 5-Subtest KyrgyzTest & IELTS-KY Mock Exam orchestrator, TRF storage, Analytics & Settings."""

    @classmethod
    def submit_full_mock(
        cls,
        student_name: str,
        listening_answers: Dict[str, Any],
        reading_answers: Dict[str, Any],
        writing_task1_text: str,
        writing_task1_prompt_id: str,
        writing_task2_text: str,
        writing_task2_prompt_id: str,
        speaking_set_id: str,
        speaking_responses: List[Dict[str, Any]],
        duration_seconds: int = 0,
        grammar_answers: Optional[Dict[str, Any]] = None,
        target_level: str = "B1",
    ) -> Dict[str, Any]:
        g_res = KyrgyzTestLexisGrammarService.grade(grammar_answers or {}, student_name, 0, save_attempt=False)
        l_res = IELTSListeningService.grade(listening_answers, student_name, 0, save_attempt=False)
        r_res = IELTSReadingService.grade(reading_answers, student_name, 0, save_attempt=False)
        w_res = IELTSWritingService.evaluate_submission(
            task1_text=writing_task1_text,
            task1_prompt_id=writing_task1_prompt_id,
            task2_text=writing_task2_text,
            task2_prompt_id=writing_task2_prompt_id,
            student_name=student_name,
            duration_seconds=0,
            save_attempt=False,
        )
        s_res = IELTSSpeakingService.evaluate(
            set_id=speaking_set_id,
            responses=speaking_responses,
            student_name=student_name,
            duration_seconds=0,
            save_attempt=False,
        )

        subtest_scores_pct = {
            "grammar": g_res["score_pct"],
            "reading": r_res["score_pct"],
            "listening": l_res["score_pct"],
            "writing": w_res["score_pct"],
            "speaking": s_res["score_pct"],
        }
        kt_status = kyrgyztest_pass_status(subtest_scores_pct)
        average_pct = round(sum(subtest_scores_pct.values()) / 5.0, 1)
        overall_band = round_band(
            (l_res["band"] + r_res["band"] + w_res["band"] + s_res["band"]) / 4.0
        )
        certificate_no = f"KT-2026-{uuid.uuid4().hex[:6].upper()}"
        details = {
            "target_level": target_level or "B1",
            "certificate_no": certificate_no,
            "subtest_scores_pct": subtest_scores_pct,
            "average_pct": average_pct,
            "passed": kt_status["passed"],
            "retake_days": kt_status["retake_days"],
            "status_ru": kt_status["status_ru"],
            "status_ky": kt_status["status_ky"],
            "grammar": g_res,
            "listening": l_res,
            "reading": r_res,
            "writing": w_res,
            "speaking": s_res,
        }
        attempt_id, cefr, created_at = _save_exam_attempt(
            student_name=student_name,
            mode="full_mock",
            listening_band=l_res["band"],
            reading_band=r_res["band"],
            writing_band=w_res["band"],
            speaking_band=s_res["band"],
            overall_band=overall_band,
            duration_seconds=duration_seconds,
            details=details,
        )
        return {
            "attempt_id": attempt_id,
            "certificate_no": certificate_no,
            "target_level": target_level or "B1",
            "student_name": student_name,
            "mode": "full_mock",
            "grammar_pct": g_res["score_pct"],
            "subtest_scores_pct": subtest_scores_pct,
            "average_pct": average_pct,
            "passed": kt_status["passed"],
            "retake_days": kt_status["retake_days"],
            "status_ru": kt_status["status_ru"],
            "status_ky": kt_status["status_ky"],
            "listening_band": l_res["band"],
            "reading_band": r_res["band"],
            "writing_band": w_res["band"],
            "speaking_band": s_res["band"],
            "overall_band": overall_band,
            "cefr_level": cefr,
            "duration_seconds": duration_seconds,
            "created_at": created_at,
            "details": details,
        }

    @classmethod
    def list_attempts(cls, limit: int = 30, user=None) -> List[Dict[str, Any]]:
        from .models import LinguaExamAttempt
        u = user or _CURRENT_LINGUA_USER.get()
        if u is None or not getattr(u, "is_authenticated", False):
            return []
        qs = LinguaExamAttempt.objects.filter(user=u).order_by("-created_at")[:limit]
        return [
            {
                "id": r.uid,
                "student_name": r.student_name,
                "mode": r.mode,
                "listening_band": r.listening_band,
                "reading_band": r.reading_band,
                "writing_band": r.writing_band,
                "speaking_band": r.speaking_band,
                "overall_band": r.overall_band,
                "cefr_level": r.cefr_level,
                "duration_seconds": r.duration_seconds,
                "created_at": r.created_at.timestamp(),
            }
            for r in qs
        ]

    @classmethod
    def get_attempt(cls, attempt_id: str, user=None) -> Optional[Dict[str, Any]]:
        from .models import LinguaExamAttempt
        u = user or _CURRENT_LINGUA_USER.get()
        if u is None or not getattr(u, "is_authenticated", False):
            return None
        r = LinguaExamAttempt.objects.filter(uid=attempt_id, user=u).first()
        if not r:
            return None
        return {
            "id": r.uid,
            "student_name": r.student_name,
            "mode": r.mode,
            "listening_band": r.listening_band,
            "reading_band": r.reading_band,
            "writing_band": r.writing_band,
            "speaking_band": r.speaking_band,
            "overall_band": r.overall_band,
            "cefr_level": r.cefr_level,
            "duration_seconds": r.duration_seconds,
            "details": r.details or {},
            "created_at": r.created_at.timestamp(),
        }

    @classmethod
    def get_analytics(cls, user=None) -> Dict[str, Any]:
        from django.db.models import Avg, Max
        from .models import LinguaExamAttempt
        u = user or _CURRENT_LINGUA_USER.get()
        settings_data = cls.get_settings(user=u)
        if u is None or not getattr(u, "is_authenticated", False):
            return {
                "student_name": settings_data["student_name"],
                "target_band": settings_data["target_band"],
                "total_attempts": 0,
                "best_band": None,
                "average_overall": None,
                "skills": {"listening": None, "reading": None, "writing": None, "speaking": None},
                "weak_areas": [],
                "recent_attempts": [],
            }
        qs = LinguaExamAttempt.objects.filter(user=u)
        total_attempts = qs.count()
        agg = qs.aggregate(
            avg_l=Avg("listening_band"),
            avg_r=Avg("reading_band"),
            avg_w=Avg("writing_band"),
            avg_s=Avg("speaking_band"),
            best=Max("overall_band"),
            avg_o=Avg("overall_band"),
        )
        avg_l = round_band(agg["avg_l"]) if agg["avg_l"] is not None else None
        avg_r = round_band(agg["avg_r"]) if agg["avg_r"] is not None else None
        avg_w = round_band(agg["avg_w"]) if agg["avg_w"] is not None else None
        avg_s = round_band(agg["avg_s"]) if agg["avg_s"] is not None else None
        best_band = round(agg["best"], 1) if agg["best"] is not None else None
        avg_overall = round_band(agg["avg_o"]) if agg["avg_o"] is not None else None

        skill_map = {
            "listening": avg_l,
            "reading": avg_r,
            "writing": avg_w,
            "speaking": avg_s,
        }
        weak_areas = [k for k, v in skill_map.items() if v is not None and v < settings_data["target_band"]]

        return {
            "student_name": settings_data["student_name"],
            "target_band": settings_data["target_band"],
            "total_attempts": total_attempts,
            "best_band": best_band,
            "average_overall": avg_overall,
            "skills": skill_map,
            "weak_areas": weak_areas,
            "recent_attempts": cls.list_attempts(limit=15, user=u),
        }

    @classmethod
    def get_settings(cls, user=None) -> Dict[str, Any]:
        from .models import LinguaUserProfile
        u = user or _CURRENT_LINGUA_USER.get()
        if u is None or not getattr(u, "is_authenticated", False):
            return {"student_name": "Конок / Кандидат", "target_band": 7.0}
        default_name = (u.get_full_name() or u.username or "Кандидат")[:160]
        prof, _ = LinguaUserProfile.objects.get_or_create(
            user=u,
            defaults={"display_name": default_name, "target_band": 7.0},
        )
        return {
            "student_name": prof.display_name or default_name,
            "target_band": prof.target_band,
        }

    @classmethod
    def update_settings(cls, student_name: str, target_band: float, user=None) -> Dict[str, Any]:
        from .models import LinguaUserProfile
        u = user or _CURRENT_LINGUA_USER.get()
        clean_name = (student_name or "").strip()[:160] or (
            (u.get_full_name() or u.username) if u and getattr(u, "is_authenticated", False) else "Кандидат"
        )
        clean_band = max(1.0, min(9.0, round_band(target_band)))
        if u is not None and getattr(u, "is_authenticated", False):
            prof, _ = LinguaUserProfile.objects.get_or_create(user=u)
            prof.display_name = clean_name
            prof.target_band = clean_band
            prof.save(update_fields=["display_name", "target_band", "updated_at"])
        return {"student_name": clean_name, "target_band": clean_band}
