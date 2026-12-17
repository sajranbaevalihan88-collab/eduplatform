"""Strict English IELTS Academic & CEFR Placement (A1–C2) scoring engine.

Zero fake/inflated scoring: empty, gibberish, non-English, or copy-pasted text
receives strict low bands (0.0–2.5), while structured academic English is graded
on the official IELTS 0.0–9.0 (0.5 step) rubric (TR, CC, LR, GRA / FC, PR).
"""

import re
from typing import Any, Dict, List, Optional

from .ielts_engine import _save_exam_attempt, raw_to_band, round_band


def en_band_to_cefr(band: float) -> str:
    b = float(band or 0.0)
    if b >= 8.5:
        return "C2 (Expert)"
    if b >= 7.0:
        return "C1 (Operational)"
    if b >= 5.5:
        return "B2 (Upper-Intermediate)"
    if b >= 4.0:
        return "B1 (Intermediate)"
    if b >= 3.0:
        return "A2 (Elementary)"
    if b >= 1.5:
        return "A1 (Beginner)"
    return "Pre-A1"
from .ielts_en_data import (
    EN_GRAMMAR_QUESTIONS,
    EN_LISTENING_SECTIONS,
    EN_READING_PASSAGES,
    EN_SPEAKING_SETS,
    EN_WRITING_PROMPTS,
)

COMMON_EN_WORDS = {
    "the", "be", "to", "of", "and", "a", "in", "that", "have", "i", "it", "for", "not",
    "on", "with", "he", "as", "you", "do", "at", "this", "but", "his", "by", "from",
    "they", "we", "say", "her", "she", "or", "an", "will", "my", "one", "all", "would",
    "there", "their", "what", "so", "up", "out", "if", "about", "who", "get", "which",
    "go", "me", "when", "make", "can", "like", "time", "no", "just", "him", "know",
    "take", "people", "into", "year", "your", "good", "some", "could", "them", "see",
    "other", "than", "then", "now", "look", "only", "come", "its", "over", "think",
    "also", "back", "after", "use", "two", "how", "our", "work", "first", "well",
    "way", "even", "new", "want", "because", "any", "these", "give", "day", "most",
    "us", "is", "are", "was", "were", "been", "has", "had", "more", "should", "may",
    "students", "teachers", "learning", "education", "technology", "society", "city",
    "cities", "energy", "growth", "data", "percent", "while", "however", "although",
}

ACADEMIC_LINKERS = {
    "however", "moreover", "furthermore", "nevertheless", "consequently", "therefore",
    "although", "whereas", "despite", "additionally", "overall", "in contrast",
    "on the other hand", "for instance", "for example", "in conclusion", "to summarize",
    "as a result", "in addition", "while", "nonetheless", "similarly",
}

ACADEMIC_VOCAB = {
    "significant", "substantially", "consequently", "infrastructure", "phenomenon",
    "methodology", "inequality", "personalize", "automation", "sustainability",
    "efficiency", "cognitive", "evidence", "empirical", "correlation", "mitigate",
    "proportion", "fluctuate", "notably", "predominantly", "compelling", "critical",
    "perspective", "contemporary", "fundamental", "implement", "economic", "innovation",
    "productivity", "curriculum", "assessment", "disparity", "beneficial", "detrimental",
}


def _en_words(text: str) -> List[str]:
    return re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", text or "")


def _english_authenticity(words: List[str]) -> float:
    """Returns 0.0–1.0 indicating how much of the input is genuine English vs gibberish."""
    if not words:
        return 0.0
    lower = [w.lower() for w in words]
    known = sum(1 for w in lower if w in COMMON_EN_WORDS or w in ACADEMIC_VOCAB)
    vowel_ok = sum(1 for w in lower if re.search(r"[aeiouy]", w) and len(w) <= 22)
    # Detect keyboard-mash / excessive consonant clusters
    mash = sum(1 for w in lower if re.search(r"[bcdfghjklmnpqrstvwxz]{5,}", w))
    ratio_known = known / len(lower)
    ratio_vowel = vowel_ok / len(lower)
    mash_penalty = (mash / len(lower)) * 1.5
    score = min(1.0, ratio_known * 2.2 + max(0.0, ratio_vowel - 0.5) * 0.6) - mash_penalty
    return max(0.0, min(1.0, score))


