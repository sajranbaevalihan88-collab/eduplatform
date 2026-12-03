import { type EntityKind } from './bugFeatureEngine'

export interface BugLevelDef {
  id: number
  world: 1 | 2 | 3
  worldName: string
  title: string
  subtitle: string
  hint: string
  parMoves: number
  width: number
  height: number
  entities: Array<{ kind: EntityKind; x: number; y: number }>
}

const CHAR_MAP: Record<string, EntityKind> = {
  '#': 'obj:wall',
  'B': 'obj:bot',
  'F': 'obj:flag',
  'C': 'obj:box',
  'L': 'obj:laser',
  'V': 'obj:lava',
  'K': 'obj:key',
  'D': 'obj:door',
  'G': 'obj:bug',
  'P': 'obj:portal',
}

function buildLevel(
  meta: Omit<BugLevelDef, 'width' | 'height' | 'entities'>,
  rows: string[],
  words: Array<[number, number, EntityKind]>
): BugLevelDef {
  const height = rows.length
  const width = Math.max(...rows.map(r => r.length))
  const entities: Array<{ kind: EntityKind; x: number; y: number }> = []
  for (let y = 0; y < height; y++) {
    const row = rows[y]
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]
      const mapped = CHAR_MAP[ch]
      if (mapped) entities.push({ kind: mapped, x, y })
    }
  }
  for (const [x, y, kind] of words) {
    entities.push({ kind, x, y })
  }
  return { ...meta, width, height, entities }
}

const W1 = 'Мир 1 · Основы взлома'
const W2 = 'Мир 2 · Операторы и сдвиг'
const W3 = 'Мир 3 · Мастер-дебаггер'

