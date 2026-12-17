"""Тесты модуля apps.content: валидация загрузок, магические байты и фасад обратной совместимости."""
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from PIL import Image

from apps.content import views as content_views
from apps.content.media_views import _validate_upload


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
