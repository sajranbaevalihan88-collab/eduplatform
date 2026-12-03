// Движок головоломки «БАГ = ФИЧА» (вдохновение: Baba Is You × булева логика и кодинг)
// Чистый детерминированный стейт-менеджер без зависимостей от DOM — легко тестируется и верифицируется BFS-солвером.

export type NounId =
  | 'bot'
  | 'wall'
  | 'flag'
  | 'box'
  | 'laser'
  | 'lava'
  | 'key'
  | 'door'
  | 'bug'
  | 'portal'

export type PropId =
  | 'you'
  | 'win'
  | 'stop'
  | 'push'
  | 'pull'
  | 'swap'
  | 'kill'
  | 'sink'
  | 'open'
  | 'shut'
  | 'tele'
  | 'float'

export type OpId = 'is' | 'not' | 'and'

export type WordKind =
  | { category: 'noun'; noun: NounId }
  | { category: 'prop'; prop: PropId }
  | { category: 'op'; op: OpId }

export type EntityKind =
  | `obj:${NounId}`
  | `w_noun:${NounId}`
  | `w_prop:${PropId}`
  | `w_op:${OpId}`

export interface GridEntity {
  id: number
  kind: EntityKind
  x: number
  y: number
  dir: 'up' | 'down' | 'left' | 'right'
}

export interface ParsedRule {
  subject: NounId
  negated: boolean
  targetProp?: PropId
  targetNoun?: NounId
  wordIds: number[]
  label: string
}

export interface GameEvent {
  type: 'rule' | 'transform' | 'sink' | 'open' | 'kill' | 'tele' | 'win' | 'push' | 'step'
  x: number
  y: number
  color?: string
}

export interface GameState {
  width: number
  height: number
  entities: GridEntity[]
  nextId: number
  moves: number
  won: boolean
  dead: boolean // нет ни одного объекта с свойством YOU
  rules: ParsedRule[]
  activeWordIds: Set<number>
  propsByNoun: Record<NounId, Set<PropId>>
}

export const NOUN_META: Record<NounId, { label: string; color: string; bg: string }> = {
  bot:    { label: 'БОТ',    color: '#22d3ee', bg: '#083344' },
  wall:   { label: 'СТЕНА',  color: '#94a3b8', bg: '#1e293b' },
  flag:   { label: 'ФЛАГ',   color: '#facc15', bg: '#422006' },
  box:    { label: 'КУБ',    color: '#fb923c', bg: '#431407' },
  laser:  { label: 'ЛАЗЕР',  color: '#fb7185', bg: '#4c0519' },
  lava:   { label: 'ЛАВА',   color: '#f97316', bg: '#450a0a' },
  key:    { label: 'КЛЮЧ',   color: '#fde047', bg: '#422006' },
  door:   { label: 'ДВЕРЬ',  color: '#34d399', bg: '#064e3b' },
  bug:    { label: 'БАГ',    color: '#e879f9', bg: '#3b0764' },
  portal: { label: 'ПОРТАЛ', color: '#a78bfa', bg: '#2e1065' },
}

export const PROP_META: Record<PropId, { label: string; color: string; bg: string }> = {
  you:   { label: 'ТЫ',       color: '#38bdf8', bg: '#0c4a6e' },
  win:   { label: 'ПОБЕДА',   color: '#fde047', bg: '#713f12' },
  stop:  { label: 'СТОП',     color: '#cbd5e1', bg: '#334155' },
  push:  { label: 'ТОЛКАЙ',   color: '#fdba74', bg: '#7c2d12' },
  pull:  { label: 'ТЯНИ',     color: '#a3e635', bg: '#365314' },
  swap:  { label: 'ОБМЕН',    color: '#2dd4bf', bg: '#134e4a' },
  kill:  { label: 'ОПАСНО',   color: '#f43f5e', bg: '#881337' },
  sink:  { label: 'ТОПИТ',    color: '#fb923c', bg: '#7f1d1d' },
  open:  { label: 'ОТКРОЙ',   color: '#fde047', bg: '#713f12' },
  shut:  { label: 'ЗАПЕРТО',  color: '#34d399', bg: '#065f46' },
  tele:  { label: 'ТЕЛЕПОРТ', color: '#c084fc', bg: '#4c1d95' },
  float: { label: 'ПОЛЁТ',    color: '#67e8f9', bg: '#155e75' },
}

export const OP_META: Record<OpId, { label: string; color: string; bg: string }> = {
  is:  { label: '=',   color: '#ffffff', bg: '#4f46e5' },
  not: { label: 'NOT', color: '#fda4af', bg: '#9f1239' },
  and: { label: 'AND', color: '#a5b4fc', bg: '#3730a3' },
}

