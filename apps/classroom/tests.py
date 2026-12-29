"""Unit and access-control tests for apps.classroom (invite join, paid QR gating, RBAC)."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.classroom.models import Classroom, Enrollment

User = get_user_model()


class ClassroomSecurityAndFlowTests(TestCase):
    def setUp(self):
        self.teacher = User.objects.create_user(
            username='cls_teacher', password='StrongPassword123!', role='teacher'
        )
        self.student = User.objects.create_user(
            username='cls_student', password='StrongPassword123!', role='student'
        )
        self.outsider = User.objects.create_user(
            username='cls_outsider', password='StrongPassword123!', role='student'
        )

    def _client(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    def test_student_cannot_create_classroom_but_teacher_can(self):
        r_stu = self._client(self.student).post('/api/classrooms/', {'title': 'Hack Class'})
        self.assertEqual(r_stu.status_code, 403)

        r_tch = self._client(self.teacher).post('/api/classrooms/', {'title': '9-А Физика'})
        self.assertEqual(r_tch.status_code, 201)
        room = Classroom.objects.get(pk=r_tch.data['id'])
        self.assertEqual(len(room.invite_code), 7)
        self.assertIn('-', room.code_fmt)

    def test_join_free_and_paid_classroom_access_gating(self):
        free_room = Classroom.objects.create(title='Free Math', owner=self.teacher, is_paid=False)
        paid_room = Classroom.objects.create(
            title='Paid IELTS', owner=self.teacher, is_paid=True, price=2500
        )

        # Student joins free room by invite code -> immediate access
        r_join = self._client(self.student).post('/api/classrooms/join/', {'code': free_room.invite_code})
        self.assertIn(r_join.status_code, (200, 201))
        self.assertTrue(free_room.has_access(self.student))
        self.assertFalse(free_room.has_access(self.outsider))

        # Paid classroom: pending enrollment has NO access until teacher approves
        enr = Enrollment.objects.create(
            classroom=paid_room, student=self.student, status='pending', access_granted=False
        )
        self.assertTrue(paid_room.is_member(self.student))
        self.assertFalse(paid_room.has_access(self.student))

        enr.access_granted = True
        enr.status = 'active'
        enr.save()
        self.assertTrue(paid_room.has_access(self.student))

    def test_outsider_cannot_view_unjoined_classroom_detail(self):
        room = Classroom.objects.create(title='Private 10-B', owner=self.teacher)
        r = self._client(self.outsider).get(f'/api/classrooms/{room.id}/')
        self.assertIn(r.status_code, (403, 404))
