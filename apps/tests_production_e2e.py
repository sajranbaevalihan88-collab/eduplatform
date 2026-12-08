"""Комплексные автотесты продакшен-инфраструктуры, безопасности и всех 4 ролей (Teacher, Student, Parent, Admin)."""
import threading
import time
from urllib.parse import quote

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import ParentLink
from apps.assessments.models import AnswerOption, Question, Test, TestAttempt
from apps.classroom.models import Assignment, Classroom, Enrollment, Submission
from apps.code.models import SharedCode
from apps.code.services import runner as code_runner
from apps.content.models import Presentation, Slide
from apps.lessons.models import Lesson
from apps.word.views import sanitize_html

User = get_user_model()


def _make_user(username, role, password='StrongPass!2026', is_staff=False, is_superuser=False):
    return User.objects.create_user(
        username=username,
        password=password,
        role=role,
        first_name=username.capitalize(),
        is_staff=is_staff,
        is_superuser=is_superuser,
    )


class ProductionRolesAndInfraTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = _make_user('e2e_admin', 'admin', is_staff=True, is_superuser=True)
        self.teacher = _make_user('e2e_teacher', 'teacher')
        self.student1 = _make_user('e2e_student1', 'student')
        self.student2 = _make_user('e2e_student2', 'student')
        self.parent = _make_user('e2e_parent', 'parent')

    def _client(self, user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user=user)
        return c

    def test_health_endpoint_checks_db_and_cache(self):
        c = self._client()
        r = c.get('/api/health/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['status'], 'ok')
        self.assertEqual(r.data['db'], 'ok')
        self.assertEqual(r.data['cache'], 'ok')

    def test_code_runner_semaphore_limits_burst(self):
        orig_sem = code_runner._RUN_SEM
        try:
            code_runner._RUN_SEM = threading.BoundedSemaphore(1)
            code_runner._RUN_SEM.acquire()
            with override_settings(CODE_RUN_QUEUE_TIMEOUT=0.2):
                out, ok = code_runner.run_single('print(1)', language='python')
            self.assertFalse(ok)
            self.assertIn('много программ', out)
        finally:
            try:
                code_runner._RUN_SEM.release()
            except ValueError:
                pass
            code_runner._RUN_SEM = orig_sem

    def test_private_classroom_test_shotguard_and_parent_admin_visibility(self):
        # 1. Учитель создаёт приватный тест (single + true_false) и назначает в класс
        room = Classroom.objects.create(title='9А Информатика', owner=self.teacher)
        Enrollment.objects.create(classroom=room, student=self.student1, access_granted=True)

        test = Test.objects.create(
            title='Приватная контрольная',
            owner=self.teacher,
            is_public=False,
            pass_score=50,
        )
        q1 = Question.objects.create(test=test, text='2+2?', type='single', points=1, order=1)
        o1_ok = AnswerOption.objects.create(question=q1, text='4', is_correct=True, order=1)
        AnswerOption.objects.create(question=q1, text='5', is_correct=False, order=2)

        q2 = Question.objects.create(test=test, text='Python — язык?', type='true_false', points=1, order=2)
        o2_ok = AnswerOption.objects.create(question=q2, text='Верно', is_correct=True, order=1)
        AnswerOption.objects.create(question=q2, text='Неверно', is_correct=False, order=2)

        asgn = Assignment.objects.create(classroom=room, kind='test', test=test, max_score=100)

        # Посторонний ученик (student2) НЕ видит приватный тест
        r_outsider = self._client(self.student2).get(f'/api/tests/{test.id}/')
        self.assertEqual(r_outsider.status_code, 404)

        # Зачисленный ученик (student1) ВИДИТ приватный тест и сдает с true_false списком и нарушениями ShotGuard
        r_get = self._client(self.student1).get(f'/api/tests/{test.id}/')
        self.assertEqual(r_get.status_code, 200)

        r_sub = self._client(self.student1).post(
            f'/api/tests/{test.id}/submit/',
            {
                'answers': {str(q1.id): o1_ok.id, str(q2.id): [o2_ok.id]},
                'violation_count': 2,
                'violations': [
                    {'kind': 'screenshot_key', 'at': '2026-12-06T10:00:00Z'},
                    {'kind': 'tab_hidden', 'at': '2026-12-06T10:01:00Z'},
                ],
            },
            format='json',
        )
        self.assertEqual(r_sub.status_code, 200)
        self.assertEqual(r_sub.data['score'], 100.0)
        self.assertEqual(r_sub.data['violation_count'], 2)
        self.assertEqual(r_sub.data['assignments_done'], 1)

        # Повторная сдача заблокирована (403)
        r_dup = self._client(self.student1).post(f'/api/tests/{test.id}/submit/', {'answers': {}}, format='json')
        self.assertEqual(r_dup.status_code, 403)
        self.assertTrue(r_dup.data.get('already_attempted'))

        # Автосдача появилась в журнале
        sub = Submission.objects.get(assignment=asgn, student=self.student1)
        self.assertEqual(sub.score, 100.0)

        # Родитель НЕ может сдавать тесты
        ParentLink.objects.create(parent=self.parent, student=self.student1)
        r_par_sub = self._client(self.parent).post(f'/api/tests/{test.id}/submit/', {'answers': {}}, format='json')
        self.assertEqual(r_par_sub.status_code, 403)

        # ShotGuard виден и родителю, и админу
        r_child = self._client(self.parent).get(f'/api/auth/children/{self.student1.username}/overview/')
        self.assertEqual(r_child.status_code, 200)
        self.assertEqual(r_child.data['summary']['anticheat_alerts'], 1)

        r_admin = self._client(self.admin).get('/api/admin/moderation/?kind=anticheat')
        self.assertEqual(r_admin.status_code, 200)
        self.assertTrue(any(row['student_username'] == self.student1.username and row['violation_count'] == 2 for row in r_admin.data))

        # AttemptViewSet ?test=&mine=1 возвращает попытку текущего пользователя, не чужую
        r_att_admin = self._client(self.admin).get(f'/api/attempts/?test={test.id}&mine=1')
        self.assertEqual(r_att_admin.status_code, 200)
        items = r_att_admin.data.get('results', r_att_admin.data)
        self.assertEqual(len(items), 0)

    def test_parent_isolation_messaging_and_code_regeneration(self):
        # Генерация + регенерация 6-значного кода привязки
        c_stu = self._client(self.student1)
        r1 = c_stu.post('/api/auth/parent-code/', {}, format='json')
        self.assertEqual(r1.status_code, 200)
        code1 = r1.data['code']
        r2 = c_stu.post('/api/auth/parent-code/', {'regenerate': True}, format='json')
        self.assertEqual(r2.status_code, 200)
        code2 = r2.data['code']
        self.assertEqual(len(code2), 6)

        # Привязка родителя по новому коду
        c_par = self._client(self.parent)
        r_link = c_par.post('/api/auth/children/link-by-code/', {'code': code2}, format='json')
        self.assertIn(r_link.status_code, (200, 201))

        # Создаём бесплатный класс для student1 + платный класс с неоплатившим student2 у ТОГО ЖЕ учителя
        free_room = Classroom.objects.create(title='Математика 8Б', owner=self.teacher, is_paid=False)
        Enrollment.objects.create(classroom=free_room, student=self.student1, access_granted=True)
        Enrollment.objects.create(classroom=free_room, student=self.student2, access_granted=True)

        paid_room = Classroom.objects.create(title='Олимпиада ПРО', owner=self.teacher, is_paid=True, price=500)
        Enrollment.objects.create(classroom=paid_room, student=self.student2, access_granted=False)

        # Личное задание для student2 и ручная колонка в журнале НЕ должны попадать в обзор student1!
        Assignment.objects.create(classroom=free_room, kind='write', manual_title='Личное для student2', assigned_to=self.student2)
        Assignment.objects.create(classroom=free_room, kind='manual', manual_title='Устный ответ на уроке')
        Assignment.objects.create(classroom=free_room, kind='write', manual_title='Общее ДЗ')

        r_ov = c_par.get(f'/api/auth/children/{self.student1.username}/overview/')
        self.assertEqual(r_ov.status_code, 200)
        titles = [t['title'] for t in r_ov.data['pending_tasks']]
        self.assertIn('Общее ДЗ', titles)
        self.assertNotIn('Личное для student2', titles)
        self.assertNotIn('Устный ответ на уроке', titles)

        # Родитель МОЖЕТ написать учителю даже если у учителя есть неоплативший student2 в другом платном классе!
        r_msg = c_par.post('/api/messages/', {'recipient': self.teacher.id, 'text': 'Здравствуйте!'}, format='json')
        self.assertEqual(r_msg.status_code, 201)

    def test_paid_classroom_isolation_and_gradebook_safety(self):
        paid_room = Classroom.objects.create(title='Платный курс', owner=self.teacher, is_paid=True, price=1000)
        Enrollment.objects.create(classroom=paid_room, student=self.student1, access_granted=True)
        Enrollment.objects.create(classroom=paid_room, student=self.student2, access_granted=False)

        test = Test.objects.create(title='Платный тест', owner=self.teacher, is_public=True)
        q = Question.objects.create(test=test, text='1+1?', type='single', points=1, order=1)
        ok = AnswerOption.objects.create(question=q, text='2', is_correct=True, order=1)
        asgn_test = Assignment.objects.create(classroom=paid_room, kind='test', test=test, max_score=100)

        # Неоплативший student2 НЕ получает автосдачу в платном классе даже при оплатившем student1
        r_s2 = self._client(self.student2).post(f'/api/tests/{test.id}/submit/', {'answers': {str(q.id): ok.id}}, format='json')
        self.assertEqual(r_s2.status_code, 200)
        self.assertEqual(r_s2.data['assignments_done'], 0)
        self.assertFalse(Submission.objects.filter(assignment=asgn_test, student=self.student2).exists())

        # Неоплативший student2 НЕ может читать расписание/посещаемость платного класса
        self.assertEqual(self._client(self.student2).get(f'/api/classrooms/{paid_room.id}/schedule_grid/').status_code, 403)
        self.assertEqual(self._client(self.student2).get(f'/api/classrooms/{paid_room.id}/attendance/').status_code, 403)

        # Нечисловые параметры дают 400, не 500
        self.assertEqual(self._client(self.teacher).post(f'/api/classrooms/{paid_room.id}/approve_payment/', {'student': 'abc'}, format='json').status_code, 400)
        self.assertEqual(self._client(self.teacher).get('/api/assignments/?classroom=abc').status_code, 400)

        # Ручная колонка журнала доступна для PATCH/DELETE (не 404)
        manual = Assignment.objects.create(classroom=paid_room, kind='manual', manual_title='Колонка 1', max_score=5)
        r_patch_m = self._client(self.teacher).patch(f'/api/assignments/{manual.id}/', {'manual_title': 'Колонка 1 ред.'}, format='json')
        self.assertEqual(r_patch_m.status_code, 200)

        # Письменная работа: очистка оценки НЕ удаляет текст ответа ученика; NaN отклоняется 400
        write_a = Assignment.objects.create(classroom=paid_room, kind='write', manual_title='Эссе', max_score=10)
        self.assertEqual(self._client(self.student1).post(f'/api/assignments/{write_a.id}/submit/', {'answer': 'Мой ответ'}, format='json').status_code, 200)
        self.assertEqual(self._client(self.teacher).post(f'/api/classrooms/{paid_room.id}/gradebook_score/', {'assignment': write_a.id, 'student': self.student1.id, 'score': 'nan'}, format='json').status_code, 400)
        self.assertEqual(self._client(self.teacher).post(f'/api/classrooms/{paid_room.id}/gradebook_score/', {'assignment': write_a.id, 'student': self.student1.id, 'score': 9}, format='json').status_code, 200)
        self.assertEqual(self._client(self.teacher).post(f'/api/classrooms/{paid_room.id}/gradebook_score/', {'assignment': write_a.id, 'student': self.student1.id, 'score': None}, format='json').status_code, 200)
        sub_after = Submission.objects.get(assignment=write_a, student=self.student1)
        self.assertEqual(sub_after.answer, 'Мой ответ')
        self.assertIsNone(sub_after.score)

        # Выключение платности открывает доступ student2
        self.assertEqual(self._client(self.teacher).patch(f'/api/classrooms/{paid_room.id}/', {'is_paid': False}, format='json').status_code, 200)
        enr2 = Enrollment.objects.get(classroom=paid_room, student=self.student2)
        self.assertTrue(enr2.access_granted)

    def test_word_meta_shared_code_forever_and_atomic_sync_slides(self):
        # 1. Word meta round-trip
        meta = quote('{"pb":"gold","pbc":"#d4af37","pbw":3,"ori":"landscape","cols":2,"ht":"Заголовок","pn":0}', safe='')
        cleaned = sanitize_html(f'<div class="word-meta" data-word-meta="{meta}" style="display:none"></div><p>Текст</p>')
        self.assertIn('data-word-meta="', cleaned)
        self.assertIn('gold', cleaned)
        self.assertIn('landscape', cleaned)

        # 2. SharedCode days=0 -> expires_at is None (навсегда)
        r_sh = self._client(self.student1).post(
            '/api/shared/',
            {'title': 'forever.py', 'files': [{'name': 'main.py', 'content': 'print(42)'}], 'days': 0},
            format='json',
        )
        self.assertEqual(r_sh.status_code, 201)
        obj = SharedCode.objects.get(token=r_sh.data['token'])
        self.assertIsNone(obj.expires_at)

        # 3. Atomic sync_slides
        pres = Presentation.objects.create(title='Урок 1', owner=self.teacher)
        Slide.objects.create(presentation=pres, order=0, content={'blocks': []})
        r_sync = self._client(self.teacher).post(
            f'/api/presentations/{pres.id}/sync_slides/',
            {'slides': [
                {'background': '#ffffff', 'content': {'blocks': [{'id': 'a', 'type': 'text', 'content': 'С1'}]}},
                {'background': '#0f172a', 'content': {'blocks': [{'id': 'b', 'type': 'text', 'content': 'С2'}]}},
            ]},
            format='json',
        )
        self.assertEqual(r_sync.status_code, 200)
        self.assertEqual(len(r_sync.data), 2)
        self.assertEqual(pres.slides.count(), 2)