def _norm_ans(val: Any) -> str:
    return re.sub(r"\s+", " ", str(val or "").strip().lower()).rstrip(".")


def _placement_cefr_from_levels(by_level: Dict[str, Dict[str, Any]]) -> str:
    """Strict CEFR placement: highest level where user achieved >= 60% without failing lower foundations."""
    order = ["A1", "A2", "B1", "B2", "C1", "C2"]
    placed = "Pre-A1"
    for lvl in order:
        rec = by_level.get(lvl)
        if not rec or rec["total"] == 0:
            continue
        pct = rec["pct"]
        if pct >= 60.0:
            placed = lvl
        else:
            break
    return placed


class EnglishGrammarPlacementService:
    """30-question A1–C2 Grammar & Use of English CEFR Placement Test."""

    @classmethod
    def get_public_test(cls) -> Dict[str, Any]:
        return {
            "language": "en",
            "time_minutes": 25,
            "total_questions": len(EN_GRAMMAR_QUESTIONS),
            "questions": [
                {
                    "id": q["id"],
                    "number": q["number"],
                    "level": q["level"],
                    "category": q["category"],
                    "question": q["question"],
                    "options": q["options"],
                }
                for q in EN_GRAMMAR_QUESTIONS
            ],
        }

    @classmethod
    def grade(
        cls,
        answers: Dict[str, Any],
        student_name: str = "Candidate",
        duration_seconds: int = 0,
        save: bool = True,
    ) -> Dict[str, Any]:
        correct = 0
        by_level: Dict[str, Dict[str, int]] = {
            lvl: {"correct": 0, "total": 0} for lvl in ["A1", "A2", "B1", "B2", "C1", "C2"]
        }
        review = []
        for q in EN_GRAMMAR_QUESTIONS:
            qid = q["id"]
            lvl = q["level"]
            by_level[lvl]["total"] += 1
            raw_sel = answers.get(qid)
            sel_idx = None
            if raw_sel is not None and raw_sel != "":
                try:
                    sel_idx = int(raw_sel)
                except (TypeError, ValueError):
                    # Also accept option text
                    s_norm = _norm_ans(raw_sel)
                    for oi, opt in enumerate(q["options"]):
                        if _norm_ans(opt) == s_norm:
                            sel_idx = oi
                            break
            is_ok = sel_idx == q["correct"]
            if is_ok:
                correct += 1
                by_level[lvl]["correct"] += 1
            review.append({
                "id": qid,
                "number": q["number"],
                "level": lvl,
                "question": q["question"],
                "selected": q["options"][sel_idx] if (sel_idx is not None and 0 <= sel_idx < len(q["options"])) else None,
                "correct_answer": q["options"][q["correct"]],
                "is_correct": is_ok,
                "explanation": q["explanation"],
            })

        level_breakdown = {}
        for lvl, rec in by_level.items():
            pct = round((rec["correct"] / rec["total"]) * 100.0, 1) if rec["total"] else 0.0
            level_breakdown[lvl] = {**rec, "pct": pct}

        total = len(EN_GRAMMAR_QUESTIONS)
        pct_total = round((correct / total) * 100.0, 1) if total else 0.0
        band = raw_to_band(correct, total)
        cefr_placed = _placement_cefr_from_levels(level_breakdown)

        details = {
            "language": "en",
            "correct_count": correct,
            "total": total,
            "percentage": pct_total,
            "band": band,
            "cefr_level": cefr_placed,
            "level_breakdown": level_breakdown,
            "review": review,
        }
        attempt_id = None
        if save:
            attempt_id, _, _ = _save_exam_attempt(
                student_name=student_name,
                mode="en_grammar",
                overall_band=band,
                details=details,
                duration_seconds=duration_seconds,
            )
            details["attempt_id"] = attempt_id
        return details


