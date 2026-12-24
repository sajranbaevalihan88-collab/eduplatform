"""Idempotent demo content seeder for EduPlatform showcases (lessons, tests, classroom, chat, Word)."""
from datetime import timedelta
from urllib.parse import quote
import json

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import ParentLink
from apps.assessments.models import AnswerOption, Question, Test
from apps.catalog.models import Subject
from apps.classroom.models import Announcement, Assignment, Classroom, Enrollment, Submission
from apps.content.models import Presentation, Slide
from apps.duolingo.seed_data import seed_all_courses
from apps.lessons.models import Lesson
from apps.messages.models import Message
from apps.word.models import WordDocument


class Command(BaseCommand):
    help = 'Seed rich idempotent demo content (lessons, tests, classroom, messages, Word doc, Duolingo courses)'

    def handle(self, *args, **options):
        User = get_user_model()

        # 1. Demo accounts (teacher, 2 students, 1 parent)
        demo_teacher, _ = User.objects.get_or_create(
            username='demo',
            defaults={
                'email': 'demo@eduplatform.kg',
                'first_name': 'Алихан',
                'last_name': 'Демо',
                'role': 'teacher',
                'bio': 'Преподаватель информатики и STEM · Демо-кабинет EduPlatform',
            },
        )
        if not demo_teacher.check_password('demo1234'):
            demo_teacher.set_password('demo1234')
        demo_teacher.role = 'teacher'
        demo_teacher.save()

        student1, _ = User.objects.get_or_create(
            username='student_demo',
            defaults={
                'email': 'student@eduplatform.kg',
                'first_name': 'Нурислам',
                'last_name': 'Токтогулов',
                'role': 'student',
            },
        )
        if not student1.check_password('demo1234'):
            student1.set_password('demo1234')
            student1.save()

        student2, _ = User.objects.get_or_create(
            username='aidana_9a',
            defaults={
                'email': 'aidana@eduplatform.kg',
                'first_name': 'Айдана',
                'last_name': 'Бакытова',
                'role': 'student',
            },
        )
        if not student2.check_password('demo1234'):
            student2.set_password('demo1234')
            student2.save()

        parent1, _ = User.objects.get_or_create(
            username='parent_demo',
            defaults={
                'email': 'parent@eduplatform.kg',
                'first_name': 'Гүлнур',
                'last_name': 'Токтогулова',
                'role': 'parent',
            },
        )
        if not parent1.check_password('demo1234'):
            parent1.set_password('demo1234')
            parent1.save()

        ParentLink.objects.get_or_create(parent=parent1, student=student1)

        # Resolve subjects safely
        subj_it = Subject.objects.filter(slug__icontains='info').first() or Subject.objects.first()
        subj_phys = Subject.objects.filter(slug__icontains='phys').first() or subj_it
        subj_ky = Subject.objects.filter(slug__icontains='kyrg').first() or subj_it

        # 2. Three rich published lessons
        lessons_spec = [
            {
                'title': 'Алгоритмы и циклы в Python (for и while)',
                'description': 'Разбираем, как автоматизировать повторяющиеся действия в Python, и запускаем код прямо в браузере.',
                'subject': subj_it,
                'blocks': [
                    {
                        'id': 'b1',
                        'type': 'text',
                        'order': 0,
                        'data': {
                            'title': 'Зачем нужны циклы?',
                            'content': (
                                'Цикл позволяет выполнить один и тот же блок кода много раз без копирования строк. '
                                'В Python чаще всего используют цикл for — когда известно число повторений, '
                                'и цикл while — когда работа идёт до выполнения условия.'
                            ),
                        },
                    },
                    {
                        'id': 'b2',
                        'type': 'code',
                        'order': 1,
                        'data': {
                            'language': 'python',
                            'title': 'Пример: таблица умножения на 7',
                            'code': 'for i in range(1, 6):\n    print(f"7 × {i} = {7 * i}")\n',
                        },
                    },
                ],
            },
            {
                'title': 'Законы Ньютона и математический маятник',
                'description': 'От чего зависит период колебаний маятника на Земле, Луне и Марсе? Интерактивный разбор и практика в 3D-лаборатории.',
                'subject': subj_phys,
                'blocks': [
                    {
                        'id': 'p1',
                        'type': 'text',
                        'order': 0,
                        'data': {
                            'title': 'Формула Гюйгенса',
                            'content': (
                                'Период колебаний математического маятника T = 2π·√(L/g) зависит только от длины нити L '
                                'и ускорения свободного падения g, но не зависит от массы груза! '
                                'Проверьте это в разделе «3D-лаборатории → Физическая лаборатория».'
                            ),
                        },
                    },
                ],
            },
            {
                'title': 'Үндөштүк мыйзамы (Сингармонизм) и вежливые обращения',
                'description': 'Базовый урок кыргызского языка: гармония гласных и уважительная форма «Сиз» в живом диалоге.',
                'subject': subj_ky,
                'blocks': [
                    {
                        'id': 'k1',
                        'type': 'text',
                        'order': 0,
                        'data': {
                            'title': 'Главное правило сингармонизма',
                            'content': (
                                'В кыргызском языке гласные в аффиксах подстраиваются под последний слог корня: '
                                'после твёрдых (а, о, у, ы) идут твёрдые аффиксы (мектеп → мектепте, тоо → тоодо), '
                                'после мягких (э/е, ө, ү, и) — мягкие (көл → көлдө, үй → үйдө).'
                            ),
                        },
                    },
                ],
            },
        ]

        created_lessons = []
        for spec in lessons_spec:
            les, _ = Lesson.objects.get_or_create(
                title=spec['title'],
                owner=demo_teacher,
                defaults={
                    'description': spec['description'],
                    'subject': spec['subject'],
                    'is_published': True,
                    'is_public': True,
                    'blocks': spec['blocks'],
                },
            )
            created_lessons.append(les)

        # 3. Two ready-to-take public tests with questions
        tests_spec = [
            {
                'title': 'Основы Python: переменные, условия и циклы',
                'description': 'Быстрый тест из 4 вопросов с автопроверкой для 8–10 классов.',
                'subject': subj_it,
                'questions': [
                    (
                        'Что выведет код: print(2 ** 3)?',
                        [('6', False), ('8', True), ('9', False), ('23', False)],
                        'Оператор ** в Python возводит число в степень: 2³ = 8.',
                    ),
                    (
                        'Какая функция выводит текст на экран в Python?',
                        [('echo()', False), ('console.log()', False), ('print()', True), ('write()', False)],
                        'В Python для вывода в консоль используется встроенная функция print().',
                    ),
                    (
                        'Сколько чисел сгенерирует range(5)?',
                        [('4 числа (1..4)', False), ('5 чисел (0..4)', True), ('6 чисел (0..5)', False)],
                        'range(5) создаёт последовательность 0, 1, 2, 3, 4 — всего 5 чисел.',
                    ),
                    (
                        'Какой тип данных у значения "42" в кавычках?',
                        [('int (целое число)', False), ('float (дробное)', False), ('str (строка)', True)],
                        'Любой текст в кавычках в Python имеет строковый тип str.',
                    ),
                ],
            },
            {
                'title': 'Физика 8–9 кл.: Механика и колебания',
                'description': 'Проверка понимания законов Ньютона, силы тяжести и периода маятника.',
                'subject': subj_phys,
                'questions': [
                    (
                        'От чего НЕ зависит период колебаний математического маятника (при малых углах)?',
                        [('От длины нити', False), ('От ускорения g', False), ('От массы груза', True)],
                        'В формуле T = 2π·√(L/g) масса m сокращается.',
                    ),
                    (
                        'В каких единицах СИ измеряется сила?',
                        [('Джоуль (Дж)', False), ('Ньютон (Н)', True), ('Ватт (Вт)', False), ('Паскаль (Па)', False)],
                        'Единица силы в СИ — Ньютон (1 Н = 1 кг·м/с²).',
                    ),
                    (
                        'Как изменится период маятника, если перенести его с Земли на Луну (g меньше в 6 раз)?',
                        [('Увеличится (колебания станут медленнее)', True), ('Уменьшится', False), ('Не изменится', False)],
                        'Чем меньше g в знаменателе √(L/g), тем больше период T.',
                    ),
                ],
            },
        ]

        created_tests = []
        for tspec in tests_spec:
            test_obj, t_created = Test.objects.get_or_create(
                title=tspec['title'],
                owner=demo_teacher,
                defaults={
                    'description': tspec['description'],
                    'subject': tspec['subject'],
                    'is_public': True,
                    'pass_score': 60,
                    'time_per_question': 45,
                },
            )
            if t_created or test_obj.questions.count() == 0:
                for q_idx, (q_text, opts, expl) in enumerate(tspec['questions']):
                    q = Question.objects.create(
                        test=test_obj,
                        text=q_text,
                        type='single',
                        points=1,
                        order=q_idx,
                        explanation=expl,
                    )
                    for o_idx, (o_text, is_ok) in enumerate(opts):
                        AnswerOption.objects.create(question=q, text=o_text, is_correct=is_ok, order=o_idx)
            created_tests.append(test_obj)

        # 4. Active Demo Classroom with students, assignments, submissions & announcement
        room, _ = Classroom.objects.get_or_create(
            title='9-А класс · Информатика и STEM',
            owner=demo_teacher,
            defaults={
                'description': 'Демонстрационный класс: дистанционные уроки, тесты, 3D-лаборатории и домашние задания.',
                'subject': subj_it,
                'color': '#2563EB',
            },
        )
        Enrollment.objects.get_or_create(classroom=room, student=student1, defaults={'status': 'active', 'access_granted': True})
        Enrollment.objects.get_or_create(classroom=room, student=student2, defaults={'status': 'active', 'access_granted': True})

        if room.announcements.count() == 0:
            Announcement.objects.create(
                classroom=room,
                author=demo_teacher,
                text='Саламатсыздарбы, 9-А! На этой неделе разбираем циклы в Python и пробуем опыт с маятником в 3D-лаборатории. Если нет возможности прийти в школу — проходите задания прямо здесь.',
            )

        if room.assignments.count() == 0:
            a1 = Assignment.objects.create(
                classroom=room,
                kind='lesson',
                lesson=created_lessons[0],
                instructions='Изучите урок и запустите пример цикла в редакторе Python.',
                deadline=timezone.now() + timedelta(days=5),
                max_score=100,
            )
            a2 = Assignment.objects.create(
                classroom=room,
                kind='test',
                test=created_tests[0],
                instructions='Пройдите проверочный тест по основам Python.',
                deadline=timezone.now() + timedelta(days=7),
                max_score=100,
            )
            a3 = Assignment.objects.create(
                classroom=room,
                kind='write',
                manual_title='Мини-практика: опыт с маятником на Луне',
                instructions='Откройте 3D-лабораторию физики, выберите Луну и запишите, как изменился период колебаний.',
                deadline=timezone.now() + timedelta(days=10),
                max_score=100,
            )
            Submission.objects.get_or_create(
                assignment=a1,
                student=student1,
                defaults={'status': 'submitted', 'score': 95, 'answer': 'Урок изучен, таблицу умножения проверил в Python!'},
            )
            Submission.objects.get_or_create(
                assignment=a1,
                student=student2,
                defaults={'status': 'submitted', 'score': 88, 'answer': 'Выполнила все примеры.'},
            )
            Submission.objects.get_or_create(
                assignment=a3,
                student=student1,
                defaults={'status': 'submitted', 'score': 92, 'answer': 'На Луне g = 1.62 м/с², поэтому период вырос примерно в 2.45 раза!'},
            )

        # 5. Live Parent <-> Teacher conversation so Messages has real contacts
        if not Message.objects.filter(sender=parent1, recipient=demo_teacher).exists():
            Message.objects.create(
                sender=parent1,
                recipient=demo_teacher,
                text='Саламатсызбы, агай! Нурислам сегодня учится дома по болезни — он уже прошёл урок по Python и 3D-маятник. Всё ли верно сдал?',
            )
            Message.objects.create(
                sender=demo_teacher,
                recipient=parent1,
                text='Саламатсызбы, Гүлнур эже! Да, вижу его работу в журнале — 95 баллов, отлично справился! Пусть поправляется, остальные задания тоже доступны онлайн.',
            )

        # 6. Sample Word document with preserved layout metadata
        word_doc = WordDocument.objects.filter(
            owner=demo_teacher, title='Конспект урока: Алгоритмы Python (9 класс)'
        ).first()
        if not word_doc:
            meta_encoded = quote(
                json.dumps({'pb': 'double', 'pbc': '#2b579a', 'pbw': 2, 'ori': 'portrait', 'ht': 'EduPlatform · 9-А класс'}, ensure_ascii=False),
                safe='',
            )
            word_doc = WordDocument.objects.create(
                owner=demo_teacher,
                title='Конспект урока: Алгоритмы Python (9 класс)',
                page_size='A4',
                body_html=(
                    f'<div class="word-meta" data-word-meta="{meta_encoded}" style="display: none"></div>'
                    '<h1 style="text-align: center">Алгоритмы и циклы в Python</h1>'
                    '<p><b>Цель урока:</b> научиться использовать циклы <b>for</b> и <b>while</b> для решения школьных задач без установки дополнительных программ.</p>'
                    '<p><b>Домашнее задание:</b> написать программу, которая выводит квадраты чисел от 1 до 10.</p>'
                ),
            )

        # 6b. Sample 3-slide Presentation & rich multi-block demo Lesson #1
        demo_pres, pres_created = Presentation.objects.get_or_create(
            owner=demo_teacher,
            title='Циклы for и while в Python',
            defaults={
                'description': 'Краткая презентация к уроку информатики для 8–9 классов.',
                'subject': subj_it,
                'is_public': True,
            },
        )
        if pres_created or demo_pres.slides.count() == 0:
            slides_data = [
                (
                    '#0f172a',
                    'Циклы for и while в Python',
                    'Как автоматизировать повторяющиеся вычисления в 3 строки кода · 8–9 класс',
                    '#ffffff',
                    '#93c5fd',
                ),
                (
                    '#ffffff',
                    'Цикл for + range()',
                    'for i in range(1, 6):\n    print(i * i)\n\nВыполняет блок ровно столько раз, сколько элементов в последовательности.',
                    '#0f172a',
                    '#334155',
                ),
                (
                    '#eff6ff',
                    'Цикл while и условие выхода',
                    'x = 1\nwhile x <= 5:\n    print(x)\n    x += 1\n\nНе забывайте менять переменную условия, чтобы избежать бесконечного цикла!',
                    '#1e3a8a',
                    '#1e293b',
                ),
            ]
            for s_idx, (bg, h_txt, body_txt, h_col, b_col) in enumerate(slides_data):
                Slide.objects.create(
                    presentation=demo_pres,
                    order=s_idx,
                    background=bg,
                    content={
                        'blocks': [
                            {
                                'type': 'text',
                                'content': h_txt,
                                'style': {'x': 6, 'y': 12, 'w': 88, 'h': 22, 'unit': '%', 'fontSize': 34, 'bold': True, 'color': h_col},
                            },
                            {
                                'type': 'text',
                                'content': body_txt,
                                'style': {'x': 6, 'y': 38, 'w': 88, 'h': 50, 'unit': '%', 'fontSize': 20, 'color': b_col},
                            },
                        ]
                    },
                )

        # Upgrade Lesson #1 to showcase the full Single-Window Stage dock (Text, Slides, Code, Word, Test, Board)
        if created_lessons and len(created_lessons[0].blocks or []) <= 2:
            rich_blocks = list(created_lessons[0].blocks or [])
            rich_blocks.insert(
                1,
                {
                    'id': 'b_pres',
                    'type': 'presentation',
                    'order': 1,
                    'data': {'presentation_id': demo_pres.id},
                },
            )
            rich_blocks.extend([
                {
                    'id': 'b_word',
                    'type': 'word',
                    'order': 3,
                    'data': {'word_id': word_doc.id, 'title': word_doc.title},
                },
                {
                    'id': 'b_test',
                    'type': 'test',
                    'order': 4,
                    'data': {'test_id': created_tests[0].id},
                },
                {
                    'id': 'b_board',
                    'type': 'board',
                    'order': 5,
                    'data': {},
                },
            ])
            created_lessons[0].blocks = rich_blocks
            created_lessons[0].save(update_fields=['blocks'])

        # 7. Ensure Duolingo 1000-level courses are seeded
        seed_all_courses()

        self.stdout.write(
            self.style.SUCCESS(
                f'DEMO_SEED_OK lessons={Lesson.objects.filter(owner=demo_teacher).count()} '
                f'tests={Test.objects.filter(owner=demo_teacher).count()} '
                f'classrooms={Classroom.objects.filter(owner=demo_teacher).count()} '
                f'messages={Message.objects.filter(recipient=demo_teacher).count() + Message.objects.filter(sender=demo_teacher).count()}'
            )
        )
