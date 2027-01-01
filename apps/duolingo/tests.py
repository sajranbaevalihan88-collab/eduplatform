import io
import sys
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from .curriculum_1000 import get_level_spec
from .asr_service import evaluate_speech
from .python_syllabus import PYTHON_A1_SYLLABUS

User = get_user_model()


class DuolingoIntegrationTests(TestCase):
    def setUp(self):
        self.student = User.objects.create_user(
            username='duo_student',
            password='Password123!',
            role='student',
            first_name='Алихан',
            last_name='С.',
        )
        self.student2 = User.objects.create_user(
            username='duo_student2',
            password='Password123!',
            role='student',
        )
        self.teacher = User.objects.create_user(
            username='duo_teacher',
            password='Password123!',
            role='teacher',
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.student)

    def test_requires_auth_and_isolates_user_progress(self):
        anon = APIClient()
        self.assertEqual(anon.get('/api/duo/courses/').status_code, 401)

        r = self.client.get('/api/duo/courses/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data['courses']), 3)
        self.assertEqual(r.data['profile']['name'], 'Алихан С.')

        # Student 1 completes Python Level 1
        spec = get_level_spec('python', 1)
        ans = {}
        for q in spec['questions']:
            aj = q['answer']
            if q['kind'] == 'mcq':
                ans[str(q['id'])] = aj['correct']
            elif q['kind'] == 'fill_blank':
                ans[str(q['id'])] = aj['accepted'][0]
            elif q['kind'] == 'word_bank':
                ans[str(q['id'])] = aj['tokens']
            elif q['kind'] == 'code_task':
                ans[str(q['id'])] = {'passed_tests': True, 'code': 'print("Салам!")'}
        r_sub = self.client.post('/api/duo/courses/python/levels/1/submit/', {'answers': ans}, format='json')
        self.assertEqual(r_sub.status_code, 200)
        self.assertEqual(r_sub.data['unlocked_level'], 2)

        # Student 2 MUST still be locked at Level 1!
        c2 = APIClient()
        c2.force_authenticate(user=self.student2)
        self.assertEqual(c2.get('/api/duo/courses/python/levels/2/').status_code, 403)

    def test_stages_locked_gradually_reset_and_public_certificate_verify(self):
        self.client.get('/api/duo/courses/')
        r_path = self.client.get('/api/duo/courses/kyrgyz/path/?stage=A1&module=1')
        self.assertEqual(r_path.status_code, 200)
        self.assertTrue(r_path.data['stages'][0]['unlocked'])
        self.assertFalse(r_path.data['stages'][1]['unlocked'])

        # Placement jump to C2
        r_pl = self.client.get('/api/duo/courses/kyrgyz/placement/')
        ans = {}
        for q in r_pl.data['questions']:
            lv = q['id'] // 10
            spec = get_level_spec('kyrgyz', lv)
            q_spec = next(item for item in spec['questions'] if item['id'] == q['id'])
            ans[str(q['id'])] = q_spec['answer']['correct']
        r_pl_sub = self.client.post('/api/duo/courses/kyrgyz/placement/', {'answers': ans}, format='json')
        self.assertEqual(r_pl_sub.status_code, 200)
        self.assertEqual(r_pl_sub.data['unlocked_level'], 881)

        # Pass Level 160 -> A1 certificate -> publicly verifiable without login!
        spec_160 = get_level_spec('kyrgyz', 160)
        ans_160 = {}
        for q in spec_160['questions']:
            aj = q['answer']
            if q['kind'] in ('mcq', 'listening_mcq'):
                ans_160[str(q['id'])] = aj['correct']
            elif q['kind'] == 'fill_blank':
                ans_160[str(q['id'])] = aj['accepted'][0]
            elif q['kind'] == 'word_bank':
                ans_160[str(q['id'])] = aj['tokens']
            elif q['kind'] == 'match_pairs':
                ans_160[str(q['id'])] = aj['pairs']
            elif q['kind'] == 'speaking':
                ans_160[str(q['id'])] = {'passed': True}
        r_160 = self.client.post('/api/duo/courses/kyrgyz/levels/160/submit/', {'answers': ans_160}, format='json')
        self.assertEqual(r_160.status_code, 200)
        code = r_160.data['certificate']['verification_code']
        anon = APIClient()
        r_ver = anon.get(f'/api/duo/certificates/verify/{code}/')
        self.assertEqual(r_ver.status_code, 200)
        self.assertEqual(r_ver.data['learner_name'], 'Алихан С.')

        # Reset returns to A1 Level 1
        r_reset = self.client.post('/api/duo/courses/kyrgyz/reset/')
        self.assertEqual(r_reset.status_code, 200)
        self.assertEqual(r_reset.data['current_unlocked_level'], 1)

    def test_studio_teacher_only_upload_and_tts_override(self):
        # Student gets 403
        self.assertEqual(self.client.get('/api/duo/studio/phrases/').status_code, 403)

        tc = APIClient()
        tc.force_authenticate(user=self.teacher)
        r_list = tc.get('/api/duo/studio/phrases/')
        self.assertEqual(r_list.status_code, 200)
        self.assertGreaterEqual(r_list.data['total'], 40)

        fake_audio = SimpleUploadedFile('clip.webm', b'OggS' + b'\x00' * 300, content_type='audio/webm')
        r_up = tc.post('/api/duo/studio/upload/', {'text': 'Чоң рахмат!', 'lang': 'ky', 'audio': fake_audio})
        self.assertEqual(r_up.status_code, 200)
        h = r_up.data['hash']

        # TTS now serves the DB-stored native recording!
        anon = APIClient()
        r_tts = anon.get('/api/duo/tts/?lang=ky&text=%D0%A7%D0%BE%D2%A3%20%D1%80%D0%B0%D1%85%D0%BC%D0%B0%D1%82%21')
        self.assertEqual(r_tts.status_code, 200)
        self.assertEqual(r_tts['Content-Type'], 'audio/webm')

        r_del = tc.delete(f'/api/duo/studio/delete/{h}/')
        self.assertEqual(r_del.status_code, 200)

    def test_40_level_python_syllabus_and_speech_eval(self):
        self.assertEqual(len(PYTHON_A1_SYLLABUS), 40)
        for idx, item in enumerate(PYTHON_A1_SYLLABUS, 1):
            ct = item['code_task']
            ns = {}
            buf = io.StringIO()
            old = sys.stdout
            sys.stdout = buf
            try:
                exec(ct['solution_code'], ns)
            finally:
                sys.stdout = old
            if ct['mode'] == 'stdout':
                self.assertEqual(buf.getvalue().strip(), ct['visible_tests'][0]['expected_stdout'], f'Lv {idx}')
            else:
                fn = ns[ct['function_name']]
                for tc in ct['visible_tests'] + ct['hidden_tests']:
                    self.assertEqual(fn(*tc['args']), tc['expected'], f'Lv {idx}')

        self.assertTrue(evaluate_speech('Менин атым Алихан.', 'Менин атым Алихан.')['passed'])
        self.assertTrue(evaluate_speech('Чоң ыракмат', 'Чоң рахмат!')['passed'])
        self.assertTrue(evaluate_speech("I'm a student.", 'I am a student.')['passed'])
        self.assertFalse(evaluate_speech('привет мир', 'Саламатсызбы, байке!')['passed'])

    def test_static_audio_has_no_tmp_or_corrupt_files(self):
        from .tts_service import STATIC_AUDIO_DIR

        self.assertTrue(STATIC_AUDIO_DIR.exists())
        all_files = list(STATIC_AUDIO_DIR.iterdir())
        self.assertGreater(len(all_files), 100)
        tmp_files = [f.name for f in all_files if '.tmp.' in f.name or f.name.endswith('.tmp.mp3')]
        empty_files = [f.name for f in all_files if f.stat().st_size < 100]
        self.assertEqual(tmp_files, [], f'Found leftover temp files: {tmp_files}')
        self.assertEqual(empty_files, [], f'Found empty/corrupt audio files: {empty_files}')

    def test_tts_static_audio_normalization_lookup(self):
        from .tts_service import find_static_audio, normalize_lookup_key

        # Unit check for normalization rules: case, whitespace, punctuation, ё↔е, рахмат↔ыракмат
        self.assertEqual(normalize_lookup_key('  Чоң  ыракмат!!! ', 'ky'), 'чоң рахмат')
        self.assertEqual(normalize_lookup_key('Чоң рахмат!', 'ky'), 'чоң рахмат')
        self.assertEqual(normalize_lookup_key('Её тётя?', 'ky'), 'ее тетя')

        # Static audio lookup hits existing pre-generated mp3 despite casing/punctuation/ыракмат
        exact = find_static_audio('Чоң рахмат!', 'ky')
        self.assertIsNotNone(exact)
        for variant in ('чоң рахмат', '  ЧОҢ   РАХМАТ!!! ', 'Чоң ыракмат!', 'чоң ыракмат', 'Чоң рахмат.'):
            matched = find_static_audio(variant, 'ky')
            self.assertIsNotNone(matched, f'Variant did not resolve static audio: {variant!r}')
            self.assertEqual(matched[0], exact[0])

        # English case & punctuation tolerance
        en_exact = find_static_audio('Good morning!', 'en')
        self.assertIsNotNone(en_exact)
        en_var = find_static_audio('  good   morning  ', 'en')
        self.assertIsNotNone(en_var)
        self.assertEqual(en_var[0], en_exact[0])

        # HTTP endpoint serves actual audio for normalized variant
        anon = APIClient()
        r_tts = anon.get('/api/duo/tts/', {'lang': 'ky', 'text': 'чоң ыракмат'})
        self.assertEqual(r_tts.status_code, 200)
        self.assertTrue(r_tts['Content-Type'].startswith('audio/'))

    def test_tts_graceful_fallback_without_heavy_deps(self):
        from unittest.mock import patch
        from .tts_service import TTSUnavailableError

        anon = APIClient()
        # Unknown phrase + missing torch/transformers -> HTTP 200 structured fallback JSON (never 500/503)
        with patch('apps.duolingo.tts_service._synth_kyrgyz_wav', side_effect=TTSUnavailableError('torch not installed')):
            r_ky = anon.get('/api/duo/tts/', {'lang': 'ky', 'text': 'Уникальная фраза без статики 98765'})
        self.assertEqual(r_ky.status_code, 200)
        self.assertEqual(r_ky.data['ok'], False)
        self.assertEqual(r_ky.data['fallback'], 'browser_tts')
        self.assertEqual(r_ky.data['lang'], 'ky')
        self.assertIn('reason', r_ky.data)

        with patch('apps.duolingo.tts_service._synth_english_mp3', side_effect=TTSUnavailableError('edge-tts offline')):
            r_en = anon.get('/api/duo/tts/', {'lang': 'en', 'text': 'Completely unknown english phrase 98765'})
        self.assertEqual(r_en.status_code, 200)
        self.assertEqual(r_en.data['ok'], False)
        self.assertEqual(r_en.data['fallback'], 'browser_tts')
        self.assertEqual(r_en.data['lang'], 'en')

    def test_asr_graceful_fallback_without_groq_and_torch(self):
        import os
        from unittest.mock import patch

        fake_audio = SimpleUploadedFile('speech.webm', b'OggS' + b'\x00' * 500, content_type='audio/webm')
        env_without_groq = {k: v for k, v in os.environ.items() if k != 'GROQ_API_KEY'}
        with patch.dict(os.environ, env_without_groq, clear=True):
            with patch('apps.duolingo.asr_service._transcribe_local_kyrgyz_whisper', side_effect=ImportError('No module named av')):
                r = self.client.post(
                    '/api/duo/asr/',
                    {'audio': fake_audio, 'target_text': 'Чоң рахмат!', 'lang': 'ky'},
                )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['ok'], False)
        self.assertEqual(r.data['fallback'], 'browser_asr')
        self.assertEqual(r.data['reason'], 'GROQ_API_KEY not configured')

        # Browser Web Speech Recognition transcript evaluation path works without audio/GROQ
        r_tr = self.client.post(
            '/api/duo/asr/',
            {'transcript': 'Чоң рахмат', 'target_text': 'Чоң рахмат!', 'lang': 'ky'},
            format='json',
        )
        self.assertEqual(r_tr.status_code, 200)
        self.assertTrue(r_tr.data['ok'])
        self.assertTrue(r_tr.data['passed'])
        self.assertEqual(r_tr.data['engine'], 'browser-speech-recognition')
