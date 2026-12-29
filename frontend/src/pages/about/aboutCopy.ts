export type LangKey = 'ru' | 'kg' | 'en'

export interface ChapterDef {
  id: string
  num: string
  chrome: 'dark' | 'light'
  hIndex?: number
  title: Record<LangKey, string>
}

export const CHAPTERS: ChapterDef[] = [
  { id: 'ch-01', num: '01', chrome: 'dark', title: { ru: 'Платформа', kg: 'Платформа', en: 'Platform' } },
  { id: 'ch-02', num: '02', chrome: 'dark', title: { ru: 'Доступность', kg: 'Жеткиликтүүлүк', en: 'Accessibility' } },
  { id: 'ch-03', num: '03', chrome: 'light', title: { ru: '5 флагманов', kg: '5 флагман', en: '5 Flagships' } },
  { id: 'ch-04', num: '04', chrome: 'dark', hIndex: 0, title: { ru: 'Для кого', kg: 'Кимдер үчүн', en: 'Who It Serves' } },
  { id: 'ch-05', num: '05', chrome: 'dark', hIndex: 1, title: { ru: 'Технологии', kg: 'Технологиялар', en: 'Technology' } },
  { id: 'ch-06', num: '06', chrome: 'light', hIndex: 2, title: { ru: 'Сравнение', kg: 'Салыштыруу', en: 'Comparison' } },
  { id: 'ch-07', num: '07', chrome: 'dark', title: { ru: 'Начать', kg: 'Баштоо', en: 'Start Now' } },
]

export const STANDBY_SLIDES: { src: string; caption: Record<LangKey, string> }[] = [
  {
    src: '/about/hero_editorial_v2.webp',
    caption: {
      ru: 'Образование без границ — для каждого школьника и учителя Кыргызстана',
      kg: 'Чексиз билим — Кыргызстандын ар бир окуучусу жана мугалими үчүн',
      en: 'Borderless learning — for every student and teacher in Kyrgyzstan',
    },
  },
  {
    src: '/about/labs3d_live_v2.webp',
    caption: {
      ru: '10 интерактивных 3D-лабораторий прямо в окне браузера',
      kg: 'Браузердин ичиндеги 10 интерактивдүү 3D-лаборатория',
      en: '10 interactive 3D science laboratories directly in the browser',
    },
  },
  {
    src: '/about/courses_1000_v2.webp',
    caption: {
      ru: '1 000 уровней от A1 до C2 — Кыргызский, Английский и Python бесплатно',
      kg: 'A1ден C2ге чейин 1 000 деңгээл — Кыргыз тили, Англис тили жана Python акысыз',
      en: '1,000 progressive A1–C2 levels — Kyrgyz, English & Python completely free',
    },
  },
  {
    src: '/about/kundoluk_live_v2.webp',
    caption: {
      ru: 'Понятный Э-Күндөлүк — оценки в 1 клик, четверти и кабинет родителя',
      kg: 'Түшүнүктүү Э-Күндөлүк — 1 басуу менен баа, чейректер жана ата-эне кабинети',
      en: 'Clear E-Kundoluk — one-click grading, quarter marks & parent visibility',
    },
  },
  {
    src: '/about/games_live_v2.webp',
    caption: {
      ru: '16 живых игр для класса — Симулятор Президента, Кыргыз Монополия и Аркан тартыш',
      kg: 'Класс үчүн 16 жандуу оюн — Президент симулятору, Кыргыз Монополия жана Аркан тартыш',
      en: '16 live classroom games — President Simulator, Kyrgyz Monopoly & Tug of War',
    },
  },
]

