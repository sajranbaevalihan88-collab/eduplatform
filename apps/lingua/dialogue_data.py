SCENARIOS = {
    "bazaar_trade": {
        "title_ky": "Ош базарында араван черешнясын соодалашуу",
        "context": "Osh Central Bazaar fruit row, negotiating 2 kg of Aravan cherries.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы, байке! Жаңы үзүлгөн Араван черешнясы келди. Килосу 280 сомдон берем, канча аласыз?",
                "tutor_ru": "Здравствуйте! Свежая араванская черешня только с дерева. По 280 сомов отдам, сколько взвесить?",
                "tutor_en": "Hello brother! Freshly picked Aravan cherries arrived. 280 soms per kg, how much would you like?",
                "next_prompt": "Бааны сурап, 250 сомдон 2 килограмм алууну сураныч.",
                "notes": ["Сылык кайрылуу: байке, эжеке", "Сураныч: -ыңыз, -иңиз"]
            },
            {
                "step": 2,
                "tutor_ky": "Мейли, эки килограмм алсаңыз 250 сомдон эсептеп берейин. Баштыкка салып берейинби?",
                "tutor_ru": "Хорошо, если возьмёте 2 кг, отдам по 250 сомов. Положить в пакет?",
                "tutor_en": "Alright, if you take 2 kg I will give them for 250 soms. Should I bag them?",
                "next_prompt": "Ыраазычылык билдирип, накталай же QR аркылуу төлөөнү сураңыз.",
                "notes": ["Ыраазычылык: ыракмат", "Төлөө: накталай, QR"]
            },
            {
                "step": 3,
                "tutor_ky": "Ыракмат! Черешняны баштыкка салдым. Дагы бир нерсе керекпи?",
                "tutor_ru": "Спасибо! Положил черешню в пакет. Что-то ещё нужно?",
                "tutor_en": "Thank you! I bagged the cherries. Need anything else?",
                "next_prompt": "Жооп берип, сатып алууну аяктаңыз.",
                "notes": ["Жыйынтык: болду, ыракмат"]
            }
        ]
    },
    "dekanat_inquiry": {
        "title_ky": "ОшГУнун деканатынан маалымкат алуу",
        "context": "OshSU Dean's office, requesting an enrollment certificate.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Кирүүгө уруксатпы? Сизге кайсы маселе боюнча маалымкат керек эле?",
                "tutor_ru": "Здравствуйте! Можно войти? По какому вопросу вам нужна справка?",
                "tutor_en": "Hello! May I enter? For which purpose do you need a certificate?",
                "next_prompt": "Курсуңузду, факультетиңизди айтып, окуу тууралуу маалымкат сураңыз.",
                "notes": ["Уруксат: кирүүгө уруксатпы", "Маалымкат: справка"]
            },
            {
                "step": 2,
                "tutor_ky": "Жакшы. Студенттик билетиңизди жана паспортуңузду көрсөтө аласызбы?",
                "tutor_ru": "Хорошо. Можете показать студенческий билет и паспорт?",
                "tutor_en": "Good. Can you show your student ID and passport?",
                "next_prompt": "Документтерди көрсөтүп, маалымкат качан даяр болорун сураңыз.",
                "notes": ["Документ: студенттик билет", "Мөөнөт: качан даяр болот?"]
            },
            {
                "step": 3,
                "tutor_ky": "Маалымкат эртең саат 10да даяр болот. Кечкисин ала аласыз.",
                "tutor_ru": "Справка будет готова завтра в 10:00. Сможете забрать вечером.",
                "tutor_en": "The certificate will be ready tomorrow at 10:00. You can pick it up in the evening.",
                "next_prompt": "Ыраазычылык билдирип, убакытты тактаңыз.",
                "notes": ["Убакыт: эртең саат 10да", "Ыракмат"]
            }
        ]
    },
    "library_books": {
        "title_ky": "Китепканадан китеп алуу",
        "context": "OshSU library, borrowing textbooks for the semester.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Кайсы китеп керек эле? Абонементтик картаңыз барбы?",
                "tutor_ru": "Здравствуйте! Какая книга нужна? У вас есть читательский билет?",
                "tutor_en": "Hello! Which book do you need? Do you have a library card?",
                "next_prompt": "Китептин атын айтып, карта бар экенин билдириңиз.",
                "notes": ["Китепкана: китепкана", "Карта: абонементтик карта"]
            },
            {
                "step": 2,
                "tutor_ky": "Жакшы. Бул китеп 2 жумага берилет. Канча китеп аласыз?",
                "tutor_ru": "Хорошо. Эту книгу дают на 2 недели. Сколько книг возьмёте?",
                "tutor_en": "Good. This book is lent for 2 weeks. How many books will you take?",
                "next_prompt": "Канча китеп аларыңызды жана мөөнөттү сураңыз.",
                "notes": ["Мөөнөт: 2 жума", "Сан: бир, эки, үч"]
            },
            {
                "step": 3,
                "tutor_ky": "Төрт китеп берилди. 2 жумадан кийин кайтарышыңыз керек.",
                "tutor_ru": "Выдано 4 книги. Вернуть нужно через 2 недели.",
                "tutor_en": "Four books issued. You must return them after 2 weeks.",
                "next_prompt": "Ыраазычылык билдирип, эрежени тактаңыз.",
                "notes": ["Кайтаруу: кайтарып бериңиз", "Ыракмат"]
            }
        ]
    },
    "canteen_food": {
        "title_ky": "Студенттик ашканада тамактануу",
        "context": "OshSU student canteen, ordering lunch.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Кош келиңиз! Бүгүнкү менюда лагман, палоо жана шорпо бар. Эмне аласыз?",
                "tutor_ru": "Добро пожаловать! Сегодня в меню лагман, плов и суп. Что возьмёте?",
                "tutor_en": "Welcome! Today's menu has lagman, plov and soup. What will you have?",
                "next_prompt": "Сылык түрдө лагман же палоо сурап, суусундук кошуңуз.",
                "notes": ["Меню: меню", "Сураныч: бериңизчи"]
            },
            {
                "step": 2,
                "tutor_ky": "Лагман 120 сом, чай 20 сом. Дагы нан керекпи?",
                "tutor_ru": "Лагман 120 сомов, чай 20 сомов. Хлеб ещё нужен?",
                "tutor_en": "Lagman is 120 soms, tea is 20 soms. Need bread too?",
                "next_prompt": "Нан сурап, жалпы сумманы тактаңыз.",
                "notes": ["Баа: сом", "Нан: нан"]
            },
            {
                "step": 3,
                "tutor_ky": "Жалпы 150 сом болду. Ашканада отуруп жесеңиз болот.",
                "tutor_ru": "Итого 150 сомов. Можете поесть в столовой.",
                "tutor_en": "Total is 150 soms. You can eat in the canteen.",
                "next_prompt": "Ыраазычылык билдирип, орун сураңыз.",
                "notes": ["Жалпы: жалпы сумма", "Орун: орун"]
            }
        ]
    },
    "dormitory_room": {
        "title_ky": "Жатаканада бөлмө алуу",
        "context": "OshSU dormitory, requesting a room and learning rules.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Жатаканага кайсы курска кирдиңиз? Паспортуңуз барбы?",
                "tutor_ru": "Здравствуйте! На какой курс поступили? У вас есть паспорт?",
                "tutor_en": "Hello! Which year are you in? Do you have a passport?",
                "next_prompt": "Курсуңузду айтып, бөлмө бар-жогун сураңыз.",
                "notes": ["Жатакана: жатакана", "Курс: биринчи курс"]
            },
            {
                "step": 2,
                "tutor_ky": "Үчүнчү кабатта бош бөлмө бар. Төрт кишилик бөлмө, айына 1500 сом.",
                "tutor_ru": "На третьем этаже есть свободная комната. На четыре человека, 1500 сомов в месяц.",
                "tutor_en": "There is a free room on the third floor. Four-person room, 1500 soms per month.",
                "next_prompt": "Бөлмөнүн шартын жана төлөө мөөнөтүн сураңыз.",
                "notes": ["Кабат: үчүнчү кабат", "Төлөө: айына"]
            },
            {
                "step": 3,
                "tutor_ky": "Төлөө айдын башында, кечкисин тынчтык сактоо керек.",
                "tutor_ru": "Оплата в начале месяца, вечером соблюдать тишину.",
                "tutor_en": "Payment at the beginning of the month, keep quiet in the evening.",
                "next_prompt": "Эрежелерди кабыл алып, ыраазычылык билдириңиз.",
                "notes": ["Эреже: тынчтык сактоо", "Ыракмат"]
            }
        ]
    },
    "clinic_visit": {
        "title_ky": "Ооруканада дарыгерге көрүнүү",
        "context": "Polyclinic visit, describing symptoms and getting a note.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Эмне ооруйт? Качантан бери ооруп жатасыз?",
                "tutor_ru": "Здравствуйте! Что болит? Как давно болеете?",
                "tutor_en": "Hello! What hurts? How long have you been sick?",
                "next_prompt": "Симптомдоруңузду айтып, канча күн болгонун билдириңиз.",
                "notes": ["Оору: башым ооруйт", "Убакыт: эки күн"]
            },
            {
                "step": 2,
                "tutor_ky": "Температураңыз барбы? Дары ичкенсизби?",
                "tutor_ru": "У вас есть температура? Принимали лекарства?",
                "tutor_en": "Do you have a fever? Have you taken medicine?",
                "next_prompt": "Температураны жана кабыл алган дарыны айтыңыз.",
                "notes": ["Температура: ысык", "Дары: дары ичтим"]
            },
            {
                "step": 3,
                "tutor_ky": "Кечеңдеп кетсе, анализ тапшырышыңыз керек. Справка берейинби?",
                "tutor_ru": "Если затянется, нужно сдать анализы. Выдать справку?",
                "tutor_en": "If it drags on, you need tests. Should I give a note?",
                "next_prompt": "Справка сурап, дарыгерге ыраазычылык билдириңиз.",
                "notes": ["Анализ: анализ тапшыруу", "Справка"]
            }
        ]
    },
    "post_office": {
        "title_ky": "Почтадан посылка алуу",
        "context": "Post office, receiving a parcel and asking about delivery.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Трек-номериңиз барбы? Паспортуңузду көрсөтүңүз.",
                "tutor_ru": "Здравствуйте! У вас есть трек-номер? Покажите паспорт.",
                "tutor_en": "Hello! Do you have a tracking number? Show your passport.",
                "next_prompt": "Трек-номерди айтып, посылканы табууну сураңыз.",
                "notes": ["Трек-номер", "Паспорт"]
            },
            {
                "step": 2,
                "tutor_ky": "Табылды. Салмагы 1,2 килограмм. Ачууну каалайсызбы?",
                "tutor_ru": "Нашёл. Вес 1,2 килограмма. Хотите вскрыть?",
                "tutor_en": "Found it. Weight is 1.2 kg. Do you want to open it?",
                "next_prompt": "Салмакты тактап, ачпоону сураңыз.",
                "notes": ["Салмак: килограмм", "Ачуу: ачпоо"]
            },
            {
                "step": 3,
                "tutor_ky": "Анда кол коюп алыңыз. Жакшы күн тилеп калдым.",
                "tutor_ru": "Тогда подпишите и забирайте. Хорошего дня.",
                "tutor_en": "Then sign and take it. Have a nice day.",
                "next_prompt": "Кол коюп, ыраазычылык билдириңиз.",
                "notes": ["Кол коюу", "Ыракмат"]
            }
        ]
    }
    ,
    "bank_account": {
        "title_ky": "Банкта эсеп ачуу",
        "context": "Osh bank branch, opening a student account.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Эсеп ачмакчысызбы? Паспортуңуз жана студенттик билетиңиз барбы?",
                "tutor_ru": "Здравствуйте! Хотите открыть счёт? У вас есть паспорт и студенческий билет?",
                "tutor_en": "Hello! Do you want to open an account? Do you have a passport and student ID?",
                "next_prompt": "Эсеп ачуу максатын айтып, документтерди көрсөтүңүз.",
                "notes": ["Эсеп: счёт", "Документ: паспорт"]
            },
            {
                "step": 2,
                "tutor_ky": "Жакшы. Айлык акы же стипендия алуу үчүн эсеп керекпи?",
                "tutor_ru": "Хорошо. Счёт нужен для зарплаты или стипендии?",
                "tutor_en": "Good. Do you need the account for salary or scholarship?",
                "next_prompt": "Стипендия үчүн экенин айтып, карта сураңыз.",
                "notes": ["Стипендия", "Карта"]
            },
            {
                "step": 3,
                "tutor_ky": "Карта 3 күндө даяр. Комиссия жок, паролду өзүңүз коюңуз.",
                "tutor_ru": "Карта будет готова за 3 дня. Комиссии нет, пароль придумайте сами.",
                "tutor_en": "The card will be ready in 3 days. No fee, set your own PIN.",
                "next_prompt": "Ыраазычылык билдирип, мөөнөттү тактаңыз.",
                "notes": ["Комиссия", "Пароль"]
            }
        ]
    },
    "clothes_market": {
        "title_ky": "Базардан кийим сатып алуу",
        "context": "Osh bazaar clothing section, buying a jacket.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Кош келиңиз! Куртка издеп жатасызбы? Кандай өлчөм керек?",
                "tutor_ru": "Добро пожаловать! Ищете куртку? Какой размер нужен?",
                "tutor_en": "Welcome! Looking for a jacket? What size do you need?",
                "next_prompt": "Өлчөмдү айтып, түсүн сураңыз.",
                "notes": ["Өлчөм: размер", "Куртка"]
            },
            {
                "step": 2,
                "tutor_ky": "Көк жана кара бар. Көгү 1800 сом, карасы 2000 сом.",
                "tutor_ru": "Есть синий и чёрный. Синий 1800 сомов, чёрный 2000 сомов.",
                "tutor_en": "Blue and black available. Blue is 1800 soms, black is 2000 soms.",
                "next_prompt": "Бааны салыштырып, арзанын сураңыз.",
                "notes": ["Түс: түс", "Баа: сом"]
            },
            {
                "step": 3,
                "tutor_ky": "Анда көкүн алыңыз. 1800 сом, жеңилдик жок.",
                "tutor_ru": "Тогда возьмите синий. 1800 сомов, скидки нет.",
                "tutor_en": "Then take the blue one. 1800 soms, no discount.",
                "next_prompt": "Ыраазычылык билдирип, сатып алууну аяктаңыз.",
                "notes": ["Жеңилдик: скидка", "Ыракмат"]
            }
        ]
    },
    "bus_route": {
        "title_ky": "Автобуста жол суроо",
        "context": "Osh city bus, asking route and stop.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Кайсы жакка барасыз? Бул автобус университетке барабы?",
                "tutor_ru": "Здравствуйте! Куда едете? Этот автобус идёт в университет?",
                "tutor_en": "Hello! Where are you going? Does this bus go to the university?",
                "next_prompt": "Университетке барарын айтып, токтотуучу жайды сураңыз.",
                "notes": ["Маршрут", "Токтотуучу жай"]
            },
            {
                "step": 2,
                "tutor_ky": "Ооба, 8-автобус. Аялдамага 5 мүнөт калды. Жол акысы 20 сом.",
                "tutor_ru": "Да, автобус №8. До остановки 5 минут. Проезд 20 сомов.",
                "tutor_en": "Yes, bus No. 8. 5 minutes to the stop. Fare is 20 soms.",
                "next_prompt": "Жол акысын төлөп, аялдамада эскертүүнү сураңыз.",
                "notes": ["Жол акысы", "Аялдама"]
            },
            {
                "step": 3,
                "tutor_ky": "Жакшы, аялдамада айтып коюйм. Ыракмат.",
                "tutor_ru": "Хорошо, скажу на остановке. Спасибо.",
                "tutor_en": "Alright, I will tell you at the stop. Thank you.",
                "next_prompt": "Ыраазычылык билдириңиз.",
                "notes": ["Ыракмат"]
            }
        ]
    },
    "phone_call": {
        "title_ky": "Телефон аркылуу жолугушуу белгилөө",
        "context": "Calling a classmate to arrange a meeting.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Алло, саламатсызбы! Ким менен сүйлөшүп жатам?",
                "tutor_ru": "Алло, здравствуйте! С кем я говорю?",
                "tutor_en": "Hello! Who am I speaking with?",
                "next_prompt": "Атыңызды айтып, китепканадагы жолугушууну сунуштаңыз.",
                "notes": ["Алло", "Сүйлөшүү"]
            },
            {
                "step": 2,
                "tutor_ky": "Тааныштым. Эртең саат 3тө китепканада жолугушалыбы?",
                "tutor_ru": "Понятно. Давай встретимся завтра в 3 в библиотеке?",
                "tutor_en": "Got it. Shall we meet tomorrow at 3 in the library?",
                "next_prompt": "Убакытты кабыл алып, тактаңыз.",
                "notes": ["Жолугушуу", "Саат 3"]
            },
            {
                "step": 3,
                "tutor_ky": "Мейли, кире бериште күтөйүн. Көрүшкөнчө.",
                "tutor_ru": "Хорошо, подожду у входа. До встречи.",
                "tutor_en": "Alright, I will wait at the entrance. See you.",
                "next_prompt": "Коштошуп, ыраазычылык билдириңиз.",
                "notes": ["Көрүшкөнчө", "Кирүү"]
            }
        ]
    },
    "weather_plans": {
        "title_ky": "Аба ырайы жана пландар",
        "context": "Small talk about weather and weekend plans.",
        "steps": [
            {
                "step": 1,
                "tutor_ky": "Саламатсызбы! Бүгүн аба ырайы кандай? Жамгыр жаайбы?",
                "tutor_ru": "Здравствуйте! Какая сегодня погода? Будет дождь?",
                "tutor_en": "Hello! How is the weather today? Will it rain?",
                "next_prompt": "Аба ырайын сүрөттөп, дем алыш планын айтыңыз.",
                "notes": ["Аба ырайы", "Жамгыр"]
            },
            {
                "step": 2,
                "tutor_ky": "Күн ачык, бирок шамалдуу. Дем алышта эмне кыласыз?",
                "tutor_ru": "Солнечно, но ветрено. Что делаете в выходные?",
                "tutor_en": "Sunny but windy. What are you doing on the weekend?",
                "next_prompt": "Планыңызды айтып, сунуш киргизиңиз.",
                "notes": ["Шамал", "Дем алыш"]
            },
            {
                "step": 3,
                "tutor_ky": "Сонун план! Тоого чыгуу үчүн жылуу кийим алыңыз.",
                "tutor_ru": "Отличный план! Возьмите тёплую одежду для гор.",
                "tutor_en": "Great plan! Take warm clothes for the mountains.",
                "next_prompt": "Кеңешке ыраазычылык билдириңиз.",
                "notes": ["Жылуу кийим", "Ыракмат"]
            }
        ]
    }
}
