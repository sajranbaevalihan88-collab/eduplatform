// Процедурный генератор уровней для «БАГ = ФИЧА»:
// • 60 уникальных головоломных архетипов (14 Лёгкий + 16 Средний + 16 Хардкор + 14 💀 Эксперт)
// • Настоящая многоходовая сложность: общий знак «=», проталкивание слов в портал, перекрёстки правил (кроссворд),
//   PULL (ТЯНИ) из тупиков, SWAP (ОБМЕН) сквозь стены и лаву, алхимия порталов и ключей, синхронный удалённый компилятор!
// • Умный Shuffle-Bag v4: колода без повторений + история архетипов/раскладок + разбавление сложности
// • Полная локализация RU / EN / KG прямо в генераторе + быстрый A*-солвер для Конструктора и автотестов

import {
  createInitialState, getObjNoun, isWordEntity, parseRules, stepMove,
  type EntityKind, type GameLang, type GameState,
} from './bugFeatureEngine'
import type { BugLevelDef } from './bugFeatureLevels'

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert'

export interface SolveResult {
  solved: boolean
  moves: number
  path: string
  explored: number
}

export interface LocalizedMeta {
  title: string
  subtitle: string
  hint: string
}

export interface GeneratedLevel extends BugLevelDef {
  difficulty: Difficulty
  archetypeId: string
  seed: number
  seedCode: string
  i18n: Record<GameLang, LocalizedMeta>
}

const DIRS: Array<[number, number, string]> = [
  [1, 0, 'R'],
  [-1, 0, 'L'],
  [0, 1, 'D'],
  [0, -1, 'U'],
]

function hashDynamic(s: GameState): string {
  const arr: string[] = new Array(s.entities.length)
  for (let i = 0; i < s.entities.length; i++) {
    const e = s.entities[i]
    arr[i] = `${e.kind}@${e.x},${e.y}`
  }
  arr.sort()
  return arr.join('|')
}

function scoreState(s: GameState, baseRuleSet: Set<string>): number {
  const parsed = parseRules(s.width, s.height, s.entities)
  const yous: Array<{ x: number; y: number }> = []
  const wins: Array<{ x: number; y: number }> = []
  const words: Array<{ x: number; y: number }> = []
  for (const e of s.entities) {
    if (isWordEntity(e.kind)) {
      words.push(e)
      continue
    }
    const n = getObjNoun(e.kind)
    if (!n) continue
    if (parsed.propsByNoun[n].has('you')) yous.push(e)
    if (parsed.propsByNoun[n].has('win')) wins.push(e)
  }
  let minDist = 24
  for (const y of yous) {
    for (const w of wins) {
      const d = Math.abs(y.x - w.x) + Math.abs(y.y - w.y)
      if (d < minDist) minDist = d
    }
  }
  if (wins.length === 0 && yous.length > 0 && words.length > 0) {
    // Когда WIN ещё не собрано, тянемся к ближайшим словесным блокам
    let wd = 20
    for (const y of yous) {
      for (const w of words) {
        const d = Math.abs(y.x - w.x) + Math.abs(y.y - w.y)
        if (d < wd) wd = d
      }
    }
    minDist = wd + 6
  }
  let ruleDiff = 0
  for (const r of s.rules) {
    if (!baseRuleSet.has(r.label)) ruleDiff += 2.2
  }
  for (const old of baseRuleSet) {
    if (!s.rules.some(r => r.label === old)) ruleDiff += 0.9
  }
  return s.moves * 1.08 + minDist - ruleDiff * 4.2
}

/** Быстрый эвристический A*-решатель (используется в Конструкторе «Проверить решаемость» и в автотестах). */
export function solveLevelBFS(
  width: number,
  height: number,
  entities: Array<{ kind: EntityKind; x: number; y: number }>,
  maxNodes = 25000
): SolveResult {
  const init = createInitialState(width, height, entities)
  if (init.won) return { solved: true, moves: 0, path: '', explored: 1 }
  if (init.dead) return { solved: false, moves: 0, path: '', explored: 1 }

  const baseRuleSet = new Set(init.rules.map(r => r.label))
  const visited = new Set<string>([hashDynamic(init)])

  type Node = { state: GameState; path: string; prio: number }
  const heap: Node[] = [{ state: init, path: '', prio: scoreState(init, baseRuleSet) }]
  const pushHeap = (node: Node) => {
    heap.push(node)
    let i = heap.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (heap[p].prio <= heap[i].prio) break
        ;[heap[p], heap[i]] = [heap[i], heap[p]]
      i = p
    }
  }
  const popHeap = (): Node => {
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length > 0) {
      heap[0] = last
      let i = 0
      const len = heap.length
      while (true) {
        let best = i
        const l = i * 2 + 1
        const r = i * 2 + 2
        if (l < len && heap[l].prio < heap[best].prio) best = l
        if (r < len && heap[r].prio < heap[best].prio) best = r
        if (best === i) break
          ;[heap[i], heap[best]] = [heap[best], heap[i]]
        i = best
      }
    }
    return top
  }

  let explored = 0
  while (heap.length > 0 && explored < maxNodes) {
    const { state, path } = popHeap()
    explored++
    for (const [dx, dy, ch] of DIRS) {
      const { next, moved } = stepMove(state, dx, dy)
      if (!moved || next.dead) continue
      if (next.won) {
        return { solved: true, moves: path.length + 1, path: path + ch, explored }
      }
      const h = hashDynamic(next)
      if (!visited.has(h)) {
        visited.add(h)
        pushHeap({ state: next, path: path + ch, prio: scoreState(next, baseRuleSet) })
      }
    }
  }
  return { solved: false, moves: 0, path: '', explored }
}

function makeRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

type RawEnt = { kind: EntityKind; x: number; y: number }

class GridBuilder {
  width: number
  height: number
  list: RawEnt[] = []

  constructor(w = 11, h = 7) {
    this.width = w
    this.height = h
  }

  put(kind: EntityKind, x: number, y: number) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return
    this.list.push({ kind, x, y })
  }

  putH(x: number, y: number, kinds: EntityKind[]) {
    kinds.forEach((k, i) => this.put(k, x + i, y))
  }

  putV(x: number, y: number, kinds: EntityKind[]) {
    kinds.forEach((k, i) => this.put(k, x, y + i))
  }

  col(kind: EntityKind, x: number, y0 = 0, y1 = this.height - 1, skipY?: number) {
    for (let y = y0; y <= y1; y++) {
      if (skipY !== undefined && y === skipY) continue
      this.put(kind, x, y)
    }
  }

  row(kind: EntityKind, y: number, x0 = 0, x1 = this.width - 1, skipX?: number) {
    for (let x = x0; x <= x1; x++) {
      if (skipX !== undefined && x === skipX) continue
      this.put(kind, x, y)
    }
  }
}

/** Отражает карту по вертикали (горизонтальные правила сохраняют направление слева направо!). */
function flipVertical(h: number, ents: RawEnt[]): RawEnt[] {
  return ents.map(e => ({ ...e, y: h - 1 - e.y }))
}

interface Draft {
  archetypeId: string
  i18n: Record<GameLang, LocalizedMeta>
  w: number
  h: number
  ents: RawEnt[]
  estPar: number
  allowFlip?: boolean
}

// ============================================================================
// 1. ЛЁГКИЙ УРОВЕНЬ (8 уникальных базовых механик, 11×7, 8–14 ходов)
// ============================================================================