export type GameLang = 'ru' | 'en' | 'kg'

const NOUN_I18N: Record<GameLang, Record<NounId, string>> = {
  ru: { bot: 'БОТ', wall: 'СТЕНА', flag: 'ФЛАГ', box: 'КУБ', laser: 'ЛАЗЕР', lava: 'ЛАВА', key: 'КЛЮЧ', door: 'ДВЕРЬ', bug: 'БАГ', portal: 'ПОРТАЛ' },
  en: { bot: 'BOT', wall: 'WALL', flag: 'FLAG', box: 'BOX', laser: 'LASER', lava: 'LAVA', key: 'KEY', door: 'DOOR', bug: 'BUG', portal: 'PORTAL' },
  kg: { bot: 'БОТ', wall: 'ДУБАЛ', flag: 'ЖЕЛЕК', box: 'КУБ', laser: 'ЛАЗЕР', lava: 'ЛАВА', key: 'АЧКЫЧ', door: 'ЭШИК', bug: 'КАТА', portal: 'ПОРТАЛ' },
}

const PROP_I18N: Record<GameLang, Record<PropId, string>> = {
  ru: { you: 'ТЫ', win: 'ПОБЕДА', stop: 'СТОП', push: 'ТОЛКАЙ', pull: 'ТЯНИ', swap: 'ОБМЕН', kill: 'ОПАСНО', sink: 'ТОПИТ', open: 'ОТКРОЙ', shut: 'ЗАПЕРТО', tele: 'ТЕЛЕПОРТ', float: 'ПОЛЁТ' },
  en: { you: 'YOU', win: 'WIN', stop: 'STOP', push: 'PUSH', pull: 'PULL', swap: 'SWAP', kill: 'KILL', sink: 'SINK', open: 'OPEN', shut: 'SHUT', tele: 'TELE', float: 'FLOAT' },
  kg: { you: 'СЕН', win: 'ЖЕҢИШ', stop: 'ТОКТО', push: 'ТҮРТ', pull: 'ТАРТ', swap: 'АЛМАШ', kill: 'КОРКУН.', sink: 'ЧӨКТҮР', open: 'АЧ', shut: 'ЖАБЫК', tele: 'ПОРТАЛ', float: 'УЧУУ' },
}

export function getLocalizedNoun(noun: NounId, lang: GameLang = 'ru'): string {
  return NOUN_I18N[lang]?.[noun] || NOUN_META[noun].label
}

export function getLocalizedProp(prop: PropId, lang: GameLang = 'ru'): string {
  return PROP_I18N[lang]?.[prop] || PROP_META[prop].label
}

export function formatRuleLabel(rule: ParsedRule, lang: GameLang = 'ru'): string {
  const sub = getLocalizedNoun(rule.subject, lang)
  const tgt = rule.targetProp
    ? getLocalizedProp(rule.targetProp, lang)
    : rule.targetNoun
    ? getLocalizedNoun(rule.targetNoun, lang)
    : '?'
  return `${sub} = ${rule.negated ? 'NOT ' : ''}${tgt}`
}

export function isWordEntity(kind: EntityKind): boolean {
  return kind.startsWith('w_')
}

export function getObjNoun(kind: EntityKind): NounId | null {
  return kind.startsWith('obj:') ? (kind.slice(4) as NounId) : null
}

export function getWordInfo(kind: EntityKind): WordKind | null {
  if (kind.startsWith('w_noun:')) return { category: 'noun', noun: kind.slice(7) as NounId }
  if (kind.startsWith('w_prop:')) return { category: 'prop', prop: kind.slice(7) as PropId }
  if (kind.startsWith('w_op:')) return { category: 'op', op: kind.slice(5) as OpId }
  return null
}

export function getWordLabel(kind: EntityKind, lang: GameLang = 'ru'): { label: string; color: string; bg: string } {
  if (kind.startsWith('w_noun:')) {
    const n = kind.slice(7) as NounId
    return { ...NOUN_META[n], label: getLocalizedNoun(n, lang) }
  }
  if (kind.startsWith('w_prop:')) {
    const p = kind.slice(7) as PropId
    return { ...PROP_META[p], label: getLocalizedProp(p, lang) }
  }
  if (kind.startsWith('w_op:')) return OP_META[kind.slice(5) as OpId]
  return { label: '?', color: '#fff', bg: '#334155' }
}

