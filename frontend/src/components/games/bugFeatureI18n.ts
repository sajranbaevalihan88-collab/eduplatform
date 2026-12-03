import type { GameLang } from './bugFeatureEngine'
import type { Difficulty } from './bugFeatureGenerator'

export interface BugUiStrings {
  gameTitle: string
  gameSubtitle: string
  backToGames: string
  tabGenerator: string
  tabCampaign: (cur: number, total: number) => string
  tabEditor: string
  btnGuide: string
  btnCampaignTooltip: string
  fullscreenEnter: string
  fullscreenExit: string
  difficultyLabel: string
  diffEasy: string
  diffMedium: string
  diffHard: string
  diffExpert: string
  diffBadges: Record<Difficulty, string>
  seedLabel: (code: string) => string
  solvedLabel: (n: number) => string
  btnNewLevel: string
  campaignDrawerTitle: string
  btnClose: string
  activeRulesLabel: string
  noActiveRules: string
  customTestBadge: string
  customTestSubtitle: string
  levelBadge: (cur: number, total: number) => string
  movesLabel: string
  btnBackToEditor: string
  deadTitle: string
  deadSubPrefix: string
  deadSubUndo: string
  deadSubOr: string
  deadSubRestart: string
  softlockTitle: (blockName: string) => string
  softlockSub: string
  btnUnwedge: string
  btnUndo: string
  btnRestart: string
  btnHint: string
  controlsHint: string
  winBanner: string
  winCustomTitle: (title: string) => string
  winSeedTitle: (code: string) => string
  winLevelTitle: (id: number) => string
  movesUsedLabel: string
  movesParHint: (par: number) => string
  btnPlayAgain: string
  btnNextRandom: string
  btnNextLevel: string
  btnReturnEditor: string
  btnTryHardcore: string
  levelTitlePlaceholder: string
  btnCheckSolvable: string
  btnTestPlay: string
  btnLevelCode: string
  btnCopied: string
  btnGuideShort: string
  btnClear: string
  gridBadge: string
  editorTip: string
  paletteTitle: string
  btnEraser: string
  paletteObjects: string
  paletteWordsOps: string
  paletteProps: string
  importTitle: string
  importPlaceholder: string
  btnImportPlay: string
  defaultEditorTitle: string
  solvableAlreadyWon: string
  solvableOk: (moves: number, explored: number) => string
  solvableFail: string
  toastCodeCopied: string
  toastCopyFail: string
  toastBadCode: string
  toastLoaded: (title: string) => string
  worldNames: Record<1 | 2 | 3, string>
  guide: {
    modalTitle: string
    modalSubtitle: string
    tabRules: string
    tabEditor: string
    coreTitle: string
    coreBefore: string
    coreCode: string
    coreAfter: string
    cards: Array<{ title: string; colorClass: string; items: Array<{ bold?: string; text?: string }> }>
    ctrlControls: string
    ctrlControlsVal: string
    ctrlUndo: string
    ctrlRestart: string
    step1Title: string
    step1Intro: string
    step1Bullets: Array<{ before: string; bold: string; mid: string; code: string; after: string }>
    step2Title: string
    step2Before: string
    step2Code: string
    step2After: string
    step3Title: string
    step3Bullets: Array<{ bold: string; parts: Array<{ text?: string; code?: string }> }>
    step4Title: string
    step4Parts: Array<{ text?: string; bold?: string }>
    btnGoToEditor: string
  }
}

