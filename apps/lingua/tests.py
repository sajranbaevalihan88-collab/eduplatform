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

    def test_english_ielts_academic_placement_and_mock(self):
        from apps.lingua.ielts_en_data import EN_GRAMMAR_QUESTIONS

        # 1. Grammar A1-C2 Placement: answer A1, A2, B1 correctly -> should place exactly at B1
        r_g = self.api1.get('/api/lingua/ielts/grammar/?lang=en')
        self.assertEqual(r_g.status_code, 200)
        self.assertEqual(r_g.data['total_questions'], 30)
        ans_b1 = {
            q['id']: q['correct']
            for q in EN_GRAMMAR_QUESTIONS
            if q['level'] in ('A1', 'A2', 'B1')
        }
        r_gs = self.api1.post('/api/lingua/ielts/grammar/submit/', {'lang': 'en', 'answers': ans_b1}, format='json')
        self.assertEqual(r_gs.status_code, 200)
        self.assertEqual(r_gs.data['cefr_level'], 'B1')
        self.assertEqual(r_gs.data['correct_count'], 15)
        self.assertEqual(len(r_gs.data['review']), 30)

        # 2. Listening & Reading GET + submit
        self.assertEqual(self.api1.get('/api/lingua/ielts/listening/?lang=en').status_code, 200)
        r_ls = self.api1.post(
            '/api/lingua/ielts/listening/submit/',
            {'lang': 'en', 'answers': {'el_q01': '20', 'el_q02': 'four', 'el_q03': 'Third floor'}},
            format='json',
        )
        self.assertEqual(r_ls.status_code, 200)
        self.assertEqual(r_ls.data['correct_count'], 3)

        self.assertEqual(self.api1.get('/api/lingua/ielts/reading/?lang=en').status_code, 200)
        r_rs = self.api1.post(
            '/api/lingua/ielts/reading/submit/',
            {'lang': 'en', 'answers': {'er_q01': 'FALSE', 'er_q02': 'TRUE', 'er_q05': 'green gentrification'}},
            format='json',
        )
        self.assertEqual(r_rs.status_code, 200)
        self.assertEqual(r_rs.data['correct_count'], 3)

        # 3. Writing: real academic essay MUST beat gibberish strictly
        self.assertEqual(self.api1.get('/api/lingua/ielts/writing/prompts/?lang=en').status_code, 200)
        good_en = (
            "Artificial intelligence tutors are rapidly reshaping modern education. "
            "On the one hand, adaptive software can personalize exercises so that students who struggle with mathematics "
            "or languages receive immediate, targeted feedback. Consequently, inequality between underfunded schools and "
            "wealthy academies may decline substantially.\n\n"
            "On the other hand, excessive reliance on automated answers can weaken critical thinking and independent "
            "problem-solving. If learners copy generated essays without understanding the underlying methodology, "
            "assessment loses its meaning. Therefore, teachers should integrate AI as a guided study aid rather than a "
            "replacement for human mentorship.\n\n"
            "In conclusion, although automated tools offer compelling efficiency gains, schools must establish clear "
            "ethical guidelines so students remain active, reflective thinkers."
        )
        r_w_good = self.api1.post(
            '/api/lingua/ielts/writing/submit/',
            {'lang': 'en', 'task2_text': good_en, 'task2_prompt_id': 'en_w2_ai_edu'},
            format='json',
        )
        r_w_gib = self.api1.post(
            '/api/lingua/ielts/writing/submit/',
            {'lang': 'en', 'task2_text': 'asdfg zxcvb qwert 12345 lkjhgf', 'task2_prompt_id': 'en_w2_ai_edu'},
            format='json',
        )
        self.assertEqual(r_w_good.status_code, 200)
        self.assertEqual(r_w_gib.status_code, 200)
        self.assertGreaterEqual(r_w_good.data['overall_band'], 5.5)
        self.assertLessEqual(r_w_gib.data['overall_band'], 2.0)

        # 4. Speaking & Full Mock Exam
        self.assertEqual(self.api1.get('/api/lingua/ielts/speaking/?lang=en').status_code, 200)
        r_mock = self.api1.post(
            '/api/lingua/ielts/mock/submit/',
            {
                'lang': 'en',
                'listening_answers': {'el_q01': '20', 'el_q02': '4'},
                'reading_answers': {'er_q01': 'FALSE', 'er_q02': 'TRUE'},
                'writing_task2_text': good_en,
                'speaking_set_id': 'en_sp1',
                'speaking_responses': [
                    {'question_id': 'esp1_p1_q1', 'part': 1, 'transcript': 'I prefer studying alone because it allows me to concentrate deeply without distractions, although group sessions are useful before exams.'},
                    {'question_id': 'esp1_p2', 'part': 2, 'transcript': 'Recently I learned Python programming for data analysis. At first debugging errors was challenging, however practicing daily improved my efficiency significantly.'},
                ],
            },
            format='json',
        )
        self.assertEqual(r_mock.status_code, 200)
        self.assertIn('overall_band', r_mock.data)
        self.assertTrue(r_mock.data.get('attempt_id'))

        # 5. Portfolio includes lingua_summary for student
        r_pf = self.api1.get('/api/portfolio/')
        self.assertEqual(r_pf.status_code, 200)
        lsum = r_pf.data.get('lingua_summary')
        self.assertIsNotNone(lsum)
        self.assertIsNotNone(lsum.get('en_best_band'))
        self.assertGreaterEqual(lsum.get('total_attempts', 0), 4)

        # 6. KY Grammar returns unified 'review' array
        r_ky_g = self.api1.post('/api/lingua/ielts/grammar/submit/', {'answers': {}}, format='json')
        self.assertEqual(r_ky_g.status_code, 200)
        self.assertGreater(len(r_ky_g.data.get('review', [])), 0)

    def test_phonetics_leading_silence_and_native_male_vowel(self):
        import math
        sr = 16000
        # 0.7s leading silence + 0.5s male native [ө] (F1=420Hz, F2=1320Hz, F3=2200Hz)
        silence = [0.0] * int(sr * 0.7)
        vowel = [
            0.35 * math.sin(2 * math.pi * 420.0 * i / sr)
            + 0.22 * math.sin(2 * math.pi * 1320.0 * i / sr)
            + 0.08 * math.sin(2 * math.pi * 2200.0 * i / sr)
            for i in range(int(sr * 0.5))
        ]
        r = self.api1.post(
            '/api/lingua/phonetics/analyze/',
            {'phoneme': 'ө', 'audio_samples': silence + vowel, 'sample_rate': sr, 'voiced_duration_ms': 500},
            format='json',
        )
        self.assertEqual(r.status_code, 200)
        self.assertGreaterEqual(r.data['match_score'], 80.0)
        self.assertIn('articulatory_advice_ru', r.data['articulation'])

        # Saying [ү] (F1=320Hz, F2=1750Hz) when target is [ө] MUST be penalized strictly (<= 45%)
        wrong_ue = [
            0.35 * math.sin(2 * math.pi * 320.0 * i / sr)
            + 0.22 * math.sin(2 * math.pi * 1750.0 * i / sr)
            + 0.08 * math.sin(2 * math.pi * 2350.0 * i / sr)
            for i in range(int(sr * 0.5))
        ]
        r_wrong = self.api1.post(
            '/api/lingua/phonetics/analyze/',
            {'phoneme': 'ө', 'audio_samples': wrong_ue, 'sample_rate': sr, 'voiced_duration_ms': 500},
            format='json',
        )
        self.assertEqual(r_wrong.status_code, 200)
        self.assertLessEqual(r_wrong.data['match_score'], 45.0)

    def test_essay_strict_cefr_and_word_count_no_dashes(self):
        # 113-word basic text with em-dashes — must NOT count dashes as words and must NOT get C1!
        text = (
            "Табиятты коргоо — ар бир адамдын милдети. Биздин өлкөдө кооз тоолор — суулар жана көлдөр көп. "
            "Биз таза сууну сактап, бак-дарактарды отургузуп турушубуз керек. Адамдар таштандыларды жерге таштабашы керек.\n\n"
            "Бүгүнкү күндө шаарларда аба булганып жатат. Машиналар көбөйүп, түтүн көп чыгып жатат. "
            "Ошондуктан жаштар экологияга көңүл буруп, табиятты сүйүшү керек. Ар бир мектепте тазалык сакталышы керек. "
            "Эгерде биз бак отургузсак, аба таза болот жана ден соолугубуз жакшырат.\n\n"
            "Жыйынтыгында айтсак, жаратылыш — биздин үйүбүз. Биз аны сактасак, келечек балдарыбыз жакшы жашайт. "
            "Ошондуктан баарыбыз биргеликте табиятты коргоп, айланабызды таза кармап жүрөлү."
        )
        r = self.api1.post(
            '/api/lingua/essay/evaluate/',
            {'essay_text': text, 'topic': 'Табиятты коргоо — ар бир жарандын парзы', 'target_level': 'B1'},
            format='json',
        )
        self.assertEqual(r.status_code, 200)
        # No em-dashes counted as words
        self.assertNotIn('C1', r.data['cefr_level'])
        self.assertLess(r.data['total_score'], 21.0)
        self.assertIn('criteria_explanations', r.data)
        self.assertEqual(set(r.data['criteria_explanations'].keys()), {'content', 'structure', 'lexicon', 'harmony', 'syntax'})

    def test_dialogue_bazaar_bargain_no_repeat(self):
        r_start = self.api1.get('/api/lingua/dialogue/scenarios/bazaar_trade/start/')
        self.assertEqual(r_start.status_code, 200)
        greeting = r_start.data['tutor_reply_ky']

        r_step = self.api1.post(
            '/api/lingua/dialogue/step/',
            {
                'scenario_id': 'bazaar_trade',
                'user_reply': 'Эки килограмм алсам, канчадан бересиз? Бираз арзандатасызбы?',
                'step': 2,
            },
            format='json',
        )
        self.assertEqual(r_step.status_code, 200)
        self.assertNotEqual(r_step.data['tutor_reply_ky'], greeting)
        self.assertIn('250', r_step.data['tutor_reply_ky'])
        self.assertIn('500', r_step.data['tutor_reply_ky'])
        self.assertTrue(r_step.data.get('politeness_breakdown'))



