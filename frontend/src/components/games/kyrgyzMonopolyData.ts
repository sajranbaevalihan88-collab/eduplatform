// «КЫРГЫЗ МОНОПОЛИЯ» — 28 клеток (все 7 областей + Бишкек + Аэропорты + ГЭС), 18 карточек Шанс/Казна и 100% локализация RU / EN / KG

export type MonoLang = 'ru' | 'en' | 'kg'

export type ColorGroup =
  | 'brown'   // Баткенская обл.
  | 'sky'     // Таласская обл.
  | 'pink'    // Жалал-Абадская обл.
  | 'orange'  // Нарынская обл.
  | 'red'     // Ошская обл.
  | 'yellow'  // Чуйская обл.
  | 'emerald' // Иссык-Кульская обл.
  | 'indigo'  // Бишкек VIP

export type TileKind =
  | 'start'
  | 'property'
  | 'transport'
  | 'utility'
  | 'chance'
  | 'chest'
  | 'tax'
  | 'jail'
  | 'jailoo'
  | 'gotojail'

export interface TileDef {
  id: number
  kind: TileKind
  group?: ColorGroup
  icon: string
  price?: number
  houseCost?: number
  // [base, 1 yurt, 2 yurts, 3 yurts, 4 yurts, hotel]
  rents?: [number, number, number, number, number, number]
  taxAmount?: number
  name: Record<MonoLang, string>
  shortName: Record<MonoLang, string>
  region: Record<MonoLang, string>
  fact: Record<MonoLang, string>
}

export const GROUP_META: Record<ColorGroup, {
  bg: string
  border: string
  badge: string
  hex: string
  name: Record<MonoLang, string>
}> = {
  brown:   { bg: 'bg-amber-800',   border: 'border-amber-700',   badge: 'bg-amber-800/30 text-amber-200',     hex: '#92400e', name: { ru: 'Баткенская обл.',     en: 'Batken Region',     kg: 'Баткен облусу' } },
  sky:     { bg: 'bg-sky-500',     border: 'border-sky-400',     badge: 'bg-sky-500/25 text-sky-200',         hex: '#0ea5e9', name: { ru: 'Таласская обл.',      en: 'Talas Region',      kg: 'Талас облусу' } },
  pink:    { bg: 'bg-pink-500',    border: 'border-pink-400',    badge: 'bg-pink-500/25 text-pink-200',       hex: '#ec4899', name: { ru: 'Жалал-Абадская обл.', en: 'Jalal-Abad Region', kg: 'Жалал-Абад облусу' } },
  orange:  { bg: 'bg-orange-500',  border: 'border-orange-400',  badge: 'bg-orange-500/25 text-orange-200',   hex: '#f97316', name: { ru: 'Нарынская обл.',      en: 'Naryn Region',      kg: 'Нарын облусу' } },
  red:     { bg: 'bg-rose-600',    border: 'border-rose-500',    badge: 'bg-rose-500/25 text-rose-200',       hex: '#e11d48', name: { ru: 'Ошская обл.',         en: 'Osh Region',        kg: 'Ош облусу' } },
  yellow:  { bg: 'bg-amber-400',   border: 'border-amber-300',   badge: 'bg-amber-400/25 text-amber-200',     hex: '#f59e0b', name: { ru: 'Чуйская обл.',        en: 'Chuy Region',       kg: 'Чүй облусу' } },
  emerald: { bg: 'bg-emerald-500', border: 'border-emerald-400', badge: 'bg-emerald-500/25 text-emerald-200', hex: '#10b981', name: { ru: 'Иссык-Кульская обл.', en: 'Issyk-Kul Region',  kg: 'Ысык-Көл облусу' } },
  indigo:  { bg: 'bg-indigo-600',  border: 'border-indigo-400',  badge: 'bg-indigo-500/30 text-indigo-200',   hex: '#4f46e5', name: { ru: 'Бишкек VIP',          en: 'Bishkek VIP',       kg: 'Бишкек VIP' } },
}