/** Парсит все горизонтальные и вертикальные цепочки правил вида:
 *  NOUN [AND NOUN]* = [NOT] (PROP|NOUN) [AND [NOT] (PROP|NOUN)]*
 */
export function parseRules(width: number, height: number, entities: GridEntity[]): {
  rules: ParsedRule[]
  activeWordIds: Set<number>
  propsByNoun: Record<NounId, Set<PropId>>
  transforms: Map<NounId, NounId>
} {
  // Сетка словесных блоков (в одной клетке может быть несколько, берём массив)
  const wordGrid: GridEntity[][][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => [])
  )
  for (const e of entities) {
    if (isWordEntity(e.kind) && e.x >= 0 && e.x < width && e.y >= 0 && e.y < height) {
      wordGrid[e.y][e.x].push(e)
    }
  }

  const rules: ParsedRule[] = []
  const activeWordIds = new Set<number>()

  const scanLine = (coords: [number, number][]) => {
    const n = coords.length
    for (let isIdx = 0; isIdx < n; isIdx++) {
      const [ix, iy] = coords[isIdx]
      const isBlocks = wordGrid[iy][ix].filter(e => e.kind === 'w_op:is')
      if (isBlocks.length === 0) continue

      // 1. Идём влево от '=' собирая SUBJECT [AND SUBJECT]*
      const subjects: { noun: NounId; ids: number[] }[] = []
      let leftCursor = isIdx - 1
      let expectNoun = true
      let pendingAndIds: number[] = []
      while (leftCursor >= 0) {
        const [lx, ly] = coords[leftCursor]
        const cell = wordGrid[ly][lx]
        if (expectNoun) {
          const nouns = cell.filter(e => e.kind.startsWith('w_noun:'))
          if (nouns.length === 0) break
          for (const nb of nouns) {
            subjects.push({
              noun: nb.kind.slice(7) as NounId,
              ids: [nb.id, ...pendingAndIds],
            })
          }
          pendingAndIds = []
          expectNoun = false
          leftCursor -= 1
        } else {
          const ands = cell.filter(e => e.kind === 'w_op:and')
          if (ands.length === 0) break
          pendingAndIds = ands.map(a => a.id)
          expectNoun = true
          leftCursor -= 1
        }
      }
      if (subjects.length === 0) continue

      // 2. Идём вправо от '=' собирая [NOT] (PROP|NOUN) [AND [NOT] (PROP|NOUN)]*
      const predicates: { negated: boolean; prop?: PropId; noun?: NounId; ids: number[] }[] = []
      let rightCursor = isIdx + 1
      let chainAndIds: number[] = []
      while (rightCursor < n) {
        let negated = false
        const localIds: number[] = [...chainAndIds]
        const [rx1, ry1] = coords[rightCursor]
        const nots = wordGrid[ry1][rx1].filter(e => e.kind === 'w_op:not')
        if (nots.length > 0) {
          negated = true
          localIds.push(...nots.map(z => z.id))
          rightCursor += 1
          if (rightCursor >= n) break
        }
        const [rx2, ry2] = coords[rightCursor]
        const targets = wordGrid[ry2][rx2].filter(
          e => e.kind.startsWith('w_prop:') || e.kind.startsWith('w_noun:')
        )
        if (targets.length === 0) break
        for (const tb of targets) {
          if (tb.kind.startsWith('w_prop:')) {
            predicates.push({ negated, prop: tb.kind.slice(7) as PropId, ids: [...localIds, tb.id] })
          } else {
            predicates.push({ negated, noun: tb.kind.slice(7) as NounId, ids: [...localIds, tb.id] })
          }
        }
        rightCursor += 1
        if (rightCursor >= n) break
        const [rx3, ry3] = coords[rightCursor]
        const ands = wordGrid[ry3][rx3].filter(e => e.kind === 'w_op:and')
        if (ands.length === 0) break
        chainAndIds = ands.map(a => a.id)
        rightCursor += 1
      }
      if (predicates.length === 0) continue

      const isIdList = isBlocks.map(b => b.id)
      for (const sub of subjects) {
        for (const pred of predicates) {
          const wIds = [...sub.ids, ...isIdList, ...pred.ids]
          wIds.forEach(id => activeWordIds.add(id))
          const targetLabel = pred.prop ? PROP_META[pred.prop].label : NOUN_META[pred.noun!].label
          const label = `${NOUN_META[sub.noun].label} = ${pred.negated ? 'NOT ' : ''}${targetLabel}`
          rules.push({
            subject: sub.noun,
            negated: pred.negated,
            targetProp: pred.prop,
            targetNoun: pred.noun,
            wordIds: wIds,
            label,
          })
        }
      }
    }
  }

  for (let y = 0; y < height; y++) {
    const row: [number, number][] = []
    for (let x = 0; x < width; x++) row.push([x, y])
    scanLine(row)
  }
  for (let x = 0; x < width; x++) {
    const col: [number, number][] = []
    for (let y = 0; y < height; y++) col.push([x, y])
    scanLine(col)
  }

  // Агрегируем свойства (NOT-правило имеет приоритет над положительным!)
  const propsByNoun = {} as Record<NounId, Set<PropId>>
  const negatedProps = {} as Record<NounId, Set<PropId>>
  const nounKeys = Object.keys(NOUN_META) as NounId[]
  for (const nk of nounKeys) {
    propsByNoun[nk] = new Set()
    negatedProps[nk] = new Set()
  }

  const transforms = new Map<NounId, NounId>()
  const negatedTransforms = new Set<string>()

  for (const r of rules) {
    if (r.targetProp) {
      if (r.negated) negatedProps[r.subject].add(r.targetProp)
      else propsByNoun[r.subject].add(r.targetProp)
    } else if (r.targetNoun) {
      if (r.negated) {
        negatedTransforms.add(`${r.subject}:${r.targetNoun}`)
      } else if (r.subject !== r.targetNoun) {
        transforms.set(r.subject, r.targetNoun)
      }
    }
  }

  for (const nk of nounKeys) {
    for (const neg of negatedProps[nk]) {
      propsByNoun[nk].delete(neg)
    }
  }
  for (const [src, dst] of Array.from(transforms.entries())) {
    if (negatedTransforms.has(`${src}:${dst}`) || negatedTransforms.has(`${src}:${src}`)) {
      transforms.delete(src)
    }
  }

  // Убираем дубликаты текстовых меток правил для красивого HUD
  const uniqRules: ParsedRule[] = []
  const seenLabels = new Set<string>()
  for (const r of rules) {
    if (!seenLabels.has(r.label)) {
      seenLabels.add(r.label)
      uniqRules.push(r)
    }
  }

  return { rules: uniqRules, activeWordIds, propsByNoun, transforms }
}

