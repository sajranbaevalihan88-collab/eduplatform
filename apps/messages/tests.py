"""Role-isolation tests for apps.messages (parent <-> child's teacher / admin only)."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import ParentLink
from apps.classroom.models import Classroom, Enrollment

User = get_user_model()


class MessagesRoleIsolationTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='msg_admin', password='StrongPassword123!', role='admin', is_staff=True
        )
        self.teacher_a = User.objects.create_user(
            username='msg_teacher_a', password='StrongPassword123!', role='teacher'
        )
        self.teacher_b = User.objects.create_user(
            username='msg_teacher_b', password='StrongPassword123!', role='teacher'
        )
        self.student = User.objects.create_user(
            username='msg_student', password='StrongPassword123!', role='student'
        )
        self.parent = User.objects.create_user(
            username='msg_parent', password='StrongPassword123!', role='parent'
        )
        ParentLink.objects.create(parent=self.parent, student=self.student)
        room = Classroom.objects.create(title='8-A Math', owner=self.teacher_a)
        Enrollment.objects.create(classroom=room, student=self.student, status='active', access_granted=True)

    def _client(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    def test_student_cannot_send_direct_messages(self):
        r = self._client(self.student).post('/api/messages/', {
            'recipient': self.teacher_a.id,
            'text': 'Привет учитель',
        })
        self.assertEqual(r.status_code, 403)

    def test_parent_can_message_child_teacher_and_admin_but_not_unrelated_teacher(self):
        r_ok = self._client(self.parent).post('/api/messages/', {
            'recipient': self.teacher_a.id,
            'text': 'Здравствуйте! Как успеваемость?',
        })
        self.assertEqual(r_ok.status_code, 201)

        r_admin = self._client(self.parent).post('/api/messages/', {
            'recipient': self.admin.id,
            'text': 'Вопрос по расписанию',
        })
        self.assertEqual(r_admin.status_code, 201)

        r_bad = self._client(self.parent).post('/api/messages/', {
            'recipient': self.teacher_b.id,
            'text': 'Чужой учитель',
        })
        self.assertEqual(r_bad.status_code, 403)

    def test_teacher_can_reply_to_linked_parent(self):
        r = self._client(self.teacher_a).post('/api/messages/', {
            'recipient': self.parent.id,
            'text': 'Всё отлично, оценка 5!',
        })
        self.assertEqual(r.status_code, 201)
