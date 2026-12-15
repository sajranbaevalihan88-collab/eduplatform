import math
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.lingua.models import (
    LinguaDialogueLog,
    LinguaEssaySubmission,
    LinguaExamAttempt,
    LinguaLessonProgress,
)

User = get_user_model()


class BilimLinguaAPITests(TestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(
            username='lingua_u1', password='StrongPassword123!', role='student', first_name='Айбек'
        )
        self.user2 = User.objects.create_user(
            username='lingua_u2', password='StrongPassword123!', role='student', first_name='Алина'
        )
        self.anon = APIClient()
        self.api1 = APIClient()
        self.api1.force_authenticate(user=self.user1)
        self.api2 = APIClient()
        self.api2.force_authenticate(user=self.user2)

    def test_unauthenticated_blocked(self):
        for url in [
            '/api/lingua/lessons/',
            '/api/lingua/phonetics/targets/',
            '/api/lingua/vocabulary/',
            '/api/lingua/essay/topics/',
            '/api/lingua/progress/',
            '/api/lingua/ielts/analytics/',
        ]:
            r = self.anon.get(url)
            self.assertEqual(r.status_code, 401, f'Expected 401 on {url}, got {r.status_code}')

    def test_lessons_flow_and_persistence(self):
        r = self.api1.get('/api/lingua/lessons/')
        self.assertEqual(r.status_code, 200)
        self.assertGreater(len(r.data), 0)
        first_id = r.data[0]['id']

        r_det = self.api1.get(f'/api/lingua/lessons/{first_id}/')
        self.assertEqual(r_det.status_code, 200)
        self.assertIn('exercises', r_det.data)

        r_404 = self.api1.get('/api/lingua/lessons/does-not-exist/')
        self.assertEqual(r_404.status_code, 404)

        answers = {ex['id']: 0 for ex in r_det.data['exercises']}
        r_comp = self.api1.post(
            f'/api/lingua/lessons/{first_id}/complete/',
            {'answers': answers},
            format='json',
        )
        self.assertEqual(r_comp.status_code, 200)
        self.assertIn('score', r_comp.data)
        self.assertTrue(LinguaLessonProgress.objects.filter(user=self.user1, lesson_id=first_id).exists())

    def test_phonetics_analyze_and_spectrogram(self):
        r_t = self.api1.get('/api/lingua/phonetics/targets/')
        self.assertEqual(r_t.status_code, 200)
        self.assertGreaterEqual(len(r_t.data), 4)

        # Synthetic voiced wave near F1=480Hz + F2=1450Hz for 'ө'
        sr = 16000
        samples = [
            0.5 * math.sin(2 * math.pi * 480 * i / sr) + 0.3 * math.sin(2 * math.pi * 1450 * i / sr)
            for i in range(1024)
        ]
        r_an = self.api1.post(
            '/api/lingua/phonetics/analyze/',
            {'phoneme': 'ө', 'audio_samples': samples, 'sample_rate': sr, 'voiced_duration_ms': 320},
            format='json',
        )
        self.assertEqual(r_an.status_code, 200)
        self.assertIn('match_score', r_an.data)

        r_bad = self.api1.post('/api/lingua/phonetics/analyze/', {'phoneme': ''}, format='json')
        self.assertEqual(r_bad.status_code, 400)

        r_sp = self.api1.post(
            '/api/lingua/phonetics/spectrogram/',
            {'phoneme': 'ө', 'audio_samples': samples[:512], 'sample_rate': sr},
            format='json',
        )
        self.assertEqual(r_sp.status_code, 200)
        self.assertIn('frequency_bins', r_sp.data)
        self.assertIn('power_spectrum', r_sp.data)

    def test_vocabulary_and_dialogue_flow(self):
        r_v = self.api1.get('/api/lingua/vocabulary/?q=көл')
        self.assertEqual(r_v.status_code, 200)
        self.assertIsInstance(r_v.data, list)

        r_sc = self.api1.get('/api/lingua/dialogue/scenarios/')
        self.assertEqual(r_sc.status_code, 200)
        self.assertGreater(len(r_sc.data), 0)
        sid = r_sc.data[0]['id']

        r_st = self.api1.get(f'/api/lingua/dialogue/scenarios/{sid}/start/')
        self.assertEqual(r_st.status_code, 200)

        r_step = self.api1.post(
            '/api/lingua/dialogue/step/',
            {'scenario_id': sid, 'user_reply': 'Саламатсызбы! Мага жардам бересизби?', 'step': 1},
            format='json',
        )
        self.assertEqual(r_step.status_code, 200)
        self.assertIn('politeness_score', r_step.data)
        self.assertEqual(LinguaDialogueLog.objects.filter(user=self.user1).count(), 1)

        r_empty = self.api1.post('/api/lingua/dialogue/step/', {'scenario_id': sid, 'user_reply': ''}, format='json')
        self.assertEqual(r_empty.status_code, 400)

    def test_essay_evaluation_real_vs_gibberish(self):
        r_top = self.api1.get('/api/lingua/essay/topics/')
        self.assertEqual(r_top.status_code, 200)
        topic = r_top.data[0]['title_ky']

        r_empty = self.api1.post('/api/lingua/essay/evaluate/', {'essay_text': '   ', 'topic': topic}, format='json')
        self.assertEqual(r_empty.status_code, 400)

        good_ky = (
            "Жаратылышты коргоо — ар бир жарандын маанилүү парзы болуп саналат. "
            "Биздин өлкөбүздө кооз тоолор, таза көлдөр жана жашыл токойлор бар. "
            "Бирок акыркы жылдары экологиялык көйгөйлөр көбөйүп, суу жана аба булганып жатат. "
            "Ошондуктан жаштар таштандыларды иргеп, бак-дарактарды отургузуп, жаратылышка аяр мамиле кылышы керек. "
            "Жыйынтыктап айтканда, таза айлана-чөйрө — келечек муундардын ден соолугунун кепилдиги."
        )
        r_good = self.api1.post('/api/lingua/essay/evaluate/', {'essay_text': good_ky, 'topic': topic}, format='json')
        self.assertEqual(r_good.status_code, 200)

        r_gib = self.api1.post(
            '/api/lingua/essay/evaluate/',
            {'essay_text': 'asdfgh zxcvbn qwert 12345', 'topic': topic},
            format='json',
        )
        self.assertEqual(r_gib.status_code, 200)
        self.assertGreater(r_good.data['total_score'], r_gib.data['total_score'])
        self.assertEqual(LinguaEssaySubmission.objects.filter(user=self.user1).count(), 2)

    def test_ielts_sections_mock_and_user_isolation(self):
        # Grammar
        r_g = self.api1.get('/api/lingua/ielts/grammar/')
        self.assertEqual(r_g.status_code, 200)
        r_gs = self.api1.post('/api/lingua/ielts/grammar/submit/', {'answers': {}}, format='json')
        self.assertEqual(r_gs.status_code, 200)

        # Listening & Reading & Writing & Speaking GET
        for url in [
            '/api/lingua/ielts/listening/',
            '/api/lingua/ielts/reading/',
            '/api/lingua/ielts/writing/prompts/',
            '/api/lingua/ielts/speaking/',
        ]:
            self.assertEqual(self.api1.get(url).status_code, 200, url)

        # Writing submit
        r_ws = self.api1.post(
            '/api/lingua/ielts/writing/submit/',
            {
                'task1_text': 'Графикте билим берүү көрсөткүчтөрү 2020-жылдан 2025-жылга чейин өскөнү байкалат.',
                'task2_text': 'Жасалма интеллект билим берүү системасында мугалимдердин ишин жеңилдетет жана окуучулардын билимин тереңдетет.',
            },
            format='json',
        )
        self.assertEqual(r_ws.status_code, 200)
        attempt_id = r_ws.data.get('attempt_id') or r_ws.data.get('id')
        self.assertTrue(attempt_id)

        # User 1 sees their own attempt; User 2 MUST get 404 (IDOR protection!)
        self.assertEqual(self.api1.get(f'/api/lingua/ielts/attempts/{attempt_id}/').status_code, 200)
        self.assertEqual(self.api2.get(f'/api/lingua/ielts/attempts/{attempt_id}/').status_code, 404)
        self.assertEqual(len(self.api2.get('/api/lingua/ielts/attempts/').data), 0)

        # Settings GET / PUT + validation
        r_set_bad = self.api1.put('/api/lingua/ielts/settings/', {'student_name': 'Айбек', 'target_band': 12.0}, format='json')
        self.assertEqual(r_set_bad.status_code, 400)
        r_set_ok = self.api1.put('/api/lingua/ielts/settings/', {'student_name': 'Айбек К.', 'target_band': 7.5}, format='json')
        self.assertEqual(r_set_ok.status_code, 200)
        self.assertEqual(r_set_ok.data['target_band'], 7.5)

        # Analytics & Progress
        r_an = self.api1.get('/api/lingua/ielts/analytics/')
        self.assertEqual(r_an.status_code, 200)
        self.assertGreaterEqual(r_an.data['total_attempts'], 2)

        r_pr = self.api1.get('/api/lingua/progress/')
        self.assertEqual(r_pr.status_code, 200)
        self.assertEqual(r_pr.data['target_band'], 7.5)
        self.assertGreaterEqual(LinguaExamAttempt.objects.filter(user=self.user1).count(), 2)