export function cloneState(s: GameState): GameState {
  return {
    width: s.width,
    height: s.height,
    entities: s.entities.map(e => ({ ...e })),
    nextId: s.nextId,
    moves: s.moves,
    won: s.won,
    dead: s.dead,
    rules: s.rules,
    activeWordIds: new Set(s.activeWordIds),
    propsByNoun: s.propsByNoun,
  }
}

export function evaluateWorld(state: GameState, prevRuleLabels?: Set<string>): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = []
  let entities = state.entities.map(e => ({ ...e }))

  // 1. Парсим правила и применяем трансформации (например ЛАВА = ФЛАГ)
  let parsed = parseRules(state.width, state.height, entities)
  if (parsed.transforms.size > 0) {
    let changed = false
    for (const e of entities) {
      const noun = getObjNoun(e.kind)
      if (noun && parsed.transforms.has(noun)) {
        const dst = parsed.transforms.get(noun)!
        e.kind = `obj:${dst}`
        changed = true
        events.push({ type: 'transform', x: e.x, y: e.y, color: NOUN_META[dst].color })
      }
    }
    if (changed) {
      parsed = parseRules(state.width, state.height, entities)
    }
  }

  // Проверяем, появились ли новые правила (для звукового и светового акцента)
  if (prevRuleLabels) {
    for (const r of parsed.rules) {
      if (!prevRuleLabels.has(r.label)) {
        const w = entities.find(e => e.id === r.wordIds[0])
        if (w) events.push({ type: 'rule', x: w.x, y: w.y, color: '#38bdf8' })
      }
    }
  }

  const hasProp = (e: GridEntity, prop: PropId) => {
    const noun = getObjNoun(e.kind)
    return noun ? parsed.propsByNoun[noun].has(prop) : false
  }
  const isFloat = (e: GridEntity) => hasProp(e, 'float')

  // 2. Взаимодействия в каждой клетке
  const toRemove = new Set<number>()

  // Группируем сущности по клеткам
  const byCell = new Map<string, GridEntity[]>()
  for (const e of entities) {
    const k = `${e.x},${e.y}`
    const arr = byCell.get(k)
    if (arr) arr.push(e)
    else byCell.set(k, [e])
  }

  for (const cell of byCell.values()) {
    if (cell.length < 2) continue

    // A) OPEN + SHUT (открытие двери ключом / кубом / ботом)
    const opens = cell.filter(e => !toRemove.has(e.id) && hasProp(e, 'open'))
    const shuts = cell.filter(e => !toRemove.has(e.id) && hasProp(e, 'shut'))
    if (opens.length > 0 && shuts.length > 0) {
      const pairs = Math.min(opens.length, shuts.length)
      for (let i = 0; i < pairs; i++) {
        toRemove.add(opens[i].id)
        toRemove.add(shuts[i].id)
        events.push({ type: 'open', x: shuts[i].x, y: shuts[i].y, color: '#fde047' })
      }
    }

    // B) SINK (топит объект и сам исчезает — только на одном слое полёта!)
    const sinks = cell.filter(e => !toRemove.has(e.id) && hasProp(e, 'sink'))
    if (sinks.length > 0) {
      for (const sinkObj of sinks) {
        const sinkFloat = isFloat(sinkObj)
        const victims = cell.filter(
          other =>
            other.id !== sinkObj.id &&
            !toRemove.has(other.id) &&
            !isWordEntity(other.kind) &&
            isFloat(other) === sinkFloat
        )
        if (victims.length > 0) {
          toRemove.add(sinkObj.id)
          for (const v of victims) toRemove.add(v.id)
          events.push({ type: 'sink', x: sinkObj.x, y: sinkObj.y, color: '#fb923c' })
        }
      }
    }

    // C) KILL (ОПАСНО уничтожает YOU на том же слое полёта!)
    const killers = cell.filter(e => !toRemove.has(e.id) && hasProp(e, 'kill'))
    if (killers.length > 0) {
      for (const killer of killers) {
        const kFloat = isFloat(killer)
        for (const other of cell) {
          if (other.id !== killer.id && !toRemove.has(other.id) && hasProp(other, 'you') && isFloat(other) === kFloat) {
            toRemove.add(other.id)
            events.push({ type: 'kill', x: other.x, y: other.y, color: '#f43f5e' })
          }
        }
      }
    }
  }

  if (toRemove.size > 0) {
    entities = entities.filter(e => !toRemove.has(e.id))
  }

  // 3. Проверка победы (YOU касается WIN — для интуитивности ПОЛЁТ тоже может коснуться ПОБЕДА)
  let won = false
  const cellAfter = new Map<string, GridEntity[]>()
  for (const e of entities) {
    const k = `${e.x},${e.y}`
    const arr = cellAfter.get(k)
    if (arr) arr.push(e)
    else cellAfter.set(k, [e])
  }
  for (const cell of cellAfter.values()) {
    const hasYou = cell.some(e => hasProp(e, 'you'))
    const hasWin = cell.some(e => hasProp(e, 'win'))
    if (hasYou && hasWin) {
      won = true
      const ref = cell[0]
      events.push({ type: 'win', x: ref.x, y: ref.y, color: '#fde047' })
      break
    }
  }

  const anyYou = entities.some(e => hasProp(e, 'you'))

  return {
    state: {
      ...state,
      entities,
      won,
      dead: !won && !anyYou,
      rules: parsed.rules,
      activeWordIds: parsed.activeWordIds,
      propsByNoun: parsed.propsByNoun,
    },
    events,
  }
}