// 28 клеток по часовой стрелке от нижнего правого угла (0 = СТАРТ)
export const BOARD_TILES: TileDef[] = [
  // ─── НИЖНЯЯ СТОРОНА (0..7: справа налево) ────────────────────────────────
  {
    id: 0, kind: 'start', icon: '🏁',
    name: { ru: 'СТАРТ · Ала-Тоо', en: 'START · Ala-Too', kg: 'БАШТОО · Ала-Тоо' },
    shortName: { ru: 'СТАРТ', en: 'START', kg: 'БАШТОО' },
    region: { ru: 'Сердце Кыргызстана', en: 'Heart of Kyrgyzstan', kg: 'Кыргызстандын жүрөгү' },
    fact: { ru: 'Получи +2 000 с за прохождение круга и +3 000 с за точную остановку!', en: 'Collect +2,000 сом passing Start and +3,000 сом landing right on it!', kg: 'Айлампа өткөндө +2 000 сом, так токтогондо +3 000 сом ал!' },
  },
  {
    id: 1, kind: 'property', group: 'brown', icon: '🍑',
    price: 600, houseCost: 400, rents: [50, 180, 450, 900, 1300, 1800],
    name: { ru: 'Баткен', en: 'Batken', kg: 'Баткен' },
    shortName: { ru: 'Баткен', en: 'Batken', kg: 'Баткен' },
    region: { ru: 'Баткенская область', en: 'Batken Region', kg: 'Баткен облусу' },
    fact: { ru: 'Солнечная столица сладкого баткенского абрикоса и горных перевалов.', en: 'Sunny capital of famous sweet Batken apricots and mountain passes.', kg: 'Таттуу өрүктүн жана бийик ашуулардын күнөстүү мекени.' },
  },
  {
    id: 2, kind: 'chance', icon: '🎲',
    name: { ru: 'Шанс · Шёлковый путь', en: 'Chance · Silk Road', kg: 'Мүмкүнчүлүк · Жибек Жолу' },
    shortName: { ru: 'Шанс', en: 'Chance', kg: 'Шанс' },
    region: { ru: 'Событие каравана', en: 'Caravan Event', kg: 'Кербен окуясы' },
    fact: { ru: 'Тяни карту Великого Шёлкового пути — от грантов до срочных перелётов!', en: 'Draw a Great Silk Road card — from startup grants to express flights!', kg: 'Улуу Жибек Жолунун картасын тарт — гранттан тез учууга чейин!' },
  },
  {
    id: 3, kind: 'property', group: 'brown', icon: '🌺',
    price: 700, houseCost: 400, rents: [60, 220, 520, 1000, 1450, 2000],
    name: { ru: 'Айгүл-Таш', en: 'Aigul-Tash', kg: 'Айгүл-Таш' },
    shortName: { ru: 'Айгүл-Таш', en: 'Aigul-Tash', kg: 'Айгүл-Таш' },
    region: { ru: 'Баткенская область', en: 'Batken Region', kg: 'Баткен облусу' },
    fact: { ru: 'Уникальная гора, где цветёт редчайший лунный цветок Айгуль.', en: 'Unique mountain where the rare endemic Aigul moonflower blooms.', kg: 'Сейрек кездешүүчү Айгүл гүлү өскөн уникалдуу тоо.' },
  },
  {
    id: 4, kind: 'transport', icon: '✈️',
    price: 2000,
    name: { ru: 'Аэропорт «Манас»', en: 'Manas Airport', kg: '«Манас» аэропорту' },
    shortName: { ru: 'Манас ✈', en: 'Manas ✈', kg: 'Манас ✈' },
    region: { ru: 'Главные воздушные ворота', en: 'Main Air Gateway', kg: 'Башкы аба дарбазасы' },
    fact: { ru: 'Аренда транспортных узлов: 300 с (1 узел), 750 с (2 узла), 1 600 с (все 3)!', en: 'Transport hub rent: 300 (1 hub), 750 (2 hubs), 1,600 сом (all 3)!', kg: 'Транспорт ижарасы: 300 (1), 750 (2), 1 600 сом (баары 3)!' },
  },
  {
    id: 5, kind: 'property', group: 'sky', icon: '🌾',
    price: 1000, houseCost: 500, rents: [80, 280, 680, 1300, 1800, 2400],
    name: { ru: 'Талас', en: 'Talas', kg: 'Талас' },
    shortName: { ru: 'Талас', en: 'Talas', kg: 'Талас' },
    region: { ru: 'Таласская область', en: 'Talas Region', kg: 'Талас облусу' },
    fact: { ru: 'Живописная долина — родина эпоса Манас и богатых урожаев фасоли.', en: 'Scenic valley — homeland of the Epic of Manas and fertile farms.', kg: 'Манас эпосунун мекени жана берекелүү Талас өрөөнү.' },
  },
  {
    id: 6, kind: 'property', group: 'sky', icon: '🏛️',
    price: 1200, houseCost: 500, rents: [100, 340, 800, 1500, 2100, 2700],
    name: { ru: 'Манас Ордо', en: 'Manas Ordo', kg: 'Манас Ордо' },
    shortName: { ru: 'Манас Ордо', en: 'Manas Ordo', kg: 'Манас Ордо' },
    region: { ru: 'Таласская область', en: 'Talas Region', kg: 'Талас облусу' },
    fact: { ru: 'Исторический комплекс с кумбезом Манаса и музеем кочевой культуры.', en: 'Historic complex featuring Manas Mausoleum and nomadic heritage museum.', kg: 'Манас күмбөзү жана көчмөн маданиятынын тарыхый комплекси.' },
  },
  // ─── УГОЛ 7: ПЕРЕВАЛ ТӨӨ-АШУУ (В гостях / Затор) ─────────────────────────
  {
    id: 7, kind: 'jail', icon: '🚧',
    name: { ru: 'Перевал Төө-Ашуу', en: 'Too-Ashuu Pass', kg: 'Төө-Ашуу ашуусу' },
    shortName: { ru: 'Төө-Ашуу', en: 'Too-Ashuu', kg: 'Төө-Ашуу' },
    region: { ru: 'Высота 3 180 м', en: 'Altitude 3,180 m', kg: 'Бийиктиги 3 180 м' },
    fact: { ru: 'Проездом — бесплатно. При снежном заносе жди 2 хода, выкинь дубль или заплати 500 с!', en: 'Just visiting is free. If snowed in: wait 2 turns, roll doubles, or pay 500 сом!', kg: 'Өтүп бара жатсаң бекер. Кар көчкүдө 2 жүрүш күт, дубль ташта же 500 сом төлө!' },
  },
  // ─── ЛЕВАЯ СТОРОНА (8..13: снизу вверх) ──────────────────────────────────
  {
    id: 8, kind: 'property', group: 'pink', icon: '♨️',
    price: 1400, houseCost: 700, rents: [120, 420, 960, 1750, 2400, 3100],
    name: { ru: 'Жалал-Абад', en: 'Jalal-Abad', kg: 'Жалал-Абад' },
    shortName: { ru: 'Жалал-Абад', en: 'Jalal-Abad', kg: 'Жалал-Абад' },
    region: { ru: 'Жалал-Абадская область', en: 'Jalal-Abad Region', kg: 'Жалал-Абад облусу' },
    fact: { ru: 'Знаменитые целебные минеральные источники у подножия горы Аюб-Тоо.', en: 'Famous healing mineral springs at the foot of Ayub-Too mountain.', kg: 'Аюб-Тоонун этегиндеги дарылык минералдык булактар.' },
  },
  {
    id: 9, kind: 'utility', icon: '⚡',
    price: 1500,
    name: { ru: 'Токтогульская ГЭС', en: 'Toktogul HPP', kg: 'Токтогул ГЭСи' },
    shortName: { ru: 'Токтогул ⚡', en: 'Toktogul ⚡', kg: 'Токтогул ⚡' },
    region: { ru: 'Энергетика страны', en: 'National Hydropower', kg: 'Өлкө энергетикасы' },
    fact: { ru: 'Аренда = сумма кубиков × 50 с (или × 130 с, если владеешь обеими ГЭС!).', en: 'Rent = dice sum × 50 сом (or × 130 сом if you own both power plants!).', kg: 'Ижара = кубик суммасы × 50 сом (эки ГЭСке тең ээ болсоң × 130 сом!).' },
  },
  {
    id: 10, kind: 'property', group: 'pink', icon: '🌰',
    price: 1600, houseCost: 700, rents: [140, 480, 1100, 1950, 2650, 3400],
    name: { ru: 'Арсланбоб', en: 'Arslanbob', kg: 'Арстанбап' },
    shortName: { ru: 'Арсланбоб', en: 'Arslanbob', kg: 'Арстанбап' },
    region: { ru: 'Жалал-Абадская область', en: 'Jalal-Abad Region', kg: 'Жалал-Абад облусу' },
    fact: { ru: 'Крупнейший на планете реликтовый ореховый лес и живописные водопады.', en: 'The largest natural walnut forest on Earth and dramatic waterfalls.', kg: 'Дүйнөдөгү эң ири жаңгак токою жана кооз шаркыратмалар.' },
  },
  {
    id: 11, kind: 'transport', icon: '🛫',
    price: 2000,
    name: { ru: 'Аэропорт «Ош»', en: 'Osh Airport', kg: '«Ош» аэропорту' },
    shortName: { ru: 'Ош 🛫', en: 'Osh 🛫', kg: 'Ош 🛫' },
    region: { ru: 'Южные воздушные ворота', en: 'Southern Air Hub', kg: 'Түштүк аба дарбазасы' },
    fact: { ru: 'Аренда транспортных узлов: 300 с (1 узел), 750 с (2 узла), 1 600 с (все 3)!', en: 'Transport hub rent: 300 (1 hub), 750 (2 hubs), 1,600 сом (all 3)!', kg: 'Транспорт ижарасы: 300 (1), 750 (2), 1 600 сом (баары 3)!' },
  },
  {
    id: 12, kind: 'property', group: 'orange', icon: '🏔️',
    price: 1800, houseCost: 900, rents: [160, 560, 1250, 2200, 2950, 3800],
    name: { ru: 'Нарын', en: 'Naryn', kg: 'Нарын' },
    shortName: { ru: 'Нарын', en: 'Naryn', kg: 'Нарын' },
    region: { ru: 'Нарынская область', en: 'Naryn Region', kg: 'Нарын облусу' },
    fact: { ru: 'Сердце Тянь-Шаня, край чистейших рек, Таш-Рабата и кочевых традиций.', en: 'Heart of Tian Shan, home to crystal rivers, Tash-Rabat, and nomads.', kg: 'Теңир-Тоонун жүрөгү, Таш-Рабаттын жана көчмөн салтынын жери.' },
  },
  {
    id: 13, kind: 'property', group: 'orange', icon: '🐎',
    price: 2000, houseCost: 900, rents: [180, 620, 1400, 2450, 3250, 4100],
    name: { ru: 'Сон-Көл', en: 'Son-Kul Lake', kg: 'Соң-Көл' },
    shortName: { ru: 'Сон-Көл', en: 'Son-Kul', kg: 'Соң-Көл' },
    region: { ru: 'Нарынская область', en: 'Naryn Region', kg: 'Нарын облусу' },
    fact: { ru: 'Высокогорное озеро на 3 016 м с бескрайними летними пастбищами и юртами.', en: 'Alpine lake at 3,016 m ringed by endless summer pastures and yurts.', kg: '3 016 м бийиктиктеги жайлоолор жана боз үйлөр курчаган көл.' },
  },
  // ─── УГОЛ 14: ЖАЙЛОО (Бесплатный отдых + Касса налогов) ──────────────────
  {
    id: 14, kind: 'jailoo', icon: '⛺',
    name: { ru: 'Жайлоо · Отдых', en: 'Jailoo · Rest', kg: 'Жайлоо · Эс алуу' },
    shortName: { ru: 'Жайлоо', en: 'Jailoo', kg: 'Жайлоо' },
    region: { ru: 'Касса налогов и кумыс!', en: 'Tax Jackpot & Kymyz!', kg: 'Салык кассасы жана кымыз!' },
    fact: { ru: 'Остановился на Жайлоо — забирай всю кассу налогов (минимум +500 с)!', en: 'Land on Jailoo and claim the entire accumulated tax pot (min +500 сом)!', kg: 'Жайлоого токтосоң — топтолгон бүт салык кассасын аласың (мин. +500 сом)!' },
  },
  // ─── ВЕРХНЯЯ СТОРОНА (15..20: слева направо) ─────────────────────────────
  {
    id: 15, kind: 'property', group: 'red', icon: '🕌',
    price: 2200, houseCost: 1100, rents: [200, 700, 1550, 2700, 3600, 4500],
    name: { ru: 'Ош · Сулайман-Тоо', en: 'Osh · Sulaiman-Too', kg: 'Ош · Сулайман-Тоо' },
    shortName: { ru: 'Ош', en: 'Osh', kg: 'Ош' },
    region: { ru: 'Ошская область', en: 'Osh Region', kg: 'Ош облусу' },
    fact: { ru: 'Город с 3 000-летней историей и священной горой ЮНЕСКО в самом центре.', en: '3,000-year-old southern capital with its sacred UNESCO mountain.', kg: '3 000 жылдык тарыхы жана ЮНЕСКО мурасы Сулайман-Тоосу бар шаар.' },
  },
  {
    id: 16, kind: 'chest', icon: '🎁',
    name: { ru: 'Казна · Нооруз', en: 'Treasury · Nooruz', kg: 'Казына · Нооруз' },
    shortName: { ru: 'Казна', en: 'Treasury', kg: 'Казына' },
    region: { ru: 'Народный сундук', en: 'Community Chest', kg: 'Элдик сандык' },
    fact: { ru: 'Открой сундук Нооруза — бонусы, тои, стипендии или неожиданные расходы!', en: 'Open the Nooruz chest — bonuses, feasts, prizes, or surprise bills!', kg: 'Нооруз сандыгын ач — сыйлыктар, тойлор же күтүлбөгөн чыгымдар!' },
  },
  {
    id: 17, kind: 'property', group: 'red', icon: '🗼',
    price: 2400, houseCost: 1100, rents: [220, 760, 1700, 2900, 3850, 4800],
    name: { ru: 'Узген', en: 'Uzgen', kg: 'Өзгөн' },
    shortName: { ru: 'Узген', en: 'Uzgen', kg: 'Өзгөн' },
    region: { ru: 'Ошская область', en: 'Osh Region', kg: 'Ош облусу' },
    fact: { ru: 'Древний минарет XI века и легендарный узгенский рис для лучшего плова.', en: '11th-century minaret and legendary Uzgen rice for the finest plov.', kg: 'XI кылымдын мунарасы жана дүйнөгө таанымал Өзгөн күрүчү.' },
  },
  {
    id: 18, kind: 'transport', icon: '🚂',
    price: 2000,
    name: { ru: 'Вокзал Бишкек-2', en: 'Bishkek-2 Station', kg: 'Бишкек-2 бекети' },
    shortName: { ru: 'Бишкек-2 🚂', en: 'Station 🚂', kg: 'Бекет 🚂' },
    region: { ru: 'Железнодорожный узел', en: 'Central Rail Hub', kg: 'Темир жол түйүнү' },
    fact: { ru: 'Аренда транспортных узлов: 300 с (1 узел), 750 с (2 узла), 1 600 с (все 3)!', en: 'Transport hub rent: 300 (1 hub), 750 (2 hubs), 1,600 сом (all 3)!', kg: 'Транспорт ижарасы: 300 (1), 750 (2), 1 600 сом (баары 3)!' },
  },
  {
    id: 19, kind: 'property', group: 'yellow', icon: '🏯',
    price: 2600, houseCost: 1300, rents: [240, 840, 1850, 3150, 4200, 5200],
    name: { ru: 'Башня Бурана', en: 'Burana Tower', kg: 'Бурана мунарасы' },
    shortName: { ru: 'Бурана', en: 'Burana', kg: 'Бурана' },
    region: { ru: 'Чуйская область', en: 'Chuy Region', kg: 'Чүй облусу' },
    fact: { ru: 'Памятник древнего города Баласагун и сад каменных балбалов.', en: 'Monument of ancient Balasagun city and the field of stone balbals.', kg: 'Байыркы Баласагын шаарынын эстелиги жана балбал таштар.' },
  },
  {
    id: 20, kind: 'property', group: 'yellow', icon: '🌲',
    price: 2800, houseCost: 1300, rents: [260, 920, 2000, 3400, 4500, 5600],
    name: { ru: 'Ала-Арча', en: 'Ala-Archa Gorge', kg: 'Ала-Арча' },
    shortName: { ru: 'Ала-Арча', en: 'Ala-Archa', kg: 'Ала-Арча' },
    region: { ru: 'Чуйская область', en: 'Chuy Region', kg: 'Чүй облусу' },
    fact: { ru: 'Национальный природный парк с ледниками в 40 минутах от Бишкека.', en: 'Alpine national park with glaciers just 40 minutes from Bishkek.', kg: 'Бишкектен 40 мүнөт алыстыктагы мөңгүлүү улуттук жаратылыш паркы.' },
  },
  // ─── УГОЛ 21: СНЕЖНЫЙ ЗАНОС -> НА ПЕРЕВАЛ ТӨӨ-АШУУ ───────────────────────
  {
    id: 21, kind: 'gotojail', icon: '❄️',
    name: { ru: 'Снежный занос!', en: 'Snowstorm!', kg: 'Кар көчкү!' },
    shortName: { ru: 'Занос ❄️', en: 'Storm ❄️', kg: 'Көчкү ❄️' },
    region: { ru: 'Перекрытие трассы', en: 'Road Closure', kg: 'Жол жабылды' },
    fact: { ru: 'Трассу замело! Немедленно отправляйся на Перевал Төө-Ашуу (клетка 7).', en: 'Highway blocked! Go straight to Too-Ashuu Pass (tile 7) without passing Start.', kg: 'Жолду кар басты! Дароо Төө-Ашуу ашуусуна (7-клетка) бар.' },
  },
  // ─── ПРАВАЯ СТОРОНА (22..27: сверху вниз — ТОП локации!) ─────────────────
  {
    id: 22, kind: 'property', group: 'emerald', icon: '⛷️',
    price: 3000, houseCost: 1500, rents: [300, 1050, 2250, 3800, 5000, 6200],
    name: { ru: 'Каракол', en: 'Karakol', kg: 'Каракол' },
    shortName: { ru: 'Каракол', en: 'Karakol', kg: 'Каракол' },
    region: { ru: 'Иссык-Кульская область', en: 'Issyk-Kul Region', kg: 'Ысык-Көл облусу' },
    fact: { ru: 'Лучшая горнолыжная база Центральной Азии и знаменитое блюдо ашлянфу.', en: 'Central Asia’s premier ski resort and home of legendary ashlan-fu.', kg: 'Борбор Азиядагы эң мыкты лыжа базасы жана атактуу ашлямфу.' },
  },
  {
    id: 23, kind: 'property', group: 'emerald', icon: '🏖️',
    price: 3200, houseCost: 1500, rents: [340, 1150, 2450, 4100, 5400, 6600],
    name: { ru: 'Чолпон-Ата', en: 'Cholpon-Ata', kg: 'Чолпон-Ата' },
    shortName: { ru: 'Чолпон-Ата', en: 'Cholpon-Ata', kg: 'Чолпон-Ата' },
    region: { ru: 'Иссык-Кульская область', en: 'Issyk-Kul Region', kg: 'Ысык-Көл облусу' },
    fact: { ru: 'Курортная жемчужина Иссык-Куля, петроглифы и ипподром Игр кочевников.', en: 'Resort pearl of Issyk-Kul, ancient petroglyphs, and Nomad Games arena.', kg: 'Ысык-Көлдүн курорттук бермети жана Көчмөндөр оюндарынын ат майданы.' },
  },
  {
    id: 24, kind: 'utility', icon: '💧',
    price: 1500,
    name: { ru: 'Камбар-Ата ГЭС', en: 'Kambar-Ata HPP', kg: 'Камбар-Ата ГЭСи' },
    shortName: { ru: 'Камбар-Ата 💧', en: 'Kambar-Ata 💧', kg: 'Камбар-Ата 💧' },
    region: { ru: 'Энергетика страны', en: 'National Hydropower', kg: 'Өлкө энергетикасы' },
    fact: { ru: 'Аренда = сумма кубиков × 50 с (или × 130 с, если владеешь обеими ГЭС!).', en: 'Rent = dice sum × 50 сом (or × 130 сом if you own both power plants!).', kg: 'Ижара = кубик суммасы × 50 сом (эки ГЭСке тең ээ болсоң × 130 сом!).' },
  },
  {
    id: 25, kind: 'tax', icon: '🧾',
    taxAmount: 1000,
    name: { ru: 'Налоговая служба', en: 'Tax Service', kg: 'Салык кызматы' },
    shortName: { ru: 'Налог -1к', en: 'Tax -1k', kg: 'Салык -1к' },
    region: { ru: 'Взнос в кассу Жайлоо', en: 'Paid to Jailoo Pot', kg: 'Жайлоо кассасына' },
    fact: { ru: 'Оплати налог 1 000 с — деньги пополнят джекпот на клетке Жайлоо!', en: 'Pay 1,000 сом tax — the money goes straight into the Jailoo jackpot!', kg: '1 000 сом салык төлө — акча Жайлоо джекпотуна кошулат!' },
  },
  {
    id: 26, kind: 'property', group: 'indigo', icon: '🛍️',
    price: 3600, houseCost: 1800, rents: [420, 1400, 2900, 4800, 6200, 7600],
    name: { ru: 'Дордой · Хаб', en: 'Dordoi Trade Hub', kg: 'Дордой · Борбор' },
    shortName: { ru: 'Дордой', en: 'Dordoi', kg: 'Дордой' },
    region: { ru: 'Бишкек VIP', en: 'Bishkek VIP', kg: 'Бишкек VIP' },
    fact: { ru: 'Крупнейший торговый хаб Центральной Азии — мощный поток дохода!', en: 'Central Asia’s largest trade hub — massive rent income!', kg: 'Борбор Азиядагы эң ири соода борбору — жогорку киреше!' },
  },
  {
    id: 27, kind: 'property', group: 'indigo', icon: '🌆',
    price: 4200, houseCost: 2000, rents: [500, 1650, 3400, 5500, 7200, 9000],
    name: { ru: 'Бишкек · Центр', en: 'Bishkek · Center', kg: 'Бишкек · Борбор' },
    shortName: { ru: 'Бишкек VIP', en: 'Bishkek VIP', kg: 'Бишкек VIP' },
    region: { ru: 'Бишкек VIP', en: 'Bishkek VIP', kg: 'Бишкек VIP' },
    fact: { ru: 'Элитный центр столицы, Парк Высоких Технологий и главная площадь страны!', en: 'Elite capital center, High-Tech Park, and the country’s grand square!', kg: 'Борбор калаанын элиталык бөлүгү жана Жогорку Технологиялар Паркы!' },
  },
]

