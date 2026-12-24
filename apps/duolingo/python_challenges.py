"""Банк практических задач по Python (A1 -> C2) с плавной лестницей:
- Первые уровни A1: без def/return — только простые 1–3 строчки print() и переменных!
- Затем мягкий ввод def + return (с понятными русскими комментариями).
- С B1–C2: полноценные LeetCode-задачи.
"""
from typing import Dict, List, Any

PYTHON_CODE_CHALLENGES: Dict[str, List[Dict[str, Any]]] = {
    'A1': [
        {
            'title': 'Шаг 1: Первый вывод на экран',
            'prompt': 'Выведите на экран ровно фразу: Hello, Python! (просто допишите текст внутри кавычек).',
            'mode': 'stdout',
            'starter_code': '# Впишите Hello, Python! внутрь кавычек и нажмите «Запустить тесты»\nprint("")\n',
            'solution_hint': 'Внутри кавычек должно быть: print("Hello, Python!")',
            'solution_code': 'print("Hello, Python!")',
            'visible_tests': [
                {'expected_stdout': 'Hello, Python!', 'label': 'На экране должно появиться: Hello, Python!'},
            ],
            'hidden_tests': [],
            'explanation': 'Команда print("Hello, Python!") печатает текст в консоль.',
        },
        {
            'title': 'Шаг 2: Коробки-переменные и сложение',
            'prompt': 'В переменной a лежит 5, в переменной b лежит 7. Выведите их сумму с помощью print(a + b).',
            'mode': 'stdout',
            'starter_code': 'a = 5\nb = 7\n# Выведите сумму a + b на следующей строке:\n',
            'solution_hint': 'Просто напишите на 3-й строке: print(a + b)',
            'solution_code': 'a = 5\nb = 7\nprint(a + b)',
            'visible_tests': [
                {'expected_stdout': '12', 'label': 'Вывод в консоль: 12'},
            ],
            'hidden_tests': [],
            'explanation': 'Компьютер достаёт 5 из a и 7 из b, складывает их и печатает 12.',
        },
        {
            'title': 'Шаг 3: Возведение в степень (**)',
            'prompt': 'Возведите 2 в степень 3 (две звёздочки **) и выведите результат на экран.',
            'mode': 'stdout',
            'starter_code': '# Используйте ** (не ^), чтобы посчитать 2 в степени 3:\nprint(2 * 3)\n',
            'solution_hint': 'Замените одну звёздочку * на две **: print(2 ** 3)',
            'solution_code': 'print(2 ** 3)',
            'visible_tests': [
                {'expected_stdout': '8', 'label': 'Вывод в консоль: 8'},
            ],
            'hidden_tests': [],
            'explanation': 'В Python 2 ** 3 означает 2 × 2 × 2 = 8.',
        },
        {
            'title': 'Шаг 4: Деление нацело (//)',
            'prompt': 'Сколько целых раз число 3 помещается в 10? Выведите результат 10 // 3.',
            'mode': 'stdout',
            'starter_code': '# Напишите print(10 // 3)\n',
            'solution_hint': 'Используйте двойной слэш //: print(10 // 3)',
            'solution_code': 'print(10 // 3)',
            'visible_tests': [
                {'expected_stdout': '3', 'label': 'Вывод в консоль: 3'},
            ],
            'hidden_tests': [],
            'explanation': 'Оператор // отбрасывает дробную часть: 10 // 3 = 3.',
        },
        {
            'title': 'Шаг 5: Остаток от деления (%)',
            'prompt': 'У вас 10 конфет на троих друзей. Сколько конфет останется лишними? Выведите 10 % 3.',
            'mode': 'stdout',
            'starter_code': '# Оператор % находит остаток от деления\nprint()\n',
            'solution_hint': 'Впишите 10 % 3 внутрь скобок: print(10 % 3)',
            'solution_code': 'print(10 % 3)',
            'visible_tests': [
                {'expected_stdout': '1', 'label': 'Вывод в консоль: 1'},
            ],
            'hidden_tests': [],
            'explanation': '10 = 3×3 + 1, поэтому остаток 10 % 3 равен 1.',
        },
        {
            'title': 'Шаг 6: Длина слова — len()',
            'prompt': 'Посчитайте и выведите количество букв в слове "Python" с помощью len().',
            'mode': 'stdout',
            'starter_code': 'word = "Python"\n# Выведите len(word):\n',
            'solution_hint': 'Напишите: print(len(word))',
            'solution_code': 'word = "Python"\nprint(len(word))',
            'visible_tests': [
                {'expected_stdout': '6', 'label': 'Вывод в консоль: 6'},
            ],
            'hidden_tests': [],
            'explanation': 'len(word) возвращает число символов в строке.',
        },
        {
            'title': 'Шаг 7: Склеивание строк (+)',
            'prompt': 'Склейте переменные a и b так, чтобы на экране появилось: Салам, мир!',
            'mode': 'stdout',
            'starter_code': 'a = "Салам, "\nb = "мир!"\n# Выведите a + b:\n',
            'solution_hint': 'Напишите: print(a + b)',
            'solution_code': 'a = "Салам, "\nb = "мир!"\nprint(a + b)',
            'visible_tests': [
                {'expected_stdout': 'Салам, мир!', 'label': 'Вывод в консоль: Салам, мир!'},
            ],
            'hidden_tests': [],
            'explanation': 'Плюс между строками склеивает их в одну строку.',
        },
        {
            'title': 'Шаг 8: Текст в число — int()',
            'prompt': 'В a и b лежат строки "12" и "8". Превратите их в числа через int() и выведите их сумму (20).',
            'mode': 'stdout',
            'starter_code': 'a = "12"\nb = "8"\n# Сейчас a + b даст "128". Оберните a и b в int():\nprint(a + b)\n',
            'solution_hint': 'Напишите: print(int(a) + int(b))',
            'solution_code': 'a = "12"\nb = "8"\nprint(int(a) + int(b))',
            'visible_tests': [
                {'expected_stdout': '20', 'label': 'Вывод в консоль: 20'},
            ],
            'hidden_tests': [],
            'explanation': 'int("12") превращает текст в число 12, поэтому 12 + 8 = 20.',
        },
        {
            'title': 'Знакомство с функцией: сумма двух чисел',
            'prompt': 'Функция — это «рецепт»: внутрь приходят числа a и b, а слово return отдаёт ответ наружу. Верните сумму a + b.',
            'mode': 'function',
            'function_name': 'add',
            'starter_code': 'def add(a, b):\n    # Замените 0 на a + b (слово return оставьте!)\n    return 0\n',
            'solution_hint': 'Просто напишите: return a + b',
            'solution_code': 'def add(a, b):\n    return a + b',
            'visible_tests': [
                {'args': [2, 3], 'expected': 5, 'label': 'add(2, 3) → 5'},
                {'args': [10, -4], 'expected': 6, 'label': 'add(10, -4) → 6'},
            ],
            'hidden_tests': [
                {'args': [0, 0], 'expected': 0, 'label': 'Скрытый тест: нули'},
                {'args': [100, 250], 'expected': 350, 'label': 'Скрытый тест: большие числа'},
            ],
            'explanation': 'return a + b возвращает результат сложения из функции.',
        },
        {
            'title': 'Функция: возведение в степень (**)',
            'prompt': 'Напишите функцию power(a, b), которая возвращает число a в степени b.',
            'mode': 'function',
            'function_name': 'power',
            'starter_code': 'def power(a, b):\n    # Верните a в степени b (используйте ** и return)\n    return 0\n',
            'solution_hint': 'В Python степень — две звёздочки: return a ** b',
            'solution_code': 'def power(a, b):\n    return a ** b',
            'visible_tests': [
                {'args': [2, 3], 'expected': 8, 'label': 'power(2, 3) → 8'},
                {'args': [3, 2], 'expected': 9, 'label': 'power(3, 2) → 9'},
            ],
            'hidden_tests': [
                {'args': [5, 0], 'expected': 1, 'label': 'Скрытый тест: степень 0'},
                {'args': [2, 10], 'expected': 1024, 'label': 'Скрытый тест: 2 ** 10'},
            ],
            'explanation': 'Оператор ** возводит число в степень: 2 ** 3 == 8.',
        },
        {
            'title': 'Функция: проверка чётности',
            'prompt': 'Напишите функцию is_even(n), которая возвращает True, если число n чётное, и False иначе.',
            'mode': 'function',
            'function_name': 'is_even',
            'starter_code': 'def is_even(n):\n    # Чётное число делится на 2 без остатка: n % 2 == 0\n    return False\n',
            'solution_hint': 'return n % 2 == 0',
            'solution_code': 'def is_even(n):\n    return n % 2 == 0',
            'visible_tests': [
                {'args': [4], 'expected': True, 'label': 'is_even(4) → True'},
                {'args': [7], 'expected': False, 'label': 'is_even(7) → False'},
            ],
            'hidden_tests': [
                {'args': [0], 'expected': True, 'label': 'Скрытый тест: 0 чётное'},
                {'args': [-6], 'expected': True, 'label': 'Скрытый тест: отрицательное чётное'},
            ],
            'explanation': 'n % 2 == 0 сразу даёт True для чётных и False для нечётных.',
        },
        {
            'title': 'Функция: максимум из двух чисел',
            'prompt': 'Напишите функцию max_of_two(a, b), которая возвращает большее из двух чисел.',
            'mode': 'function',
            'function_name': 'max_of_two',
            'starter_code': 'def max_of_two(a, b):\n    # Можно использовать встроенную функцию max(a, b)\n    return a\n',
            'solution_hint': 'return max(a, b)',
            'solution_code': 'def max_of_two(a, b):\n    return max(a, b)',
            'visible_tests': [
                {'args': [3, 9], 'expected': 9, 'label': 'max_of_two(3, 9) → 9'},
                {'args': [10, 2], 'expected': 10, 'label': 'max_of_two(10, 2) → 10'},
            ],
            'hidden_tests': [
                {'args': [-5, -1], 'expected': -1, 'label': 'Скрытый тест: отрицательные числа'},
                {'args': [7, 7], 'expected': 7, 'label': 'Скрытый тест: равные числа'},
            ],
            'explanation': 'max(a, b) или условие if a >= b: return a else: return b возвращают большее число.',
        },
    ],
    'A2': [
        {
            'title': 'Сумма элементов списка',
            'prompt': 'Напишите функцию sum_list(nums), которая возвращает сумму всех чисел в списке nums.',
            'mode': 'function',
            'function_name': 'sum_list',
            'starter_code': 'def sum_list(nums):\n    # Подсказка: в Python есть встроенная функция sum(nums)\n    return 0\n',
            'solution_hint': 'return sum(nums)',
            'solution_code': 'def sum_list(nums):\n    return sum(nums)',
            'visible_tests': [
                {'args': [[1, 2, 3, 4]], 'expected': 10, 'label': 'sum_list([1, 2, 3, 4]) → 10'},
                {'args': [[]], 'expected': 0, 'label': 'sum_list([]) → 0'},
            ],
            'hidden_tests': [
                {'args': [[-5, 5, 10]], 'expected': 10, 'label': 'Скрытый тест: отрицательные'},
            ],
            'explanation': 'sum(nums) или цикл total += x считает сумму списка.',
        },
        {
            'title': 'Только чётные числа',
            'prompt': 'Напишите функцию filter_even(nums), которая возвращает новый список только из чётных чисел.',
            'mode': 'function',
            'function_name': 'filter_even',
            'starter_code': 'def filter_even(nums):\n    # Верните список чётных чисел\n    return []\n',
            'solution_hint': 'return [x for x in nums if x % 2 == 0]',
            'solution_code': 'def filter_even(nums):\n    return [x for x in nums if x % 2 == 0]',
            'visible_tests': [
                {'args': [[1, 2, 3, 4, 5, 6]], 'expected': [2, 4, 6], 'label': 'filter_even([1..6]) → [2, 4, 6]'},
                {'args': [[1, 3, 5]], 'expected': [], 'label': 'filter_even([1, 3, 5]) → []'},
            ],
            'hidden_tests': [
                {'args': [[0, -2, 3]], 'expected': [0, -2], 'label': 'Скрытый тест: 0 и отрицательные'},
            ],
            'explanation': 'List comprehension [x for x in nums if x % 2 == 0] — чистый способ фильтрации.',
        },
        {
            'title': 'Разворот строки',
            'prompt': 'Напишите функцию reverse_str(s), которая возвращает строку s задом наперёд.',
            'mode': 'function',
            'function_name': 'reverse_str',
            'starter_code': 'def reverse_str(s):\n    # Срез с шагом -1 разворачивает строку\n    return s\n',
            'solution_hint': 'return s[::-1]',
            'solution_code': 'def reverse_str(s):\n    return s[::-1]',
            'visible_tests': [
                {'args': ['Python'], 'expected': 'nohtyP', 'label': 'reverse_str("Python") → "nohtyP"'},
                {'args': ['abc'], 'expected': 'cba', 'label': 'reverse_str("abc") → "cba"'},
            ],
            'hidden_tests': [
                {'args': [''], 'expected': '', 'label': 'Скрытый тест: пустая строка'},
            ],
            'explanation': 'Срез s[::-1] разворачивает любую строку или список.',
        },
    ],
    'B1': [
        {
            'title': 'Проверка палиндрома',
            'prompt': 'Напишите функцию is_palindrome(s), которая возвращает True, если строка читается одинаково слева направо и справа налево (без учёта регистра).',
            'mode': 'function',
            'function_name': 'is_palindrome',
            'starter_code': 'def is_palindrome(s):\n    # Приведите к нижнему регистру s.lower() и сравните с перевёрнутой\n    return False\n',
            'solution_hint': 's = s.lower(); return s == s[::-1]',
            'solution_code': 'def is_palindrome(s):\n    s = s.lower()\n    return s == s[::-1]',
            'visible_tests': [
                {'args': ['Radar'], 'expected': True, 'label': 'is_palindrome("Radar") → True'},
                {'args': ['Python'], 'expected': False, 'label': 'is_palindrome("Python") → False'},
            ],
            'hidden_tests': [
                {'args': ['шалаш'], 'expected': True, 'label': 'Скрытый тест: кириллица'},
            ],
            'explanation': 's.lower() == s.lower()[::-1] проверяет палиндром без учёта регистра.',
        },
        {
            'title': 'Подсчёт частот символов',
            'prompt': 'Напишите функцию char_count(s), которая возвращает словарь {символ: сколько_раз_встречается}.',
            'mode': 'function',
            'function_name': 'char_count',
            'starter_code': 'def char_count(s):\n    counts = {}\n    # Посчитайте каждый символ в цикле for ch in s:\n    return counts\n',
            'solution_hint': 'for ch in s:\n    counts[ch] = counts.get(ch, 0) + 1',
            'solution_code': 'def char_count(s):\n    counts = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    return counts',
            'visible_tests': [
                {'args': ['aba'], 'expected': {'a': 2, 'b': 1}, 'label': 'char_count("aba") → {"a": 2, "b": 1}'},
                {'args': [''], 'expected': {}, 'label': 'char_count("") → {}'},
            ],
            'hidden_tests': [
                {'args': ['zzz'], 'expected': {'z': 3}, 'label': 'Скрытый тест: одинаковые символы'},
            ],
            'explanation': 'counts.get(ch, 0) + 1 безопасно увеличивает счётчик без KeyError.',
        },
    ],
    'B2': [
        {
            'title': 'LeetCode #1: Two Sum',
            'prompt': 'Дан список чисел nums и число target. Верните список из двух индексов [i, j] (i < j), таких что nums[i] + nums[j] == target.',
            'mode': 'function',
            'function_name': 'two_sum',
            'starter_code': 'def two_sum(nums, target):\n    # Подсказка: словарь seen = {} даст O(n)\n    return []\n',
            'solution_hint': 'seen = {}\nfor i, x in enumerate(nums):\n    if target - x in seen: return [seen[target - x], i]\n    seen[x] = i',
            'solution_code': 'def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i',
            'visible_tests': [
                {'args': [[2, 7, 11, 15], 9], 'expected': [0, 1], 'label': 'two_sum([2,7,11,15], 9) → [0, 1]'},
                {'args': [[3, 2, 4], 6], 'expected': [1, 2], 'label': 'two_sum([3,2,4], 6) → [1, 2]'},
            ],
            'hidden_tests': [
                {'args': [[3, 3], 6], 'expected': [0, 1], 'label': 'Скрытый тест: дубликаты'},
            ],
            'explanation': 'Хэш-таблица seen хранит {число: индекс} и находит пару за O(n).',
        },
    ],
    'C1': [
        {
            'title': 'LeetCode #20: Valid Parentheses',
            'prompt': 'Дана строка s из скобок (), [], {}. Верните True, если скобки расставлены корректно, иначе False.',
            'mode': 'function',
            'function_name': 'is_valid_brackets',
            'starter_code': 'def is_valid_brackets(s):\n    # Используйте стек (список)\n    return False\n',
            'solution_hint': 'Кладите открывающие в стек, а при закрывающей проверяйте соответствие верхушке стека.',
            'solution_code': 'def is_valid_brackets(s):\n    pairs = {")": "(", "]": "[", "}": "{"}\n    stack = []\n    for ch in s:\n        if ch in "([{":\n            stack.append(ch)\n        elif not stack or stack.pop() != pairs.get(ch):\n            return False\n    return len(stack) == 0',
            'visible_tests': [
                {'args': ['()[]{}'], 'expected': True, 'label': 'is_valid_brackets("()[]{}") → True'},
                {'args': ['(]'], 'expected': False, 'label': 'is_valid_brackets("(]") → False'},
            ],
            'hidden_tests': [
                {'args': ['({[]})'], 'expected': True, 'label': 'Скрытый тест: вложенные'},
                {'args': ['(('], 'expected': False, 'label': 'Скрытый тест: незакрытые'},
            ],
            'explanation': 'Стек идеально проверяет вложенность скобок за O(n).',
        },
    ],
    'C2': [
        {
            'title': 'LeetCode #53: Maximum Subarray (Кадане)',
            'prompt': 'Дан непустой список целых чисел nums. Найдите максимальную сумму непрерывного подмассива.',
            'mode': 'function',
            'function_name': 'max_subarray',
            'starter_code': 'def max_subarray(nums):\n    # Алгоритм Кадане за O(n)\n    return 0\n',
            'solution_hint': 'cur = best = nums[0]\nfor x in nums[1:]:\n    cur = max(x, cur + x)\n    best = max(best, cur)\nreturn best',
            'solution_code': 'def max_subarray(nums):\n    cur = best = nums[0]\n    for x in nums[1:]:\n        cur = max(x, cur + x)\n        best = max(best, cur)\n    return best',
            'visible_tests': [
                {'args': [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], 'expected': 6, 'label': 'max_subarray([-2,1,-3,4,-1,2,1,-5,4]) → 6'},
                {'args': [[1]], 'expected': 1, 'label': 'max_subarray([1]) → 1'},
            ],
            'hidden_tests': [
                {'args': [[-5, -2, -8]], 'expected': -2, 'label': 'Скрытый тест: все отрицательные'},
            ],
            'explanation': 'Алгоритм Кадане решает задачу за O(n) времени и O(1) памяти.',
        },
    ],
}
