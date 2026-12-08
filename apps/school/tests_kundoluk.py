"""Тесты модуля Э-Күндөлүк: журнал, веса, правило >=3 оценок, формулы СОУ/качества,
подгруппы, характеристики, БУП, уведомления, экспорт CSV и строгий RBAC."""
from datetime import date

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import ParentLink
from apps.assessments.models import Test, TestAttempt
from apps.catalog.models import Subject
from apps.classroom.models import Classroom, Enrollment
from apps.school.models import Attendance, JournalEntry, JournalLesson, LessonSlot, QuarterGrade

User = get_user_model()


class KundolukAPITests(TestCase):
    def setUp(self):
        self.teacher = User.objects.create_user(username='t_kund', password='Password123!', role='teacher', first_name='Гулиза')
        self.other_teacher = User.objects.create_user(username='t_other', password='Password123!', role='teacher')
        self.stu1 = User.objects.create_user(username='stu_one', password='Password123!', role='student', first_name='Айбек')
        self.stu2 = User.objects.create_user(username='stu_two', password='Password123!', role='student', first_name='Алина')
        self.stu3 = User.objects.create_user(username='stu_three', password='Password123!', role='student', first_name='Тимур')
        self.parent = User.objects.create_user(username='par_one', password='Password123!', role='parent')
        ParentLink.objects.create(parent=self.parent, student=self.stu1)

        self.subj = Subject.objects.create(name='Алгебра', slug='algebra-test', icon='📐', color='#3B82F6')
        self.room = Classroom.objects.create(title='9А', subject=self.subj, owner=self.teacher)
        for s in (self.stu1, self.stu2, self.stu3):
            Enrollment.objects.create(classroom=self.room, student=s, status='active', access_granted=True)

        self.api = APIClient()

    def _auth(self, user):
        self.api.force_authenticate(user=user)

    def test_bootstrap_and_journal_weighted_grading_and_min3_rule(self):
        self._auth(self.teacher)

        # 1. Bootstrap auto-creates academic year & 4 quarters
        r = self.api.get('/api/kundoluk/bootstrap/')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data['can_edit'])
        self.assertEqual(len(r.data['academic_years'][0]['quarters']), 4)
        year = r.data['current_year']

        # 2. Create 2 lessons: regular (weight 1.0) and control (weight 2.0)
        l1 = self.api.post('/api/kundoluk/lesson_save/', {
            'classroom': self.room.id, 'academic_year': year, 'quarter': 1,
            'date': '2026-09-10', 'lesson_num': 1, 'work_type': 'regular',
            'topic': 'Квадратные уравнения', 'homework': '§12 №1-5',
        }, format='json')
        self.assertEqual(l1.status_code, 200)
        l1_id = l1.data['id']

        l2 = self.api.post('/api/kundoluk/lesson_save/', {
            'classroom': self.room.id, 'academic_year': year, 'quarter': 1,
            'date': '2026-09-12', 'lesson_num': 2, 'work_type': 'control',
            'topic': 'Контрольная работа №1',
        }, format='json')
        self.assertEqual(l2.status_code, 200)
        l2_id = l2.data['id']

        # 3. stu1 gets dual grade 4/5 (weight 1.0 each) + control 5 (weight 2.0)
        # Weighted avg = (4*1 + 5*1 + 5*2) / (1+1+2) = 19/4 = 4.75 -> suggested 5, count = 3 (>=3!)
        e1 = self.api.post('/api/kundoluk/entry_save/', {
            'lesson': l1_id, 'student': self.stu1.id, 'grade': 4, 'grade2': 5, 'comment': 'Молодец',
        }, format='json')
        self.assertEqual(e1.status_code, 200)
        e2 = self.api.post('/api/kundoluk/entry_save/', {
            'lesson': l2_id, 'student': self.stu1.id, 'grade': 5, 'work_type': 'control', 'weight': 2.0,
        }, format='json')
        self.assertEqual(e2.status_code, 200)

        # stu2 gets only 2 grades (4 and 5 -> avg 4.50 -> exact half-up rounds to 5!), but < 3 grades!
        self.api.post('/api/kundoluk/entry_save/', {
            'lesson': l1_id, 'student': self.stu2.id, 'grade': 4, 'work_type': 'regular', 'weight': 1.0,
        }, format='json')
        self.api.post('/api/kundoluk/entry_save/', {
            'lesson': l2_id, 'student': self.stu2.id, 'grade': 5, 'work_type': 'regular', 'weight': 1.0,
        }, format='json')

        # stu3 gets absent -> must sync to apps.school.Attendance
        self.api.post('/api/kundoluk/entry_save/', {
            'lesson': l1_id, 'student': self.stu3.id, 'attendance': 'absent',
        }, format='json')
        self.assertTrue(
            Attendance.objects.filter(classroom=self.room, student=self.stu3, date=date(2026, 9, 10), status='absent').exists()
        )

        # 4. Check journal grid live calculations
        jr = self.api.get('/api/kundoluk/journal/', {'classroom': self.room.id, 'academic_year': year, 'quarter': 1})
        self.assertEqual(jr.status_code, 200)
        st1 = jr.data['student_stats'][str(self.stu1.id)]
        st2 = jr.data['student_stats'][str(self.stu2.id)]
        self.assertEqual(st1['grades_count'], 3)
        self.assertEqual(st1['weighted_avg'], 4.75)
        self.assertEqual(st1['suggested_grade'], 5)
        self.assertTrue(st1['meets_min_grades'])

        # Half-up check on 4.50 -> 5 (not 4!)
        self.assertEqual(st2['grades_count'], 2)
        self.assertEqual(st2['weighted_avg'], 4.5)
        self.assertEqual(st2['suggested_grade'], 5)
        self.assertFalse(st2['meets_min_grades'])

        # 5. Auto-fill quarter grades without force: applies only stu1 (3 grades), skips stu2 & stu3!
        af = self.api.post('/api/kundoluk/quarter_auto_fill/', {
            'classroom': self.room.id, 'academic_year': year, 'period': 'q1', 'force': False,
        }, format='json')
        self.assertEqual(af.status_code, 200)
        self.assertEqual(af.data['applied'], 1)
        self.assertEqual(af.data['skipped_low_grades'], 2)
        self.assertTrue(QuarterGrade.objects.filter(student=self.stu1, period='q1', grade=5).exists())
        self.assertFalse(QuarterGrade.objects.filter(student=self.stu2, period='q1').exists())

    def test_exact_ministry_sou_quality_passing_formulas(self):
        self._auth(self.teacher)
        year = self.api.get('/api/kundoluk/bootstrap/').data['current_year']

        # Assign Q1 grades: stu1=5, stu2=4, stu3=3 -> N=3
        # Quality = (1+1)/3*100 = 66.7%, Passing = 3/3*100 = 100.0%, SOU = (100+64+36)/3 = 66.7%
        for stu, gr in ((self.stu1, 5), (self.stu2, 4), (self.stu3, 3)):
            r = self.api.post('/api/kundoluk/quarter_grade_save/', {
                'classroom': self.room.id, 'academic_year': year, 'period': 'q1',
                'student': stu.id, 'grade': gr,
            }, format='json')
            self.assertEqual(r.status_code, 200)

        an = self.api.get('/api/kundoluk/analytics/', {'academic_year': year, 'quarter': 1})
        self.assertEqual(an.status_code, 200)
        row = an.data['achievement']['rows'][0]
        self.assertEqual(row['n5'], 1)
        self.assertEqual(row['n4'], 1)
        self.assertEqual(row['n3'], 1)
        self.assertEqual(row['quality_pct'], 66.7)
        self.assertEqual(row['passing_pct'], 100.0)
        self.assertEqual(row['sou_pct'], 66.7)

        # Grading completion should be 3/3 = 100.0%
        gp = an.data['grading_percentage']['rows'][0]
        self.assertEqual(gp['completion_pct'], 100.0)

    def test_sync_test_grades_and_schedule_generation(self):
        self._auth(self.teacher)
        year = self.api.get('/api/kundoluk/bootstrap/').data['current_year']

        # Schedule slot Mon lesson 1 -> generate 1 week
        LessonSlot.objects.create(classroom=self.room, weekday=1, num=1, subject=self.subj, room='204')
        gen = self.api.post('/api/kundoluk/generate_lessons/', {
            'classroom': self.room.id, 'academic_year': year, 'quarter': 1,
            'start_date': '2026-09-07', 'end_date': '2026-09-14',
        }, format='json')
        self.assertEqual(gen.status_code, 200)
        self.assertEqual(gen.data['created'], 2)  # Sept 7 & Sept 14 (both Mondays)

        # Attach EduPlatform Test and sync attempts into journal column
        # ВАЖНО: TestAttempt.score хранит процент 0..100, а max_score — сумму баллов (напр. 10)
        test_obj = Test.objects.create(title='Алгебра КР', owner=self.teacher, subject=self.subj)
        TestAttempt.objects.create(test=test_obj, user=self.stu1, score=90, max_score=10, passed=True)
        TestAttempt.objects.create(test=test_obj, user=self.stu2, score=72, max_score=10, passed=True)
        TestAttempt.objects.create(test=test_obj, user=self.stu3, score=45, max_score=10, passed=False)

        jl = JournalLesson.objects.filter(classroom=self.room).first()
        jl.linked_test = test_obj
        jl.save()

        sync = self.api.post('/api/kundoluk/sync_test_grades/', {'lesson_id': jl.id}, format='json')
        self.assertEqual(sync.status_code, 200)
        self.assertEqual(sync.data['synced'], 3)
        self.assertEqual(JournalEntry.objects.get(lesson=jl, student=self.stu1).grade, 5)
        self.assertEqual(JournalEntry.objects.get(lesson=jl, student=self.stu2).grade, 4)
        self.assertEqual(JournalEntry.objects.get(lesson=jl, student=self.stu3).grade, 2)
        self.assertIn('45%', JournalEntry.objects.get(lesson=jl, student=self.stu3).comment)

    def test_subgroups_homeroom_bop_notices_and_csv_exports(self):
        self._auth(self.teacher)
        year = self.api.get('/api/kundoluk/bootstrap/').data['current_year']

        # Subgroups
        sg = self.api.post('/api/kundoluk/subgroup_save/', {
            'classroom': self.room.id, 'name': 'Подгруппа 1', 'student_ids': [self.stu1.id, self.stu2.id],
        }, format='json')
        self.assertEqual(sg.status_code, 200)
        self.assertEqual(len(sg.data['student_ids']), 2)

        # Characterization
        ch = self.api.post('/api/kundoluk/characterization_save/', {
            'classroom': self.room.id, 'academic_year': year, 'student': self.stu1.id,
            'text': 'Старательный ученик, победитель олимпиады.',
        }, format='json')
        self.assertEqual(ch.status_code, 200)

        # Seed BOP & Notices
        sb = self.api.post('/api/kundoluk/seed_bop/')
        self.assertEqual(sb.status_code, 200)
        self.assertGreater(sb.data['total'], 5)

        nt = self.api.post('/api/kundoluk/notice_save/', {
            'title': 'Родительское собрание', 'body': 'В пятницу в 17:00',
            'notice_type': 'meeting', 'target_scope': 'all',
        }, format='json')
        self.assertEqual(nt.status_code, 200)

        # CSV export (BOM + ;)
        for ttype in ('journal', 'topics', 'quarter', 'achievement', 'attendance', 'tabel'):
            ex = self.api.get('/api/kundoluk/export_csv/', {
                'type': ttype, 'classroom': self.room.id, 'academic_year': year, 'quarter': 1,
            })
            self.assertEqual(ex.status_code, 200, f'Failed CSV export for {ttype}')
            self.assertTrue(ex.content.decode('utf-8').startswith('\ufeff'))

    def test_strict_rbac_for_student_parent_and_other_teacher(self):
        # Other teacher cannot write to self.room
        self._auth(self.other_teacher)
        r = self.api.post('/api/kundoluk/lesson_save/', {
            'classroom': self.room.id, 'date': '2026-09-15', 'lesson_num': 1,
        }, format='json')
        self.assertEqual(r.status_code, 403)

        # Student cannot create lessons or access analytics
        self._auth(self.stu1)
        self.assertEqual(self.api.post('/api/kundoluk/lesson_save/', {'classroom': self.room.id, 'date': '2026-09-15'}).status_code, 403)
        self.assertEqual(self.api.get('/api/kundoluk/analytics/').status_code, 403)

        # Student can read own diary and cannot spoof ?student=stu_two
        sd = self.api.get('/api/kundoluk/student_diary/', {'student': self.stu2.username})
        self.assertEqual(sd.status_code, 200)
        self.assertEqual(sd.data['student']['id'], self.stu1.id)  # forced to self!

        # Parent can read linked child (stu1) but gets 403 for unlinked child (stu2)
        self._auth(self.parent)
        ok_p = self.api.get('/api/kundoluk/student_diary/', {'student': self.stu1.username})
        self.assertEqual(ok_p.status_code, 200)
        self.assertEqual(ok_p.data['student']['id'], self.stu1.id)
        bad_p = self.api.get('/api/kundoluk/student_diary/', {'student': self.stu2.username})
        self.assertEqual(bad_p.status_code, 403)

    def test_security_hardening_and_edge_cases(self):
        from apps.school.models import AcademicYear, QuarterPeriod, Textbook

        # 1. IDOR: other_teacher cannot attach teacher's private test to own lesson
        priv_test = Test.objects.create(title='Секретный экзамен', owner=self.teacher, subject=self.subj, is_public=False)
        other_room = Classroom.objects.create(title='9Б Чужой', subject=self.subj, owner=self.other_teacher)
        Enrollment.objects.create(classroom=other_room, student=self.stu1, status='active', access_granted=True)

        self._auth(self.other_teacher)
        idor_r = self.api.post('/api/kundoluk/lesson_save/', {
            'classroom': other_room.id, 'date': '2026-09-20', 'lesson_num': 1, 'linked_test': priv_test.id,
        }, format='json')
        self.assertEqual(idor_r.status_code, 403)

        # 2. Cross-teacher privacy: other_teacher's homeroom & student_diary must NOT leak self.room grades
        self._auth(self.teacher)
        year = self.api.get('/api/kundoluk/bootstrap/').data['current_year']
        self.api.post('/api/kundoluk/quarter_grade_save/', {
            'classroom': self.room.id, 'academic_year': year, 'period': 'q1', 'student': self.stu1.id, 'grade': 5,
        }, format='json')

        self._auth(self.other_teacher)
        hr = self.api.get('/api/kundoluk/homeroom/', {'classroom': other_room.id, 'academic_year': year})
        self.assertEqual(hr.status_code, 200)
        self.assertEqual(hr.data['subjects'], [])  # Must not leak self.room's Algebra grades!

        sd = self.api.get('/api/kundoluk/student_diary/', {'student': self.stu1.id, 'academic_year': year, 'quarter': 1})
        self.assertEqual(sd.status_code, 200)
        self.assertEqual([t['classroom_id'] for t in sd.data['tabel']], [other_room.id])

        # 3. XSS: Textbook.url rejects javascript: and data: schemes
        self._auth(self.teacher)
        bad_url = self.api.post('/api/kundoluk/textbook_save/', {
            'title': 'Плохой учебник', 'url': 'javascript:alert(1)',
        }, format='json')
        self.assertEqual(bad_url.status_code, 400)

        # 4. Global seed_bop textbooks cannot be deleted by a non-admin teacher
        self.api.post('/api/kundoluk/seed_bop/')
        seeded_tb = Textbook.objects.filter(created_by__isnull=True).first()
        self.assertIsNotNone(seeded_tb)
        del_r = self.api.post('/api/kundoluk/textbook_delete/', {'id': seeded_tb.id}, format='json')
        self.assertEqual(del_r.status_code, 403)

        # 5. NaN / Inf / out-of-range weighted_avg & grades_count rejected cleanly (400, not 500!)
        for bad_payload in (
            {'weighted_avg': 'NaN'},
            {'weighted_avg': 'inf'},
            {'weighted_avg': 'abc'},
            {'weighted_avg': 999},
            {'grades_count': -5},
        ):
            r = self.api.post('/api/kundoluk/quarter_grade_save/', {
                'classroom': self.room.id, 'academic_year': year, 'period': 'q1',
                'student': self.stu1.id, 'grade': 5, **bad_payload,
            }, format='json')
            self.assertEqual(r.status_code, 400, f'Expected 400 for {bad_payload}')

        # 6. Malicious academic_year rejected & does not pollute global table
        before_cnt = AcademicYear.objects.count()
        self.assertEqual(self.api.get('/api/kundoluk/analytics/', {'academic_year': '2026-junk'}).status_code, 400)
        self.assertEqual(self.api.get('/api/kundoluk/analytics/', {'academic_year': '9999-10000'}).status_code, 400)
        self.assertEqual(AcademicYear.objects.count(), before_cnt)

        # 7. grade=None + grade2=5 auto-promotes to grade=5; clearing absent deletes synced Attendance!
        jl = self.api.post('/api/kundoluk/lesson_save/', {
            'classroom': self.room.id, 'academic_year': year, 'quarter': 1, 'date': '2026-09-22', 'lesson_num': 1,
        }, format='json').data
        self.api.post('/api/kundoluk/entry_save/', {'lesson': jl['id'], 'student': self.stu2.id, 'grade': None, 'grade2': 5}, format='json')
        e = JournalEntry.objects.get(lesson_id=jl['id'], student=self.stu2)
        self.assertEqual(e.grade, 5)
        self.assertIsNone(e.grade2)

        self.api.post('/api/kundoluk/entry_save/', {'lesson': jl['id'], 'student': self.stu3.id, 'attendance': 'absent'}, format='json')
        self.assertTrue(Attendance.objects.filter(classroom=self.room, student=self.stu3, date=date(2026, 9, 22)).exists())
        self.api.post('/api/kundoluk/entry_save/', {'lesson': jl['id'], 'student': self.stu3.id, 'grade': None, 'attendance': ''}, format='json')
        self.assertFalse(Attendance.objects.filter(classroom=self.room, student=self.stu3, date=date(2026, 9, 22)).exists())

        # 8. Locked quarter blocks non-admin writes
        qp = QuarterPeriod.objects.get(academic_year__name=year, number=1)
        qp.is_locked = True
        qp.save()
        locked_r = self.api.post('/api/kundoluk/entry_save/', {'lesson': jl['id'], 'student': self.stu1.id, 'grade': 5}, format='json')
        self.assertEqual(locked_r.status_code, 403)
        qp.is_locked = False
        qp.save()

        # 9. Paid classroom blocks parent with access_granted=False
        paid_room = Classroom.objects.create(title='Платный VIP', subject=self.subj, owner=self.teacher, is_paid=True, price=1000)
        Enrollment.objects.create(classroom=paid_room, student=self.stu1, status='pending', access_granted=False)
        self._auth(self.parent)
        pb = self.api.get('/api/kundoluk/bootstrap/').data
        self.assertNotIn(paid_room.id, [c['id'] for c in pb['classrooms']])

        # 10. Grading CSV export works + csv_safe neutralizes leading spaces before '='
        self._auth(self.teacher)
        gcsv = self.api.get('/api/kundoluk/export_csv/', {'type': 'grading', 'academic_year': year, 'quarter': 1})
        self.assertEqual(gcsv.status_code, 200)
        from apps.common.safety import csv_safe
        self.assertTrue(csv_safe(' =1+1').startswith("'"))
        self.assertTrue(csv_safe('\n=CMD()').startswith("'"))

    def test_homework_toggle_sync_and_permissions(self):
        """Галочки ДЗ сохраняются на сервере, видны ученику и родителю, чужим и родителю менять запрещено."""
        jl = JournalLesson.objects.create(
            classroom=self.room,
            subject=self.subj,
            teacher=self.teacher,
            date=date(2026, 9, 10),
            lesson_num=1,
            academic_year='2026-2027',
            quarter=1,
            topic='Уравнения',
            homework='Решить №10-15',
        )
        # Родитель не может переключать галочку ДЗ (403)
        self._auth(self.parent)
        r_par_toggle = self.api.post('/api/kundoluk/homework_toggle/', {'lesson_id': jl.id}, format='json')
        self.assertEqual(r_par_toggle.status_code, 403)

        # Посторонний ученик (не записан в класс) не может переключать (403)
        outsider = User.objects.create_user(username='stu_out_hw', password='p', role='student')
        self._auth(outsider)
        r_out = self.api.post('/api/kundoluk/homework_toggle/', {'lesson_id': jl.id}, format='json')
        self.assertEqual(r_out.status_code, 403)

        # Записанный ученик отмечает ДЗ выполненным -> синхронизируется в student_diary
        self._auth(self.stu1)
        r_ok = self.api.post('/api/kundoluk/homework_toggle/', {'lesson_id': jl.id, 'is_done': True}, format='json')
        self.assertEqual(r_ok.status_code, 200)
        self.assertTrue(r_ok.data['is_done'])

        r_diary_stu = self.api.get(
            '/api/kundoluk/student_diary/?academic_year=2026-2027&quarter=1&week_start=2026-09-10'
        )
        self.assertEqual(r_diary_stu.status_code, 200)
        hw_row = next(h for h in r_diary_stu.data['homeworks'] if h['id'] == jl.id)
        self.assertTrue(hw_row['hw_done'])

        # Родитель видит, что ребёнок отметил ДЗ выполненным
        self._auth(self.parent)
        r_diary_par = self.api.get(
            f'/api/kundoluk/student_diary/?student={self.stu1.username}&academic_year=2026-2027&quarter=1&week_start=2026-09-10'
        )
        self.assertEqual(r_diary_par.status_code, 200)
        hw_row_par = next(h for h in r_diary_par.data['homeworks'] if h['id'] == jl.id)
        self.assertTrue(hw_row_par['hw_done'])

        # Снятие отметки учеником
        self._auth(self.stu1)
        r_off = self.api.post('/api/kundoluk/homework_toggle/', {'lesson_id': jl.id, 'is_done': False}, format='json')
        self.assertEqual(r_off.status_code, 200)
        self.assertFalse(r_off.data['is_done'])