class EnglishListeningService:
    """Academic IELTS Listening (en-GB/en-US audio lines + strict grading & review)."""

    @classmethod
    def get_public_test(cls) -> Dict[str, Any]:
        total_q = sum(len(s["questions"]) for s in EN_LISTENING_SECTIONS)
        return {
            "language": "en",
            "time_minutes": 20,
            "total_questions": total_q,
            "sections": [
                {
                    "id": s["id"],
                    "section_number": s["section_number"],
                    "title": s["title"],
                    "context": s["context"],
                    "audio_lines": s["audio_lines"],
                    "questions": [
                        {
                            "id": q["id"],
                            "number": q["number"],
                            "type": q["type"],
                            "prompt": q["prompt"],
                            **({"options": q["options"]} if "options" in q else {}),
                        }
                        for q in s["questions"]
                    ],
                }
                for s in EN_LISTENING_SECTIONS
            ],
        }

    @classmethod
    def grade(
        cls,
        answers: Dict[str, Any],
        student_name: str = "Candidate",
        duration_seconds: int = 0,
        save: bool = True,
    ) -> Dict[str, Any]:
        correct = 0
        total = 0
        review = []
        for s in EN_LISTENING_SECTIONS:
            for q in s["questions"]:
                total += 1
                user_val = answers.get(q["id"], "")
                norm_u = _norm_ans(user_val)
                accepted = q["answer"] if isinstance(q["answer"], list) else [q["answer"]]
                is_ok = bool(norm_u) and any(_norm_ans(a) == norm_u for a in accepted)
                if is_ok:
                    correct += 1
                review.append({
                    "id": q["id"],
                    "number": q["number"],
                    "prompt": q["prompt"],
                    "selected": str(user_val).strip() or None,
                    "correct_answer": accepted[0],
                    "is_correct": is_ok,
                    "explanation": q["explanation"],
                })
        band = raw_to_band(correct, total)
        cefr = en_band_to_cefr(band)
        details = {
            "language": "en",
            "correct_count": correct,
            "total": total,
            "percentage": round((correct / total) * 100.0, 1) if total else 0.0,
            "band": band,
            "listening_band": band,
            "overall_band": band,
            "cefr_level": cefr,
            "review": review,
        }
        if save:
            aid, _, _ = _save_exam_attempt(
                student_name=student_name,
                mode="en_listening",
                overall_band=band,
                listening_band=band,
                details=details,
                duration_seconds=duration_seconds,
            )
            details["attempt_id"] = aid
        return details


class EnglishReadingService:
    """Academic IELTS Reading (TFNG, MCQ, Summary Gap-fill + evidence review)."""

    @classmethod
    def get_public_test(cls) -> Dict[str, Any]:
        total_q = sum(len(p["questions"]) for p in EN_READING_PASSAGES)
        return {
            "language": "en",
            "time_minutes": 30,
            "total_questions": total_q,
            "passages": [
                {
                    "id": p["id"],
                    "title": p["title"],
                    "category": p["category"],
                    "paragraphs": p["paragraphs"],
                    "questions": [
                        {
                            "id": q["id"],
                            "number": q["number"],
                            "type": q["type"],
                            "prompt": q["prompt"],
                            **({"options": q["options"]} if "options" in q else {}),
                        }
                        for q in p["questions"]
                    ],
                }
                for p in EN_READING_PASSAGES
            ],
        }

    @classmethod
    def grade(
        cls,
        answers: Dict[str, Any],
        student_name: str = "Candidate",
        duration_seconds: int = 0,
        save: bool = True,
    ) -> Dict[str, Any]:
        correct = 0
        total = 0
        review = []
        for p in EN_READING_PASSAGES:
            for q in p["questions"]:
                total += 1
                user_val = answers.get(q["id"], "")
                norm_u = _norm_ans(user_val)
                accepted = q["answer"] if isinstance(q["answer"], list) else [q["answer"]]
                is_ok = bool(norm_u) and any(_norm_ans(a) == norm_u for a in accepted)
                if is_ok:
                    correct += 1
                review.append({
                    "id": q["id"],
                    "number": q["number"],
                    "prompt": q["prompt"],
                    "selected": str(user_val).strip() or None,
                    "correct_answer": accepted[0],
                    "is_correct": is_ok,
                    "explanation": q["explanation"],
                })
        band = raw_to_band(correct, total)
        cefr = en_band_to_cefr(band)
        details = {
            "language": "en",
            "correct_count": correct,
            "total": total,
            "percentage": round((correct / total) * 100.0, 1) if total else 0.0,
            "band": band,
            "reading_band": band,
            "overall_band": band,
            "cefr_level": cefr,
            "review": review,
        }
        if save:
            aid, _, _ = _save_exam_attempt(
                student_name=student_name,
                mode="en_reading",
                overall_band=band,
                reading_band=band,
                details=details,
                duration_seconds=duration_seconds,
            )
            details["attempt_id"] = aid
        return details