// ─── КАРТОЧКИ «ШАНС · ШЁЛКОВЫЙ ПУТЬ» И «КАЗНА · НООРУЗ» ────────────────────
export type CardEffect =
  | { type: 'money'; delta: number }
  | { type: 'move'; target: number; collectStart?: boolean }
  | { type: 'move_rel'; steps: number }
  | { type: 'jail' }
  | { type: 'jail_free' }
  | { type: 'from_all'; amount: number }
  | { type: 'to_all'; amount: number }
  | { type: 'repairs'; perYurt: number; perHotel: number }

export interface EventCard {
  id: string
  deck: 'chance' | 'chest'
  icon: string
  effect: CardEffect
  title: Record<MonoLang, string>
  desc: Record<MonoLang, string>
}

export const EVENT_CARDS: EventCard[] = [
  // ШАНС (9 карт)
  {
    id: 'c_htp_grant', deck: 'chance', icon: '💻', effect: { type: 'money', delta: 1500 },
    title: { ru: 'Грант Парка Высоких Технологий', en: 'High-Tech Park Grant', kg: 'Жогорку Технологиялар Паркынын гранты' },
    desc: { ru: 'Твой IT-проект победил на хакатоне в Бишкеке! Получи +1 500 с.', en: 'Your IT startup won the Bishkek hackathon! Collect +1,500 сом.', kg: 'Сенин IT-долбооруң Бишкектеги хакатондо утту! +1 500 сом ал.' },
  },
  {
    id: 'c_manas_flight', deck: 'chance', icon: '✈️', effect: { type: 'move', target: 4, collectStart: true },
    title: { ru: 'Срочный рейс в «Манас»', en: 'Express Flight to Manas', kg: '«Манаска» тез рейс' },
    desc: { ru: 'Отправляйся в Аэропорт «Манас». Если пройдёшь Старт — получи +2 000 с!', en: 'Fly straight to Manas Airport. Collect +2,000 сом if you pass Start!', kg: '«Манас» аэропортуна уч. Баштоодон өтсөң +2 000 сом ал!' },
  },
  {
    id: 'c_issyk_festival', deck: 'chance', icon: '🏖️', effect: { type: 'move', target: 23, collectStart: true },
    title: { ru: 'Фестиваль «Оймо» на Иссык-Куле', en: 'Oimo Festival at Issyk-Kul', kg: 'Ысык-Көлдөгү «Оймо» фестивалы' },
    desc: { ru: 'Переместись в солнечную Чолпон-Ату (клетка 23)!', en: 'Travel straight to sunny Cholpon-Ata (tile 23)!', kg: 'Күнөстүү Чолпон-Атага (23-клетка) бар!' },
  },
  {
    id: 'c_free_pass', deck: 'chance', icon: '🪪', effect: { type: 'jail_free' },
    title: { ru: 'Пропуск «Свободный перевал»', en: 'Free Pass Voucher', kg: '«Эркин ашуу» өткөрмөсү' },
    desc: { ru: 'Сохрани эту карту — она бесплатно выведет тебя из затора на Төө-Ашуу!', en: 'Keep this card to leave Too-Ashuu Pass snowstorm for free!', kg: 'Бул картаны сактап кой — Төө-Ашуудагы тыгындан бекер чыгарат!' },
  },
  {
    id: 'c_nomad_games', deck: 'chance', icon: '🏹', effect: { type: 'from_all', amount: 350 },
    title: { ru: 'Всемирные игры кочевников!', en: 'World Nomad Games!', kg: 'Дүйнөлүк көчмөндөр оюндары!' },
    desc: { ru: 'Ты организовал главную арену! Каждый соперник платит тебе по 350 с.', en: 'You hosted the main arena! Every rival pays you 350 сом.', kg: 'Башкы аренаны сен уюштурдуң! Ар бир атаандаш сага 350 сом төлөйт.' },
  },
  {
    id: 'c_osh_traffic', deck: 'chance', icon: '🚌', effect: { type: 'move_rel', steps: -3 },
    title: { ru: 'Пробка у Ошского базара', en: 'Osh Bazaar Traffic Jam', kg: 'Ош базарындагы тыгын' },
    desc: { ru: 'Пришлось объезжать перекрёсток — отступи на 3 клетки назад!', en: 'Had to detour around the bazaar — move back 3 spaces!', kg: 'Айланып өтүүгө туура келди — 3 клетка артка жыл!' },
  },
  {
    id: 'c_storm_jail', deck: 'chance', icon: '❄️', effect: { type: 'jail' },
    title: { ru: 'Метель в горах', en: 'Mountain Blizzard', kg: 'Тоодогу бороон' },
    desc: { ru: 'Срочное перекрытие трассы — отправляйся на Перевал Төө-Ашуу!', en: 'Sudden mountain blizzard — go straight to Too-Ashuu Pass!', kg: 'Тоодо бороон башталды — дароо Төө-Ашуу ашуусуна бар!' },
  },
  {
    id: 'c_road_repairs', deck: 'chance', icon: '🛠️', effect: { type: 'repairs', perYurt: 250, perHotel: 800 },
    title: { ru: 'Подготовка к турсезону', en: 'Tourist Season Prep', kg: 'Туристтик сезонго даярдык' },
    desc: { ru: 'Обнови свои объекты: заплати 250 с за каждую юрту и 800 с за каждый отель.', en: 'Upgrade your resorts: pay 250 сом per yurt and 800 сом per hotel.', kg: 'Объекттериңди жаңырт: ар бир боз үй үчүн 250 сом, отель үчүн 800 сом төлө.' },
  },
  {
    id: 'c_bishkek_vip', deck: 'chance', icon: '🌆', effect: { type: 'move', target: 27, collectStart: true },
    title: { ru: 'Деловой саммит в Бишкеке', en: 'Bishkek Business Summit', kg: 'Бишкектеги бизнес саммит' },
    desc: { ru: 'Срочный визит в Бишкек · Центр (клетка 27)!', en: 'VIP invitation straight to Bishkek · Center (tile 27)!', kg: 'Түз эле Бишкек · Борборго (27-клетка) бар!' },
  },

  // КАЗНА · НООРУЗ (9 карт)
  {
    id: 'k_sumolok', deck: 'chest', icon: '🍲', effect: { type: 'money', delta: 1200 },
    title: { ru: 'Ярмарка Нооруз и Сүмөлөк', en: 'Nooruz & Sumolok Fair', kg: 'Нооруз жана Сүмөлөк жарманкеси' },
    desc: { ru: 'Твой праздничный павильон собрал аншлаг! Получи +1 200 с.', en: 'Your festive pavilion sold out! Collect +1,200 сом.', kg: 'Сенин майрамдык павильонуң чоң киреше алып келди! +1 200 сом ал.' },
  },
  {
    id: 'k_apricot', deck: 'chest', icon: '🍑', effect: { type: 'money', delta: 900 },
    title: { ru: 'Экспорт баткенских абрикосов', en: 'Batken Apricot Export', kg: 'Баткен өрүгүн экспорттоо' },
    desc: { ru: 'Удачный контракт на поставку сухофруктов: +900 с в кассу!', en: 'Great export deal for organic apricots: +900 сом!', kg: 'Кургатылган өрүк сатуудан ийгиликтүү келишим: +900 сом!' },
  },
  {
    id: 'k_toi', deck: 'chest', icon: '🎉', effect: { type: 'to_all', amount: 200 },
    title: { ru: 'Гостеприимный Той!', en: 'Generous Kyrgyz Feast!', kg: 'Меймандос Той!' },
    desc: { ru: 'Ты устроил большой той! Подари каждому сопернику по 200 с.', en: 'You threw a generous feast! Gift 200 сом to every player.', kg: 'Сен чоң той бердиң! Ар бир оюнчуга 200 сомдон белек кыл.' },
  },
  {
    id: 'k_goto_start', deck: 'chest', icon: '🏁', effect: { type: 'move', target: 0, collectStart: true },
    title: { ru: 'Прямиком на площадь Ала-Тоо!', en: 'Straight to Ala-Too Square!', kg: 'Түз Ала-Тоо аянтына!' },
    desc: { ru: 'Переместись на СТАРТ и забери премию +3 000 с!', en: 'Advance to START and collect the +3,000 сом landing bonus!', kg: 'БАШТООго барып +3 000 сом сыйлык ал!' },
  },
  {
    id: 'k_walnut', deck: 'chest', icon: '🌰', effect: { type: 'money', delta: 800 },
    title: { ru: 'Урожай орехов в Арсланбобе', en: 'Arslanbob Walnut Harvest', kg: 'Арстанбаптын жаңгак түшүмү' },
    desc: { ru: 'Рекордный сбор горных орехов принёс +800 с!', en: 'Record walnut harvest earned you +800 сом!', kg: 'Тоо жаңгагынын рекорддук түшүмү +800 сом алып келди!' },
  },
  {
    id: 'k_eco_fee', deck: 'chest', icon: '🌿', effect: { type: 'money', delta: -600 },
    title: { ru: 'Эко-взнос в защиту барсов', en: 'Snow Leopard Eco Fund', kg: 'Ак илбирсти коргоо фонду' },
    desc: { ru: 'Благородный вклад в фонд Ак Илбирс: -600 с (идёт в кассу Жайлоо).', en: 'Donation to Snow Leopard conservation: -600 сом (added to Jailoo pot).', kg: 'Ак илбирс фондуна салым: -600 сом (Жайлоо кассасына кетет).' },
  },
  {
    id: 'k_olympiad', deck: 'chest', icon: '🏅', effect: { type: 'money', delta: 1000 },
    title: { ru: 'Победа на олимпиаде EduPlatform', en: 'EduPlatform Olympiad Winner', kg: 'EduPlatform олимпиадасынын жеңиши' },
    desc: { ru: 'Твоя команда заняла 1-е место по информатике! Премия +1 000 с.', en: 'Your team won 1st place in CS Olympiad! Prize +1,000 сом.', kg: 'Сенин командаң информатикадан 1-орунду алды! +1 000 сом.' },
  },
  {
    id: 'k_free_pass', deck: 'chest', icon: '🪪', effect: { type: 'jail_free' },
    title: { ru: 'Снегоочиститель МЧС', en: 'Mountain Rescue Pass', kg: 'ӨКМдин жол ачкычы' },
    desc: { ru: 'Карта бесплатного выезда с Перевала Төө-Ашуу в любой момент!', en: 'Free escape card from Too-Ashuu Pass snowstorm!', kg: 'Төө-Ашуудагы кар көчкүдөн каалаган убакта бекер чыгуу картасы!' },
  },
  {
    id: 'k_hotel_tax', deck: 'chest', icon: '🧾', effect: { type: 'money', delta: -500 },
    title: { ru: 'Проверка ЖКХ и дорог', en: 'City Infrastructure Fee', kg: 'Шаардык инфраструктура акысы' },
    desc: { ru: 'Оплати сбор 500 с на благоустройство (деньги идут в кассу Жайлоо).', en: 'Pay 500 сом city upkeep fee (goes into the Jailoo pot).', kg: 'Көрктөндүрүү үчүн 500 сом төлө (Жайлоо кассасына кошулат).' },
  },
]

