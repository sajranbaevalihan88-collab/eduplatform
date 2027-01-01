"""Role-isolation tests for apps.messages:
- student <-> own classroom's teacher ONLY (strictly NO student<->student, NO unrelated teachers, NO admin/parent)
- teacher <-> own students, parents of own students, colleagues, admins
- parent <-> child's teachers / admin only."""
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
            username='msg_teacher_a', password='StrongPassword123!', role='teacher', first_name='Алмаз'
        )
        self.teacher_b = User.objects.create_user(
            username='msg_teacher_b', password='StrongPassword123!', role='teacher'
        )
        self.teacher_paid = User.objects.create_user(
            username='msg_teacher_paid', password='StrongPassword123!', role='teacher'
        )
        self.student = User.objects.create_user(
            username='msg_student', password='StrongPassword123!', role='student', first_name='Айдана'
        )
        self.classmate = User.objects.create_user(
            username='msg_classmate', password='StrongPassword123!', role='student'
        )
        self.outsider_student = User.objects.create_user(
            username='msg_outsider_stu', password='StrongPassword123!', role='student'
        )
        self.parent = User.objects.create_user(
            username='msg_parent', password='StrongPassword123!', role='parent'
        )
        ParentLink.objects.create(parent=self.parent, student=self.student)
        self.room = Classroom.objects.create(title='Алгебра 9-А', owner=self.teacher_a)
        Enrollment.objects.create(classroom=self.room, student=self.student, status='active', access_granted=True)
        Enrollment.objects.create(classroom=self.room, student=self.classmate, status='active', access_granted=True)

        # Paid classroom where student has NOT been approved yet
        self.paid_room = Classroom.objects.create(title='Платный IELTS', owner=self.teacher_paid, is_paid=True, price=2000)
        Enrollment.objects.create(classroom=self.paid_room, student=self.student, status='pending', access_granted=False)

    def _client(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    def test_student_can_message_own_classroom_teacher_and_teacher_can_reply(self):
        stu_c = self._client(self.student)
        tch_c = self._client(self.teacher_a)

        # Contacts for student contain strictly own classroom teacher with classroom name
        r_contacts = stu_c.get('/api/messages/contacts/')
        self.assertEqual(r_contacts.status_code, 200)
        self.assertEqual([c['id'] for c in r_contacts.data], [self.teacher_a.id])
        self.assertEqual(r_contacts.data[0].get('via_children'), ['Алгебра 9-А'])

        # Student sends message to own teacher -> 201
        r_send = stu_c.post('/api/messages/', {
            'recipient': self.teacher_a.id,
            'text': 'Здравствуйте! Подскажите по задаче №5.',
        })
        self.assertEqual(r_send.status_code, 201)

        # Teacher sees student in contacts with classroom label and replies -> 201
        r_t_contacts = tch_c.get('/api/messages/contacts/')
        self.assertEqual(r_t_contacts.status_code, 200)
        stu_entry = next((c for c in r_t_contacts.data if c['id'] == self.student.id), None)
        self.assertIsNotNone(stu_entry)
        self.assertEqual(stu_entry.get('via_children'), ['Алгебра 9-А'])

        r_reply = tch_c.post('/api/messages/', {
            'recipient': self.student.id,
            'text': 'Привет! Сначала раскрой скобки.',
        })
        self.assertEqual(r_reply.status_code, 201)

        # Student can read thread with own teacher
        r_list = stu_c.get(f'/api/messages/?with_user={self.teacher_a.id}')
        self.assertEqual(r_list.status_code, 200)
        self.assertEqual(len(r_list.data), 2)

        # Threads show shared classroom title
        r_threads = stu_c.get('/api/messages/threads/')
        self.assertEqual(r_threads.status_code, 200)
        self.assertEqual(r_threads.data['threads'][0]['via_children'], ['Алгебра 9-А'])

    def test_student_strictly_cannot_message_other_students_or_unrelated_teachers(self):
        stu_c = self._client(self.student)
        forbidden_targets = [
            ('same-class classmate', self.classmate.id),
            ('outsider student', self.outsider_student.id),
            ('unrelated teacher', self.teacher_b.id),
            ('unpaid classroom teacher', self.teacher_paid.id),
            ('parent', self.parent.id),
            ('admin', self.admin.id),
        ]
        for label, target_id in forbidden_targets:
            r_post = stu_c.post('/api/messages/', {'recipient': target_id, 'text': 'Тест'})
            self.assertEqual(r_post.status_code, 403, f'Student should be blocked from POST to {label}')
            self.assertIn('преподавателю вашего класса', str(r_post.data.get('detail', '')))

            r_get = stu_c.get(f'/api/messages/?with_user={target_id}')
            self.assertEqual(r_get.status_code, 403, f'Student should be blocked from GET with {label}')

    def test_teacher_cannot_message_unrelated_student(self):
        r = self._client(self.teacher_a).post('/api/messages/', {
            'recipient': self.outsider_student.id,
            'text': 'Чужой ученик',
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
