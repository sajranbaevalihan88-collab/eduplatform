"""Tests for apps.assessments (answer key concealment, grading, Live Quiz/Mafia validation)."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.assessments.models import AnswerOption, Question, Test

User = get_user_model()


class AssessmentsSecurityAndGradingTests(TestCase):
    def setUp(self):
        self.teacher = User.objects.create_user(
            username='asm_teacher', password='StrongPassword123!', role='teacher'
        )
        self.student = User.objects.create_user(
            username='asm_student', password='StrongPassword123!', role='student'
        )
        self.test_obj = Test.objects.create(
            title='Законы Ньютона', owner=self.teacher, is_public=True, pass_score=50
        )
        self.q1 = Question.objects.create(test=self.test_obj, text='F = ?', type='single', points=2, order=1)
        self.opt_ok = AnswerOption.objects.create(question=self.q1, text='m * a', is_correct=True, order=1)
        self.opt_bad = AnswerOption.objects.create(question=self.q1, text='m / a', is_correct=False, order=2)

    def _client(self, user=None):
        c = APIClient()
        if user:
            c.force_authenticate(user=user)
        return c

    def test_student_and_guest_cannot_see_correct_answers(self):
        for actor in (None, self.student):
            r = self._client(actor).get(f'/api/tests/{self.test_obj.id}/')
            self.assertEqual(r.status_code, 200)
            opts = r.data['questions'][0]['options']
            for opt in opts:
                self.assertNotIn('is_correct', opt)

    def test_owner_sees_answer_keys(self):
        r = self._client(self.teacher).get(f'/api/tests/{self.test_obj.id}/')
        self.assertEqual(r.status_code, 200)
        opts = r.data['questions'][0]['options']
        self.assertTrue(any(opt.get('is_correct') is True for opt in opts))

    def test_student_cannot_create_or_delete_test(self):
        r_create = self._client(self.student).post('/api/tests/', {'title': 'Fake Test'})
        self.assertEqual(r_create.status_code, 403)
        r_del = self._client(self.student).delete(f'/api/tests/{self.test_obj.id}/')
        self.assertEqual(r_del.status_code, 403)

    def test_live_quiz_check_rejects_unknown_pin(self):
        r = self._client().get('/api/live-quiz/check/999999/')
        self.assertIn(r.status_code, (400, 404))