function genEasyWallBreach(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const barX = randInt(rng, 5, 6)
  g.col('obj:wall', barX)
  const gapY = randInt(rng, 2, 4)
  g.col('obj:wall', barX + 2, 1, 5, gapY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])

  const ruleY = randInt(rng, 3, 5)
  const ruleX = randInt(rng, 1, Math.max(1, barX - 4))
  g.putH(ruleX, ruleY, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  g.put('obj:bot', randInt(rng, 0, 2), randInt(rng, 1, 2))
  g.put('obj:flag', 10, randInt(rng, 1, 5))

  return {
    archetypeId: 'easy_wall_breach',
    i18n: {
      ru: { title: 'Пролом в стене', subtitle: 'Сломай правило преграды, сдвинув один блок, и дойди до флага.', hint: 'Разорви правило СТЕНА = СТОП — бот сможет пройти прямо сквозь стены.' },
      en: { title: 'Breach the Wall', subtitle: 'Break the wall rule by pushing one word block, then reach the flag.', hint: 'Break WALL = STOP — your bot will pass right through solid walls.' },
      kg: { title: 'Дубалдагы жарака', subtitle: 'Бир блокту түртүп дубал эрежесин буз да, желекке жет.', hint: 'ДУБАЛ = ТОКТО эрежесин үз — бот дубалдан өтүп кетет.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 11, allowFlip: true,
  }
}

function genEasyLaserHack(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const barX = randInt(rng, 5, 6)
  g.col('obj:laser', barX)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])

  const ruleY = randInt(rng, 3, 5)
  const ruleX = randInt(rng, 1, Math.max(1, barX - 4))
  g.putH(ruleX, ruleY, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])

  g.put('obj:bot', randInt(rng, 0, 2), randInt(rng, 1, 2))
  g.put('obj:flag', randInt(rng, barX + 2, 10), randInt(rng, 2, 5))

  return {
    archetypeId: 'easy_laser_hack',
    i18n: {
      ru: { title: 'Лазерный заслон', subtitle: 'Красный лазер опасен! Разорви правило защиты и пройди к флагу.', hint: 'Сдвинь любое слово в строке ЛАЗЕР = ОПАСНО — лучи сразу погаснут.' },
      en: { title: 'Laser Barrier', subtitle: 'Red lasers are lethal! Break the defense rule and walk to the flag.', hint: 'Push any word out of LASER = KILL — the beams immediately power down.' },
      kg: { title: 'Лазер тосмосу', subtitle: 'Кызыл лазер кооптуу! Коргоо эрежесин бузуп желекке өт.', hint: 'ЛАЗЕР = КОРКУН. сабынан бир сөздү жылдыр — нурлар дароо өчөт.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 11, allowFlip: true,
  }
}

function genEasyLavaBridge(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const lavaX = randInt(rng, 5, 6)
  g.col('obj:lava', lavaX)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 6, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(0, 6, ['w_noun:box', 'w_op:is', 'w_prop:push'])

  const boxY = randInt(rng, 2, 4)
  g.put('obj:box', randInt(rng, 2, lavaX - 2), boxY)
  g.put('obj:bot', randInt(rng, 0, 1), boxY === 2 ? 4 : 2)
  g.put('obj:flag', randInt(rng, lavaX + 2, 10), randInt(rng, 2, 4))

  return {
    archetypeId: 'easy_lava_bridge',
    i18n: {
      ru: { title: 'Мост через лаву', subtitle: 'ЛАВА = ТОПИТ заблокировано. Используй куб, чтобы погасить лаву!', hint: 'Протолкни куб прямо в лаву — обе клетки исчезнут, и откроется безопасный проход.' },
      en: { title: 'Bridge Over Lava', subtitle: 'LAVA = SINK is locked. Push the box into the lava to clear a bridge!', hint: 'Shove the box straight into a lava tile — both vanish, opening a safe path.' },
      kg: { title: 'Лава аркылуу көпүрө', subtitle: 'ЛАВА = ЧӨКТҮР бекитилген. Лаваны өчүрүү үчүн кубду колдон!', hint: 'Кубду түз лавага түрт — экөө тең жоголуп, коопсуз өтмөк ачылат.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 10, allowFlip: true,
  }
}

function genEasyBugIsWin(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])

  const ry = randInt(rng, 2, 4)
  g.putH(2, ry, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])
  g.put('w_prop:win', 4, ry === 4 ? 2 : ry + 1)

  g.put('obj:bot', randInt(rng, 0, 1), ry === 2 ? 5 : 2)
  const bx = randInt(rng, 7, 9)
  const by = randInt(rng, 2, 4)
  g.put('obj:bug', bx, by)
  g.put('obj:bug', bx, by + 1)

  return {
    archetypeId: 'easy_bug_is_win',
    i18n: {
      ru: { title: 'БАГ = ФИЧА!', subtitle: 'Флага нет вообще. Сделай опасный баг условием победы!', hint: 'Вытолкни ОПАСНО и поставь вместо него ПОБЕДА -> БАГ = ПОБЕДА, затем коснись бага.' },
      en: { title: 'BUG = FEATURE!', subtitle: 'There is no flag here. Turn the deadly bug into your win condition!', hint: 'Push KILL away and slide WIN into its spot -> BUG = WIN, then touch a bug.' },
      kg: { title: 'КАТА = ФИЧА!', subtitle: 'Картада желек жок. Кооптуу катаны жеңиш шартына айлант!', hint: 'КОРКУН. ордуна ЖЕҢИШ коюп КАТА = ЖЕҢИШ түз да, катага тий.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 10, allowFlip: true,
  }
}

function genEasyNewTarget(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const target: 'box' | 'key' = rng() > 0.5 ? 'box' : 'key'

  g.put('obj:wall', 8, 1); g.put('obj:wall', 9, 1); g.put('obj:wall', 10, 1)
  g.put('obj:wall', 8, 2); g.put('obj:flag', 9, 2); g.put('obj:wall', 10, 2)
  g.put('obj:wall', 8, 3); g.put('obj:wall', 9, 3); g.put('obj:wall', 10, 3)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  const ry = randInt(rng, 3, 4)
  g.putH(3, ry, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.put(target === 'box' ? 'w_noun:box' : 'w_noun:key', 3, ry + 1)

  g.put('obj:bot', randInt(rng, 0, 1), randInt(rng, 1, 3))
  g.put(target === 'box' ? 'obj:box' : 'obj:key', randInt(rng, 5, 6), randInt(rng, 1, 2))

  return {
    archetypeId: 'easy_new_target',
    i18n: {
      ru: {
        title: 'Сейф с флагом',
        subtitle: 'Флаг в закрытом сейфе. Переназначь ПОБЕДА на доступный объект!',
        hint: target === 'box' ? 'Подтолкни слово КУБ вместо ФЛАГ перед «= ПОБЕДА» и коснись куба.' : 'Подтолкни слово КЛЮЧ вместо ФЛАГ перед «= ПОБЕДА» и коснись ключа.',
      },
      en: {
        title: 'Sealed Flag Vault',
        subtitle: 'The flag is locked inside a vault. Reassign WIN to an accessible object!',
        hint: target === 'box' ? 'Push BOX in place of FLAG before "= WIN", then touch the box.' : 'Push KEY in place of FLAG before "= WIN", then touch the key.',
      },
      kg: {
        title: 'Желек сейфи',
        subtitle: 'Желек жабык сейфте. ЖЕҢИШ шартын жеткиликтүү объектке котор!',
        hint: target === 'box' ? '«= ЖЕҢИШ» алдына ЖЕЛЕК ордуна КУБ коюп, кубга тий.' : '«= ЖЕҢИШ» алдына ЖЕЛЕК ордуна АЧКЫЧ коюп, ачкычка тий.',
      },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 10, allowFlip: true,
  }
}

function genEasyFirstPortal(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const wallX = randInt(rng, 5, 6)
  g.col('obj:wall', wallX)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  g.put('obj:portal', randInt(rng, 2, wallX - 2), randInt(rng, 1, 2))
  g.put('obj:portal', wallX + 2, randInt(rng, 2, 4))
  g.put('obj:flag', 10, randInt(rng, 2, 4))

  g.put('w_noun:portal', 1, 4)
  g.put('w_op:is', 2, 4)
  g.put('w_prop:tele', 3, 5)
  g.put('obj:bot', 0, randInt(rng, 2, 4))

  return {
    archetypeId: 'easy_first_portal',
    i18n: {
      ru: { title: 'Первый портал', subtitle: 'Стену не сломать — включи порталы и телепортируйся к флагу!', hint: 'Подтолкни ТЕЛЕПОРТ вверх к «ПОРТАЛ =» и шагни в фиолетовый портал.' },
      en: { title: 'First Portal', subtitle: 'The wall cannot be broken — power up the portals and warp to the flag!', hint: 'Push TELE up next to "PORTAL =" and step into the purple portal.' },
      kg: { title: 'Биринчи портал', subtitle: 'Дубал бузулбайт — порталдарды иштетип желекке телепорт бол!', hint: '«ПОРТАЛ =» жанына ПОРТАЛ (касиет) сөзүн коюп, кызгылт көк порталга кир.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 10, allowFlip: true,
  }
}

function genEasyPullIntro(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  // Знакомство с механикой ТЯНИ (PULL): стена закрывает проход, а сбоку есть тупичок — вытяни блок стены на себя!
  const gapY = randInt(rng, 2, 4)
  g.col('obj:wall', 6, 0, 6)
  // Выделяем ключевой блок как КУБ, заткнувший проход (а СТЕНА = СТОП замуровано!)
  g.list = g.list.filter(e => !(e.x === 6 && e.y === gapY))
  g.put('obj:box', 6, gapY)
  g.put('obj:wall', 7, gapY - 1)
  g.put('obj:wall', 7, gapY + 1)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:box', 1, 4)
  g.put('w_op:is', 2, 4)
  g.put('w_prop:pull', 3, 5)

  g.put('obj:bot', 1, 2)
  g.put('obj:flag', 9, gapY)

  return {
    archetypeId: 'easy_pull_intro',
    i18n: {
      ru: { title: 'Потяни на себя (ТЯНИ)', subtitle: 'Куб застрял в проёме — вытяни его назад к себе с помощью ТЯНИ!', hint: 'Собери КУБ = ТЯНИ, встань слева от куба и отойди назад (влево) — куб потянется за тобой!' },
      en: { title: 'Pull It Out (PULL)', subtitle: 'The box plugs the doorway — pull it backward toward you using PULL!', hint: 'Form BOX = PULL, stand left of the box and walk left — the box gets dragged behind you!' },
      kg: { title: 'Өзүңө тарт (ТАРТ)', subtitle: 'Куб өтмөктү бекитип турат — аны ТАРТ менен өзүңө тартып чыгар!', hint: 'КУБ = ТАРТ түз, кубдун сол жагына туруп солго кадам ташта — куб артыңдан тартылат!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 13, allowFlip: true,
  }
}

function genEasySwapIntro(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const wallX = randInt(rng, 5, 6)
  g.col('obj:wall', wallX)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:wall', 1, 4)
  g.put('w_op:is', 2, 4)
  g.put('w_prop:swap', 3, 5)

  g.put('obj:bot', 1, 2)
  g.put('obj:flag', randInt(rng, wallX + 2, 10), randInt(rng, 2, 4))

  return {
    archetypeId: 'easy_swap_intro',
    i18n: {
      ru: { title: 'Квантовый шаг (ОБМЕН)', subtitle: 'СТЕНА = СТОП не сломать, но свойство ОБМЕН меняет тебя местами со стеной!', hint: 'Собери СТЕНА = ОБМЕН и шагни прямо в стену — ты мгновенно поменяешься с ней местами!' },
      en: { title: 'Quantum Step (SWAP)', subtitle: 'WALL = STOP is locked, yet SWAP lets you trade places right through a wall!', hint: 'Form WALL = SWAP and walk straight into the wall — you instantly swap positions!' },
      kg: { title: 'Квант кадам (АЛМАШ)', subtitle: 'ДУБАЛ = ТОКТО бузулбайт, бирок АЛМАШ дубал менен орун алмашууга жол берет!', hint: 'ДУБАЛ = АЛМАШ түзүп, түз дубалга кадам ташта — дароо орун алмашасың!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 11, allowFlip: true,
  }
}

function genEasyKeyDoorIntro(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const doorY = randInt(rng, 2, 3)
  g.col('obj:wall', 7, 0, 6, doorY)
  g.put('obj:door', 7, doorY)
  g.put('obj:flag', 9, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 4, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(8, 5, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(8, 6, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:key', 1, 3)
  g.put('w_op:is', 2, 3)
  g.put('w_prop:push', 3, 4)
  g.put('obj:key', 5, doorY)
  g.put('obj:bot', 1, 5)

  return {
    archetypeId: 'easy_key_door_intro',
    i18n: {
      ru: { title: 'Ключ от шлюза', subtitle: 'Дверь заперта, а ключ пока не двигается. Научи ключ толкаться!', hint: 'Подтолкни ТОЛКАЙ вверх к «КЛЮЧ =» -> КЛЮЧ = ТОЛКАЙ, затем протолкни ключ в зелёную дверь.' },
      en: { title: 'Airlock Key', subtitle: 'The door is locked and the key lies intangible. Make the key pushable!', hint: 'Push PUSH up next to "KEY =" -> KEY = PUSH, then shove the key into the green door.' },
      kg: { title: 'Шлюз ачкычы', subtitle: 'Эшик жабык, ачкыч жылбай турат. Ачкычты түртүлмө кыл!', hint: '«АЧКЫЧ =» жанына ТҮРТ коюп АЧКЫЧ = ТҮРТ түз да, ачкычты эшикке түрт.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 13, allowFlip: true,
  }
}

function genEasyFloatOverLava(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const lavaX = randInt(rng, 5, 6)
  g.col('obj:lava', lavaX)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 6, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])

  g.put('w_noun:bot', 1, 3)
  g.put('w_op:is', 2, 3)
  g.put('w_prop:float', 3, 4)
  g.put('obj:bot', 1, randInt(rng, 1, 2))
  g.put('obj:flag', randInt(rng, 8, 10), randInt(rng, 2, 4))

  return {
    archetypeId: 'easy_float_over_lava',
    i18n: {
      ru: { title: 'Прыжок над лавой', subtitle: 'Ни одного куба для моста, зато можно включить режим левитации!', hint: 'Собери БОТ = ПОЛЁТ и пролети прямо над огненной рекой.' },
      en: { title: 'Hover Over Lava', subtitle: 'No boxes for a bridge, so activate levitation mode instead!', hint: 'Assemble BOT = FLOAT and hover safely across the lava river.' },
      kg: { title: 'Лава үстүнөн учуу', subtitle: 'Көпүрөгө куб жок, бирок учуу режимин кошсо болот!', hint: 'БОТ = УЧУУ түзүп, оттуу дарыянын үстүнөн учуп өт.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 12, allowFlip: true,
  }
}

function genEasyNotWallStop(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  g.col('obj:wall', 7)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:wall', 1, 3)
  g.put('w_op:is', 2, 3)
  g.put('w_op:not', 3, 4)
  g.put('w_prop:stop', 4, 3)
  g.put('obj:bot', 1, 5)
  g.put('obj:flag', 9, randInt(rng, 2, 4))

  return {
    archetypeId: 'easy_not_wall_stop',
    i18n: {
      ru: { title: 'Стены — иллюзия (NOT)', subtitle: 'СТЕНА = СТОП замуровано за преградой, но оператор NOT сильнее!', hint: 'Вставь NOT в строку СТЕНА = NOT СТОП — и стены перестанут задерживать бота.' },
      en: { title: 'Illusion Walls (NOT)', subtitle: 'WALL = STOP is sealed away, yet the NOT operator overrides it!', hint: 'Insert NOT to form WALL = NOT STOP — solid walls immediately become passable.' },
      kg: { title: 'Дубал — иллюзия (NOT)', subtitle: 'ДУБАЛ = ТОКТО алыста бекитилген, бирок NOT оператору андан күчтүү!', hint: 'ДУБАЛ = NOT ТОКТО сабын түз — дубалдар ачылат.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 12, allowFlip: true,
  }
}

function genEasyLavaIntoFlag(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  g.put('obj:wall', 8, 1); g.put('obj:wall', 9, 1); g.put('obj:wall', 10, 1)
  g.put('obj:wall', 8, 2); g.put('obj:flag', 9, 2); g.put('obj:wall', 10, 2)
  g.put('obj:wall', 8, 3); g.put('obj:wall', 9, 3); g.put('obj:wall', 10, 3)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(0, 6, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(8, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  g.put('obj:lava', 6, 3); g.put('obj:lava', 6, 4)
  g.put('w_noun:lava', 2, 3)
  g.put('w_op:is', 3, 3)
  g.put('w_noun:flag', 4, 4)
  g.put('obj:bot', 1, 2)

  return {
    archetypeId: 'easy_lava_into_flag',
    i18n: {
      ru: { title: 'Огненное золото', subtitle: 'Флаг замурован в камне, но рядом плещется лава. Преврати её в победу!', hint: 'Собери ЛАВА = ФЛАГ — клетки лавы превратятся в золотые флаги!' },
      en: { title: 'Molten Gold', subtitle: 'The flag is sealed in stone, while lava pools nearby. Transmute it into victory!', hint: 'Form LAVA = FLAG — every lava tile morphs into a golden flag!' },
      kg: { title: 'Оттуу алтын', subtitle: 'Желек таштын ичинде, жанында лава бар. Аны жеңишке айлант!', hint: 'ЛАВА = ЖЕЛЕК түз — лава чакмактары алтын желекке айланат!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 9, allowFlip: true,
  }
}

function genEasySwitchToBox(rng: () => number): Draft {
  const g = new GridBuilder(11, 8)
  for (let x = 0; x <= 5; x++) { g.put('obj:wall', x, 1); g.put('obj:wall', x, 6) }
  for (let y = 2; y <= 5; y++) { g.put('obj:wall', 0, y); g.put('obj:wall', 5, y) }

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])

  g.putH(1, 3, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_noun:box', 1, 4)
  g.put('obj:bot', 3, 4)
  g.put('obj:box', 7, randInt(rng, 2, 5))
  g.put('obj:flag', 9, randInt(rng, 2, 5))

  return {
    archetypeId: 'easy_switch_to_box',
    i18n: {
      ru: { title: 'Чужое тело', subtitle: 'Бот заперт в каменной комнате, зато снаружи ждёт свободный куб!', hint: 'Толкни слово КУБ вверх на место БОТ -> КУБ = ТЫ, и дойди кубом до флага.' },
      en: { title: 'Body Transfer', subtitle: 'Bot is locked in a stone room, while a free box waits outside!', hint: 'Push the BOX word onto BOT -> BOX = YOU, then walk the box to the flag.' },
      kg: { title: 'Башка дене', subtitle: 'Бот таш бөлмөдө камалуу, сыртта бош куб күтүп турат!', hint: 'КУБ сөзүн БОТтун ордуна түрт -> КУБ = СЕН, анан куб менен желекке бар.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 11, allowFlip: false,
  }
}

function genEasyBoxOpensDoor(rng: () => number): Draft {
  const g = new GridBuilder(11, 7)
  const doorY = randInt(rng, 2, 3)
  g.col('obj:wall', 7, 0, 6, doorY)
  g.put('obj:door', 7, doorY)
  g.put('obj:flag', 9, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:box', 'w_op:is', 'w_prop:push'])
  g.putH(8, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(8, 4, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(8, 5, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(8, 6, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:box', 1, 3)
  g.put('w_op:is', 2, 3)
  g.put('w_prop:open', 3, 4)
  g.put('obj:box', 5, doorY)
  g.put('obj:bot', 1, 5)

  return {
    archetypeId: 'easy_box_opens_door',
    i18n: {
      ru: { title: 'Таран вместо ключа', subtitle: 'Ключей нет, но свойство ОТКРОЙ работает не только на ключах!', hint: 'Собери КУБ = ОТКРОЙ и вышиби кубом зелёную дверь.' },
      en: { title: 'Battering Box', subtitle: 'No keys in sight, yet OPEN works on any object you choose!', hint: 'Form BOX = OPEN and ram the box into the green door.' },
      kg: { title: 'Ачкыч ордуна куб', subtitle: 'Ачкыч жок, бирок АЧ касиети каалаган объектке иштейт!', hint: 'КУБ = АЧ түзүп, куб менен жашыл эшикти ач.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 13, allowFlip: true,
  }
}

// ============================================================================
// 2. СРЕДНИЙ УРОВЕНЬ (10 настоящих головоломок, 12×8, 15–28 ходов, без подсказок в подзаголовке!)
// ============================================================================

function genMediumPullAlcove(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  // Тупиковая ниша слева (x=1, y=5 — замурована с 3 сторон, вытолкнуть ключ невозможно!)
  g.put('obj:wall', 0, 4); g.put('obj:wall', 1, 4); g.put('obj:wall', 2, 4)
  g.put('obj:wall', 0, 5); g.put('obj:key', 1, 5)
  g.put('obj:wall', 0, 6); g.put('obj:wall', 1, 6); g.put('obj:wall', 2, 6)

  // Глухая стена x=8 с запертой дверью
  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 8, 0, 7, doorY)
  g.put('obj:door', 8, doorY)
  g.put('obj:flag', 10, doorY)

  // Замурованные правила
  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 5, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(9, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  // В зале всего один '=' — сначала ТЯНИ ключ из тупика, потом переключи на ТОЛКАЙ!
  g.put('w_noun:key', 3, 2)
  g.put('w_op:is', 4, 2)
  g.put('w_prop:pull', 5, 3)
  g.put('w_prop:push', 6, 5)

  g.put('obj:bot', 4, 5)

  return {
    archetypeId: 'med_pull_alcove',
    i18n: {
      ru: { title: 'Ключ в тупике', subtitle: 'Ключ застрял в узкой нише, а на всё поле лишь один знак «=».', hint: '1) Собери КЛЮЧ = ТЯНИ и вытяни ключ вправо из тупика; 2) Замени ТЯНИ на ТОЛКАЙ; 3) Протолкни ключ в зелёную дверь!' },
      en: { title: 'Dead-End Key', subtitle: 'The key is wedged inside a tight alcove, and only one "=" exists.', hint: '1) Build KEY = PULL and drag the key right out of the alcove; 2) Swap PULL for PUSH; 3) Push the key into the green door!' },
      kg: { title: 'Туңгуюктагы ачкыч', subtitle: 'Ачкыч тар уячада камалып калган, талаада бир гана «=» бар.', hint: '1) АЧКЫЧ = ТАРТ түзүп ачкычты оңго тартып чыгар; 2) ТАРТ ордуна ТҮРТ кой; 3) Ачкычты жашыл эшикке түрт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 24, allowFlip: false,
  }
}

function genMediumSwapLava(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  // Две полосы защиты: река лавы x=6 + лазер x=9 (оба прибиты!)
  g.col('obj:lava', 6)
  const gapY = randInt(rng, 2, 5)
  g.col('obj:wall', 8, 1, 6, gapY)
  g.put('obj:flag', 10, gapY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 6, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(9, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  // Слова разбросаны + ложная приманка СТОП
  g.put('w_noun:lava', 1, 3)
  g.put('w_op:is', 3, 2)
  g.put('w_prop:swap', 4, 5)
  g.put('w_prop:stop', 2, 5)
  g.put('obj:bot', 1, 6)

  return {
    archetypeId: 'med_swap_lava',
    i18n: {
      ru: { title: 'Обмен с огнём', subtitle: 'Лава топит всё подряд, а кубов на карте нет. Найди неожиданный обход.', hint: 'Собери ЛАВА = ОБМЕН — шагни прямо в лаву, чтобы поменяться с ней местами без утопления!' },
      en: { title: 'Trade with Fire', subtitle: 'Lava sinks everything and no boxes exist. Find an unconventional crossing.', hint: 'Assemble LAVA = SWAP — step right into the lava to trade positions safely!' },
      kg: { title: 'От менен алмашуу', subtitle: 'Лава баарын чөктүрөт, картада куб жок. Күтүлбөгөн жол тап.', hint: 'ЛАВА = АЛМАШ түз — түз лавага кадам таштап аны менен орун алмаш!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 18, allowFlip: true,
  }
}

function genMediumPortalBox(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  g.col('obj:wall', 5, 1, 6)
  g.col('obj:lava', 9, 1, 6)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(0, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(4, 7, ['w_noun:box', 'w_op:is', 'w_prop:push'])
  g.putH(9, 7, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  // Закрываем верх стены x=5
  g.put('obj:wall', 5, 0)

  // Портал А слева (3,2), Портал Б справа (7,3) — слева (6,3) свободно для подхода и толкания куба вправо!
  g.put('obj:portal', 3, 2)
  g.put('obj:portal', 7, 3)
  g.put('obj:box', 2, 2)
  g.put('obj:flag', 11, randInt(rng, 2, 5))

  g.put('w_noun:portal', 1, 4)
  g.put('w_op:is', 2, 5)
  g.put('w_prop:tele', 4, 5)
  g.put('obj:bot', 1, 6)

  return {
    archetypeId: 'med_portal_box',
    i18n: {
      ru: { title: 'Телепорт-доставка', subtitle: 'За стеной ждёт река лавы, но единственный куб лежит на твоей стороне.', hint: '1) Собери ПОРТАЛ = ТЕЛЕПОРТ; 2) Затолкни куб в портал; 3) Шагни туда сам и столкни куб в лаву!' },
      en: { title: 'Portal Delivery', subtitle: 'A lava river waits beyond the wall, yet the only box sits on your side.', hint: '1) Build PORTAL = TELE; 2) Push the box into the portal; 3) Warp in after it and push the box into lava!' },
      kg: { title: 'Портал жеткирүү', subtitle: 'Дубалдын артында лава дарыясы бар, бирок жалгыз куб сенин тарабыңда.', hint: '1) ПОРТАЛ = ПОРТАЛ түз; 2) Кубду порталга түрт; 3) Өзүң кирип кубду лавага түрт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 24, allowFlip: false,
  }
}

function genMediumRemoteFloat(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  // Бот заперт в просторной камере x=0..6, y=1..7 (внутри x=1..5, y=2..6)
  for (let x = 0; x <= 6; x++) { g.put('obj:wall', x, 1); g.put('obj:wall', x, 7) }
  for (let y = 2; y <= 6; y++) { g.put('obj:wall', 0, y); g.put('obj:wall', 6, y) }

  // Снаружи: КУБ, затем река лавы x=9, затем ФЛАГ
  g.col('obj:lava', 9, 1, 7)
  g.put('obj:box', 7, randInt(rng, 2, 5))
  g.put('obj:flag', 11, randInt(rng, 2, 5))

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(4, 0, ['w_noun:lava', 'w_op:is', 'w_prop:kill'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])

  // Внутри камеры: БОТ = ТЫ на y=3 (x=1,2,3) -> сначала допиши AND ПОЛЁТ (x=4,5), затем замени БОТ на КУБ!
  g.putH(1, 3, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_op:and', 4, 4)
  g.put('w_prop:float', 5, 4)
  g.put('w_noun:box', 1, 5)
  g.put('obj:bot', 3, 5)

  return {
    archetypeId: 'med_remote_float',
    i18n: {
      ru: { title: 'Окрылённый агент', subtitle: 'Бот в камере, а агент снаружи отрезан смертельной лавой. Не спеши отдавать управление!', hint: 'Сначала допиши AND ПОЛЁТ справа от «БОТ = ТЫ», и ТОЛЬКО ПОТОМ замени БОТ на КУБ -> КУБ = ТЫ AND ПОЛЁТ!' },
      en: { title: 'Winged Agent', subtitle: 'Bot is locked inside while the outside agent faces lethal lava. Watch your order!', hint: 'First append AND FLOAT to "BOT = YOU", and ONLY THEN swap BOT for BOX -> BOX = YOU AND FLOAT!' },
      kg: { title: 'Канаттуу агент', subtitle: 'Бот камерада, сырттагы агентти лава бөгөп турат. Тартипти бузба!', hint: 'Адегенде «БОТ = СЕН» жанына AND УЧУУ кош, АНДАН КИЙИН ГАНА БОТ ордуна КУБ кой!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 21, allowFlip: false,
  }
}

function genMediumBugNotAndWin(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  g.put('obj:wall', 9, 1); g.put('obj:wall', 10, 1); g.put('obj:wall', 11, 1)
  g.put('obj:wall', 9, 2); g.put('obj:flag', 10, 2); g.put('obj:wall', 11, 2)
  g.put('obj:wall', 9, 3); g.put('obj:wall', 10, 3); g.put('obj:wall', 11, 3)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(9, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 7, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])

  // Цепочка на одном '=': БАГ = NOT ОПАСНО AND ПОБЕДА (слова разбросаны по залу!)
  g.put('w_noun:bug', 1, 3)
  g.put('w_op:is', 2, 3)
  g.put('w_op:not', 2, 5)
  g.put('w_prop:kill', 4, 3)
  g.put('w_op:and', 5, 6)
  g.put('w_prop:win', 6, 4)

  g.put('obj:bot', 1, 6)
  g.put('obj:bug', 8, randInt(rng, 4, 5))

  return {
    archetypeId: 'med_bug_not_and_win',
    i18n: {
      ru: { title: 'Формула на одном «=»', subtitle: 'Флаг недоступен, баги смертельны, а свободный знак «=» всего один.', hint: 'Собери длинную строку: БАГ = NOT ОПАСНО AND ПОБЕДА — баг станет мирным и принесёт победу!' },
      en: { title: 'Single "=" Formula', subtitle: 'The flag is sealed, bugs are lethal, and you have only ONE loose "=".', hint: 'Assemble the full chain: BUG = NOT KILL AND WIN — the bug becomes harmless and wins!' },
      kg: { title: 'Бир «=» формуласы', subtitle: 'Желек жабык, каталар коркунучтуу, ал эми бош «=» бирөө гана.', hint: 'Узун сап түз: КАТА = NOT КОРКУН. AND ЖЕҢИШ — ката коопсуз болуп жеңиш берет!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 18, allowFlip: false,
  }
}

function genMediumAlchemyDoor(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 7, 0, 7, doorY)
  g.put('obj:door', 7, doorY)
  g.put('obj:flag', 10, doorY)

  // Верхний ряд без карманов: (3,0) закрыт стеной, чтобы слова не застревали между правилами!
  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('obj:wall', 3, 0)
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 5, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(9, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(0, 7, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])

  // 1 свободный '=' в центре просторного зала (вдали от потолка y=0!)
  g.put('w_noun:bug', 2, 3)
  g.put('w_op:is', 3, 4)
  g.put('w_noun:key', 4, 3)
  g.put('w_prop:push', 4, 5)

  g.put('obj:bug', 5, doorY)
  g.put('obj:bot', 1, 3)

  return {
    archetypeId: 'med_alchemy_door',
    i18n: {
      ru: { title: 'Перековка бага', subtitle: 'Ключей нет, баг смертелен, а на превращение и движение всего один «=».', hint: '1) Собери БАГ = КЛЮЧ (баг навсегда станет ключом); 2) Пересобери КЛЮЧ = ТОЛКАЙ; 3) Протолкни ключ в дверь!' },
      en: { title: 'Reforging the Bug', subtitle: 'No keys exist, the bug is deadly, and you share ONE "=" for alchemy and pushing.', hint: '1) Form BUG = KEY (permanent transform); 2) Rebuild as KEY = PUSH; 3) Shove the key into the door!' },
      kg: { title: 'Катаны кайра куюу', subtitle: 'Ачкыч жок, ката кооптуу, ал эми алхимия менен түртүүгө бир гана «=» бар.', hint: '1) КАТА = АЧКЫЧ түз (түбөлүк өзгөрөт); 2) АЧКЫЧ = ТҮРТ кыл; 3) Ачкычты эшикке түрт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 24, allowFlip: true,
  }
}

function genMediumSyncCorridor(rng: () => number): Draft {
  const g = new GridBuilder(12, 9)
  g.row('obj:wall', 5)

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])

  // Верхняя комната (y=1..4): БОТ = ТЫ на y=2, КУБ и AND свободно двигаются сверху и снизу!
  g.putH(5, 2, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_noun:box', 2, 2)
  g.put('w_op:and', 3, 3)
  g.put('obj:bot', 1, 1)

  // Нижний коридор (y=6..8): лабиринт с колоннами для КУБ
  g.put('obj:wall', 4, 6); g.put('obj:wall', 4, 7)
  g.put('obj:wall', 7, 7); g.put('obj:wall', 7, 8)
  g.put('obj:box', 1, 7)
  g.put('obj:flag', 10, randInt(rng, 6, 8))

  return {
    archetypeId: 'med_sync_corridor',
    i18n: {
      ru: { title: 'Зеркальный лабиринт (AND)', subtitle: 'Управляй двумя телами сразу и проведи куб через нижний лабиринт.', hint: 'Подтолкни КУБ и AND слева от «БОТ = ТЫ» -> КУБ AND БОТ = ТЫ, затем обойди колонны внизу.' },
      en: { title: 'Mirror Maze (AND)', subtitle: 'Control two bodies in unison and guide the box through the lower maze.', hint: 'Push BOX and AND left of "BOT = YOU" -> BOX AND BOT = YOU, then steer around lower pillars.' },
      kg: { title: 'Күзгү лабиринт (AND)', subtitle: 'Эки денени чогуу башкарып, кубду төмөнкү лабиринттен өткөр.', hint: '«БОТ = СЕН» сол жагына КУБ жана AND кой -> КУБ AND БОТ = СЕН, анан колонналардан өт.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 24, allowFlip: false,
  }
}

function genMediumFloatAndMaze(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  const fx = 10
  const fy = randInt(rng, 2, 5)
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue
      g.put(dx === -1 ? 'obj:laser' : 'obj:lava', fx + dx, fy + dy)
    }
  }
  g.put('obj:flag', fx, fy)

  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(0, 7, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(4, 7, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])
  g.putH(9, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  // Колонны справа от зоны сборки (x=7) — не мешают сборке БОТ = ТЫ AND ПОЛЁТ на x=1..5, y=2!
  g.put('obj:wall', 7, 1); g.put('obj:wall', 7, 2)
  g.putH(1, 2, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_op:and', 4, 4)
  g.put('w_prop:float', 5, 4)
  g.put('w_prop:stop', 2, 5)
  g.put('obj:bot', 1, 4)

  return {
    archetypeId: 'med_float_and_maze',
    i18n: {
      ru: { title: 'Огненное кольцо', subtitle: 'Лава и лазеры слились вокруг цели. Не прижми нужные слова к стене!', hint: 'Проведи AND и ПОЛЁТ справа от «БОТ = ТЫ» -> БОТ = ТЫ AND ПОЛЁТ, и перелети преграды.' },
      en: { title: 'Ring of Fire', subtitle: 'Lava and lasers seal the target. Do not wedge your code blocks against walls!', hint: 'Route AND and FLOAT right of "BOT = YOU" -> BOT = YOU AND FLOAT, then fly over hazards.' },
      kg: { title: 'От шакеги', subtitle: 'Лава менен лазерлер максатты курчап турат. Керектүү сөздөрдү дубалга кыспа!', hint: '«БОТ = СЕН» оң жагына AND жана УЧУУ кой -> БОТ = СЕН AND УЧУУ, анан учуп өт.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 20, allowFlip: false,
  }
}

function genMediumWallBridgePush(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  g.col('obj:wall', 6)
  g.col('obj:lava', 8)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 7, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])

  // Слова разбросаны + ложное слово КУБ
  g.put('w_noun:wall', 1, 3)
  g.put('w_op:is', 3, 2)
  g.put('w_prop:push', 4, 5)
  g.put('w_noun:box', 2, 5)
  g.put('obj:bot', 1, 5)
  g.put('obj:flag', 10, randInt(rng, 2, 4))

  return {
    archetypeId: 'med_wall_bridge_push',
    i18n: {
      ru: { title: 'Разбери стену на мост', subtitle: 'За стеной — лава, а кубов нет. Преграду можно обратить в строительный материал.', hint: 'Собери СТЕНА = ТОЛКАЙ и протолкни один блок стены вправо прямо в реку лавы!' },
      en: { title: 'Build a Wall Bridge', subtitle: 'Lava waits behind the wall, yet no boxes exist. Turn the barrier into bridge material.', hint: 'Assemble WALL = PUSH and shove a wall brick all the way right into the lava!' },
      kg: { title: 'Дубалдан көпүрө кур', subtitle: 'Дубалдын артында лава бар, куб жок. Тосмону курулуш материалына айлант.', hint: 'ДУБАЛ = ТҮРТ түзүп, дубалдын бир блогун оңго лавага түрт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 20, allowFlip: true,
  }
}

function genMediumDoubleNotOneRoom(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  g.col('obj:wall', 6)
  g.col('obj:laser', 8)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 7, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])

  // Один NOT на две защиты: сначала СТЕНА = NOT СТОП, потом проталкиваем NOT дальше? Или два слова в комнате:
  g.put('w_noun:wall', 1, 2); g.put('w_op:is', 2, 2); g.put('w_prop:stop', 4, 2)
  g.put('w_noun:laser', 1, 5); g.put('w_op:is', 2, 5); g.put('w_prop:kill', 4, 5)
  g.put('w_op:not', 3, 4)
  g.put('w_prop:push', 4, 3)

  g.put('obj:bot', 1, 4)
  g.put('obj:flag', 10, randInt(rng, 2, 5))

  return {
    archetypeId: 'med_double_breach',
    i18n: {
      ru: { title: 'Двойной периметр', subtitle: 'Один NOT на две разные системы защиты. Придётся скомбинировать два приёма!', hint: 'Вставь NOT в ЛАЗЕР = NOT ОПАСНО, а для стены собери СТЕНА = ТОЛКАЙ и проруби проход.' },
      en: { title: 'Twin Perimeter', subtitle: 'Only one NOT for two locked security walls. Combine two distinct hacks!', hint: 'Put NOT into LASER = NOT KILL, and use PUSH to make WALL = PUSH and carve through.' },
      kg: { title: 'Кош периметр', subtitle: 'Эки коргоо системасына бир гана NOT бар. Эки ыкманы айкалыштыр!', hint: 'ЛАЗЕР = NOT КОРКУН. түз, ал эми дубал үчүн ДУБАЛ = ТҮРТ түзүп жол ач.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 21, allowFlip: false,
  }
}

function genMediumCloneSacrificeDoor(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 7, 0, 7, doorY)
  g.put('obj:door', 7, doorY)
  g.put('obj:flag', 10, doorY)

  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 5, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(9, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.putH(1, 2, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_op:and', 4, 4)
  g.put('w_prop:open', 5, 4)

  // Два бота синхронно двигаются: передний пожертвует собой для двери, второй пройдёт к флагу!
  g.put('obj:bot', 1, 5)
  g.put('obj:bot', 3, 6)

  return {
    archetypeId: 'med_clone_sacrifice_door',
    i18n: {
      ru: { title: 'Жертва напарника', subtitle: 'На поле два бота и запертая дверь без ключей. Помни: ОТКРОЙ уничтожает открывающего!', hint: 'Допиши AND ОТКРОЙ к «БОТ = ТЫ» -> БОТ = ТЫ AND ОТКРОЙ: первый бот вскроет собой дверь, а второй дойдёт до флага!' },
      en: { title: 'Twin Bot Sacrifice', subtitle: 'Two bots face a locked door with zero keys. Remember: OPEN consumes the opener!', hint: 'Append AND OPEN to "BOT = YOU" -> BOT = YOU AND OPEN: the front bot unlocks the door while the second reaches the flag!' },
      kg: { title: 'Шериктин курмандыгы', subtitle: 'Талаада эки бот жана ачкычсыз эшик бар. Эсте: АЧ ачуучуну да жок кылат!', hint: '«БОТ = СЕН» жанына AND АЧ кош — биринчи бот эшикти ачат, экинчиси желекке жетет!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 21, allowFlip: false,
  }
}

function genMediumBugToBoxBridge(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  g.col('obj:lava', 8)
  g.put('obj:flag', 10, randInt(rng, 2, 5))

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 6, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(9, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(0, 7, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])

  g.put('obj:bug', 6, 4)
  g.put('w_noun:bug', 2, 3)
  g.put('w_op:is', 3, 4)
  g.put('w_noun:box', 4, 3)
  g.put('w_prop:push', 5, 5)
  g.put('obj:bot', 1, 5)

  return {
    archetypeId: 'med_bug_to_box_bridge',
    i18n: {
      ru: { title: 'Мост из вредителя', subtitle: 'Перед флагом река лавы, но вместо куба в зале дежурит смертельный баг.', hint: '1) Собери БАГ = КУБ (баг навсегда станет кубом); 2) Собери КУБ = ТОЛКАЙ и погаси лаву!' },
      en: { title: 'Bug-to-Bridge', subtitle: 'A lava river guards the flag, and only a lethal bug patrols your hall.', hint: '1) Form BUG = BOX (permanent transform); 2) Rebuild BOX = PUSH and bridge the lava!' },
      kg: { title: 'Зыянкечтен көпүрө', subtitle: 'Желектин алдында лава бар, кубдун ордуна кооптуу ката турат.', hint: '1) КАТА = КУБ түз (ката кубга айланат); 2) КУБ = ТҮРТ кылып лаваны өчүр!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 24, allowFlip: true,
  }
}

function genMediumPullCorridorUnblock(rng: () => number): Draft {
  const g = new GridBuilder(12, 8)
  const gapY = randInt(rng, 3, 4)
  g.col('obj:wall', 7, 0, 7, gapY)
  // Узкий карман за проёмом: толкать куб вперёд нельзя (закроет сам флаг у глухой стены!)
  g.put('obj:wall', 8, gapY - 1); g.put('obj:wall', 9, gapY - 1)
  g.put('obj:box', 7, gapY); g.put('obj:flag', 8, gapY); g.put('obj:wall', 9, gapY)
  g.put('obj:wall', 8, gapY + 1); g.put('obj:wall', 9, gapY + 1)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(9, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(9, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:box', 2, 3)
  g.put('w_op:is', 3, 4)
  g.put('w_prop:pull', 4, 3)
  g.put('w_prop:push', 4, 5) // ловушка: ТОЛКАЙ запрёт куб прямо поверх флага!
  g.put('obj:bot', 1, 5)

  return {
    archetypeId: 'med_pull_corridor_unblock',
    i18n: {
      ru: { title: 'Пробка перед флагом', subtitle: 'Флаг в узкой нише прямо за кубом. Не вздумай заталкивать куб внутрь!', hint: 'ТОЛКАЙ прижмёт куб к стене поверх флага — вместо этого собери КУБ = ТЯНИ и вытяни пробку влево!' },
      en: { title: 'Plugged Alcove', subtitle: 'The flag sits right behind a box in a dead-end niche. Pushing inward is a trap!', hint: 'PUSH wedges the box onto the flag — build BOX = PULL instead and drag the plug out to the left!' },
      kg: { title: 'Желек алдындагы тыгын', subtitle: 'Желек тар уячада кубдун артында турат. Кубду ичкери түртпө!', hint: 'ТҮРТ кубду желектин үстүнө такап салат — КУБ = ТАРТ түзүп кубду солго тартып чыгар!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 19, allowFlip: true,
  }
}

function genMediumSwapRescueKey(rng: () => number): Draft {
  const g = new GridBuilder(13, 8)
  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 3)
  g.col('obj:wall', 9, 0, 7, doorY)
  g.put('obj:door', 9, doorY)
  g.put('obj:key', 1, doorY)
  g.put('obj:flag', 11, doorY)

  g.putH(0, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(4, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(4, 7, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(10, 5, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(10, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:wall', 5, 3)
  g.put('w_op:is', 6, 4)
  g.put('w_prop:swap', 7, 3)
  g.put('obj:bot', 6, 5)

  return {
    archetypeId: 'med_swap_rescue_key',
    i18n: {
      ru: { title: 'Ключ за гранитом', subtitle: 'Ключ замурован в левой камере, а зелёная дверь ведёт направо.', hint: '1) Собери СТЕНА = ОБМЕН; 2) Шагни сквозь левую стену, вытолкни ключ обратно через стену в главный зал и открой дверь!' },
      en: { title: 'Key Behind Granite', subtitle: 'The key is sealed inside the left vault while the green door waits on the right.', hint: '1) Build WALL = SWAP; 2) Swap into the left vault, push the key back through the wall into the hall, and unlock the door!' },
      kg: { title: 'Гранит артындагы ачкыч', subtitle: 'Ачкыч сол камерада камалуу, ал эми жашыл эшик оң жакта.', hint: '1) ДУБАЛ = АЛМАШ түз; 2) Сол дубалдан өтүп ачкычты залга түртүп чыгар да эшикти ач!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 26, allowFlip: true,
  }
}

function genMediumPortalNotDelivery(rng: () => number): Draft {
  const g = new GridBuilder(13, 8)
  g.col('obj:wall', 4)
  g.col('obj:laser', 9)
  g.put('obj:flag', 11, randInt(rng, 2, 4))

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(0, 7, ['w_noun:portal', 'w_op:is', 'w_prop:tele'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(10, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 7, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])

  g.put('obj:portal', 2, 3)
  g.put('w_op:not', 1, 4)
  g.put('obj:bot', 1, 2)

  g.put('obj:portal', 6, 2)
  g.put('w_noun:laser', 5, 5)
  g.put('w_op:is', 6, 5)
  g.put('w_prop:kill', 8, 5)

  return {
    archetypeId: 'med_portal_not_delivery',
    i18n: {
      ru: { title: 'Антивирус по телепорту', subtitle: 'Порталы уже работают, но в правом зале не хватает оператора NOT против лазеров!', hint: 'Затолкни слово NOT в левый портал, прыгни следом и вставь NOT в строку ЛАЗЕР = NOT ОПАСНО!' },
      en: { title: 'Teleported Antivirus', subtitle: 'Portals are online, yet the right chamber lacks a NOT operator to disarm the lasers!', hint: 'Push NOT into the left portal, warp after it, and slot NOT into LASER = NOT KILL!' },
      kg: { title: 'Телепорт антивирусу', subtitle: 'Порталдар иштеп турат, бирок оң залда лазерди өчүрүүгө NOT жетишпейт!', hint: 'NOT сөзүн сол порталга түртүп, артынан кир да ЛАЗЕР = NOT КОРКУН. түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 22, allowFlip: false,
  }
}

function genMediumDoorThenLavaSwap(rng: () => number): Draft {
  const g = new GridBuilder(13, 8)
  const doorY = randInt(rng, 3, 4)
  g.col('obj:wall', 5, 0, 7, doorY)
  g.put('obj:door', 5, doorY)
  g.col('obj:lava', 9)
  g.put('obj:flag', 11, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(0, 7, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(6, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(10, 5, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(10, 7, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(6, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  // В Зале 1 лежат КЛЮЧ, ЛАВА и '=', а слово ОБМЕН ждёт во 2-м зале за дверью!
  g.put('obj:key', 3, doorY)
  g.put('w_noun:lava', 1, 2)
  g.put('w_op:is', 2, 3)
  g.put('obj:bot', 1, 5)
  g.put('w_prop:swap', 7, 5)

  return {
    archetypeId: 'med_lava_swap_double_moat',
    i18n: {
      ru: { title: 'Слова по разные стороны двери', subtitle: 'Часть заклинания против лавы осталась за запертым шлюзом.', hint: '1) Открой зелёную дверь ключом; 2) Перенеси ЛАВА и «=» во второй зал к слову ОБМЕН -> ЛАВА = ОБМЕН!' },
      en: { title: 'Split Spell Across the Door', subtitle: 'Half of the anti-lava spell lies beyond the locked airlock.', hint: '1) Unlock the green door with the key; 2) Carry LAVA and "=" into Room 2 to form LAVA = SWAP!' },
      kg: { title: 'Эшиктин эки жагындагы сөздөр', subtitle: 'Лавага каршы формуланын жарымы жабык эшиктин артында.', hint: '1) Ачкыч менен эшикти ач; 2) ЛАВА жана «=» сөздөрүн 2-залга өткөрүп ЛАВА = АЛМАШ түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 26, allowFlip: true,
  }
}

// ============================================================================
// 3. ХАРДКОР УРОВЕНЬ (10 глубоких многофазных головоломок, 13×9, 24–45 ходов!)
// ============================================================================

function genHardSharedEqualsBridge(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Река лавы x=7 делит карту на 2 зала. ФЛАГ = ПОБЕДА НЕ СОБРАНО! На всю карту ОДИН знак «=»!
  g.col('obj:lava', 7)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(10, 0, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(0, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  // Небольшие колонны для интересной траектории в Зале 1
  g.put('obj:wall', 4, 1); g.put('obj:wall', 4, 2)
  g.put('obj:wall', 4, 6); g.put('obj:wall', 4, 7)

  // Зал 1: КУБ, ТОЛКАЙ и ЕДИНСТВЕННЫЙ свободный '=' + объект КУБ
  g.put('w_noun:box', 1, 3)
  g.put('w_op:is', 2, 4)
  g.put('w_prop:push', 3, 5)
  g.put('obj:box', 5, randInt(rng, 3, 5))
  g.put('obj:bot', 1, 5)

  // Зал 2 (за лавой): ФЛАГ _ ПОБЕДА (ждёт тот самый '=' из Зала 1!) + сам ФЛАГ
  g.put('w_noun:flag', 9, 4)
  g.put('w_prop:win', 11, 4)
  g.put('obj:flag', 11, randInt(rng, 6, 7))

  return {
    archetypeId: 'hard_shared_equals_bridge',
    i18n: {
      ru: { title: 'Один «=» на два закона', subtitle: 'Победа за лавой не активна, а знак «=» в единственном экземпляре.', hint: '1) Собери КУБ = ТОЛКАЙ и протолкни куб в лаву (x=7); 2) Разбери правило и перенеси этот же «=» через проход между ФЛАГ и ПОБЕДА!' },
      en: { title: 'One "=" for Two Laws', subtitle: 'Victory across the lava is offline, and only a single "=" exists on the grid.', hint: '1) Build BOX = PUSH and shove the box into lava (x=7); 2) Dismantle it and carry that same "=" across to form FLAG = WIN!' },
      kg: { title: 'Эки мыйзамга бир «=»', subtitle: 'Лаванын артындагы жеңиш өчүк, ал эми «=» белгиси бирөө гана.', hint: '1) КУБ = ТҮРТ түзүп кубду лавага түрт; 2) Ошол эле «=» белгисин өтмөктөн өткөрүп ЖЕЛЕК = ЖЕҢИШ түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 34, allowFlip: true,
  }
}

function genHardPortalWordSmuggle(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Непробиваемая стена x=6. Слово ПОБЕДА лежит слева, а ФЛАГ = и сам ФЛАГ — справа!
  g.col('obj:wall', 6)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(10, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  // Зал 1 (слева): Портал А, слова ПОРТАЛ, =, ТЕЛЕПОРТ и слово ПОБЕДА (контрабанда!)
  g.put('obj:portal', 4, 2)
  g.put('w_prop:win', 2, 2)
  g.put('w_noun:portal', 1, 5)
  g.put('w_op:is', 2, 6)
  g.put('w_prop:tele', 4, 5)
  g.put('w_prop:stop', 1, 7) // приманка
  g.put('obj:bot', 1, 3)

  // Зал 2 (справа): Портал Б, ФЛАГ = (без ПОБЕДА!) и золотой ФЛАГ
  g.put('obj:portal', 8, 2)
  g.put('w_noun:flag', 8, 5)
  g.put('w_op:is', 9, 5)
  g.put('obj:flag', 11, randInt(rng, 5, 7))

  return {
    archetypeId: 'hard_portal_word_smuggle',
    i18n: {
      ru: { title: 'Контрабанда слова', subtitle: 'Слово ПОБЕДА осталось по эту сторону стены. Через портал проходят не только боты…', hint: '1) Собери ПОРТАЛ = ТЕЛЕПОРТ; 2) Затолкни само слово ПОБЕДА в портал — оно телепортируется в правый зал! 3) Шагни следом и собери ФЛАГ = ПОБЕДА.' },
      en: { title: 'Word Smuggler', subtitle: 'The WIN block is stranded on your side of the wall. Portals warp more than bots…', hint: '1) Build PORTAL = TELE; 2) Push the WIN word block straight into the portal; 3) Warp in after it and complete FLAG = WIN!' },
      kg: { title: 'Сөз контрабандасы', subtitle: 'ЖЕҢИШ сөзү дубалдын бул жагында калды. Порталдан боттор гана эмес, сөздөр да өтөт…', hint: '1) ПОРТАЛ = ПОРТАЛ түз; 2) ЖЕҢИШ сөзүн порталга түрт; 3) Өзүң кирип ЖЕЛЕК = ЖЕҢИШ түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 30, allowFlip: false,
  }
}

function genHardCrosswordLRule(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Бот заперт в левой комнате x=0..6, y=1..7.
  for (let x = 0; x <= 6; x++) { g.put('obj:wall', x, 1); g.put('obj:wall', x, 8) }
  for (let y = 2; y <= 7; y++) { g.put('obj:wall', 0, y); g.put('obj:wall', 6, y) }

  // Снаружи: КУБ слева от двойной преграды ЛАЗЕР + ЛАВА, затем ФЛАГ!
  g.col('obj:laser', 9, 1, 8)
  g.col('obj:lava', 10, 1, 8)
  g.put('obj:box', 7, randInt(rng, 2, 6))
  g.put('obj:flag', 12, randInt(rng, 2, 6))

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(4, 0, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])
  g.putH(8, 0, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putV(12, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  // Флаг не на y=0..2 (ставим флаг внизу, чтобы не перекрывался вертикальным правилом!)
  g.list = g.list.filter(e => e.kind !== 'obj:flag')
  g.put('obj:flag', 11, randInt(rng, 4, 7))

  // ВНУТРИ КАМЕРЫ — КРОССВОРД НА ОДНОМ СЛОВЕ «КУБ» (L-ПЕРЕКРЁСТОК НА (2,4)):
  // БОТ = ТЫ остаётся в углу (1,2),(2,2),(3,2) — не теряешь управление!
  // На (3,4),(4,4) стоит «= ТЫ» (горизонтально), а на (2,5),(2,6) надо поставить «= ПОЛЁТ» (вертикально)!
  // Подставляешь '=' на (2,5), затем вдвигаешь единственное слово КУБ в угол (2,4) ->
  // одновременно срабатывают КУБ = ТЫ (горизонтально) И КУБ = ПОЛЁТ (вертикально)!
  g.putH(1, 2, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_op:is', 3, 4); g.put('w_prop:you', 4, 4)
  g.put('w_op:is', 4, 6); g.put('w_prop:float', 2, 6)
  g.put('w_noun:box', 4, 3)
  g.put('obj:bot', 1, 6)

  return {
    archetypeId: 'hard_crossword_l_rule',
    i18n: {
      ru: { title: 'Кроссворд на одном слове', subtitle: 'Слово КУБ одно, а кубу снаружи нужны сразу ДВА свойства. Мысли в 2D!', hint: 'Сдвинь «=» на (2,5) над ПОЛЁТ, затем столкни КУБ на (2,4) в угол перекрёстка — одновременно включатся КУБ = ТЫ и КУБ = ПОЛЁТ!' },
      en: { title: '2D Crossword Law', subtitle: 'There is only one BOX word, yet the box outside needs TWO powers at once. Think in 2D!', hint: 'Slide "=" left to (2,5) above FLOAT, then push BOX into the L-corner (2,4) — activating BOX = YOU and BOX = FLOAT at once!' },
      kg: { title: 'Бир сөздүү кроссворд', subtitle: 'КУБ сөзү бирөө гана, бирок сырттагы кубга ЭКИ касиет бирдей керек. 2D ойлон!', hint: '«=» белгисин УЧУУ үстүнө (2,5) жылдыр, анан КУБду (2,4) бурчка түрт — КУБ = СЕН жана КУБ = УЧУУ чогуу иштейт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 26, allowFlip: false,
  }
}

function genHardSwapWallHeist(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Зал 1 (x=0..4) | Стена x=5 | Хранилище (x=6..8) с запертым NOT! | Лазер x=9 | Флаг (x=11)
  g.col('obj:wall', 5)
  g.col('obj:laser', 9)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(10, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 8, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])

  // В Зале 1: СТЕНА = ОБМЕН (не собрано) + заготовка ЛАЗЕР = _ ОПАСНО (без NOT!)
  g.put('w_noun:wall', 1, 2); g.put('w_op:is', 2, 3); g.put('w_prop:swap', 3, 2)
  g.put('w_noun:laser', 1, 6); g.put('w_op:is', 2, 6); g.put('w_prop:kill', 4, 6)

  // В Хранилище (x=6..8): слово NOT лежит ЗА стеной! Чтобы достать NOT, поменяйся со стеной,
  // зайди в хранилище и ПРОТОЛКНИ NOT обратно через SWAP-стену в Зал 1!
  g.put('w_op:not', 7, 4)

  g.put('obj:bot', 1, 4)
  g.put('obj:flag', 11, randInt(rng, 2, 5))

  return {
    archetypeId: 'hard_swap_wall_heist',
    i18n: {
      ru: { title: 'Ограбление сквозь гранит', subtitle: 'Нужный оператор NOT замурован за стеной. Вспомни, как работает ОБМЕН со словами!', hint: '1) Собери СТЕНА = ОБМЕН; 2) Шагни сквозь стену за NOT и протолкни NOT обратно через стену (они поменяются местами!); 3) Вставь NOT в ЛАЗЕР = NOT ОПАСНО!' },
      en: { title: 'Granite Heist', subtitle: 'The NOT operator is sealed behind solid granite. Remember how SWAP interacts with pushed words!', hint: '1) Build WALL = SWAP; 2) Swap through the wall, then push NOT back through the wall (it swaps places with the brick!); 3) Insert NOT into LASER = NOT KILL!' },
      kg: { title: 'Гранит аркылуу уурдоо', subtitle: 'Керектүү NOT оператору дубалдын артында. АЛМАШ сөздөр менен кантип иштээрин эсте!', hint: '1) ДУБАЛ = АЛМАШ түз; 2) Дубалдан өтүп NOT сөзүн артка дубал аркылуу түрт; 3) ЛАЗЕР = NOT КОРКУН. түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 32, allowFlip: true,
  }
}

function genHardAlchemyChain(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Запертая дверь x=7 + ров из лавы x=9. Ни одного ключа и ни одного куба — только 2 смертельных БАГА и 1 знак «=»!
  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 7, 0, 8, doorY)
  g.put('obj:door', 7, doorY)
  g.col('obj:lava', 9)
  g.put('obj:flag', 11, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(10, 5, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(10, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 8, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(0, 8, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])

  // 2 смертельных бага -> оба превратятся в ключи; один откроет дверь, второй погасит лаву!
  g.put('obj:bug', 5, doorY)
  g.put('obj:bug', 5, doorY === 3 ? 5 : 3)

  // Всего ОДИН '=': фаза 1 БАГ = КЛЮЧ, фаза 2 КЛЮЧ = ТОЛКАЙ!
  g.put('w_noun:bug', 1, 2)
  g.put('w_op:is', 2, 3)
  g.put('w_noun:key', 3, 2)
  g.put('w_prop:push', 3, 6)

  g.put('obj:bot', 1, 5)

  return {
    archetypeId: 'hard_alchemy_chain',
    i18n: {
      ru: { title: 'Алхимия двух замков', subtitle: 'Дверь и лава, но на поле лишь смертельные баги и один знак «=». Превращение необратимо!', hint: '1) Собери БАГ = КЛЮЧ (оба бага навсегда станут ключами); 2) Пересобери КЛЮЧ = ТОЛКАЙ; 3) Одним ключом открой дверь, вторым погаси лаву!' },
      en: { title: 'Twin-Lock Alchemy', subtitle: 'A door and a lava moat, yet only lethal bugs and one "=". Remember: transformations are permanent!', hint: '1) Form BUG = KEY (both bugs permanently become keys); 2) Rebuild KEY = PUSH; 3) Unlock the door with one key and bridge lava with the second!' },
      kg: { title: 'Эки кулпунун алхимиясы', subtitle: 'Эшик жана лава, бирок талаада кооптуу каталар жана бир гана «=». Өзгөрүү түбөлүктүү!', hint: '1) КАТА = АЧКЫЧ түз (экөө тең ачкыч болот); 2) АЧКЫЧ = ТҮРТ кыл; 3) Бири менен эшикти ач, экинчиси менен лаваны өчүр!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 30, allowFlip: false,
  }
}

function genHardPortalAlchemyRelay(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Непробиваемая стена x=7. Справа есть ОДИН портал и ФЛАГ. Слева портала НЕТ — только КУБ!
  g.col('obj:wall', 7)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(10, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  // Справа: одинокий портал + лазер, отключаемый не нужен (или лазер за дверью — нет, пусть в правой комнате лабиринт!)
  g.put('obj:portal', 9, 2)
  g.col('obj:wall', 10, 1, 6, 6)
  g.put('obj:flag', 12, randInt(rng, 2, 4))

  // Слева: КУБ + слова КУБ, ПОРТАЛ, ТЕЛЕПОРТ и ОДИН '=' (+ приманка СТОП)
  g.put('obj:box', 4, 2)
  g.put('w_noun:box', 1, 4)
  g.put('w_op:is', 2, 5)
  g.put('w_noun:portal', 3, 4)
  g.put('w_prop:tele', 5, 5)
  g.put('w_prop:push', 1, 7) // приманка
  g.put('obj:bot', 1, 2)

  return {
    archetypeId: 'hard_portal_alchemy_relay',
    i18n: {
      ru: { title: 'Сделай портал сам', subtitle: 'Порталу нужна пара, а в твоей комнате стоит лишь обычный куб и один знак «=».', hint: '1) Собери КУБ = ПОРТАЛ (куб навсегда превратится во второй портал!); 2) Разбери и собери ПОРТАЛ = ТЕЛЕПОРТ; 3) Прыгай в созданный портал!' },
      en: { title: 'Forge Your Own Portal', subtitle: 'A portal needs a twin, yet your room only holds a plain box and a single "=".', hint: '1) Build BOX = PORTAL (the box permanently morphs into a second portal!); 2) Reuse "=" to form PORTAL = TELE; 3) Step through!' },
      kg: { title: 'Порталды өзүң жаса', subtitle: 'Порталга түгөй керек, бирок бөлмөңдө жөнөкөй куб жана бир гана «=» бар.', hint: '1) КУБ = ПОРТАЛ түз (куб экинчи порталга айланат!); 2) Ошол эле «=» менен ПОРТАЛ = ПОРТАЛ түз; 3) Порталга кир!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 27, allowFlip: false,
  }
}

function genHardReverseIdentity(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Дверь x=6 заперта, КЛЮЧ, ФЛАГ и «= ПОБЕДА» лежат СПРАВА!
  // Поэтому нельзя считерить БОТ = ПОБЕДА в левом зале — сначала стань ФЛАГОМ (выбив слово БОТ!),
  // открой дверь ключом, протащи свободное слово БОТ в правый зал к «= ПОБЕДА», и коснись своего Бота!
  const doorY = randInt(rng, 3, 4)
  g.col('obj:wall', 6, 0, 8, doorY)
  g.put('obj:door', 6, doorY)

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(3, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(7, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(10, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(10, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  // Слева (комната бота): БОТ = ТЫ на y=4, слово ФЛАГ над ним -> вытолкни БОТ вниз на (2,5), став ФЛАГОМ!
  g.putH(2, 4, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_noun:flag', 2, 2)
  g.put('obj:bot', 4, 6)

  // Справа: КЛЮЧ, ФЛАГ и «= ПОБЕДА» (ждёт слово БОТ из левого зала на (8,6)!)
  g.put('obj:key', 8, doorY)
  g.put('obj:flag', 11, doorY)
  g.put('w_op:is', 9, 6)
  g.put('w_prop:win', 10, 6)

  return {
    archetypeId: 'hard_reverse_identity',
    i18n: {
      ru: { title: 'Парадокс: Флаг идёт к Боту', subtitle: 'Ключ и «= ПОБЕДА» за запертой дверью. Поменяй местами героя и цель, освободив слово БОТ!', hint: '1) Столкни ФЛАГ вниз на БОТ -> ФЛАГ = ТЫ (слово БОТ освободится!); 2) Флагом открой дверь ключом; 3) Протащи свободное слово БОТ вправо к «= ПОБЕДА» и коснись Бота!' },
      en: { title: 'Reverse Identity Paradox', subtitle: 'The key and "= WIN" are behind the locked door. Swap hero and goal by freeing the BOT word!', hint: '1) Push FLAG down onto BOT -> FLAG = YOU (freeing the BOT word!); 2) Open the door with the key as the Flag; 3) Push BOT right into "= WIN" and touch your Bot!' },
      kg: { title: 'Тескери парадокс', subtitle: 'Ачкыч жана «= ЖЕҢИШ» жабык эшиктин артында. БОТ сөзүн бошотуп, баатыр менен максатты алмаштыр!', hint: '1) ЖЕЛЕКти БОТко түрт -> ЖЕЛЕК = СЕН (БОТ сөзү бошойт!); 2) Желек менен эшикти ач; 3) БОТ сөзүн оңго «= ЖЕҢИШ» жанына түртүп ботко тий!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 34, allowFlip: false,
  }
}

function genHardDualRoomSyncDoor(rng: () => number): Draft {
  const g = new GridBuilder(13, 10)
  // Горизонтальная стена y=5 делит на просторный верхний пульт (y=1..4) и нижний бункер (y=6..8)!
  g.row('obj:wall', 5)

  // В нижнем бункере (y=6..8): вертикальная стена x=8 с дверью на y=7, ключ на (5,7), куб на (2,8), флаг на (11,6..8)
  g.col('obj:wall', 8, 6, 8, 7)
  g.put('obj:door', 8, 7)
  g.put('obj:key', 5, 7)
  g.put('obj:box', 2, 8)
  g.put('obj:flag', 11, randInt(rng, 6, 8))
  // Опора наверху для синхронизации фазы
  g.put('obj:wall', 9, 1); g.put('obj:wall', 9, 2)

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(8, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(0, 9, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(4, 9, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(9, 9, ['w_noun:flag', 'w_op:is', 'w_prop:win'])

  // В верхнем зале (y=1..4): БОТ = ТЫ на y=2, КУБ на (1,2), AND на (2,3) — y=4 свободен для толкания вверх!
  g.putH(5, 2, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_noun:box', 1, 2)
  g.put('w_op:and', 2, 3)
  g.put('obj:bot', 1, 1)

  return {
    archetypeId: 'hard_dual_room_sync_door',
    i18n: {
      ru: { title: 'Операция в двух залах', subtitle: 'Ключ и запертая дверь в нижнем бункере. Управляй кубом дистанционно через AND!', hint: 'Собери КУБ AND БОТ = ТЫ наверху, затем веди куб внизу так, чтобы протолкнуть ключ в дверь и дойти до флага.' },
      en: { title: 'Dual-Room Operations', subtitle: 'The key and locked door sit in the sealed bunker below. Remotely pilot the box via AND!', hint: 'Build BOX AND BOT = YOU upstairs, then maneuver the lower box to shove the key through the door to the flag.' },
      kg: { title: 'Эки залдагы операция', subtitle: 'Ачкыч менен жабык эшик төмөнкү бункерде. AND аркылуу кубду алыстан башкар!', hint: 'Жогоруда КУБ AND БОТ = СЕН түзүп, төмөндөгү куб менен ачкычты эшикке түртүп желекке жет.' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 29, allowFlip: false,
  }
}

function genHardPullAndSwapVault(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Двойной вызов новых механик: 1) Вытяни КЛЮЧ из тупика через ТЯНИ -> переключи на ТОЛКАЙ и открой ДВЕРЬ x=7;
  // 2) За дверью сплошная ЛАВА x=9 — используй ОБМЕН (пересобрав ЛАВА = ОБМЕН на том же «=»)!
  g.put('obj:wall', 0, 5); g.put('obj:wall', 1, 5); g.put('obj:wall', 2, 5)
  g.put('obj:wall', 0, 6); g.put('obj:key', 1, 6)
  g.put('obj:wall', 0, 7); g.put('obj:wall', 1, 7); g.put('obj:wall', 2, 7)

  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 7, 0, 8, doorY)
  g.put('obj:door', 7, doorY)
  g.col('obj:lava', 9)
  g.put('obj:flag', 11, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(3, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(10, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 8, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])

  // В Зале 1 всего ОДИН свободный '=' для 3 ролей: КЛЮЧ = ТЯНИ -> КЛЮЧ = ТОЛКАЙ -> ЛАВА = ОБМЕН!
  g.put('w_noun:key', 2, 2)
  g.put('w_op:is', 3, 2)
  g.put('w_prop:pull', 4, 3)
  g.put('w_prop:push', 5, 5)
  g.put('w_noun:lava', 2, 4)
  g.put('w_prop:swap', 4, 6)
  g.put('obj:bot', 4, 4)

  return {
    archetypeId: 'hard_pull_and_swap_vault',
    i18n: {
      ru: { title: 'ТЯНИ, ТОЛКАЙ, ОБМЕН!', subtitle: 'Ключ в тупике, дверь заперта, за ней река лавы — и всего один «=» на все три шага.', hint: '1) КЛЮЧ = ТЯНИ (вытяни ключ из ниши); 2) КЛЮЧ = ТОЛКАЙ (открой дверь); 3) ЛАВА = ОБМЕН (поменяйся с лавой и забери флаг)!' },
      en: { title: 'PULL, PUSH, SWAP!', subtitle: 'A trapped key, a locked door, a lava river — and ONE "=" to orchestrate all three.', hint: '1) KEY = PULL (extract the key); 2) KEY = PUSH (unlock the door); 3) LAVA = SWAP (trade spots with lava to reach the flag)!' },
      kg: { title: 'ТАРТ, ТҮРТ, АЛМАШ!', subtitle: 'Ачкыч туңгуюкта, эшик жабык, артында лава — үч кадамга бир гана «=» бар.', hint: '1) АЧКЫЧ = ТАРТ (ачкычты чыгар); 2) АЧКЫЧ = ТҮРТ (эшикти ач); 3) ЛАВА = АЛМАШ (лава менен алмашып желекке жет)!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 46, allowFlip: false,
  }
}

function genHardFloatSacrifice(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Дверь x=6 + двойная защита за дверью: ЛАВА x=8 и ЛАЗЕР x=9!
  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 6, 0, 8, doorY)
  g.put('obj:door', 6, doorY)
  g.col('obj:lava', 8)
  g.col('obj:laser', 9)
  g.put('obj:flag', 11, randInt(rng, 2, 5))

  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(0, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(3, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(10, 7, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(10, 8, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])

  // В Зале 1: БОТ = ТЫ (можно дописать AND ПОЛЁТ!), но AND всего ОДИН — сначала собери КУБ = ТОЛКАЙ AND ОТКРОЙ!
  g.putH(1, 1, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_noun:box', 1, 5)
  g.put('w_op:is', 2, 5)
  g.put('w_prop:push', 3, 6)
  g.put('w_op:and', 4, 4)
  g.put('w_prop:open', 5, 5)
  g.put('w_prop:float', 5, 2)

  g.put('obj:box', 3, 3)
  g.put('obj:bot', 1, 3)

  return {
    archetypeId: 'hard_float_sacrifice',
    i18n: {
      ru: { title: 'Один AND на два этапа', subtitle: 'Впереди дверь, лава и лазеры. Оператор AND понадобится дважды в разном порядке!', hint: '1) Собери КУБ = ТОЛКАЙ AND ОТКРОЙ и вскрой кубом дверь; 2) Перенеси AND к «БОТ = ТЫ» -> БОТ = ТЫ AND ПОЛЁТ и перелети лаву с лазерами!' },
      en: { title: 'One AND, Two Phases', subtitle: 'A locked door, lava, and lasers lie ahead. You must recycle AND across two different laws!', hint: '1) Build BOX = PUSH AND OPEN to unlock the door; 2) Carry AND up to form BOT = YOU AND FLOAT and soar over lava & lasers!' },
      kg: { title: 'Эки этапка бир AND', subtitle: 'Алдыда эшик, лава жана лазерлер. AND операторун эки башка эрежеде колдон!', hint: '1) КУБ = ТҮРТ AND АЧ түзүп эшикти ач; 2) AND блогун жогору алып барып БОТ = СЕН AND УЧУУ түз да учуп өт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 38, allowFlip: false,
  }
}

function genHardTwinBotLaserSacrifice(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  const doorY = randInt(rng, 3, 5)
  g.col('obj:wall', 6, 0, 8, doorY)
  g.put('obj:door', 6, doorY)
  g.col('obj:laser', 11)
  g.put('obj:flag', 13, randInt(rng, 2, 4))

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(12, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(12, 5, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(12, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 8, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])

  // Зал 1: 2 бота + БОТ, =, ОТКРОЙ (1 свободный '='!)
  g.put('obj:bot', 1, 6)
  g.put('obj:bot', 4, 5)
  g.put('w_noun:bot', 2, 2)
  g.put('w_op:is', 3, 3)
  g.put('w_prop:open', 4, 2)

  // Зал 2: ЛАЗЕР _ _ ОПАСНО + NOT (ждёт тот же '=' из Зала 1!)
  g.put('w_noun:laser', 7, 3)
  g.put('w_op:not', 8, 5)
  g.put('w_prop:kill', 10, 3)

  return {
    archetypeId: 'hard_twin_bot_laser_sacrifice',
    i18n: {
      ru: { title: 'Два бота: таран и хакер', subtitle: 'Дверь без ключей, за ней лазеры, на поле два бота и единственный знак «=».', hint: '1) Собери БОТ = ОТКРОЙ — передний бот откроет собой дверь; 2) Выжившим ботом перенеси «=» во 2-й зал и собери ЛАЗЕР = NOT ОПАСНО!' },
      en: { title: 'Two Bots: Ram & Hacker', subtitle: 'A keyless door, lasers beyond, two bots, and one shared "=".', hint: '1) Form BOT = OPEN — the lead bot unlocks the door; 2) With the survivor, carry "=" into Room 2 to form LASER = NOT KILL!' },
      kg: { title: 'Эки бот: таран жана хакер', subtitle: 'Ачкычсыз эшик, артында лазерлер, эки бот жана жалгыз «=».', hint: '1) БОТ = АЧ түз — биринчи бот эшикти ачат; 2) Экинчи бот менен «=» белгисин 2-залга алып өтүп ЛАЗЕР = NOT КОРКУН. түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 42, allowFlip: false,
  }
}

function genHardVaultEscapeOrder(rng: () => number): Draft {
  const g = new GridBuilder(14, 9)
  const doorY = randInt(rng, 3, 4)
  g.col('obj:wall', 3)
  g.col('obj:wall', 9, 0, 8, doorY)
  g.put('obj:door', 9, doorY)
  g.put('obj:key', 1, 4)

  g.putH(0, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(4, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 8, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(11, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(11, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(11, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:wall', 5, 2)
  g.put('w_op:is', 6, 3)
  g.put('w_prop:swap', 7, 2)
  g.put('obj:bot', 6, 6)

  g.put('w_noun:flag', 11, 2)
  g.put('w_prop:win', 13, 2)
  g.put('obj:flag', 13, 4)

  return {
    archetypeId: 'hard_vault_escape_order',
    i18n: {
      ru: { title: 'Ловушка каменного сейфа', subtitle: 'Ключ в западном сейфе, флаг обесточен на востоке, а свободный «=» всего один!', hint: '1) СТЕНА = ОБМЕН -> вытолкни ключ из сейфа и ВЫЙДИ сам; 2) Открой дверь ключом; 3) Разбери СТЕНА = ОБМЕН и отнеси «=» в ФЛАГ = ПОБЕДА!' },
      en: { title: 'Stone Vault Order', subtitle: 'The key sits in the west vault, the flag is offline in the east, and ONE "=" powers all!', hint: '1) WALL = SWAP -> push the key out of the vault and exit yourself; 2) Open the door; 3) Carry "=" to complete FLAG = WIN!' },
      kg: { title: 'Таш сейфтин тартиби', subtitle: 'Ачкыч батыш сейфте, желек чыгышта өчүк, ал эми «=» бирөө гана!', hint: '1) ДУБАЛ = АЛМАШ -> ачкычты сейфтен чыгарып өзүң да чык; 2) Эшикти ач; 3) «=» белгисин ЖЕЛЕК = ЖЕҢИШке алып бар!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 46, allowFlip: false,
  }
}

function genHardPortalBoxToKey(rng: () => number): Draft {
  const g = new GridBuilder(14, 9)
  const doorY = randInt(rng, 3, 4)
  g.col('obj:wall', 5)
  g.col('obj:wall', 10, 0, 8, doorY)
  g.put('obj:door', 10, doorY)
  g.put('obj:flag', 12, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(0, 7, ['w_noun:box', 'w_op:is', 'w_prop:push'])
  g.putH(0, 8, ['w_noun:portal', 'w_op:is', 'w_prop:tele'])
  g.putH(6, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(11, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(11, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(11, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(11, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('obj:portal', 3, 3)
  g.put('obj:box', 2, 3)
  g.put('obj:bot', 1, 5)

  g.put('obj:portal', 7, 2)
  g.put('w_noun:box', 6, 4)
  g.put('w_op:is', 7, 5)
  g.put('w_noun:key', 8, 4)
  g.put('w_prop:push', 8, 6)

  return {
    archetypeId: 'hard_portal_box_to_key',
    i18n: {
      ru: { title: 'Конвейер через измерения', subtitle: 'Три отсека: куб в первом, алхимия во втором, запертый флаг в третьем.', hint: '1) Отправь куб в портал и прыгни следом; 2) Во 2-м отсеке собери КУБ = КЛЮЧ; 3) Тем же «=» собери КЛЮЧ = ТОЛКАЙ и открой шлюз!' },
      en: { title: 'Dimensional Conveyor', subtitle: 'Three sectors: a box in Sector 1, alchemy in Sector 2, and a locked flag in Sector 3.', hint: '1) Warp the box through the portal and follow it; 2) Form BOX = KEY; 3) Reuse "=" to form KEY = PUSH and unlock the airlock!' },
      kg: { title: 'Өлчөмдөр конвейери', subtitle: 'Үч отсек: биринчиде куб, экинчиде алхимия, үчүнчүдө жабык желек.', hint: '1) Кубду порталга түртүп артынан кир; 2) КУБ = АЧКЫЧ түз; 3) Ошол эле «=» менен АЧКЫЧ = ТҮРТ кылып эшикти ач!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 36, allowFlip: false,
  }
}

function genHardPullBridgeAcrossHall(rng: () => number): Draft {
  const g = new GridBuilder(14, 9)
  g.put('obj:wall', 0, 3); g.put('obj:wall', 1, 3); g.put('obj:wall', 2, 3)
  g.put('obj:wall', 0, 4); g.put('obj:box', 1, 4)
  g.put('obj:wall', 0, 5); g.put('obj:wall', 1, 5); g.put('obj:wall', 2, 5)
  g.col('obj:lava', 9)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(11, 0, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])

  g.put('w_noun:box', 4, 2)
  g.put('w_op:is', 5, 3)
  g.put('w_prop:pull', 6, 2)
  g.put('w_prop:push', 6, 6)
  g.put('obj:bot', 5, 5)

  g.put('w_noun:flag', 11, 4)
  g.put('w_prop:win', 13, 4)
  g.put('obj:flag', 12, randInt(rng, 6, 7))

  return {
    archetypeId: 'hard_pull_bridge_across_hall',
    i18n: {
      ru: { title: 'Из шахты через лаву', subtitle: 'Единственный куб застрял в западной шахте, а за лавой ждёт обесточенный флаг.', hint: '1) КУБ = ТЯНИ -> вытащи куб из шахты; 2) КУБ = ТОЛКАЙ -> погаси лаву; 3) Пронеси этот же «=» в ФЛАГ = ПОБЕДА!' },
      en: { title: 'Shaft to Lava Bridge', subtitle: 'The sole box is wedged in a western shaft while the flag across lava is offline.', hint: '1) BOX = PULL -> extract the box; 2) BOX = PUSH -> bridge the lava; 3) Carry that same "=" into FLAG = WIN!' },
      kg: { title: 'Шахтадан лава аркылуу', subtitle: 'Жалгыз куб батыш шахтада камалуу, лаванын артындагы желек өчүк.', hint: '1) КУБ = ТАРТ -> кубду чыгар; 2) КУБ = ТҮРТ -> лаваны өчүр; 3) Ошол эле «=» белгисин ЖЕЛЕК = ЖЕҢИШке кой!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 48, allowFlip: false,
  }
}

function genHardLavaIntoBoxesClear(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  g.col('obj:lava', 7)
  g.col('obj:lava', 8)
  g.put('obj:flag', 11, randInt(rng, 2, 4))

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(10, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 7, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(10, 8, ['w_noun:box', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:lava', 2, 2)
  g.put('w_op:is', 3, 3)
  g.put('w_noun:box', 4, 2)
  g.put('w_prop:swap', 4, 6)
  g.put('obj:bot', 2, 5)

  return {
    archetypeId: 'hard_lava_into_boxes_clear',
    i18n: {
      ru: { title: 'Окаменение двойной реки', subtitle: 'Двойная река лавы, но КУБ = СТОП замуровано. Что случится, если лава станет кубами?', hint: '1) Собери ЛАВА = КУБ (обе полосы лавы навсегда застынут в кубы!); 2) На том же «=» собери КУБ = ОБМЕН и пройди сквозь них!' },
      en: { title: 'Petrifying the Twin River', subtitle: 'A double lava moat blocks you, and BOX = STOP is locked. What if lava turns to boxes?', hint: '1) Form LAVA = BOX (both lava columns permanently petrify into boxes!); 2) Reuse "=" to form BOX = SWAP and step right through!' },
      kg: { title: 'Кош дарыяны ташка айлантуу', subtitle: 'Кош лава дарыясы жолду тосот, КУБ = ТОКТО бекитилген. Лава кубга айланса эмне болот?', hint: '1) ЛАВА = КУБ түз (лава кубга айланат!); 2) Ошол эле «=» менен КУБ = АЛМАШ түзүп өтүп кет!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 30, allowFlip: true,
  }
}

function genHardSwapVaultDeMorgan(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  g.col('obj:wall', 3)
  g.col('obj:laser', 10)
  g.col('obj:bug', 11)
  g.put('obj:flag', 13, randInt(rng, 3, 6))

  g.putH(4, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 0, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])
  g.putH(12, 1, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(12, 8, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])

  g.put('w_op:not', 1, 4)

  g.put('w_noun:wall', 5, 2)
  g.put('w_op:is', 6, 3)
  g.put('w_prop:swap', 7, 2)

  g.put('w_noun:laser', 4, 5)
  g.put('w_op:and', 5, 6)
  g.put('w_noun:bug', 6, 5)
  g.put('w_prop:kill', 9, 5)
  g.put('obj:bot', 5, 4)

  return {
    archetypeId: 'hard_swap_vault_demorgan',
    i18n: {
      ru: { title: 'Сейф Де Моргана', subtitle: 'Оператор NOT заперт за гранитом, а путь к флагу стерегут и лазеры, и баги.', hint: '1) СТЕНА = ОБМЕН -> вытащи NOT из левого сейфа и выйди сам; 2) Собери в зале: ЛАЗЕР AND БАГ = NOT ОПАСНО!' },
      en: { title: 'De Morgan’s Vault', subtitle: 'NOT is sealed behind granite while both lasers and bugs guard the flag.', hint: '1) WALL = SWAP -> smuggle NOT out of the west vault and exit; 2) Assemble LASER AND BUG = NOT KILL!' },
      kg: { title: 'Де Морган сейфи', subtitle: 'NOT граниттин артында, ал эми желекти лазерлер да, каталар да кайтарат.', hint: '1) ДУБАЛ = АЛМАШ -> NOTту сейфтен чыгарып өзүң да чык; 2) Залда ЛАЗЕР AND КАТА = NOT КОРКУН. түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 46, allowFlip: false,
  }
}

// ============================================================================
// 4. 💀 ЭКСПЕРТ / ГЕНИЙ (8 многоуровневых шедевров, 13×9 & 15×9, 32–65+ ходов!)
// ============================================================================

function genExpertTripleEqualsCycle(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  // 3 ЗАЛА, 3 ПРЕГРАДЫ (Дверь x=6, Лава x=11, Выключенный Флаг в Зале 3) и ЕДИНСТВЕННЫЙ свободный «=»!
  // Зал 1: ключ застрял в тупиковой нише (y=6) -> КЛЮЧ = ТЯНИ -> КЛЮЧ = ТОЛКАЙ -> открыть дверь x=6!
  g.put('obj:wall', 0, 5); g.put('obj:wall', 1, 5); g.put('obj:wall', 2, 5)
  g.put('obj:wall', 0, 6); g.put('obj:key', 1, 6)
  g.put('obj:wall', 0, 7); g.put('obj:wall', 1, 7); g.put('obj:wall', 2, 7)

  const doorY = randInt(rng, 3, 4)
  g.col('obj:wall', 6, 0, 8, doorY)
  g.put('obj:door', 6, doorY)
  g.col('obj:lava', 11)
  g.put('obj:box', 9, 5)
  g.put('obj:flag', 13, 5)

  // Замурованные базовые правила (x=6 и x=11 полностью свободны; КЛЮЧ = ОТКРОЙ в Зале 2, чтобы '=' не прилипал к потолку!)
  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(3, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(7, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(12, 0, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(12, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(12, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  // Зал 1: КЛЮЧ, ТЯНИ, ТОЛКАЙ и единственный свободный '='!
  g.put('w_noun:key', 2, 2)
  g.put('w_op:is', 3, 3)
  g.put('w_prop:pull', 4, 2)
  g.put('w_prop:push', 4, 5)
  g.put('obj:bot', 3, 5)

  // Зал 2 (x=7..10): слово КУБ (ждёт '=' и 'ТОЛКАЙ' из Зала 1!)
  g.put('w_noun:box', 8, 2)

  // Зал 3 (x=12..14): ФЛАГ _ ПОБЕДА (ждёт тот же '=' из Зала 2!)
  g.put('w_noun:flag', 12, 3)
  g.put('w_prop:win', 14, 3)

  return {
    archetypeId: 'exp_triple_equals_cycle',
    i18n: {
      ru: { title: 'Тройной цикл одного «=»', subtitle: 'Три зала, тупик, дверь, река лавы и выключенный флаг — а «=» всего один.', hint: '1) КЛЮЧ = ТЯНИ (вытащи ключ) -> КЛЮЧ = ТОЛКАЙ (открой дверь); 2) Пронеси «=» и ТОЛКАЙ в Зал 2 -> КУБ = ТОЛКАЙ (погаси лаву); 3) Пронеси «=» в Зал 3 -> ФЛАГ = ПОБЕДА!' },
      en: { title: 'Triple Cycle of One "="', subtitle: 'Three rooms, a dead-end alcove, a door, lava, and an offline flag — powered by ONE "=".', hint: '1) KEY = PULL then KEY = PUSH to open the door; 2) Carry "=" & PUSH into Room 2 -> BOX = PUSH into lava; 3) Carry "=" into Room 3 -> FLAG = WIN!' },
      kg: { title: 'Бир «=» үч цикли', subtitle: 'Үч зал, туңгуюк, эшик, лава жана өчүк желек — баарына бир гана «=» бар.', hint: '1) АЧКЫЧ = ТАРТ -> АЧКЫЧ = ТҮРТ (эшикти ач); 2) «=» менен ТҮРТтү 2-залга өткөр -> КУБ = ТҮРТ (лаваны өчүр); 3) «=» 3-залга өткөр -> ЖЕЛЕК = ЖЕҢИШ!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 65, allowFlip: false,
  }
}

function genExpertPortalSmuggleFloat(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  // Зал 1 (x=0..6) | Стена x=7 | Зал 2 (x=8..14) с лазерами x=11 перед Флагом!
  g.col('obj:wall', 7)
  g.col('obj:laser', 11)

  g.putH(12, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 8, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])

  // Зал 1: БОТ = ТЫ (можно расширить AND ПОЛЁТ!), Портал А, слова ПОРТАЛ, =, ТЕЛЕПОРТ, ПОБЕДА!
  g.putH(1, 1, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_op:and', 4, 2)
  g.put('w_prop:float', 5, 2)

  g.put('obj:portal', 5, 4)
  g.put('w_prop:win', 3, 4)
  g.put('w_noun:portal', 1, 6)
  g.put('w_op:is', 2, 7)
  g.put('w_prop:tele', 4, 6)
  g.put('obj:bot', 1, 4)

  // Зал 2: Портал Б, ФЛАГ = (без ПОБЕДА!), лазеры x=11, Флаг за лазерами!
  g.put('obj:portal', 9, 4)
  g.put('w_noun:flag', 8, 6)
  g.put('w_op:is', 9, 6)
  g.put('obj:flag', 13, randInt(rng, 2, 6))

  return {
    archetypeId: 'exp_portal_smuggle_float',
    i18n: {
      ru: { title: 'Контрабанда в небесах', subtitle: 'Флаг за стеной и за лазерами, а его правило неполно. Сделай два шага до прыжка!', hint: '1) Собери ПОРТАЛ = ТЕЛЕПОРТ; 2) Затолкни слово ПОБЕДА в портал; 3) Собери БОТ = ТЫ AND ПОЛЁТ; 4) Прыгай в портал, собери ФЛАГ = ПОБЕДА и перелети лазеры!' },
      en: { title: 'Skybound Smuggler', subtitle: 'The flag sits behind walls and lasers, and its law is incomplete. Prepare twice before warping!', hint: '1) Build PORTAL = TELE; 2) Push WIN into the portal; 3) Build BOT = YOU AND FLOAT; 4) Warp in, finish FLAG = WIN, and fly over the lasers!' },
      kg: { title: 'Асмандагы контрабанда', subtitle: 'Желек дубал менен лазерлердин артында, эрежеси толук эмес. Секирерден мурун эки даярдык көр!', hint: '1) ПОРТАЛ = ПОРТАЛ түз; 2) ЖЕҢИШ сөзүн порталга түрт; 3) БОТ = СЕН AND УЧУУ түз; 4) Порталга кирип ЖЕЛЕК = ЖЕҢИШ түз да лазерден учуп өт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 38, allowFlip: false,
  }
}

function genExpertSyncRemoteCompiler(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Глухая горизонтальная стена y=5! Верхний пульт y=1..4, нижний запечатанный бункер y=6..8!
  g.row('obj:wall', 5)
  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])

  // Верхний зал (y=1..4): БОТ = ТЫ на y=2, КУБ на (1,2), AND на (2,3) — y=4 открыт для толкания вверх!
  g.putH(5, 2, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_noun:box', 1, 2)
  g.put('w_op:and', 2, 3)
  g.put('obj:bot', 1, 1)

  // Нижний запечатанный зал (y=6..8): КУБ, ФЛАГ = _ на y=8 (ПОБЕДА лежит 1 клеткой выше на (8,7)!), и сам ФЛАГ!
  g.put('obj:box', 2, 7)
  g.put('w_noun:flag', 6, 8)
  g.put('w_op:is', 7, 8)
  g.put('w_prop:win', 8, 7)
  g.put('obj:flag', 11, randInt(rng, 6, 8))
  // Опора внизу, чтобы выровнять фазу
  g.put('obj:wall', 4, 7)

  return {
    archetypeId: 'exp_sync_remote_compiler',
    i18n: {
      ru: { title: 'Удалённый компилятор', subtitle: 'Нижний зал замурован, а ФЛАГ = ПОБЕДА там не собрано. Собери код чужими руками!', hint: '1) Собери КУБ AND БОТ = ТЫ наверху; 2) Заведи нижний куб над словом ПОБЕДА на (8,6); 3) Толкни ПОБЕДА вниз в строку ФЛАГ = ПОБЕДА и дойди кубом до флага!' },
      en: { title: 'Remote Compiler', subtitle: 'The lower room is completely sealed and FLAG = WIN is broken inside. Compile it remotely!', hint: '1) Form BOX AND BOT = YOU upstairs; 2) Steer the lower box above WIN at (8,6); 3) Push WIN down into FLAG = WIN and touch the flag!' },
      kg: { title: 'Алыскы компилятор', subtitle: 'Төмөнкү зал бекитилген, анда ЖЕЛЕК = ЖЕҢИШ толук эмес. Кодду алыстан чогулт!', hint: '1) Жогоруда КУБ AND БОТ = СЕН түз; 2) Кубду ЖЕҢИШ үстүнө (8,6) алып бар; 3) ЖЕҢИШти төмөн түртүп ЖЕЛЕК = ЖЕҢИШ түз да желекке жет!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 34, allowFlip: false,
  }
}

function genExpertSwapChainAlchemy(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Дверь x=7 + река лавы x=9. Ни ключей, ни кубов — только 1 смертельный БАГ, и ОДИН '=' на 3 фазы:
  // Фаза 1: БАГ = КЛЮЧ -> Фаза 2: КЛЮЧ = ТОЛКАЙ (открываем дверь!) -> Фаза 3: ЛАВА = ОБМЕН (перепрыгиваем лаву!)
  const doorY = randInt(rng, 2, 4)
  g.col('obj:wall', 7, 0, 8, doorY)
  g.put('obj:door', 7, doorY)
  g.col('obj:lava', 9)
  g.put('obj:flag', 11, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(10, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(3, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 6, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(10, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(10, 8, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(0, 8, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])

  g.put('obj:bug', 5, doorY)

  // Всего ОДИН '=' для 3 разных законов (слева от x=5, чтобы не мешать пути ключа к двери!)
  g.put('w_noun:bug', 1, 2)
  g.put('w_op:is', 2, 3)
  g.put('w_noun:key', 3, 2)
  g.put('w_prop:push', 3, 4)
  g.put('w_noun:lava', 1, 6)
  g.put('w_prop:swap', 3, 6)
  g.put('obj:bot', 1, 4)

  return {
    archetypeId: 'exp_swap_chain_alchemy',
    i18n: {
      ru: { title: 'Квантовая алхимия', subtitle: 'Один баг, дверь, река лавы и единственный «=». Три переключения законов реальности!', hint: '1) БАГ = КЛЮЧ (баг станет ключом); 2) КЛЮЧ = ТОЛКАЙ (открой дверь); 3) ЛАВА = ОБМЕН (шагни в лаву и окажись у флага)!' },
      en: { title: 'Quantum Alchemy', subtitle: 'One deadly bug, a door, a lava moat, and ONE "=". Rewrite reality three times in sequence!', hint: '1) BUG = KEY (morph the bug); 2) KEY = PUSH (unlock the door); 3) LAVA = SWAP (swap right across the lava to the flag)!' },
      kg: { title: 'Квант алхимиясы', subtitle: 'Бир ката, эшик, лава дарыясы жана жалгыз «=». Мыйзамдарды үч жолу кайра жаз!', hint: '1) КАТА = АЧКЫЧ; 2) АЧКЫЧ = ТҮРТ (эшикти ач); 3) ЛАВА = АЛМАШ (лава менен алмашып желекке жет)!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 36, allowFlip: false,
  }
}

function genExpertReverseFlyingFlag(rng: () => number): Draft {
  const g = new GridBuilder(13, 9)
  // Дверь x=6 с ключом и «= ПОБЕДА» в среднем зале (x=7..9) + река лавы x=10 перед ФЛАГОМ (x=11)!
  // Считерить БОТ = ПОБЕДА невозможно — «= ПОБЕДА» за дверью!
  // 1) Допиши AND ПОЛЁТ к БОТ = ТЫ -> 2) Выбей БОТ словом ФЛАГ (ФЛАГ = ТЫ AND ПОЛЁТ!) ->
  // 3) Флагом перелети лаву, открой дверь ключом -> 4) Протащи свободное слово БОТ к «= ПОБЕДА» -> 5) Коснись Бота!
  const doorY = randInt(rng, 3, 4)
  g.col('obj:wall', 6, 0, 8, doorY)
  g.put('obj:door', 6, doorY)
  g.col('obj:lava', 10, 0, 8)

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(3, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(7, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(0, 8, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(3, 8, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(7, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  // Слева (x=0..5): БОТ = ТЫ на y=4 (можно дописать AND ПОЛЁТ на x=4,5!), ФЛАГ над БОТ на (1,2) -> выбивает БОТ на (1,5)!
  g.putH(1, 4, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_op:and', 3, 6)
  g.put('w_prop:float', 4, 6)
  g.put('w_noun:flag', 1, 2)
  g.put('obj:bot', 3, 2)

  // Средний зал (x=7..9): КЛЮЧ и «= ПОБЕДА» (ждёт слово БОТ на (7,6)!)
  g.put('obj:key', 8, doorY)
  g.put('w_op:is', 8, 6)
  g.put('w_prop:win', 9, 6)

  // Справа (за лавой x=10): ФЛАГ
  g.put('obj:flag', 11, doorY)

  return {
    archetypeId: 'exp_reverse_flying_flag',
    i18n: {
      ru: { title: 'Летающий флаг-спасатель', subtitle: 'Флаг отрезан лавой, а «= ПОБЕДА» заперто за дверью. Освободи слово БОТ в правильном порядке!', hint: '1) Допиши БОТ = ТЫ AND ПОЛЁТ; 2) Замени БОТ на ФЛАГ (слово БОТ освободится!); 3) Флагом перелети лаву, открой дверь ключом, протащи слово БОТ к «= ПОБЕДА» и коснись Бота!' },
      en: { title: 'Flying Flag Rescue', subtitle: 'The flag is cut off by lava and "= WIN" lies behind the door. Free the BOT word in exact order!', hint: '1) Append AND FLOAT to BOT = YOU; 2) Push FLAG onto BOT (freeing BOT!); 3) Fly over lava as Flag, unlock the door, push BOT into "= WIN", and touch your Bot!' },
      kg: { title: 'Учкан желек-куткаруучу', subtitle: 'Желек лаванын артында, «= ЖЕҢИШ» эшиктин артында. БОТ сөзүн туура тартипте бошот!', hint: '1) БОТ = СЕН AND УЧУУ түз; 2) БОТ ордуна ЖЕЛЕК кой; 3) Желек менен лавадан учуп, эшикти ач, БОТ сөзүн «= ЖЕҢИШ» жанына түртүп ботко тий!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 48, allowFlip: false,
  }
}

function genExpertPortalSwapHeist(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  // 3 КАМЕРЫ: Камера 1 (x=0..4) | Стена x=5 | Камера 2 (x=6..9) | Река лавы x=10 | Камера 3 (x=11..14) с Флагом!
  g.col('obj:wall', 5)
  g.col('obj:lava', 10)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(12, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(12, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 8, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])

  // Камера 1: СТЕНА = ОБМЕН (не собрано) + слово ТЕЛЕПОРТ (надо протащить через SWAP-стену в Камеру 2!)
  g.put('w_noun:wall', 1, 2)
  g.put('w_op:is', 2, 3)
  g.put('w_prop:swap', 3, 2)
  g.put('w_prop:tele', 3, 5)
  g.put('obj:bot', 1, 5)

  // Камера 2: Портал А + ПОРТАЛ = (без ТЕЛЕПОРТ!)
  g.put('obj:portal', 8, 2)
  g.put('w_noun:portal', 7, 5)
  g.put('w_op:is', 8, 5)

  // Камера 3 (за лавой): Портал Б + Флаг
  g.put('obj:portal', 12, 2)
  g.put('obj:flag', 13, randInt(rng, 4, 6))

  return {
    archetypeId: 'exp_portal_swap_heist',
    i18n: {
      ru: { title: 'Двойной прорыв: ОБМЕН + Портал', subtitle: 'Две разные преграды — гранит и лава. Пронеси слово сквозь стену, чтобы оживить портал!', hint: '1) Собери СТЕНА = ОБМЕН; 2) Протолкни ТЕЛЕПОРТ сквозь стену x=5 в Камеру 2; 3) Обменяйся со стеной сам, собери ПОРТАЛ = ТЕЛЕПОРТ и прыгай через лаву!' },
      en: { title: 'Twin Heist: SWAP + Portal', subtitle: 'Two distinct barriers — granite and lava. Smuggle a word through solid stone to power the portal!', hint: '1) Build WALL = SWAP; 2) Push TELE straight through wall x=5 into Chamber 2; 3) Swap yourself across, complete PORTAL = TELE, and warp over the lava!' },
      kg: { title: 'Кош бузуу: АЛМАШ + Портал', subtitle: 'Эки башка тосмо — гранит жана лава. Порталды иштетүү үчүн сөздү дубалдан өткөр!', hint: '1) ДУБАЛ = АЛМАШ түз; 2) ПОРТАЛ (касиет) сөзүн дубал аркылуу 2-бөлмөгө түрт; 3) Өзүң өтүп порталды иштет да лавадан өт!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 36, allowFlip: false,
  }
}

function genExpertDeMorganDoubleNot(rng: () => number): Draft {
  const g = new GridBuilder(16, 9)
  // Закон Де Моргана в коде: СТЕНА x=5, ЛАЗЕР x=11, БАГИ x=12! ВСЕ ТРИ ПРАВИЛА НЕДОСЯГАЕМЫ!
  // 1) В Зале 1 собери СТЕНА = ТОЛКАЙ и вытолкни один кирпич стены вправо;
  // 2) Перенеси «=» и NOT в Зал 2 (x=6..10) и собери ВЕРТИКАЛЬНЫЙ Закон Де Моргана:
  //    ЛАЗЕР / AND / БАГ / = / NOT / ОПАСНО — обе смертельные полосы погаснут ОДНИМ законом!
  g.col('obj:wall', 5)
  g.col('obj:laser', 11)
  g.col('obj:bug', 12)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(0, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(13, 0, ['w_noun:laser', 'w_op:is', 'w_prop:kill'])
  g.putH(13, 1, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(13, 8, ['w_noun:bug', 'w_op:is', 'w_prop:kill'])

  // Зал 1 (x=0..4): СТЕНА, =, ТОЛКАЙ и NOT!
  g.put('w_noun:wall', 1, 2)
  g.put('w_op:is', 2, 3)
  g.put('w_prop:push', 3, 2)
  g.put('w_op:not', 3, 5)
  g.put('obj:bot', 1, 5)

  // Зал 2 (x=6..10): вертикальная заготовка на x=8 (y=1..6): ЛАЗЕР, AND(рядом), БАГ, _, _, ОПАСНО!
  g.put('w_noun:laser', 8, 1)
  g.put('w_op:and', 9, 2)
  g.put('w_noun:bug', 8, 3)
  g.put('w_prop:kill', 8, 6)

  // Зал 3 (x=13..15): Флаг!
  g.put('obj:flag', 14, randInt(rng, 3, 6))

  return {
    archetypeId: 'exp_demorgan_not_and',
    i18n: {
      ru: { title: 'Закон Де Моргана (AND + NOT)', subtitle: 'Стена, лазеры и рой багов замурованы. Одним «=» и одним NOT можно отключить сразу две смерти!', hint: '1) Собери СТЕНА = ТОЛКАЙ и проруби проход в стене; 2) Перенеси «=» и NOT в Зал 2 и собери вертикально на x=8: ЛАЗЕР AND БАГ = NOT ОПАСНО!' },
      en: { title: 'De Morgan’s Hack (AND + NOT)', subtitle: 'Walls, lasers, and lethal bugs are all locked. One "=" and one NOT can disarm two threats at once!', hint: '1) Build WALL = PUSH to carve a gap in the wall; 2) Carry "=" & NOT into Room 2 and stack vertically on x=8: LASER AND BUG = NOT KILL!' },
      kg: { title: 'Де Морган мыйзамы (AND + NOT)', subtitle: 'Дубал, лазерлер жана каталар бекитилген. Бир «=» жана бир NOT менен эки коркунучту чогуу өчүр!', hint: '1) ДУБАЛ = ТҮРТ түзүп дубалдан тешик ач; 2) «=» менен NOTту 2-залга өткөрүп вертикалдуу ЛАЗЕР AND КАТА = NOT КОРКУН. түз!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 46, allowFlip: false,
  }
}

function genExpertPullLabyrinth(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  // Два тупика с КЛЮЧОМ и КУБОМ + Запертая дверь x=8 + Река лавы x=11!
  g.put('obj:wall', 0, 1); g.put('obj:wall', 1, 1); g.put('obj:wall', 2, 1)
  g.put('obj:wall', 0, 2); g.put('obj:key', 1, 2)
  g.put('obj:wall', 0, 3); g.put('obj:wall', 1, 3); g.put('obj:wall', 2, 3)
  g.put('obj:wall', 0, 4); g.put('obj:wall', 1, 4); g.put('obj:wall', 2, 4)

  g.put('obj:wall', 0, 5); g.put('obj:wall', 1, 5); g.put('obj:wall', 2, 5)
  g.put('obj:wall', 0, 6); g.put('obj:box', 1, 6)
  g.put('obj:wall', 0, 7); g.put('obj:wall', 1, 7); g.put('obj:wall', 2, 7)

  const doorY = randInt(rng, 3, 5)
  g.col('obj:wall', 8, 0, 8, doorY)
  g.put('obj:door', 8, doorY)
  g.col('obj:lava', 11)
  g.put('obj:flag', 13, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(12, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(0, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(4, 8, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(12, 7, ['w_noun:door', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 8, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])

  // Слова в центре зала (x=3 свободен как вытяжной коридор для обоих тупиков!)
  g.put('w_noun:key', 4, 3)
  g.put('w_op:is', 5, 4)
  g.put('w_noun:box', 4, 5)
  g.put('w_prop:pull', 6, 3)
  g.put('w_prop:push', 6, 5)
  g.put('obj:bot', 4, 2)

  return {
    archetypeId: 'exp_pull_labyrinth',
    i18n: {
      ru: { title: 'Два тупика (ТЯНИ × 2)', subtitle: 'И ключ, и куб застряли в узких шахтах. Один знак «=» должен освободить обоих и открыть сейф!', hint: '1) КЛЮЧ = ТЯНИ -> вытащи ключ, затем КУБ = ТЯНИ -> вытащи куб; 2) КЛЮЧ = ТОЛКАЙ -> открой дверь x=8; 3) КУБ = ТОЛКАЙ -> погаси лаву x=11!' },
      en: { title: 'Twin Dead-Ends (PULL × 2)', subtitle: 'Both the key and box are wedged in tight shafts. Recycle ONE "=" to extract both and breach the vault!', hint: '1) Pull both out using KEY = PULL and BOX = PULL; 2) Switch to KEY = PUSH to open the door; 3) Switch to BOX = PUSH to bridge the lava!' },
      kg: { title: 'Эки туңгуюк (ТАРТ × 2)', subtitle: 'Ачкыч да, куб да тар уячаларда камалып турат. Бир «=» менен экөөнү тең чыгарып сейфти ач!', hint: '1) АЧКЫЧ = ТАРТ жана КУБ = ТАРТ менен экөөнү чыгар; 2) АЧКЫЧ = ТҮРТ менен эшикти ач; 3) КУБ = ТҮРТ менен лаваны өчүр!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 58, allowFlip: false,
  }
}

function genExpertTwinBotTriplePhase(rng: () => number): Draft {
  const g = new GridBuilder(16, 9)
  const doorY = randInt(rng, 3, 4)
  g.col('obj:wall', 6, 0, 8, doorY)
  g.put('obj:door', 6, doorY)
  g.col('obj:lava', 11)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(3, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(13, 0, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(13, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(13, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('obj:bot', 1, 6)
  g.put('obj:bot', 4, 5)
  g.put('w_noun:bot', 2, 2)
  g.put('w_op:is', 3, 3)
  g.put('w_prop:open', 4, 2)

  g.put('obj:box', 9, 5)
  g.put('w_noun:box', 8, 2)
  g.put('w_prop:push', 9, 6)

  g.put('w_noun:flag', 13, 3)
  g.put('w_prop:win', 15, 3)
  g.put('obj:flag', 14, 5)

  return {
    archetypeId: 'exp_twin_bot_triple_phase',
    i18n: {
      ru: { title: 'Экспедиция близнецов', subtitle: 'Два бота, запертый шлюз, река лавы и выключенный флаг — при одном «=»!', hint: '1) БОТ = ОТКРОЙ (первый бот вскрывает дверь); 2) Вторым ботом пронеси «=» во 2-й зал -> КУБ = ТОЛКАЙ (погаси лаву); 3) Пронеси «=» в 3-й зал -> ФЛАГ = ПОБЕДА!' },
      en: { title: 'Twin Expedition', subtitle: 'Two bots, a locked airlock, a lava moat, and an offline flag — all on ONE "=".', hint: '1) BOT = OPEN (lead bot breaches the door); 2) Carry "=" into Room 2 -> BOX = PUSH (bridge lava); 3) Carry "=" into Room 3 -> FLAG = WIN!' },
      kg: { title: 'Эгиздер экспедициясы', subtitle: 'Эки бот, жабык шлюз, лава жана өчүк желек — баарына бир гана «=»!', hint: '1) БОТ = АЧ (биринчи бот эшикти ачат); 2) «=» 2-залга өткөр -> КУБ = ТҮРТ; 3) «=» 3-залга өткөр -> ЖЕЛЕК = ЖЕҢИШ!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 60, allowFlip: false,
  }
}

function genExpertVaultSmuggleWinAndKey(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  const doorY = randInt(rng, 3, 5)
  g.col('obj:wall', 3)
  g.col('obj:wall', 9, 0, 8, doorY)
  g.put('obj:door', 9, doorY)

  g.putH(0, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(4, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 8, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(12, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(12, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('obj:key', 1, 3)
  g.put('w_prop:win', 1, 5)

  g.put('w_noun:wall', 5, 2)
  g.put('w_op:is', 6, 3)
  g.put('w_prop:swap', 7, 2)
  g.put('obj:bot', 6, 6)

  g.put('w_noun:flag', 11, 2)
  g.put('obj:flag', 13, 5)

  return {
    archetypeId: 'exp_vault_smuggle_win_and_key',
    i18n: {
      ru: { title: 'Двойной побег из гранита', subtitle: 'В гранитном сейфе замурованы и ключ, и само слово ПОБЕДА!', hint: '1) СТЕНА = ОБМЕН -> вытолкни из сейфа и ключ, и слово ПОБЕДА, затем выйди сам; 2) Открой дверь ключом; 3) Пронеси «=» и ПОБЕДА в правый зал к ФЛАГ = ПОБЕДА!' },
      en: { title: 'Double Granite Heist', subtitle: 'Both the key AND the WIN word block are sealed inside the granite vault!', hint: '1) WALL = SWAP -> smuggle both the key and WIN out of the vault, then exit yourself; 2) Open the door; 3) Carry "=" and WIN right to form FLAG = WIN!' },
      kg: { title: 'Граниттен кош качуу', subtitle: 'Гранит сейфте ачкыч да, ЖЕҢИШ сөзү да камалып турат!', hint: '1) ДУБАЛ = АЛМАШ -> ачкыч менен ЖЕҢИШти сейфтен чыгарып өзүң чык; 2) Эшикти ач; 3) «=» менен ЖЕҢИШти оң залга ЖЕЛЕК = ЖЕҢИШке алып бар!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 58, allowFlip: false,
  }
}

function genExpertPullPortalAlchemy(rng: () => number): Draft {
  const g = new GridBuilder(16, 9)
  const doorY = randInt(rng, 3, 4)
  g.put('obj:wall', 0, 4); g.put('obj:wall', 1, 4); g.put('obj:wall', 2, 4)
  g.put('obj:wall', 0, 5); g.put('obj:box', 1, 5)
  g.put('obj:wall', 0, 6); g.put('obj:wall', 1, 6); g.put('obj:wall', 2, 6)

  g.col('obj:wall', 7)
  g.col('obj:wall', 12, 0, 8, doorY)
  g.put('obj:door', 12, doorY)
  g.put('obj:flag', 14, doorY)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(4, 0, ['w_noun:portal', 'w_op:is', 'w_prop:tele'])
  g.putH(8, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(13, 0, ['w_noun:flag', 'w_op:is', 'w_prop:win'])
  g.putH(13, 6, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(13, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(13, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('obj:portal', 5, 2)
  g.put('w_noun:box', 3, 2)
  g.put('w_op:is', 4, 3)
  g.put('w_prop:pull', 5, 4)
  g.put('w_prop:push', 4, 6)
  g.put('obj:bot', 4, 5)

  g.put('obj:portal', 9, 2)
  g.put('w_noun:box', 8, 4)
  g.put('w_noun:key', 10, 4)
  g.put('w_prop:push', 10, 6)

  return {
    archetypeId: 'exp_pull_portal_alchemy',
    i18n: {
      ru: { title: 'Шахта → Портал → Ключ', subtitle: 'Куб в шахте, стена без дверей, а за ней шлюз без ключей — и один «=» на оба мира!', hint: '1) КУБ = ТЯНИ -> вытащи куб; 2) КУБ = ТОЛКАЙ -> отправь куб в портал; 3) Отправь «=» в портал, собери КУБ = КЛЮЧ, затем КЛЮЧ = ТОЛКАЙ и открой дверь!' },
      en: { title: 'Shaft → Portal → Key', subtitle: 'A wedged box, a solid wall, and a keyless airlock beyond — sharing ONE "=" across worlds!', hint: '1) BOX = PULL -> extract box; 2) BOX = PUSH -> warp box into portal; 3) Warp "=" across, build BOX = KEY, then KEY = PUSH to open the door!' },
      kg: { title: 'Шахта → Портал → Ачкыч', subtitle: 'Шахтадагы куб, туюк дубал, артында ачкычсыз эшик — жана эки дүйнөгө бир «=»!', hint: '1) КУБ = ТАРТ -> кубду чыгар; 2) КУБ = ТҮРТ -> порталга түрт; 3) «=» порталдан өткөрүп КУБ = АЧКЫЧ, анан АЧКЫЧ = ТҮРТ түзүп эшикти ач!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 72, allowFlip: false,
  }
}

function genExpertLavaPetrifyAndWin(rng: () => number): Draft {
  const g = new GridBuilder(15, 9)
  g.col('obj:lava', 6)
  g.col('obj:lava', 10)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(12, 0, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(12, 7, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(12, 8, ['w_noun:box', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:lava', 2, 2)
  g.put('w_op:is', 3, 3)
  g.put('w_noun:box', 4, 2)
  g.put('w_prop:push', 4, 5)
  g.put('obj:bot', 2, 5)

  g.put('w_noun:flag', 12, 5)
  g.put('w_prop:win', 14, 5)
  g.put('obj:flag', 13, randInt(rng, 1, 2))

  return {
    archetypeId: 'exp_lava_petrify_and_win',
    i18n: {
      ru: { title: 'Окаменение двух рек', subtitle: 'Две реки лавы и обесточенный флаг в 3-м зале — при одном знаке «=»!', hint: '1) ЛАВА = КУБ (обе реки застынут в кубы); 2) КУБ = ТОЛКАЙ (расчисти проходы в обеих грядах кубов на 2 шага!); 3) Перенеси «=» в ФЛАГ = ПОБЕДА!' },
      en: { title: 'Petrifying Two Rivers', subtitle: 'Two lava rivers and an offline flag in Chamber 3 — all on a single "=".', hint: '1) LAVA = BOX (petrify both rivers); 2) BOX = PUSH (clear 2-step gaps through both box walls!); 3) Carry "=" into Chamber 3 to form FLAG = WIN!' },
      kg: { title: 'Эки дарыяны ташка айлантуу', subtitle: 'Эки лава дарыясы жана 3-залда өчүк желек — бир гана «=» белгиси бар!', hint: '1) ЛАВА = КУБ (эки дарыя кубга айланат); 2) КУБ = ТҮРТ (эки катардан тешик ач!); 3) «=» белгисин ЖЕЛЕК = ЖЕҢИШке өткөр!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 66, allowFlip: false,
  }
}

function genExpertFourRoomOdyssey(rng: () => number): Draft {
  const g = new GridBuilder(16, 9)
  const doorY = randInt(rng, 4, 5)
  g.col('obj:wall', 4)
  g.col('obj:wall', 8, 0, 8, doorY)
  g.put('obj:door', 8, doorY)
  g.col('obj:lava', 12)

  g.putH(0, 0, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.putH(0, 8, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(13, 0, ['w_noun:lava', 'w_op:is', 'w_prop:sink'])
  g.putH(13, 6, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(13, 7, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(13, 8, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.put('w_noun:wall', 2, 2)
  g.put('w_op:is', 2, 4)
  g.put('w_prop:push', 1, 5)
  g.put('obj:bot', 1, 3)

  g.put('w_noun:key', 6, 1)
  g.put('obj:key', 6, doorY)

  g.put('w_noun:box', 10, 1)
  g.put('obj:box', 10, 5)

  g.put('w_noun:flag', 13, 3)
  g.put('w_prop:win', 15, 3)
  g.put('obj:flag', 14, 4)

  return {
    archetypeId: 'exp_four_room_odyssey',
    i18n: {
      ru: { title: 'Одиссея одного «=» (4 зала!)', subtitle: 'Четыре зала подряд: гранит, шлюз, река лавы и выключенный флаг — на ОДНОМ «=»!', hint: '1) СТЕНА = ТОЛКАЙ (проруби проход x=4); 2) Пронеси «=» и ТОЛКАЙ во 2-й зал -> КЛЮЧ = ТОЛКАЙ (открой шлюз); 3) В 3-м зале -> КУБ = ТОЛКАЙ (погаси лаву); 4) В 4-м -> ФЛАГ = ПОБЕДА!' },
      en: { title: 'Four-Room "=" Odyssey', subtitle: 'Four chambers in sequence: granite, airlock, lava, and an offline flag — ONE "=" for all!', hint: '1) WALL = PUSH (breach x=4); 2) Carry "=" & PUSH to Room 2 -> KEY = PUSH; 3) Room 3 -> BOX = PUSH; 4) Room 4 -> FLAG = WIN!' },
      kg: { title: 'Бир «=» одиссеясы (4 зал!)', subtitle: 'Төрт зал катары менен: гранит, эшик, лава жана өчүк желек — ЖАЛГЫЗ «=» менен!', hint: '1) ДУБАЛ = ТҮРТ; 2) 2-залда АЧКЫЧ = ТҮРТ; 3) 3-залда КУБ = ТҮРТ; 4) 4-залда ЖЕЛЕК = ЖЕҢИШ!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 88, allowFlip: false,
  }
}

function genExpertCloneRemoteDoorAndWin(rng: () => number): Draft {
  const g = new GridBuilder(14, 10)
  g.row('obj:wall', 5)
  g.col('obj:wall', 7, 6, 8, 7)
  g.put('obj:door', 7, 7)

  g.putH(0, 0, ['w_noun:wall', 'w_op:is', 'w_prop:stop'])
  g.putH(4, 0, ['w_noun:key', 'w_op:is', 'w_prop:open'])
  g.putH(8, 0, ['w_noun:key', 'w_op:is', 'w_prop:push'])
  g.putH(0, 9, ['w_noun:door', 'w_op:is', 'w_prop:shut'])
  g.putH(4, 9, ['w_noun:door', 'w_op:is', 'w_prop:stop'])

  g.putH(5, 2, ['w_noun:bot', 'w_op:is', 'w_prop:you'])
  g.put('w_noun:box', 1, 2)
  g.put('w_op:and', 2, 3)
  g.put('obj:bot', 1, 1)

  g.put('obj:box', 2, 7)
  g.put('obj:key', 5, 7)
  g.put('w_noun:flag', 9, 8)
  g.put('w_op:is', 10, 8)
  g.put('w_prop:win', 11, 7)
  g.put('obj:flag', 13, randInt(rng, 6, 8))

  return {
    archetypeId: 'exp_clone_remote_door_and_win',
    i18n: {
      ru: { title: 'Двухпалубный синхрон', subtitle: 'В нижнем отсеке и дверь заперта, и ФЛАГ = ПОБЕДА не собрано. Веди куб дистанционно!', hint: '1) Наверху собери КУБ AND БОТ = ТЫ; 2) Нижним кубом открой дверь ключом; 3) Заведи куб на (11,6), толкни ПОБЕДА вниз в ФЛАГ = ПОБЕДА и коснись флага!' },
      en: { title: 'Twin-Deck Synchrony', subtitle: 'Below deck, the door is locked AND FLAG = WIN is incomplete. Pilot the box remotely!', hint: '1) Build BOX AND BOT = YOU upstairs; 2) Shove the key into the door with the lower box; 3) Push WIN down from (11,6) into FLAG = WIN and touch the flag!' },
      kg: { title: 'Кош палубалуу синхрон', subtitle: 'Төмөндө эшик да жабык, ЖЕЛЕК = ЖЕҢИШ да толук эмес. Кубду алыстан башкар!', hint: '1) Жогоруда КУБ AND БОТ = СЕН түз; 2) Куб менен ачкычты эшикке түрт; 3) ЖЕҢИШти төмөн түртүп ЖЕЛЕК = ЖЕҢИШ түз да желекке жет!' },
    },
    w: g.width, h: g.height, ents: g.list, estPar: 36, allowFlip: false,
  }
}

export const ARCHETYPES: Record<Difficulty, Array<(rng: () => number) => Draft>> = {
  easy: [
    genEasyWallBreach,
    genEasyLaserHack,
    genEasyLavaBridge,
    genEasyBugIsWin,
    genEasyNewTarget,
    genEasyFirstPortal,
    genEasyPullIntro,
    genEasySwapIntro,
    genEasyKeyDoorIntro,
    genEasyFloatOverLava,
    genEasyNotWallStop,
    genEasyLavaIntoFlag,
    genEasySwitchToBox,
    genEasyBoxOpensDoor,
  ],
  medium: [
    genMediumPullAlcove,
    genMediumSwapLava,
    genMediumPortalBox,
    genMediumRemoteFloat,
    genMediumBugNotAndWin,
    genMediumAlchemyDoor,
    genMediumSyncCorridor,
    genMediumFloatAndMaze,
    genMediumWallBridgePush,
    genMediumDoubleNotOneRoom,
    genMediumCloneSacrificeDoor,
    genMediumBugToBoxBridge,
    genMediumPullCorridorUnblock,
    genMediumSwapRescueKey,
    genMediumPortalNotDelivery,
    genMediumDoorThenLavaSwap,
  ],
  hard: [
    genHardSharedEqualsBridge,
    genHardPortalWordSmuggle,
    genHardCrosswordLRule,
    genHardSwapWallHeist,
    genHardAlchemyChain,
    genHardPortalAlchemyRelay,
    genHardReverseIdentity,
    genHardDualRoomSyncDoor,
    genHardPullAndSwapVault,
    genHardFloatSacrifice,
    genHardTwinBotLaserSacrifice,
    genHardVaultEscapeOrder,
    genHardPortalBoxToKey,
    genHardPullBridgeAcrossHall,
    genHardLavaIntoBoxesClear,
    genHardSwapVaultDeMorgan,
  ],
  expert: [
    genExpertTripleEqualsCycle,
    genExpertPortalSmuggleFloat,
    genExpertSyncRemoteCompiler,
    genExpertSwapChainAlchemy,
    genExpertReverseFlyingFlag,
    genExpertPortalSwapHeist,
    genExpertDeMorganDoubleNot,
    genExpertPullLabyrinth,
    genExpertTwinBotTriplePhase,
    genExpertVaultSmuggleWinAndKey,
    genExpertPullPortalAlchemy,
    genExpertLavaPetrifyAndWin,
    genExpertFourRoomOdyssey,
    genExpertCloneRemoteDoorAndWin,
  ],
}

const DIFF_LABELS: Record<Difficulty, string> = {
  easy: 'Генератор · Лёгкий',
  medium: 'Генератор · Средний',
  hard: 'Генератор · Хардкор',
  expert: 'Генератор · 💀 Эксперт',
}

/**
 * Автоматически закрывает узкие 1–2-клеточные карманы между замурованными правилами на y=0 и y=h-1
 * (чтобы игрок не мог случайно загнать слово вроде ТОЛКАЙ в глухую нишу между БОТ=ТЫ и КЛЮЧ=ОТКРОЙ).
 */
function sealBorderNotches(w: number, h: number, ents: RawEnt[]): RawEnt[] {
  const init = createInitialState(w, h, ents)
  if (!init.propsByNoun.wall.has('stop')) return ents
  // Не добавляем новые блоки стены, если на уровне есть подвижное слово СТЕНА (иначе их можно будет толкать/обменивать!)
  const wallNouns = ents.filter(e => e.kind === 'w_noun:wall')
  const hasMovableWallWord = wallNouns.some(wn => {
    const onCornerBorder = (wn.y === 0 || wn.y === h - 1) && (wn.x === 0 || wn.x >= w - 3)
    return !onCornerBorder
  })
  if (hasMovableWallWord) return ents

  const occupied = new Set(ents.map(e => `${e.x},${e.y}`))
  const extras: RawEnt[] = []

  for (const by of [0, h - 1]) {
    let x = 0
    while (x < w) {
      if (occupied.has(`${x},${by}`)) {
        x++
        continue
      }
      const start = x
      while (x < w && !occupied.has(`${x},${by}`)) x++
      const len = x - start
      // Узкая щель 1–2 клетки между правилами/стенами/краями на верхней или нижней границе — закрываем стеной!
      const leftSealed = start === 0 || occupied.has(`${start - 1},${by}`)
      const rightSealed = x === w || occupied.has(`${x},${by}`)
      if (len <= 2 && leftSealed && rightSealed) {
        for (let gx = start; gx < x; gx++) {
          extras.push({ kind: 'obj:wall', x: gx, y: by })
          occupied.add(`${gx},${by}`)
        }
      }
    }
  }
  return extras.length > 0 ? [...ents, ...extras] : ents
}

// ─── Умный Shuffle-Bag v4 ────────────────────────────────────────────────────
// • Колода без повторений для каждой сложности + перемешивание пулов:
//   medium = 16 средних + 4 хардкорных, hard = 16 хардкорных + 6 экспертных.
// • Глобальная история последних архетипов и точных раскладок в localStorage:
//   уровень не повторяется даже после перезагрузки страницы или смены сложности.
// • Перед каждой выдачей состояние синхронизируется с localStorage (несколько вкладок).
const BAG_STORAGE_KEY = 'edu-bugfeature-bag-v4'
const RECENT_ARCHETYPE_LIMIT = 6
const RECENT_LAYOUT_LIMIT = 12
const MAX_SAME_ARCHETYPE_TRIES = 4

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert']

function perDifficulty<T>(make: () => T): Record<Difficulty, T> {
  return { easy: make(), medium: make(), hard: make(), expert: make() }
}

const shuffleBags = perDifficulty<number[]>(() => [])
const lastPickedIdx = perDifficulty<number>(() => -1)
const flipToggle = perDifficulty<number>(() => 0)
let recentArchetypes: string[] = []
let recentLayouts: number[] = []
let seedCounter = 0

/** Пулы сложности: средний разбавляется хардкором, хардкор — экспертом. */
function getPool(difficulty: Difficulty): Array<(rng: () => number) => Draft> {
  if (difficulty === 'medium') return [...ARCHETYPES.medium, ...ARCHETYPES.hard.slice(0, 4)]
  if (difficulty === 'hard') return [...ARCHETYPES.hard, ...ARCHETYPES.expert.slice(0, 6)]
  return ARCHETYPES[difficulty]
}

function poolSignature(difficulty: Difficulty): string {
  return `${difficulty}:${getPool(difficulty).length}`
}

const poolIdsCache: Partial<Record<Difficulty, string[]>> = {}

/** Стабильные id архетипов пула (история хранит id, а не индексы, чтобы пережить смену пула). */
function getPoolIds(difficulty: Difficulty): string[] {
  const cached = poolIdsCache[difficulty]
  if (cached) return cached
  const probeRng = makeRng(0x9e3779b9)
  const ids = getPool(difficulty).map(gen => gen(probeRng).archetypeId)
  poolIdsCache[difficulty] = ids
  return ids
}

/** Стабильный 32-битный хэш раскладки: одинаковые уровни дают одинаковый хэш. */
function layoutHash(width: number, height: number, ents: RawEnt[]): number {
  const parts = ents.map(e => `${e.kind}@${e.x},${e.y}`)
  parts.sort()
  const s = `${width}x${height}|${parts.join('|')}`
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function loadBagFromStorage() {
  try {
    if (typeof localStorage === 'undefined') return
    const raw = localStorage.getItem(BAG_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as {
      sig?: Record<string, string>
      bags?: Record<string, unknown>
      last?: Record<string, unknown>
      flip?: Record<string, unknown>
      recent?: unknown
      layouts?: unknown
    }
    for (const d of DIFFICULTIES) {
      const poolLen = getPool(d).length
      const storedSig = parsed?.sig?.[d]
      if (storedSig === poolSignature(d) && Array.isArray(parsed?.bags?.[d])) {
        const seen = new Set<number>()
        const clean: number[] = []
        for (const n of parsed.bags[d] as unknown[]) {
          if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < poolLen && !seen.has(n)) {
            seen.add(n)
            clean.push(n)
          }
        }
        shuffleBags[d] = clean
      } else if (storedSig !== undefined) {
        // Пул изменился — старые индексы больше не валидны, начинаем новую колоду.
        shuffleBags[d] = []
      }
      const last = parsed?.last?.[d]
      lastPickedIdx[d] = (typeof last === 'number' && Number.isInteger(last) && last >= 0 && last < poolLen)
        ? last
        : -1
      const flip = parsed?.flip?.[d]
      if (typeof flip === 'number') flipToggle[d] = ((flip % 2) + 2) % 2
    }
    if (Array.isArray(parsed?.recent)) {
      const cleaned = parsed.recent.filter((s): s is string => typeof s === 'string')
      recentArchetypes = [...new Set(cleaned)].slice(-RECENT_ARCHETYPE_LIMIT)
    }
    if (Array.isArray(parsed?.layouts)) {
      const cleaned = parsed.layouts.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      recentLayouts = [...new Set(cleaned)].slice(-RECENT_LAYOUT_LIMIT)
    }
  } catch {
    // ignore storage errors
  }
}

function saveBagToStorage() {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify({
      sig: {
        easy: poolSignature('easy'),
        medium: poolSignature('medium'),
        hard: poolSignature('hard'),
        expert: poolSignature('expert'),
      },
      bags: shuffleBags,
      last: lastPickedIdx,
      flip: flipToggle,
      recent: recentArchetypes,
      layouts: recentLayouts,
    }))
  } catch {
    // ignore storage errors
  }
}

function shuffleInPlace<T>(arr: T[], rng: () => number) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
}

function refillBag(difficulty: Difficulty, rng: () => number) {
  const poolLen = getPool(difficulty).length
  const ids = getPoolIds(difficulty)
  const recent = new Set(recentArchetypes)
  const preferred: number[] = []
  const blocked: number[] = []
  for (let i = 0; i < poolLen; i++) {
    if (recent.has(ids[i])) blocked.push(i)
    else preferred.push(i)
  }
  shuffleInPlace(preferred, rng)
  shuffleInPlace(blocked, rng)
  // pop() берёт с конца, поэтому недавние архетипы кладём в начало колоды.
  const fresh = [...blocked, ...preferred]
  if (fresh.length > 1 && fresh[fresh.length - 1] === lastPickedIdx[difficulty]) {
    const j = Math.floor(rng() * (fresh.length - 1))
      ;[fresh[j], fresh[fresh.length - 1]] = [fresh[fresh.length - 1], fresh[j]]
  }
  shuffleBags[difficulty] = fresh
}

/**
 * Тянет индекс из колоды. Пропускает архетипы из недавней истории и
 * синхронизируется с localStorage, чтобы соседние вкладки не повторяли уровни.
 */
function drawArchetypeIndex(difficulty: Difficulty, rng: () => number): number {
  loadBagFromStorage()
  const poolLen = getPool(difficulty).length
  const ids = getPoolIds(difficulty)
  const recent = new Set(recentArchetypes)
  let bag = shuffleBags[difficulty]
  if (bag.some(n => !Number.isInteger(n) || n < 0 || n >= poolLen)) {
    bag = bag.filter(n => Number.isInteger(n) && n >= 0 && n < poolLen)
    shuffleBags[difficulty] = bag
  }

  for (let guard = 0; guard < poolLen * 2 + 4; guard++) {
    if (bag.length === 0) {
      refillBag(difficulty, rng)
      bag = shuffleBags[difficulty]
    }
    // Ищем с конца колоды ближайший архетип, которого не было в последних 6.
    let pos = -1
    for (let i = bag.length - 1; i >= 0; i--) {
      if (!recent.has(ids[bag[i]])) {
        pos = i
        break
      }
    }
    if (pos === -1) {
      // В колоде остались только недавние архетипы — начинаем новый цикл.
      refillBag(difficulty, rng)
      bag = shuffleBags[difficulty]
      continue
    }
    const idx = bag.splice(pos, 1)[0]
    lastPickedIdx[difficulty] = idx
    saveBagToStorage()
    return idx
  }

  // Защита от бесконечного цикла (в норме недостижима: пул всегда длиннее истории).
  if (bag.length === 0) refillBag(difficulty, rng)
  const idx = shuffleBags[difficulty].pop()!
  lastPickedIdx[difficulty] = idx
  saveBagToStorage()
  return idx
}

function randomSeed(): number {
  seedCounter = (seedCounter + 1) >>> 0
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff) ^ Math.imul(seedCounter, 0x9e3779b9)) >>> 0
}

function nextSeed(seed: number, step: number): number {
  return (seed + Math.imul(step, 0x9e3779b9)) >>> 0
}

interface BuiltLevel {
  draft: Draft
  ents: RawEnt[]
  hash: number
  seed: number
}

function buildLevelCandidate(
  difficulty: Difficulty,
  idx: number,
  seed: number,
  attempt: number
): BuiltLevel {
  const rng = makeRng(seed)
  const draft = getPool(difficulty)[idx](rng)
  const flip = draft.allowFlip === true && ((flipToggle[difficulty] + attempt) % 2 === 1)
  const rawEnts = flip ? flipVertical(draft.h, draft.ents) : draft.ents
  const ents = sealBorderNotches(draft.w, draft.h, rawEnts)
  return { draft, ents, hash: layoutHash(draft.w, draft.h, ents), seed }
}

function toGeneratedLevel(difficulty: Difficulty, built: BuiltLevel): GeneratedLevel {
  const { draft, ents, seed } = built
  return {
    id: 1000 + (seed % 9000),
    world: difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3,
    worldName: DIFF_LABELS[difficulty],
    title: draft.i18n.ru.title,
    subtitle: draft.i18n.ru.subtitle,
    hint: draft.i18n.ru.hint,
    parMoves: draft.estPar,
    width: draft.w,
    height: draft.h,
    entities: ents,
    difficulty,
    archetypeId: draft.archetypeId,
    seed,
    seedCode: seed.toString(36).toUpperCase().slice(0, 6),
    i18n: draft.i18n,
  }
}

loadBagFromStorage()

/** Мгновенно генерирует случайный гарантированно решаемый уровень без повторов архетипа и раскладки. */
export function generateProceduralLevel(
  difficulty: Difficulty,
  customSeed?: number,
  forceArchetypeIdx?: number
): GeneratedLevel {
  const pool = getPool(difficulty)

  // Детерминированный/редакторский путь: без колоды и без истории.
  if (customSeed !== undefined || forceArchetypeIdx !== undefined) {
    const seed = customSeed !== undefined ? (customSeed >>> 0) : randomSeed()
    const rng = makeRng(seed)
    const idx = forceArchetypeIdx !== undefined
      ? ((forceArchetypeIdx % pool.length) + pool.length) % pool.length
      : Math.floor(rng() * pool.length)
    const draft = pool[idx](rng)
    const flip = draft.allowFlip === true && (customSeed !== undefined
      ? rng() > 0.5
      : ((idx + flipToggle[difficulty]) % 2 === 1))
    const rawEnts = flip ? flipVertical(draft.h, draft.ents) : draft.ents
    const ents = sealBorderNotches(draft.w, draft.h, rawEnts)
    return toGeneratedLevel(difficulty, { draft, ents, seed, hash: layoutHash(draft.w, draft.h, ents) })
  }

  // Обычный «Новый случайный»: колода гарантирует полный цикл без повторов
  // архетипов, а несколько seed-попыток убирают повтор точной раскладки.
  loadBagFromStorage()
  let seed = randomSeed()
  const idx = drawArchetypeIndex(difficulty, makeRng(seed))
  let chosen: BuiltLevel | null = null
  let fallback: BuiltLevel | null = null

  for (let tryNo = 0; tryNo < MAX_SAME_ARCHETYPE_TRIES; tryNo++) {
    const candidate = buildLevelCandidate(difficulty, idx, seed, tryNo)
    fallback = candidate
    if (!recentLayouts.includes(candidate.hash)) {
      chosen = candidate
      break
    }
    seed = nextSeed(seed, tryNo + 1)
  }

  // Если все раскладки архетипа уже были в последних 12 — принимаем последнюю.
  // Это лучше, чем выкидывать архетип из колоды и сокращать цикл разнообразия.
  const final = chosen ?? fallback
  if (final === null) {
    // Теоретически недостижимо; страховка от пустого пула.
    throw new Error('bugFeatureGenerator: empty archetype pool')
  }

  recentArchetypes = [...recentArchetypes.filter(a => a !== final.draft.archetypeId), final.draft.archetypeId]
    .slice(-RECENT_ARCHETYPE_LIMIT)
  recentLayouts = [...recentLayouts.filter(h => h !== final.hash), final.hash]
    .slice(-RECENT_LAYOUT_LIMIT)
  flipToggle[difficulty] = (flipToggle[difficulty] + 1) % 2
  saveBagToStorage()

  return toGeneratedLevel(difficulty, final)
}