export const BUG_UI: Record<GameLang, BugUiStrings> = {
  ru: {
    gameTitle: 'БАГ = ФИЧА',
    gameSubtitle: 'Двигай блоки кода на поле — переписывай законы реальности',
    backToGames: 'Назад к играм',
    tabGenerator: 'Генератор',
    tabCampaign: (c, t) => `Кампания (${c}/${t})`,
    tabEditor: 'Конструктор',
    btnGuide: 'Гайд',
    btnCampaignTooltip: 'Выбрать уровень кампании',
    fullscreenEnter: 'На весь экран',
    fullscreenExit: 'Выйти из полного экрана',
    difficultyLabel: 'Сложность:',
    diffEasy: 'Лёгкий',
    diffMedium: 'Средний',
    diffHard: 'Хардкор',
    diffExpert: '💀 Эксперт',
    diffBadges: {
      easy: 'Генератор · Лёгкий',
      medium: 'Генератор · Средний',
      hard: 'Генератор · Хардкор',
      expert: 'Генератор · 💀 Эксперт',
    },
    seedLabel: code => `Сид #${code}`,
    solvedLabel: n => `Решено: ${n}`,
    btnNewLevel: 'Новый уровень',
    campaignDrawerTitle: 'Выбор уровня кампании (все 15 открыты)',
    btnClose: 'Закрыть',
    activeRulesLabel: 'АКТИВНЫЕ ПРАВИЛА:',
    noActiveRules: 'нет активных правил',
    customTestBadge: 'Тест своего уровня',
    customTestSubtitle: 'Проверь свой уровень и вернись в Конструктор, чтобы поделиться кодом.',
    levelBadge: (c, t) => `Уровень ${c} / ${t}`,
    movesLabel: 'Ходов:',
    btnBackToEditor: '← В конструктор',
    deadTitle: 'Объект «ТЫ» исчез или уничтожен!',
    deadSubPrefix: 'Нажми',
    deadSubUndo: '(отмена)',
    deadSubOr: 'или',
    deadSubRestart: '(сначала)',
    softlockTitle: b => `Блок «${b}» зажат у стены или в нише!`,
    softlockSub: 'Из этой точки его уже не вытащить — отмени зажатие в 1 клик или нажми Z.',
    btnUnwedge: '↩ Отменить зажатие',
    btnUndo: 'Отмена (Z)',
    btnRestart: 'Сначала (R)',
    btnHint: 'Подсказка',
    controlsHint: 'WASD / Стрелки / Свайп',
    winBanner: 'СИСТЕМА ВЗЛОМАНА',
    winCustomTitle: title => `«${title}» пройден!`,
    winSeedTitle: code => `Уровень #${code} пройден!`,
    winLevelTitle: id => `Уровень ${id} пройден!`,
    movesUsedLabel: 'Затрачено ходов:',
    movesParHint: par => `(на 3⭐ нужно ≤ ${par})`,
    btnPlayAgain: 'Ещё раз',
    btnNextRandom: 'Следующий случайный',
    btnNextLevel: 'Следующий уровень',
    btnReturnEditor: 'Вернуться в Конструктор',
    btnTryHardcore: 'В Хардкор-генератор!',
    levelTitlePlaceholder: 'Название уровня',
    btnCheckSolvable: 'Проверить решаемость',
    btnTestPlay: 'Играть тест',
    btnLevelCode: 'Код уровня',
    btnCopied: 'Скопировано!',
    btnGuideShort: 'Инструкция',
    btnClear: 'Очистить',
    gridBadge: 'Сетка 11×7',
    editorTip: 'ЛКМ — поставить выбранный блок · ПКМ (или Ластик) — стереть клетку',
    paletteTitle: 'Палитра блоков',
    btnEraser: 'Ластик',
    paletteObjects: 'Объекты на поле',
    paletteWordsOps: 'Слова: Объекты и Операторы',
    paletteProps: 'Слова: Свойства',
    importTitle: 'Загрузить уровень по коду',
    importPlaceholder: 'Вставь код уровня…',
    btnImportPlay: 'Играть',
    defaultEditorTitle: 'Мой взлом',
    solvableAlreadyWon: 'Уровень уже выигран на старте — разнесите ТЫ и ПОБЕДА.',
    solvableOk: (m, e) => `Решаемо! Минимум ходов: ${m} (проверено ${e} состояний)`,
    solvableFail: 'Решение не найдено — проверь наличие БОТ = ТЫ, цели = ПОБЕДА и прохода.',
    toastCodeCopied: 'Код уровня скопирован! Отправь другу или вставь на проекторе.',
    toastCopyFail: 'Не удалось скопировать',
    toastBadCode: 'Некорректный код уровня',
    toastLoaded: t => `Загружен уровень «${t}»!`,
    worldNames: {
      1: 'Мир 1 · Основы взлома',
      2: 'Мир 2 · Операторы и сдвиг',
      3: 'Мир 3 · Мастер-дебаггер',
    },
    guide: {
      modalTitle: 'Гайд по игре «БАГ = ФИЧА»',
      modalSubtitle: 'Правила кода, операторы NOT / AND и инструкция по созданию уровней',
      tabRules: 'Как играть и правила кода',
      tabEditor: 'Как создать свой уровень в Конструкторе',
      coreTitle: 'Главная идея',
      coreBefore: 'Все законы уровня записаны словами прямо на полу слева направо или сверху вниз. Любой словесный блок можно толкать! Как только три блока встают в ряд (например ',
      coreCode: 'СТЕНА = СТОП',
      coreAfter: '), они загораются неоном — правило работает. Сдвинул один блок — правило мгновенно выключилось!',
      cards: [
        {
          title: 'ТЫ / ПОБЕДА / СТОП / ТОЛКАЙ / ТЯНИ / ОБМЕН',
          colorClass: 'text-cyan-300',
          items: [
            { text: 'Управляй объектом ' }, { bold: 'ТЫ' }, { text: ' и коснись ' }, { bold: 'ПОБЕДА' }, { text: '. ' },
            { bold: 'ТОЛКАЙ' }, { text: ' двигает вперёд, ' }, { bold: 'ТЯНИ' }, { text: ' тянет предмет за собой (вытаскивает из тупиков!), а ' },
            { bold: 'ОБМЕН' }, { text: ' меняет тебя местами с объектом (даже сквозь СТОП или ЛАВУ!).' },
          ],
        },
        {
          title: 'ОПАСНО / ТОПИТ',
          colorClass: 'text-rose-300',
          items: [
            { bold: 'ОПАСНО' }, { text: ' уничтожает игрока при касании. ' }, { bold: 'ТОПИТ' },
            { text: ' (лава) уничтожает и себя, и любой предмет, толкнутый в неё — так из кубов или стен строят мосты!' },
          ],
        },
        {
          title: 'ОТКРОЙ + ЗАПЕРТО / ТЕЛЕПОРТ / ПОЛЁТ',
          colorClass: 'text-amber-300',
          items: [
            { text: 'Предмет ' }, { bold: 'ОТКРОЙ' }, { text: ' при столкновении открывает ' }, { bold: 'ЗАПЕРТО' },
            { text: ' (оба исчезают). ' }, { bold: 'ТЕЛЕПОРТ' }, { text: ' переносит между порталами. ' },
            { bold: 'ПОЛЁТ' }, { text: ' позволяет парить над лавой и лазерами.' },
          ],
        },
        {
          title: 'Операторы NOT, AND и Трансформация',
          colorClass: 'text-fuchsia-300',
          items: [
            { bold: 'ЛАЗЕР = NOT ОПАСНО' }, { text: ' отменяет даже прибитое к стене правило! ' },
            { bold: 'БОТ = ТЫ AND ПОЛЁТ' }, { text: ' даёт два свойства. ' },
            { bold: 'ЛАВА = ФЛАГ' }, { text: ' превращает всю лаву в флаги!' },
          ],
        },
      ],
      ctrlControls: 'Управление:',
      ctrlControlsVal: 'WASD / Стрелки / Свайп',
      ctrlUndo: 'Отмена хода:',
      ctrlRestart: 'Заново:',
      step1Title: 'Шаг 1. Обязательный минимум уровня',
      step1Intro: 'На поле должны быть как минимум 2 активных правила и 2 объекта:',
      step1Bullets: [
        { before: 'Поставь объект ', bold: 'БОТ', mid: ' и правило ', code: 'БОТ = ТЫ', after: ' (чтобы было чем управлять).' },
        { before: 'Поставь объект ', bold: 'ФЛАГ', mid: ' (или БАГ/КУБ) и правило ', code: 'ФЛАГ = ПОБЕДА', after: '.' },
      ],
      step2Title: 'Шаг 2. Как «прибить» правило, чтобы его нельзя было сломать',
      step2Before: 'Положи правило вплотную к верхнему или нижнему краю карты (в углу, например ',
      step2Code: 'x=8..10, y=6',
      step2After: ') или огороди его стенами — тогда бот не сможет зайти сбоку и сдвинуть слова. Именно так создаются настоящие головоломки!',
      step3Title: 'Шаг 3. Рецепты крутых головоломок',
      step3Bullets: [
        {
          bold: 'Ловушка с NOT:',
          parts: [
            { text: ' прибей ' }, { code: 'ЛАЗЕР = ОПАСНО' }, { text: ' в углу, а в комнате оставь свободные ' },
            { code: 'ЛАЗЕР' }, { text: ', ' }, { code: '=' }, { text: ', ' }, { code: 'NOT' }, { text: ', ' }, { code: 'ОПАСНО' }, { text: '.' },
          ],
        },
        {
          bold: 'Побег телом (КУБ = ТЫ):',
          parts: [
            { text: ' запри БОТ в комнате из стен, снаружи поставь КУБ и ФЛАГ, а внутри дай слово ' }, { code: 'КУБ' }, { text: '.' },
          ],
        },
        {
          bold: 'Двойной замок:',
          parts: [
            { text: ' поставь ДВЕРЬ (' }, { code: 'ДВЕРЬ = ЗАПЕРТО' }, { text: ' + ' }, { code: 'СТОП' },
            { text: ') и ЛАВУ (' }, { code: 'ЛАВА = ТОПИТ' }, { text: '), а игроку дай КУБ + БАГ и слово ' }, { code: 'ОТКРОЙ' }, { text: '.' },
          ],
        },
      ],
      step4Title: 'Шаг 4. Проверка и отправка друзьям',
      step4Parts: [
        { text: 'Нажми ' }, { bold: '«Проверить решаемость»' },
        { text: ' — встроенный ИИ-солвер мгновенно проверит, можно ли пройти твой уровень и за сколько ходов! Затем нажми ' },
        { bold: '«Играть тест»' }, { text: ', а когда всё готово — жми ' }, { bold: '«Код уровня»' },
        { text: ' и скидывай код в чат класса или открывай на проекторе.' },
      ],
      btnGoToEditor: 'Перейти в Конструктор',
    },
  },

  en: {
    gameTitle: 'BUG = FEATURE',
    gameSubtitle: 'Push code blocks on the grid to rewrite the rules of reality',
    backToGames: 'Back to games',
    tabGenerator: 'Generator',
    tabCampaign: (c, t) => `Campaign (${c}/${t})`,
    tabEditor: 'Editor',
    btnGuide: 'Guide',
    btnCampaignTooltip: 'Select campaign level',
    fullscreenEnter: 'Fullscreen',
    fullscreenExit: 'Exit fullscreen',
    difficultyLabel: 'Difficulty:',
    diffEasy: 'Easy',
    diffMedium: 'Medium',
    diffHard: 'Hardcore',
    diffExpert: '💀 Expert',
    diffBadges: {
      easy: 'Generator · Easy',
      medium: 'Generator · Medium',
      hard: 'Generator · Hardcore',
      expert: 'Generator · 💀 Expert',
    },
    seedLabel: code => `Seed #${code}`,
    solvedLabel: n => `Solved: ${n}`,
    btnNewLevel: 'New level',
    campaignDrawerTitle: 'Select Campaign Level (all 15 unlocked)',
    btnClose: 'Close',
    activeRulesLabel: 'ACTIVE RULES:',
    noActiveRules: 'no active rules',
    customTestBadge: 'Custom level test',
    customTestSubtitle: 'Test your custom level and return to the Editor to share its code.',
    levelBadge: (c, t) => `Level ${c} / ${t}`,
    movesLabel: 'Moves:',
    btnBackToEditor: '← Back to Editor',
    deadTitle: 'No "YOU" object left on the board!',
    deadSubPrefix: 'Press',
    deadSubUndo: '(undo)',
    deadSubOr: 'or',
    deadSubRestart: '(restart)',
    softlockTitle: b => `Block "${b}" is wedged against a wall/corner!`,
    softlockSub: 'It cannot be pulled out from here — click below to rewind before it got stuck.',
    btnUnwedge: '↩ Rewind before trap',
    btnUndo: 'Undo (Z)',
    btnRestart: 'Restart (R)',
    btnHint: 'Hint',
    controlsHint: 'WASD / Arrows / Swipe',
    winBanner: 'SYSTEM HACKED',
    winCustomTitle: title => `"${title}" cleared!`,
    winSeedTitle: code => `Level #${code} cleared!`,
    winLevelTitle: id => `Level ${id} cleared!`,
    movesUsedLabel: 'Moves used:',
    movesParHint: par => `(3⭐ requires ≤ ${par})`,
    btnPlayAgain: 'Play again',
    btnNextRandom: 'Next random level',
    btnNextLevel: 'Next level',
    btnReturnEditor: 'Back to Editor',
    btnTryHardcore: 'Try Hardcore Generator!',
    levelTitlePlaceholder: 'Level title',
    btnCheckSolvable: 'Verify Solvable',
    btnTestPlay: 'Test play',
    btnLevelCode: 'Level code',
    btnCopied: 'Copied!',
    btnGuideShort: 'Guide',
    btnClear: 'Clear',
    gridBadge: 'Grid 11×7',
    editorTip: 'Left-click — place block · Right-click (or Eraser) — clear cell',
    paletteTitle: 'Block Palette',
    btnEraser: 'Eraser',
    paletteObjects: 'Map Objects',
    paletteWordsOps: 'Words: Objects & Operators',
    paletteProps: 'Words: Properties',
    importTitle: 'Load level by code',
    importPlaceholder: 'Paste level code…',
    btnImportPlay: 'Play',
    defaultEditorTitle: 'My Hack',
    solvableAlreadyWon: 'Level is already won at start — separate YOU and WIN.',
    solvableOk: (m, e) => `Solvable! Minimum moves: ${m} (${e} states explored)`,
    solvableFail: 'No solution found — check BOT = YOU, a WIN target, and a valid path.',
    toastCodeCopied: 'Level code copied! Send it to a friend or open on a projector.',
    toastCopyFail: 'Could not copy code',
    toastBadCode: 'Invalid level code',
    toastLoaded: t => `Loaded level "${t}"!`,
    worldNames: {
      1: 'World 1 · Hacking Basics',
      2: 'World 2 · Operators & Shifting',
      3: 'World 3 · Master Debugger',
    },
    guide: {
      modalTitle: '"BUG = FEATURE" Game Guide',
      modalSubtitle: 'Code rules, NOT / AND operators & step-by-step Level Editor guide',
      tabRules: 'How to Play & Code Rules',
      tabEditor: 'How to Build a Level in the Editor',
      coreTitle: 'Core Concept',
      coreBefore: 'Every rule of the world is written directly on the floor from left to right or top to bottom. You can push any word block! As soon as three blocks line up (e.g. ',
      coreCode: 'WALL = STOP',
      coreAfter: '), they glow neon — the rule becomes active. Push one block away and the rule turns off instantly!',
      cards: [
        {
          title: 'YOU / WIN / STOP / PUSH / PULL / SWAP',
          colorClass: 'text-cyan-300',
          items: [
            { text: 'Control ' }, { bold: 'YOU' }, { text: ' and touch ' }, { bold: 'WIN' }, { text: '. ' },
            { bold: 'PUSH' }, { text: ' shoves forward, ' }, { bold: 'PULL' }, { text: ' drags objects behind you (great for extracting items from dead ends!), and ' },
            { bold: 'SWAP' }, { text: ' trades positions with an object (even past STOP walls or LAVA!).' },
          ],
        },
        {
          title: 'KILL / SINK',
          colorClass: 'text-rose-300',
          items: [
            { bold: 'KILL' }, { text: ' destroys the player on contact. ' }, { bold: 'SINK' },
            { text: ' (lava) destroys both itself and any object pushed into it — use boxes or walls to build bridges!' },
          ],
        },
        {
          title: 'OPEN + SHUT / TELE / FLOAT',
          colorClass: 'text-amber-300',
          items: [
            { text: 'An ' }, { bold: 'OPEN' }, { text: ' object unlocks a ' }, { bold: 'SHUT' },
            { text: ' door on contact (both vanish). ' }, { bold: 'TELE' }, { text: ' warps between portals. ' },
            { bold: 'FLOAT' }, { text: ' lets you hover safely over lava and lasers.' },
          ],
        },
        {
          title: 'NOT, AND & Transformations',
          colorClass: 'text-fuchsia-300',
          items: [
            { bold: 'LASER = NOT KILL' }, { text: ' overrides even a locked wall rule! ' },
            { bold: 'BOT = YOU AND FLOAT' }, { text: ' grants two properties at once. ' },
            { bold: 'LAVA = FLAG' }, { text: ' transforms all lava into flags!' },
          ],
        },
      ],
      ctrlControls: 'Controls:',
      ctrlControlsVal: 'WASD / Arrows / Swipe',
      ctrlUndo: 'Undo move:',
      ctrlRestart: 'Restart:',
      step1Title: 'Step 1. Minimum Level Requirements',
      step1Intro: 'Place at least 2 active rules and 2 matching objects on the grid:',
      step1Bullets: [
        { before: 'Place a ', bold: 'BOT', mid: ' object and the rule ', code: 'BOT = YOU', after: ' (so the player can move).' },
        { before: 'Place a ', bold: 'FLAG', mid: ' (or BUG/BOX) object and the rule ', code: 'FLAG = WIN', after: '.' },
      ],
      step2Title: 'Step 2. How to Lock a Rule in Place',
      step2Before: 'Place a rule flush against the top or bottom border (in a corner like ',
      step2Code: 'x=8..10, y=6',
      step2After: ') or box it in with walls — then the bot cannot get behind the words to break it. That is how real puzzles are designed!',
      step3Title: 'Step 3. Recipes for Great Puzzles',
      step3Bullets: [
        {
          bold: 'NOT Trap:',
          parts: [
            { text: ' lock ' }, { code: 'LASER = KILL' }, { text: ' in a corner, and leave pushable ' },
            { code: 'LASER' }, { text: ', ' }, { code: '=' }, { text: ', ' }, { code: 'NOT' }, { text: ', ' }, { code: 'KILL' }, { text: ' in the room.' },
          ],
        },
        {
          bold: 'Body Swap (BOX = YOU):',
          parts: [
            { text: ' trap BOT inside a walled cell, put BOX and FLAG outside, and place the word ' }, { code: 'BOX' }, { text: ' inside.' },
          ],
        },
        {
          bold: 'Double Lock:',
          parts: [
            { text: ' combine a DOOR (' }, { code: 'DOOR = SHUT' }, { text: ' + ' }, { code: 'STOP' },
            { text: ') and LAVA (' }, { code: 'LAVA = SINK' }, { text: '), and give the player BOX + BUG plus the word ' }, { code: 'OPEN' }, { text: '.' },
          ],
        },
      ],
      step4Title: 'Step 4. Verify & Share with Friends',
      step4Parts: [
        { text: 'Click ' }, { bold: '"Verify Solvable"' },
        { text: ' — the built-in AI solver instantly checks whether your puzzle can be beaten and in how many moves! Then click ' },
        { bold: '"Test play"' }, { text: ', and once it is ready press ' }, { bold: '"Level code"' },
        { text: ' to share it in class chat or project it on screen.' },
      ],
      btnGoToEditor: 'Open Level Editor',
    },
  },

  kg: {
    gameTitle: 'КАТА = ФИЧА',
    gameSubtitle: 'Талаадагы код блокторун түртүп, оюндун мыйзамдарын өзгөрт',
    backToGames: 'Оюндарга кайтуу',
    tabGenerator: 'Генератор',
    tabCampaign: (c, t) => `Кампания (${c}/${t})`,
    tabEditor: 'Конструктор',
    btnGuide: 'Колдонмо',
    btnCampaignTooltip: 'Кампания деңгээлин тандоо',
    fullscreenEnter: 'Толук экран',
    fullscreenExit: 'Толук экрандан чыгуу',
    difficultyLabel: 'Татаалдык:',
    diffEasy: 'Жеңил',
    diffMedium: 'Орточо',
    diffHard: 'Хардкор',
    diffExpert: '💀 Эксперт',
    diffBadges: {
      easy: 'Генератор · Жеңил',
      medium: 'Генератор · Орточо',
      hard: 'Генератор · Хардкор',
      expert: 'Генератор · 💀 Эксперт',
    },
    seedLabel: code => `Сид #${code}`,
    solvedLabel: n => `Чечилди: ${n}`,
    btnNewLevel: 'Жаңы деңгээл',
    campaignDrawerTitle: 'Кампания деңгээлин тандоо (15 баары ачык)',
    btnClose: 'Жабуу',
    activeRulesLabel: 'АКТИВДҮҮ ЭРЕЖЕЛЕР:',
    noActiveRules: 'активдүү эрежелер жок',
    customTestBadge: 'Өз деңгээлин сыноо',
    customTestSubtitle: 'Өз деңгээлиңди сынап көр да, кодун бөлүшүү үчүн Конструкторго кайт.',
    levelBadge: (c, t) => `Деңгээл ${c} / ${t}`,
    movesLabel: 'Жүрүштөр:',
    btnBackToEditor: '← Конструкторго',
    deadTitle: '«СЕН» объектиси жоголду же жок кылынды!',
    deadSubPrefix: 'Бас:',
    deadSubUndo: '(артка)',
    deadSubOr: 'же',
    deadSubRestart: '(кайра)',
    softlockTitle: b => `«${b}» блогу дубалга же бурчка кысылып калды!`,
    softlockSub: 'Бул жерден аны чыгаруу мүмкүн эмес — 1 басуу менен артка кайтар же Z бас.',
    btnUnwedge: '↩ Кысылууну жокко чыгар',
    btnUndo: 'Артка (Z)',
    btnRestart: 'Кайра (R)',
    btnHint: 'Кеңеш',
    controlsHint: 'WASD / Жебелер / Свайп',
    winBanner: 'СИСТЕМА БУЗУЛДУ',
    winCustomTitle: title => `«${title}» өтүлдү!`,
    winSeedTitle: code => `#${code} деңгээли өтүлдү!`,
    winLevelTitle: id => `${id}-деңгээл өтүлдү!`,
    movesUsedLabel: 'Жасалган жүрүштөр:',
    movesParHint: par => `(3⭐ үчүн ≤ ${par})`,
    btnPlayAgain: 'Дагы бир жолу',
    btnNextRandom: 'Кийинки кокус деңгээл',
    btnNextLevel: 'Кийинки деңгээл',
    btnReturnEditor: 'Конструкторго кайтуу',
    btnTryHardcore: 'Хардкор-генераторго!',
    levelTitlePlaceholder: 'Деңгээлдин аталышы',
    btnCheckSolvable: 'Чечилишин текшерүү',
    btnTestPlay: 'Сынап ойноо',
    btnLevelCode: 'Деңгээл коду',
    btnCopied: 'Көчүрүлдү!',
    btnGuideShort: 'Нускама',
    btnClear: 'Тазалоо',
    gridBadge: 'Торчо 11×7',
    editorTip: 'Сол баскыч — блок коюу · Оң баскыч (же Өчүргүч) — өчүрүү',
    paletteTitle: 'Блоктор палитрасы',
    btnEraser: 'Өчүргүч',
    paletteObjects: 'Талаа объекттери',
    paletteWordsOps: 'Сөздөр: Объекттер жана Операторлор',
    paletteProps: 'Сөздөр: Касиеттер',
    importTitle: 'Код боюнча деңгээл жүктөө',
    importPlaceholder: 'Деңгээл кодун чапта…',
    btnImportPlay: 'Ойноо',
    defaultEditorTitle: 'Менин деңгээлим',
    solvableAlreadyWon: 'Деңгээл башынан эле утулуп турат — СЕН менен ЖЕҢИШти алыстат.',
    solvableOk: (m, e) => `Чечилет! Минимум жүрүш: ${m} (${e} абал текшерилди)`,
    solvableFail: 'Чечим табылган жок — БОТ = СЕН, максат = ЖЕҢИШ жана жол бар экенин текшер.',
    toastCodeCopied: 'Деңгээл коду көчүрүлдү! Досуңа жөнөт же проектордон ач.',
    toastCopyFail: 'Көчүрүү мүмкүн болгон жок',
    toastBadCode: 'Деңгээл коду туура эмес',
    toastLoaded: t => `«${t}» деңгээли жүктөлдү!`,
    worldNames: {
      1: '1-дүйнө · Бузуу негиздери',
      2: '2-дүйнө · Операторлор жана жылдыруу',
      3: '3-дүйнө · Чебер-дебаггер',
    },
    guide: {
      modalTitle: '«КАТА = ФИЧА» оюнунун колдонмосу',
      modalSubtitle: 'Код эрежелери, NOT / AND операторлору жана Конструктор нускамасы',
      tabRules: 'Оюн эрежелери жана код',
      tabEditor: 'Конструктордо деңгээл түзүү нускамасы',
      coreTitle: 'Негизги идея',
      coreBefore: 'Деңгээлдин бардык мыйзамдары сөздөр түрүндө полдо солдон оңго же жогорудан төмөн жазылган. Ар бир сөз блогун түртсө болот! Үч блок катар тизилсе (мисалы ',
      coreCode: 'ДУБАЛ = ТОКТО',
      coreAfter: '), алар неон болуп күйөт — эреже иштейт. Бир блокту жылдырсаң — эреже дароо өчөт!',
      cards: [
        {
          title: 'СЕН / ЖЕҢИШ / ТОКТО / ТҮРТ / ТАРТ / АЛМАШ',
          colorClass: 'text-cyan-300',
          items: [
            { bold: 'СЕН' }, { text: ' объектисин башкарып ' }, { bold: 'ЖЕҢИШ' }, { text: ' объектисине тий. ' },
            { bold: 'ТҮРТ' }, { text: ' алдыга жылдырат, ' }, { bold: 'ТАРТ' }, { text: ' буюмду артыңдан сүйрөйт (туңгуюктан чыгарат!), ал эми ' },
            { bold: 'АЛМАШ' }, { text: ' объект менен орун алмашат (ТОКТО дубалынан да өтөт!).' },
          ],
        },
        {
          title: 'КОРКУН. / ЧӨКТҮР',
          colorClass: 'text-rose-300',
          items: [
            { bold: 'КОРКУН.' }, { text: ' тийгенде оюнчуну жок кылат. ' }, { bold: 'ЧӨКТҮР' },
            { text: ' (лава) өзүн да, ага түртүлгөн буюмду да жок кылат — куб же дубалдан көпүрө курса болот!' },
          ],
        },
        {
          title: 'АЧ + ЖАБЫК / ПОРТАЛ / УЧУУ',
          colorClass: 'text-amber-300',
          items: [
            { bold: 'АЧ' }, { text: ' буюму ' }, { bold: 'ЖАБЫК' },
            { text: ' эшикке тийгенде аны ачат (экөө тең жоголот). ' }, { bold: 'ПОРТАЛ' }, { text: ' порталдар арасында көчүрөт. ' },
            { bold: 'УЧУУ' }, { text: ' лава менен лазердин үстүнөн учуп өтүүгө жол берет.' },
          ],
        },
        {
          title: 'NOT, AND операторлору жана Айландыруу',
          colorClass: 'text-fuchsia-300',
          items: [
            { bold: 'ЛАЗЕР = NOT КОРКУН.' }, { text: ' бурчка бекитилген эрежени да жокко чыгарат! ' },
            { bold: 'БОТ = СЕН AND УЧУУ' }, { text: ' эки касиетти бир берет. ' },
            { bold: 'ЛАВА = ЖЕЛЕК' }, { text: ' бардык лаваны желекке айлантат!' },
          ],
        },
      ],
      ctrlControls: 'Башкаруу:',
      ctrlControlsVal: 'WASD / Жебелер / Свайп',
      ctrlUndo: 'Жүрүштү жокко чыгаруу:',
      ctrlRestart: 'Кайра баштоо:',
      step1Title: '1-кадам. Деңгээлдин милдеттүү минимуму',
      step1Intro: 'Талаада кеминде 2 активдүү эреже жана 2 объект болушу керек:',
      step1Bullets: [
        { before: '', bold: 'БОТ', mid: ' объектисин жана ', code: 'БОТ = СЕН', after: ' эрежесин кой (башкаруу үчүн).' },
        { before: '', bold: 'ЖЕЛЕК', mid: ' (же КАТА/КУБ) объектисин жана ', code: 'ЖЕЛЕК = ЖЕҢИШ', after: ' эрежесин кой.' },
      ],
      step2Title: '2-кадам. Эрежени бузулгус кылып бекитүү',
      step2Before: 'Эрежени картанын жогорку же төмөнкү четине такап кой (мисалы ',
      step2Code: 'x=8..10, y=6',
      step2After: ') же дубал менен курча — ошондо бот сөздөрдү жылдыра албайт. Чыныгы баш катырмалар ушинтип жасалат!',
      step3Title: '3-кадам. Мыкты баш катырмалардын рецепттери',
      step3Bullets: [
        {
          bold: 'NOT тузагы:',
          parts: [
            { text: ' бурчка ' }, { code: 'ЛАЗЕР = КОРКУН.' }, { text: ' бекит, ал эми бөлмөдө бош ' },
            { code: 'ЛАЗЕР' }, { text: ', ' }, { code: '=' }, { text: ', ' }, { code: 'NOT' }, { text: ', ' }, { code: 'КОРКУН.' }, { text: ' калтыр.' },
          ],
        },
        {
          bold: 'Дене алмаштыруу (КУБ = СЕН):',
          parts: [
            { text: ' БОТту дубал бөлмөгө кама, сыртка КУБ менен ЖЕЛЕК кой, ичине ' }, { code: 'КУБ' }, { text: ' сөзүн бер.' },
          ],
        },
        {
          bold: 'Кош кулпу:',
          parts: [
            { text: ' ЭШИК (' }, { code: 'ЭШИК = ЖАБЫК' }, { text: ' + ' }, { code: 'ТОКТО' },
            { text: ') жана ЛАВА (' }, { code: 'ЛАВА = ЧӨКТҮР' }, { text: ') кой, оюнчуга КУБ + КАТА жана ' }, { code: 'АЧ' }, { text: ' сөзүн бер.' },
          ],
        },
      ],
      step4Title: '4-кадам. Текшерүү жана досторго жөнөтүү',
      step4Parts: [
        { bold: '«Чечилишин текшерүү»' },
        { text: ' баскычын бас — ЖИ-солвер деңгээл өтүлөбү жана канча жүрүш керек экенин дароо текшерет! Андан кийин ' },
        { bold: '«Сынап ойноо»' }, { text: ', даяр болгондо ' }, { bold: '«Деңгээл коду»' },
        { text: ' басып класстын чатына жөнөт.' },
      ],
      btnGoToEditor: 'Конструкторго өтүү',
    },
  },
}

