"""Тесты модуля apps.content: валидация загрузок, магические байты, фасад и автономный HTML-экспорт."""
import io
import re

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from PIL import Image
from rest_framework.test import APITestCase

from apps.content import views as content_views
from apps.content.media_views import _validate_upload
from apps.content.models import MediaBlob, Presentation, Slide
from apps.content.services.html_export import build_presentation_html, build_slides_html

User = get_user_model()


class ContentUploadValidationTests(SimpleTestCase):
    def test_facade_reexports_all_public_views_and_helpers(self):
        for attr in (
            'UploadedFileViewSet',
            'PresentationViewSet',
            'SlideViewSet',
            'IsOwnerOrReadOnly',
            'store_media_blob',
            'media_uploads',
            'media_achievements',
            'media_payment_receipts',
            '_validate_upload',
        ):
            self.assertTrue(hasattr(content_views, attr), f'Missing facade export: {attr}')

    def test_rejects_empty_and_dangerous_extensions(self):
        with self.assertRaises(ValueError):
            _validate_upload(SimpleUploadedFile('empty.pdf', b''))

        for bad_name in ('xss.svg', 'page.html', 'evil.js', 'shell.exe'):
            f = SimpleUploadedFile(bad_name, b'<svg onload=alert(1)>')
            with self.assertRaises(ValueError):
                _validate_upload(f)

    def test_rejects_spoofed_pdf_and_docx_magic_bytes(self):
        fake_pdf = SimpleUploadedFile('fake.pdf', b'<html>not a pdf</html>')
        with self.assertRaises(ValueError):
            _validate_upload(fake_pdf)

        fake_docx = SimpleUploadedFile('fake.docx', b'plain text masquerading as docx')
        with self.assertRaises(ValueError):
            _validate_upload(fake_docx)

    def test_accepts_valid_pdf_docx_and_png(self):
        valid_pdf = SimpleUploadedFile('ok.pdf', b'%PDF-1.7\n1 0 obj\n<<>>\nendobj\n')
        self.assertTrue(_validate_upload(valid_pdf))

        valid_docx = SimpleUploadedFile('ok.docx', b'PK\x03\x04dummy-zip-header')
        self.assertTrue(_validate_upload(valid_docx))

        buf = io.BytesIO()
        Image.new('RGB', (4, 4), color=(10, 20, 30)).save(buf, format='PNG')
        valid_png = SimpleUploadedFile('ok.png', buf.getvalue(), content_type='image/png')
        self.assertTrue(_validate_upload(valid_png))

    def test_rejects_corrupted_png(self):
        corrupted = SimpleUploadedFile('broken.png', b'\x89PNG\r\n\x1a\nnot-valid-data')
        with self.assertRaises(ValueError):
            _validate_upload(corrupted)


class PresentationOfflineHtmlExportTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='teacher_html',
            password='Password123!',
            role='teacher',
            first_name='Айгуль',
            last_name='Асанова',
        )
        self.other_user = User.objects.create_user(
            username='student_other',
            password='Password123!',
            role='student',
        )
        self.staff_user = User.objects.create_user(
            username='admin_html',
            password='Password123!',
            role='admin',
            is_staff=True,
        )

        # Create a real small PNG inside MediaBlob to test offline base64 embedding
        png_buf = io.BytesIO()
        Image.new('RGB', (16, 16), color=(37, 99, 235)).save(png_buf, format='PNG')
        self.png_bytes = png_buf.getvalue()
        MediaBlob.objects.create(
            key='pptx_images/test_offline_img.png',
            data=self.png_bytes,
            mime='image/png',
            size=len(self.png_bytes),
        )

        self.public_pres = Presentation.objects.create(
            title='Физика 8 класс: Электричество',
            description='Открытый урок для сельской школы',
            owner=self.owner,
            is_public=True,
        )
        Slide.objects.create(
            presentation=self.public_pres,
            order=0,
            background='#0f172a',
            background_type='gradient',
            gradient='linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
            notes='Повторить закон Ома на доске.',
            content={
                'blocks': [
                    {
                        'id': 'b1',
                        'type': 'text',
                        'content': 'Закон Ома для участка цепи',
                        'style': {'x': 5, 'y': 10, 'w': 90, 'h': 18, 'fontSize': 36, 'bold': True, 'color': '#ffffff'},
                    },
                    {
                        'id': 'b2',
                        'type': 'image',
                        'src': '/media/pptx_images/test_offline_img.png',
                        'style': {'x': 10, 'y': 35, 'w': 35, 'h': 40},
                    },
                    {
                        'id': 'b3',
                        'type': 'shape',
                        'shape': 'rounded',
                        'content': 'I = U / R',
                        'style': {'x': 52, 'y': 35, 'w': 38, 'h': 20, 'fill': '#2563eb', 'textColor': '#ffffff'},
                    },
                ]
            },
        )
        Slide.objects.create(
            presentation=self.public_pres,
            order=1,
            background='#ffffff',
            background_type='solid',
            content={
                'blocks': [
                    {
                        'id': 't1',
                        'type': 'table',
                        'style': {'x': 5, 'y': 10, 'w': 45, 'h': 50},
                        'table': {
                            'rows': 2,
                            'cols': 2,
                            'theme': 'emerald',
                            'cells': [
                                [{'text': 'Величина'}, {'text': 'Единица'}],
                                [{'text': 'Ток (I)'}, {'text': 'Ампер (А)'}],
                            ],
                        },
                    },
                    {
                        'id': 'c1',
                        'type': 'chart',
                        'style': {'x': 54, 'y': 10, 'w': 42, 'h': 55, 'chartType': 'bar'},
                        'chartData': {
                            'title': 'Опыты',
                            'labels': ['Опыт 1', 'Опыт 2'],
                            'values': [12, 24],
                        },
                    },
                ]
            },
        )

        self.private_pres = Presentation.objects.create(
            title='Секретный черновик <script>alert(1)</script>',
            owner=self.owner,
            is_public=False,
        )
        Slide.objects.create(
            presentation=self.private_pres,
            order=0,
            background='#ffffff',
            notes='<script>alert("notes")</script>',
            content={
                'blocks': [
                    {
                        'id': 'x1',
                        'type': 'text',
                        'content': '<script>alert("xss")</script><img src=x onerror=alert(1)>',
                        'style': {'x': 5, 'y': 10, 'w': 90, 'h': 20},
                    },
                    {
                        'id': 'x2',
                        'type': 'video',
                        'src': 'javascript:alert(1)',
                        'style': {'x': 5, 'y': 35, 'w': 40, 'h': 25},
                    },
                    {
                        'id': 'x3',
                        'type': 'image',
                        'src': '/media/payment_receipts/secret_receipt.png',
                        'style': {'x': 50, 'y': 35, 'w': 40, 'h': 25},
                    },
                    {
                        'id': 'x4',
                        'type': 'table',
                        'style': {'x': 5, 'y': 65, 'w': 90, 'h': 25},
                        'table': {
                            'rows': 1,
                            'cols': 1,
                            'cells': [[{'text': '<svg onload=alert(2)>'}]],
                        },
                    },
                ]
            },
        )

    def test_public_presentation_export_html_for_guest_and_student(self):
        # Anonymous guest can export public presentation
        resp = self.client.get(f'/api/presentations/{self.public_pres.id}/export-html/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('text/html', resp['Content-Type'])
        self.assertIn('attachment;', resp['Content-Disposition'])
        self.assertEqual(resp['X-Content-Type-Options'], 'nosniff')

        body = resp.content.decode('utf-8')
        self.assertTrue(body.lstrip().startswith('<!DOCTYPE html>'))
        # Standalone: zero external script/stylesheet CDN references
        self.assertNotRegex(body, r'<script[^>]+src\s*=\s*["\']?https?:', 'External script tag found')
        self.assertNotRegex(body, r'<link[^>]+href\s*=\s*["\']?https?:', 'External stylesheet link found')
        # Content & embedded base64 MediaBlob image
        self.assertIn('Закон Ома для участка цепи', body)
        self.assertIn('I = U / R', body)
        self.assertIn('Ампер (А)', body)
        self.assertIn('data:image/png;base64,', body)
        # Print CSS & slide counter
        self.assertIn('@media print', body)
        self.assertIn('1 / 2', body)
        self.assertIn('Повторить закон Ома на доске.', body)

        # Authenticated other student can also export public presentation
        self.client.force_authenticate(user=self.other_user)
        resp2 = self.client.get(f'/api/presentations/{self.public_pres.id}/export-html/')
        self.assertEqual(resp2.status_code, 200)

    def test_private_presentation_export_html_access_control(self):
        url = f'/api/presentations/{self.private_pres.id}/export-html/'

        # Anonymous guest -> 403 or 404
        resp_anon = self.client.get(url)
        self.assertIn(resp_anon.status_code, (403, 404))

        # Other authenticated student -> 403 or 404
        self.client.force_authenticate(user=self.other_user)
        resp_other = self.client.get(url)
        self.assertIn(resp_other.status_code, (403, 404))

        # Owner -> 200
        self.client.force_authenticate(user=self.owner)
        resp_owner = self.client.get(url)
        self.assertEqual(resp_owner.status_code, 200)

        # Staff/admin -> 200
        self.client.force_authenticate(user=self.staff_user)
        resp_staff = self.client.get(url)
        self.assertEqual(resp_staff.status_code, 200)

    def test_html_export_escapes_xss_and_blocks_private_media(self):
        self.client.force_authenticate(user=self.owner)
        resp = self.client.get(f'/api/presentations/{self.private_pres.id}/export-html/')
        self.assertEqual(resp.status_code, 200)
        body = resp.content.decode('utf-8')

        # Raw dangerous tags/handlers must NEVER appear unescaped
        self.assertNotIn('<script>alert', body)
        self.assertNotIn('<img src=x onerror=', body)
        self.assertNotIn('<svg onload=', body)
        self.assertNotIn('href="javascript:', body)
        self.assertNotIn('secret_receipt.png', body)

        # Escaped text should be safely preserved
        self.assertIn('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;', body)
        self.assertIn('&lt;svg onload=alert(2)&gt;', body)

        # Verify pure builder directly as well (SVG data URI blocked, zero external scripts)
        raw_html = build_slides_html(
            title='<b>Test</b>',
            slides_data=[
                {
                    'background': 'javascript:alert(1)',
                    'content': {
                        'blocks': [
                            {'type': 'image', 'src': 'data:image/svg+xml,<svg onload=alert(1)>', 'style': {'x': 0, 'y': 0, 'w': 50, 'h': 50}},
                        ]
                    },
                }
            ],
        )
        self.assertNotIn('data:image/svg', raw_html)
        self.assertNotIn('javascript:alert', raw_html)
        self.assertIn('&lt;b&gt;Test&lt;/b&gt;', raw_html)
        self.assertFalse(re.search(r'<script[^>]+src=', raw_html))

    def test_export_html_payload_endpoint_requires_auth_and_builds_html(self):
        url = '/api/presentations/export-html/'
        payload = {
            'title': 'Черновик редактора',
            'slides': [
                {
                    'background': '#ffffff',
                    'content': {
                        'blocks': [{'id': '1', 'type': 'text', 'content': 'Привет из редактора!', 'style': {'x': 10, 'y': 10, 'w': 80, 'h': 20}}]
                    },
                }
            ],
        }
        # Unauthenticated -> 401
        resp_unauth = self.client.post(url, payload, format='json')
        self.assertEqual(resp_unauth.status_code, 401)

        # Authenticated -> 200 standalone HTML
        self.client.force_authenticate(user=self.owner)
        resp_ok = self.client.post(url, payload, format='json')
        self.assertEqual(resp_ok.status_code, 200)
        self.assertIn('text/html', resp_ok['Content-Type'])
        body = resp_ok.content.decode('utf-8')
        self.assertIn('Привет из редактора!', body)
        self.assertIn('<!DOCTYPE html>', body)

        # Helper direct call works cleanly on Presentation instance
        direct = build_presentation_html(self.public_pres)
        self.assertIn('Физика 8 класс: Электричество', direct)
