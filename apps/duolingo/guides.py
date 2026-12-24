"""Структурированные мини-уроки (теория + живые примеры + частая ошибка) для каждого курса и темы."""
from typing import Dict, Any

GUIDES: Dict[str, Dict[str, Dict[str, Any]]] = {
    'english': {
        'To Be (am / is / are)': {
            'summary': 'Глагол to be («быть / являться») меняется по лицам: I am, he/she/it is, you/we/they are. В английском его нельзя опускать.',
            'examples': [
                {'phrase': 'I am a student.', 'translation': 'Я студент.', 'tts': 'I am a student.'},
                {'phrase': 'She is a software engineer.', 'translation': 'Она инженер-программист.', 'tts': 'She is a software engineer.'},
                {'phrase': 'They are from Bishkek.', 'translation': 'Они из Бишкека.', 'tts': 'They are from Bishkek.'},
            ],
            'mistake_bad': 'She a doctor / I 18 years old',
            'mistake_good': 'She is a doctor / I am 18 years old',
            'tip': 'С единственным числом (he/she/it) — is, с множественным (we/you/they) — are, с I — только am.',
        },
        'Артикли a / an / the': {
            'summary': 'Перед исчисляемым существительным в ед. числе ставим a (перед согласным звуком) или an (перед гласным звуком). Для конкретных и уникальных предметов — the.',
            'examples': [
                {'phrase': 'I have an apple.', 'translation': 'У меня есть яблоко (гласный звук).', 'tts': 'I have an apple.'},
                {'phrase': 'He has a dog.', 'translation': 'У него есть собака (согласный звук).', 'tts': 'He has a dog.'},
                {'phrase': 'The sun rises in the east.', 'translation': 'Солнце встаёт на востоке (уникальный объект).', 'tts': 'The sun rises in the east.'},
            ],
            'mistake_bad': 'a apple / a umbrella / sun is hot',
            'mistake_good': 'an apple / an umbrella / the sun is hot',
            'tip': 'Смотри на первый ЗВУК слова: an umbrella, an engineer, но a university ([juː] — согласный звук).',
        },
        'Местоимения и семья': {
            'summary': 'Притяжательные местоимения показывают принадлежность: my (мой), your (твой), his (его), her (её), our (наш), their (их).',
            'examples': [
                {'phrase': 'Her name is Aida.', 'translation': 'Её зовут Аида.', 'tts': 'Her name is Aida.'},
                {'phrase': 'This is my older brother.', 'translation': 'Это мой старший брат.', 'tts': 'This is my older brother.'},
                {'phrase': 'My father works here.', 'translation': 'Мой отец работает здесь.', 'tts': 'My father works here.'},
            ],
            'mistake_bad': 'She name is Aida',
            'mistake_good': 'Her name is Aida',
            'tip': 'She = она (кто?), Her = её (чей?). He = он, His = его.',
        },
        'Повседневные глаголы': {
            'summary': 'В Present Simple (регулярные действия) с I/you/we/they глагол не меняется, а с he/she/it добавляется окончание -s / -es.',
            'examples': [
                {'phrase': 'I study English every day.', 'translation': 'Я изучаю английский каждый день.', 'tts': 'I study English every day.'},
                {'phrase': 'He reads every day.', 'translation': 'Он читает каждый день.', 'tts': 'He reads every day.'},
                {'phrase': 'She speaks English well.', 'translation': 'Она хорошо говорит по-английски.', 'tts': 'She speaks English well.'},
            ],
            'mistake_bad': 'I studies / She speak',
            'mistake_good': 'I study / She speaks',
            'tip': 'Запомни простое правило: he / she / it → глагол + s (have → has, go → goes).',
        },
        'Вопросы и отрицания': {
            'summary': 'Для вопросов и отрицаний в Present Simple нужны вспомогательные Do / Does (с he/she/it — Does, и у основного глагола -s пропадает!).',
            'examples': [
                {'phrase': 'Do you like tea?', 'translation': 'Ты любишь чай?', 'tts': 'Do you like tea?'},
                {'phrase': 'Does he speak Kyrgyz?', 'translation': 'Он говорит по-кыргызски?', 'tts': 'Does he speak Kyrgyz?'},
                {'phrase': "I don't know the answer.", 'translation': 'Я не знаю ответа.', 'tts': "I don't know the answer."},
            ],
            'mistake_bad': 'Does he speaks? / I no know',
            'mistake_good': 'Does he speak? / I do not know',
            'tip': 'Если в предложении уже есть Does / doesn’t, окончание -s у глагола НЕ пишется.',
        },
        'Множественное число': {
            'summary': 'Обычно добавляем -s (book → books), после -s/-x/-ch/-sh — -es (box → boxes), согласная+y → -ies (city → cities). Есть исключения: child → children, man → men, tooth → teeth.',
            'examples': [
                {'phrase': 'one box → two boxes', 'translation': 'одна коробка → две коробки', 'tts': 'two boxes'},
                {'phrase': 'one city → many cities', 'translation': 'один город → много городов', 'tts': 'many cities'},
                {'phrase': 'one child → three children', 'translation': 'один ребёнок → трое детей', 'tts': 'three children'},
            ],
            'mistake_bad': 'childs / mans / citys',
            'mistake_good': 'children / men / cities',
            'tip': 'Исключения (children, men, women, teeth) нужно просто запомнить — к ним -s не добавляется.',
        },
    },
    'kyrgyz': {
        'Ө, Ү, Ң звуки': {
            'summary': 'В кыргызском языке Ө, Ү и Ң меняют смысл слова. Ө — губы как «о», язык вперёд; Ү — губы узко «у», язык к «и»; Ң — носовой звук как английское -ng.',
            'examples': [
                {'phrase': 'көл ≠ кол', 'translation': 'озеро ≠ рука', 'tts': 'көл'},
                {'phrase': 'үй ≠ уй', 'translation': 'дом ≠ корова', 'tts': 'үй'},
                {'phrase': 'жаңы ≠ жаны', 'translation': 'новый ≠ рядом / его душа', 'tts': 'жаңы'},
            ],
            'mistake_bad': 'чон / жаны китеп / колдо',
            'mistake_good': 'чоң / жаңы китеп / көлдө',
            'tip': 'Если в корне есть мягкая губная Ө или Ү, окончания тоже становятся мягкими и губными (-лөр, -дө, -гө).',
        },
        'Приветствия и знакомство': {
            'summary': 'Обращение к старшим и незнакомым всегда на «Сиз» (Вы) с аффиксами -сызбы / -ыңыз и уважительными словами байке / эжеке.',
            'examples': [
                {'phrase': 'Саламатсызбы, байке!', 'translation': 'Здравствуйте, брат (уважительно)!', 'tts': 'Саламатсызбы, байке!'},
                {'phrase': 'Менин атым Алихан.', 'translation': 'Меня зовут Алихан.', 'tts': 'Менин атым Алихан.'},
                {'phrase': 'Чоң рахмат!', 'translation': 'Большое спасибо!', 'tts': 'Чоң рахмат!'},
            ],
            'mistake_bad': 'Салам, байке (слишком фамильярно к старшему)',
            'mistake_good': 'Саламатсызбы, байке!',
            'tip': 'В кыргызском предложении глагол почти всегда стоит в самом конце (порядок слов SOV: Мен китеп окуйм).',
        },
        'Семья и люди': {
            'summary': 'Притяжательные окончания показывают «мой» (-ым/-им/-м): ата → атам (мой отец), дос → досум (мой друг), байке → байкем (мой брат).',
            'examples': [
                {'phrase': 'Менин досум бар.', 'translation': 'У меня есть друг.', 'tts': 'Менин досум бар.'},
                {'phrase': 'Менин байкем студент.', 'translation': 'Мой старший брат — студент.', 'tts': 'Менин байкем студент.'},
                {'phrase': 'Ал жакшы мугалим.', 'translation': 'Он/она хороший учитель.', 'tts': 'Ал жакшы мугалим.'},
            ],
            'mistake_bad': 'Мен дос бар',
            'mistake_good': 'Менин досум бар',
            'tip': 'Конструкция «У меня есть X» строится как: Менин + X(-ым/-им/-ум) + бар.',
        },
        'Природа и цвета': {
            'summary': 'Прилагательные (цвета и свойства) всегда ставятся ПЕРЕД существительным и не меняются по родам и числам.',
            'examples': [
                {'phrase': 'Кызыл алма таттуу.', 'translation': 'Красное яблоко сладкое.', 'tts': 'Кызыл алма таттуу.'},
                {'phrase': 'Ысык-Көл көлү кооз.', 'translation': 'Озеро Иссык-Куль красивое.', 'tts': 'Ысык-Көл көлү кооз.'},
                {'phrase': 'Биздин тоолор бийик.', 'translation': 'Наши горы высокие.', 'tts': 'Биздин тоолор бийик.'},
            ],
            'mistake_bad': 'алма кызыл (нарушен порядок)',
            'mistake_good': 'кызыл алма (прилагательное впереди)',
            'tip': 'ак (белый), кара (чёрный), кызыл (красный), көк (синий), жашыл (зелёный), сары (жёлтый).',
        },
        'Сингармонизм': {
            'summary': 'Последняя гласная корня задаёт гласную в окончании: твёрдые а/ы → -а/-ы, о/у → -о/-у; мягкие э/е/и → -е/-и, ө/ү → -ө/-ү.',
            'examples': [
                {'phrase': 'шаар → шаарда', 'translation': 'город → в городе (твёрдая а)', 'tts': 'шаарда'},
                {'phrase': 'мектеп → мектепте', 'translation': 'школа → в школе (глухая п + мягкая е)', 'tts': 'мектепте'},
                {'phrase': 'көл → көлдө', 'translation': 'озеро → в озере (мягкая губная ө)', 'tts': 'көлдө'},
            ],
            'mistake_bad': 'көлда / мектепка / китеплар',
            'mistake_good': 'көлдө / мектепке / китептер',
            'tip': 'После глухих согласных (п, т, к, с, ш, ч) аффикс начинается с глухой (т/к): мектеп-те, Бишкек-те.',
        },
    },
    'python': {
        'print() и вывод': {
            'summary': 'Представь, что print() — это экран телефона. Всё, что ты положишь внутрь скобок, программа сразу покажет на экране. Текст всегда берётся в кавычки "вот так", а числа пишутся без кавычек.',
            'examples': [
                {'phrase': 'print("Салам!")', 'translation': 'На экране появится: Салам!'},
                {'phrase': 'print(2 + 3)', 'translation': 'Компьютер сам посчитает и покажет: 5'},
                {'phrase': 'print("Мне", 18)', 'translation': 'Через запятую можно вывести и текст, и число: Мне 18'},
            ],
            'try_code': 'print("Салам, Python!")\nprint("2 + 3 =", 2 + 3)\n',
            'mistake_bad': 'Print("Салам") или print(Салам) — забыли маленькую букву или кавычки',
            'mistake_good': 'print("Салам")',
            'tip': 'В Python важен регистр: команда пишется строго с маленькой буквы — print.',
        },
        'Переменные и имена': {
            'summary': 'Переменная — это как подписанная коробка. Пишешь age = 18 — и компьютер кладёт число 18 в коробку с наклейкой age. Потом пишешь print(age), и компьютер достаёт 18 из коробки.',
            'examples': [
                {'phrase': 'age = 18', 'translation': 'Положили число 18 в коробку age'},
                {'phrase': 'name = "Алихан"', 'translation': 'Положили текст в коробку name'},
                {'phrase': 'age = age + 1', 'translation': 'Достали 18, прибавили 1, положили обратно 19'},
            ],
            'try_code': 'name = "Алихан"\nage = 18\nprint("Меня зовут", name)\nprint("Через год мне будет", age + 1)\n',
            'mistake_bad': '2user = "Ali" или my-name = "Ali" (нельзя начинать с цифры и ставить дефис)',
            'mistake_good': 'user2 = "Ali" и my_name = "Ali" (используй нижнее подчёркивание _)',
            'tip': 'Одинарное = кладёт значение в переменную, а двойное == сравнивает два значения.',
        },
        'Типы int / float / str / bool': {
            'summary': 'У каждого значения в коробке есть свой «вид» (тип): целое число (int: 42), дробное через точку (float: 3.14), текст в кавычках (str: "Привет") и «да/нет» (bool: True или False).',
            'examples': [
                {'phrase': '42 → int', 'translation': 'Обычное целое число без точки'},
                {'phrase': '3.14 → float', 'translation': 'Дробное число (точка, НЕ запятая!)'},
                {'phrase': '"42" → str', 'translation': 'Если число в кавычках — для Python это просто текст!'},
            ],
            'try_code': 'print(type(42))\nprint(type(3.14))\nprint(type("Привет"))\nprint(type(True))\n',
            'mistake_bad': 'flag = true / x = null',
            'mistake_good': 'flag = True / x = None (всегда с большой буквы!)',
            'tip': 'Узнать тип любой переменной можно встроенной командой type(x).',
        },
        'Арифметика (+, -, *, /, //, %)': {
            'summary': 'Python работает как мощный калькулятор. Плюс +, минус -, умножение * как в школе. Новые три знака: ** — степень (2 ** 3 = 8), // — сколько целых раз влезло (10 // 3 = 3), % — остаток после деления (10 % 3 = 1).',
            'examples': [
                {'phrase': '2 ** 3 → 8', 'translation': '2 в степени 3 (2 * 2 * 2 = 8)'},
                {'phrase': '10 // 3 → 3', 'translation': '10 яблок на троих: каждый получит по 3 целых'},
                {'phrase': '10 % 3 → 1', 'translation': 'Остаток: 1 яблоко останется лишним'},
            ],
            'try_code': 'print("2 в степени 3 =", 2 ** 3)\nprint("10 // 3 =", 10 // 3)\nprint("10 % 3 =", 10 % 3)\n',
            'mistake_bad': '2 ^ 3 (в Python ^ это НЕ степень!)',
            'mistake_good': '2 ** 3 (две звёздочки подряд)',
            'tip': 'Если видишь задачу про «чётное число» — проверяй остаток от деления на 2: n % 2 == 0.',
        },
        'Строки и конкатенация': {
            'summary': 'Строка — это любой текст в кавычках. Строки можно склеивать плюсом ("Py" + "thon" = "Python"), повторять умножением ("ha" * 3 = "hahaha") и считать их длину командой len().',
            'examples': [
                {'phrase': 'len("Python") → 6', 'translation': 'Сколько букв в слове'},
                {'phrase': '"hello"[0] → "h"', 'translation': 'Программисты считают с НУЛЯ: 0 — первая буква'},
                {'phrase': '"hello"[-1] → "o"', 'translation': 'Минус один (-1) всегда берёт последнюю букву'},
            ],
            'try_code': 'word = "Python"\nprint("Длина:", len(word))\nprint("Первая буква:", word[0])\nprint("Последняя:", word[-1])\n',
            'mistake_bad': '"hello"[1] чтобы взять первую букву / word(0)',
            'mistake_good': '"hello"[0] (квадратные скобки [ ] и счёт с нуля!)',
            'tip': 'Квадратные скобки [0] берут букву по номеру, а круглые () вызывают команду.',
        },
        'Ввод input() и приведение типов': {
            'summary': 'Команда input() спрашивает текст у пользователя, но ВСЕГДА возвращает его как строку (в кавычках). Чтобы складывать числа, нужно превратить текст в число командой int("18") → 18.',
            'examples': [
                {'phrase': 'int("18") + 2 → 20', 'translation': 'Превратили текст "18" в число 18 и прибавили 2'},
                {'phrase': 'str(100) → "100"', 'translation': 'Превратили число обратно в текст'},
                {'phrase': 'float("3.5") → 3.5', 'translation': 'Превратили текст в дробное число'},
            ],
            'try_code': 'a = "12"\nb = "8"\nprint("Как строки:", a + b)\nprint("Как числа:", int(a) + int(b))\n',
            'mistake_bad': '"25" + 5 (ошибка: нельзя сложить текст и число)',
            'mistake_good': 'int("25") + 5 → 30',
            'tip': 'int() делает целое число, float() — дробное, str() — текст.',
        },
    },
}


