"""Тесты модуля apps.accounts:
- регистрация и профиль с email/grade/school_name/region/telegram_chat_id;
- админское создание и редактирование пользователей с валидацией email;
- 6-значный код на почту (отправка, анти-перебор, rate-limit 1/60с и 5/час,
  5 неверных попыток -> аннулирование, просрочка TTL, мгновенный вход по коду,
  сброс пароля + отзыв старых refresh и access токенов);
- management-команда send_parent_digests (--dry-run, email и Telegram).
"""
from __future__ import annotations

import io
import re
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import EmailAuthCode, ParentLink, User
from apps.classroom.models import Classroom, Enrollment
from apps.school.models import HomeworkCheck, JournalEntry, JournalLesson


def _extract_six_digit_code(text: str) -> str:
    m = re.search(r'\b(\d{6})\b', text)
    assert m, f'6-digit code not found in email body: {text!r}'
    return m.group(1)


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class AccountsEmailAndProfileTests(APITestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.admin = User.objects.create_user(
            username='acc_admin',
            email='admin@eduplatform.kg',
            password='StrongPassword123!',
            role='admin',
            is_staff=True,
            is_superuser=True,
        )
        self.teacher = User.objects.create_user(
            username='acc_teacher',
            email='teacher@eduplatform.kg',
            password='StrongPassword123!',
            role='teacher',
        )
        self.student = User.objects.create_user(
            username='acc_student',
            email='student@eduplatform.kg',
            password='StrongPassword123!',
            role='student',
            first_name='Айбек',
            last_name='Асанов',
            grade='9А',
            school_name='ШГ №1',
            region='Бишкек',
        )

    def tearDown(self):
        cache.clear()

    # ------------------------------------------------------------------
    # 1. Registration & Profile fields + Email validation
    # ------------------------------------------------------------------
    def test_register_with_email_and_profile_fields_and_uniqueness(self):
        c = APIClient()
        r = c.post(
            '/api/auth/register/',
            {
                'username': 'new_pupil_kg',
                'email': 'New.Pupil@School.KG',
                'password': 'StrongPassword123!',
                'role': 'student',
                'grade': '10Б',
                'school_name': 'Школа №12',
                'region': 'Чуйская область',
            },
            format='json',
        )
        self.assertEqual(r.status_code, 201, r.data)
        u = User.objects.get(username='new_pupil_kg')
        self.assertEqual(u.email, 'new.pupil@school.kg')
        self.assertEqual(u.grade, '10Б')
        self.assertEqual(u.school_name, 'Школа №12')
        self.assertEqual(u.region, 'Чуйская область')

        # Повторный email в другом регистре запрещён
        dup = c.post(
            '/api/auth/register/',
            {
                'username': 'another_pupil',
                'email': 'NEW.PUPIL@SCHOOL.KG',
                'password': 'StrongPassword123!',
                'role': 'student',
            },
            format='json',
        )
        self.assertEqual(dup.status_code, 400)
        self.assertIn('email', dup.data)

        # Старые тесты без email не ломаются
        legacy = c.post(
            '/api/auth/register/',
            {'username': 'legacy_no_email', 'password': 'StrongPassword123!', 'role': 'student'},
            format='json',
        )
        self.assertEqual(legacy.status_code, 201)

    def test_me_get_and_patch_profile_fields(self):
        c = APIClient()
        c.force_authenticate(user=self.student)

        r_get = c.get('/api/auth/me/')
        self.assertEqual(r_get.status_code, 200)
        self.assertEqual(r_get.data['email'], 'student@eduplatform.kg')
        self.assertEqual(r_get.data['grade'], '9А')
        self.assertEqual(r_get.data['school_name'], 'ШГ №1')
        self.assertEqual(r_get.data['region'], 'Бишкек')
        self.assertEqual(r_get.data['telegram_chat_id'], '')

        # Невалидный telegram_chat_id отклоняется
        r_bad_tg = c.patch('/api/auth/me/', {'telegram_chat_id': 'not_a_number'}, format='json')
        self.assertEqual(r_bad_tg.status_code, 400)

        # Чужой email (без учёта регистра) отклоняется
        r_dup = c.patch('/api/auth/me/', {'email': 'TEACHER@eduplatform.kg'}, format='json')
        self.assertEqual(r_dup.status_code, 400)

        # Корректное обновление всех новых полей
        r_ok = c.patch(
            '/api/auth/me/',
            {
                'email': 'student.new@eduplatform.kg',
                'grade': '11А',
                'school_name': 'Лицей №61',
                'region': 'Ош',
                'telegram_chat_id': '512345678',
            },
            format='json',
        )
        self.assertEqual(r_ok.status_code, 200, r_ok.data)
        self.assertEqual(r_ok.data['email'], 'student.new@eduplatform.kg')
        self.assertEqual(r_ok.data['grade'], '11А')
        self.assertEqual(r_ok.data['school_name'], 'Лицей №61')
        self.assertEqual(r_ok.data['region'], 'Ош')
        self.assertEqual(r_ok.data['telegram_chat_id'], '512345678')

    def test_admin_create_and_edit_users_with_email(self):
        c = APIClient()
        c.force_authenticate(user=self.admin)

        # admin_user_create_view
        r_create = c.post(
            '/api/admin/users/create/',
            {
                'username': 'adm_created_teacher',
                'email': 'NewTeacher@Edu.KG',
                'first_name': 'Гульнара',
                'last_name': 'Токтогулова',
                'grade': '8В',
                'school_name': 'СШ №5',
                'region': 'Нарынская область',
                'role': 'teacher',
                'password': 'StrongPassword123!',
            },
            format='json',
        )
        self.assertEqual(r_create.status_code, 201, r_create.data)
        created_id = r_create.data['user']['id']
        self.assertEqual(r_create.data['user']['email'], 'newteacher@edu.kg')
        self.assertEqual(r_create.data['user']['grade'], '8В')
        self.assertEqual(r_create.data['user']['school_name'], 'СШ №5')

        # Дубликат email в admin_user_create_view -> 400
        r_dup = c.post(
            '/api/admin/users/create/',
            {
                'username': 'adm_dup_email',
                'email': 'newteacher@edu.kg',
                'role': 'student',
                'password': 'StrongPassword123!',
            },
            format='json',
        )
        self.assertEqual(r_dup.status_code, 400)

        # GET /api/admin/users/ отдаёт email и учебные поля
        r_list = c.get('/api/admin/users/', {'q': 'newteacher@edu.kg'})
        self.assertEqual(r_list.status_code, 200)
        self.assertEqual(len(r_list.data), 1)
        self.assertEqual(r_list.data[0]['email'], 'newteacher@edu.kg')
        self.assertEqual(r_list.data[0]['school_name'], 'СШ №5')

        # PATCH /api/admin/users/<id>/ обновляет email и валидирует уникальность
        r_upd_bad = c.patch(
            f'/api/admin/users/{created_id}/',
            {'email': 'STUDENT@eduplatform.kg'},
            format='json',
        )
        self.assertEqual(r_upd_bad.status_code, 400)

        r_upd_ok = c.patch(
            f'/api/admin/users/{created_id}/',
            {'email': 'updated.teacher@edu.kg', 'grade': '9Г', 'telegram_chat_id': '99887766'},
            format='json',
        )
        self.assertEqual(r_upd_ok.status_code, 200, r_upd_ok.data)
        self.assertEqual(r_upd_ok.data['user']['email'], 'updated.teacher@edu.kg')
        self.assertEqual(r_upd_ok.data['user']['grade'], '9Г')
        self.assertEqual(r_upd_ok.data['user']['telegram_chat_id'], '99887766')

        # parents_create_view & create_assistant_view с email и уникальностью
        r_par = c.post(
            '/api/auth/parents/create/',
            {
                'username': 'adm_parent_1',
                'email': 'Parent1@Edu.KG',
                'first_name': 'Асан',
                'password': 'StrongPassword123!',
            },
            format='json',
        )
        self.assertEqual(r_par.status_code, 201, r_par.data)
        self.assertEqual(r_par.data['user']['email'], 'parent1@edu.kg')

        r_asst_dup = c.post(
            '/api/auth/create-assistant/',
            {
                'username': 'adm_asst_dup',
                'email': 'parent1@edu.kg',
                'role': 'teacher',
                'password': 'StrongPassword123!',
            },
            format='json',
        )
        self.assertEqual(r_asst_dup.status_code, 400)

    # ------------------------------------------------------------------
    # 2. Email 6-digit auth code: send, anti-enumeration, rate-limit,
    #    5-attempt lockout, expiry, instant login, password reset + revoke
    # ------------------------------------------------------------------
    def test_email_code_request_hashing_and_anti_enumeration(self):
        c = APIClient()

        # Несуществующий email -> 200 (анти-перебор) и писем 0
        r_ghost = c.post(
            '/api/auth/email-code/request/',
            {'email': 'ghost@unknown.kg', 'purpose': 'reset'},
            format='json',
        )
        self.assertEqual(r_ghost.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(EmailAuthCode.objects.count(), 0)

        # Существующий email -> 200, письмо с 6-значным кодом, в БД только хэш
        r_real = c.post(
            '/api/auth/email-code/request/',
            {'email': 'STUDENT@eduplatform.kg', 'purpose': 'login'},
            format='json',
        )
        self.assertEqual(r_real.status_code, 200)
        self.assertEqual(r_real.data['message'], r_ghost.data['message'])
        self.assertEqual(len(mail.outbox), 1)
        code = _extract_six_digit_code(mail.outbox[0].body)
        self.assertEqual(len(code), 6)
        self.assertTrue(len(mail.outbox[0].alternatives) >= 1)  # HTML-версия

        rec = EmailAuthCode.objects.get(email='student@eduplatform.kg')
        self.assertNotEqual(rec.code_hash, code)
        self.assertNotIn(code, rec.code_hash)
        self.assertEqual(len(rec.code_hash), 64)
        self.assertTrue(rec.verify_code(code))
        self.assertFalse(rec.verify_code('000000' if code != '000000' else '111111'))

    def test_email_code_rate_limit_cooldown_and_hourly_cap(self):
        c = APIClient()
        email = 'student@eduplatform.kg'

        # 1-й запрос -> 200
        r1 = c.post('/api/auth/email-code/request/', {'email': email, 'purpose': 'login'}, format='json')
        self.assertEqual(r1.status_code, 200)

        # Немедленный 2-й запрос (<60 сек) -> 429
        r2 = c.post('/api/auth/email-code/request/', {'email': email, 'purpose': 'login'}, format='json')
        self.assertEqual(r2.status_code, 429)
        self.assertIn('retry_after', r2.data)

        # Пропускаем 60-сек cooldown 4 раза (итого 5 запросов за час -> все 200)
        for _ in range(4):
            cache.delete(f'email_code_cd:{email}')
            r_ok = c.post('/api/auth/email-code/request/', {'email': email, 'purpose': 'reset'}, format='json')
            self.assertEqual(r_ok.status_code, 200)

        # 6-й запрос за тот же час -> 429 (часовой лимит 5/час)
        cache.delete(f'email_code_cd:{email}')
        r6 = c.post('/api/auth/email-code/request/', {'email': email, 'purpose': 'reset'}, format='json')
        self.assertEqual(r6.status_code, 429)

    def test_email_code_wrong_attempts_lockout_after_five(self):
        c = APIClient()
        r = c.post('/api/auth/email-code/request/', {'email': self.student.email, 'purpose': 'login'}, format='json')
        self.assertEqual(r.status_code, 200)
        real_code = _extract_six_digit_code(mail.outbox[0].body)
        wrong_code = '111111' if real_code != '111111' else '222222'

        # 4 неверные попытки
        for idx in range(1, 5):
            resp = c.post(
                '/api/auth/email-code/verify/',
                {'email': self.student.email, 'code': wrong_code, 'mode': 'login'},
                format='json',
            )
            self.assertEqual(resp.status_code, 400)
            self.assertEqual(resp.data.get('attempts_left'), 5 - idx)

        # 5-я неверная попытка -> аннулирует код
        resp5 = c.post(
            '/api/auth/email-code/verify/',
            {'email': self.student.email, 'code': wrong_code, 'mode': 'login'},
            format='json',
        )
        self.assertEqual(resp5.status_code, 400)
        self.assertEqual(resp5.data.get('attempts_left'), 0)
        self.assertTrue(resp5.data.get('invalidated'))

        rec = EmailAuthCode.objects.get(email=self.student.email)
        self.assertIsNotNone(rec.used_at)
        self.assertEqual(rec.attempts, 5)

        # Даже правильный код теперь отвергнут
        resp_real = c.post(
            '/api/auth/email-code/verify/',
            {'email': self.student.email, 'code': real_code, 'mode': 'login'},
            format='json',
        )
        self.assertEqual(resp_real.status_code, 400)

    def test_email_code_expired_rejected(self):
        c = APIClient()
        c.post('/api/auth/email-code/request/', {'email': self.student.email, 'purpose': 'login'}, format='json')
        code = _extract_six_digit_code(mail.outbox[0].body)
        EmailAuthCode.objects.filter(email=self.student.email).update(
            expires_at=timezone.now() - timedelta(minutes=1)
        )
        resp = c.post(
            '/api/auth/email-code/verify/',
            {'email': self.student.email, 'code': code, 'mode': 'login'},
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('истёк', resp.data.get('error', '').lower())

    def test_email_code_instant_login_and_single_use(self):
        c = APIClient()
        c.post('/api/auth/email-code/request/', {'email': self.student.email, 'purpose': 'login'}, format='json')
        code = _extract_six_digit_code(mail.outbox[0].body)

        resp = c.post(
            '/api/auth/email-code/verify/',
            {'email': self.student.email, 'code': code, 'mode': 'login'},
            format='json',
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('access', resp.data)
        self.assertIn('refresh', resp.data)
        self.assertEqual(resp.data['user']['username'], self.student.username)

        # Выданный access валиден
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
        me_resp = c.get('/api/auth/me/')
        self.assertEqual(me_resp.status_code, 200)
        self.assertEqual(me_resp.data['username'], self.student.username)

        # Повторное использование того же кода запрещено
        c.credentials()
        reuse = c.post(
            '/api/auth/email-code/verify/',
            {'email': self.student.email, 'code': code, 'mode': 'login'},
            format='json',
        )
        self.assertEqual(reuse.status_code, 400)

    def test_email_code_password_reset_revokes_old_tokens(self):
        c = APIClient()

        # 1. Выпускаем «старую» пару токенов с iat на 10 секунд раньше
        old_refresh = RefreshToken.for_user(self.student)
        old_access = old_refresh.access_token
        old_access['iat'] = int((timezone.now() - timedelta(seconds=10)).timestamp())
        old_access_str = str(old_access)
        old_refresh_str = str(old_refresh)

        # Проверяем, что старый access сейчас работает
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {old_access_str}')
        self.assertEqual(c.get('/api/auth/me/').status_code, 200)
        c.credentials()

        # 2. Запрашиваем код сброса
        r_req = c.post('/api/auth/email-code/request/', {'email': self.student.email, 'purpose': 'reset'}, format='json')
        self.assertEqual(r_req.status_code, 200)
        code = _extract_six_digit_code(mail.outbox[0].body)

        # 3. Слабый пароль отклоняется, НЕ сжигая верный код
        r_weak = c.post(
            '/api/auth/email-code/verify/',
            {'email': self.student.email, 'code': code, 'mode': 'reset', 'new_password': '123'},
            format='json',
        )
        self.assertEqual(r_weak.status_code, 400)

        # 4. Сильный новый пароль -> сброс + свежие JWT + отзыв старых токенов
        r_reset = c.post(
            '/api/auth/email-code/verify/',
            {
                'email': self.student.email,
                'code': code,
                'mode': 'reset',
                'new_password': 'BrandNewStrongPassword987!',
            },
            format='json',
        )
        self.assertEqual(r_reset.status_code, 200, r_reset.data)
        self.assertTrue(r_reset.data.get('reset'))
        self.assertIn('access', r_reset.data)
        self.assertIn('refresh', r_reset.data)

        # Старый access мгновенно отклонён по password_changed_at
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {old_access_str}')
        self.assertEqual(c.get('/api/auth/me/').status_code, 401)

        # Старый refresh заблэклистен
        c.credentials()
        r_old_ref = c.post('/api/auth/jwt/refresh/', {'refresh': old_refresh_str}, format='json')
        self.assertEqual(r_old_ref.status_code, 401)

        # Новый access работает
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r_reset.data['access']}")
        self.assertEqual(c.get('/api/auth/me/').status_code, 200)

        # Старый пароль больше не подходит, новый подходит
        c.credentials()
        self.assertEqual(
            c.post('/api/auth/login/', {'username': self.student.username, 'password': 'StrongPassword123!'}, format='json').status_code,
            401,
        )
        self.assertEqual(
            c.post('/api/auth/login/', {'username': self.student.username, 'password': 'BrandNewStrongPassword987!'}, format='json').status_code,
            200,
        )

    # ------------------------------------------------------------------
    # 3. Parent weekly digests management command (--dry-run, email, TG)
    # ------------------------------------------------------------------
    def test_send_parent_digests_dry_run_email_and_telegram(self):
        parent_email = User.objects.create_user(
            username='par_email',
            email='parent.digest@eduplatform.kg',
            password='StrongPassword123!',
            role='parent',
            first_name='Мария',
        )
        parent_tg = User.objects.create_user(
            username='par_tg',
            email='',
            password='StrongPassword123!',
            role='parent',
            first_name='Бакыт',
            telegram_chat_id='555123456',
        )
        parent_empty = User.objects.create_user(
            username='par_empty',
            email='',
            password='StrongPassword123!',
            role='parent',
        )

        ParentLink.objects.create(parent=parent_email, student=self.student)
        ParentLink.objects.create(parent=parent_tg, student=self.student)
        ParentLink.objects.create(parent=parent_empty, student=self.student)

        room = Classroom.objects.create(title='Алгебра 9А', owner=self.teacher)
        Enrollment.objects.create(classroom=room, student=self.student)

        today = timezone.localdate()
        jl1 = JournalLesson.objects.create(
            classroom=room,
            teacher=self.teacher,
            date=today - timedelta(days=1),
            lesson_num=1,
            topic='Квадратные уравнения',
            homework='№ 15–18',
        )
        jl2 = JournalLesson.objects.create(
            classroom=room,
            teacher=self.teacher,
            date=today,
            lesson_num=2,
            topic='Контрольная работа',
            homework='Повторить §4',
        )
        JournalEntry.objects.create(lesson=jl1, student=self.student, grade=5, weight=1.0)
        JournalEntry.objects.create(lesson=jl2, student=self.student, grade=2, attendance='absent', weight=1.0)
        HomeworkCheck.objects.create(student=self.student, lesson=jl1, is_done=True)

        # 1) --dry-run (без TELEGRAM_BOT_TOKEN -> email-родитель в dry-run, tg-родитель и пустой пропущены)
        out_dry = io.StringIO()
        with override_settings(TELEGRAM_BOT_TOKEN=''):
            call_command('send_parent_digests', '--dry-run', stdout=out_dry)
        dry_text = out_dry.getvalue()
        self.assertIn('[DRY-RUN] @par_email -> email:parent.digest@eduplatform.kg', dry_text)
        self.assertIn('Айбек Асанов', dry_text)
        self.assertIn('3.50', dry_text)  # (5 + 2) / 2
        self.assertIn('1 / 2', dry_text)  # 1 из 2 ДЗ выполнено
        self.assertIn('Алгебра 9А', dry_text)  # предмет с двойкой
        self.assertEqual(len(mail.outbox), 0)

        # 2) Реальная отправка с TELEGRAM_BOT_TOKEN (мок Telegram + locmem email)
        out_live = io.StringIO()
        with (
            override_settings(TELEGRAM_BOT_TOKEN='fake-tg-token-123'),
            patch('apps.school.management.commands.send_parent_digests.send_telegram_message') as mock_tg,
        ):
            call_command('send_parent_digests', stdout=out_live)

        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['parent.digest@eduplatform.kg'])
        self.assertIn('3.50', mail.outbox[0].body)
        mock_tg.assert_called_once()
        tg_args = mock_tg.call_args[0]
        self.assertEqual(tg_args[0], 'fake-tg-token-123')
        self.assertEqual(tg_args[1], '555123456')
        self.assertIn('Айбек Асанов', tg_args[2])
        self.assertIn('sent=2, skipped=1, failed=0', out_live.getvalue())


class HttpsEmailBackendsTests(SimpleTestCase):
    """Тесты HTTPS-бэкендов почты для Render Free (где закрыты SMTP-порты 25/465/587)."""

    def test_webhook_email_backend_sends_html_and_text_with_secret(self):
        from django.core.mail import EmailMultiAlternatives
        from apps.common.email_backends import WebhookEmailBackend

        msg = EmailMultiAlternatives(
            subject='Код входа EduPlatform',
            body='Ваш код: 482910',
            from_email='EduPlatform <noreply@eduplatform.kg>',
            to=['student@gmail.com'],
        )
        msg.attach_alternative('<h1>482910</h1>', 'text/html')

        with (
            override_settings(
                EMAIL_WEBHOOK_URL='https://script.google.com/macros/s/test-deploy/exec',
                EMAIL_WEBHOOK_SECRET='super-secret-token-32-chars',
                EMAIL_TIMEOUT=10,
            ),
            patch('apps.common.email_backends._post_json', return_value=(200, '{"ok": true}')) as mock_post,
        ):
            sent = WebhookEmailBackend(fail_silently=False).send_messages([msg])

        self.assertEqual(sent, 1)
        mock_post.assert_called_once()
        url, payload = mock_post.call_args[0][:2]
        self.assertEqual(url, 'https://script.google.com/macros/s/test-deploy/exec')
        self.assertEqual(payload['secret'], 'super-secret-token-32-chars')
        self.assertEqual(payload['to'], ['student@gmail.com'])
        self.assertEqual(payload['subject'], 'Код входа EduPlatform')
        self.assertEqual(payload['text'], 'Ваш код: 482910')
        self.assertEqual(payload['html'], '<h1>482910</h1>')
        self.assertEqual(payload['from_name'], 'EduPlatform')

    def test_webhook_email_backend_rejects_non_https_and_handles_error_json(self):
        from django.core.mail import EmailMessage
        from apps.common.email_backends import WebhookEmailBackend

        msg = EmailMessage('Hi', 'Body', 'a@b.kg', ['u@b.kg'])
        with override_settings(EMAIL_WEBHOOK_URL='http://insecure.example/hook', EMAIL_WEBHOOK_SECRET='sec'):
            with self.assertRaises(ValueError):
                WebhookEmailBackend(fail_silently=False).send_messages([msg])

        with (
            override_settings(EMAIL_WEBHOOK_URL='https://script.google.com/macros/s/x/exec', EMAIL_WEBHOOK_SECRET='sec'),
            patch('apps.common.email_backends._post_json', return_value=(200, '{"ok": false, "error": "unauthorized"}')),
        ):
            self.assertEqual(WebhookEmailBackend(fail_silently=True).send_messages([msg]), 0)
            with self.assertRaises(RuntimeError):
                WebhookEmailBackend(fail_silently=False).send_messages([msg])

    def test_resend_and_brevo_email_backends(self):
        from django.core.mail import EmailMultiAlternatives
        from apps.common.email_backends import BrevoEmailBackend, ResendEmailBackend

        msg = EmailMultiAlternatives('OTP', 'Code 123456', 'Edu <no-reply@edu.kg>', ['to@example.com'])
        msg.attach_alternative('<p>123456</p>', 'text/html')

        with (
            override_settings(RESEND_API_KEY='re_test_123'),
            patch('apps.common.email_backends._post_json', return_value=(200, '{"id":"1"}')) as mock_resend,
        ):
            self.assertEqual(ResendEmailBackend(fail_silently=False).send_messages([msg]), 1)
            self.assertEqual(mock_resend.call_args[0][0], 'https://api.resend.com/emails')
            self.assertEqual(mock_resend.call_args[1]['headers']['Authorization'], 'Bearer re_test_123')

        with (
            override_settings(BREVO_API_KEY='xkeysib-test'),
            patch('apps.common.email_backends._post_json', return_value=(201, '{"messageId":"1"}')) as mock_brevo,
        ):
            self.assertEqual(BrevoEmailBackend(fail_silently=False).send_messages([msg]), 1)
            self.assertEqual(mock_brevo.call_args[0][0], 'https://api.brevo.com/v3/smtp/email')
            self.assertEqual(mock_brevo.call_args[1]['headers']['api-key'], 'xkeysib-test')

