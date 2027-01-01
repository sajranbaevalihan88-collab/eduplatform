"""Tests for apps.assessments: security, retake modes, review/explanations, image_url, upload-image, clone."""
import io
import tempfile
from PIL import Image
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.assessments.models import AnswerOption, Question, Test, TestAttempt
from apps.content.models import MediaBlob

User = get_user_model()


def _make_png_bytes(width=8, height=8, color=(79, 70, 229)):
    buf = io.BytesIO()
    img = Image.new('RGB', (width, height), color)
    img.save(buf, format='PNG')
    return buf.getvalue()


class AssessmentsSecurityAndGradingTests(TestCase):
    def setUp(self):
        self.teacher = User.objects.create_user(
            username='asm_teacher', password='StrongPassword123!', role='teacher'
        )
        self.other_teacher = User.objects.create_user(
            username='asm_teacher_2', password='StrongPassword123!', role='teacher'
        )
        self.student = User.objects.create_user(
            username='asm_student', password='StrongPassword123!', role='student'
        )
        self.admin = User.objects.create_user(
            username='asm_admin', password='StrongPassword123!', role='admin', is_staff=True
        )
        self.test_obj = Test.objects.create(
            title='Законы Ньютона',
            owner=self.teacher,
            is_public=True,
            pass_score=50,
            allow_retake=False,
            max_attempts=1,
            show_explanations=True,
        )
        self.q1 = Question.objects.create(
            test=self.test_obj,
            text='Чему равна сила $F$?',
            type='single',
            points=2,
            order=1,
            explanation='По второму закону Ньютона $F = m \\cdot a$.',
            image_url='/media/test_images/newton.png',
        )
        self.opt_ok = AnswerOption.objects.create(question=self.q1, text='$m \\cdot a$', is_correct=True, order=1)
        self.opt_bad = AnswerOption.objects.create(question=self.q1, text='$m / a$', is_correct=False, order=2)

        self.q2 = Question.objects.create(
            test=self.test_obj,
            text='Выберите векторные величины',
            type='multiple',
            points=2,
            order=2,
            explanation='Сила и ускорение имеют направление.',
        )
        self.q2_ok1 = AnswerOption.objects.create(question=self.q2, text='Сила', is_correct=True, order=1)
        self.q2_ok2 = AnswerOption.objects.create(question=self.q2, text='Ускорение', is_correct=True, order=2)
        self.q2_bad = AnswerOption.objects.create(question=self.q2, text='Масса', is_correct=False, order=3)

    def _client(self, user=None):
        c = APIClient()
        if user:
            c.force_authenticate(user=user)
        return c

    def test_student_guest_and_other_teacher_cannot_see_correct_answers_or_explanations(self):
        for actor in (None, self.student, self.other_teacher):
            r = self._client(actor).get(f'/api/tests/{self.test_obj.id}/')
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.data['questions'][0]['image_url'], '/media/test_images/newton.png')
            for q in r.data['questions']:
                self.assertNotIn('explanation', q)
                for opt in q['options']:
                    self.assertNotIn('is_correct', opt)

            r_list = self._client(actor).get('/api/tests/')
            self.assertEqual(r_list.status_code, 200)
            items = r_list.data.get('results', r_list.data)
            item = next(x for x in items if x['id'] == self.test_obj.id)
            for q in item['questions']:
                self.assertNotIn('explanation', q)
                for opt in q['options']:
                    self.assertNotIn('is_correct', opt)

    def test_owner_and_admin_see_answer_keys_and_explanations(self):
        for actor in (self.teacher, self.admin):
            r = self._client(actor).get(f'/api/tests/{self.test_obj.id}/')
            self.assertEqual(r.status_code, 200)
            q0 = r.data['questions'][0]
            self.assertIn('второму закону Ньютона', q0['explanation'])
            self.assertTrue(any(opt.get('is_correct') is True for opt in q0['options']))

    def test_student_cannot_create_or_delete_test(self):
        r_create = self._client(self.student).post('/api/tests/', {'title': 'Fake Test'})
        self.assertEqual(r_create.status_code, 403)
        r_del = self._client(self.student).delete(f'/api/tests/{self.test_obj.id}/')
        self.assertEqual(r_del.status_code, 403)

    def test_live_quiz_check_rejects_unknown_pin(self):
        r = self._client().get('/api/live-quiz/check/999999/')
        self.assertIn(r.status_code, (400, 404))

    def test_exam_mode_single_attempt_blocks_second_submit(self):
        c = self._client(self.student)
        r1 = c.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_ok.id, str(self.q2.id): [self.q2_ok1.id]}},
            format='json',
        )
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.data['attempt_number'], 1)
        self.assertEqual(r1.data['attempts_used'], 1)
        self.assertEqual(r1.data['max_attempts'], 1)
        self.assertFalse(r1.data['allow_retake'])
        self.assertFalse(r1.data['can_retake'])
        self.assertTrue(r1.data['show_explanations'])
        self.assertEqual(r1.data['score'], 50.0)
        self.assertEqual(len(r1.data['review']), 2)

        # Проверка review для 1-го и 2-го вопросов
        rev1 = r1.data['review'][0]
        self.assertEqual(rev1['question_id'], self.q1.id)
        self.assertEqual(rev1['image_url'], '/media/test_images/newton.png')
        self.assertEqual(rev1['selected_option_ids'], [self.opt_ok.id])
        self.assertEqual(rev1['correct_option_ids'], [self.opt_ok.id])
        self.assertTrue(rev1['is_correct'])
        self.assertIn('второму закону', rev1['explanation'])
        self.assertEqual(rev1['points_earned'], 2)
        self.assertEqual(rev1['max_points'], 2)
        self.assertTrue(any(o['id'] == self.opt_ok.id and o['is_correct'] for o in rev1['options']))

        rev2 = r1.data['review'][1]
        self.assertFalse(rev2['is_correct'])
        self.assertEqual(rev2['selected_option_ids'], [self.q2_ok1.id])
        self.assertEqual(set(rev2['correct_option_ids']), {self.q2_ok1.id, self.q2_ok2.id})
        self.assertEqual(rev2['points_earned'], 0)

        # Вторая попытка в экзаменационном режиме отклоняется (403 + already_attempted)
        r2 = c.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_ok.id, str(self.q2.id): [self.q2_ok1.id, self.q2_ok2.id]}},
            format='json',
        )
        self.assertEqual(r2.status_code, 403)
        self.assertTrue(r2.data.get('already_attempted'))
        self.assertEqual(r2.data.get('attempts_used'), 1)
        self.assertEqual(r2.data.get('max_attempts'), 1)
        self.assertIn('1 раз', r2.data.get('error', ''))
        self.assertEqual(TestAttempt.objects.filter(test=self.test_obj, user=self.student).count(), 1)

    def test_training_unlimited_retakes_and_best_score_annotations(self):
        self.test_obj.allow_retake = True
        self.test_obj.max_attempts = 0
        self.test_obj.save()

        c = self._client(self.student)
        # Попытка 1: 0%
        r1 = c.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_bad.id, str(self.q2.id): [self.q2_bad.id]}},
            format='json',
        )
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.data['attempt_number'], 1)
        self.assertTrue(r1.data['can_retake'])
        self.assertEqual(r1.data['score'], 0.0)

        # Попытка 2: 100%
        r2 = c.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_ok.id, str(self.q2.id): [self.q2_ok1.id, self.q2_ok2.id]}},
            format='json',
        )
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data['attempt_number'], 2)
        self.assertTrue(r2.data['can_retake'])
        self.assertEqual(r2.data['score'], 100.0)

        # Попытка 3: 50% (best_score должен остаться 100.0)
        r3 = c.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_ok.id}},
            format='json',
        )
        self.assertEqual(r3.status_code, 200)
        self.assertEqual(r3.data['attempt_number'], 3)
        self.assertTrue(r3.data['can_retake'])

        # Проверка вычисляемых полей в списке и деталях теста (без искажения questions_count!)
        r_list = c.get('/api/tests/')
        items = r_list.data.get('results', r_list.data)
        item = next(x for x in items if x['id'] == self.test_obj.id)
        self.assertEqual(item['questions_count'], 2)
        self.assertEqual(item['my_attempts_count'], 3)
        self.assertEqual(item['best_score'], 100.0)
        self.assertTrue(item['can_retake'])
        self.assertTrue(item['allow_retake'])
        self.assertEqual(item['max_attempts'], 0)

        # Проверка my-attempts после перезагрузки страницы
        r_my = c.get(f'/api/tests/{self.test_obj.id}/my-attempts/')
        self.assertEqual(r_my.status_code, 200)
        self.assertEqual(r_my.data['attempts_used'], 3)
        self.assertEqual(r_my.data['best_score'], 100.0)
        self.assertTrue(r_my.data['can_retake'])
        self.assertEqual(len(r_my.data['attempts']), 3)
        self.assertEqual(r_my.data['last_attempt']['attempt_number'], 3)
        self.assertEqual(len(r_my.data['review']), 2)

    def test_training_with_limit_3_blocks_4th_attempt(self):
        self.test_obj.allow_retake = True
        self.test_obj.max_attempts = 3
        self.test_obj.save()

        c = self._client(self.student)
        for expected_n in (1, 2, 3):
            r = c.post(
                f'/api/tests/{self.test_obj.id}/submit/',
                {'answers': {str(self.q1.id): self.opt_ok.id}},
                format='json',
            )
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.data['attempt_number'], expected_n)
            self.assertEqual(r.data['attempts_used'], expected_n)
            self.assertEqual(r.data['can_retake'], expected_n < 3)

        # 4-я попытка отклоняется
        r4 = c.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_ok.id}},
            format='json',
        )
        self.assertEqual(r4.status_code, 403)
        self.assertTrue(r4.data.get('already_attempted'))
        self.assertEqual(r4.data.get('attempts_used'), 3)
        self.assertEqual(r4.data.get('max_attempts'), 3)
        self.assertIn('3', r4.data.get('error', ''))

        # GET теста показывает can_retake=False
        r_det = c.get(f'/api/tests/{self.test_obj.id}/')
        self.assertEqual(r_det.data['my_attempts_count'], 3)
        self.assertFalse(r_det.data['can_retake'])

    def test_show_explanations_false_hides_review_from_student_but_not_owner(self):
        self.test_obj.show_explanations = False
        self.test_obj.save()

        # Ученик сдаёт — никаких explanation и correct_option_ids!
        cs = self._client(self.student)
        r_sub = cs.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_bad.id}},
            format='json',
        )
        self.assertEqual(r_sub.status_code, 200)
        self.assertFalse(r_sub.data['show_explanations'])
        self.assertNotIn('review', r_sub.data)
        self.assertNotIn('correct_option_ids', str(r_sub.data))
        self.assertNotIn('второму закону', str(r_sub.data))

        # И в my-attempts разбора нет для ученика
        r_my = cs.get(f'/api/tests/{self.test_obj.id}/my-attempts/')
        self.assertEqual(r_my.status_code, 200)
        self.assertFalse(r_my.data['show_explanations'])
        self.assertNotIn('review', r_my.data)
        self.assertNotIn('last_review', r_my.data)

        # Владелец при сдаче видит разбор даже при show_explanations=False
        ct = self._client(self.teacher)
        r_own = ct.post(
            f'/api/tests/{self.test_obj.id}/submit/',
            {'answers': {str(self.q1.id): self.opt_ok.id}},
            format='json',
        )
        self.assertEqual(r_own.status_code, 200)
        self.assertIn('review', r_own.data)
        self.assertEqual(len(r_own.data['review']), 2)

    def test_image_url_validation_and_persistence(self):
        ct = self._client(self.teacher)

        # Безопасные URL проходят валидацию и сохраняются
        valid_urls = [
            '/media/test_images/graph_1.png',
            '/api/files/42/raw/',
            'https://cdn.example.org/physics/fig1.webp',
            '',
        ]
        for idx, url in enumerate(valid_urls):
            r = ct.post(
                '/api/tests/',
                {
                    'title': f'Image Test {idx}',
                    'allow_retake': True,
                    'max_attempts': 5,
                    'show_explanations': True,
                    'questions': [
                        {
                            'text': 'Что на графике?',
                            'type': 'single',
                            'points': 1,
                            'order': 0,
                            'image_url': url,
                            'explanation': 'Линейный рост',
                            'options': [
                                {'text': 'A', 'is_correct': True, 'order': 0},
                                {'text': 'B', 'is_correct': False, 'order': 1},
                            ],
                        }
                    ],
                },
                format='json',
            )
            self.assertEqual(r.status_code, 201, f'URL {url!r} failed: {r.data}')
            self.assertEqual(r.data['questions'][0]['image_url'], url)

        # Опасные URL отклоняются (400)
        dangerous_urls = [
            'javascript:alert(1)',
            'JAVASCRIPT:void(0)',
            'data:text/html,<script>alert(1)</script>',
            'data:image/png;base64,AAAA',
            'vbscript:msgbox(1)',
            '//evil.example/img.png',
            'http://insecure.example/img.png',
            '/media/../payment_receipts/secret.png',
            '/media/test_images/xss.svg',
        ]
        for bad_url in dangerous_urls:
            r = ct.post(
                '/api/tests/',
                {
                    'title': 'Bad URL Test',
                    'questions': [
                        {
                            'text': 'Bad?',
                            'type': 'single',
                            'points': 1,
                            'order': 0,
                            'image_url': bad_url,
                            'options': [{'text': 'A', 'is_correct': True, 'order': 0}],
                        }
                    ],
                },
                format='json',
            )
            self.assertEqual(r.status_code, 400, f'Expected 400 for {bad_url!r}, got {r.status_code}')

    def test_upload_question_image_and_serve_from_mediablob(self):
        png_bytes = _make_png_bytes()

        with tempfile.TemporaryDirectory() as tmp_media, override_settings(MEDIA_ROOT=tmp_media):
            # Ученик не может загружать картинки
            r_stud = self._client(self.student).post(
                '/api/tests/upload-image/',
                {'file': SimpleUploadedFile('q.png', png_bytes, content_type='image/png')},
                format='multipart',
            )
            self.assertEqual(r_stud.status_code, 403)

            # Учитель загружает валидный PNG -> 201 + MediaBlob + отдача по /media/...
            r_ok = self._client(self.teacher).post(
                '/api/tests/upload-image/',
                {'file': SimpleUploadedFile('diagram.png', png_bytes, content_type='image/png')},
                format='multipart',
            )
            self.assertEqual(r_ok.status_code, 201)
            url = r_ok.data['url']
            self.assertTrue(url.startswith('/media/test_images/'))
            self.assertTrue(url.endswith('.png'))
            rel_key = url.removeprefix('/media/')
            self.assertTrue(MediaBlob.objects.filter(key=rel_key).exists())

            r_media = self._client().get(url)
            self.assertEqual(r_media.status_code, 200)
            self.assertEqual(r_media['Content-Type'], 'image/png')
            self.assertEqual(b''.join(r_media.streaming_content), png_bytes)
            for closer in list(getattr(r_media, '_resource_closers', [])):
                owner = getattr(closer, '__self__', None)
                if owner is not None and hasattr(owner, 'read'):
                    closer()

            # Удаляем файл с диска — safe_public_media должен восстановить его из MediaBlob
            import os
            disk_file = os.path.join(tmp_media, rel_key.replace('/', os.sep))
            if os.path.exists(disk_file):
                os.remove(disk_file)
            r_blob = self._client().get(url)
            self.assertEqual(r_blob.status_code, 200)
            self.assertEqual(r_blob['Content-Type'], 'image/png')
            self.assertEqual(r_blob.content, png_bytes)

            # SVG и битые файлы отклоняются (400)
            r_svg = self._client(self.teacher).post(
                '/api/tests/upload-image/',
                {'file': SimpleUploadedFile('xss.svg', b'<svg onload=alert(1)></svg>', content_type='image/svg+xml')},
                format='multipart',
            )
            self.assertEqual(r_svg.status_code, 400)

            r_fake = self._client(self.teacher).post(
                '/api/tests/upload-image/',
                {'file': SimpleUploadedFile('fake.png', b'not-an-image-at-all', content_type='image/png')},
                format='multipart',
            )
            self.assertEqual(r_fake.status_code, 400)

    def test_clone_public_test_and_permissions(self):
        self.test_obj.allow_retake = True
        self.test_obj.max_attempts = 5
        self.test_obj.show_explanations = True
        self.test_obj.save()

        # Ученик не может клонировать
        r_stud = self._client(self.student).post(f'/api/tests/{self.test_obj.id}/clone/')
        self.assertEqual(r_stud.status_code, 403)

        # Другой учитель клонирует публичный тест в 1 клик
        r_clone = self._client(self.other_teacher).post(f'/api/tests/{self.test_obj.id}/clone/')
        self.assertEqual(r_clone.status_code, 201)
        data = r_clone.data
        self.assertNotEqual(data['id'], self.test_obj.id)
        self.assertEqual(data['owner'], self.other_teacher.id)
        self.assertFalse(data['is_public'])
        self.assertTrue(data['allow_retake'])
        self.assertEqual(data['max_attempts'], 5)
        self.assertTrue(data['show_explanations'])
        self.assertEqual(len(data['questions']), 2)
        self.assertEqual(data['questions'][0]['image_url'], '/media/test_images/newton.png')
        self.assertIn('второму закону', data['questions'][0]['explanation'])
        self.assertEqual(len(data['questions'][1]['options']), 3)
        self.assertEqual(
            sum(1 for o in data['questions'][1]['options'] if o['is_correct']),
            2,
        )

        # Приватный чужой тест нельзя клонировать
        priv_test = Test.objects.create(title='Секретная контрольная', owner=self.teacher, is_public=False)
        r_priv = self._client(self.other_teacher).post(f'/api/tests/{priv_test.id}/clone/')
        self.assertEqual(r_priv.status_code, 404)
