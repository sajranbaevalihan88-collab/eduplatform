// Движок «КЫРГЫЗ МОНОПОЛИЯ»: расчёт аренды, монополий, стройки юрт/отелей, залогов, аукциона и ИИ-ботов.

import {
  BOARD_TILES, EVENT_CARDS, GROUP_META, PLAYER_TOKENS,
  type ColorGroup, type EventCard, type MonoLang, type TileDef,
} from './kyrgyzMonopolyData'

export type GameMode = 'quick' | 'classic'

export interface PlayerConfig {
  tokenId: string
  name: string
  role: 'human' | 'bot' | 'off'
}

export interface PlayerState {
  id: number
  tokenId: string
  emoji: string
  colorHex: string
  bgCls: string
  ringCls: string
  name: string
  isCustomName: boolean
  isBot: boolean
  money: number
  pos: number
  jailTurns: number // 0 = свободен; 1..2 = в заторе на Төө-Ашуу
  freePasses: number
  bankrupt: boolean
}

export function getPlayerDisplayName(player: Pick<PlayerState, 'tokenId' | 'name' | 'isCustomName'>, lang: MonoLang): string {
  if (player.isCustomName) return player.name
  const tok = PLAYER_TOKENS.find(t => t.id === player.tokenId)
  return tok ? tok.defaultName[lang] : player.name
}

export interface TileOwnership {
  ownerId: number
  level: number // 0 = земля, 1..4 = юрты, 5 = курортный отель
  mortgaged: boolean
}

export interface PendingDebt {
  debtorId: number
  creditorId: number | null // null = банк / касса Жайлоо
  amount: number
  reason: Record<MonoLang, string>
}

export interface AuctionState {
  tileId: number
  currentBid: number
  highestBidderId: number | null
  activeIds: number[] // игроки, не спасовавшие
  turnCursor: number  // индекс в activeIds
}

export interface LogEntry {
  id: number
  icon: string
  text: Record<MonoLang, string>
  accent?: 'good' | 'bad' | 'info' | 'gold'
}

export interface MonopolyState {
  mode: GameMode
  targetWorth: number
  players: PlayerState[]
  ownership: Record<number, TileOwnership>
  currentPlayerIdx: number
  round: number
  jailooPot: number
  dice: [number, number]
  doublesCount: number
  hasRolled: boolean
  canRollAgain: boolean
  awaitingBuyTileId: number | null
  activeCard: EventCard | null
  pendingDebt: PendingDebt | null
  auction: AuctionState | null
  winnerId: number | null
  winReason: 'bankrupt' | 'target' | null
  logs: LogEntry[]
  nextLogId: number
}

export const QUICK_TARGET_WORTH = 35000
export const START_PASS_BONUS = 2000
export const START_LAND_BONUS = 3000
export const JAIL_BAIL = 500
export const MIN_JAILOO_BONUS = 500

export function getGroupTileIds(group: ColorGroup): number[] {
  return BOARD_TILES.filter(t => t.group === group).map(t => t.id)
}

export function ownsFullGroup(
  ownership: Record<number, TileOwnership>,
  playerId: number,
  group?: ColorGroup
): boolean {
  if (!group) return false
  const ids = getGroupTileIds(group)
  return ids.length > 0 && ids.every(id => {
    const o = ownership[id]
    return o && o.ownerId === playerId && !o.mortgaged
  })
}

export function calcRent(
  tile: TileDef,
  ownership: Record<number, TileOwnership>,
  diceSum: number
): number {
  const own = ownership[tile.id]
  if (!own || own.mortgaged) return 0

  if (tile.kind === 'property' && tile.rents) {
    if (own.level > 0) {
      return tile.rents[Math.min(5, own.level)]
    }
    const mono = ownsFullGroup(ownership, own.ownerId, tile.group)
    return mono ? tile.rents[0] * 2 : tile.rents[0]
  }

  if (tile.kind === 'transport') {
    const count = BOARD_TILES.filter(
      t => t.kind === 'transport' && ownership[t.id]?.ownerId === own.ownerId && !ownership[t.id]?.mortgaged
    ).length
    if (count >= 3) return 1600
    if (count === 2) return 750
    return 300
  }

  if (tile.kind === 'utility') {
    const count = BOARD_TILES.filter(
      t => t.kind === 'utility' && ownership[t.id]?.ownerId === own.ownerId && !ownership[t.id]?.mortgaged
    ).length
    const sum = Math.max(2, diceSum)
    return sum * (count >= 2 ? 130 : 50)
  }

  return 0
}

