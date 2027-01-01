from .models import Course, Unit, LessonNode, Question


def _build_course(slug: str, meta: dict, units_spec: list):
    existing = Course.objects.filter(slug=slug).first()
    if existing and existing.units.count() >= len(units_spec):
        return
    if existing:
        existing.delete()

    course = Course.objects.create(slug=slug, **meta)
    for u_idx, u_spec in enumerate(units_spec, start=1):
        unit = Unit.objects.create(
            course=course,
            order=u_idx,
            title=u_spec['title'],
            level_label=u_spec['level_label'],
            color=u_spec.get('color', 'emerald'),
        )
        for n_idx, n_spec in enumerate(u_spec['nodes'], start=1):
            node = LessonNode.objects.create(
                unit=unit,
                order=n_idx,
                kind=n_spec['kind'],
                title=n_spec['title'],
                xp_reward=n_spec.get('xp', 25),
            )
            for q_idx, q_spec in enumerate(n_spec['questions'], start=1):
                Question.objects.create(
                    node=node,
                    order=q_idx,
                    kind=q_spec['kind'],
                    prompt=q_spec['prompt'],
                    payload_json=q_spec['payload'],
                    answer_json=q_spec['answer'],
                    explanation=q_spec.get('explanation', ''),
                )


def _mcq(prompt, options, correct, explanation, tts=None):
    payload = {'options': options}
    if tts:
        payload['tts'] = tts
    return {'kind': 'mcq', 'prompt': prompt, 'payload': payload, 'answer': {'correct': correct}, 'explanation': explanation}


def _fill(prompt, accepted, explanation, placeholder='введите ответ...', tts=None):
    payload = {'placeholder': placeholder}
    if tts:
        payload['tts'] = tts
    return {'kind': 'fill_blank', 'prompt': prompt, 'payload': payload, 'answer': {'accepted': accepted}, 'explanation': explanation}


def _bank(prompt, bank, tokens, explanation, tts=None):
    payload = {'bank': bank}
    if tts:
        payload['tts'] = tts
    return {'kind': 'word_bank', 'prompt': prompt, 'payload': payload, 'answer': {'tokens': tokens}, 'explanation': explanation}


def _pairs(prompt, left, right, pairs_dict, explanation):
    return {'kind': 'match_pairs', 'prompt': prompt, 'payload': {'left': left, 'right': right}, 'answer': {'pairs': pairs_dict}, 'explanation': explanation}