// Локализация всех 15 уровней кампании (RU / EN / KG)
export const CAMPAIGN_LEVEL_I18N: Record<number, Record<GameLang, { title: string; subtitle: string; hint: string }>> = {
  1: {
    ru: { title: 'Привет, Мир!', subtitle: 'Правила кода лежат прямо на поле. Дойди ботом до золотого флага.', hint: 'Используй стрелки или WASD — просто дойди до флага, пока работает ФЛАГ = ПОБЕДА.' },
    en: { title: 'Hello, World!', subtitle: 'Code rules sit right on the floor. Walk your bot to the golden flag.', hint: 'Use arrows or WASD — reach the flag while FLAG = WIN is active.' },
    kg: { title: 'Салам, Дүйнө!', subtitle: 'Код эрежелери полдо жатат. Бот менен алтын желекке жет.', hint: 'Жебелерди же WASD колдон — ЖЕЛЕК = ЖЕҢИШ иштеп турганда желекке бар.' },
  },
  2: {
    ru: { title: 'Выключи стену', subtitle: 'Флаг за сплошной стеной. Сломай правило, чтобы пройти сквозь неё!', hint: 'Сдвинь любое слово из цепочки СТЕНА = СТОП — стены перестанут блокировать бота.' },
    en: { title: 'Disable the Wall', subtitle: 'The flag is behind a solid wall. Break the rule to walk straight through!', hint: 'Push any word out of WALL = STOP — walls will stop blocking the bot.' },
    kg: { title: 'Дубалды өчүр', subtitle: 'Желек дубалдын артында. Андан өтүш үчүн эрежени буз!', hint: 'ДУБАЛ = ТОКТО тизмегинен бир сөздү жылдыр — дубалдар өткөрө баштайт.' },
  },
  3: {
    ru: { title: 'Назначь новую победу', subtitle: 'Флаг заперт в сейфе, а СТЕНА = СТОП не сломать. Перепиши цель!', hint: 'Подтолкни слово КУБ вместо ФЛАГ перед «= ПОБЕДА», чтобы собрать КУБ = ПОБЕДА, и наступи на куб.' },
    en: { title: 'Assign a New Win', subtitle: 'The flag is sealed in a vault and WALL = STOP is locked. Rewrite the goal!', hint: 'Push BOX in place of FLAG before "= WIN" to form BOX = WIN, then touch the box.' },
    kg: { title: 'Жаңы жеңишти дайында', subtitle: 'Желек сейфте камалган, ДУБАЛ = ТОКТО бузулбайт. Максатты өзгөрт!', hint: '«= ЖЕҢИШ» алдына ЖЕЛЕК ордуна КУБ сөзүн коюп, кубга тий.' },
  },
  4: {
    ru: { title: 'Хакни лазер', subtitle: 'Красный лазер уничтожит бота. Обезвредь защиту кодом.', hint: 'Разорви строку ЛАЗЕР = ОПАСНО, толкнув одно из слов, и спокойно пройди через выключенный лазер.' },
    en: { title: 'Hack the Laser', subtitle: 'The red laser destroys the bot. Disarm the defense with code.', hint: 'Break LASER = KILL by pushing one word, then walk safely past the powered-down laser.' },
    kg: { title: 'Лазерди буз', subtitle: 'Кызыл лазер ботту жок кылат. Коргоону код менен өчүр.', hint: 'ЛАЗЕР = КОРКУН. эрежесин бир сөзүн түртүп буз да, лазерден өтүп кет.' },
  },
  5: {
    ru: { title: 'БАГ = ФИЧА!', subtitle: 'Флага на карте вообще нет. Преврати опасные баги в победу!', hint: 'Сдвинь ОПАСНО и подставь вместо него ПОБЕДА, чтобы собрать БАГ = ПОБЕДА, затем коснись бага.' },
    en: { title: 'BUG = FEATURE!', subtitle: 'There is no flag anywhere. Turn the deadly bugs into your win condition!', hint: 'Push KILL away and slide WIN into its spot to make BUG = WIN, then touch a bug.' },
    kg: { title: 'КАТА = ФИЧА!', subtitle: 'Картада желек жок. Кооптуу каталарды жеңишке айлант!', hint: 'КОРКУН. ордуна ЖЕҢИШ коюп КАТА = ЖЕҢИШ түз да, катага тий.' },
  },
  6: {
    ru: { title: 'Мост из кубов', subtitle: 'ЛАВА = ТОПИТ замуровано в углу. Построй переправу через лаву!', hint: 'Протолкни куб прямо в лаву — лава потопит куб и исчезнет, открыв безопасный проход к флагу.' },
    en: { title: 'Cube Bridge', subtitle: 'LAVA = SINK is locked in the corner. Build a bridge across the lava!', hint: 'Push the box straight into the lava — both disappear, clearing a safe path to the flag.' },
    kg: { title: 'Кубдардан көпүрө', subtitle: 'ЛАВА = ЧӨКТҮР бурчта бекитилген. Лава аркылуу өтмөк кур!', hint: 'Кубду түз лавага түрт — экөө тең жок болуп, желекке коопсуз жол ачылат.' },
  },
  7: {
    ru: { title: 'Двойной агент', subtitle: 'Бот заперт в камере без выхода. Передай управление кубу снаружи!', hint: 'Замени БОТ на КУБ перед «= ТЫ» — управление перелетит на оранжевый куб снаружи, рядом с флагом.' },
    en: { title: 'Double Agent', subtitle: 'The bot is locked in a cell with no exit. Transfer control to the box outside!', hint: 'Swap BOT for BOX before "= YOU" — control jumps to the orange box outside near the flag.' },
    kg: { title: 'Кош агент', subtitle: 'Бот чыгуусу жок камерада камалган. Башкарууну сырттагы кубга өткөр!', hint: '«= СЕН» алдында БОТ ордуна КУБ кой — башкаруу сырттагы кубга өтөт.' },
  },
  8: {
    ru: { title: 'Алхимия кода', subtitle: 'Река опасной лавы перекрывает путь. Измени саму сущность лавы!', hint: 'Собери правило ЛАВА = ФЛАГ — вся лава на уровне мгновенно превратится в золотые флаги!' },
    en: { title: 'Code Alchemy', subtitle: 'A deadly lava river blocks the path. Rewrite what lava actually is!', hint: 'Assemble LAVA = FLAG — every lava tile instantly transforms into golden flags!' },
    kg: { title: 'Код алхимиясы', subtitle: 'Кооптуу лава дарыясы жолду тосуп турат. Лаванын өзүн өзгөрт!', hint: 'ЛАВА = ЖЕЛЕК эрежесин түз — бардык лава дароо алтын желектерге айланат!' },
  },
  9: {
    ru: { title: 'Ключ без ключа', subtitle: 'Дверь заперта, а ключа на карте нет. Сделай отмычкой куб!', hint: 'Собери КУБ = ОТКРОЙ (у куба уже есть ТОЛКАЙ) и протолкни куб в зелёную дверь — она откроется!' },
    en: { title: 'Keyless Unlock', subtitle: 'The door is locked and there is no key. Turn the box into your lockpick!', hint: 'Form BOX = OPEN (box is already PUSH) and shove the box into the green door to unlock it!' },
    kg: { title: 'Ачкычсыз ачуу', subtitle: 'Эшик жабык, картада ачкыч жок. Кубду ачкыч кыл!', hint: 'КУБ = АЧ эрежесин түз да, кубду жашыл эшикке түрт — эшик ачылат!' },
  },
  10: {
    ru: { title: 'Магия NOT', subtitle: 'ЛАЗЕР = ОПАСНО прибит намертво. Перекрой его оператором NOT!', hint: 'Вставь блок NOT между «=» и «ОПАСНО», чтобы получилось ЛАЗЕР = NOT ОПАСНО — лазеры отключатся!' },
    en: { title: 'Magic of NOT', subtitle: 'LASER = KILL is locked tight. Override it with the NOT operator!', hint: 'Slide NOT between "=" and "KILL" to form LASER = NOT KILL — all lasers shut down!' },
    kg: { title: 'NOT сыйкыры', subtitle: 'ЛАЗЕР = КОРКУН. бекем бекитилген. Аны NOT оператору менен өчүр!', hint: '«=» менен «КОРКУН.» ортосуна NOT кой — ЛАЗЕР = NOT КОРКУН. лазерлерди өчүрөт!' },
  },
  11: {
    ru: { title: 'Квантовый скачок', subtitle: 'Стену не пробить. Активируй порталы в обеих комнатах!', hint: 'Подтолкни ТЕЛЕПОРТ к «ПОРТАЛ =» и шагни в фиолетовый портал — бот перенесётся к флагу.' },
    en: { title: 'Quantum Leap', subtitle: 'The wall cannot be broken. Activate the portals in both rooms!', hint: 'Push TELE next to "PORTAL =" and step into the purple portal to warp to the flag.' },
    kg: { title: 'Кванттык секирик', subtitle: 'Дубалды бузууга болбойт. Эки бөлмөдөгү порталдарды иштет!', hint: '«ПОРТАЛ =» жанына ПОРТАЛ (касиет) сөзүн коюп, кызгылт көк порталга кир.' },
  },
  12: {
    ru: { title: 'Антигравитация (ПОЛЁТ)', subtitle: 'Вокруг флага раскалённая лава. Подключи боту режим полёта!', hint: 'Допиши AND ПОЛЁТ справа от «БОТ = ТЫ», чтобы получить БОТ = ТЫ AND ПОЛЁТ, и пролети над лавой!' },
    en: { title: 'Anti-Gravity (FLOAT)', subtitle: 'Molten lava surrounds the flag. Enable flight mode for your bot!', hint: 'Append AND FLOAT to "BOT = YOU" to form BOT = YOU AND FLOAT, then glide over the lava!' },
    kg: { title: 'Антигравитация (УЧУУ)', subtitle: 'Желектин тегереги лава. Ботко учуу режимин кош!', hint: '«БОТ = СЕН» оң жагына AND УЧУУ кошуп, лаванын үстүнөн учуп өт!' },
  },
  13: {
    ru: { title: 'Синхронный AND', subtitle: 'На уровне всего один знак «=». Управляй сразу ботом И кубом!', hint: 'Собери КУБ AND БОТ = ТЫ — куб в нижней комнате начнёт двигаться синхронно с ботом и дойдёт до флага.' },
    en: { title: 'Synchronized AND', subtitle: 'Only one "=" exists here. Control BOTH the bot and the box together!', hint: 'Build BOX AND BOT = YOU — the box in the bottom room moves in sync with you to reach the flag.' },
    kg: { title: 'Синхрондуу AND', subtitle: 'Деңгээлде бир эле «=» бар. Бот менен кубду чогуу башкар!', hint: 'КУБ AND БОТ = СЕН түз — төмөнкү бөлмөдөгү куб бот менен чогуу жылып желекке жетет.' },
  },
  14: {
    ru: { title: 'Двойная преграда', subtitle: 'Дверь заперта, а за ней лава. Один объект откроет дверь, второй погасит лаву!', hint: 'Сделай БАГ = ОТКРОЙ, протолкни баг в дверь (она откроется), затем протолкни куб в лаву и пройди к флагу!' },
    en: { title: 'Double Barrier', subtitle: 'A locked door guards a lava pit. One object unlocks the door, the other clears the lava!', hint: 'Make BUG = OPEN, push the bug into the door, then push the box into the lava to reach the flag!' },
    kg: { title: 'Кош тоскоолдук', subtitle: 'Эшик жабык, артында лава. Бир объект эшикти ачат, экинчиси лаваны өчүрөт!', hint: 'КАТА = АЧ түзүп катаны эшикке түрт, андан кийин кубду лавага түртүп желекке өт!' },
  },
  15: {
    ru: { title: 'Финальный Босс-Хак', subtitle: 'Лазеры охраняют портал, а стены — сейф с флагом. Взломай всё!', hint: '1) Толкни ТЕЛЕПОРТ вверх к ПОРТАЛ =; 2) Вставь NOT в ЛАЗЕР = NOT ОПАСНО; 3) Пройди через лазер в портал к флагу!' },
    en: { title: 'Final Boss Hack', subtitle: 'Lasers guard the portal and walls seal the flag vault. Hack everything!', hint: '1) Push TELE up to PORTAL =; 2) Insert NOT into LASER = NOT KILL; 3) Walk past the laser into the portal!' },
    kg: { title: 'Финалдык Босс-Хак', subtitle: 'Лазерлер порталды, дубалдар желек сейфин коргойт. Баарын буз!', hint: '1) ПОРТАЛ = жанына ПОРТАЛ кой; 2) ЛАЗЕР = NOT КОРКУН. түз; 3) Лазерден өтүп порталга кир!' },
  },
}