export const COPY: Record<LangKey, {
  preloaderTag: string
  backToApp: string
  signIn: string
  heroEyebrow: string
  heroLine1: string
  heroLine2Em: string
  scrollWhisper: string
  ch02Eyebrow: string
  ch02Title1: string
  ch02TitleEm: string
  dialUnit: string
  dialSub: string
  kpi1Val: string; kpi1Lbl: string
  kpi2Val: string; kpi2Lbl: string
  kpi3Val: string; kpi3Lbl: string
  tracks: { title: string; tag: string; desc: string }[]
  portraitCap: string
  ch03Eyebrow: string
  ch03Title1: string
  ch03TitleEm: string
  ch03Lead: string
  openSection: string
  flagships: { roman: string; tag: string; url: string; title: string; desc: string; img: string; to: string }[]
  ch04Eyebrow: string
  ch04Title1: string
  ch04TitleEm: string
  ch04Tag: string
  roles: { badge: string; title: string; desc: string }[]
  ch04PhotoCap: string
  ch05Eyebrow: string
  ch05Title1: string
  ch05TitleEm: string
  ch05Tag: string
  ch05Gallery: { src: string; chip: string; cap: string }[]
  ch06Eyebrow: string
  ch06Title1: string
  ch06TitleEm: string
  ch06Tag: string
  pills: string[]
  compareCols: [string, string, string, string, string]
  compareRows: [string, string, string, string, string][]
  ch07Badge: string
  ch07Line1: string
  ch07Line2: string
  ch07Line3Em: string
  ch07Sub: string
  ctaMainAuth: string
  ctaMainGuest: string
  ctaBuilder: string
  ctaCourses: string
  backTop: string
  authorKicker: string
  authorName: string
  authorMeta: string
  authorBadges: string[]
  cursorPhoto: string
}> = {
  ru: {
    preloaderTag: 'EduPlatform · Образование без барьеров',
    backToApp: 'В платформу',
    signIn: 'Войти',
    heroEyebrow: 'Бесплатная образовательная экосистема Кыргызстана · 0 сом',
    heroLine1: 'Образование',
    heroLine2Em: 'без барьеров',
    scrollWhisper: 'Листайте вниз',
    ch02Eyebrow: '02 · Почему это создано',
    ch02Title1: 'Школа, курсы и 3D-лаборатория — ',
    ch02TitleEm: 'за 0 сом',
    dialUnit: 'открытый доступ',
    dialSub: 'вместо дорогих репетиторов',
    kpi1Val: '1 000', kpi1Lbl: 'уровней A1–C2',
    kpi2Val: '10', kpi2Lbl: '3D-лабораторий',
    kpi3Val: '16', kpi3Lbl: 'живых игр',
    tracks: [
      {
        title: 'Для детей без возможности ходить в школу',
        tag: 'Дома · 24/7 · Офлайн PWA',
        desc: 'Ребёнок из горного айыла или на домашнем обучении получает полноценные уроки с озвучкой, тестами, презентациями и доской прямо на обычном телефоне.',
      },
      {
        title: 'Вместо платных курсов и репетиторов',
        tag: 'Кыргызский · Английский · Python',
        desc: '1 000 пошаговых уровней от A1 до C2 с практикой речи, проверкой ошибок, песочницей кода и сертификатами — без подписки и скрытых платежей.',
      },
      {
        title: 'Лаборатории без дорогого оборудования',
        tag: 'Физика · Химия · Биология · ПК',
        desc: '10 реалистичных 3D-лабораторий и живой PostgreSQL 18 запускаются в обычном браузере — без мощного ПК и установки программ.',
      },
    ],
    portraitCap: 'Учиться на равных — в любом горном селе Кыргызстана, без дорогих курсов и репетиторов',
    ch03Eyebrow: '03 · Внутри платформы',
    ch03Title1: 'Пять флагманских ',
    ch03TitleEm: 'инструментов',
    ch03Lead: 'Всё, что обычно разбросано по шести платным сервисам, мы собрали в одну быструю платформу, которая работает даже при слабом интернете.',
    openSection: 'Открыть раздел',
    flagships: [
      {
        roman: 'I',
        tag: 'Уроки',
        url: 'eduplatform / lessons / stage',
        title: 'Единая сцена урока (Lesson Stage)',
        desc: 'Текст, презентация, видео, доска 2D/3D, Word-конспект и тест переключаются в нижнем доке одного окна без потери состояния и рисунков.',
        img: '/about/stage_live_v2.webp',
        to: '/subjects',
      },
      {
        roman: 'II',
        tag: 'A1 → C2',
        url: 'eduplatform / duo-courses',
        title: '1 000 уровней: Кыргызский, Английский, Python',
        desc: 'Постепенное обучение с теорией перед практикой, живой озвучкой, проверкой произношения, редактором кода и сертификатами прогресса.',
        img: '/about/courses_1000_v2.webp',
        to: '/duo-courses',
      },
      {
        roman: 'III',
        tag: '3D-Лабы',
        url: 'eduplatform / labs-3d',
        title: '10 интерактивных 3D-лабораторий',
        desc: 'Солнечная система, маятник, оптика, электрическая цепь, молекулы, атом, вулкан, клетка, строение дерева и сборка ПК прямо в окне браузера.',
        img: '/about/labs3d_live_v2.webp',
        to: '/labs-3d',
      },
      {
        roman: 'IV',
        tag: 'Журнал',
        url: 'eduplatform / kundoluk',
        title: 'Понятный Э-Күндөлүк и кабинет родителя',
        desc: 'Выставление оценок в 1 клик, автоматический расчёт четвертей, табель, домашние задания и спокойная видимость успеваемости для семьи.',
        img: '/about/kundoluk_live_v2.webp',
        to: '/kundoluk',
      },
      {
        roman: 'V',
        tag: 'Практика',
        url: 'eduplatform / games',
        title: '16 живых игр и SQL-лаборатория',
        desc: 'Симулятор Президента, Кыргыз Монополия, Мафия Live, Аркан тартыш и живой PostgreSQL 18 в браузере для вовлечения всего класса.',
        img: '/about/games_live_v2.webp',
        to: '/games',
      },
    ],
    ch04Eyebrow: '04 · Аудитория',
    ch04Title1: 'Одна система для ',
    ch04TitleEm: 'каждой роли',
    ch04Tag: 'Учитель · Ученик · Родитель · Школа',
    roles: [
      {
        badge: 'Учителю',
        title: 'Подготовка урока за 5 минут',
        desc: 'Конструктор уроков, редактор презентаций и Word с экспортом .docx, автопроверка тестов и понятный Э-Күндөлүк в одном кабинете.',
      },
      {
        badge: 'Ученику',
        title: 'Понятный рост каждый день',
        desc: 'Курсы на 1 000 уровней, 3D-опыты, живые игры, портфолио достижений и офлайн-кэш уроков для занятий без интернета.',
      },
      {
        badge: 'Родителю',
        title: 'Прозрачность без лишнего стресса',
        desc: 'Реальные оценки, посещаемость, выполненные домашние задания и прямые сообщения учителю в чистом мобильном интерфейсе.',
      },
      {
        badge: 'Школе и вузу',
        title: 'Готово к внедрению сегодня',
        desc: 'Три языка (KG / RU / EN), режим для слабовидящих и скринридеров, защита от списывания и собственный деплой без платных лицензий.',
      },
    ],
    ch04PhotoCap: 'Курсы от A1 до C2 с сертификатами и пошаговой практикой — бесплатно для каждого ученика',
    ch05Eyebrow: '05 · Инженерная база',
    ch05Title1: 'Технологии ',
    ch05TitleEm: 'без лишнего веса',
    ch05Tag: 'Работает на старых школьных ПК и смартфонах',
    ch05Gallery: [
      { src: '/about/pptx_live_v2.webp', chip: 'Редактор слайдов', cap: 'Встроенный редактор презентаций с градиентами, стикерами и экспортом .pptx' },
      { src: '/about/labs3d_hub_v2.webp', chip: '10 3D-лабораторий', cap: 'Интерактивные 3D-лаборатории по физике, химии, биологии и сборке ПК' },
      { src: '/about/sql_live_v2.webp', chip: 'PostgreSQL 18 WASM', cap: 'Настоящая база данных PostgreSQL 18 в браузере — без установки серверов' },
    ],
    ch06Eyebrow: '06 · Честное сравнение',
    ch06Title1: 'Шесть сервисов в ',
    ch06TitleEm: 'одном окне',
    ch06Tag: 'Без платных подписок для школ и семей',
    pills: ['Офлайн PWA в сёлах', 'Бесплатно для школ КР', 'KG · RU · EN', 'Режим доступности', 'Собственный сервер'],
    compareCols: ['Возможность', 'EduPlatform', 'Google Classroom', 'Kahoot', 'Репетиторы / Курсы'],
    compareRows: [
      ['Единый урок (слайды + доска + Word + тест)', 'Да, 1 окно', 'Только ссылки', '—', '—'],
      ['1 000 уровней (Кыргызский, Английский, Python)', 'Бесплатно', '—', '—', 'Платно каждый месяц'],
      ['10 интерактивных 3D-лабораторий в браузере', 'Встроено', '—', '—', 'Редко / дорого'],
      ['Э-Күндөлүк, четверти и кабинет родителя', 'По стандарту КР', '—', '—', '—'],
      ['Офлайн-режим и работа на слабом интернете', 'PWA-кэш', 'Частично', '—', '—'],
    ],
    ch07Badge: 'EduPlatform · Кыргызстан · 2026',
    ch07Line1: 'Знания,',
    ch07Line2: 'открытые',
    ch07Line3Em: 'каждому',
    ch07Sub: 'Чтобы ребёнок из любого айыла мог учиться на уровне лучших школ и курсов — бесплатно, на родном языке и с живой практикой.',
    ctaMainAuth: 'Перейти в платформу',
    ctaMainGuest: 'Войти или зарегистрироваться',
    ctaBuilder: 'Создать урок',
    ctaCourses: 'Курсы 1 000 уровней',
    backTop: 'В начало',
    authorKicker: 'Автор и разработчик',
    authorName: 'Инновационный колледж IT и бизнеса',
    authorMeta: 'Создано в Кыргызстане для школ, вузов и самостоятельного обучения детей, которым недоступны платные курсы и репетиторы.',
    authorBadges: ['KG · RU · EN', '10 3D-лаб', 'Офлайн PWA', '0 сом'],
    cursorPhoto: 'ФОТО ↗',
  },
  kg: {
    preloaderTag: 'EduPlatform · Тоскоолдуксуз билим берүү',
    backToApp: 'Платформага',
    signIn: 'Кирүү',
    heroEyebrow: 'Кыргызстандын акысыз билим берүү экосистемасы · 0 сом',
    heroLine1: 'Билим берүү',
    heroLine2Em: 'тоскоолдуксуз',
    scrollWhisper: 'Төмөн жылдырыңыз',
    ch02Eyebrow: '02 · Эмне үчүн жаралган',
    ch02Title1: 'Мектеп, курстар жана 3D-лаборатория — ',
    ch02TitleEm: '0 сом',
    dialUnit: 'ачык мүмкүнчүлүк',
    dialSub: 'кымбат репетитордун ордуна',
    kpi1Val: '1 000', kpi1Lbl: 'деңгээл A1–C2',
    kpi2Val: '10', kpi2Lbl: '3D-лаборатория',
    kpi3Val: '16', kpi3Lbl: 'жандуу оюн',
    tracks: [
      {
        title: 'Мектепке бара албаган балдар үчүн',
        tag: 'Үйдө · 24/7 · Офлайн PWA',
        desc: 'Алыскы айылдагы же үйдө окуган окуучу кадимки телефондон эле үн коштоосу, тесттери, слайддары жана тактасы бар толук сабактарды алат.',
      },
      {
        title: 'Акы төлөнүүчү курстар менен репетитордун ордуна',
        tag: 'Кыргыз тили · Англис тили · Python',
        desc: 'A1ден C2ге чейинки 1 000 кадамдык деңгээл: сүйлөө практикасы, каталарды талдоо, код редактору жана сертификаттар — жазылуусуз.',
      },
      {
        title: 'Кымбат жабдуусуз 3D-лабораториялар',
        tag: 'Физика · Химия · Биология · ПК',
        desc: '10 интерактивдүү 3D-лаборатория жана чыныгы PostgreSQL 18 эч нерсе орнотпостон эле кадимки браузерде иштейт.',
      },
    ],
    portraitCap: 'Кыргызстандын ар бир айылында кымбат курстарсыз тең билим алуу',
    ch03Eyebrow: '03 · Платформанын ичинде',
    ch03Title1: 'Беш негизги ',
    ch03TitleEm: 'курал',
    ch03Lead: 'Адатта алты акы төлөнүүчү сервиске бөлүнгөн мүмкүнчүлүктөрдүн баарын алсыз интернетте да тез иштеген бир платформага бириктирдик.',
    openSection: 'Бөлүмдү ачуу',
    flagships: [
      {
        roman: 'I',
        tag: 'Сабактар',
        url: 'eduplatform / lessons / stage',
        title: 'Бирдиктүү сабак сахнасы (Lesson Stage)',
        desc: 'Текст, презентация, видео, 2D/3D такта, Word конспекти жана тест бир терезенин төмөнкү панелинде жоготуусуз алмашат.',
        img: '/about/stage_live_v2.webp',
        to: '/subjects',
      },
      {
        roman: 'II',
        tag: 'A1 → C2',
        url: 'eduplatform / duo-courses',
        title: '1 000 деңгээл: Кыргыз тили, Англис тили, Python',
        desc: 'Практикадан мурда түшүнүктүү теория, үн коштоосу, сүйлөөнү текшерүү, код редактору жана жетишкендик сертификаттары.',
        img: '/about/courses_1000_v2.webp',
        to: '/duo-courses',
      },
      {
        roman: 'III',
        tag: '3D-Лабдар',
        url: 'eduplatform / labs-3d',
        title: '10 интерактивдүү 3D-лаборатория',
        desc: 'Күн системасы, маятник, оптика, электр чынжыры, молекулалар, атом, жанар тоо, клетка, дарактын түзүлүшү жана компьютер чогултуу.',
        img: '/about/labs3d_live_v2.webp',
        to: '/labs-3d',
      },
      {
        roman: 'IV',
        tag: 'Журнал',
        url: 'eduplatform / kundoluk',
        title: 'Түшүнүктүү Э-Күндөлүк жана ата-эне кабинети',
        desc: 'Бир басуу менен баа коюу, чейректерди автоматтык эсептөө, табель, үй тапшырмалары жана ата-энелер үчүн ачык көрүнүш.',
        img: '/about/kundoluk_live_v2.webp',
        to: '/kundoluk',
      },
      {
        roman: 'V',
        tag: 'Практика',
        url: 'eduplatform / games',
        title: '16 жандуу оюн жана SQL-лаборатория',
        desc: 'Президент симулятору, Кыргыз Монополия, Мафия Live, Аркан тартыш жана браузердеги чыныгы PostgreSQL 18.',
        img: '/about/games_live_v2.webp',
        to: '/games',
      },
    ],
    ch04Eyebrow: '04 · Колдонуучулар',
    ch04Title1: 'Ар бир роль үчүн ',
    ch04TitleEm: 'бир система',
    ch04Tag: 'Мугалим · Окуучу · Ата-эне · Мектеп',
    roles: [
      {
        badge: 'Мугалимге',
        title: '5 мүнөттө сабак даярдоо',
        desc: 'Сабак конструктору, презентация жана Word (.docx) редактору, тесттерди автотекшерүү жана түшүнүктүү Э-Күндөлүк бир кабинетте.',
      },
      {
        badge: 'Окуучуга',
        title: 'Күн сайын так өсүш',
        desc: '1 000 деңгээлдик курстар, 3D-тажрыйбалар, жандуу оюндар, портфолио жана интернетсиз окуу үчүн офлайн-кэш.',
      },
      {
        badge: 'Ата-энеге',
        title: 'Ашыкча стресссиз көзөмөл',
        desc: 'Чыныгы баалар, сабакка катышуу, аткарылган үй тапшырмалары жана мугалим менен түз байланыш.',
      },
      {
        badge: 'Мектепке жана ЖОЖго',
        title: 'Бүгүн эле ишке киргизүүгө даяр',
        desc: 'Үч тил (KG / RU / EN), начар көргөндөр үчүн режим, көчүрүүдөн коргоо жана акысыз өз серверинде иштөө.',
      },
    ],
    ch04PhotoCap: 'A1ден C2ге чейинки сертификатталган курстар — ар бир окуучуга акысыз',
    ch05Eyebrow: '05 · Инженердик негиз',
    ch05Title1: 'Жеңил жана тез ',
    ch05TitleEm: 'технологиялар',
    ch05Tag: 'Эски мектеп компьютерлеринде жана смартфондордо иштейт',
    ch05Gallery: [
      { src: '/about/pptx_live_v2.webp', chip: 'Слайд редактору', cap: 'Градиенттер, стикерлер жана .pptx экспорту бар презентация редактору' },
      { src: '/about/labs3d_hub_v2.webp', chip: '10 3D-лаборатория', cap: 'Физика, химия, биология жана ПК түзүлүшү боюнча 10 3D-лаборатория' },
      { src: '/about/sql_live_v2.webp', chip: 'PostgreSQL 18 WASM', cap: 'Сервер орнотпостон браузерде иштеген чыныгы PostgreSQL 18' },
    ],
    ch06Eyebrow: '06 · Ачык салыштыруу',
    ch06Title1: 'Алты сервис ',
    ch06TitleEm: 'бир терезеде',
    ch06Tag: 'Мектептер жана үй-бүлөлөр үчүн акысыз',
    pills: ['Айылдарда офлайн PWA', 'КР мектептерине акысыз', 'KG · RU · EN', 'Жеткиликтүүлүк режими', 'Өз сервери'],
    compareCols: ['Мүмкүнчүлүк', 'EduPlatform', 'Google Classroom', 'Kahoot', 'Репетитор / Курстар'],
    compareRows: [
      ['Бирдиктүү сабак (слайд + такта + Word + тест)', 'Ооба, 1 терезе', 'Шилтемелер гана', '—', '—'],
      ['1 000 деңгээл (Кыргыз, Англис, Python)', 'Акысыз', '—', '—', 'Ай сайын акы'],
      ['Браузердеги 10 интерактивдүү 3D-лаборатория', 'Орнотулган', '—', '—', 'Сейрек / кымбат'],
      ['Э-Күндөлүк, чейректер жана ата-эне кабинети', 'КР стандарты', '—', '—', '—'],
      ['Офлайн режим жана алсыз интернетте иштөө', 'PWA-кэш', 'Жарым-жартылай', '—', '—'],
    ],
    ch07Badge: 'EduPlatform · Кыргызстан · 2026',
    ch07Line1: 'Билим —',
    ch07Line2: 'ар бир балага',
    ch07Line3Em: 'жеткиликтүү',
    ch07Sub: 'Кайсы гана айылда болбосун бала эң мыкты мектептердин жана курстардын деңгээлинде акысыз билим алышы үчүн.',
    ctaMainAuth: 'Платформага өтүү',
    ctaMainGuest: 'Кирүү же катталуу',
    ctaBuilder: 'Сабак түзүү',
    ctaCourses: '1 000 деңгээл курстары',
    backTop: 'Башына',
    authorKicker: 'Автор жана иштеп чыгуучу',
    authorName: 'IT жана бизнес инновациялык колледжи',
    authorMeta: 'Кыргызстандагы мектептер, ЖОЖдор жана акылуу курстарга мүмкүнчүлүгү жок балдар үчүн жасалган.',
    authorBadges: ['KG · RU · EN', '10 3D-лаб', 'Офлайн PWA', '0 сом'],
    cursorPhoto: 'СҮРӨТ ↗',
  },
  en: {
    preloaderTag: 'EduPlatform · Education Without Barriers',
    backToApp: 'Back to App',
    signIn: 'Sign In',
    heroEyebrow: 'Free Open-Access Learning Ecosystem from Kyrgyzstan · 0 KGS',
    heroLine1: 'Education',
    heroLine2Em: 'without barriers',
    scrollWhisper: 'Scroll to explore',
    ch02Eyebrow: '02 · Why It Exists',
    ch02Title1: 'School, courses & 3D labs — ',
    ch02TitleEm: 'for 0 KGS',
    dialUnit: 'open access',
    dialSub: 'instead of costly tutors',
    kpi1Val: '1,000', kpi1Lbl: 'levels A1–C2',
    kpi2Val: '10', kpi2Lbl: '3D science labs',
    kpi3Val: '16', kpi3Lbl: 'live games',
    tracks: [
      {
        title: 'For children unable to attend school in person',
        tag: 'At Home · 24/7 · Offline PWA',
        desc: 'Students in remote mountain villages or home-bound learners get full interactive lessons with speech synthesis, quizzes, slides and a live board on any phone.',
      },
      {
        title: 'Replacing expensive courses and private tutors',
        tag: 'Kyrgyz · English · Python',
        desc: '1,000 progressive A1–C2 levels with speaking practice, real code execution and verified certificates — zero paywalls or subscriptions.',
      },
      {
        title: 'Hands-on labs without expensive equipment',
        tag: 'Physics · Chemistry · Biology · PC',
        desc: '10 interactive 3D laboratories and real PostgreSQL 18 run directly in the browser with zero setup.',
      },
    ],
    portraitCap: 'Equal learning opportunity in every mountain village — without expensive tutors',
    ch03Eyebrow: '03 · Inside the Platform',
    ch03Title1: 'Five flagship ',
    ch03TitleEm: 'modules',
    ch03Lead: 'Everything usually split across six paid tools is unified into one fast workspace built to stay responsive even on low-bandwidth connections.',
    openSection: 'Open module',
    flagships: [
      {
        roman: 'I',
        tag: 'Lessons',
        url: 'eduplatform / lessons / stage',
        title: 'Single-Window Lesson Stage',
        desc: 'Text, slides, video, 2D/3D whiteboard, Word notes and quizzes live in one bottom-dock stage with full Keep-Alive state preservation.',
        img: '/about/stage_live_v2.webp',
        to: '/subjects',
      },
      {
        roman: 'II',
        tag: 'A1 → C2',
        url: 'eduplatform / duo-courses',
        title: '1,000 Levels: Kyrgyz, English & Python',
        desc: 'Guided theory before practice, clear native audio, pronunciation checks, interactive Python challenges and level certificates.',
        img: '/about/courses_1000_v2.webp',
        to: '/duo-courses',
      },
      {
        roman: 'III',
        tag: '3D Labs',
        url: 'eduplatform / labs-3d',
        title: '10 Interactive 3D Laboratories',
        desc: 'Solar System, pendulum, optics, circuits, molecules, atom, volcano, living cell, tree anatomy and PC architecture right in the browser.',
        img: '/about/labs3d_live_v2.webp',
        to: '/labs-3d',
      },
      {
        roman: 'IV',
        tag: 'Journal',
        url: 'eduplatform / kundoluk',
        title: 'Clear E-Kundoluk & Parent Portal',
        desc: 'One-click grading, weighted averages, automated quarter marks, report cards, homework tracking and calm visibility for parents.',
        img: '/about/kundoluk_live_v2.webp',
        to: '/kundoluk',
      },
      {
        roman: 'V',
        tag: 'Practice',
        url: 'eduplatform / games',
        title: '16 Live Games & SQL Playground',
        desc: 'President Simulator, Kyrgyz Monopoly, Mafia Live, Tug of War and live in-browser PostgreSQL 18 for deep engagement.',
        img: '/about/games_live_v2.webp',
        to: '/games',
      },
    ],
    ch04Eyebrow: '04 · Built For Everyone',
    ch04Title1: 'One platform for ',
    ch04TitleEm: 'every role',
    ch04Tag: 'Teacher · Student · Parent · School',
    roles: [
      {
        badge: 'Teachers',
        title: 'Prep a full lesson in 5 minutes',
        desc: 'Lesson builder, PowerPoint & Word (.docx) editors, auto-graded quizzes and clear E-Kundoluk journal in one clean workspace.',
      },
      {
        badge: 'Students',
        title: 'Clear daily progress',
        desc: '1,000-level courses, 3D experiments, live games, achievement portfolio and offline PWA caching for studying without internet.',
      },
      {
        badge: 'Parents',
        title: 'Clarity without noise',
        desc: 'Live grades, attendance, homework completion and direct messaging with teachers in a mobile-first dashboard.',
      },
      {
        badge: 'Schools & Universities',
        title: 'Ready to deploy today',
        desc: 'Trilingual (KG / RU / EN), accessibility mode for screen readers & low vision, anti-cheat testing and self-hostable Docker stack.',
      },
    ],
    ch04PhotoCap: 'A1–C2 certified tracks with guided theory and practice — free for every learner',
    ch05Eyebrow: '05 · Engineering',
    ch05Title1: 'Lightweight ',
    ch05TitleEm: 'modern tech',
    ch05Tag: 'Runs smoothly on older school PCs and budget smartphones',
    ch05Gallery: [
      { src: '/about/pptx_live_v2.webp', chip: 'Slide Studio', cap: 'Built-in presentation editor with gradients, stickers and .pptx export' },
      { src: '/about/labs3d_hub_v2.webp', chip: '10 3D Labs', cap: 'Interactive 3D labs for physics, chemistry, biology and PC hardware' },
      { src: '/about/sql_live_v2.webp', chip: 'PostgreSQL 18 WASM', cap: 'Real PostgreSQL 18 running inside the browser — zero server setup' },
    ],
    ch06Eyebrow: '06 · Honest Comparison',
    ch06Title1: 'Six tools in ',
    ch06TitleEm: 'one window',
    ch06Tag: 'Zero recurring fees for schools and families',
    pills: ['Offline PWA in villages', 'Free for KG schools', 'KG · RU · EN', 'Accessibility Mode', 'Self-Hostable'],
    compareCols: ['Capability', 'EduPlatform', 'Google Classroom', 'Kahoot', 'Paid Tutors / Courses'],
    compareRows: [
      ['Unified lesson (slides + board + Word + quiz)', 'Yes, 1 window', 'External links only', '—', '—'],
      ['1,000 progressive levels (KG, EN, Python)', 'Free forever', '—', '—', 'Monthly fees'],
      ['10 interactive 3D browser laboratories', 'Built-in', '—', '—', 'Rare / costly'],
      ['E-Kundoluk journal, quarters & parent portal', 'KG standard', '—', '—', '—'],
      ['Offline PWA mode on weak internet', 'PWA cache', 'Partial', '—', '—'],
    ],
    ch07Badge: 'EduPlatform · Kyrgyzstan · 2026',
    ch07Line1: 'Knowledge,',
    ch07Line2: 'open to',
    ch07Line3Em: 'everyone',
    ch07Sub: 'So any child — in any village or city — can learn at the level of the best schools and tutors, free of charge and in their own language.',
    ctaMainAuth: 'Open Platform',
    ctaMainGuest: 'Sign In or Register',
    ctaBuilder: 'Create a Lesson',
    ctaCourses: '1,000-Level Courses',
    backTop: 'Back to top',
    authorKicker: 'Author & Developer',
    authorName: 'Innovative College of IT & Business',
    authorMeta: 'Built in Kyrgyzstan for schools, universities and self-learners who cannot afford paid courses or private tutors.',
    authorBadges: ['KG · RU · EN', '10 3D Labs', 'Offline PWA', '0 KGS'],
    cursorPhoto: 'VIEW ↗',
  },
}