export function calcNetWorth(player: PlayerState, ownership: Record<number, TileOwnership>): number {
  if (player.bankrupt) return 0
  let total = player.money
  for (const tile of BOARD_TILES) {
    const own = ownership[tile.id]
    if (!own || own.ownerId !== player.id) continue
    const base = tile.price || 0
    total += own.mortgaged ? Math.floor(base * 0.5) : base
    if (own.level > 0 && tile.houseCost) {
      total += own.level * tile.houseCost
    }
  }
  return total
}

export function createInitialGame(configs: PlayerConfig[], mode: GameMode): MonopolyState {
  const startMoney = mode === 'quick' ? 12000 : 15000
  const active = configs.filter(c => c.role !== 'off')
  const players: PlayerState[] = active.map((cfg, idx) => {
    const tok = PLAYER_TOKENS.find(t => t.id === cfg.tokenId) || PLAYER_TOKENS[idx % PLAYER_TOKENS.length]
    const trimmed = cfg.name.trim()
    const isDefaultName = !trimmed || Object.values(tok.defaultName).includes(trimmed)
    return {
      id: idx,
      tokenId: tok.id,
      emoji: tok.emoji,
      colorHex: tok.colorHex,
      bgCls: tok.bgCls,
      ringCls: tok.ringCls,
      name: trimmed || tok.defaultName.ru,
      isCustomName: !isDefaultName,
      isBot: cfg.role === 'bot',
      money: startMoney,
      pos: 0,
      jailTurns: 0,
      freePasses: 0,
      bankrupt: false,
    }
  })

  return {
    mode,
    targetWorth: QUICK_TARGET_WORTH,
    players,
    ownership: {},
    currentPlayerIdx: 0,
    round: 1,
    jailooPot: MIN_JAILOO_BONUS,
    dice: [3, 4],
    doublesCount: 0,
    hasRolled: false,
    canRollAgain: false,
    awaitingBuyTileId: null,
    activeCard: null,
    pendingDebt: null,
    auction: null,
    winnerId: null,
    winReason: null,
    logs: [
      {
        id: 1,
        icon: '🏔️',
        accent: 'gold',
        text: {
          ru: `Партия началась! У каждого ${startMoney.toLocaleString('ru-RU')} с. Удачи на Шёлковом пути!`,
          en: `Match started! Each player begins with ${startMoney.toLocaleString('en-US')} сом. Good luck!`,
          kg: `Оюн башталды! Ар бир оюнчуда ${startMoney.toLocaleString('ru-RU')} сом бар. Ийгилик!`,
        },
      },
    ],
    nextLogId: 2,
  }
}

export function appendLog(
  state: MonopolyState,
  icon: string,
  text: Record<MonoLang, string>,
  accent: LogEntry['accent'] = 'info'
): MonopolyState {
  const entry: LogEntry = { id: state.nextLogId, icon, text, accent }
  return {
    ...state,
    logs: [entry, ...state.logs].slice(0, 40),
    nextLogId: state.nextLogId + 1,
  }
}

export function drawRandomCard(deck: 'chance' | 'chest'): EventCard {
  const pool = EVENT_CARDS.filter(c => c.deck === deck)
  return pool[Math.floor(Math.random() * pool.length)]
}

export function checkVictory(state: MonopolyState): MonopolyState {
  if (state.winnerId !== null) return state
  const alive = state.players.filter(p => !p.bankrupt)
  if (alive.length === 1) {
    return { ...state, winnerId: alive[0].id, winReason: 'bankrupt' }
  }
  if (state.mode === 'quick') {
    for (const p of alive) {
      if (calcNetWorth(p, state.ownership) >= state.targetWorth) {
        return { ...state, winnerId: p.id, winReason: 'target' }
      }
    }
  }
  return state
}