// ─── ФИШКИ ИГРОКОВ ──────────────────────────────────────────────────────────
export interface TokenDef {
  id: string
  emoji: string
  colorHex: string
  ringCls: string
  bgCls: string
  defaultName: Record<MonoLang, string>
}

export const PLAYER_TOKENS: TokenDef[] = [
  { id: 'berkut', emoji: '🦅', colorHex: '#f59e0b', ringCls: 'ring-amber-400',   bgCls: 'bg-amber-500',   defaultName: { ru: 'Беркут',    en: 'Golden Eagle', kg: 'Бүркүт' } },
  { id: 'ilbirs', emoji: '🐆', colorHex: '#06b6d4', ringCls: 'ring-cyan-400',    bgCls: 'bg-cyan-500',    defaultName: { ru: 'Ак Илбирс', en: 'Snow Leopard', kg: 'Ак Илбирс' } },
  { id: 'tulpar', emoji: '🐎', colorHex: '#10b981', ringCls: 'ring-emerald-400', bgCls: 'bg-emerald-500', defaultName: { ru: 'Тулпар',    en: 'Tulpar Steed', kg: 'Тулпар' } },
  { id: 'bozuy',  emoji: '⛺', colorHex: '#d946ef', ringCls: 'ring-fuchsia-400', bgCls: 'bg-fuchsia-500', defaultName: { ru: 'Кочевник',  en: 'Nomad Yurt',   kg: 'Көчмөн' } },
]