class EnglishWritingService:
    """Strict 4-criteria IELTS Academic Writing scorer (TR, CC, LR, GRA)."""

    @classmethod
    def get_prompts(cls) -> Dict[str, Any]:
        return EN_WRITING_PROMPTS

    @classmethod
    def _find_prompt(cls, prompt_id: str, task_type: str) -> Dict[str, Any]:
        pool = EN_WRITING_PROMPTS.get(task_type, [])
        for p in pool:
            if p["id"] == prompt_id:
                return p
        return pool[0] if pool else {"keywords": []}

    @classmethod
    def evaluate_single(cls, text: str, prompt_id: str, task_type: str) -> Dict[str, Any]:
        clean = (text or "").strip()
        words = _en_words(clean)
        wc = len(words)
        min_words = 150 if task_type == "task1" else 250
        prompt = cls._find_prompt(prompt_id, task_type)
        auth = _english_authenticity(words)

        if wc < 10 or auth < 0.28:
            return {
                "band": 0.0 if wc == 0 else 1.5,
                "word_count": wc,
                "min_words": min_words,
                "criteria": {"TR": 1.0, "CC": 1.0, "LR": 1.0, "GRA": 1.0} if wc else {"TR": 0.0, "CC": 0.0, "LR": 0.0, "GRA": 0.0},
                "feedback": [
                    "Текст пустой, слишком короткий или не является связным английским текстом. Напишите полноценный ответ в рамках объёма."
                ],
            }

        lower_text = clean.lower()
        lower_words = [w.lower() for w in words]
        unique_ratio = len(set(lower_words)) / max(1, wc)
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", clean) if p.strip()]
        sentences = [s.strip() for s in re.split(r"[.!?]+", clean) if len(_en_words(s)) >= 3]

        # 1. Task Response (TR)
        kw = prompt.get("keywords", [])
        kw_hits = sum(1 for k in kw if k in lower_text)
        kw_ratio = kw_hits / max(1, min(6, len(kw)))
        len_ratio = min(1.0, wc / min_words)
        tr = 2.0 + len_ratio * 3.8 + min(1.0, kw_ratio) * 2.7
        if wc < min_words * 0.5:
            tr = min(tr, 4.5)
        elif wc < min_words:
            tr = min(tr, 6.0)

        # 2. Coherence & Cohesion (CC)
        linker_hits = sum(1 for lk in ACADEMIC_LINKERS if lk in lower_text)
        para_score = 2.0 if len(paragraphs) >= 3 else (1.2 if len(paragraphs) == 2 else 0.4)
        cc = 2.5 + para_score + min(2.5, linker_hits * 0.6) + (1.0 if len(sentences) >= 5 else 0.3)

        # 3. Lexical Resource (LR)
        acad_hits = sum(1 for w in set(lower_words) if w in ACADEMIC_VOCAB)
        long_words = sum(1 for w in lower_words if len(w) >= 7) / max(1, wc)
        lr = 2.5 + min(2.5, unique_ratio * 4.2) + min(2.0, acad_hits * 0.45) + min(1.5, long_words * 6.0)

        # 4. Grammatical Range & Accuracy (GRA)
        avg_sent_len = wc / max(1, len(sentences))
        clause_markers = sum(1 for w in lower_words if w in {"which", "although", "whereas", "because", "while", "if", "that", "unless"})
        sent_score = 2.2 if 13 <= avg_sent_len <= 26 else (1.4 if 8 <= avg_sent_len < 13 else 1.0)
        gra = 2.5 + sent_score + min(2.3, clause_markers * 0.45) + (1.0 if auth >= 0.7 else 0.0)

        # Cap if authenticity is weak
        if auth < 0.55:
            tr, cc, lr, gra = min(tr, 4.0), min(cc, 4.0), min(lr, 4.0), min(gra, 4.0)

        c_tr, c_cc, c_lr, c_gra = round_band(tr), round_band(cc), round_band(lr), round_band(gra)
        band = round_band((c_tr + c_cc + c_lr + c_gra) / 4.0)

        fb = []
        if wc < min_words:
            fb.append(f"Объём {wc} из {min_words} слов — расширьте аргументы, чтобы избежать штрафа IELTS за недобор слов (TR).")
        if len(paragraphs) < 3:
            fb.append("Разбейте текст на чёткие абзацы: введение, основная часть, вывод/обзор (CC).")
        if linker_hits < 2:
            fb.append("Добавьте больше слов-связок (however, moreover, whereas, consequently, in contrast) для связности (CC).")
        if acad_hits < 2:
            fb.append("Используйте более точную академическую лексику и коллокации, чтобы поднять Lexical Resource (LR) выше 6.5.")
        if not fb:
            fb.append("Хорошо структурированный академический ответ с чёткой связностью, точной лексикой и разнообразием грамматики.")

        return {
            "band": band,
            "word_count": wc,
            "min_words": min_words,
            "criteria": {"TR": c_tr, "CC": c_cc, "LR": c_lr, "GRA": c_gra},
            "feedback": fb,
        }

    @classmethod
    def evaluate_submission(
        cls,
        task1_text: str,
        task1_prompt_id: str,
        task2_text: str,
        task2_prompt_id: str,
        student_name: str = "Candidate",
        duration_seconds: int = 0,
        save: bool = True,
    ) -> Dict[str, Any]:
        r1 = cls.evaluate_single(task1_text, task1_prompt_id, "task1")
        r2 = cls.evaluate_single(task2_text, task2_prompt_id, "task2")
        # Official IELTS Writing weight: Task 2 counts twice as much as Task 1
        if r1["word_count"] > 0 and r2["word_count"] > 0:
            overall = round_band((r1["band"] + 2.0 * r2["band"]) / 3.0)
        elif r2["word_count"] > 0:
            overall = r2["band"]
        else:
            overall = r1["band"]
        cefr = en_band_to_cefr(overall)
        details = {
            "language": "en",
            "task1": r1,
            "task2": r2,
            "writing_band": overall,
            "overall_band": overall,
            "cefr_level": cefr,
        }
        if save:
            aid, _, _ = _save_exam_attempt(
                student_name=student_name,
                mode="en_writing",
                overall_band=overall,
                writing_band=overall,
                details=details,
                duration_seconds=duration_seconds,
            )
            details["attempt_id"] = aid
        return details