export function getNextAlivePlayerIdx(players: PlayerState[], curIdx: number): { nextIdx: number; wrapped: boolean } {
  const n = players.length
  for (let step = 1; step <= n; step++) {
    const idx = (curIdx + step) % n
    if (!players[idx].bankrupt) {
      return { nextIdx: idx, wrapped: idx <= curIdx }
    }
  }
  return { nextIdx: curIdx, wrapped: false }
}

export function canBuildOnTile(state: MonopolyState, playerId: number, tileId: number): boolean {
  const tile = BOARD_TILES[tileId]
  if (!tile || tile.kind !== 'property' || !tile.group || !tile.houseCost) return false
  const own = state.ownership[tileId]
  if (!own || own.ownerId !== playerId || own.mortgaged || own.level >= 5) return false
  if (!ownsFullGroup(state.ownership, playerId, tile.group)) return false
  const player = state.players[playerId]
  if (!player || player.money < tile.houseCost) return false
  // Равномерная застройка: нельзя опережать вторую клетку региона больше чем на 1 уровень
  const peerIds = getGroupTileIds(tile.group)
  const minPeerLevel = Math.min(...peerIds.map(id => state.ownership[id]?.level ?? 0))
  return own.level <= minPeerLevel
}

export function canSellOnTile(state: MonopolyState, playerId: number, tileId: number): boolean {
  const tile = BOARD_TILES[tileId]
  if (!tile || tile.kind !== 'property' || !tile.group) return false
  const own = state.ownership[tileId]
  if (!own || own.ownerId !== playerId || own.level <= 0) return false
  const peerIds = getGroupTileIds(tile.group)
  const maxPeerLevel = Math.max(...peerIds.map(id => state.ownership[id]?.level ?? 0))
  return own.level >= maxPeerLevel
}

export function canMortgageTile(state: MonopolyState, playerId: number, tileId: number): boolean {
  const tile = BOARD_TILES[tileId]
  const own = state.ownership[tileId]
  if (!tile || !own || own.ownerId !== playerId || own.mortgaged) return false
  if (tile.group) {
    const anyBuildings = getGroupTileIds(tile.group).some(id => (state.ownership[id]?.level ?? 0) > 0)
    if (anyBuildings) return false
  }
  return true
}

export function buildOnTile(state: MonopolyState, playerId: number, tileId: number): MonopolyState {
  if (!canBuildOnTile(state, playerId, tileId)) return state
  const tile = BOARD_TILES[tileId]
  const cost = tile.houseCost!
  const own = state.ownership[tileId]
  const nextLevel = own.level + 1
  const players = state.players.map(p => (p.id === playerId ? { ...p, money: p.money - cost } : p))
  const ownership = { ...state.ownership, [tileId]: { ...own, level: nextLevel } }
  const player = players[playerId]
  const isHotel = nextLevel === 5
  const next = appendLog(
    { ...state, players, ownership },
    isHotel ? '🏨' : '⛺',
    {
      ru: `${getPlayerDisplayName(player, 'ru')} построил ${isHotel ? 'Курорт-отель' : `юрту #${nextLevel}`} в «${tile.name.ru}» (-${cost} с)`,
      en: `${getPlayerDisplayName(player, 'en')} built ${isHotel ? 'a Resort Hotel' : `Yurt #${nextLevel}`} in ${tile.name.en} (-${cost} сом)`,
      kg: `${getPlayerDisplayName(player, 'kg')} «${tile.name.kg}» жерине ${isHotel ? 'Курорт-отель' : `${nextLevel}-боз үй`} курду (-${cost} с)`,
    },
    'good'
  )
  return checkVictory(next)
}

export function sellFromTile(state: MonopolyState, playerId: number, tileId: number): MonopolyState {
  if (!canSellOnTile(state, playerId, tileId)) return state
  const tile = BOARD_TILES[tileId]
  const refund = Math.floor((tile.houseCost || 0) * 0.5)
  const own = state.ownership[tileId]
  const players = state.players.map(p => (p.id === playerId ? { ...p, money: p.money + refund } : p))
  const ownership = { ...state.ownership, [tileId]: { ...own, level: own.level - 1 } }
  const player = players[playerId]
  return appendLog(
    { ...state, players, ownership },
    '🏗️',
    {
      ru: `${player.name} продал постройку в «${tile.name.ru}» (+${refund} с)`,
      en: `${player.name} sold a building in ${tile.name.en} (+${refund} сом)`,
      kg: `${player.name} «${tile.name.kg}» курулушун сатты (+${refund} с)`,
    },
    'info'
  )
}