export const BUG_LEVELS: BugLevelDef[] = [
  // ─── МИР 1: ОСНОВЫ ВЗЛОМА ────────────────────────────────────────────────
  buildLevel(
    {
      id: 1,
      world: 1,
      worldName: W1,
      title: 'Привет, Мир!',
      subtitle: 'Правила кода лежат прямо на поле. Дойди ботом до золотого флага.',
      hint: 'Используй стрелки или WASD — просто дойди до флага, пока работает ФЛАГ = ПОБЕДА.',
      parMoves: 4,
    },
    [
      '...........',
      '.#########.',
      '.#.......#.',
      '.#.B...F.#.',
      '.#.......#.',
      '.#########.',
      '...........',
    ],
    [
      [1, 0, 'w_noun:bot'], [2, 0, 'w_op:is'], [3, 0, 'w_prop:you'],
      [7, 0, 'w_noun:flag'], [8, 0, 'w_op:is'], [9, 0, 'w_prop:win'],
      [4, 6, 'w_noun:wall'], [5, 6, 'w_op:is'], [6, 6, 'w_prop:stop'],
    ]
  ),

  buildLevel(
    {
      id: 2,
      world: 1,
      worldName: W1,
      title: 'Выключи стену',
      subtitle: 'Флаг за сплошной стеной. Сломай правило, чтобы пройти сквозь неё!',
      hint: 'Сдвинь любое слово из цепочки СТЕНА = СТОП — стены перестанут блокировать бота.',
      parMoves: 10,
    },
    [
      '.....#.....',
      '.....#.....',
      '.B...#..F..',
      '.....#.....',
      '.....#.....',
      '.....#.....',
      '.....#.....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [1, 4, 'w_noun:wall'], [2, 4, 'w_op:is'], [3, 4, 'w_prop:stop'],
    ]
  ),

  buildLevel(
    {
      id: 3,
      world: 1,
      worldName: W1,
      title: 'Назначь новую победу',
      subtitle: 'Флаг заперт в сейфе, а СТЕНА = СТОП не сломать. Перепиши цель!',
      hint: 'Подтолкни слово КУБ вместо ФЛАГ перед «= ПОБЕДА», чтобы собрать КУБ = ПОБЕДА, и наступи на куб.',
      parMoves: 9,
    },
    [
      '.......###.',
      '.......#F#.',
      '.B...C.###.',
      '...........',
      '...........',
      '...........',
      '...........',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 6, 'w_noun:wall'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:stop'],
      [3, 4, 'w_noun:flag'], [4, 4, 'w_op:is'], [5, 4, 'w_prop:win'],
      [3, 5, 'w_noun:box'],
    ]
  ),

  buildLevel(
    {
      id: 4,
      world: 1,
      worldName: W1,
      title: 'Хакни лазер',
      subtitle: 'Красный лазер уничтожит бота. Обезвредь защиту кодом.',
      hint: 'Разорви строку ЛАЗЕР = ОПАСНО, толкнув одно из слов, и спокойно пройди через выключенный лазер.',
      parMoves: 10,
    },
    [
      '.....L.....',
      '.....L.....',
      '.B...L..F..',
      '.....L.....',
      '.....L.....',
      '.....L.....',
      '.....L.....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [1, 4, 'w_noun:laser'], [2, 4, 'w_op:is'], [3, 4, 'w_prop:kill'],
    ]
  ),

  buildLevel(
    {
      id: 5,
      world: 1,
      worldName: W1,
      title: 'БАГ = ФИЧА!',
      subtitle: 'Флага на карте вообще нет. Преврати опасные баги в победу!',
      hint: 'Сдвинь ОПАСНО и подставь вместо него ПОБЕДА, чтобы собрать БАГ = ПОБЕДА, затем коснись бага.',
      parMoves: 10,
    },
    [
      '.........',
      '......GG.',
      '.B....GG.',
      '.........',
      '.........',
      '.........',
      '.........',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [2, 3, 'w_noun:bug'], [3, 3, 'w_op:is'], [4, 3, 'w_prop:kill'],
      [4, 4, 'w_prop:win'],
    ]
  ),

  // ─── МИР 2: ОПЕРАТОРЫ И СДВИГ ────────────────────────────────────────────
  buildLevel(
    {
      id: 6,
      world: 2,
      worldName: W2,
      title: 'Мост из кубов',
      subtitle: 'ЛАВА = ТОПИТ замуровано в углу. Построй переправу через лаву!',
      hint: 'Протолкни куб прямо в лаву — лава потопит куб и исчезнет, открыв безопасный проход к флагу.',
      parMoves: 10,
    },
    [
      '.....V.....',
      '.....V.....',
      '.B...V..F..',
      '...C.V.....',
      '.....V.....',
      '.....V.....',
      '.....V.....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [8, 6, 'w_noun:lava'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:sink'],
      [1, 5, 'w_noun:box'], [2, 5, 'w_op:is'], [3, 5, 'w_prop:push'],
    ]
  ),

  buildLevel(
    {
      id: 7,
      world: 2,
      worldName: W2,
      title: 'Двойной агент',
      subtitle: 'Бот заперт в камере без выхода. Передай управление кубу снаружи!',
      hint: 'Замени БОТ на КУБ перед «= ТЫ» — управление перелетит на оранжевый куб снаружи, рядом с флагом.',
      parMoves: 10,
    },
    [
      '...........',
      '.######....',
      '.#B...#.C.F',
      '.#....#....',
      '.#....#....',
      '.#....#....',
      '.######....',
    ],
    [
      [0, 0, 'w_noun:wall'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:stop'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      // Внутри камеры 4x4 (x=2..5, y=2..5):
      [3, 3, 'w_noun:bot'], [4, 3, 'w_op:is'], [5, 3, 'w_prop:you'],
      [3, 4, 'w_noun:box'],
    ]
  ),

  buildLevel(
    {
      id: 8,
      world: 2,
      worldName: W2,
      title: 'Алхимия кода',
      subtitle: 'Река опасной лавы перекрывает путь. Измени саму сущность лавы!',
      hint: 'Собери правило ЛАВА = ФЛАГ — вся лава на уровне мгновенно превратится в золотые флаги!',
      parMoves: 9,
    },
    [
      '......V....',
      '......V....',
      '..B...V....',
      '......V....',
      '......V....',
      '......V....',
      '......V....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:lava'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:kill'],
      [8, 6, 'w_noun:flag'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:win'],
      [2, 4, 'w_noun:lava'], [3, 4, 'w_op:is'], [4, 5, 'w_noun:flag'],
    ]
  ),

  buildLevel(
    {
      id: 9,
      world: 2,
      worldName: W2,
      title: 'Ключ без ключа',
      subtitle: 'Дверь заперта, а ключа на карте нет. Сделай отмычкой куб!',
      hint: 'Собери КУБ = ОТКРОЙ (у куба уже есть ТОЛКАЙ) и протолкни куб в зелёную дверь — она откроется!',
      parMoves: 14,
    },
    [
      '......#....',
      '......#....',
      '.B..C.D..F.',
      '......#....',
      '......#....',
      '......#....',
      '......#....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [8, 4, 'w_noun:wall'], [9, 4, 'w_op:is'], [10, 4, 'w_prop:stop'],
      [8, 5, 'w_noun:door'], [9, 5, 'w_op:is'], [10, 5, 'w_prop:stop'],
      [8, 6, 'w_noun:door'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:shut'],
      [0, 6, 'w_noun:box'], [1, 6, 'w_op:is'], [2, 6, 'w_prop:push'],
      // В открытой комнате:
      [2, 4, 'w_noun:box'], [3, 4, 'w_op:is'], [4, 5, 'w_prop:open'],
    ]
  ),

  buildLevel(
    {
      id: 10,
      world: 2,
      worldName: W2,
      title: 'Магия NOT',
      subtitle: 'ЛАЗЕР = ОПАСНО прибит намертво. Перекрой его оператором NOT!',
      hint: 'Вставь блок NOT между «=» и «ОПАСНО», чтобы получилось ЛАЗЕР = NOT ОПАСНО — лазеры отключатся!',
      parMoves: 12,
    },
    [
      '......L....',
      '......L....',
      '......L..F.',
      '......L....',
      '......L....',
      '...B..L....',
      '......L....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [8, 6, 'w_noun:laser'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:kill'],
      [1, 3, 'w_noun:laser'], [2, 3, 'w_op:is'], [4, 3, 'w_prop:kill'],
      [3, 4, 'w_op:not'],
    ]
  ),

  // ─── МИР 3: МАСТЕР-ДЕБАГГЕР ──────────────────────────────────────────────
  buildLevel(
    {
      id: 11,
      world: 3,
      worldName: W3,
      title: 'Квантовый скачок',
      subtitle: 'Стену не пробить. Активируй порталы в обеих комнатах!',
      hint: 'Подтолкни ТЕЛЕПОРТ к «ПОРТАЛ =» и шагни в фиолетовый портал — бот перенесётся к флагу.',
      parMoves: 10,
    },
    [
      '.....#.....',
      '.....#.....',
      '.B.P.#.P.F.',
      '.....#.....',
      '.....#.....',
      '.....#.....',
      '.....#.....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [8, 6, 'w_noun:wall'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:stop'],
      [1, 4, 'w_noun:portal'], [2, 4, 'w_op:is'], [3, 5, 'w_prop:tele'],
    ]
  ),

  buildLevel(
    {
      id: 12,
      world: 3,
      worldName: W3,
      title: 'Антигравитация (ПОЛЁТ)',
      subtitle: 'Вокруг флага раскалённая лава. Подключи боту режим полёта!',
      hint: 'Допиши AND ПОЛЁТ справа от «БОТ = ТЫ», чтобы получить БОТ = ТЫ AND ПОЛЁТ, и пролети над лавой!',
      parMoves: 12,
    },
    [
      '...........',
      '......VVVVV',
      '......V...V',
      '......V.F.V',
      '......V...V',
      '......VVVVV',
      '...........',
    ],
    [
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [0, 6, 'w_noun:lava'], [1, 6, 'w_op:is'], [2, 6, 'w_prop:kill'],
      [1, 2, 'w_noun:bot'], [2, 2, 'w_op:is'], [3, 2, 'w_prop:you'],
      [4, 4, 'w_op:and'], [5, 3, 'w_prop:float'],
      [1, 4, 'obj:bot'],
    ]
  ),

  buildLevel(
    {
      id: 13,
      world: 3,
      worldName: W3,
      title: 'Синхронный AND',
      subtitle: 'На уровне всего один знак «=». Управляй сразу ботом И кубом!',
      hint: 'Собери КУБ AND БОТ = ТЫ — куб в нижней комнате начнёт двигаться синхронно с ботом и дойдёт до флага.',
      parMoves: 15,
    },
    [
      '...........',
      '.B.........',
      '...........',
      '...........',
      '...........',
      '###########',
      '.C.......F.',
    ],
    [
      [8, 0, 'w_noun:wall'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:stop'],
      [4, 0, 'w_noun:flag'], [5, 0, 'w_op:is'], [6, 0, 'w_prop:win'],
      // БОТ = ТЫ в верхней комнате с местом слева и снизу:
      [4, 2, 'w_noun:bot'], [5, 2, 'w_op:is'], [6, 2, 'w_prop:you'],
      [2, 3, 'w_noun:box'], [3, 3, 'w_op:and'],
    ]
  ),

  buildLevel(
    {
      id: 14,
      world: 3,
      worldName: W3,
      title: 'Двойная преграда',
      subtitle: 'Дверь заперта, а за ней лава. Один объект откроет дверь, второй погасит лаву!',
      hint: 'Сделай БАГ = ОТКРОЙ, протолкни баг в дверь (она откроется), затем протолкни куб в лаву и пройди к флагу!',
      parMoves: 15,
    },
    [
      '......#....',
      '......#....',
      '.B.C.GDVF..',
      '......##...',
      '......#....',
      '......#....',
      '......#....',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [8, 3, 'w_noun:wall'], [9, 3, 'w_op:is'], [10, 3, 'w_prop:stop'],
      [8, 4, 'w_noun:door'], [9, 4, 'w_op:is'], [10, 4, 'w_prop:stop'],
      [8, 5, 'w_noun:door'], [9, 5, 'w_op:is'], [10, 5, 'w_prop:shut'],
      [8, 6, 'w_noun:lava'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:sink'],
      [0, 6, 'w_noun:box'], [1, 6, 'w_op:is'], [2, 6, 'w_prop:push'],
      [3, 0, 'w_noun:bug'], [4, 0, 'w_op:is'], [5, 0, 'w_prop:push'],
      // Открываем дверь багом:
      [2, 4, 'w_noun:bug'], [3, 4, 'w_op:is'], [4, 5, 'w_prop:open'],
    ]
  ),

  buildLevel(
    {
      id: 15,
      world: 3,
      worldName: W3,
      title: 'Финальный Босс-Хак',
      subtitle: 'Лазеры охраняют портал, а стены — сейф с флагом. Взломай всё!',
      hint: '1) Толкни ТЕЛЕПОРТ вверх к ПОРТАЛ =; 2) Вставь NOT в ЛАЗЕР = NOT ОПАСНО; 3) Пройди через лазер в портал к флагу!',
      parMoves: 10,
    },
    [
      '.....L.#...',
      '.....L.#...',
      '.....LP#PF.',
      '.....L.#...',
      '.....L.#...',
      '.....L.#...',
      '..B..L.#...',
    ],
    [
      [0, 0, 'w_noun:bot'], [1, 0, 'w_op:is'], [2, 0, 'w_prop:you'],
      [8, 0, 'w_noun:flag'], [9, 0, 'w_op:is'], [10, 0, 'w_prop:win'],
      [8, 5, 'w_noun:wall'], [9, 5, 'w_op:is'], [10, 5, 'w_prop:stop'],
      [8, 6, 'w_noun:laser'], [9, 6, 'w_op:is'], [10, 6, 'w_prop:kill'],
      // Блоки слева от лазера (x=0..4):
      [1, 2, 'w_noun:laser'], [2, 2, 'w_op:is'], [4, 2, 'w_prop:kill'],
      [3, 3, 'w_op:not'],
      [0, 4, 'w_noun:portal'], [1, 4, 'w_op:is'], [2, 5, 'w_prop:tele'],
    ]
  ),
]

// ─── КОДИРОВАНИЕ / ДЕКОДИРОВАНИЕ ПОЛЬЗОВАТЕЛЬСКИХ УРОВНЕЙ (ДЛЯ РЕДАКТОРА) ────
export interface CustomLevelPayload {
  title: string
  width: number
  height: number
  entities: Array<{ kind: EntityKind; x: number; y: number }>
}

export function encodeCustomLevel(lvl: CustomLevelPayload): string {
  const json = JSON.stringify({
    t: lvl.title.slice(0, 40),
    w: lvl.width,
    h: lvl.height,
    e: lvl.entities.map(item => [item.kind, item.x, item.y]),
  })
  try {
    return btoa(unescape(encodeURIComponent(json)))
  } catch {
    return ''
  }
}

export function decodeCustomLevel(code: string): CustomLevelPayload | null {
  try {
    const raw = decodeURIComponent(escape(atob(code.trim())))
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.w !== 'number' || typeof parsed.h !== 'number' || !Array.isArray(parsed.e)) {
      return null
    }
    const width = Math.max(5, Math.min(14, Math.floor(parsed.w)))
    const height = Math.max(5, Math.min(10, Math.floor(parsed.h)))
    const entities: Array<{ kind: EntityKind; x: number; y: number }> = []
    for (const row of parsed.e) {
      if (!Array.isArray(row) || row.length < 3) continue
      const kind = String(row[0]) as EntityKind
      const x = Math.floor(Number(row[1]))
      const y = Math.floor(Number(row[2]))
      if (x >= 0 && x < width && y >= 0 && y < height && (kind.startsWith('obj:') || kind.startsWith('w_'))) {
        entities.push({ kind, x, y })
      }
    }
    return {
      title: String(parsed.t || 'Свой уровень').slice(0, 40),
      width,
      height,
      entities,
    }
  } catch {
    return null
  }
}
