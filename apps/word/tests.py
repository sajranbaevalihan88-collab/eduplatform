import io

from django.test import SimpleTestCase
from docx import Document

from .views import html_to_docx_bytes, sanitize_html


class WordExportTests(SimpleTestCase):
    def test_sanitize_preserves_editor_formatting_and_removes_unsafe_css(self):
        source = (
            '<p style="text-align:center;line-height:1.5">'
            '<span style="font-family:Arial;font-size:14pt;font-weight:bold;'
            'color:#112233;background-image:url(https://bad.example)">Текст</span>'
            '<script>alert(1)</script></p>'
        )
        clean = sanitize_html(source)
        self.assertIn('text-align: center', clean)
        self.assertIn('line-height: 1.5', clean)
        self.assertIn('font-family: arial', clean)
        self.assertIn('font-size: 14pt', clean)
        self.assertIn('font-weight: bold', clean)
        self.assertIn('color: #112233', clean)
        self.assertNotIn('background-image', clean)
        self.assertNotIn('script', clean)

    def test_export_preserves_run_styles_and_page_size(self):
        body = (
            '<p style="text-align:center">'
            '<span style="font-size:14pt;font-weight:bold;color:#112233">Готово</span>'
            '</p>'
        )
        data = html_to_docx_bytes(sanitize_html(body), 'A5')
        doc = Document(io.BytesIO(data))
        run = doc.paragraphs[0].runs[0]
        self.assertEqual(run.text, 'Готово')
        self.assertTrue(run.bold)
        self.assertEqual(run.font.size.pt, 14)
        self.assertEqual(str(run.font.color.rgb), '112233')
        self.assertAlmostEqual(doc.sections[0].page_width.mm, 148, delta=0.1)
        self.assertAlmostEqual(doc.sections[0].page_height.mm, 210, delta=0.1)

    def test_export_embeds_local_images(self):
        pixel = (
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk'
            '+A8AAQUBAScY42YAAAAASUVORK5CYII='
        )
        body = f'<p><img src="data:image/png;base64,{pixel}" style="width:30px"></p>'
        doc = Document(io.BytesIO(html_to_docx_bytes(sanitize_html(body))))
        self.assertEqual(len(doc.inline_shapes), 1)

    def test_export_decodes_table_text(self):
        doc = Document(io.BytesIO(html_to_docx_bytes(
            '<table><tr><td>А &amp; Б</td></tr></table>'
        )))
        self.assertEqual(doc.tables[0].cell(0, 0).text, 'А & Б')

    def test_sanitize_preserves_url_encoded_word_meta_layout(self):
        from urllib.parse import quote
        import json

        meta = {
            'pb': 'double',
            'pbc': '#2b579a',
            'pbw': 3,
            'wm': 'ЧЕРНОВИК',
            'cols': 2,
            'ori': 'landscape',
            'mm': 'narrow',
            'pt': 'cream',
            'ht': 'Шапка ГОСТ',
            'ft': 'Страница',
            'pn': 0,
            'evil': '<script>alert(1)</script>',
        }
        encoded = quote(json.dumps(meta, ensure_ascii=False))
        source = f'<div class="word-meta" data-word-meta="{encoded}" style="display:none"></div><p>Текст</p>'
        clean = sanitize_html(source)
        self.assertIn('class="word-meta"', clean)
        self.assertIn('data-word-meta="', clean)
        self.assertIn('landscape', clean)
        self.assertIn('double', clean)
        self.assertIn('narrow', clean)
        self.assertIn('cream', clean)
        self.assertIn('Шапка ГОСТ', clean)
        self.assertNotIn('evil', clean)
        self.assertNotIn('<script', clean)


from django.test import TestCase as _DjangoTestCase


class LessonWordCodeBlocksAPITests(_DjangoTestCase):
    def test_word_and_code_blocks_save_and_prevent_idor(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from apps.catalog.models import Subject
        from apps.word.models import WordDocument

        User = get_user_model()
        t1 = User.objects.create_user(username='t_stage_1', password='Password123!', role='teacher')
        t2 = User.objects.create_user(username='t_stage_2', password='Password123!', role='teacher')
        stu = User.objects.create_user(username='s_stage_1', password='Password123!', role='student')
        subj = Subject.objects.create(name='Stage IT', slug='stage-it')
        doc1 = WordDocument.objects.create(
            owner=t1,
            title='Секретный конспект учителя 1',
            page_size='A4',
            body_html='<p>Привет, ученики!</p>',
        )

        c1 = APIClient()
        c1.force_authenticate(user=t1)
        res = c1.post(
            '/api/lessons/',
            {
                'title': 'Урок в одном окне',
                'description': 'Сцена',
                'subject': subj.id,
                'is_published': True,
                'is_public': True,
                'blocks': [
                    {'id': 'b1', 'type': 'text', 'data': {'title': 'Введение', 'content': 'Текст'}},
                    {'id': 'b2', 'type': 'word', 'data': {'word_id': doc1.id, 'title': doc1.title}},
                    {'id': 'b3', 'type': 'code', 'data': {'title': 'Python', 'language': 'python', 'code': 'print(42)'}},
                    {'id': 'b4', 'type': 'board', 'data': {}},
                ],
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201, res.data)
        lesson_id = res.data['id']
        self.assertEqual(len(res.data['embedded_words']), 1)
        self.assertEqual(res.data['embedded_words'][0]['title'], doc1.title)

        # Student sees teacher 1's embedded Word document cleanly
        cs = APIClient()
        cs.force_authenticate(user=stu)
        rs = cs.get(f'/api/lessons/{lesson_id}/')
        self.assertEqual(rs.status_code, 200)
        self.assertEqual(len(rs.data['embedded_words']), 1)
        self.assertIn('Привет, ученики!', rs.data['embedded_words'][0]['body_html'])

        # IDOR protection: Teacher 2 cannot attach Teacher 1's private Word doc
        c2 = APIClient()
        c2.force_authenticate(user=t2)
        r_idor = c2.post(
            '/api/lessons/',
            {
                'title': 'Чужой урок',
                'subject': subj.id,
                'blocks': [{'id': 'x1', 'type': 'word', 'data': {'word_id': doc1.id}}],
            },
            format='json',
        )
        self.assertEqual(r_idor.status_code, 201)
        self.assertEqual(r_idor.data['embedded_words'], [])