export function toggleMortgageTile(state: MonopolyState, playerId: number, tileId: number): MonopolyState {
  const tile = BOARD_TILES[tileId]
  const own = state.ownership[tileId]
  if (!tile || !tile.price || !own || own.ownerId !== playerId) return state
  const player = state.players[playerId]

  if (!own.mortgaged) {
    if (!canMortgageTile(state, playerId, tileId)) return state
    const val = Math.floor(tile.price * 0.5)
    const players = state.players.map(p => (p.id === playerId ? { ...p, money: p.money + val } : p))
    const ownership = { ...state.ownership, [tileId]: { ...own, mortgaged: true } }
    return appendLog(
      { ...state, players, ownership },
      '🏦',
      {
        ru: `${player.name} заложил «${tile.name.ru}» (+${val} с)`,
        en: `${player.name} mortgaged ${tile.name.en} (+${val} сом)`,
        kg: `${player.name} «${tile.name.kg}» күрөөгө койду (+${val} с)`,
      },
      'info'
    )
  } else {
    const cost = Math.ceil(tile.price * 0.55)
    if (player.money < cost) return state
    const players = state.players.map(p => (p.id === playerId ? { ...p, money: p.money - cost } : p))
    const ownership = { ...state.ownership, [tileId]: { ...own, mortgaged: false } }
    return appendLog(
      { ...state, players, ownership },
      '🔓',
      {
        ru: `${player.name} выкупил «${tile.name.ru}» (-${cost} с)`,
        en: `${player.name} redeemed ${tile.name.en} (-${cost} сом)`,
        kg: `${player.name} «${tile.name.kg}» кайтарып алды (-${cost} с)`,
      },
      'good'
    )
  }
}

/** Пытается списать деньги с игрока; если не хватает — вешает PendingDebt, чтобы игрок мог продать юрты / заложить объекты */
export function chargePlayer(
  state: MonopolyState,
  debtorId: number,
  amount: number,
  creditorId: number | null,
  reason: Record<MonoLang, string>
): MonopolyState {
  if (amount <= 0) return state
  const debtor = state.players[debtorId]
  if (!debtor || debtor.bankrupt) return state

  if (debtor.money >= amount) {
    const players = state.players.map(p => {
      if (p.id === debtorId) return { ...p, money: p.money - amount }
      if (creditorId !== null && p.id === creditorId) return { ...p, money: p.money + amount }
      return p
    })
    const jailooPot = creditorId === null ? state.jailooPot + amount : state.jailooPot
    return checkVictory({ ...state, players, jailooPot })
  }

  return {
    ...state,
    pendingDebt: { debtorId, creditorId, amount, reason },
  }
}

export function liquidateForBot(state: MonopolyState, botId: number, needed: number): MonopolyState {
  let cur = state
  // 1. Сначала продаём постройки с самых дешёвых
  for (let guard = 0; guard < 25 && cur.players[botId].money < needed; guard++) {
    const sellable = BOARD_TILES
      .filter(t => canSellOnTile(cur, botId, t.id))
      .sort((a, b) => (a.price || 0) - (b.price || 0))
    if (sellable.length > 0) {
      cur = sellFromTile(cur, botId, sellable[0].id)
      continue
    }
    const mortgagable = BOARD_TILES
      .filter(t => canMortgageTile(cur, botId, t.id))
      .sort((a, b) => (a.price || 0) - (b.price || 0))
    if (mortgagable.length > 0) {
      cur = toggleMortgageTile(cur, botId, mortgagable[0].id)
      continue
    }
    break
  }
  return cur
}