// ─── ЛОКАЛИЗАЦИЯ UI И ГАЙДА (RU / EN / KG) ──────────────────────────────────
export interface MonoUiStrings {
  title: string
  subtitle: string
  currency: string
  backToGames: string
  btnGuide: string
  btnRestart: string
  fullscreenEnter: string
  fullscreenExit: string
  lobbyTitle: string
  lobbySubtitle: string
  modeLabel: string
  modeQuick: string
  modeQuickDesc: string
  modeClassic: string
  modeClassicDesc: string
  playersLabel: string
  roleHuman: string
  roleBot: string
  roleOff: string
  btnStartGame: string
  turnOf: (name: string) => string
  botThinking: (name: string) => string
  btnRoll: string
  btnRollAgain: string
  btnEndTurn: string
  btnBuy: (price: number) => string
  btnAuction: string
  btnSkipBuy: string
  btnPayJail: string
  btnUsePass: string
  btnRollJail: string
  jailNotice: (turnsLeft: number) => string
  freePassBadge: (n: number) => string
  jailooPotLabel: string
  turnCounter: (n: number) => string
  doubleBadge: string
  bankruptBadge: string
  assetsTitle: string
  noAssetsYet: string
  logTitle: string
  monopolyBadge: string
  mortgagedBadge: string
  btnBuildYurt: (cost: number) => string
  btnBuildHotel: (cost: number) => string
  btnSellYurt: (refund: number) => string
  btnMortgage: (val: number) => string
  btnUnmortgage: (cost: number) => string
  needMonopolyHint: string
  tileInspectorTitle: string
  ownerLabel: string
  ownerFree: string
  priceLabel: string
  rentBase: string
  rentMonopoly: string
  rentYurt: (n: number) => string
  rentHotel: string
  houseCostLabel: string
  mortgageValueLabel: string
  auctionTitle: string
  auctionHighest: string
  auctionNoBids: string
  btnBidPlus: (amt: number) => string
  btnPassAuction: string
  winTitle: string
  winReasonBankrupt: string
  winReasonTarget: (target: number) => string
  netWorthLabel: string
  btnPlayAgain: string
  btnBackLobby: string
  needFundsWarning: (debt: number) => string
  btnDeclareBankrupt: string
  btnPayDebt: (debt: number) => string
  view3d: string
  view2d: string
  camIso: string
  camFollow: string
  camTop: string
  drag3dHint: string
  nowTurnPrefix: string
  yourTurnBadge: string
  humanTurnBadge: string
  botTurnBadge: string
  activeCardBadge: string
  nextTurnToast: (name: string) => string
  playersOrderLabel: string
  turnHintShort: string
  stepRoll: string
  stepRollAgain: string
  stepRolling: string
  stepMoving: string
  stepBuy: string
  stepCard: string
  stepAuction: string
  stepDebt: string
  stepEnd: string
  stepBot: (name: string) => string
  speedLabel: string
  speedSlow: string
  speedNormal: string
  speedFast: string
  stepCounterLabel: (cur: number, total: number) => string
  camReset: string
  guide: {
    title: string
    subtitle: string
    sections: Array<{ heading: string; colorCls: string; body: string }>
    btnGotIt: string
  }
}