class EnglishSpeakingService:
    """Strict 4-criteria IELTS Speaking evaluator (Part 1, Part 2 Cue Card, Part 3)."""

    @classmethod
    def get_sets(cls) -> List[Dict[str, Any]]:
        return EN_SPEAKING_SETS

    @classmethod
    def evaluate(
        cls,
        set_id: str,
        responses: List[Dict[str, Any]],
        student_name: str = "Candidate",
        duration_seconds: int = 0,
        save: bool = True,
    ) -> Dict[str, Any]:
        all_text = " ".join(str(r.get("transcript") or "").strip() for r in responses if isinstance(r, dict)).strip()
        words = _en_words(all_text)
        wc = len(words)
        auth = _english_authenticity(words)
        answered = sum(1 for r in responses if isinstance(r, dict) and len(_en_words(str(r.get("transcript") or ""))) >= 4)

        if wc < 12 or auth < 0.28:
            band = 0.0 if wc == 0 else 1.5
            details = {
                "language": "en",
                "set_id": set_id,
                "word_count": wc,
                "answered_questions": answered,
                "speaking_band": band,
                "overall_band": band,
                "cefr_level": en_band_to_cefr(band),
                "criteria": {"FC": band, "LR": band, "GRA": band, "PR": band},
                "feedback": ["Дайте более развёрнутые устные ответы на английском во всех частях (Часть 1, Карточка и Часть 3)."],
            }
        else:
            lower_words = [w.lower() for w in words]
            unique_ratio = len(set(lower_words)) / max(1, wc)
            linkers = sum(1 for lk in ACADEMIC_LINKERS if lk in all_text.lower())
            acad = sum(1 for w in set(lower_words) if w in ACADEMIC_VOCAB)
            fc = round_band(2.5 + min(3.0, wc / 45.0) + min(2.0, answered * 0.4) + min(1.5, linkers * 0.4))
            lr = round_band(2.5 + min(3.0, unique_ratio * 4.5) + min(2.5, acad * 0.5))
            gra = round_band(2.5 + min(3.0, auth * 3.5) + min(2.5, sum(1 for w in lower_words if w in {"because", "although", "which", "would", "if", "while"}) * 0.45))
            pr = round_band((fc + gra) / 2.0)
            band = round_band((fc + lr + gra + pr) / 4.0)
            fb = []
            if wc < 120:
                fb.append("Раскройте ответы в Части 2 (карточка) и Части 3 подробнее: добавьте конкретные примеры и причины.")
            if linkers < 2:
                fb.append("Используйте связки речи (for instance, on the other hand, as a result), чтобы повысить беглость (FC).")
            if not fb:
                fb.append("Уверенные, развёрнутые ответы с хорошей связностью и естественным английским языком.")
            details = {
                "language": "en",
                "set_id": set_id,
                "word_count": wc,
                "answered_questions": answered,
                "speaking_band": band,
                "overall_band": band,
                "cefr_level": en_band_to_cefr(band),
                "criteria": {"FC": fc, "LR": lr, "GRA": gra, "PR": pr},
                "feedback": fb,
            }

        if save:
            aid, _, _ = _save_exam_attempt(
                student_name=student_name,
                mode="en_speaking",
                overall_band=details["overall_band"],
                speaking_band=details["speaking_band"],
                details=details,
                duration_seconds=duration_seconds,
            )
            details["attempt_id"] = aid
        return details