export function declareBankruptcy(state: MonopolyState, debtorId: number, creditorId: number | null): MonopolyState {
  const debtor = state.players[debtorId]
  if (!debtor || debtor.bankrupt) return state

  const remainingCash = Math.max(0, debtor.money)
  const players = state.players.map(p => {
    if (p.id === debtorId) return { ...p, money: 0, bankrupt: true, jailTurns: 0 }
    if (creditorId !== null && p.id === creditorId) return { ...p, money: p.money + remainingCash }
    return p
  })

  // Передаём участки кредитору или освобождаем обратно в банк
  const ownership: Record<number, TileOwnership> = { ...state.ownership }
  for (const key of Object.keys(ownership)) {
    const tid = Number(key)
    if (ownership[tid].ownerId === debtorId) {
      if (creditorId !== null) {
        ownership[tid] = { ownerId: creditorId, level: 0, mortgaged: ownership[tid].mortgaged }
      } else {
        delete ownership[tid]
      }
    }
  }

  let next: MonopolyState = {
    ...state,
    players,
    ownership,
    pendingDebt: null,
    awaitingBuyTileId: null,
    canRollAgain: false,
    hasRolled: true,
  }
  next = appendLog(
    next,
    '💥',
    {
      ru: `${debtor.name} объявил банкротство и выбыл из гонки!`,
      en: `${debtor.name} declared bankruptcy and is out of the game!`,
      kg: `${debtor.name} банкрот болуп оюндан чыкты!`,
    },
    'bad'
  )
  return checkVictory(next)
}

/** Решение ИИ-бота: стоит ли покупать свободную клетку? */
export function botShouldBuy(state: MonopolyState, botId: number, tileId: number): boolean {
  const tile = BOARD_TILES[tileId]
  const bot = state.players[botId]
  if (!tile || !tile.price || !bot) return false
  if (bot.money < tile.price) return false
  // Если покупка закрывает монополию — берём, пока хватает денег!
  if (tile.group) {
    const peers = getGroupTileIds(tile.group)
    const ownsOther = peers.some(id => id !== tileId && state.ownership[id]?.ownerId === botId)
    if (ownsOther) return true
  }
  // Оставляем небольшой резерв в 400 с, чтобы не обанкротиться сразу
  return bot.money - tile.price >= 350 || tile.price <= 1200
}

/** Максимальная ставка ИИ-бота на аукционе */
export function botMaxAuctionBid(state: MonopolyState, botId: number, tileId: number): number {
  const tile = BOARD_TILES[tileId]
  const bot = state.players[botId]
  if (!tile || !tile.price || !bot || bot.bankrupt) return 0
  let mult = 0.95
  if (tile.group) {
    const peers = getGroupTileIds(tile.group)
    const ownsOther = peers.some(id => id !== tileId && state.ownership[id]?.ownerId === botId)
    if (ownsOther) mult = 1.25
  }
  return Math.min(Math.max(0, bot.money - 400), Math.floor(tile.price * mult))
}

/** Строительство ИИ-бота в конце хода (пока есть монополии и запас наличных) */
export function runBotBuilding(state: MonopolyState, botId: number): MonopolyState {
  let cur = state
  // 1. Сначала выкупаем заложенные объекты, если много наличных
  for (const tile of BOARD_TILES) {
    const own = cur.ownership[tile.id]
    if (own && own.ownerId === botId && own.mortgaged && tile.price) {
      const redeemCost = Math.ceil(tile.price * 0.55)
      if (cur.players[botId].money - redeemCost >= 1600) {
        cur = toggleMortgageTile(cur, botId, tile.id)
      }
    }
  }
  // 2. Строим юрты и отели в собранных регионах (оставляем 1 200 с резерва)
  for (let i = 0; i < 4; i++) {
    const candidates = BOARD_TILES
      .filter(t => canBuildOnTile(cur, botId, t.id) && cur.players[botId].money - (t.houseCost || 0) >= 1200)
      .sort((a, b) => (b.price || 0) - (a.price || 0))
    if (candidates.length === 0) break
    cur = buildOnTile(cur, botId, candidates[0].id)
    if (cur.winnerId !== null) break
  }
  return cur
}

export function getRegionLabel(tile: TileDef, lang: MonoLang): string {
  if (tile.group) return GROUP_META[tile.group].name[lang]
  return tile.region[lang]
}