export const MONO_UI: Record<MonoLang, MonoUiStrings> = {
  ru: {
    title: 'КЫРГЫЗ МОНОПОЛИЯ',
    subtitle: 'Покупай все 7 областей и Бишкек, строй юрты и курорты, стань главным монополистом страны!',
    currency: 'с',
    backToGames: 'Назад к играм',
    btnGuide: 'Гайд',
    btnRestart: 'Новая игра',
    fullscreenEnter: 'На весь экран',
    fullscreenExit: 'Выйти из полного экрана',
    lobbyTitle: 'Настройка партии — Кыргыз Монополия',
    lobbySubtitle: 'Играй против умных ботов или с друзьями на одном экране / школьном проекторе!',
    modeLabel: 'Формат партии',
    modeQuick: '⚡ Быстрая (до 35 000 с)',
    modeQuickDesc: 'Старт 12 000 с · победа при 35 000 с активов или банкротстве всех соперников',
    modeClassic: '👑 Классика (до победы)',
    modeClassicDesc: 'Старт 15 000 с · игра до последнего монополиста Кыргызстана',
    playersLabel: 'Участники (от 2 до 4)',
    roleHuman: 'Игрок',
    roleBot: 'ИИ-Бот',
    roleOff: 'Выкл',
    btnStartGame: 'Начать партию!',
    turnOf: n => `Ход: ${n}`,
    botThinking: n => `${n} обдумывает ход…`,
    btnRoll: 'Бросить кубики',
    btnRollAgain: 'Дубль! Бросить ещё',
    btnEndTurn: 'Передать ход',
    btnBuy: p => `Купить за ${p.toLocaleString('ru-RU')} с`,
    btnAuction: 'На аукцион',
    btnSkipBuy: 'Пропустить',
    btnPayJail: 'Оплатить проезд (500 с)',
    btnUsePass: 'Использовать пропуск',
    btnRollJail: 'Попытаться выкинуть дубль',
    jailNotice: t => `Затор на Перевале Төө-Ашуу! Осталось ходов: ${t}`,
    freePassBadge: n => `🪪 Пропуск ×${n}`,
    jailooPotLabel: 'Касса Жайлоо',
    turnCounter: n => `Раунд ${n}`,
    doubleBadge: 'ДУБЛЬ!',
    bankruptBadge: 'БАНКРОТ',
    assetsTitle: 'Мои владения и стройка',
    noAssetsYet: 'Пока нет купленных объектов — кликай по клеткам на карте, чтобы смотреть цены.',
    logTitle: 'Лента событий',
    monopolyBadge: 'МОНОПОЛИЯ ×2',
    mortgagedBadge: 'ЗАЛОГ',
    btnBuildYurt: c => `+ Юрта ⛺ (${c} с)`,
    btnBuildHotel: c => `+ Отель 🏨 (${c} с)`,
    btnSellYurt: r => `- Постройка (+${r} с)`,
    btnMortgage: v => `Заложить (+${v} с)`,
    btnUnmortgage: c => `Выкупить (-${c} с)`,
    needMonopolyHint: 'Собери оба объекта этого региона, чтобы строить юрты и отели!',
    tileInspectorTitle: 'Карточка локации',
    ownerLabel: 'Владелец:',
    ownerFree: 'Свободна (можно купить)',
    priceLabel: 'Цена покупки',
    rentBase: 'Базовая аренда',
    rentMonopoly: 'Полный регион (×2)',
    rentYurt: n => `${n} ${n === 1 ? 'юрта ⛺' : 'юрты ⛺'}`,
    rentHotel: 'Курорт-отель 🏨',
    houseCostLabel: 'Цена юрты / отеля',
    mortgageValueLabel: 'Залог (50%)',
    auctionTitle: 'Аукцион за объект',
    auctionHighest: 'Текущая ставка:',
    auctionNoBids: 'Ставок пока нет',
    btnBidPlus: a => `Ставка ${a.toLocaleString('ru-RU')} с`,
    btnPassAuction: 'Пас',
    winTitle: 'МОНОПОЛИСТ КЫРГЫЗСТАНА!',
    winReasonBankrupt: 'Все соперники обанкротились — страна под твоим контролем!',
    winReasonTarget: t => `Достигнут целевой капитал ${t.toLocaleString('ru-RU')} с!`,
    netWorthLabel: 'Общий капитал',
    btnPlayAgain: 'Сыграть ещё раз',
    btnBackLobby: 'К настройкам',
    needFundsWarning: d => `Не хватает ${d.toLocaleString('ru-RU')} с! Продай юрты или заложи участки.`,
    btnDeclareBankrupt: 'Объявить банкротство',
    btnPayDebt: d => `Оплатить долг (${d.toLocaleString('ru-RU')} с)`,
    view3d: '3D Мир',
    view2d: '2D Карта',
    camIso: 'Изометрия',
    camFollow: 'За игроком',
    camTop: 'Сверху',
    drag3dHint: '🖱️ Крути 3D мышкой · Колёсико — зум · Клик — карточка',
    nowTurnPrefix: 'СЕЙЧАС ХОДИТ',
    yourTurnBadge: 'ТВОЙ ХОД!',
    humanTurnBadge: 'ИГРОК',
    botTurnBadge: 'ХОД ИИ-БОТА',
    activeCardBadge: '▶ ХОДИТ СЕЙЧАС',
    nextTurnToast: n => `ОЧЕРЕДЬ ХОДА: ${n}`,
    playersOrderLabel: 'Очередь:',
    turnHintShort: 'ХОДИТ',
    stepRoll: '👉 Нажми «Бросить кубики» (или Пробел)',
    stepRollAgain: '🔥 Дубль! Бросай кубики ещё раз!',
    stepRolling: '🎲 3D-кубики летят на арену…',
    stepMoving: '🏃 Фишка движется по Кыргызстану…',
    stepBuy: '🏷️ Выбери: купить локацию или выставить на аукцион',
    stepCard: '🎴 Прочитай карточку события и нажми OK',
    stepAuction: '🔨 Идёт аукцион! Делай ставку или пасуй',
    stepDebt: '⚠️ Погаси долг: продай юрты или заложи участок',
    stepEnd: '✅ Можешь построить юрту или нажать «Передать ход»',
    stepBot: n => `🤖 ${n} делает ход автоматически…`,
    speedLabel: 'Темп:',
    speedSlow: '🐢 Медленно',
    speedNormal: '🚶 Плавно',
    speedFast: '⚡ Быстро',
    stepCounterLabel: (c, t) => `Шаг ${c} из ${t}`,
    camReset: 'Сброс',
    guide: {
      title: 'Гайд по игре «Кыргыз Монополия»',
      subtitle: 'Как покупать регионы, строить юрты, побеждать на аукционах и копить джекпот Жайлоо',
      sections: [
        { heading: '1. Цель и карта Кыргызстана (28 клеток)', colorCls: 'text-amber-300', body: 'На поле собраны все 7 областей (Баткен, Талас, Жалал-Абад, Нарын, Ош, Чуй, Иссык-Куль) и Бишкек VIP, 3 главных транспортных узла (Манас, Ош, Бишкек-2) и 2 великие ГЭС (Токтогульская и Камбар-Ата). Побеждает последний не обанкротившийся игрок — или первый, набравший 35 000 с капитала в Быстром режиме!' },
        { heading: '2. Монополии и строительство юрт / отелей', colorCls: 'text-emerald-300', body: 'Каждый регион состоит из 2 клеток одного цвета. Как только ты владеешь обеими клетками региона, базовая аренда удваивается (×2), и ты можешь строить до 4 юрт (⛺), а на 5-м уровне — 5★ Курортный отель (🏨), приносящий тысячи сомов!' },
        { heading: '3. Аэропорты, ГЭС и Джекпот «Жайлоо»', colorCls: 'text-cyan-300', body: 'Аренда транспортных узлов растёт от числа твоих узлов: 300 с / 750 с / 1 600 с. ГЭС приносят «сумма кубиков × 50 с» (или × 130 с за обе ГЭС!). Все налоги и штрафы копятся на клетке Жайлоо — кто на неё встанет, забирает весь банк (минимум +500 с)!' },
        { heading: '4. Перевал Төө-Ашуу, Дубли и Анти-банкротство', colorCls: 'text-fuchsia-300', body: 'Выпал дубль — бросай кубики ещё раз (но 3 дубля подряд отправляют в снежный занос на Төө-Ашуу!). С перевала можно выйти дублем, картой пропуска или за 500 с. Если не хватает сомов на аренду — кликни по своим объектам, продай юрты или заложи участок за 50% цены!' },
      ],
      btnGotIt: 'Понятно, к игре!',
    },
  },

  en: {
    title: 'KYRGYZ MONOPOLY',
    subtitle: 'Buy all 7 regions & Bishkek, build yurts and resorts, and become Kyrgyzstan’s top tycoon!',
    currency: 'сом',
    backToGames: 'Back to games',
    btnGuide: 'Guide',
    btnRestart: 'New game',
    fullscreenEnter: 'Fullscreen',
    fullscreenExit: 'Exit fullscreen',
    lobbyTitle: 'Match Setup — Kyrgyz Monopoly',
    lobbySubtitle: 'Play against smart AI bots or pass-and-play with friends on one screen / projector!',
    modeLabel: 'Game Mode',
    modeQuick: '⚡ Quick (Target 35,000 сом)',
    modeQuickDesc: 'Start 12,000 сом · win at 35,000 сом net worth or last tycoon standing',
    modeClassic: '👑 Classic (Elimination)',
    modeClassicDesc: 'Start 15,000 сом · play until every rival goes bankrupt',
    playersLabel: 'Players (2 to 4)',
    roleHuman: 'Human',
    roleBot: 'AI Bot',
    roleOff: 'Off',
    btnStartGame: 'Start Match!',
    turnOf: n => `Turn: ${n}`,
    botThinking: n => `${n} is thinking…`,
    btnRoll: 'Roll Dice',
    btnRollAgain: 'Doubles! Roll Again',
    btnEndTurn: 'End Turn',
    btnBuy: p => `Buy for ${p.toLocaleString('en-US')} сом`,
    btnAuction: 'Auction',
    btnSkipBuy: 'Pass',
    btnPayJail: 'Pay Snowplow (500 сом)',
    btnUsePass: 'Use Free Pass',
    btnRollJail: 'Try Rolling Doubles',
    jailNotice: t => `Snowed in at Too-Ashuu Pass! Turns left: ${t}`,
    freePassBadge: n => `🪪 Pass ×${n}`,
    jailooPotLabel: 'Jailoo Pot',
    turnCounter: n => `Round ${n}`,
    doubleBadge: 'DOUBLES!',
    bankruptBadge: 'BANKRUPT',
    assetsTitle: 'My Properties & Building',
    noAssetsYet: 'No properties owned yet — click any tile on the board to inspect rents.',
    logTitle: 'Live Feed',
    monopolyBadge: 'MONOPOLY ×2',
    mortgagedBadge: 'MORTGAGED',
    btnBuildYurt: c => `+ Yurt ⛺ (${c})`,
    btnBuildHotel: c => `+ Hotel 🏨 (${c})`,
    btnSellYurt: r => `- Sell (+${r})`,
    btnMortgage: v => `Mortgage (+${v})`,
    btnUnmortgage: c => `Redeem (-${c})`,
    needMonopolyHint: 'Own both tiles of this region to build yurts & hotels!',
    tileInspectorTitle: 'Location Card',
    ownerLabel: 'Owner:',
    ownerFree: 'Available to buy',
    priceLabel: 'Purchase Price',
    rentBase: 'Base Rent',
    rentMonopoly: 'Full Region (×2)',
    rentYurt: n => `${n} ${n === 1 ? 'Yurt ⛺' : 'Yurts ⛺'}`,
    rentHotel: 'Resort Hotel 🏨',
    houseCostLabel: 'Yurt / Hotel Cost',
    mortgageValueLabel: 'Mortgage (50%)',
    auctionTitle: 'Property Auction',
    auctionHighest: 'Highest Bid:',
    auctionNoBids: 'No bids yet',
    btnBidPlus: a => `Bid ${a.toLocaleString('en-US')} сом`,
    btnPassAuction: 'Pass',
    winTitle: 'TYCOON OF KYRGYZSTAN!',
    winReasonBankrupt: 'Every rival went bankrupt — you rule the Silk Road!',
    winReasonTarget: t => `Reached the target net worth of ${t.toLocaleString('en-US')} сом!`,
    netWorthLabel: 'Total Net Worth',
    btnPlayAgain: 'Play Again',
    btnBackLobby: 'Match Setup',
    needFundsWarning: d => `You owe ${d.toLocaleString('en-US')} сом! Sell yurts or mortgage properties.`,
    btnDeclareBankrupt: 'Declare Bankruptcy',
    btnPayDebt: d => `Pay Debt (${d.toLocaleString('en-US')} сом)`,
    view3d: '3D World',
    view2d: '2D Board',
    camIso: 'Isometric',
    camFollow: 'Follow Player',
    camTop: 'Top View',
    drag3dHint: '🖱️ Drag to orbit 3D · Scroll to zoom · Click any tile',
    nowTurnPrefix: 'CURRENT TURN',
    yourTurnBadge: 'YOUR TURN!',
    humanTurnBadge: 'HUMAN',
    botTurnBadge: 'AI BOT TURN',
    activeCardBadge: '▶ PLAYING NOW',
    nextTurnToast: n => `NEXT TURN: ${n}`,
    playersOrderLabel: 'Order:',
    turnHintShort: 'TURN',
    stepRoll: '👉 Click "Roll Dice" (or press Spacebar)',
    stepRollAgain: '🔥 Doubles! Roll the dice again!',
    stepRolling: '🎲 3D dice are tumbling onto the board…',
    stepMoving: '🏃 Moving token across Kyrgyzstan…',
    stepBuy: '🏷️ Decide: buy this location or start an auction',
    stepCard: '🎴 Read the event card and press OK',
    stepAuction: '🔨 Live auction! Place a bid or pass',
    stepDebt: '⚠️ Settle debt: sell yurts or mortgage property',
    stepEnd: '✅ Build yurts or click "End Turn"',
    stepBot: n => `🤖 ${n} is taking their turn automatically…`,
    speedLabel: 'Pace:',
    speedSlow: '🐢 Relaxed',
    speedNormal: '🚶 Smooth',
    speedFast: '⚡ Fast',
    stepCounterLabel: (c, t) => `Step ${c} of ${t}`,
    camReset: 'Reset',
    guide: {
      title: '"Kyrgyz Monopoly" Game Guide',
      subtitle: 'How to collect regions, build yurts & hotels, win auctions, and claim the Jailoo pot',
      sections: [
        { heading: '1. Objective & Board of Kyrgyzstan (28 Tiles)', colorCls: 'text-amber-300', body: 'The board features all 7 regions (Batken, Talas, Jalal-Abad, Naryn, Osh, Chuy, Issyk-Kul) plus Bishkek VIP, 3 transport hubs (Manas, Osh, Bishkek-2), and 2 major HPPs (Toktogul & Kambar-Ata). Win by bankrupting all rivals — or being first to reach 35,000 сом net worth in Quick Mode!' },
        { heading: '2. Monopolies & Building Yurts / Hotels', colorCls: 'text-emerald-300', body: 'Each region has 2 matching-color tiles. Owning both doubles base rent (×2) and unlocks building up to 4 Yurts (⛺) and a 5★ Resort Hotel (🏨) for massive rental payouts!' },
        { heading: '3. Airports, Power Plants & Jailoo Jackpot', colorCls: 'text-cyan-300', body: 'Transport hubs pay 300 / 750 / 1,600 сом based on how many you own. Hydro plants pay dice sum × 50 сом (or × 130 сом for both!). All taxes and fines accumulate on Jailoo — land there to win the entire pot (min +500 сом)!' },
        { heading: '4. Too-Ashuu Pass, Doubles & Staying Solvent', colorCls: 'text-fuchsia-300', body: 'Rolling doubles grants an extra turn (3 in a row sends you to Too-Ashuu snowstorm!). Escape via doubles, a Free Pass card, or 500 сом. Low on cash? Sell yurts or mortgage properties for 50% cash anytime!' },
      ],
      btnGotIt: 'Got it, let’s play!',
    },
  },

  kg: {
    title: 'КЫРГЫЗ МОНОПОЛИЯ',
    subtitle: '7 облусту жана Бишкекти сатып ал, боз үйлөрдү жана курортторду кур, башкы монополист бол!',
    currency: 'с',
    backToGames: 'Оюндарга кайтуу',
    btnGuide: 'Колдонмо',
    btnRestart: 'Жаңы оюн',
    fullscreenEnter: 'Толук экран',
    fullscreenExit: 'Толук экрандан чыгуу',
    lobbyTitle: 'Оюнду жөндөө — Кыргыз Монополия',
    lobbySubtitle: 'Акылдуу ботторго каршы же достор менен бир экранда / проектордо ойно!',
    modeLabel: 'Оюн форматы',
    modeQuick: '⚡ Тез оюн (35 000 сомго чейин)',
    modeQuickDesc: 'Баштапкы 12 000 сом · 35 000 сом капитал же бардыгы банкрот болсо жеңиш',
    modeClassic: '👑 Классика (акырына чейин)',
    modeClassicDesc: 'Баштапкы 15 000 сом · Кыргызстандын жалгыз монополисти калганча',
    playersLabel: 'Оюнчулар (2ден 4кө чейин)',
    roleHuman: 'Оюнчу',
    roleBot: 'ЖИ-Бот',
    roleOff: 'Өчүк',
    btnStartGame: 'Оюнду баштоо!',
    turnOf: n => `Жүрүш: ${n}`,
    botThinking: n => `${n} ойлонуп жатат…`,
    btnRoll: 'Кубик таштоо',
    btnRollAgain: 'Дубль! Дагы ташта',
    btnEndTurn: 'Жүрүштү өткөрүү',
    btnBuy: p => `${p.toLocaleString('ru-RU')} сомго сатып алуу`,
    btnAuction: 'Аукционго',
    btnSkipBuy: 'Өткөрүп жиберүү',
    btnPayJail: 'Жол акысы (500 с)',
    btnUsePass: 'Өткөрмөнү колдонуу',
    btnRollJail: 'Дубль таштап көрүү',
    jailNotice: t => `Төө-Ашууда кар көчкү! Калган жүрүш: ${t}`,
    freePassBadge: n => `🪪 Өткөрмө ×${n}`,
    jailooPotLabel: 'Жайлоо кассасы',
    turnCounter: n => `${n}-раунд`,
    doubleBadge: 'ДУБЛЬ!',
    bankruptBadge: 'БАНКРОТ',
    assetsTitle: 'Менин мүлкүм жана курулуш',
    noAssetsYet: 'Азырынча мүлк жок — бааларды көрүү үчүн картадагы клеткаларды бас.',
    logTitle: 'Окуялар лентасы',
    monopolyBadge: 'МОНОПОЛИЯ ×2',
    mortgagedBadge: 'КҮРӨӨ',
    btnBuildYurt: c => `+ Боз үй ⛺ (${c} с)`,
    btnBuildHotel: c => `+ Отель 🏨 (${c} с)`,
    btnSellYurt: r => `- Сатуу (+${r} с)`,
    btnMortgage: v => `Күрөөгө (+${v} с)`,
    btnUnmortgage: c => `Кайтарып алуу (-${c} с)`,
    needMonopolyHint: 'Боз үй жана отель куруш үчүн бул облустун эки объектисин тең чогулт!',
    tileInspectorTitle: 'Жайдын картасы',
    ownerLabel: 'Ээси:',
    ownerFree: 'Бош (сатып алса болот)',
    priceLabel: 'Сатып алуу баасы',
    rentBase: 'Базалык ижара',
    rentMonopoly: 'Толук облус (×2)',
    rentYurt: n => `${n} боз үй ⛺`,
    rentHotel: 'Курорт-отель 🏨',
    houseCostLabel: 'Боз үй / отель баасы',
    mortgageValueLabel: 'Күрөө (50%)',
    auctionTitle: 'Объект аукциону',
    auctionHighest: 'Учурдагы коюм:',
    auctionNoBids: 'Коюмдар жок',
    btnBidPlus: a => `Коюм ${a.toLocaleString('ru-RU')} с`,
    btnPassAuction: 'Пас',
    winTitle: 'КЫРГЫЗСТАНДЫН МОНОПОЛИСТИ!',
    winReasonBankrupt: 'Бардык атаандаштар банкрот болду — өлкө сенин колуңда!',
    winReasonTarget: t => `${t.toLocaleString('ru-RU')} сом максаттуу капиталга жеттиң!`,
    netWorthLabel: 'Жалпы капитал',
    btnPlayAgain: 'Дагы ойноо',
    btnBackLobby: 'Жөндөөлөргө',
    needFundsWarning: d => `${d.toLocaleString('ru-RU')} сом жетпейт! Боз үй сат же мүлктү күрөөгө кой.`,
    btnDeclareBankrupt: 'Банкрот жарыялоо',
    btnPayDebt: d => `Карызды төлөө (${d.toLocaleString('ru-RU')} с)`,
    view3d: '3D Дүйнө',
    view2d: '2D Карта',
    camIso: 'Изометрия',
    camFollow: 'Оюнчуну ээрчүү',
    camTop: 'Үстүнөн',
    drag3dHint: '🖱️ 3D айландыр · Дөңгөлөк — зум · Клетканы бас',
    nowTurnPrefix: 'АЗЫР ЖҮРӨТ',
    yourTurnBadge: 'СЕНИН ЖҮРҮШҮҢ!',
    humanTurnBadge: 'ОЮНЧУ',
    botTurnBadge: 'ЖИ-БОТ ЖҮРҮШҮ',
    activeCardBadge: '▶ АЗЫР ЖҮРӨТ',
    nextTurnToast: n => `КИЙИНКИ ЖҮРҮШ: ${n}`,
    playersOrderLabel: 'Кезек:',
    turnHintShort: 'ЖҮРҮШ',
    stepRoll: '👉 «Кубик таштоо» баскычын (же Пробел) бас',
    stepRollAgain: '🔥 Дубль! Кубикти дагы бир жолу ташта!',
    stepRolling: '🎲 3D-кубиктер аренага ыргытылды…',
    stepMoving: '🏃 Фишка Кыргызстан боюнча жүрүүдө…',
    stepBuy: '🏷️ Чеч: локацияны сатып ал же аукционго кой',
    stepCard: '🎴 Окуя картасын окуп OK бас',
    stepAuction: '🔨 Аукцион жүрүүдө! Коюм кой же пас де',
    stepDebt: '⚠️ Карызды жап: боз үй сат же мүлктү күрөөгө кой',
    stepEnd: '✅ Боз үй кур же «Жүрүштү өткөрүү» бас',
    stepBot: n => `🤖 ${n} автоматтык түрдө жүрүүдө…`,
    speedLabel: 'Темп:',
    speedSlow: '🐢 Жай',
    speedNormal: '🚶 Жайлуу',
    speedFast: '⚡ Тез',
    stepCounterLabel: (c, t) => `Кадам ${c} / ${t}`,
    camReset: 'Баштапкы',
    guide: {
      title: '«Кыргыз Монополия» оюнунун колдонмосу',
      subtitle: 'Облустарды сатып алуу, боз үйлөрдү куруу, аукциондо утуу жана Жайлоо кассасы',
      sections: [
        { heading: '1. Максат жана Кыргызстан картасы (28 клетка)', colorCls: 'text-amber-300', body: 'Талаада 7 облус (Баткен, Талас, Жалал-Абад, Нарын, Ош, Чүй, Ысык-Көл) жана Бишкек VIP, 3 транспорт түйүнү (Манас, Ош, Бишкек-2) жана 2 ГЭС (Токтогул, Камбар-Ата) бар. Бардык атаандаштар банкрот болсо же Тез режимде 35 000 сом топтосоң жеңесиң!' },
        { heading: '2. Монополиялар жана боз үй / отель куруу', colorCls: 'text-emerald-300', body: 'Ар бир облус бир түстөгү 2 клеткадан турат. Экөөнө тең ээ болсоң, ижара эки эселенет (×2) жана 4 боз үй (⛺), 5-деңгээлде 5★ Курорт-отель (🏨) курса болот!' },
        { heading: '3. Аэропорттор, ГЭС жана «Жайлоо» джекпоту', colorCls: 'text-cyan-300', body: 'Транспорт түйүндөрү санына жараша 300 / 750 / 1 600 сом киреше берет. ГЭСтер «кубик суммасы × 50 сом» (экөө тең болсо × 130 сом!). Бардык салыктар Жайлоодо топтолот — ким токтосо баарын алат (мин. +500 сом)!' },
        { heading: '4. Төө-Ашуу, Дубль жана Анти-банкрот', colorCls: 'text-fuchsia-300', body: 'Дубль түшсө дагы бир жүрүш берилет (3 дубль катары менен Төө-Ашууга жөнөтөт!). Ашуудан дубль, өткөрмө же 500 сом менен чыгасың. Акча жетпесе боз үй сатып же мүлктү 50% баага күрөөгө кой!' },
      ],
      btnGotIt: 'Түшүнүктүү, ойнойлу!',
    },
  },
}

// Раскладка 28 клеток по периметру сетки 8×8 (row 0..7, col 0..7)
// 0 = (7,7) СТАРТ -> влево до 7=(7,0) -> вверх до 14=(0,0) -> вправо до 21=(0,7) -> вниз до 27=(6,7)
export function getTileGridCoords(id: number): { row: number; col: number; side: 'bottom' | 'left' | 'top' | 'right' | 'corner' } {
  if (id === 0) return { row: 7, col: 7, side: 'corner' }
  if (id > 0 && id < 7) return { row: 7, col: 7 - id, side: 'bottom' }
  if (id === 7) return { row: 7, col: 0, side: 'corner' }
  if (id > 7 && id < 14) return { row: 14 - id, col: 0, side: 'left' }
  if (id === 14) return { row: 0, col: 0, side: 'corner' }
  if (id > 14 && id < 21) return { row: 0, col: id - 14, side: 'top' }
  if (id === 21) return { row: 0, col: 7, side: 'corner' }
  return { row: id - 21, col: 7, side: 'right' }
}