export function createInitialState(width: number, height: number, rawEntities: Array<{ kind: EntityKind; x: number; y: number }>): GameState {
  const entities: GridEntity[] = rawEntities.map((item, idx) => ({
    id: idx + 1,
    kind: item.kind,
    x: item.x,
    y: item.y,
    dir: 'right',
  }))
  const emptyProps = {} as Record<NounId, Set<PropId>>
  for (const nk of Object.keys(NOUN_META) as NounId[]) emptyProps[nk] = new Set()
  const base: GameState = {
    width,
    height,
    entities,
    nextId: entities.length + 1,
    moves: 0,
    won: false,
    dead: false,
    rules: [],
    activeWordIds: new Set(),
    propsByNoun: emptyProps,
  }
  return evaluateWorld(base).state
}

export function stepMove(
  state: GameState,
  dx: number,
  dy: number
): { next: GameState; moved: boolean; events: GameEvent[] } {
  if (state.won) return { next: state, moved: false, events: [] }
  const dir: GridEntity['dir'] = dx > 0 ? 'right' : dx < 0 ? 'left' : dy < 0 ? 'up' : 'down'

  const prevLabels = new Set(state.rules.map(r => r.label))
  const propsByNoun = state.propsByNoun

  const hasProp = (e: GridEntity, prop: PropId) => {
    const noun = getObjNoun(e.kind)
    return noun ? propsByNoun[noun].has(prop) : false
  }
  const isPushable = (e: GridEntity) => isWordEntity(e.kind) || hasProp(e, 'push')
  const isPullable = (e: GridEntity) => !isWordEntity(e.kind) && hasProp(e, 'pull')
  const isSwappable = (e: GridEntity) => !isWordEntity(e.kind) && hasProp(e, 'swap')
  // SWAP перекрывает STOP и PULL; PUSH перекрывает STOP и PULL; чистый PULL без PUSH блокирует вход спереди (нужно тянуть на себя!)
  const isStop = (e: GridEntity) => !isPushable(e) && !isSwappable(e) && (hasProp(e, 'stop') || isPullable(e))

  const nextEntities = state.entities.map(e => ({ ...e }))
  const youList = nextEntities.filter(e => hasProp(e, 'you'))
  if (youList.length === 0) {
    return { next: { ...state, dead: true }, moved: false, events: [] }
  }

  // Сортируем YOU по направлению движения (передние двигаются первыми, чтобы цепочка своих не блокировала себя)
  youList.sort((a, b) => {
    if (dx > 0) return b.x - a.x
    if (dx < 0) return a.x - b.x
    if (dy > 0) return b.y - a.y
    return a.y - b.y
  })

  const moveEvents: GameEvent[] = []
  let anyMoved = false
  const movedIds = new Set<number>()

  const getAt = (x: number, y: number) => nextEntities.filter(e => e.x === x && e.y === y)

  // Проверяем и выполняем толкание цепочки из клетки (x, y) в направлении (dx, dy)
  const canPushFrom = (x: number, y: number, moverIsOpen: boolean): GridEntity[] | null => {
    if (x < 0 || x >= state.width || y < 0 || y >= state.height) return null
    const cell = getAt(x, y)
    const pushables = cell.filter(e => isPushable(e))
    const stops = cell.filter(e => isStop(e))

    // Если клетка содержит SHUT+STOP, а толкающий (или объект) имеет OPEN — можно шагнуть в дверь и открыть её!
    if (stops.length > 0) {
      const allShutOpenable = moverIsOpen && stops.every(s => hasProp(s, 'shut'))
      if (!allShutOpenable) return null
    }
    if (pushables.length === 0) return []

    const pushHasOpen = pushables.some(p => hasProp(p, 'open'))
    const further = canPushFrom(x + dx, y + dy, pushHasOpen)
    if (further === null) return null
    return [...pushables, ...further]
  }

  // Собирает цепочку PULL-объектов позади (startX, startY) в направлении (-dx, -dy)
  const pullBehind = (fromX: number, fromY: number) => {
    let cx = fromX - dx
    let cy = fromY - dy
    while (cx >= 0 && cx < state.width && cy >= 0 && cy < state.height) {
      const behind = getAt(cx, cy).filter(e => isPullable(e) && !movedIds.has(e.id))
      if (behind.length === 0) break
      const destX = cx + dx
      const destY = cy + dy
      const destBlocked = getAt(destX, destY).some(e => isStop(e) && !behind.some(b => b.id === e.id))
      if (destBlocked) break
      for (const p of behind) {
        p.x = destX
        p.y = destY
        p.dir = dir
        movedIds.add(p.id)
      }
      moveEvents.push({ type: 'push', x: destX, y: destY, color: '#a3e635' })
      cx -= dx
      cy -= dy
    }
  }

  for (const actor of youList) {
    actor.dir = dir
    if (movedIds.has(actor.id)) continue
    const ox = actor.x
    const oy = actor.y
    const nx = ox + dx
    const ny = oy + dy
    if (nx < 0 || nx >= state.width || ny < 0 || ny >= state.height) continue

    // Механика SWAP (ОБМЕН): если в целевой клетке есть SWAP-объект (и нет твёрдого не-SWAP STOP) — меняемся местами!
    const targetCell = getAt(nx, ny)
    const swapTargets = targetCell.filter(e => isSwappable(e) && !movedIds.has(e.id))
    const hardStopAtTarget = targetCell.some(e => isStop(e) && !isSwappable(e))
    if (swapTargets.length > 0 && !hardStopAtTarget && !targetCell.some(e => isPushable(e))) {
      for (const sw of swapTargets) {
        sw.x = ox
        sw.y = oy
        movedIds.add(sw.id)
      }
      actor.x = nx
      actor.y = ny
      movedIds.add(actor.id)
      moveEvents.push({ type: 'tele', x: nx, y: ny, color: '#2dd4bf' })
      anyMoved = true
      continue
    }

    // Если в целевой клетке наложились 2+ PUSH-сущности (например, словесный блок и ставший PUSH баг/ключ),
    // первый толчок аккуратно выдвигает верхний предмет из-под слова, не ломая само правило!
    const stackedPushables = targetCell.filter(e => isPushable(e))
    if (stackedPushables.length >= 2 && !hardStopAtTarget) {
      const peel = stackedPushables.find(e => !isWordEntity(e.kind)) || stackedPushables[stackedPushables.length - 1]
      const further = canPushFrom(nx + dx, ny + dy, hasProp(peel, 'open'))
      if (further !== null) {
        const subChain = [peel, ...further]
        const seenSub = new Set<number>()
        for (const item of subChain) {
          if (seenSub.has(item.id)) continue
          seenSub.add(item.id)
          const ix = item.x
          const iy = item.y
          const tnx = ix + dx
          const tny = iy + dy
          const pushedIntoSwaps = getAt(tnx, tny).filter(e => isSwappable(e) && !seenSub.has(e.id) && !movedIds.has(e.id))
          for (const sw of pushedIntoSwaps) {
            sw.x = ix
            sw.y = iy
            movedIds.add(sw.id)
            moveEvents.push({ type: 'tele', x: tnx, y: tny, color: '#2dd4bf' })
          }
          item.x = tnx
          item.y = tny
          movedIds.add(item.id)
        }
        moveEvents.push({ type: 'push', x: nx + dx, y: ny + dy })
        anyMoved = true
        continue
      }
    }

    const chain = canPushFrom(nx, ny, hasProp(actor, 'open'))
    if (chain === null) continue

    // Если толкаемый блок входит в клетку со SWAP-объектом — они тоже меняются местами!
    const seen = new Set<number>()
    for (const item of chain) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      const ix = item.x
      const iy = item.y
      const tnx = ix + dx
      const tny = iy + dy
      const pushedIntoSwaps = getAt(tnx, tny).filter(e => isSwappable(e) && !seen.has(e.id) && !movedIds.has(e.id))
      for (const sw of pushedIntoSwaps) {
        sw.x = ix
        sw.y = iy
        movedIds.add(sw.id)
        moveEvents.push({ type: 'tele', x: tnx, y: tny, color: '#2dd4bf' })
      }
      item.x = tnx
      item.y = tny
      movedIds.add(item.id)
    }
    if (chain.length > 0) {
      moveEvents.push({ type: 'push', x: nx, y: ny })
    }
    actor.x = nx
    actor.y = ny
    movedIds.add(actor.id)
    // Механика PULL (ТЯНИ): тянем цепочку PULL-объектов, оставшихся прямо позади игрока!
    pullBehind(ox, oy)
    anyMoved = true
  }

  if (!anyMoved) {
    return { next: state, moved: false, events: [] }
  }

  // Телепортация (если сдвинутый объект попал на TELE и есть другой TELE того же типа)
  const postParsed = parseRules(state.width, state.height, nextEntities)
  const postHasProp = (e: GridEntity, prop: PropId) => {
    const noun = getObjNoun(e.kind)
    return noun ? postParsed.propsByNoun[noun].has(prop) : false
  }
  const teleByNoun = new Map<NounId, GridEntity[]>()
  for (const e of nextEntities) {
    const noun = getObjNoun(e.kind)
    if (noun && postHasProp(e, 'tele')) {
      const arr = teleByNoun.get(noun) || []
      arr.push(e)
      teleByNoun.set(noun, arr)
    }
  }
  if (teleByNoun.size > 0) {
    for (const e of nextEntities) {
      if (!movedIds.has(e.id)) continue
      if (postHasProp(e, 'tele')) continue
      for (const [, portals] of teleByNoun.entries()) {
        if (portals.length < 2) continue
        const hitIdx = portals.findIndex(p => p.x === e.x && p.y === e.y)
        if (hitIdx !== -1) {
          const dest = portals[(hitIdx + 1) % portals.length]
          e.x = dest.x
          e.y = dest.y
          moveEvents.push({ type: 'tele', x: dest.x, y: dest.y, color: '#a78bfa' })
          break
        }
      }
    }
  }

  moveEvents.push({ type: 'step', x: youList[0].x, y: youList[0].y })

  const nextBase: GameState = {
    ...state,
    entities: nextEntities,
    moves: state.moves + 1,
  }
  const evaluated = evaluateWorld(nextBase, prevLabels)
  return {
    next: evaluated.state,
    moved: true,
    events: [...moveEvents, ...evaluated.events],
  }
}