def seed_all_courses():
    _build_course(
        'python',
        {
            'title': 'Python с нуля до Junior',
            'description': '5 модулей, 15 уровней: от переменных и условий до циклов, функций, ООП и сертификационного экзамена.',
            'icon': 'code',
            'color': 'emerald',
            'cert_min_score': 80,
            'order': 1,
        },
        [
            {
                'title': 'Модуль 1 · Переменные и ввод/вывод',
                'level_label': 'Новичок',
                'color': 'emerald',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Первая программа и print()', 'xp': 20,
                        'questions': [
                            _fill('Впишите функцию для вывода текста: ____("Салам!")', ['print'], 'Функция print() выводит текст в консоль.', 'функция'),
                            _mcq('Какой тип данных у значения 42?', ['str', 'int', 'float', 'bool'], 'int', 'Целые числа без точки имеют тип int.'),
                            _bank('Соберите вывод числа 7:', ['print', '(', '7', ')', 'echo'], ['print', '(', '7', ')'], 'В Python 3 аргументы print всегда берутся в круглые скобки.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Переменные и типы данных', 'xp': 25,
                        'questions': [
                            _bank('Соберите объявление x = 10:', ['10', 'x', '=', 'var', 'let'], ['x', '=', '10'], 'В Python переменные создаются без var/let.'),
                            _mcq('Какой тип у строки "Бишкек"?', ['int', 'str', 'list', 'bool'], 'str', 'Текст в кавычках — это строка (str).'),
                            _fill('Какая функция преобразует строку "15" в целое число?', ['int', 'int()'], 'int("15") возвращает число 15.', 'функция'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 1 · Базовый синтаксис', 'xp': 35,
                        'questions': [
                            _mcq('Что вернёт type(3.14)?', ['int', 'float', 'str', 'double'], 'float', 'Дробные числа в Python имеют тип float.'),
                            _pairs('Соедините тип с примером:', ['int', 'str', 'bool', 'float'], ['42', '"Hi"', 'True', '2.5'], {'int': '42', 'str': '"Hi"', 'bool': 'True', 'float': '2.5'}, 'Основные 4 примитивных типа Python.'),
                            _fill('Какой символ начинает однострочный комментарий?', ['#'], 'Комментарии в Python начинаются с решётки #.', 'символ'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 2 · Условия и логика',
                'level_label': 'Базовый',
                'color': 'teal',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Операторы сравнения', 'xp': 25,
                        'questions': [
                            _pairs('Соедините оператор со значением:', ['==', '!=', '%', '**'], ['равно', 'не равно', 'остаток', 'степень'], {'==': 'равно', '!=': 'не равно', '%': 'остаток', '**': 'степень'}, '** — степень, % — остаток от деления.'),
                            _mcq('Что вернёт выражение `10 > 3 and 2 == 5`?', ['True', 'False', 'None', 'Error'], 'False', 'Оператор and требует истинности обоих условий.'),
                            _fill('Чему равно `2 ** 3`?', ['8'], '2 в степени 3 равно 8.', 'число'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Ветвление if / elif / else', 'xp': 25,
                        'questions': [
                            _mcq('Какое ключевое слово означает «иначе если»?', ['elseif', 'elif', 'else if', 'otherwise'], 'elif', 'В Python используется сокращение elif.'),
                            _bank('Соберите условие проверки возраста >= 18:', ['if', 'age', '>=', '18:', 'then'], ['if', 'age', '>=', '18:'], 'После условия в Python обязательно ставится двоеточие.'),
                            _fill('Какое слово завершает цепочку условий, если ни одно не сработало?', ['else', 'else:'], 'Ветка else выполняется по умолчанию.', 'ключевое слово'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 2 · Логика', 'xp': 35,
                        'questions': [
                            _mcq('Что выведет `print(not False)`?', ['True', 'False', '0', 'None'], 'True', 'Оператор not инвертирует логическое значение.'),
                            _fill('Сколько пробелов принято делать для отступа (PEP 8)?', ['4'], 'Стандарт PEP 8 — 4 пробела на уровень отступа.', 'число'),
                            _mcq('Какой оператор проверяет вхождение элемента в список?', ['has', 'in', 'contains', 'into'], 'in', 'Оператор `in` проверяет наличие элемента.'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 3 · Циклы и строки',
                'level_label': 'Уверенный',
                'color': 'indigo',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Цикл for и range()', 'xp': 25,
                        'questions': [
                            _fill('Сколько раз выполнится `for i in range(4):`?', ['4', 'четыре'], 'range(4) даёт 0, 1, 2, 3 — 4 шага.', 'число'),
                            _bank('Соберите заголовок цикла по списку items:', ['for', 'x', 'in', 'items:', 'each'], ['for', 'x', 'in', 'items:'], 'Стандартный синтаксис for in.'),
                            _mcq('Какое ключевое слово досрочно выходит из цикла?', ['stop', 'exit', 'break', 'continue'], 'break', 'break прерывает цикл, continue пропускает шаг.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Цикл while и работа со строками', 'xp': 25,
                        'questions': [
                            _mcq('Что делает метод `"python".upper()`?', ['"python"', '"PYTHON"', '"Python"', 'Ошибка'], '"PYTHON"', 'upper() переводит строку в верхний регистр.'),
                            _fill('Какая функция возвращает длину строки?', ['len', 'len()'], 'len(s) возвращает количество символов.', 'функция'),
                            _mcq('Что вернёт `"abc"[0]`?', ['"a"', '"b"', '"c"', '0'], '"a"', 'Индексация в Python начинается с 0.'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 3 · Циклы и срезы', 'xp': 35,
                        'questions': [
                            _mcq('Что вернёт `"Python"[0:2]`?', ['"Py"', '"Pyt"', '"yt"', '"on"'], '"Py"', 'Срез [0:2] берёт индексы 0 и 1 (правая граница не включается).'),
                            _fill('Какой оператор пропускает текущую итерацию цикла?', ['continue'], 'continue переходит к следующей итерации.', 'ключевое слово'),
                            _mcq('Как разбить строку по пробелам в список слов?', ['.split()', '.join()', '.strip()', '.cut()'], '.split()', 'Метод split() делит строку по разделителю.'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 4 · Функции и структуры',
                'level_label': 'Продвинутый',
                'color': 'purple',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Функции def и return', 'xp': 30,
                        'questions': [
                            _bank('Соберите заголовок функции greet:', ['def', 'function', 'greet():', 'greet:'], ['def', 'greet():'], 'Функции объявляются через def.'),
                            _fill('Какое слово возвращает результат из функции?', ['return'], 'return завершает функцию и отдаёт значение.', 'ключевое слово'),
                            _mcq('Что вернёт функция без return?', ['0', '""', 'None', 'False'], 'None', 'По умолчанию функция в Python возвращает None.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Списки и словари', 'xp': 30,
                        'questions': [
                            _mcq('Какой метод добавляет элемент в конец списка `items`?', ['items.push()', 'items.append()', 'items.add()', 'items.put()'], 'items.append()', 'append() добавляет элемент в конец списка.'),
                            _pairs('Соедините структуру с примером:', ['list', 'dict', 'tuple', 'set'], ['[1, 2]', '{"a": 1}', '(1, 2)', '{1, 2}'], {'list': '[1, 2]', 'dict': '{"a": 1}', 'tuple': '(1, 2)', 'set': '{1, 2}'}, 'Основные 4 коллекции Python.'),
                            _fill('Как безопасно получить значение из словаря d по ключу "k"?', ['d.get("k")', "d.get('k')", 'get'], 'Метод .get() возвращает None вместо KeyError.', 'метод'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 4 · Алгоритмы', 'xp': 40,
                        'questions': [
                            _mcq('Какая коллекция хранит только уникальные элементы?', ['list', 'tuple', 'set', 'str'], 'set', 'Множество (set) автоматически удаляет дубликаты.'),
                            _mcq('Что такое list comprehension `[x*2 for x in [1,2]]`?', ['[2, 4]', '[1, 2]', '[2, 2]', 'Ошибка'], '[2, 4]', 'Генератор списка умножает каждый элемент на 2.'),
                            _fill('Какая встроенная функция сортирует список и возвращает новый?', ['sorted', 'sorted()'], 'sorted(lst) не мутирует исходный список.', 'функция'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 5 · ООП, ошибки и финал',
                'level_label': 'Junior',
                'color': 'amber',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Обработка ошибок try / except', 'xp': 30,
                        'questions': [
                            _bank('Соберите блок перехвата ошибки:', ['try:', 'except', 'Exception:', 'catch'], ['try:', 'except', 'Exception:'], 'В Python вместо catch используется except.'),
                            _mcq('Какой блок выполняется всегда, даже если была ошибка?', ['else', 'finally', 'always', 'after'], 'finally', 'finally гарантированно выполняется при любом исходе.'),
                            _fill('Какое слово выбрасывает исключение вручную?', ['raise'], 'raise ValueError("...") генерирует исключение.', 'ключевое слово'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Классы и объекты (ООП)', 'xp': 30,
                        'questions': [
                            _fill('Как называется конструктор класса в Python?', ['__init__'], 'Магический метод __init__ вызывается при создании объекта.', 'метод'),
                            _mcq('Что передаётся первым параметром в метод экземпляра?', ['this', 'self', 'cls', 'me'], 'self', 'self — ссылка на текущий экземпляр класса.'),
                            _mcq('Как объявить класс User?', ['class User:', 'def class User:', 'struct User:', 'new User:'], 'class User:', 'Классы объявляются ключевым словом class.'),
                        ],
                    },
                    {
                        'kind': 'final_exam', 'title': 'Финальный экзамен Python Junior', 'xp': 60,
                        'questions': [
                            _mcq('Какой менеджер контекста безопасно открывает файл?', ['with open(...) as f:', 'open(...) close()', 'try open(...)', 'file.open()'], 'with open(...) as f:', 'with автоматически закрывает файл после выхода из блока.'),
                            _fill('Какой декоратор используется для создания метода класса?', ['@classmethod', 'classmethod'], '@classmethod принимает cls первым аргументом.', 'декоратор'),
                            _pairs('Соедините ошибку с причиной:', ['ZeroDivisionError', 'KeyError', 'IndexError', 'TypeError'], ['деление на 0', 'нет ключа в dict', 'выход за границы списка', 'неверный тип'], {'ZeroDivisionError': 'деление на 0', 'KeyError': 'нет ключа в dict', 'IndexError': 'выход за границы списка', 'TypeError': 'неверный тип'}, 'Частые встроенные исключения Python.'),
                        ],
                    },
                ],
            },
        ],
    )

    _build_course(
        'kyrgyz',
        {
            'title': 'Кыргыз тили (A1 → B2)',
            'description': '5 модулей, 15 уровней: Ө/Ү/Ң, сингармонизм, 6 падежей, вежливые диалоги, времена глаголов и сертификация.',
            'icon': 'languages',
            'color': 'teal',
            'cert_min_score': 80,
            'order': 2,
        },
        [
            {
                'title': 'Модуль 1 · Алфавит: Ө, Ү, Ң',
                'level_label': 'A1',
                'color': 'teal',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Губные гласные Ө и Ү', 'xp': 20,
                        'questions': [
                            _mcq('Какое слово означает «озеро»?', ['кол', 'көл', 'күл', 'кул'], 'көл', '«көл» = озеро, «кол» = рука.', tts='көл'),
                            _fill('Допишите букву в слове «_н» (голос):', ['ү', 'Ү'], '«үн» = голос, «ун» = мука.', 'ү или у'),
                            _pairs('Соедините слово с переводом:', ['көл', 'күн', 'үй', 'сөз'], ['озеро', 'день/солнце', 'дом', 'слово'], {'көл': 'озеро', 'күн': 'день/солнце', 'үй': 'дом', 'сөз': 'слово'}, 'Базовые слова с мягкими гласными ө и ү.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Носовой звук Ң', 'xp': 25,
                        'questions': [
                            _fill('Допишите букву в слове «жа_ы» (новый):', ['ң'], '«жаңы» = новый; «жаны» = рядом/душа.', 'н или ң'),
                            _mcq('Что означает слово «таң»?', ['отрицай', 'рассвет', 'ночь', 'вечер'], 'рассвет', '«таң» (через ң) — рассвет.', tts='таң'),
                            _mcq('Как правильно написать «большой»?', ['чон', 'чоң', 'чөн', 'чөң'], 'чоң', '«чоң» пишется с носовой ң.', tts='чоң'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 1 · Орфография', 'xp': 35,
                        'questions': [
                            _mcq('Как пишется «нужно»?', ['кэрэк', 'керек', 'керик', 'көрөк'], 'керек', 'После согласной пишется «е», а не «э».'),
                            _fill('Как по-кыргызски «книга»?', ['китеп'], '«китеп» = книга.', 'слово'),
                            _mcq('Ставится ли запятая перед одиночным союзом «жана»?', ['Да, всегда', 'Нет, не ставится', 'Только в конце'], 'Нет, не ставится', 'Перед одиночным «жана» запятая не ставится.'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 2 · Сингармонизм и падежи',
                'level_label': 'A2',
                'color': 'emerald',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Закон сингармонизма (Үндөштүк)', 'xp': 25,
                        'questions': [
                            _mcq('Выберите правильную форму «в озере» (көл + -да/-дө):', ['көлда', 'көлдө', 'колдо', 'көлде'], 'көлдө', 'После мягкой губной «ө» идёт аффикс «-дө».'),
                            _fill('Допишите окончание множественного числа: «китеп___» (книги)', ['тер'], 'После глухого «п» и мягкого «е» — «-тер».', '-лар/-лер/-тер'),
                            _mcq('Выберите правильную форму «в городе» (шаар):', ['шаарде', 'шаарда', 'шаардо', 'шаардө'], 'шаарда', 'В корне твёрдая «а» → аффикс «-да».'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Барыш и Жатыш (Дательный и Местный)', 'xp': 25,
                        'questions': [
                            _bank('Соберите «Я иду в школу»:', ['Мен', 'мектепке', 'барам', 'мектепка'], ['Мен', 'мектепке', 'барам'], 'После глухого п и мягкого е → мектепке.'),
                            _fill('Напишите «в Бишкеке» (Бишкек + ?):', ['бишкекте', 'Бишкекте'], 'После глухого к и мягкого е → Бишкекте.', 'слово'),
                            _mcq('На какой вопрос отвечает Чыгыш жөндөмө (Исходный падеж)?', ['Кимге?', 'Кимден?', 'Кимди?', 'Кимде?'], 'Кимден?', 'Исходный падеж: Кимден? Кайдан? (-дан/-тан/-тон...).'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 2 · Падежи', 'xp': 35,
                        'questions': [
                            _pairs('Соедините падеж с вопросом:', ['Илик', 'Барыш', 'Табыш', 'Жатыш'], ['Кимдин?', 'Кайда?', 'Эмнени?', 'Кимде?'], {'Илик': 'Кимдин?', 'Барыш': 'Кайда?', 'Табыш': 'Эмнени?', 'Жатыш': 'Кимде?'}, 'Ключевые вопросы падежей.'),
                            _mcq('«Оштон келдим» означает:', ['Иду в Ош', 'Приехал из Оша', 'Живу в Оше'], 'Приехал из Оша', 'Аффикс -тон означает направление «откуда».'),
                            _fill('«Я прочитал книгу» — Китеп__ окудум.', ['ти'], 'Винительный падеж после глухого п → китепти.', '-ты/-ти'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 3 · Вежливая речь и диалоги',
                'level_label': 'B1',
                'color': 'indigo',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Приветствие и обращение на «Вы»', 'xp': 25,
                        'questions': [
                            _bank('Соберите вежливое приветствие:', ['байке!', 'Саламатсызбы,', 'сен', 'канча'], ['Саламатсызбы,', 'байке!'], 'Стандарт уважительного приветствия.', tts='Саламатсызбы, байке!'),
                            _mcq('Какой аффикс показывает уважительное «Вы» в просьбе?', ['-чы', '-ыңыз/-иңиз', '-дын', '-лар'], '-ыңыз/-иңиз', 'Например: бериңиз, айтыңыз.'),
                            _fill('Как по-кыргызски «спасибо»?', ['рахмат', 'ыракмат'], '«Рахмат» (также встречается «ыракмат») = спасибо.', 'слово'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'На базаре и в городе', 'xp': 30,
                        'questions': [
                            _bank('Соберите вопрос «Сколько стоит килограмм?»:', ['Килосу', 'канча', 'сом?', 'барам'], ['Килосу', 'канча', 'сом?'], 'Полезная фраза для покупок.', tts='Килосу канча сом?'),
                            _mcq('Как вежливо попросить скидку?', ['Арзандатыңызчы', 'Керек эмес', 'Жаман экен'], 'Арзандатыңызчы', 'Просьба с аффиксом -ыңызчы звучит вежливо.'),
                            _fill('Как попрощаться «Хорошего дня!» — Жакшы ___ каалайм!', ['күн'], '«Жакшы күн каалайм» = желаю хорошего дня.', 'слово'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 3 · Этикет', 'xp': 35,
                        'questions': [
                            _mcq('Как вежливо попросить разрешения войти?', ['Кирем!', 'Кирүүгө уруксатпы?', 'Ач!'], 'Кирүүгө уруксатпы?', 'Официальная формула в деканате/офисе.'),
                            _pairs('Соедините фразу с переводом:', ['Кечиресиз', 'Сураныч', 'Макул', 'Болду'], ['Извините', 'Пожалуйста', 'Хорошо', 'Хватит/Готово'], {'Кечиресиз': 'Извините', 'Сураныч': 'Пожалуйста', 'Макул': 'Хорошо', 'Болду': 'Хватит/Готово'}, 'Повседневный этикет.'),
                            _fill('Как спросить «Можно оплатить по QR?» — QR аркылуу ___ болобу?', ['төлөсө', 'төлөөгө'], '«төлөсө болобу?» = можно оплатить?', 'глагол'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 4 · Глаголы и времена',
                'level_label': 'B1+',
                'color': 'purple',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Настоящее и прошедшее время', 'xp': 30,
                        'questions': [
                            _mcq('«Мен азыр окуп жатам» переводится как:', ['Я читал вчера', 'Я сейчас читаю', 'Я буду читать'], 'Я сейчас читаю', 'Конструкция -ып жатат выражает длительное настоящее время.'),
                            _fill('Поставьте «бар» (идти) в прошедшее время от 1-го лица: «Мен мектепке ___».', ['бардым'], 'Прошедшее время: бар + ды + м = бардым.', 'глагол'),
                            _mcq('Отрицательная форма глагола «бил» (знать):', ['билбе', 'билген жокмун', 'Оба варианта верны'], 'Оба варианта верны', 'В зависимости от контекста: билбе (не знай) / билген жокмун (не знал).'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Будущее время и союзы', 'xp': 30,
                        'questions': [
                            _mcq('Какой союз означает «потому что»?', ['бирок', 'анткени', 'жана', 'же'], 'анткени', 'анткени / себеби = потому что.'),
                            _bank('Соберите: «Если пойдёт дождь, я останусь дома»:', ['Эгерде', 'жамгыр', 'жааса,', 'үйдө', 'калам'], ['Эгерде', 'жамгыр', 'жааса,', 'үйдө', 'калам'], 'Условное наклонение на -са.'),
                            _fill('Какой союз означает «но / однако»?', ['бирок'], '«бирок» = но / однако.', 'союз'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 4 · Сложные фразы', 'xp': 40,
                        'questions': [
                            _pairs('Соедините связку со значением:', ['Биринчиден', 'Мындан тышкары', 'Ошондуктан', 'Жыйынтыгында'], ['Во-первых', 'Кроме того', 'Поэтому', 'В итоге'], {'Биринчиден': 'Во-первых', 'Мындан тышкары': 'Кроме того', 'Ошондуктан': 'Поэтому', 'Жыйынтыгында': 'В итоге'}, 'Вводные связки для эссе B1–C1.'),
                            _mcq('Что означает «туура келет»?', ['уходит', 'подходит/соответствует', 'падает'], 'подходит/соответствует', 'Устойчивое выражение.'),
                            _fill('Допишите: «Билим алуу — ар бир жарандын ___» (долг/обязанность).', ['парзы', 'милдети'], '«парзы» или «милдети» = долг.', 'слово'),
                        ],
                    },
                ],
            },
            {
                'title': 'Модуль 5 · Академическая речь и финал',
                'level_label': 'B2',
                'color': 'amber',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Академический стиль эссе', 'xp': 30,
                        'questions': [
                            _mcq('Какая форма корректна в официальном эссе?', ['табиятты коргош керек', 'табиятты коргоо зарыл', 'табиятты коргойбуз го'], 'табиятты коргоо зарыл', 'В академическом стиле вместо «-ш керек» пишут «-оо зарыл».'),
                            _fill('Как по-кыргызски «будущее»?', ['келечек'], '«келечек» = будущее.', 'слово'),
                            _mcq('Какое слово означает «ответственность»?', ['жоопкерчилик', 'мүмкүнчүлүк', 'өнүгүү'], 'жоопкерчилик', 'жоопкерчилик — ответственность.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Синонимы и устойчивые обороты', 'xp': 30,
                        'questions': [
                            _mcq('Что означает «болуп саналат»?', ['является', 'заканчивается', 'начинается'], 'является', 'Классическая связка академического стиля.'),
                            _fill('Как по-кыргызски «эффективный»?', ['натыйжалуу'], '«натыйжалуу» = эффективный.', 'слово'),
                            _mcq('Выберите правильный перевод «окружающая среда»:', ['айлана-чөйрө', 'тоо-таш', 'шаар-айыл'], 'айлана-чөйрө', 'айлана-чөйрө — окружающая среда.'),
                        ],
                    },
                    {
                        'kind': 'final_exam', 'title': 'Финальный экзамен Кыргыз тили B2', 'xp': 60,
                        'questions': [
                            _mcq('Найдите предложение БЕЗ ошибок сингармонизма и пунктуации:', ['Биз көлгө бардык жана эс алдык.', 'Биз келге бардык, жана эс алдык.', 'Биз көлда бардык.'], 'Биз көлгө бардык жана эс алдык.', 'Сингармонизм көлгө и отсутствие запятой перед одиночным «жана».'),
                            _fill('Впишите академическую связку «В заключение...»:', ['Жыйынтыктап айтканда', 'Жыйынтыгында', 'Корутунду'], 'Стандартное завершение эссе B2.', 'связка'),
                            _pairs('Соедините термин с переводом:', ['туруктуу өнүгүү', 'санарип сабаттуулук', 'жасалма интеллект', 'эне тил'], ['устойчивое развитие', 'цифровая грамотность', 'искусственный интеллект', 'родной язык'], {'туруктуу өнүгүү': 'устойчивое развитие', 'санарип сабаттуулук': 'цифровая грамотность', 'жасалма интеллект': 'искусственный интеллект', 'эне тил': 'родной язык'}, 'Ключевая лексика B2.'),
                        ],
                    },
                ],
            },
        ],
    )

    _build_course(
        'english',
        {
            'title': 'English (A1 → C1)',
            'description': '5 модулей, 15 уровней: от базовой грамматики и повседневных фраз до времён, предлогов, Phrasal Verbs и IELTS.',
            'icon': 'globe',
            'color': 'indigo',
            'cert_min_score': 80,
            'order': 3,
        },
        [
            {
                'title': 'Unit 1 · To Be & Daily Basics',
                'level_label': 'A1',
                'color': 'emerald',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Глагол To Be (am / is / are)', 'xp': 20,
                        'questions': [
                            _mcq('Выберите правильную форму: "She ____ a software engineer."', ['am', 'is', 'are', 'be'], 'is', 'С he / she / it используется is.', tts='She is a software engineer.'),
                            _fill('Вставьте форму to be: "They ____ students from Bishkek."', ['are'], 'С местоимением they используется are.', 'am / is / are', tts='They are students from Bishkek.'),
                            _bank('Соберите предложение «Я готов»:', ['am', 'I', 'ready', 'is'], ['I', 'am', 'ready'], 'С I всегда используется am.', tts='I am ready.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Артикли a / an / the и числа', 'xp': 25,
                        'questions': [
                            _fill('Вставьте артикль: "I bought ____ umbrella yesterday."', ['an'], 'Перед гласным звуком (umbrella) ставится an.', 'a / an', tts='I bought an umbrella yesterday.'),
                            _mcq('Выберите верный вариант: "____ sun rises in the east."', ['A', 'An', 'The', '-'], 'The', 'С уникальными объектами (the sun, the moon) используется the.', tts='The sun rises in the east.'),
                            _pairs('Соедините слово с переводом:', ['book', 'teacher', 'city', 'water'], ['книга', 'учитель', 'город', 'вода'], {'book': 'книга', 'teacher': 'учитель', 'city': 'город', 'water': 'вода'}, 'Базовый словарь A1.'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 1 · A1 Basics', 'xp': 35,
                        'questions': [
                            _bank('Соберите «Я изучаю английский каждый день»:', ['study', 'I', 'English', 'every', 'day', 'studies'], ['I', 'study', 'English', 'every', 'day'], 'В Present Simple с I используется базовая форма глагола.', tts='I study English every day.'),
                            _mcq('Как сказать «У меня есть ноутбук»?', ['I has a laptop', 'I have a laptop', 'I am have a laptop'], 'I have a laptop', 'С I используется have.', tts='I have a laptop.'),
                            _fill('Множественное число от слова `child` (ребёнок):', ['children'], 'child → children (исключение).', 'слово'),
                        ],
                    },
                ],
            },
            {
                'title': 'Unit 2 · Present & Past Simple',
                'level_label': 'A2',
                'color': 'teal',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Present Simple: вопросы и отрицания', 'xp': 25,
                        'questions': [
                            _mcq('Выберите верный вопрос: "____ he speak Kyrgyz?"', ['Do', 'Does', 'Is', 'Are'], 'Does', 'Для he / she / it в Present Simple вспомогательный глагол — Does.', tts='Does he speak Kyrgyz?'),
                            _fill('Заполните отрицание: "We ____ like cold weather."', ["don't", 'do not'], 'Для we/they/I/you используется do not (don’t).', "don't / doesn't"),
                            _mcq('Как правильно: "She ____ to work by bus."', ['go', 'goes', 'going'], 'goes', 'В 3-м лице ед. ч. добавляется -es (goes).', tts='She goes to work by bus.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Past Simple: регулярные и неправильные', 'xp': 25,
                        'questions': [
                            _pairs('Соедините глагол с Past Simple:', ['go', 'write', 'take', 'see'], ['went', 'wrote', 'took', 'saw'], {'go': 'went', 'write': 'wrote', 'take': 'took', 'see': 'saw'}, 'Неправильные глаголы нужно знать наизусть.'),
                            _fill('Поставьте `work` в Past Simple: "I ____ late yesterday."', ['worked'], 'Правильные глаголы образуют Past Simple через -ed.', 'форма глагола', tts='I worked late yesterday.'),
                            _mcq('Выберите верный вопрос в прошлом времени:', ['Did you went there?', 'Did you go there?', 'Was you go there?'], 'Did you go there?', 'После Did глагол всегда стоит в начальной форме (go).', tts='Did you go there?'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 2 · A2 Grammar', 'xp': 35,
                        'questions': [
                            _bank('Соберите «Вчера я прочитал интересную книгу»:', ['read', 'I', 'an', 'interesting', 'book', 'yesterday'], ['I', 'read', 'an', 'interesting', 'book', 'yesterday'], 'Past Simple от read пишется так же, но читается [red].', tts='I read an interesting book yesterday.'),
                            _mcq('Выберите правильное слово: "There ____ many people at the conference."', ['was', 'were', 'is'], 'were', 'С множественным числом (many people) в прошлом — were.'),
                            _fill('Сравнительная степень от `good` (лучше):', ['better'], 'good → better → the best.', 'слово'),
                        ],
                    },
                ],
            },
            {
                'title': 'Unit 3 · Prepositions, Future & Work',
                'level_label': 'B1',
                'color': 'indigo',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Предлоги времени и места (in / on / at)', 'xp': 25,
                        'questions': [
                            _mcq('Выберите предлог: "The meeting starts ____ 9:00 AM."', ['in', 'on', 'at', 'by'], 'at', 'Для точного времени используется at.', tts='The meeting starts at 9:00 AM.'),
                            _fill('Вставьте предлог для дня недели: "We have an exam ____ Monday."', ['on'], 'С днями недели и датами используется on.', 'in / on / at', tts='We have an exam on Monday.'),
                            _mcq('Выберите предлог для года/месяца: "She was born ____ 2005."', ['in', 'on', 'at'], 'in', 'С месяцами, годами и сезонами используется in.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Present Perfect и планы на будущее', 'xp': 30,
                        'questions': [
                            _mcq('Завершите: "I have ____ finished my project."', ['yet', 'already', 'ever'], 'already', 'already используется в утверждениях Present Perfect.', tts='I have already finished my project.'),
                            _fill('Вставьте `since` или `for`: "He has lived here ____ five years."', ['for'], 'for + длительность (5 years); since + точка старта (2021).', 'since / for'),
                            _bank('Соберите план: «Я собираюсь изучать Python»:', ['am', 'I', 'going', 'to', 'learn', 'Python'], ['I', 'am', 'going', 'to', 'learn', 'Python'], 'Конструкция be going to для намерений.', tts='I am going to learn Python.'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 3 · B1 Fluency', 'xp': 40,
                        'questions': [
                            _mcq('Выберите верный модальный глагол совета: "You ____ check your code before pushing."', ['should', 'musts', 'can to'], 'should', 'should используется для мягкого совета.'),
                            _pairs('Соедините фразу с переводом:', ['deadline', 'experience', 'achievement', 'improve'], ['дедлайн/срок', 'опыт', 'достижение', 'улучшать'], {'deadline': 'дедлайн/срок', 'experience': 'опыт', 'achievement': 'достижение', 'improve': 'улучшать'}, 'Деловая лексика B1.'),
                            _fill('Предлог в выражении "depend ____" (зависеть от):', ['on', 'upon'], 'depend on = зависеть от.', 'предлог'),
                        ],
                    },
                ],
            },
            {
                'title': 'Unit 4 · Conditionals & Phrasal Verbs',
                'level_label': 'B2',
                'color': 'purple',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Условные предложения (Conditionals)', 'xp': 30,
                        'questions': [
                            _fill('Second Conditional: "If I ____ more time, I would learn Japanese."', ['had'], 'Во 2-м типе после If стоит Past Simple (had).', 'had / have', tts='If I had more time, I would learn Japanese.'),
                            _mcq('First Conditional: "If it rains tomorrow, we ____ at home."', ['stay', 'will stay', 'would stay'], 'will stay', 'В 1-м типе (реальное будущее) в главной части will + V1.'),
                            _mcq('Third Conditional (прошлое): "If she had studied harder, she ____ the exam."', ['would pass', 'would have passed', 'passed'], 'would have passed', 'В 3-м типе: would have + V3.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Phrasal Verbs & Passive Voice', 'xp': 30,
                        'questions': [
                            _pairs('Соедините фразовый глагол со значением:', ['give up', 'look for', 'find out', 'carry on'], ['сдаться', 'искать', 'выяснить', 'продолжать'], {'give up': 'сдаться', 'look for': 'искать', 'find out': 'выяснить', 'carry on': 'продолжать'}, 'Частые фразовые глаголы уровня B2.'),
                            _mcq('Passive Voice: "This platform ____ built by students."', ['was', 'were', 'did'], 'was', 'Пассив в прошлом: was/were + V3.', tts='This platform was built by students.'),
                            _fill('Вставьте предлог: "Please turn ____ the volume, it is too quiet."', ['up'], 'turn up = сделать громче; turn down = тише.', 'up / down'),
                        ],
                    },
                    {
                        'kind': 'checkpoint', 'title': 'Чекпоинт 4 · B2 Mastery', 'xp': 40,
                        'questions': [
                            _mcq('Выберите верную форму: "I look forward to ____ from you."', ['hear', 'hearing', 'heard'], 'hearing', 'После `look forward to` всегда идёт герундий (V-ing).', tts='I look forward to hearing from you.'),
                            _fill('Синоним слова `however` (однако), начинающийся на N:', ['nevertheless'], 'nevertheless = тем не менее / однако.', 'слово'),
                            _mcq('Какой вариант грамматически верный?', ['Despite of the rain, we went out.', 'Despite the rain, we went out.', 'Although the rain, we went out.'], 'Despite the rain, we went out.', 'После despite предлог of НЕ ставится.'),
                        ],
                    },
                ],
            },
            {
                'title': 'Unit 5 · Academic & IELTS C1',
                'level_label': 'C1',
                'color': 'amber',
                'nodes': [
                    {
                        'kind': 'lesson', 'title': 'Academic Vocabulary (IELTS)', 'xp': 35,
                        'questions': [
                            _mcq('Выберите академический синоним слова "important":', ['crucial', 'tiny', 'lazy', 'cheap'], 'crucial', 'crucial / significant — стандарт IELTS.', tts='Education plays a crucial role.'),
                            _fill('Глагол «смягчать (последствия)» в академическом письме: ____ the impact.', ['mitigate', 'reduce'], 'mitigate the impact — частая коллокация C1.', 'глагол'),
                            _pairs('Соедините слово C1 со значением:', ['ubiquitous', 'feasible', 'fluctuate', 'consequently'], ['повсеместный', 'осуществимый', 'колебаться', 'следовательно'], {'ubiquitous': 'повсеместный', 'feasible': 'осуществимый', 'fluctuate': 'колебаться', 'consequently': 'следовательно'}, 'Лексика IELTS Writing/Reading.'),
                        ],
                    },
                    {
                        'kind': 'lesson', 'title': 'Inversion & Complex Structures', 'xp': 35,
                        'questions': [
                            _mcq('Выберите правильную инверсию: "Not only ____ the test, but she also won a grant."', ['she passed', 'did she pass', 'passed she'], 'did she pass', 'После отрицательного наречия в начале предложения идёт инверсия (did she pass).'),
                            _bank('Соберите академическое предложение:', ['Moreover,', 'digital', 'skills', 'enhance', 'productivity'], ['Moreover,', 'digital', 'skills', 'enhance', 'productivity'], 'Академическая связка + точный глагол enhance.', tts='Moreover, digital skills enhance productivity.'),
                            _fill('Заполните: "Had I known about the deadline, I ____ have applied earlier."', ['would'], 'Бессоюзное условие 3-го типа (Had I known... I would have...).', 'модальный глагол'),
                        ],
                    },
                    {
                        'kind': 'final_exam', 'title': 'Финальный экзамен English C1 / IELTS', 'xp': 70,
                        'questions': [
                            _mcq('Выберите предложение БЕЗ ошибок:', ['The number of students have increased.', 'The number of students has increased.', 'A number of students has increased.'], 'The number of students has increased.', '`The number of + plural` требует глагол в ед. числе (has).'),
                            _fill('Вставьте предлог в устойчивом обороте: "To a certain ____" (до определённой степени).', ['extent', 'degree'], 'To a certain extent / degree — академическое клише C1.', 'слово'),
                            _pairs('Соедините дискурсивный маркер с функцией:', ['Furthermore', 'Conversely', 'Hence', 'Albeit'], ['добавление', 'противопоставление', 'вывод', 'хотя и'], {'Furthermore': 'добавление', 'Conversely': 'противопоставление', 'Hence': 'вывод', 'Albeit': 'хотя и'}, 'Маркеры связности для IELTS Band 7.5+.'),
                        ],
                    },
                ],
            },
        ],
    )