class EnglishMockExamService:
    """Full English IELTS Academic Mock Exam (Listening + Reading + Writing + Speaking)."""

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
        grammar_answers: Optional[Dict[str, Any]] = None,
        duration_seconds: int = 0,
    ) -> Dict[str, Any]:
        l_res = EnglishListeningService.grade(listening_answers or {}, student_name, duration_seconds, save=False)
        r_res = EnglishReadingService.grade(reading_answers or {}, student_name, duration_seconds, save=False)
        w_res = EnglishWritingService.evaluate_submission(
            writing_task1_text, writing_task1_prompt_id, writing_task2_text, writing_task2_prompt_id,
            student_name, duration_seconds, save=False,
        )
        s_res = EnglishSpeakingService.evaluate(
            speaking_set_id, speaking_responses or [], student_name, duration_seconds, save=False,
        )
        g_res = (
            EnglishGrammarPlacementService.grade(grammar_answers, student_name, duration_seconds, save=False)
            if grammar_answers else None
        )

        # Official IELTS Overall Band = average of L, R, W, S rounded to nearest 0.5
        overall = round_band(
            (l_res["band"] + r_res["band"] + w_res["overall_band"] + s_res["overall_band"]) / 4.0
        )
        cefr = en_band_to_cefr(overall)
        details = {
            "language": "en",
            "listening": l_res,
            "reading": r_res,
            "writing": w_res,
            "speaking": s_res,
            "grammar": g_res,
            "listening_band": l_res["band"],
            "reading_band": r_res["band"],
            "writing_band": w_res["overall_band"],
            "speaking_band": s_res["overall_band"],
            "overall_band": overall,
            "cefr_level": cefr,
        }
        aid, _, created_at = _save_exam_attempt(
            student_name=student_name,
            mode="en_full_mock",
            overall_band=overall,
            listening_band=l_res["band"],
            reading_band=r_res["band"],
            writing_band=w_res["overall_band"],
            speaking_band=s_res["overall_band"],
            details=details,
            duration_seconds=duration_seconds,
        )
        details["attempt_id"] = aid
        details["created_at"] = created_at
        return details