/**
 * Точный безложноположительный детектор зажатия ключевых слов/объектов в углах и нишах
 * (например, если игрок случайно загнал ТОЛКАЙ или '=' в глухой угол / карман у границы).
 * Возвращает название зажатого блока (на языке интерфейса) или null, если зажатий нет.
 */
export function detectWedgedWord(initState: GameState, curState: GameState, lang: GameLang = 'ru'): string | null {
  if (curState.won || curState.dead || curState.moves === 0) return null

  const computeHardLocked = (s: GameState, wallMayMove: boolean): {
    hard: Set<string>
    lockedXById: Set<number>
    lockedYById: Set<number>
  } => {
    const hard = new Set<string>()
    if (!wallMayMove) {
      for (const e of s.entities) {
        const n = getObjNoun(e.kind)
        if (!n) continue
        const p = s.propsByNoun[n]
        if (p.has('stop') && !p.has('push') && !p.has('swap') && !p.has('shut')) {
          hard.add(`${e.x},${e.y}`)
        }
      }
    }
    const isBlocked = (x: number, y: number) =>
      x < 0 || x >= s.width || y < 0 || y >= s.height || hard.has(`${x},${y}`)

    const words = s.entities.filter(e => isWordEntity(e.kind))
    const lockedXById = new Set<number>()
    const lockedYById = new Set<number>()

    let changed = true
    let guard = 0
    while (changed && guard++ < 16) {
      changed = false
      for (const w of words) {
        const k = `${w.x},${w.y}`
        const lx = isBlocked(w.x - 1, w.y) || isBlocked(w.x + 1, w.y)
        const ly = isBlocked(w.x, w.y - 1) || isBlocked(w.x, w.y + 1)
        if (lx) lockedXById.add(w.id)
        if (ly) lockedYById.add(w.id)
        if (lx && ly && !hard.has(k)) {
          hard.add(k)
          changed = true
        }
      }
    }
    return { hard, lockedXById, lockedYById }
  }

  // Первый проход на стартовом состоянии: какие слова вообще изначально были подвижными
  const baseInit = computeHardLocked(initState, false)
  const initMovableWords = initState.entities.filter(
    e => isWordEntity(e.kind) && !(baseInit.lockedXById.has(e.id) && baseInit.lockedYById.has(e.id))
  )
  if (initMovableWords.length === 0) return null

  const wallWordMovable = initMovableWords.some(e => e.kind === 'w_noun:wall') &&
    initMovableWords.some(e => e.kind === 'w_prop:push' || e.kind === 'w_prop:swap' || e.kind === 'w_op:not')

  const cur = computeHardLocked(curState, wallWordMovable)
  const initMovableIds = new Set(initMovableWords.map(w => w.id))

  // Считаем сколько подвижных копий каждого типа слов есть
  const movableCountByKind = new Map<EntityKind, number>()
  for (const w of curState.entities) {
    if (!initMovableIds.has(w.id)) continue
    const stuck = cur.lockedXById.has(w.id) && cur.lockedYById.has(w.id)
    if (!stuck || curState.activeWordIds.has(w.id)) {
      movableCountByKind.set(w.kind, (movableCountByKind.get(w.kind) || 0) + 1)
    }
  }

  // 1) Любое изначально подвижное слово, которое НЕ участвует в активном правиле, зажато по X и Y,
  //    и на поле не осталось другой свободной копии этого же слова (и это не чистая приманка STOP)
  for (const w of curState.entities) {
    if (!initMovableIds.has(w.id)) continue
    if (curState.activeWordIds.has(w.id)) continue
    if (w.kind === 'w_prop:stop') continue
    if (cur.lockedXById.has(w.id) && cur.lockedYById.has(w.id)) {
      if ((movableCountByKind.get(w.kind) || 0) === 0) {
        return getWordLabel(w.kind, lang).label
      }
    }
  }

  // 2) Единственный подвижный '=' прилип к потолку/стене и держит только уже отработавшую алхимию (0 объектов источника)
  const movableIsList = curState.entities.filter(e => initMovableIds.has(e.id) && e.kind === 'w_op:is')
  if (movableIsList.length === 1) {
    const eq = movableIsList[0]
    const pinnedAxis = cur.lockedXById.has(eq.id) || cur.lockedYById.has(eq.id)
    if (pinnedAxis && curState.activeWordIds.has(eq.id)) {
      const rulesUsingEq = curState.rules.filter(r => r.wordIds.includes(eq.id))
      if (
        rulesUsingEq.length > 0 &&
        rulesUsingEq.every(r =>
          Boolean(r.targetNoun) &&
          !curState.entities.some(e => getObjNoun(e.kind) === r.subject)
        )
      ) {
        return '='
      }
    }
  }

  return null
}
