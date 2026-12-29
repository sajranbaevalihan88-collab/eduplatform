"""Pure unit tests for apps.school.services.kundoluk_calc (MoES KR grading & Simonov SOU)."""
from datetime import date
from types import SimpleNamespace

from django.test import SimpleTestCase

from apps.school.services.kundoluk_calc import (
    calc_non_quarter_stats,
    calc_student_quarter_stats,
    compute_achievement_metrics,
    default_academic_year_name,
    pct_to_kr_grade,
    quarter_for_date,
    round_grade,
)


class KundolukCalcUnitTests(SimpleTestCase):
    def test_round_grade_half_up_boundaries(self):
        self.assertIsNone(round_grade(None))
        self.assertEqual(round_grade(4.50), 5)
        self.assertEqual(round_grade(4.49), 4)
        self.assertEqual(round_grade(3.50), 4)
        self.assertEqual(round_grade(3.49), 3)
        self.assertEqual(round_grade(2.50), 3)
        self.assertEqual(round_grade(2.49), 2)

    def test_pct_to_kr_grade_scale(self):
        self.assertIsNone(pct_to_kr_grade(None))
        self.assertEqual(pct_to_kr_grade(85), 5)
        self.assertEqual(pct_to_kr_grade(84.9), 4)
        self.assertEqual(pct_to_kr_grade(70), 4)
        self.assertEqual(pct_to_kr_grade(50), 3)
        self.assertEqual(pct_to_kr_grade(49.9), 2)

    def test_simonov_sou_and_zero_division_guard(self):
        empty = compute_achievement_metrics(0, 0, 0, 0, 0, 0)
        self.assertEqual(empty, {'quality_pct': 0.0, 'passing_pct': 0.0, 'sou_pct': 0.0})

        # 2x5, 1x4, 1x3, 0x2, 0xns out of 4 -> quality=75.0, passing=100.0, sou=(200+64+36)/4=75.0
        m = compute_achievement_metrics(2, 1, 1, 0, 0, 4)
        self.assertEqual(m['quality_pct'], 75.0)
        self.assertEqual(m['passing_pct'], 100.0)
        self.assertEqual(m['sou_pct'], 75.0)

    def test_weighted_quarter_stats_and_double_grade_and_invalid_weight(self):
        entries = [
            SimpleNamespace(attendance='', work_type='regular', lesson_id=None, weight=1.0, grade=5, grade2=4),
            SimpleNamespace(attendance='late', work_type='control', lesson_id=None, weight=2.0, grade=3, grade2=None),
            SimpleNamespace(attendance='absent', work_type='regular', lesson_id=None, weight=float('nan'), grade=None, grade2=None),
        ]
        stats = calc_student_quarter_stats(entries, min_grades=3)
        # Weighted: (5*1 + 4*1 + 3*2) / (1 + 1 + 2) = 15 / 4 = 3.75 -> suggested 4
        self.assertEqual(stats['grades_count'], 3)
        self.assertTrue(stats['meets_min_grades'])
        self.assertEqual(stats['weighted_avg'], 3.75)
        self.assertEqual(stats['suggested_grade'], 4)
        self.assertEqual(stats['absences'], 1)
        self.assertEqual(stats['lates'], 1)

    def test_academic_year_and_quarter_for_date_and_final_grade(self):
        self.assertEqual(default_academic_year_name(date(2026, 9, 1)), '2026-2027')
        self.assertEqual(default_academic_year_name(date(2027, 2, 15)), '2026-2027')
        self.assertEqual(quarter_for_date(date(2026, 10, 15)), 1)
        self.assertEqual(quarter_for_date(date(2026, 12, 10)), 2)
        self.assertEqual(quarter_for_date(date(2027, 2, 1)), 3)
        self.assertEqual(quarter_for_date(date(2027, 4, 20)), 4)

        smap = {
            'q1': SimpleNamespace(grade=4),
            'q2': SimpleNamespace(grade=5),
            'annual': SimpleNamespace(grade=4),
            'state_exam': SimpleNamespace(grade=5),
        }
        fin = calc_non_quarter_stats(smap, 'final')
        self.assertEqual(fin['weighted_avg'], 4.5)
        self.assertEqual(fin['suggested_grade'], 5)