def get_topic_guide(course_slug: str, stage_code: str, topic: str, questions: list) -> Dict[str, Any]:
    course_guides = GUIDES.get(course_slug, {})
    if topic in course_guides:
        return {'topic': topic, 'stage': stage_code, **course_guides[topic]}

    # Fallback: build a real mini-guide dynamically from the current level's actual explanations & examples!
    examples = []
    for q in questions[:3]:
        ans = q.get('answer', {})
        ans_str = (
            ans.get('correct')
            or (' '.join(ans.get('tokens', [])) if q.get('kind') == 'word_bank' else None)
            or (ans.get('accepted', [''])[0] if q.get('kind') == 'fill_blank' else None)
            or ''
        )
        if ans_str:
            ex = {'phrase': str(ans_str), 'translation': q.get('explanation') or q.get('prompt', '')}
            if q.get('payload', {}).get('tts'):
                ex['tts'] = q['payload']['tts']
            examples.append(ex)

    return {
        'topic': topic,
        'stage': stage_code,
        'summary': f'Тема уровня ({stage_code}): «{topic}». Изучите ключевые примеры ниже перед началом практики.',
        'examples': examples,
        'mistake_bad': '',
        'mistake_good': '',
        'tip': questions[0].get('explanation', 'Внимательно читайте формулировку вопроса и проверяйте окончания/синтаксис.') if questions else '',
    }
