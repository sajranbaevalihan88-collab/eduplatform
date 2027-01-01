"""Unit and access-control tests for apps.classroom (invite join, paid QR gating, RBAC,
homework photo/PDF attachments, interactive LMS assignments, LabCompletion auto-credit)."""
import io
from PIL import Image
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import ParentLink
from apps.classroom.models import Assignment, Classroom, Enrollment, LabCompletion, Submission
from apps.content.models import MediaBlob

User = get_user_model()


def _make_png_bytes(color=(30, 120, 220), size=(32, 32)):
    buf = io.BytesIO()
    Image.new('RGB', size, color=color).save(buf, format='PNG')
    return buf.getvalue()


def _make_webp_bytes(color=(20, 180, 90), size=(32, 32)):
    buf = io.BytesIO()
    Image.new('RGB', size, color=color).save(buf, format='WEBP')
    return buf.getvalue()


class ClassroomSecurityAndFlowTests(TestCase):
    def setUp(self):
        self.teacher = User.objects.create_user(
            username='cls_teacher', password='StrongPassword123!', role='teacher', first_name='Айгуль'
        )
        self.other_teacher = User.objects.create_user(
            username='cls_other_teacher', password='StrongPassword123!', role='teacher'
        )
        self.student = User.objects.create_user(
            username='cls_student', password='StrongPassword123!', role='student'
        )
        self.outsider = User.objects.create_user(
            username='cls_outsider', password='StrongPassword123!', role='student'
        )
        self.parent = User.objects.create_user(
            username='cls_parent', password='StrongPassword123!', role='parent'
        )
        ParentLink.objects.create(parent=self.parent, student=self.student)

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
        self.assertEqual(r_tch.data['owner'], self.teacher.id)
        self.assertEqual(r_tch.data['owner_first_name'], 'Айгуль')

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

    def test_homework_photo_and_pdf_upload_and_submit_without_text(self):
        room = Classroom.objects.create(title='Алгебра 9-А', owner=self.teacher)
        Enrollment.objects.create(classroom=room, student=self.student, access_granted=True)
        asgn = Assignment.objects.create(
            classroom=room, kind='write', manual_title='Решить №145 в тетради', max_score=5
        )

        stu_c = self._client(self.student)
        # Empty answer without attachments -> 400
        r_empty = stu_c.post(f'/api/assignments/{asgn.id}/submit/', {'answer': ''}, format='json')
        self.assertEqual(r_empty.status_code, 400)

        # Upload WebP photo of notebook
        webp_file = SimpleUploadedFile('tetrad_p1.webp', _make_webp_bytes(), content_type='image/webp')
        r_up1 = stu_c.post(f'/api/assignments/{asgn.id}/upload-attachment/', {'file': webp_file})
        self.assertEqual(r_up1.status_code, 201)
        self.assertTrue(r_up1.data['url'].startswith('/media/hw_attachments/'))
        self.assertEqual(r_up1.data['mime'], 'image/webp')
        blob_key = r_up1.data['url'][len('/media/'):]
        self.assertTrue(MediaBlob.objects.filter(key=blob_key).exists())

        # Uploaded media is servable through /media/<path>
        r_media = stu_c.get(r_up1.data['url'])
        self.assertEqual(r_media.status_code, 200)

        # Upload PDF
        pdf_bytes = b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'
        pdf_file = SimpleUploadedFile('solution.pdf', pdf_bytes, content_type='application/pdf')
        r_up2 = stu_c.post(
            f'/api/assignments/{asgn.id}/upload-attachment/',
            {'file': pdf_file, 'current_count': 1},
        )
        self.assertEqual(r_up2.status_code, 201)
        self.assertEqual(r_up2.data['mime'], 'application/pdf')

        # Submit ONLY attachments with empty answer -> 200
        r_sub = stu_c.post(
            f'/api/assignments/{asgn.id}/submit/',
            {'answer': '', 'attachments': [r_up1.data, r_up2.data]},
            format='json',
        )
        self.assertEqual(r_sub.status_code, 200)
        self.assertEqual(len(r_sub.data['attachments']), 2)
        sub = Submission.objects.get(assignment=asgn, student=self.student)
        self.assertEqual(len(sub.attachments), 2)

        # Teacher sees attachments in gradebook
        r_gb = self._client(self.teacher).get(f'/api/classrooms/{room.id}/gradebook/')
        self.assertEqual(r_gb.status_code, 200)
        cell = next(c for c in r_gb.data['cells'] if c['assignment'] == asgn.id and c['student'] == self.student.id)
        self.assertEqual(len(cell['attachments']), 2)

    def test_homework_attachment_validation_security_and_limits(self):
        room = Classroom.objects.create(title='Физика 8-Б', owner=self.teacher)
        Enrollment.objects.create(classroom=room, student=self.student, access_granted=True)
        asgn = Assignment.objects.create(classroom=room, kind='write', manual_title='Лабораторная работа')

        # Outsider blocked
        png = SimpleUploadedFile('p.png', _make_png_bytes(), content_type='image/png')
        r_out = self._client(self.outsider).post(f'/api/assignments/{asgn.id}/upload-attachment/', {'file': png})
        self.assertIn(r_out.status_code, (403, 404))

        # Teacher blocked from uploading as student
        png2 = SimpleUploadedFile('p2.png', _make_png_bytes(), content_type='image/png')
        r_tch = self._client(self.teacher).post(f'/api/assignments/{asgn.id}/upload-attachment/', {'file': png2})
        self.assertEqual(r_tch.status_code, 403)

        stu_c = self._client(self.student)
        # Reject SVG / HTML disguised as PNG
        fake_svg = SimpleUploadedFile('xss.png', b'<svg onload=alert(1)></svg>', content_type='image/png')
        r_svg = stu_c.post(f'/api/assignments/{asgn.id}/upload-attachment/', {'file': fake_svg})
        self.assertEqual(r_svg.status_code, 400)

        # Reject GIF (only jpeg/png/webp/pdf allowed)
        gif_buf = io.BytesIO()
        Image.new('RGB', (16, 16), color=(10, 20, 30)).save(gif_buf, format='GIF')
        gif_file = SimpleUploadedFile('anim.gif', gif_buf.getvalue(), content_type='image/gif')
        r_gif = stu_c.post(f'/api/assignments/{asgn.id}/upload-attachment/', {'file': gif_file})
        self.assertEqual(r_gif.status_code, 400)

        # Reject > 6 files on upload
        png3 = SimpleUploadedFile('p3.png', _make_png_bytes(), content_type='image/png')
        r_max = stu_c.post(f'/api/assignments/{asgn.id}/upload-attachment/', {'file': png3, 'current_count': 6})
        self.assertEqual(r_max.status_code, 400)

        # Reject dangerous attachment URLs in submit
        bad_urls = [
            'https://evil.example/hack.png',
            'http://127.0.0.1/hack.png',
            'javascript:alert(1)',
            'data:image/png;base64,AAAA',
            '//evil.example/hack.png',
            '/media/../secret/file.png',
            '/media/hw_attachments/1/xss.svg',
            '/media/hw_attachments/1/page.html',
        ]
        for bad_url in bad_urls:
            r_bad = stu_c.post(
                f'/api/assignments/{asgn.id}/submit/',
                {'answer': '', 'attachments': [{'url': bad_url, 'name': 'x', 'mime': 'image/png', 'size': 100}]},
                format='json',
            )
            self.assertEqual(r_bad.status_code, 400, f'Expected 400 for URL: {bad_url}')

        # Reject > 6 attachments on submit
        seven = [
            {'url': f'/media/hw_attachments/1/p{i}.webp', 'name': f'p{i}.webp', 'mime': 'image/webp', 'size': 500}
            for i in range(7)
        ]
        r_seven = stu_c.post(f'/api/assignments/{asgn.id}/submit/', {'answer': '', 'attachments': seven}, format='json')
        self.assertEqual(r_seven.status_code, 400)

        # Accept valid /api/media/... URL too
        r_ok = stu_c.post(
            f'/api/assignments/{asgn.id}/submit/',
            {'answer': '', 'attachments': [{'url': '/api/media/hw_attachments/1/ok.jpg', 'name': 'ok.jpg', 'mime': 'image/jpeg', 'size': 1024}]},
            format='json',
        )
        self.assertEqual(r_ok.status_code, 200)

    def test_interactive_assignment_kinds_lab3d_duo_code(self):
        room = Classroom.objects.create(title='Информатика и Физика 10-А', owner=self.teacher)
        tch_c = self._client(self.teacher)

        # Missing target_slug on lab3d -> 400
        r_bad = tch_c.post('/api/assignments/', {'classroom': room.id, 'kind': 'lab3d'}, format='json')
        self.assertEqual(r_bad.status_code, 400)

        # Valid lab3d
        r_lab = tch_c.post('/api/assignments/', {
            'classroom': room.id,
            'kind': 'lab3d',
            'target_slug': 'physics',
            'max_score': 100,
        }, format='json')
        self.assertEqual(r_lab.status_code, 201)
        self.assertEqual(r_lab.data['target_slug'], 'physics')
        self.assertIn('Физическая', r_lab.data['title'])

        # Valid duo
        r_duo = tch_c.post('/api/assignments/', {
            'classroom': room.id,
            'kind': 'duo',
            'target_slug': 'kyrgyz',
            'target_config': {'level': 12},
            'max_score': 100,
        }, format='json')
        self.assertEqual(r_duo.status_code, 201)
        self.assertEqual(r_duo.data['target_slug'], 'kyrgyz')
        self.assertEqual(r_duo.data['target_config'], {'level': 12})
        self.assertIn('Кыргызский', r_duo.data['title'])

        # Valid code
        r_code = tch_c.post('/api/assignments/', {
            'classroom': room.id,
            'kind': 'code',
            'target_slug': 'python',
            'manual_title': 'Циклы for в Python',
            'max_score': 10,
        }, format='json')
        self.assertEqual(r_code.status_code, 201)
        self.assertEqual(r_code.data['title'], 'Циклы for в Python')
        self.assertEqual(r_code.data['target_slug'], 'python')

    def test_lab_completions_get_post_best_score_auto_credit_and_portfolio(self):
        room = Classroom.objects.create(title='Физика 9-А', owner=self.teacher)
        Enrollment.objects.create(classroom=room, student=self.student, access_granted=True)
        asgn_phys = Assignment.objects.create(
            classroom=room, kind='lab3d', target_slug='physics', manual_title='Маятник 3D', max_score=5
        )
        asgn_pres = Assignment.objects.create(
            classroom=room, kind='lab3d', target_slug='president-sim', manual_title='Экономика КР', max_score=100
        )

        stu_c = self._client(self.student)
        # 1) POST completion for physics (WITHOUT explicit assignment_id -> auto-matches by target_slug!)
        r1 = stu_c.post('/api/classrooms/lab-completions/', {
            'lab_slug': 'physics',
            'lab_title': 'Физическая лаборатория',
            'score': 80,
            'max_score': 100,
            'tasks_completed': 8,
            'total_tasks': 10,
            'duration_sec': 145,
            'details': {'exp': 'pendulum'},
        }, format='json')
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r1.data['score'], 80)
        self.assertIn(asgn_phys.id, r1.data['credited_assignments'])

        sub_phys = Submission.objects.get(assignment=asgn_phys, student=self.student)
        self.assertEqual(sub_phys.score, 4.0)  # 80% of max_score=5
        self.assertIn('Физическая лаборатория', sub_phys.answer)

        # 2) Lower score does NOT overwrite best score
        r2 = stu_c.post('/api/classrooms/lab-completions/', {
            'lab_slug': 'physics',
            'score': 50,
            'max_score': 100,
            'tasks_completed': 5,
            'total_tasks': 10,
            'duration_sec': 60,
        }, format='json')
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data['score'], 80)
        sub_phys.refresh_from_db()
        self.assertEqual(sub_phys.score, 4.0)

        # 3) Higher score upgrades both LabCompletion and Submission
        r3 = stu_c.post('/api/classrooms/lab-completions/', {
            'lab_slug': 'physics',
            'score': 100,
            'max_score': 100,
            'tasks_completed': 10,
            'total_tasks': 10,
            'duration_sec': 210,
        }, format='json')
        self.assertEqual(r3.status_code, 200)
        self.assertEqual(r3.data['score'], 100)
        sub_phys.refresh_from_db()
        self.assertEqual(sub_phys.score, 5.0)

        # 4) Explicit assignment_id for president-sim
        r_pres = stu_c.post('/api/classrooms/lab-completions/', {
            'lab_slug': 'president-sim',
            'lab_title': 'Симулятор Президента',
            'score': 92,
            'max_score': 100,
            'duration_sec': 300,
            'assignment_id': asgn_pres.id,
        }, format='json')
        self.assertEqual(r_pres.status_code, 201)
        self.assertIn(asgn_pres.id, r_pres.data['credited_assignments'])
        self.assertEqual(Submission.objects.get(assignment=asgn_pres, student=self.student).score, 92.0)

        # 5) GET permissions: self, teacher, parent allowed; outsider & unrelated teacher 403
        self.assertEqual(len(stu_c.get('/api/classrooms/lab-completions/').data), 2)
        self.assertEqual(
            self._client(self.teacher).get(f'/api/classrooms/lab-completions/?student_id={self.student.id}').status_code,
            200,
        )
        self.assertEqual(
            self._client(self.parent).get(f'/api/classrooms/lab-completions/?student_id={self.student.id}').status_code,
            200,
        )
        self.assertEqual(
            self._client(self.other_teacher).get(f'/api/classrooms/lab-completions/?student_id={self.student.id}').status_code,
            403,
        )
        self.assertEqual(
            self._client(self.outsider).get(f'/api/classrooms/lab-completions/?student_id={self.student.id}').status_code,
            403,
        )

        # 6) Portfolio includes labs_summary
        r_pf = stu_c.get('/api/portfolio/')
        self.assertEqual(r_pf.status_code, 200)
        self.assertIsNotNone(r_pf.data['labs_summary'])
        self.assertEqual(r_pf.data['labs_summary']['completed_count'], 2)
        self.assertEqual(len(r_pf.data['labs_summary']['items']), 2)
        self.assertEqual(LabCompletion.objects.filter(user=self.student).count(), 2)
