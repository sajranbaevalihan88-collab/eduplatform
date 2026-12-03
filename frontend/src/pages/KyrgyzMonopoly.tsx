import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft, BookOpen, Box, Building2, Camera, Check, Crown, Dices, Gavel, Grid2X2,
  Maximize2, Minimize2, Play, RotateCcw, ShieldAlert, Sparkles, Trophy, Users, X,
  ZoomIn, ZoomOut,
} from 'lucide-react'
import {
  BOARD_TILES, GROUP_META, MONO_UI, PLAYER_TOKENS, getTileGridCoords,
  type EventCard, type MonoLang, type TileDef,
} from '../components/games/kyrgyzMonopolyData'
import {
  JAIL_BAIL, MIN_JAILOO_BONUS, START_LAND_BONUS, START_PASS_BONUS,
  appendLog, botMaxAuctionBid, botShouldBuy, buildOnTile, calcNetWorth,
  calcRent, canBuildOnTile, canMortgageTile, canSellOnTile, chargePlayer,
  checkVictory, createInitialGame, declareBankruptcy, drawRandomCard,
  getNextAlivePlayerIdx, getPlayerDisplayName, getRegionLabel, liquidateForBot,
  ownsFullGroup, runBotBuilding, sellFromTile, toggleMortgageTile,
  type GameMode, type MonopolyState, type PlayerConfig, type PlayerState,
} from '../components/games/kyrgyzMonopolyEngine'
import MonopolyDice3D from '../components/games/MonopolyDice3D'
import MonopolyBoard3D, { type CameraPreset } from '../components/games/MonopolyBoard3D'
import { useLang } from '../context/LangContext'
import { sfx } from '../utils/sfx'

const BEST_KEY = 'edu-monopoly-best'

function saveBestWin(netWorth: number, rounds: number) {
  try {
    const prevRaw = localStorage.getItem(BEST_KEY)
    const prevNum = prevRaw ? parseInt(prevRaw.replace(/\D+/g, ''), 10) : 0
    if (!Number.isFinite(prevNum) || netWorth > prevNum) {
      localStorage.setItem(BEST_KEY, `${netWorth.toLocaleString('ru-RU')} с (${rounds} р.)`)
    }
  } catch {}
}

// ─── ХУДОЖЕСТВЕННЫЙ ФОН ЦЕНТРА ДОСКИ: ГОРЫ АЛА-ТОО + ЗОЛОТОЙ ТҮНДҮК + ОЮУ ──
function KyrgyzArenaBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-hidden">
      {/* Тёплое золотое сияние за Түндүком */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(250,204,21,0.22) 0%, rgba(16,185,129,0.08) 42%, transparent 70%)',
        }}
      />
      {/* Золотой Түндүк в небе над Тянь-Шанем */}
      <svg
        viewBox="0 0 200 200"
        className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 w-56 h-56 sm:w-72 sm:h-72 opacity-[0.11]"
      >
        <circle cx="100" cy="100" r="76" fill="none" stroke="#facc15" strokeWidth="5" />
        <circle cx="100" cy="100" r="62" fill="none" stroke="#facc15" strokeWidth="2" strokeDasharray="6 4" />
        <circle cx="100" cy="100" r="48" fill="none" stroke="#facc15" strokeWidth="3" />
        <path d="M56 76 Q100 58 144 76 M50 100 Q100 84 150 100 M56 124 Q100 108 144 124" fill="none" stroke="#facc15" strokeWidth="3.5" />
        <path d="M76 56 Q58 100 76 144 M100 50 Q84 100 100 150 M124 56 Q108 100 124 144" fill="none" stroke="#facc15" strokeWidth="3.5" />
      </svg>
      {/* Горный хребет Ала-Тоо со снежными вершинами у подножия арены */}
      <svg
        viewBox="0 0 600 180"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 w-full h-24 sm:h-32 opacity-30"
      >
        <path
          d="M0 180 L0 126 L75 78 L142 116 L225 48 L302 106 L378 36 L456 102 L528 66 L600 112 L600 180 Z"
          fill="#0f3f3a"
        />
        <path
          d="M0 180 L0 144 L98 96 L180 134 L274 74 L356 124 L446 68 L522 118 L600 94 L600 180 Z"
          fill="#082725"
        />
        {/* Снежные шапки пиков */}
        <path d="M225 48 L205 68 L218 65 L227 72 L236 63 L247 68 Z" fill="#fef3c7" opacity="0.45" />
        <path d="M378 36 L354 62 L369 57 L380 65 L391 56 L403 62 Z" fill="#fef3c7" opacity="0.55" />
      </svg>
      {/* Угловой золотой орнамент Оюу (4 угла внутренней рамки) */}
      <div className="absolute top-2 left-2 w-7 h-7 border-t-2 border-l-2 border-amber-400/45 rounded-tl-lg" />
      <div className="absolute top-2 right-2 w-7 h-7 border-t-2 border-r-2 border-amber-400/45 rounded-tr-lg" />
      <div className="absolute bottom-2 left-2 w-7 h-7 border-b-2 border-l-2 border-amber-400/45 rounded-bl-lg" />
      <div className="absolute bottom-2 right-2 w-7 h-7 border-b-2 border-r-2 border-amber-400/45 rounded-br-lg" />
    </div>
  )
}

interface FloatingBanner {
  id: number
  text: string
  tone: 'good' | 'bad' | 'gold'
}

type GameSpeed = 'slow' | 'normal' | 'fast'

const SPEED_PRESETS: Record<GameSpeed, {
  diceMs: number
  afterDicePause: number
  stepMs: number
  landingPause: number
  botStartDelay: number
  botDecideMs: number
  botCardReadMs: number
  botEndDelay: number
  turnToastMs: number
}> = {
  slow:   { diceMs: 1250, afterDicePause: 560, stepMs: 360, landingPause: 460, botStartDelay: 1450, botDecideMs: 1350, botCardReadMs: 2500, botEndDelay: 1100, turnToastMs: 2000 },
  normal: { diceMs: 1020, afterDicePause: 390, stepMs: 245, landingPause: 340, botStartDelay: 1050, botDecideMs: 960,  botCardReadMs: 1950, botEndDelay: 860,  turnToastMs: 1650 },
  fast:   { diceMs: 680,  afterDicePause: 180, stepMs: 115, landingPause: 160, botStartDelay: 480,  botDecideMs: 460,  botCardReadMs: 1050, botEndDelay: 380,  turnToastMs: 1050 },
}

export default function KyrgyzMonopoly() {
  const { lang, setLang } = useLang()
  const mLang: MonoLang = lang === 'en' || lang === 'kg' ? lang : 'ru'
  const ui = MONO_UI[mLang]
  const rootRef = useRef<HTMLDivElement | null>(null)

  const pName = useCallback((p: PlayerState, targetLang: MonoLang = mLang) => getPlayerDisplayName(p, targetLang), [mLang])

  // Lobby setup state
  const [phase, setPhase] = useState<'lobby' | 'playing'>('lobby')
  const [mode, setMode] = useState<GameMode>('quick')
  const [configs, setConfigs] = useState<PlayerConfig[]>(() => [
    { tokenId: 'berkut', name: PLAYER_TOKENS[0].defaultName[mLang], role: 'human' },
    { tokenId: 'ilbirs', name: PLAYER_TOKENS[1].defaultName[mLang], role: 'bot' },
    { tokenId: 'tulpar', name: PLAYER_TOKENS[2].defaultName[mLang], role: 'bot' },
    { tokenId: 'bozuy',  name: PLAYER_TOKENS[3].defaultName[mLang], role: 'off' },
  ])

  // Keep default player names synced across RU / EN / KG live
  useEffect(() => {
    setConfigs(prev => prev.map((c, idx) => {
      const tok = PLAYER_TOKENS[idx]
      const isDefault = Object.values(tok.defaultName).includes(c.name)
      return isDefault ? { ...c, name: tok.defaultName[mLang] } : c
    }))
  }, [mLang])

  // Active match state
  const [game, setGame] = useState<MonopolyState>(() => createInitialGame(configs, 'quick'))
  const gameRef = useRef<MonopolyState>(game)
  gameRef.current = game

  const [rolling, setRolling] = useState(false)
  const [rollSeq, setRollSeq] = useState(0)
  const [moving, setMoving] = useState(false)
  const [moveProgress, setMoveProgress] = useState<{ cur: number; total: number; tileId: number } | null>(null)
  const [selectedTileId, setSelectedTileId] = useState<number>(27)
  const [hoveredTileId, setHoveredTileId] = useState<number | null>(null)
  const [sideTab, setSideTab] = useState<'assets' | 'log'>('assets')
  const [guideOpen, setGuideOpen] = useState(false)
  const [isFull, setIsFull] = useState(false)
  const [floating, setFloating] = useState<FloatingBanner | null>(null)
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d')
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso')
  const [speed, setSpeed] = useState<GameSpeed>('normal')
  const speedRef = useRef<GameSpeed>('normal')
  speedRef.current = speed
  const [zoomCmd, setZoomCmd] = useState<{ seq: number; delta: number }>({ seq: 0, delta: 0 })
  const [resetViewSeq, setResetViewSeq] = useState(0)
  const [matchId, setMatchId] = useState(1)
  const [turnToast, setTurnToast] = useState<{
    id: number
    emoji: string
    name: string
    colorHex: string
    isBot: boolean
  } | null>(null)
  const prevTurnIdxRef = useRef<number>(-1)

  const timersRef = useRef<number[]>([])
  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter(x => x !== id)
      fn()
    }, ms)
    timersRef.current.push(id)
    return id
  }, [])
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach(id => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  useEffect(() => () => clearAllTimers(), [clearAllTimers])

  const flashBanner = useCallback((text: string, tone: FloatingBanner['tone'] = 'gold') => {
    const id = Date.now() + Math.random()
    setFloating({ id, text, tone })
    schedule(() => {
      setFloating(cur => (cur && cur.id === id ? null : cur))
    }, 1500)
  }, [schedule])

  // Fullscreen sync
  useEffect(() => {
    const onFs = () => setIsFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (rootRef.current?.requestFullscreen) await rootRef.current.requestFullscreen()
      else setIsFull(v => !v)
    } catch {
      setIsFull(v => !v)
    }
  }

  useEffect(() => {
    if (game.winnerId !== null) {
      const winner = game.players[game.winnerId]
      if (winner) {
        sfx('ui.win')
        saveBestWin(calcNetWorth(winner, game.ownership), game.round)
      }
    }
  }, [game.winnerId]) // eslint-disable-line react-hooks/exhaustive-deps

  const updateGame = useCallback((next: MonopolyState) => {
    gameRef.current = next
    setGame(next)
  }, [])

  const startMatch = () => {
    const activeCount = configs.filter(c => c.role !== 'off').length
    if (activeCount < 2) return
    clearAllTimers()
    setRolling(false)
    setRollSeq(0)
    setMoving(false)
    setMoveProgress(null)
    setHoveredTileId(null)
    setFloating(null)
    setTurnToast(null)
    prevTurnIdxRef.current = -1
    const fresh = createInitialGame(configs, mode)
    updateGame(fresh)
    setMatchId(id => id + 1)
    setSelectedTileId(1)
    setPhase('playing')
    sfx('ws.go')
  }

  // Яркое объявление смены хода (особенно полезно при игре 2–4 реальных игроков!)
  useEffect(() => {
    if (phase !== 'playing' || game.winnerId !== null) {
      prevTurnIdxRef.current = -1
      return
    }
    const idx = game.currentPlayerIdx
    if (prevTurnIdxRef.current === idx) return
    prevTurnIdxRef.current = idx
    const pl = game.players[idx]
    if (!pl || pl.bankrupt) return
    const id = Date.now() + Math.random()
    setTurnToast({
      id,
      emoji: pl.emoji,
      name: getPlayerDisplayName(pl, mLang),
      colorHex: pl.colorHex,
      isBot: pl.isBot,
    })
    schedule(() => {
      setTurnToast(cur => (cur && cur.id === id ? null : cur))
    }, SPEED_PRESETS[speedRef.current].turnToastMs)
  }, [game.currentPlayerIdx, game.players, game.winnerId, mLang, phase, schedule])

  // ─── ОБРАБОТКА ОСТАНОВКИ НА КЛЕТКЕ ────────────────────────────────────────
  const resolveLanding = useCallback((st: MonopolyState, playerId: number, tileId: number, diceSum: number) => {
    const tile = BOARD_TILES[tileId]
    const player = st.players[playerId]
    if (!tile || !player || player.bankrupt) return

    setSelectedTileId(tileId)
    let next = st
    const nRu = getPlayerDisplayName(player, 'ru')
    const nEn = getPlayerDisplayName(player, 'en')
    const nKg = getPlayerDisplayName(player, 'kg')

    if (tile.kind === 'start') {
      const bonus = START_LAND_BONUS - START_PASS_BONUS
      const players = next.players.map(p => (p.id === playerId ? { ...p, money: p.money + bonus } : p))
      next = appendLog(
        { ...next, players },
        '🏁',
        {
          ru: `${nRu} точно встал на СТАРТ · Ала-Тоо! Бонус +${bonus} с (итого +${START_LAND_BONUS} с)!`,
          en: `${nEn} landed right on START · Ala-Too! Bonus +${bonus} сом (total +${START_LAND_BONUS} сом)!`,
          kg: `${nKg} так БАШТООго токтоду! Кошумча +${bonus} с (бардыгы +${START_LAND_BONUS} с)!`,
        },
        'gold'
      )
      flashBanner(`+${START_LAND_BONUS.toLocaleString('ru-RU')} ${ui.currency} 🏁`, 'gold')
      sfx('ui.success')
      updateGame(checkVictory(next))
      return
    }

    if (tile.kind === 'jailoo') {
      const pot = Math.max(MIN_JAILOO_BONUS, next.jailooPot)
      const players = next.players.map(p => (p.id === playerId ? { ...p, money: p.money + pot } : p))
      next = appendLog(
        { ...next, players, jailooPot: MIN_JAILOO_BONUS },
        '⛺',
        {
          ru: `${nRu} отдыхает на Жайлоо и забирает Джекпот +${pot.toLocaleString('ru-RU')} с!`,
          en: `${nEn} rests at Jailoo and claims the +${pot.toLocaleString('en-US')} сом Jackpot!`,
          kg: `${nKg} Жайлоодо эс алып +${pot.toLocaleString('ru-RU')} сом джекпот алды!`,
        },
        'gold'
      )
      flashBanner(`+${pot.toLocaleString('ru-RU')} ${ui.currency} ⛺`, 'gold')
      sfx('fb.level')
      updateGame(checkVictory(next))
      return
    }

    if (tile.kind === 'gotojail') {
      const players = next.players.map(p => (p.id === playerId ? { ...p, pos: 7, jailTurns: 2 } : p))
      next = appendLog(
        { ...next, players, canRollAgain: false, doublesCount: 0 },
        '❄️',
        {
          ru: `${nRu} попал в снежный занос и отправлен на Перевал Төө-Ашуу!`,
          en: `${nEn} hit a snowstorm and was sent to Too-Ashuu Pass!`,
          kg: `${nKg} кар көчкүгө кабылып Төө-Ашуу ашуусуна жөнөтүлдү!`,
        },
        'bad'
      )
      flashBanner('❄️ Төө-Ашуу!', 'bad')
      sfx('ui.error')
      updateGame(next)
      return
    }

    if (tile.kind === 'jail') {
      next = appendLog(
        next,
        '🏔️',
        {
          ru: `${nRu} проездом на Перевале Төө-Ашуу — любуется горами.`,
          en: `${nEn} is just visiting Too-Ashuu Pass — enjoying the view.`,
          kg: `${nKg} Төө-Ашуудан өтүп бара жатат — тоолорго суктанууда.`,
        },
        'info'
      )
      updateGame(next)
      return
    }

    if (tile.kind === 'tax') {
      const amount = tile.taxAmount || 1000
      next = appendLog(
        next,
        '🧾',
        {
          ru: `${nRu} платит налог ${amount.toLocaleString('ru-RU')} с (в кассу Жайлоо).`,
          en: `${nEn} pays ${amount.toLocaleString('en-US')} сом tax (into Jailoo pot).`,
          kg: `${nKg} ${amount.toLocaleString('ru-RU')} сом салык төлөдү (Жайлоо кассасына).`,
        },
        'bad'
      )
      next = chargePlayer(next, playerId, amount, null, {
        ru: `Налоговая служба (${amount} с)`,
        en: `Tax Service (${amount} сом)`,
        kg: `Салык кызматы (${amount} с)`,
      })
      flashBanner(`-${amount.toLocaleString('ru-RU')} ${ui.currency} 🧾`, 'bad')
      sfx('ui.error')
      updateGame(next)
      return
    }

    if (tile.kind === 'chance' || tile.kind === 'chest') {
      const card = drawRandomCard(tile.kind)
      sfx('mem.bonus')
      updateGame({ ...next, activeCard: card })
      return
    }

    if (tile.price) {
      const own = next.ownership[tileId]
      if (!own) {
        updateGame({ ...next, awaitingBuyTileId: tileId })
        return
      }
      if (own.ownerId === playerId) {
        next = appendLog(
          next,
          '🏡',
          {
            ru: `${nRu} заглянул на свой объект «${tile.name.ru}».`,
            en: `${nEn} visited their own property ${tile.name.en}.`,
            kg: `${nKg} өзүнүн «${tile.name.kg}» объектисине келди.`,
          },
          'info'
        )
        updateGame(next)
        return
      }
      if (own.mortgaged) {
        next = appendLog(
          next,
          '🏦',
          {
            ru: `«${tile.name.ru}» в залоге — ${nRu} не платит аренду!`,
            en: `${tile.name.en} is mortgaged — ${nEn} pays 0 rent!`,
            kg: `«${tile.name.kg}» күрөөдө — ${nKg} ижара төлөбөйт!`,
          },
          'info'
        )
        updateGame(next)
        return
      }

      const rent = calcRent(tile, next.ownership, diceSum)
      const owner = next.players[own.ownerId]
      const oRu = getPlayerDisplayName(owner, 'ru')
      const oEn = getPlayerDisplayName(owner, 'en')
      const oKg = getPlayerDisplayName(owner, 'kg')
      next = appendLog(
        next,
        '💸',
        {
          ru: `${nRu} платит аренду ${rent.toLocaleString('ru-RU')} с игроку ${oRu} за «${tile.name.ru}»!`,
          en: `${nEn} pays ${rent.toLocaleString('en-US')} сом rent to ${oEn} for ${tile.name.en}!`,
          kg: `${nKg} «${tile.name.kg}» үчүн ${oKg} оюнчусуна ${rent.toLocaleString('ru-RU')} сом ижара төлөдү!`,
        },
        'bad'
      )
      next = chargePlayer(next, playerId, rent, owner.id, {
        ru: `Аренда за «${tile.name.ru}» (${oRu})`,
        en: `Rent for ${tile.name.en} (${oEn})`,
        kg: `«${tile.name.kg}» ижарасы (${oKg})`,
      })
      flashBanner(`-${rent.toLocaleString('ru-RU')} ${ui.currency} 💸`, 'bad')
      sfx('ui.error')
      updateGame(next)
    }
  }, [flashBanner, ui.currency, updateGame])

  // ─── ПЛАВНОЕ ПОШАГОВОЕ ПЕРЕМЕЩЕНИЕ ФИШКИ ПО КЛЕТКАМ ───────────────────────
  const animateMoveSteps = useCallback((
    startState: MonopolyState,
    playerId: number,
    steps: number,
    diceSum: number,
    collectStart: boolean
  ) => {
    setMoving(true)
    const totalSteps = Math.abs(steps)
    const dir = steps >= 0 ? 1 : -1
    let cur = startState
    let stepIdx = 0

    const stepNext = () => {
      stepIdx++
      const pl = cur.players[playerId]
      const prevPos = pl.pos
      const nextPos = (prevPos + dir + BOARD_TILES.length) % BOARD_TILES.length
      const passedStart = collectStart && dir > 0 && nextPos === 0

      const players = cur.players.map(p => {
        if (p.id !== playerId) return p
        return {
          ...p,
          pos: nextPos,
          money: passedStart ? p.money + START_PASS_BONUS : p.money,
        }
      })
      cur = { ...cur, players }
      setMoveProgress({ cur: stepIdx, total: totalSteps, tileId: nextPos })
      if (passedStart && stepIdx < totalSteps) {
        cur = appendLog(
          cur,
          '🏁',
          {
            ru: `${getPlayerDisplayName(pl, 'ru')} прошёл СТАРТ · Ала-Тоо и получил +${START_PASS_BONUS} с!`,
            en: `${getPlayerDisplayName(pl, 'en')} passed START · Ala-Too and collected +${START_PASS_BONUS} сом!`,
            kg: `${getPlayerDisplayName(pl, 'kg')} БАШТООдон өтүп +${START_PASS_BONUS} сом алды!`,
          },
          'good'
        )
        flashBanner(`+${START_PASS_BONUS.toLocaleString('ru-RU')} ${ui.currency} 🏁`, 'good')
        sfx('ws.found')
      } else {
        sfx('sprint.key')
      }
      updateGame(cur)

      const pace = SPEED_PRESETS[speedRef.current]
      if (stepIdx < totalSteps) {
        schedule(stepNext, pace.stepMs)
      } else {
        // Короткая выразительная пауза на финальной клетке, чтобы игрок увидел, куда приземлилась фишка!
        schedule(() => {
          setMoveProgress(null)
          setMoving(false)
          resolveLanding(cur, playerId, nextPos, diceSum)
        }, pace.landingPause)
      }
    }

    if (totalSteps === 0) {
      setMoveProgress(null)
      setMoving(false)
      resolveLanding(cur, playerId, cur.players[playerId].pos, diceSum)
    } else {
      schedule(stepNext, SPEED_PRESETS[speedRef.current].afterDicePause)
    }
  }, [flashBanner, resolveLanding, schedule, ui.currency, updateGame])

  // ─── ПРИМЕНЕНИЕ КАРТОЧКИ ШАНС / КАЗНА ─────────────────────────────────────
  const applyActiveCard = useCallback(() => {
    const st = gameRef.current
    const card: EventCard | null = st.activeCard
    if (!card) return
    const playerId = st.currentPlayerIdx
    const player = st.players[playerId]
    const nRu = getPlayerDisplayName(player, 'ru')
    const nEn = getPlayerDisplayName(player, 'en')
    const nKg = getPlayerDisplayName(player, 'kg')
    let next: MonopolyState = { ...st, activeCard: null }
    const eff = card.effect

    if (eff.type === 'money') {
      if (eff.delta >= 0) {
        const players = next.players.map(p => (p.id === playerId ? { ...p, money: p.money + eff.delta } : p))
        next = appendLog({ ...next, players }, card.icon, {
          ru: `${nRu}: ${card.title.ru} (+${eff.delta} с)`,
          en: `${nEn}: ${card.title.en} (+${eff.delta} сом)`,
          kg: `${nKg}: ${card.title.kg} (+${eff.delta} с)`,
        }, 'good')
        flashBanner(`+${eff.delta.toLocaleString('ru-RU')} ${ui.currency} ${card.icon}`, 'good')
        sfx('ui.success')
        updateGame(checkVictory(next))
      } else {
        const amt = Math.abs(eff.delta)
        next = appendLog(next, card.icon, {
          ru: `${nRu}: ${card.title.ru} (-${amt} с)`,
          en: `${nEn}: ${card.title.en} (-${amt} сом)`,
          kg: `${nKg}: ${card.title.kg} (-${amt} с)`,
        }, 'bad')
        next = chargePlayer(next, playerId, amt, null, card.title)
        flashBanner(`-${amt.toLocaleString('ru-RU')} ${ui.currency} ${card.icon}`, 'bad')
        sfx('ui.error')
        updateGame(next)
      }
      return
    }

    if (eff.type === 'jail_free') {
      const players = next.players.map(p => (p.id === playerId ? { ...p, freePasses: p.freePasses + 1 } : p))
      next = appendLog({ ...next, players }, card.icon, {
        ru: `${nRu} получил карту «Свободный проезд через Төө-Ашуу»!`,
        en: `${nEn} received a Free Pass for Too-Ashuu!`,
        kg: `${nKg} «Төө-Ашуудан бекер өтүү» картасын алды!`,
      }, 'gold')
      sfx('ui.success')
      updateGame(next)
      return
    }

    if (eff.type === 'jail') {
      const players = next.players.map(p => (p.id === playerId ? { ...p, pos: 7, jailTurns: 2 } : p))
      next = appendLog({ ...next, players, canRollAgain: false, doublesCount: 0 }, card.icon, {
        ru: `${nRu}: ${card.title.ru} -> Перевал Төө-Ашуу!`,
        en: `${nEn}: ${card.title.en} -> Too-Ashuu Pass!`,
        kg: `${nKg}: ${card.title.kg} -> Төө-Ашуу ашуусу!`,
      }, 'bad')
      sfx('ui.error')
      updateGame(next)
      return
    }

    if (eff.type === 'from_all') {
      let gained = 0
      const players = next.players.map(p => {
        if (p.bankrupt || p.id === playerId) return p
        const take = Math.min(p.money, eff.amount)
        gained += take
        return { ...p, money: p.money - take }
      }).map(p => (p.id === playerId ? { ...p, money: p.money + gained } : p))
      next = appendLog({ ...next, players }, card.icon, {
        ru: `${nRu}: ${card.title.ru} (+${gained} с от соперников!)`,
        en: `${nEn}: ${card.title.en} (+${gained} сом from rivals!)`,
        kg: `${nKg}: ${card.title.kg} (атаандаштардан +${gained} с!)`,
      }, 'gold')
      flashBanner(`+${gained.toLocaleString('ru-RU')} ${ui.currency} 🏹`, 'gold')
      sfx('ui.success')
      updateGame(checkVictory(next))
      return
    }

    if (eff.type === 'to_all') {
      const others = next.players.filter(p => !p.bankrupt && p.id !== playerId)
      const total = others.length * eff.amount
      const players = next.players.map(p => {
        if (p.bankrupt || p.id === playerId) return p
        return { ...p, money: p.money + eff.amount }
      })
      next = appendLog({ ...next, players }, card.icon, {
        ru: `${nRu} угостил всех на тое (-${total} с)!`,
        en: `${nEn} hosted a feast for everyone (-${total} сом)!`,
        kg: `${nKg} баарын тойдо сыйлады (-${total} с)!`,
      }, 'info')
      next = chargePlayer(next, playerId, total, null, card.title)
      updateGame(next)
      return
    }

    if (eff.type === 'repairs') {
      let yurts = 0
      let hotels = 0
      for (const tid of Object.keys(next.ownership)) {
        const own = next.ownership[Number(tid)]
        if (own.ownerId === playerId) {
          if (own.level === 5) hotels++
          else yurts += own.level
        }
      }
      const bill = yurts * eff.perYurt + hotels * eff.perHotel
      next = appendLog(next, card.icon, {
        ru: `${nRu}: ремонт (${yurts} юрт, ${hotels} отелей) -> -${bill} с`,
        en: `${nEn}: repairs (${yurts} yurts, ${hotels} hotels) -> -${bill} сом`,
        kg: `${nKg}: оңдоо (${yurts} боз үй, ${hotels} отель) -> -${bill} с`,
      }, bill > 0 ? 'bad' : 'info')
      next = chargePlayer(next, playerId, bill, null, card.title)
      updateGame(next)
      return
    }

    if (eff.type === 'move') {
      const curPos = player.pos
      const forwardSteps = (eff.target - curPos + BOARD_TILES.length) % BOARD_TILES.length || BOARD_TILES.length
      next = appendLog(next, card.icon, {
        ru: `${nRu}: ${card.title.ru}!`,
        en: `${nEn}: ${card.title.en}!`,
        kg: `${nKg}: ${card.title.kg}!`,
      }, 'info')
      updateGame(next)
      animateMoveSteps(next, playerId, forwardSteps, next.dice[0] + next.dice[1], Boolean(eff.collectStart))
      return
    }

    if (eff.type === 'move_rel') {
      next = appendLog(next, card.icon, {
        ru: `${nRu}: ${card.title.ru}!`,
        en: `${nEn}: ${card.title.en}!`,
        kg: `${nKg}: ${card.title.kg}!`,
      }, 'bad')
      updateGame(next)
      animateMoveSteps(next, playerId, eff.steps, next.dice[0] + next.dice[1], false)
    }
  }, [animateMoveSteps, flashBanner, ui.currency, updateGame])

  // ─── БРОСОК 3D-КОСТЕЙ ─────────────────────────────────────────────────────
  const handleRoll = useCallback(() => {
    const st = gameRef.current
    if (rolling || moving || st.winnerId !== null || st.activeCard || st.pendingDebt || st.auction || st.awaitingBuyTileId !== null) return
    if (st.hasRolled && !st.canRollAgain) return

    const playerId = st.currentPlayerIdx
    const player = st.players[playerId]
    if (!player || player.bankrupt) return

    // Генерируем результат сразу, чтобы 3D-кубы физически кувыркнулись и приземлились ТОЧНО на выпавшую грань!
    const d1 = 1 + Math.floor(Math.random() * 6)
    const d2 = 1 + Math.floor(Math.random() * 6)
    const isDouble = d1 === d2
    const sum = d1 + d2

    const pace = SPEED_PRESETS[speedRef.current]
    setRolling(true)
    setRollSeq(s => s + 1)
    updateGame({ ...st, dice: [d1, d2] })
    sfx('fb.plant')

    // Звук упругого удара костей о бархатную арену при первом отскоке
    schedule(() => sfx('sprint.key'), Math.round(pace.diceMs * 0.66))

    schedule(() => {
      setRolling(false)
      let cur = gameRef.current
      const nRu = getPlayerDisplayName(player, 'ru')
      const nEn = getPlayerDisplayName(player, 'en')
      const nKg = getPlayerDisplayName(player, 'kg')

      if (player.jailTurns > 0) {
        if (isDouble) {
          const players = cur.players.map(p => (p.id === playerId ? { ...p, jailTurns: 0 } : p))
          cur = appendLog(
            { ...cur, players, dice: [d1, d2], hasRolled: true, canRollAgain: false, doublesCount: 0 },
            '🎲',
            {
              ru: `${nRu} выкинул ДУБЛЬ ${d1}+${d2} и вырвался с Перевала Төө-Ашуу!`,
              en: `${nEn} rolled DOUBLES ${d1}+${d2} and escaped Too-Ashuu Pass!`,
              kg: `${nKg} ДУБЛЬ ${d1}+${d2} таштап Төө-Ашуудан чыкты!`,
            },
            'good'
          )
          updateGame(cur)
          animateMoveSteps(cur, playerId, sum, sum, true)
        } else {
          const left = player.jailTurns - 1
          const players = cur.players.map(p => (p.id === playerId ? { ...p, jailTurns: left } : p))
          cur = appendLog(
            { ...cur, players, dice: [d1, d2], hasRolled: true, canRollAgain: false },
            '🚧',
            {
              ru: `${nRu} выбросил ${d1}+${d2} (не дубль). ${left === 0 ? 'Дорога расчищена — следующий ход свободен!' : `На перевале остался ${left} ход.`}`,
              en: `${nEn} rolled ${d1}+${d2} (no doubles). ${left === 0 ? 'Road cleared — free next turn!' : `${left} turn left on the pass.`}`,
              kg: `${nKg} ${d1}+${d2} таштады (дубль эмес). ${left === 0 ? 'Жол ачылды — кийинки жүрүш эркин!' : `Ашууда ${left} жүрүш калды.`}`,
            },
            'info'
          )
          updateGame(cur)
        }
        return
      }

      const nextDoubles = isDouble ? cur.doublesCount + 1 : 0
      if (nextDoubles >= 3) {
        const players = cur.players.map(p => (p.id === playerId ? { ...p, pos: 7, jailTurns: 2 } : p))
        cur = appendLog(
          { ...cur, players, dice: [d1, d2], hasRolled: true, canRollAgain: false, doublesCount: 0 },
          '❄️',
          {
            ru: `${nRu} выбросил 3 дубля подряд (${d1}+${d2}) — превышение скорости, затор на Төө-Ашуу!`,
            en: `${nEn} rolled 3 doubles in a row (${d1}+${d2}) — sent to Too-Ashuu Pass!`,
            kg: `${nKg} катары менен 3 дубль таштады (${d1}+${d2}) — Төө-Ашуудагы тыгынга түштү!`,
          },
          'bad'
        )
        sfx('ui.error')
        updateGame(cur)
        return
      }

      cur = appendLog(
        {
          ...cur,
          dice: [d1, d2],
          hasRolled: true,
          canRollAgain: isDouble,
          doublesCount: nextDoubles,
        },
        '🎲',
        {
          ru: `${nRu} выбросил ${d1} + ${d2} = ${sum}${isDouble ? ' (ДУБЛЬ!)' : ''}`,
          en: `${nEn} rolled ${d1} + ${d2} = ${sum}${isDouble ? ' (DOUBLES!)' : ''}`,
          kg: `${nKg} ${d1} + ${d2} = ${sum}${isDouble ? ' (ДУБЛЬ!)' : ''} таштады`,
        },
        isDouble ? 'gold' : 'info'
      )
      updateGame(cur)
      animateMoveSteps(cur, playerId, sum, sum, true)
    }, pace.diceMs)
  }, [animateMoveSteps, moving, rolling, schedule, updateGame])

  // ─── ОПЛАТА ВЫЕЗДА С ПЕРЕВАЛА / ПРОПУСК ───────────────────────────────────
  const handlePayJail = useCallback(() => {
    const st = gameRef.current
    const pid = st.currentPlayerIdx
    const pl = st.players[pid]
    if (!pl || pl.jailTurns <= 0 || pl.money < JAIL_BAIL) return
    const players = st.players.map(p => (p.id === pid ? { ...p, money: p.money - JAIL_BAIL, jailTurns: 0 } : p))
    const next = appendLog(
      { ...st, players, jailooPot: st.jailooPot + JAIL_BAIL },
      '🚜',
      {
        ru: `${getPlayerDisplayName(pl, 'ru')} оплатил снегоочиститель (${JAIL_BAIL} с) и выехал с Төө-Ашуу!`,
        en: `${getPlayerDisplayName(pl, 'en')} paid ${JAIL_BAIL} сом for a snowplow and left Too-Ashuu!`,
        kg: `${getPlayerDisplayName(pl, 'kg')} жол ачкычка ${JAIL_BAIL} сом төлөп Төө-Ашуудан чыкты!`,
      },
      'good'
    )
    sfx('ui.click')
    updateGame(next)
  }, [updateGame])

  const handleUseFreePass = useCallback(() => {
    const st = gameRef.current
    const pid = st.currentPlayerIdx
    const pl = st.players[pid]
    if (!pl || pl.jailTurns <= 0 || pl.freePasses <= 0) return
    const players = st.players.map(p => (p.id === pid ? { ...p, freePasses: p.freePasses - 1, jailTurns: 0 } : p))
    const next = appendLog(
      { ...st, players },
      '🪪',
      {
        ru: `${getPlayerDisplayName(pl, 'ru')} использовал пропуск «Свободный перевал»!`,
        en: `${getPlayerDisplayName(pl, 'en')} used a Free Pass card!`,
        kg: `${getPlayerDisplayName(pl, 'kg')} «Эркин ашуу» өткөрмөсүн колдонду!`,
      },
      'gold'
    )
    sfx('ui.success')
    updateGame(next)
  }, [updateGame])

  // ─── ПОКУПКА И АУКЦИОН ────────────────────────────────────────────────────
  const handleBuyProperty = useCallback(() => {
    const st = gameRef.current
    const tid = st.awaitingBuyTileId
    if (tid === null) return
    const tile = BOARD_TILES[tid]
    const pid = st.currentPlayerIdx
    const pl = st.players[pid]
    if (!tile || !tile.price || !pl || pl.money < tile.price) return

    const players = st.players.map(p => (p.id === pid ? { ...p, money: p.money - tile.price! } : p))
    const ownership = { ...st.ownership, [tid]: { ownerId: pid, level: 0, mortgaged: false } }
    const monoNow = ownsFullGroup(ownership, pid, tile.group)
    const next = appendLog(
      { ...st, players, ownership, awaitingBuyTileId: null },
      monoNow ? '👑' : '🏷️',
      {
        ru: `${getPlayerDisplayName(pl, 'ru')} купил «${tile.name.ru}» за ${tile.price.toLocaleString('ru-RU')} с!${monoNow ? ' СОБРАНА МОНОПОЛИЯ!' : ''}`,
        en: `${getPlayerDisplayName(pl, 'en')} bought ${tile.name.en} for ${tile.price.toLocaleString('en-US')} сом!${monoNow ? ' MONOPOLY COMPLETE!' : ''}`,
        kg: `${getPlayerDisplayName(pl, 'kg')} «${tile.name.kg}» ${tile.price.toLocaleString('ru-RU')} сомго сатып алды!${monoNow ? ' МОНОПОЛИЯ ЧОГУЛДУ!' : ''}`,
      },
      monoNow ? 'gold' : 'good'
    )
    flashBanner(monoNow ? `👑 ${ui.monopolyBadge}!` : `-${tile.price.toLocaleString('ru-RU')} ${ui.currency} 🏷️`, monoNow ? 'gold' : 'good')
    sfx(monoNow ? 'fb.level' : 'ws.found')
    updateGame(checkVictory(next))
  }, [flashBanner, ui.currency, ui.monopolyBadge, updateGame])

  const startAuction = useCallback(() => {
    const st = gameRef.current
    const tid = st.awaitingBuyTileId
    if (tid === null) return
    const tile = BOARD_TILES[tid]
    const aliveIds = st.players.filter(p => !p.bankrupt).map(p => p.id)
    if (aliveIds.length < 2 || !tile?.price) {
      updateGame({ ...st, awaitingBuyTileId: null })
      return
    }
    const startBid = Math.max(100, Math.floor((tile.price * 0.45) / 50) * 50)
    const next = appendLog(
      {
        ...st,
        awaitingBuyTileId: null,
        auction: {
          tileId: tid,
          currentBid: startBid,
          highestBidderId: null,
          activeIds: aliveIds,
          turnCursor: 0,
        },
      },
      '🔨',
      {
        ru: `Начался аукцион за «${tile.name.ru}»! Стартовая цена: ${startBid} с.`,
        en: `Auction started for ${tile.name.en}! Opening bid: ${startBid} сом.`,
        kg: `«${tile.name.kg}» үчүн аукцион башталды! Баштапкы баа: ${startBid} с.`,
      },
      'gold'
    )
    sfx('ui.click')
    updateGame(next)
  }, [updateGame])

  const finishAuction = useCallback((st: MonopolyState, winnerId: number | null, price: number, tileId: number) => {
    const tile = BOARD_TILES[tileId]
    if (winnerId === null) {
      const next = appendLog({ ...st, auction: null }, '🔨', {
        ru: `Аукцион за «${tile.name.ru}» завершён без ставок.`,
        en: `Auction for ${tile.name.en} ended with no bids.`,
        kg: `«${tile.name.kg}» аукциону коюмсуз аяктады.`,
      }, 'info')
      updateGame(next)
      return
    }
    const winner = st.players[winnerId]
    const players = st.players.map(p => (p.id === winnerId ? { ...p, money: p.money - price } : p))
    const ownership = { ...st.ownership, [tileId]: { ownerId: winnerId, level: 0, mortgaged: false } }
    const next = appendLog(
      { ...st, players, ownership, auction: null },
      '🔨',
      {
        ru: `${getPlayerDisplayName(winner, 'ru')} выиграл аукцион за «${tile.name.ru}» за ${price.toLocaleString('ru-RU')} с!`,
        en: `${getPlayerDisplayName(winner, 'en')} won ${tile.name.en} at auction for ${price.toLocaleString('en-US')} сом!`,
        kg: `${getPlayerDisplayName(winner, 'kg')} «${tile.name.kg}» аукционун ${price.toLocaleString('ru-RU')} сомго утуп алды!`,
      },
      'gold'
    )
    sfx('fb.level')
    updateGame(checkVictory(next))
  }, [updateGame])

  const handleAuctionBid = useCallback((increment: number) => {
    const st = gameRef.current
    const auc = st.auction
    if (!auc) return
    const bidderId = auc.activeIds[auc.turnCursor]
    const bidder = st.players[bidderId]
    const nextBid = auc.highestBidderId === null ? auc.currentBid : auc.currentBid + increment
    if (!bidder || bidder.money < nextBid) return

    const nextCursor = (auc.turnCursor + 1) % auc.activeIds.length
    sfx('ui.click')
    if (auc.activeIds.length === 1) {
      finishAuction(st, bidderId, nextBid, auc.tileId)
      return
    }
    updateGame({
      ...st,
      auction: {
        ...auc,
        currentBid: nextBid,
        highestBidderId: bidderId,
        turnCursor: nextCursor,
      },
    })
  }, [finishAuction, updateGame])

  const handleAuctionPass = useCallback(() => {
    const st = gameRef.current
    const auc = st.auction
    if (!auc) return
    const remaining = auc.activeIds.filter((_, idx) => idx !== auc.turnCursor)
    if (remaining.length === 0) {
      finishAuction(st, auc.highestBidderId, auc.currentBid, auc.tileId)
      return
    }
    if (remaining.length === 1 && auc.highestBidderId === remaining[0]) {
      finishAuction(st, auc.highestBidderId, auc.currentBid, auc.tileId)
      return
    }
    const nextCursor = auc.turnCursor % remaining.length
    updateGame({
      ...st,
      auction: { ...auc, activeIds: remaining, turnCursor: nextCursor },
    })
  }, [finishAuction, updateGame])

  // ─── ПЕРЕДАЧА ХОДА И ОПЛАТА ДОЛГА ─────────────────────────────────────────
  const handleEndTurn = useCallback(() => {
    const st = gameRef.current
    if (rolling || moving || st.winnerId !== null || st.activeCard || st.pendingDebt || st.auction || st.awaitingBuyTileId !== null) return
    if (!st.hasRolled) return
    const { nextIdx, wrapped } = getNextAlivePlayerIdx(st.players, st.currentPlayerIdx)
    updateGame({
      ...st,
      currentPlayerIdx: nextIdx,
      round: wrapped ? st.round + 1 : st.round,
      hasRolled: false,
      canRollAgain: false,
      doublesCount: 0,
    })
    sfx('ui.click')
  }, [moving, rolling, updateGame])

  const handlePayDebt = useCallback(() => {
    const st = gameRef.current
    const debt = st.pendingDebt
    if (!debt) return
    const debtor = st.players[debt.debtorId]
    if (!debtor || debtor.money < debt.amount) return
    const players = st.players.map(p => {
      if (p.id === debt.debtorId) return { ...p, money: p.money - debt.amount }
      if (debt.creditorId !== null && p.id === debt.creditorId) return { ...p, money: p.money + debt.amount }
      return p
    })
    const jailooPot = debt.creditorId === null ? st.jailooPot + debt.amount : st.jailooPot
    const next = appendLog(
      { ...st, players, jailooPot, pendingDebt: null },
      '✅',
      {
        ru: `${getPlayerDisplayName(debtor, 'ru')} погасил долг ${debt.amount.toLocaleString('ru-RU')} с!`,
        en: `${getPlayerDisplayName(debtor, 'en')} paid the debt of ${debt.amount.toLocaleString('en-US')} сом!`,
        kg: `${getPlayerDisplayName(debtor, 'kg')} ${debt.amount.toLocaleString('ru-RU')} сом карызын төлөдү!`,
      },
      'good'
    )
    sfx('ui.success')
    updateGame(checkVictory(next))
  }, [updateGame])

  const handleDeclareBankrupt = useCallback(() => {
    const st = gameRef.current
    const debt = st.pendingDebt
    if (!debt) return
    const next = declareBankruptcy(st, debt.debtorId, debt.creditorId)
    sfx('ui.error')
    updateGame(next)
  }, [updateGame])

  // Spacebar shortcut to roll 3D dice or end turn
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (guideOpen) {
        if (e.key === 'Escape') setGuideOpen(false)
        return
      }
      if (phase !== 'playing' || e.code !== 'Space') return
      const st = gameRef.current
      const cur = st.players[st.currentPlayerIdx]
      if (!cur || cur.isBot || cur.bankrupt || st.winnerId !== null) return
      if (st.activeCard || st.pendingDebt || st.auction || st.awaitingBuyTileId !== null) return
      e.preventDefault()
      if (!st.hasRolled || st.canRollAgain) handleRoll()
      else handleEndTurn()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [guideOpen, handleEndTurn, handleRoll, phase])

  // ─── АВТОМАТИЧЕСКИЙ ИНТЕЛЛЕКТ ИИ-БОТОВ (СПОКОЙНЫЙ ЧИТАЕМЫЙ ТЕМП) ─────────
  useEffect(() => {
    if (phase !== 'playing' || rolling || moving || game.winnerId !== null) return
    const pace = SPEED_PRESETS[speedRef.current]

    if (game.auction) {
      const bidderId = game.auction.activeIds[game.auction.turnCursor]
      const bidder = game.players[bidderId]
      if (bidder && bidder.isBot) {
        const id = schedule(() => {
          const st = gameRef.current
          if (!st.auction) return
          const auc = st.auction
          const maxBid = botMaxAuctionBid(st, bidderId, auc.tileId)
          const needed = auc.highestBidderId === null ? auc.currentBid : auc.currentBid + 100
          if (needed <= maxBid && bidder.money >= needed) handleAuctionBid(100)
          else handleAuctionPass()
        }, Math.round(pace.botDecideMs * 0.75))
        return () => window.clearTimeout(id)
      }
      return
    }

    if (game.pendingDebt) {
      const debtor = game.players[game.pendingDebt.debtorId]
      if (debtor && debtor.isBot) {
        const id = schedule(() => {
          const st = gameRef.current
          if (!st.pendingDebt) return
          const debt = st.pendingDebt
          const liquidated = liquidateForBot(st, debt.debtorId, debt.amount)
          if (liquidated.players[debt.debtorId].money >= debt.amount) {
            updateGame(liquidated)
            schedule(() => handlePayDebt(), 350)
          } else {
            updateGame(declareBankruptcy(liquidated, debt.debtorId, debt.creditorId))
          }
        }, pace.botDecideMs)
        return () => window.clearTimeout(id)
      }
      return
    }

    const curPlayer = game.players[game.currentPlayerIdx]
    if (!curPlayer || curPlayer.bankrupt || !curPlayer.isBot) return

    if (game.activeCard) {
      const id = schedule(() => applyActiveCard(), pace.botCardReadMs)
      return () => window.clearTimeout(id)
    }

    if (game.awaitingBuyTileId !== null) {
      const tid = game.awaitingBuyTileId
      const id = schedule(() => {
        const st = gameRef.current
        if (st.awaitingBuyTileId !== tid) return
        if (botShouldBuy(st, curPlayer.id, tid)) handleBuyProperty()
        else startAuction()
      }, pace.botDecideMs)
      return () => window.clearTimeout(id)
    }

    if (!game.hasRolled && curPlayer.jailTurns > 0) {
      const id = schedule(() => {
        const st = gameRef.current
        const p = st.players[curPlayer.id]
        if (!p || p.jailTurns <= 0) return
        if (p.freePasses > 0) handleUseFreePass()
        else if (p.money >= 2200) handlePayJail()
        else handleRoll()
      }, pace.botStartDelay)
      return () => window.clearTimeout(id)
    }

    if (!game.hasRolled || game.canRollAgain) {
      const id = schedule(() => handleRoll(), pace.botStartDelay)
      return () => window.clearTimeout(id)
    }

    const id = schedule(() => {
      const st = gameRef.current
      const built = runBotBuilding(st, curPlayer.id)
      updateGame(built)
      if (built.winnerId === null) {
        schedule(() => handleEndTurn(), Math.round(pace.botEndDelay * 0.65))
      }
    }, pace.botEndDelay)
    return () => window.clearTimeout(id)
  }, [
    applyActiveCard, game, handleAuctionBid, handleAuctionPass, handleBuyProperty,
    handleEndTurn, handlePayDebt, handlePayJail, handleRoll, handleUseFreePass,
    moving, phase, rolling, schedule, speed, startAuction, updateGame,
  ])

  const currentPlayer = game.players[game.currentPlayerIdx] || game.players[0]
  const isHumanTurn = phase === 'playing' && currentPlayer && !currentPlayer.isBot && !currentPlayer.bankrupt && game.winnerId === null
  const selectedTile: TileDef = BOARD_TILES[selectedTileId] || BOARD_TILES[0]
  const selectedOwn = game.ownership[selectedTile.id]

  const currentPlayerOwnedTiles = useMemo(
    () => BOARD_TILES.filter(t => game.ownership[t.id]?.ownerId === currentPlayer?.id),
    [currentPlayer?.id, game.ownership]
  )

  const activeBuyTile = game.awaitingBuyTileId !== null ? BOARD_TILES[game.awaitingBuyTileId] : null
  const activeAuctionTile = game.auction ? BOARD_TILES[game.auction.tileId] : null
  const activeAuctionBidder = game.auction ? game.players[game.auction.activeIds[game.auction.turnCursor]] : null

  const aliveHumansCount = useMemo(
    () => game.players.filter(p => !p.bankrupt && !p.isBot).length,
    [game.players]
  )

  const handleWebGLFailed = useCallback(() => {
    setViewMode('2d')
  }, [])

  // Кристально понятная текстовая подсказка текущего шага (что делать прямо сейчас)
  const liveStepHint = useMemo(() => {
    if (!currentPlayer) return ''
    if (game.activeCard) return ui.stepCard
    if (game.auction) return ui.stepAuction
    if (game.pendingDebt) return ui.stepDebt
    if (rolling) return ui.stepRolling
    if (moving && moveProgress) {
      const tName = BOARD_TILES[moveProgress.tileId]?.shortName[mLang] || ''
      return `🏃 ${ui.stepCounterLabel(moveProgress.cur, moveProgress.total)} · ${tName}`
    }
    if (moving) return ui.stepMoving
    if (currentPlayer.isBot) return ui.stepBot(pName(currentPlayer))
    if (activeBuyTile) return ui.stepBuy
    if (!game.hasRolled) return ui.stepRoll
    if (game.canRollAgain) return ui.stepRollAgain
    return ui.stepEnd
  }, [activeBuyTile, currentPlayer, game.activeCard, game.auction, game.canRollAgain, game.hasRolled, game.pendingDebt, mLang, moveProgress, moving, pName, rolling, ui])

  const hasDecisionModal = Boolean(
    game.activeCard || (game.auction && activeAuctionTile) || game.pendingDebt || (activeBuyTile && isHumanTurn)
  )

  // Общий блок интерактивных карточек (Шанс/Казна, Аукцион, Долг, Покупка) для 3D и 2D
  const decisionCardNode = game.activeCard ? (
    <div
      data-testid="monopoly-event-card"
      className="w-full max-w-md p-4 rounded-2xl bg-slate-950/95 border-2 border-amber-400/85 text-center space-y-2.5 shadow-2xl"
    >
      <div className="text-3xl">{game.activeCard.icon}</div>
      <div className="font-display font-black text-base text-amber-300">
        {game.activeCard.title[mLang]}
      </div>
      <p className="text-xs sm:text-sm text-slate-200">{game.activeCard.desc[mLang]}</p>
      {isHumanTurn && (
        <button
          type="button"
          onClick={applyActiveCard}
          className="px-6 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow"
        >
          OK
        </button>
      )}
    </div>
  ) : game.auction && activeAuctionTile ? (
    <div
      data-testid="monopoly-auction-panel"
      className="w-full max-w-md p-4 rounded-2xl bg-slate-950/95 border-2 border-fuchsia-400/85 text-center space-y-2.5 shadow-2xl"
    >
      <div className="text-xs font-bold uppercase tracking-wider text-fuchsia-300 flex items-center justify-center gap-1.5">
        <Gavel size={14} /> {ui.auctionTitle}
      </div>
      <div className="font-display font-black text-base text-white">
        {activeAuctionTile.icon} {activeAuctionTile.name[mLang]}
      </div>
      <div className="text-xs text-slate-300">
        {ui.auctionHighest}{' '}
        <b className="text-amber-300 font-mono text-sm">
          {game.auction.currentBid.toLocaleString('ru-RU')} {ui.currency}
        </b>{' '}
        {game.auction.highestBidderId !== null
          ? `(${game.players[game.auction.highestBidderId].emoji} ${pName(game.players[game.auction.highestBidderId])})`
          : `(${ui.auctionNoBids})`}
      </div>
      {activeAuctionBidder && (
        <div
          data-a11y-swatch="1"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black text-slate-950"
          style={{ backgroundColor: activeAuctionBidder.colorHex }}
        >
          {activeAuctionBidder.emoji} {pName(activeAuctionBidder)}
        </div>
      )}
      {activeAuctionBidder && !activeAuctionBidder.isBot && (
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {[100, 300].map(inc => {
            const bidAmt = game.auction!.highestBidderId === null
              ? game.auction!.currentBid
              : game.auction!.currentBid + inc
            return (
              <button
                key={inc}
                type="button"
                disabled={activeAuctionBidder.money < bidAmt}
                onClick={() => handleAuctionBid(inc)}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
              >
                {ui.btnBidPlus(bidAmt)}
              </button>
            )
          })}
          <button
            type="button"
            onClick={handleAuctionPass}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
          >
            {ui.btnPassAuction}
          </button>
        </div>
      )}
    </div>
  ) : game.pendingDebt ? (
    <div className="w-full max-w-md p-4 rounded-2xl bg-rose-950/95 border-2 border-rose-400/85 text-center space-y-2.5 shadow-2xl">
      <div className="text-xs font-bold text-rose-200 flex items-center justify-center gap-1.5">
        <ShieldAlert size={15} /> {game.pendingDebt.reason[mLang]}
      </div>
      <p className="text-xs text-white font-semibold">
        {ui.needFundsWarning(game.pendingDebt.amount)}
      </p>
      {!game.players[game.pendingDebt.debtorId]?.isBot && (
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={game.players[game.pendingDebt.debtorId].money < game.pendingDebt.amount}
            onClick={handlePayDebt}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
          >
            {ui.btnPayDebt(game.pendingDebt.amount)}
          </button>
          <button
            type="button"
            onClick={handleDeclareBankrupt}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
          >
            {ui.btnDeclareBankrupt}
          </button>
        </div>
      )}
    </div>
  ) : activeBuyTile && isHumanTurn ? (
    <div
      data-testid="monopoly-buy-card"
      className="w-full max-w-md p-4 rounded-2xl bg-slate-950/95 border-2 border-amber-400/80 text-center space-y-2.5 shadow-2xl"
    >
      <div className="flex items-center justify-center gap-2">
        <span className="text-2xl">{activeBuyTile.icon}</span>
        <div className="text-left">
          <div className="font-display font-black text-base text-white">{activeBuyTile.name[mLang]}</div>
          <div className="text-[11px] text-amber-300 font-semibold">{getRegionLabel(activeBuyTile, mLang)}</div>
        </div>
      </div>
      <p className="text-xs text-slate-300">{activeBuyTile.fact[mLang]}</p>
      <div className="flex flex-wrap justify-center gap-2 pt-1">
        <button
          type="button"
          disabled={currentPlayer.money < (activeBuyTile.price || 0)}
          onClick={handleBuyProperty}
          data-testid="monopoly-buy-btn"
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs sm:text-sm font-extrabold shadow"
        >
          {ui.btnBuy(activeBuyTile.price || 0)}
        </button>
        <button
          type="button"
          onClick={startAuction}
          data-testid="monopoly-auction-btn"
          className="px-4 py-2 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1"
        >
          <Gavel size={14} /> {ui.btnAuction}
        </button>
      </div>
    </div>
  ) : null

  const victoryOverlayNode = game.winnerId !== null ? (
    <div
      data-testid="monopoly-win-modal"
      className="absolute inset-0 z-30 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-[#08201e] border-2 border-amber-400 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
        <div className="text-5xl">{game.players[game.winnerId].emoji}</div>
        <div>
          <div className="text-xs font-mono font-bold text-amber-300 uppercase tracking-widest flex items-center justify-center gap-1">
            <Crown size={14} /> {ui.winTitle}
          </div>
          <h3 className="text-2xl font-display font-black text-white mt-1">
            {pName(game.players[game.winnerId])}
          </h3>
          <p className="text-xs text-emerald-100/80 mt-1">
            {game.winReason === 'target'
              ? ui.winReasonTarget(game.targetWorth)
              : ui.winReasonBankrupt}
          </p>
        </div>
        <div className="p-3 rounded-2xl bg-slate-950/85 border border-amber-400/30">
          <div className="text-[11px] text-slate-400">{ui.netWorthLabel}</div>
          <div className="text-xl font-black font-mono text-emerald-400">
            {calcNetWorth(game.players[game.winnerId], game.ownership).toLocaleString('ru-RU')} {ui.currency}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 justify-center">
          <button
            type="button"
            onClick={startMatch}
            className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold flex items-center gap-1.5"
          >
            <Sparkles size={15} /> {ui.btnPlayAgain}
          </button>
          <button
            type="button"
            onClick={() => setPhase('lobby')}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold"
          >
            {ui.btnBackLobby}
          </button>
        </div>
      </div>
    </div>
  ) : null

  return (
    <div
      ref={rootRef}
      data-no-translate="1"
      className={`${isFull ? 'fixed inset-0 z-50 overflow-y-auto p-2.5 sm:p-4' : 'max-w-7xl mx-auto pb-8'} bg-[#061817] text-slate-100 rounded-2xl sm:rounded-3xl border border-amber-400/35 p-2.5 sm:p-4 space-y-3 shadow-2xl`}
    >
      {/* TOP BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#08201e] border border-amber-400/25 rounded-2xl px-3.5 py-2.5 shadow-lg">
        <div className="flex items-center gap-2.5">
          {!isFull && (
            <Link to="/games" className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-amber-400/20 text-amber-200 transition" title={ui.backToGames}>
              <ArrowLeft size={16} />
            </Link>
          )}
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 via-amber-500 to-yellow-300 flex items-center justify-center shadow-lg shadow-amber-500/25 text-xl border border-amber-200/50">
            🏔️
          </div>
          <div>
            <h1 className="font-display font-black text-base sm:text-lg tracking-tight text-amber-50 leading-tight flex items-center gap-2">
              {ui.title}
              <span className="hidden sm:inline-flex text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-300">
                SILK ROAD 3D
              </span>
            </h1>
            <div className="text-[11px] text-emerald-200/75 line-clamp-1">{ui.subtitle}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-950/90 border border-amber-400/25 text-[11px] font-extrabold">
            {(['ru', 'kg', 'en'] as const).map(code => (
              <button
                key={code}
                type="button"
                data-testid={`monopoly-lang-${code}`}
                onClick={() => setLang(code)}
                className={`px-2 py-1 rounded-lg uppercase transition ${
                  mLang === code
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
          {phase === 'playing' && (
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-950/90 border border-emerald-500/35 text-[11px] font-bold">
              <span className="hidden md:inline px-1.5 text-emerald-300/80">{ui.speedLabel}</span>
              {([
                { id: 'slow' as GameSpeed, label: ui.speedSlow },
                { id: 'normal' as GameSpeed, label: ui.speedNormal },
                { id: 'fast' as GameSpeed, label: ui.speedFast },
              ]).map(sp => (
                <button
                  key={sp.id}
                  type="button"
                  data-testid={`monopoly-speed-${sp.id}`}
                  onClick={() => setSpeed(sp.id)}
                  className={`px-2 py-1 rounded-lg transition whitespace-nowrap ${
                    speed === sp.id
                      ? 'bg-emerald-500 text-slate-950 font-extrabold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>
          )}
          {phase === 'playing' && (
            <span className="text-xs font-extrabold px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-300/40 text-amber-200">
              {ui.turnCounter(game.round)}
            </span>
          )}
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            data-testid="monopoly-guide-btn"
            className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-xs font-extrabold flex items-center gap-1.5 transition"
          >
            <BookOpen size={14} /> {ui.btnGuide}
          </button>
          {phase === 'playing' && (
            <button
              type="button"
              onClick={() => { clearAllTimers(); setPhase('lobby') }}
              className="px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-400/25 text-amber-100 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <RotateCcw size={13} /> {ui.btnRestart}
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-400/25 text-amber-100"
            title={isFull ? ui.fullscreenExit : ui.fullscreenEnter}
          >
            {isFull ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      {/* ==================== LOBBY SCREEN ==================== */}
      {phase === 'lobby' ? (
        <div
          data-testid="monopoly-lobby"
          className="relative overflow-hidden max-w-3xl mx-auto bg-[#08201e] border-2 border-amber-400/40 rounded-3xl p-5 sm:p-7 space-y-5 shadow-2xl"
        >
          <KyrgyzArenaBackdrop />
          <div className="relative z-10 text-center space-y-2">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/40 text-2xl">
              🦅 🏔️ ⛺ 🌆
            </div>
            <h2 className="font-display font-black text-2xl sm:text-3xl text-amber-50">{ui.lobbyTitle}</h2>
            <p className="text-xs sm:text-sm text-emerald-100/75">{ui.lobbySubtitle}</p>
          </div>

          <div className="relative z-10 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">{ui.modeLabel}</div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {([
                { id: 'quick' as GameMode, title: ui.modeQuick, desc: ui.modeQuickDesc },
                { id: 'classic' as GameMode, title: ui.modeClassic, desc: ui.modeClassicDesc },
              ]).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`p-3.5 rounded-2xl border-2 text-left transition ${
                    mode === m.id
                      ? 'bg-amber-400/15 border-amber-400 text-white shadow-lg shadow-amber-500/15'
                      : 'bg-slate-950/70 border-slate-700/80 text-slate-300 hover:border-amber-400/40'
                  }`}
                >
                  <div className="font-bold text-sm">{m.title}</div>
                  <div className="text-xs text-slate-300/80 mt-1">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="relative z-10 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Users size={14} /> {ui.playersLabel}
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {configs.map((cfg, idx) => {
                const tok = PLAYER_TOKENS[idx]
                return (
                  <div
                    key={cfg.tokenId}
                    className={`p-3 rounded-2xl border flex flex-col gap-2.5 transition ${
                      cfg.role === 'off'
                        ? 'bg-slate-950/40 border-slate-800/60 opacity-55'
                        : 'bg-slate-950/85 border-amber-400/25'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        data-a11y-swatch="1"
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 shadow-md border border-white/30"
                        style={{ backgroundColor: tok.colorHex }}
                      >
                        {tok.emoji}
                      </span>
                      <input
                        value={cfg.name}
                        disabled={cfg.role === 'off'}
                        onChange={e => {
                          const v = e.target.value
                          setConfigs(prev => prev.map((c, i) => (i === idx ? { ...c, name: v } : c)))
                        }}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-xs font-bold">
                      {(['human', 'bot', 'off'] as const).map(role => {
                        const disabledOff = role === 'off' && idx < 2
                        return (
                          <button
                            key={role}
                            type="button"
                            disabled={disabledOff}
                            onClick={() => setConfigs(prev => prev.map((c, i) => (i === idx ? { ...c, role } : c)))}
                            className={`py-1.5 rounded-lg border transition disabled:opacity-30 ${
                              cfg.role === role
                                ? role === 'human'
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                  : role === 'bot'
                                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                                  : 'bg-slate-700 text-white border-slate-500'
                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-600'
                            }`}
                          >
                            {role === 'human' ? ui.roleHuman : role === 'bot' ? ui.roleBot : ui.roleOff}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="relative z-10 flex justify-center pt-2">
            <button
              type="button"
              onClick={startMatch}
              data-testid="monopoly-start-btn"
              className="px-9 py-3.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-display font-black text-base shadow-xl shadow-amber-500/25 flex items-center gap-2 transition active:scale-95"
            >
              <Play size={18} /> {ui.btnStartGame}
            </button>
          </div>
        </div>
      ) : (
        /* ==================== MAIN BOARD & SIDEBAR ==================== */
        <div className="space-y-3">
          {/* UNMISTAKABLE ACTIVE PLAYER TURN BANNER + TURN ORDER + 3D/2D & CAMERA CONTROLS */}
          <div
            data-testid="monopoly-turn-banner"
            className="rounded-2xl border-2 p-3 sm:p-3.5 shadow-xl transition-all duration-300"
            style={{
              borderColor: currentPlayer.colorHex,
              background: `linear-gradient(105deg, ${currentPlayer.colorHex}2e 0%, #08201e 48%, #071918 100%)`,
              boxShadow: `0 10px 30px ${currentPlayer.colorHex}26`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Left: Giant Active Player Identity + Exact Step Instruction */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <span
                    className="absolute -inset-1 rounded-2xl opacity-55 animate-ping pointer-events-none"
                    style={{ backgroundColor: currentPlayer.colorHex }}
                  />
                  <span
                    data-a11y-swatch="1"
                    className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center text-2xl sm:text-3xl shadow-xl border-2 border-white"
                    style={{ backgroundColor: currentPlayer.colorHex }}
                  >
                    {currentPlayer.emoji}
                  </span>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      data-a11y-swatch="1"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-sm"
                      style={{ backgroundColor: currentPlayer.colorHex }}
                    >
                      ▶ {ui.nowTurnPrefix}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-black uppercase tracking-wide border ${
                        currentPlayer.isBot
                          ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                          : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      }`}
                    >
                      {currentPlayer.isBot
                        ? ui.botTurnBadge
                        : aliveHumansCount > 1
                        ? `${ui.humanTurnBadge} · ${ui.yourTurnBadge}`
                        : ui.yourTurnBadge}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span
                      data-testid="monopoly-active-player-name"
                      className="font-display font-black text-lg sm:text-xl text-white leading-tight truncate"
                    >
                      {pName(currentPlayer)}
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-300">
                      {currentPlayer.money.toLocaleString('ru-RU')} {ui.currency}
                    </span>
                    <span className="text-[11px] text-amber-200/85 truncate">
                      📍 {BOARD_TILES[currentPlayer.pos]?.name[mLang]}
                    </span>
                  </div>

                  <div
                    data-testid="monopoly-step-hint"
                    className="text-xs sm:text-sm font-bold text-amber-200 leading-snug"
                  >
                    {liveStepHint}
                  </div>
                </div>
              </div>

              {/* Right: 3D/2D Mode Toggle + 3D Camera Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-950/90 border border-amber-400/35 text-xs font-extrabold shadow">
                  <button
                    type="button"
                    data-testid="monopoly-view-3d"
                    onClick={() => setViewMode('3d')}
                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition ${
                      viewMode === '3d'
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Box size={14} /> {ui.view3d}
                  </button>
                  <button
                    type="button"
                    data-testid="monopoly-view-2d"
                    onClick={() => setViewMode('2d')}
                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition ${
                      viewMode === '2d'
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Grid2X2 size={14} /> {ui.view2d}
                  </button>
                </div>

                {viewMode === '3d' && (
                  <div className="inline-flex items-center p-1 rounded-xl bg-slate-950/90 border border-emerald-500/35 text-[11px] font-bold">
                    <span className="px-1.5 text-emerald-300/80 hidden sm:inline-flex items-center">
                      <Camera size={13} />
                    </span>
                    {([
                      { id: 'iso' as CameraPreset, label: ui.camIso },
                      { id: 'follow' as CameraPreset, label: ui.camFollow },
                      { id: 'top' as CameraPreset, label: ui.camTop },
                    ]).map(cam => (
                      <button
                        key={cam.id}
                        type="button"
                        data-testid={`monopoly-cam-${cam.id}`}
                        onClick={() => setCameraPreset(cam.id)}
                        style={{
                          backgroundColor: cameraPreset === cam.id ? '#10b981' : 'transparent',
                          color: cameraPreset === cam.id ? '#020617' : '#e2e8f0',
                        }}
                        className={`px-2.5 py-1 rounded-lg ${
                          cameraPreset === cam.id ? 'font-extrabold' : 'hover:text-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Compact Turn-Order Strip: instantly shows WHO is playing and WHO is next! */}
            <div className="mt-2.5 pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-emerald-200/70 font-bold mr-1">{ui.playersOrderLabel}</span>
              {game.players.map((pl, idx) => {
                const isAct = pl.id === currentPlayer.id && !pl.bankrupt && game.winnerId === null
                return (
                  <div key={pl.id} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span className="text-slate-500 font-bold">→</span>}
                    <span
                      data-a11y-swatch={isAct ? '1' : undefined}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-extrabold border transition-transform ${
                        pl.bankrupt
                          ? 'line-through opacity-45'
                          : isAct
                          ? 'shadow-md scale-105'
                          : 'opacity-75'
                      }`}
                      style={{
                        backgroundColor: pl.bankrupt
                          ? 'rgba(2, 6, 23, 0.55)'
                          : isAct
                          ? pl.colorHex
                          : 'rgba(2, 6, 23, 0.78)',
                        color: pl.bankrupt ? '#64748b' : isAct ? '#020617' : '#cbd5e1',
                        borderColor: isAct ? '#ffffff' : 'rgba(51, 65, 85, 0.8)',
                        boxShadow: isAct ? `0 0 14px ${pl.colorHex}66` : 'none',
                      }}
                    >
                      <span>{pl.emoji}</span>
                      <span className="max-w-[95px] truncate">{pName(pl)}</span>
                      {isAct && <span className="w-2 h-2 rounded-full bg-slate-950 animate-pulse" />}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="grid xl:grid-cols-12 gap-3 items-start">
            {/* LEFT / MAIN: TRUE 3D THREE.JS WORLD (DEFAULT) OR UPGRADED 2D SILK ROAD BOARD */}
            <div className="xl:col-span-8">
              {viewMode === '3d' ? (
                <div
                  data-testid="monopoly-3d-stage"
                  className="relative w-full h-[520px] sm:h-[645px] rounded-2xl sm:rounded-3xl border-2 border-amber-400/55 bg-[#051414] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden"
                >
                  <MonopolyBoard3D
                    key={matchId}
                    game={game}
                    lang={mLang}
                    currency={ui.currency}
                    selectedTileId={selectedTileId}
                    rollSeq={rollSeq}
                    rolling={rolling}
                    cameraPreset={cameraPreset}
                    stepMs={SPEED_PRESETS[speed].stepMs}
                    diceDurationMs={SPEED_PRESETS[speed].diceMs}
                    zoomCmd={zoomCmd}
                    resetViewSeq={resetViewSeq}
                    onSelectTile={setSelectedTileId}
                    onHoverTile={setHoveredTileId}
                    onWebGLFailed={handleWebGLFailed}
                  />

                  {/* Top-left HUD: Jailoo Jackpot */}
                  <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
                    <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-amber-300/50 text-xs font-bold text-amber-200 flex items-center gap-1.5 shadow-lg">
                      ⛺ {ui.jailooPotLabel}: <b className="font-mono text-white">{game.jailooPot.toLocaleString('ru-RU')} {ui.currency}</b>
                    </div>
                  </div>

                  {/* Top-right HUD: 3D orbit hint + Zoom & Reset Camera buttons */}
                  <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1.5">
                    <div className="pointer-events-none hidden md:flex px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-emerald-400/30 text-[11px] font-semibold text-emerald-100/90 shadow">
                      {ui.drag3dHint}
                    </div>
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/80 backdrop-blur-md border border-amber-400/30 shadow-lg">
                      <button
                        type="button"
                        onClick={() => setZoomCmd(z => ({ seq: z.seq + 1, delta: -2.6 }))}
                        className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-amber-200 transition"
                        title="+"
                      >
                        <ZoomIn size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomCmd(z => ({ seq: z.seq + 1, delta: 2.6 }))}
                        className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-amber-200 transition"
                        title="−"
                      >
                        <ZoomOut size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetViewSeq(s => s + 1)}
                        className="px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-[11px] font-bold text-emerald-200 flex items-center gap-1 transition"
                        title={ui.camReset}
                      >
                        <RotateCcw size={12} /> {ui.camReset}
                      </button>
                    </div>
                  </div>

                  {/* Interactive Hover Preview Chip over 3D Board */}
                  {hoveredTileId !== null && !hasDecisionModal && !turnToast && game.winnerId === null && (() => {
                    const ht = BOARD_TILES[hoveredTileId]
                    if (!ht) return null
                    const hOwn = game.ownership[ht.id]
                    const hOwner = hOwn ? game.players[hOwn.ownerId] : null
                    return (
                      <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-15 px-3.5 py-1.5 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-cyan-400/55 shadow-xl flex items-center gap-2 text-xs whitespace-nowrap">
                        {ht.group && (
                          <span data-a11y-swatch="1" className={`w-2.5 h-2.5 rounded-full shrink-0 ${GROUP_META[ht.group].bg}`} />
                        )}
                        <span className="text-base leading-none">{ht.icon}</span>
                        <span className="font-extrabold text-white">{ht.name[mLang]}</span>
                        <span className="text-slate-400">·</span>
                        {hOwn && hOwner ? (
                          <span className="font-bold text-emerald-300">
                            {hOwner.emoji} {pName(hOwner)} · {calcRent(ht, game.ownership, 7)} {ui.currency}
                          </span>
                        ) : ht.price ? (
                          <span className="font-mono font-bold text-amber-300">
                            {ht.price.toLocaleString('ru-RU')} {ui.currency}
                          </span>
                        ) : (
                          <span className="text-emerald-200/80">{getRegionLabel(ht, mLang)}</span>
                        )}
                      </div>
                    )
                  })()}

                  {/* Live Step Counter Pill while token hops tile-by-tile! */}
                  {moving && moveProgress && !hasDecisionModal && game.winnerId === null && (
                    <div
                      data-testid="monopoly-step-pill"
                      data-a11y-swatch="1"
                      style={{ backgroundColor: currentPlayer.colorHex }}
                      className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full border-2 border-white text-slate-950 font-display font-black text-xs sm:text-sm shadow-2xl flex items-center gap-2 whitespace-nowrap"
                    >
                      <span>{currentPlayer.emoji}</span>
                      <span>{ui.stepCounterLabel(moveProgress.cur, moveProgress.total)}</span>
                      <span className="opacity-70">·</span>
                      <span>{BOARD_TILES[moveProgress.tileId]?.icon} {BOARD_TILES[moveProgress.tileId]?.shortName[mLang]}</span>
                    </div>
                  )}

                  {/* Turn-Change Spotlight Toast */}
                  {turnToast && !hasDecisionModal && game.winnerId === null && (
                    <div
                      key={turnToast.id}
                      data-testid="monopoly-turn-toast"
                      data-a11y-swatch="1"
                      className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 px-5 py-2 rounded-2xl font-display font-black text-sm sm:text-base text-slate-950 shadow-2xl border-2 border-white flex items-center gap-2 animate-bounce"
                      style={{ backgroundColor: turnToast.colorHex }}
                    >
                      <span className="text-xl">{turnToast.emoji}</span>
                      <span>{ui.nextTurnToast(turnToast.name)}</span>
                    </div>
                  )}

                  {/* Floating money / bonus pop-up */}
                  {floating && (
                    <div
                      key={floating.id}
                      className={`pointer-events-none absolute top-28 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full font-display font-black text-sm sm:text-base shadow-xl border animate-bounce ${
                        floating.tone === 'gold'
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : floating.tone === 'good'
                          ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                          : 'bg-rose-500 text-white border-rose-300'
                      }`}
                    >
                      {floating.text}
                    </div>
                  )}

                  {/* Center Decision Overlay (ONLY appears when Buy / Chance / Auction / Debt is open!) */}
                  {hasDecisionModal && game.winnerId === null && (
                    <div className="absolute inset-0 z-20 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
                      {decisionCardNode}
                    </div>
                  )}

                  {/* Bottom Floating Action Dock */}
                  {game.winnerId === null && (
                    <div className="absolute inset-x-3 bottom-3 z-10 flex flex-col gap-2 pointer-events-none">
                      {/* Jail options strip when stuck on Too-Ashuu Pass */}
                      {isHumanTurn && !hasDecisionModal && !game.hasRolled && currentPlayer.jailTurns > 0 && (
                        <div className="pointer-events-auto mx-auto max-w-lg w-full p-2.5 rounded-2xl bg-rose-950/90 backdrop-blur-md border border-rose-400/55 text-center space-y-1.5 shadow-xl">
                          <div className="text-xs font-bold text-rose-100">{ui.jailNotice(currentPlayer.jailTurns)}</div>
                          <div className="flex flex-wrap justify-center gap-2">
                            {currentPlayer.freePasses > 0 && (
                              <button
                                type="button"
                                onClick={handleUseFreePass}
                                className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold"
                              >
                                {ui.btnUsePass}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={currentPlayer.money < JAIL_BAIL}
                              onClick={handlePayJail}
                              className="px-3 py-1.5 rounded-xl bg-cyan-500 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
                            >
                              {ui.btnPayJail}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl bg-slate-950/85 backdrop-blur-md border border-amber-400/40 shadow-2xl">
                        {/* Left: Dice Sum Pill + Latest Event Log */}
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#08201e] border border-amber-400/40 font-mono font-black text-xs sm:text-sm text-amber-200">
                            <span>🎲</span>
                            <span>{game.dice[0]} + {game.dice[1]} = {game.dice[0] + game.dice[1]}</span>
                            {game.hasRolled && game.dice[0] === game.dice[1] && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px]">
                                {ui.doubleBadge}
                              </span>
                            )}
                          </div>
                          {game.logs[0] && (
                            <div className="min-w-0 text-[11px] sm:text-xs text-amber-50/90 flex items-center gap-1.5 truncate">
                              <span className="shrink-0">{game.logs[0].icon}</span>
                              <span className="truncate">{game.logs[0].text[mLang]}</span>
                            </div>
                          )}
                        </div>

                        {/* Right: Primary Roll / End Turn Button (Accented with Active Player!) */}
                        {!hasDecisionModal && (
                          isHumanTurn ? (
                            (rolling || moving) ? (
                              <div className="shrink-0 px-4 py-2.5 rounded-xl bg-slate-900/95 border border-amber-400/50 text-amber-200 font-display font-bold text-xs sm:text-sm flex items-center gap-2">
                                <span className="text-base">{currentPlayer.emoji}</span>
                                <span>
                                  {moving && moveProgress
                                    ? `🏃 ${ui.stepCounterLabel(moveProgress.cur, moveProgress.total)}…`
                                    : ui.stepRolling}
                                </span>
                              </div>
                            ) : (!game.hasRolled || game.canRollAgain) ? (
                              <button
                                type="button"
                                onClick={handleRoll}
                                data-testid="monopoly-roll-btn"
                                className="shrink-0 px-5 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-display font-black text-xs sm:text-sm shadow-xl flex items-center gap-2 transition active:scale-95 ring-2 ring-white/80"
                              >
                                <span className="text-base">{currentPlayer.emoji}</span>
                                <Dices size={17} />
                                {currentPlayer.jailTurns > 0 && !game.hasRolled
                                  ? ui.btnRollJail
                                  : game.canRollAgain
                                  ? ui.btnRollAgain
                                  : ui.btnRoll}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={handleEndTurn}
                                data-testid="monopoly-end-turn-btn"
                                className="shrink-0 px-5 sm:px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-black text-xs sm:text-sm shadow-xl flex items-center gap-2 transition active:scale-95 ring-2 ring-white/70"
                              >
                                <span className="text-base">{currentPlayer.emoji}</span>
                                <Check size={17} /> {ui.btnEndTurn}
                              </button>
                            )
                          ) : (
                            <div
                              data-a11y-swatch="1"
                              className="shrink-0 px-4 py-2 rounded-xl text-xs font-black text-slate-950 flex items-center gap-1.5 animate-pulse shadow"
                              style={{ backgroundColor: currentPlayer.colorHex }}
                            >
                              <span>{currentPlayer.emoji}</span>
                              <span>{ui.botThinking(pName(currentPlayer))}</span>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {victoryOverlayNode}
                </div>
              ) : (
                <div
                  data-testid="monopoly-board"
                  className="w-full max-w-[660px] mx-auto aspect-square grid grid-cols-8 grid-rows-8 gap-1 sm:gap-1.5 bg-[#071a19] p-1.5 sm:p-2 rounded-2xl sm:rounded-3xl border-2 border-amber-400/55 shadow-[0_20px_60px_rgba(0,0,0,0.65)] relative"
                >
                  {/* 28 PERIMETER TILES */}
                  {BOARD_TILES.map(tile => {
                    const { row, col } = getTileGridCoords(tile.id)
                    const own = game.ownership[tile.id]
                    const owner = own ? game.players[own.ownerId] : null
                    const playersHere = game.players.filter(p => !p.bankrupt && p.pos === tile.id)
                    const isSelected = selectedTileId === tile.id
                    const isCurrentPos = currentPlayer && !currentPlayer.bankrupt && currentPlayer.pos === tile.id
                    const grp = tile.group ? GROUP_META[tile.group] : null

                    return (
                      <button
                        key={tile.id}
                        type="button"
                        data-mono-tile="1"
                        onClick={() => setSelectedTileId(tile.id)}
                        style={{
                          gridRowStart: row + 1,
                          gridColumnStart: col + 1,
                          borderColor: isCurrentPos ? currentPlayer.colorHex : '',
                          boxShadow: isCurrentPos
                            ? `0 0 0 2px ${currentPlayer.colorHex}, 0 0 18px ${currentPlayer.colorHex}80`
                            : '',
                        }}
                        className={`relative rounded-lg sm:rounded-xl border flex flex-col justify-between overflow-visible text-left transition-all p-0.5 sm:p-1 ${
                          isCurrentPos
                            ? 'z-20 scale-[1.03]'
                            : isSelected
                            ? 'ring-2 ring-amber-300 border-amber-300 z-10 scale-[1.02] shadow-lg shadow-amber-400/25'
                            : 'border-emerald-800/70 hover:border-amber-400/50'
                        } ${
                          tile.kind === 'start'
                            ? 'bg-gradient-to-br from-emerald-800 via-teal-900 to-slate-950'
                            : tile.kind === 'jailoo'
                            ? 'bg-gradient-to-br from-amber-800/95 via-yellow-950 to-slate-950'
                            : tile.kind === 'gotojail'
                            ? 'bg-gradient-to-br from-sky-900 via-blue-950 to-slate-950'
                            : tile.kind === 'jail'
                            ? 'bg-gradient-to-br from-rose-900 via-rose-950 to-slate-950'
                            : own?.mortgaged
                            ? 'bg-slate-950/75 opacity-65'
                            : 'bg-[#0b2321]'
                        }`}
                      >
                        {/* Glossy Region Color Header + Yurt/Hotel Markers */}
                        {grp && (
                          <div
                            data-a11y-swatch="1"
                            className={`w-full h-2.5 sm:h-3 rounded-t-sm ${grp.bg} flex items-center justify-center gap-0.5 px-0.5 shadow-inner border-b border-black/25`}
                          >
                            {own && own.level > 0 && own.level < 5 && (
                              <span className="text-[7px] sm:text-[9px] leading-none tracking-tighter drop-shadow">
                                {'⛺'.repeat(own.level)}
                              </span>
                            )}
                            {own && own.level === 5 && (
                              <span className="text-[8px] sm:text-[10px] leading-none drop-shadow">🏨</span>
                            )}
                          </div>
                        )}

                        {/* Center Icon + Short Tile Title */}
                        <div className="flex-1 flex flex-col items-center justify-center text-center px-0.5 min-h-0">
                          <span className="text-xs sm:text-base leading-none drop-shadow">{tile.icon}</span>
                          <span className="text-[8px] sm:text-[10px] font-extrabold text-amber-50 leading-tight line-clamp-2 mt-0.5">
                            {tile.shortName[mLang]}
                          </span>
                        </div>

                        {/* Footer: Owner Badge or Gold Price */}
                        <div className="w-full flex items-center justify-center">
                          {own && owner ? (
                            <span
                              data-a11y-swatch="1"
                              className="w-full text-center text-[7px] sm:text-[9px] font-black text-slate-950 rounded px-0.5 truncate leading-tight shadow-sm"
                              style={{ backgroundColor: owner.colorHex }}
                            >
                              {own.mortgaged ? ui.mortgagedBadge : `${owner.emoji} ${calcRent(tile, game.ownership, 7)}`}
                            </span>
                          ) : tile.price ? (
                            <span className="text-[8px] sm:text-[9px] font-mono font-bold text-amber-300 leading-none">
                              {tile.price} {ui.currency}
                            </span>
                          ) : tile.kind === 'jailoo' ? (
                            <span className="text-[7px] sm:text-[9px] font-mono font-black text-amber-200 leading-none">
                              +{game.jailooPot}
                            </span>
                          ) : null}
                        </div>

                        {/* Player Tokens Standing Here (Active player gets pulsing halo + floating "▼ ХОДИТ" badge!) */}
                        {playersHere.length > 0 && (
                          <div className="absolute inset-0 flex items-center justify-center flex-wrap gap-0.5 pointer-events-none p-0.5">
                            {playersHere.map(pl => {
                              const isAct = pl.id === currentPlayer.id && game.winnerId === null
                              return (
                                <span
                                  key={pl.id}
                                  data-testid={isAct ? 'monopoly-2d-active-token' : undefined}
                                  className={`relative inline-flex items-center justify-center ${isAct ? 'z-30' : 'z-10'}`}
                                >
                                  {isAct && (
                                    <>
                                      <span
                                        className="absolute -inset-1.5 rounded-full animate-ping opacity-75"
                                        style={{ backgroundColor: pl.colorHex }}
                                      />
                                      <span
                                        data-a11y-swatch="1"
                                        className="absolute -top-4 sm:-top-5 left-1/2 -translate-x-1/2 px-1 py-0.5 rounded text-[7px] sm:text-[8px] font-black uppercase whitespace-nowrap text-slate-950 border border-white shadow-md leading-none"
                                        style={{ backgroundColor: pl.colorHex }}
                                      >
                                        ▼ {ui.turnHintShort}
                                      </span>
                                    </>
                                  )}
                                  <span
                                    data-a11y-swatch="1"
                                    title={pName(pl)}
                                    className={`relative w-5 h-5 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[11px] sm:text-sm shadow-[0_4px_10px_rgba(0,0,0,0.6)] border-2 border-white transition-transform duration-150 ${
                                      isAct
                                        ? moving
                                          ? 'scale-125 -translate-y-1 ring-2 ring-white'
                                          : 'scale-115 ring-2 ring-white'
                                        : 'scale-90 opacity-85'
                                    }`}
                                    style={{ backgroundColor: pl.colorHex }}
                                  >
                                    {pl.emoji}
                                  </span>
                                </span>
                              )
                            })}
                          </div>
                        )}
                      </button>
                    )
                  })}

                  {/* ==================== CENTER ARENA (6x6 SILK ROAD STAGE) ==================== */}
                  <div className="col-start-2 col-end-8 row-start-2 row-end-8 rounded-2xl bg-[#08201e] border border-amber-400/35 relative overflow-hidden flex flex-col items-center justify-between p-3 sm:p-4 shadow-inner">
                    <KyrgyzArenaBackdrop />

                    {/* Turn-Change Spotlight Toast in 2D mode */}
                    {turnToast && !hasDecisionModal && game.winnerId === null && (
                      <div
                        key={turnToast.id}
                        data-a11y-swatch="1"
                        className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-2xl font-display font-black text-xs sm:text-sm text-slate-950 shadow-2xl border-2 border-white flex items-center gap-1.5 animate-bounce whitespace-nowrap"
                        style={{ backgroundColor: turnToast.colorHex }}
                      >
                        <span>{turnToast.emoji}</span>
                        <span>{ui.nextTurnToast(turnToast.name)}</span>
                      </div>
                    )}

                    {/* Floating money / event pop-up */}
                    {floating && (
                      <div
                        key={floating.id}
                        className={`pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full font-display font-black text-sm sm:text-base shadow-xl border animate-bounce ${
                          floating.tone === 'gold'
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : floating.tone === 'good'
                            ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                            : 'bg-rose-500 text-white border-rose-300'
                        }`}
                      >
                        {floating.text}
                      </div>
                    )}

                    {/* Live Step Counter Pill in 2D */}
                    {moving && moveProgress && !hasDecisionModal && game.winnerId === null && (
                      <div
                        data-a11y-swatch="1"
                        style={{ backgroundColor: currentPlayer.colorHex }}
                        className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1 rounded-full border-2 border-white text-slate-950 font-display font-black text-xs shadow-xl flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span>{currentPlayer.emoji}</span>
                        <span>{ui.stepCounterLabel(moveProgress.cur, moveProgress.total)}</span>
                        <span>·</span>
                        <span>{BOARD_TILES[moveProgress.tileId]?.shortName[mLang]}</span>
                      </div>
                    )}

                    {/* Top status strip: High-contrast Active Turn Badge + Jailoo Jackpot */}
                    <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2">
                      <div
                        data-a11y-swatch="1"
                        className="flex items-center gap-2 px-3 py-1.5 rounded-xl shadow-lg border-2 border-white/80 text-slate-950 font-black"
                        style={{ backgroundColor: currentPlayer.colorHex }}
                      >
                        <span className="text-base leading-none">{currentPlayer.emoji}</span>
                        <span className="text-xs sm:text-sm leading-tight">
                          {currentPlayer.isBot ? ui.botThinking(pName(currentPlayer)) : ui.turnOf(pName(currentPlayer))}
                        </span>
                      </div>

                      <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-300/45 text-xs font-bold text-amber-200 flex items-center gap-1.5 shadow">
                        ⛺ {ui.jailooPotLabel}: <b className="font-mono text-white">{game.jailooPot.toLocaleString('ru-RU')} {ui.currency}</b>
                      </div>
                    </div>

                    {/* Decorative Silk Road Card Decks */}
                    <div className="hidden sm:flex pointer-events-none absolute left-4 top-16 z-0 -rotate-12 opacity-65">
                      <div className="w-16 h-22 rounded-xl bg-gradient-to-br from-rose-700 to-amber-700 border border-amber-300/60 shadow-lg p-1.5 flex flex-col items-center justify-center text-center">
                        <span className="text-lg">🎲</span>
                        <span className="text-[7px] font-black uppercase tracking-wider text-amber-100 leading-tight mt-0.5">
                          {BOARD_TILES[2].shortName[mLang]}
                        </span>
                      </div>
                    </div>
                    <div className="hidden sm:flex pointer-events-none absolute right-4 bottom-16 z-0 rotate-12 opacity-65">
                      <div className="w-16 h-22 rounded-xl bg-gradient-to-br from-teal-700 to-emerald-800 border border-amber-300/60 shadow-lg p-1.5 flex flex-col items-center justify-center text-center">
                        <span className="text-lg">🎁</span>
                        <span className="text-[7px] font-black uppercase tracking-wider text-amber-100 leading-tight mt-0.5">
                          {BOARD_TILES[16].shortName[mLang]}
                        </span>
                      </div>
                    </div>

                    {/* Middle Stage: 3D TUMBLING DICE + Action Card */}
                    <div className="relative z-10 w-full max-w-md flex flex-col items-center justify-center gap-2.5 my-auto">
                      <MonopolyDice3D
                        dice={game.dice}
                        rollSeq={rollSeq}
                        rolling={rolling}
                        isDouble={game.hasRolled && game.dice[0] === game.dice[1]}
                        doubleLabel={ui.doubleBadge}
                      />

                      {hasDecisionModal ? (
                        decisionCardNode
                      ) : isHumanTurn ? (
                        <div className="flex flex-col items-center gap-2.5 w-full">
                          {!game.hasRolled && currentPlayer.jailTurns > 0 && (
                            <div className="w-full p-3 rounded-2xl bg-rose-950/85 border border-rose-400/45 text-center space-y-2">
                              <div className="text-xs font-bold text-rose-200">{ui.jailNotice(currentPlayer.jailTurns)}</div>
                              <div className="flex flex-wrap justify-center gap-2">
                                {currentPlayer.freePasses > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleUseFreePass}
                                    className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold"
                                  >
                                    {ui.btnUsePass}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={currentPlayer.money < JAIL_BAIL}
                                  onClick={handlePayJail}
                                  className="px-3 py-1.5 rounded-xl bg-cyan-500 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
                                >
                                  {ui.btnPayJail}
                                </button>
                              </div>
                            </div>
                          )}

                          {(rolling || moving) ? (
                            <div className="px-5 py-2.5 rounded-2xl bg-slate-950/90 border border-amber-400/50 text-amber-200 font-display font-bold text-xs sm:text-sm flex items-center gap-2 shadow">
                              <span>{currentPlayer.emoji}</span>
                              <span>
                                {moving && moveProgress
                                  ? `🏃 ${ui.stepCounterLabel(moveProgress.cur, moveProgress.total)}…`
                                  : ui.stepRolling}
                              </span>
                            </div>
                          ) : (!game.hasRolled || game.canRollAgain) ? (
                            <button
                              type="button"
                              onClick={handleRoll}
                              data-testid="monopoly-roll-btn"
                              className="px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-display font-black text-sm sm:text-base shadow-xl shadow-amber-500/25 flex items-center gap-2 transition active:scale-95 ring-2 ring-white/70"
                            >
                              <span className="text-base">{currentPlayer.emoji}</span>
                              <Dices size={18} />
                              {currentPlayer.jailTurns > 0 && !game.hasRolled
                                ? ui.btnRollJail
                                : game.canRollAgain
                                ? ui.btnRollAgain
                                : ui.btnRoll}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleEndTurn}
                              data-testid="monopoly-end-turn-btn"
                              className="px-7 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-black text-sm sm:text-base shadow-lg flex items-center gap-2 transition active:scale-95 ring-2 ring-white/70"
                            >
                              <span className="text-base">{currentPlayer.emoji}</span>
                              <Check size={18} /> {ui.btnEndTurn}
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>

                    {/* Live bottom ticker */}
                    {game.logs[0] && (
                      <div className="relative z-10 w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-amber-400/25 text-[11px] sm:text-xs text-amber-50 flex items-center gap-2 truncate shadow">
                        <span className="shrink-0">{game.logs[0].icon}</span>
                        <span className="truncate">{game.logs[0].text[mLang]}</span>
                      </div>
                    )}

                    {victoryOverlayNode}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT SIDEBAR: PLAYERS + INSPECTOR / BUILDING + LIVE LOG */}
            <div className="xl:col-span-4 space-y-3">
              {/* PLAYER CARDS WITH UNMISTAKABLE ACTIVE RIBBON */}
              <div className="grid sm:grid-cols-2 xl:grid-cols-1 gap-2">
                {game.players.map(pl => {
                  const isTurn = pl.id === currentPlayer.id && !pl.bankrupt && game.winnerId === null
                  const worth = calcNetWorth(pl, game.ownership)
                  const ownedCount = Object.values(game.ownership).filter(o => o.ownerId === pl.id).length
                  const pct = game.mode === 'quick' ? Math.min(100, Math.round((worth / game.targetWorth) * 100)) : 0
                  return (
                    <div
                      key={pl.id}
                      data-active-turn={isTurn ? '1' : '0'}
                      style={{
                        borderColor: pl.bankrupt
                          ? 'rgba(30, 41, 59, 0.6)'
                          : isTurn
                          ? pl.colorHex
                          : 'rgba(6, 78, 59, 0.7)',
                        boxShadow: isTurn ? `0 6px 24px ${pl.colorHex}33` : 'none',
                      }}
                      className={`rounded-2xl border-2 overflow-hidden transition-transform ${
                        pl.bankrupt
                          ? 'bg-slate-950/50 opacity-45'
                          : isTurn
                          ? 'bg-[#0a2926] scale-[1.01]'
                          : 'bg-[#08201e]/75 opacity-75 hover:opacity-100'
                      }`}
                    >
                      {isTurn && (
                        <div
                          data-a11y-swatch="1"
                          className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-950 flex items-center justify-between"
                          style={{ backgroundColor: pl.colorHex }}
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-slate-950 animate-pulse" />
                            {ui.activeCardBadge}
                          </span>
                          <span>{pl.isBot ? ui.botTurnBadge : ui.yourTurnBadge}</span>
                        </div>
                      )}
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              data-a11y-swatch="1"
                              className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 shadow border-2 ${
                                isTurn ? 'border-white scale-105' : 'border-white/30'
                              }`}
                              style={{ backgroundColor: pl.colorHex }}
                            >
                              {pl.emoji}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-white truncate flex items-center gap-1.5">
                                {pName(pl)}
                                {pl.isBot && <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 text-cyan-300 font-mono border border-cyan-500/30">AI</span>}
                                {pl.bankrupt && <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-600 text-white">{ui.bankruptBadge}</span>}
                              </div>
                              <div className="text-[11px] text-emerald-200/75 flex items-center gap-2">
                                <span>{BOARD_TILES[pl.pos]?.shortName[mLang]}</span>
                                <span>· 🏠 {ownedCount}</span>
                                {pl.freePasses > 0 && <span className="text-amber-300">{ui.freePassBadge(pl.freePasses)}</span>}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono font-black text-sm text-emerald-300">
                              {pl.money.toLocaleString('ru-RU')} {ui.currency}
                            </div>
                            <div className="text-[10px] font-mono text-amber-200/75">
                              Σ {worth.toLocaleString('ru-RU')} {ui.currency}
                            </div>
                          </div>
                        </div>
                        {game.mode === 'quick' && !pl.bankrupt && (
                          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-950/80 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${pct}%`, backgroundColor: pl.colorHex }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

            {/* INSPECTOR & BUILDING / LOG TABS */}
            <div className="bg-[#08201e] border border-amber-400/25 rounded-2xl p-3.5 space-y-3 shadow-lg">
              <div className="grid grid-cols-2 gap-1.5 bg-slate-950/90 p-1 rounded-xl border border-emerald-900/70 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setSideTab('assets')}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
                    sideTab === 'assets' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Building2 size={13} /> {ui.assetsTitle}
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('log')}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
                    sideTab === 'log' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Trophy size={13} /> {ui.logTitle}
                </button>
              </div>

              {sideTab === 'assets' ? (
                <div className="space-y-3">
                  {/* SELECTED TILE INSPECTOR */}
                  <div className="p-3 rounded-xl bg-slate-950/85 border border-emerald-900/70 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-2xl">{selectedTile.icon}</span>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">{selectedTile.name[mLang]}</div>
                          <div className="text-[11px] text-amber-300/90">{getRegionLabel(selectedTile, mLang)}</div>
                        </div>
                      </div>
                      {selectedTile.group && (
                        <span data-a11y-swatch="1" className={`w-3.5 h-3.5 rounded-full shrink-0 mt-1 ${GROUP_META[selectedTile.group].bg}`} />
                      )}
                    </div>

                    <p className="text-[11px] text-slate-300/85 leading-relaxed">{selectedTile.fact[mLang]}</p>

                    {selectedTile.price && (
                      <div className="text-[11px] space-y-1 pt-1 border-t border-slate-800">
                        <div className="flex justify-between">
                          <span className="text-slate-400">{ui.ownerLabel}</span>
                          <span className="font-bold text-white">
                            {selectedOwn
                              ? `${game.players[selectedOwn.ownerId].emoji} ${pName(game.players[selectedOwn.ownerId])}`
                              : ui.ownerFree}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{ui.priceLabel}</span>
                          <span className="font-mono font-bold text-amber-300">{selectedTile.price} {ui.currency}</span>
                        </div>
                        {selectedTile.rents && (
                          <>
                            <div className="flex justify-between">
                              <span className="text-slate-400">{ui.rentBase} / {ui.rentMonopoly}</span>
                              <span className="font-mono text-slate-200">{selectedTile.rents[0]} / {selectedTile.rents[0] * 2} {ui.currency}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">{ui.rentYurt(1)} · {ui.rentHotel}</span>
                              <span className="font-mono text-emerald-300">{selectedTile.rents[1]} · {selectedTile.rents[5]} {ui.currency}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">{ui.houseCostLabel}</span>
                              <span className="font-mono text-cyan-300">{selectedTile.houseCost} {ui.currency}</span>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {isHumanTurn && selectedOwn && selectedOwn.ownerId === currentPlayer.id && selectedTile.price && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
                        {selectedTile.kind === 'property' && selectedTile.houseCost && (
                          canBuildOnTile(game, currentPlayer.id, selectedTile.id) ? (
                            <button
                              type="button"
                              onClick={() => { sfx('fb.level'); updateGame(buildOnTile(game, currentPlayer.id, selectedTile.id)) }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold"
                            >
                              {selectedOwn.level === 4
                                ? ui.btnBuildHotel(selectedTile.houseCost)
                                : ui.btnBuildYurt(selectedTile.houseCost)}
                            </button>
                          ) : !ownsFullGroup(game.ownership, currentPlayer.id, selectedTile.group) ? (
                            <span className="text-[10px] text-slate-400">{ui.needMonopolyHint}</span>
                          ) : null
                        )}
                        {canSellOnTile(game, currentPlayer.id, selectedTile.id) && selectedTile.houseCost && (
                          <button
                            type="button"
                            onClick={() => { sfx('ui.click'); updateGame(sellFromTile(game, currentPlayer.id, selectedTile.id)) }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold"
                          >
                            {ui.btnSellYurt(Math.floor(selectedTile.houseCost * 0.5))}
                          </button>
                        )}
                        {!selectedOwn.mortgaged && canMortgageTile(game, currentPlayer.id, selectedTile.id) && (
                          <button
                            type="button"
                            onClick={() => { sfx('ui.click'); updateGame(toggleMortgageTile(game, currentPlayer.id, selectedTile.id)) }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold"
                          >
                            {ui.btnMortgage(Math.floor(selectedTile.price * 0.5))}
                          </button>
                        )}
                        {selectedOwn.mortgaged && (
                          <button
                            type="button"
                            disabled={currentPlayer.money < Math.ceil(selectedTile.price * 0.55)}
                            onClick={() => { sfx('ui.success'); updateGame(toggleMortgageTile(game, currentPlayer.id, selectedTile.id)) }}
                            className="px-2.5 py-1.5 rounded-lg bg-cyan-500 disabled:opacity-40 text-slate-950 text-[11px] font-extrabold"
                          >
                            {ui.btnUnmortgage(Math.ceil(selectedTile.price * 0.55))}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* OWNED LIST FOR CURRENT PLAYER */}
                  <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
                    {currentPlayerOwnedTiles.length === 0 ? (
                      <div className="text-xs text-emerald-200/50 text-center py-4">{ui.noAssetsYet}</div>
                    ) : (
                      currentPlayerOwnedTiles.map(t => {
                        const own = game.ownership[t.id]
                        const mono = ownsFullGroup(game.ownership, currentPlayer.id, t.group)
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTileId(t.id)}
                            className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                              selectedTileId === t.id
                                ? 'bg-slate-900 border-amber-400/70'
                                : 'bg-slate-950/70 border-emerald-900/60 hover:border-amber-400/40'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {t.group ? (
                                <span data-a11y-swatch="1" className={`w-2.5 h-6 rounded-full shrink-0 ${GROUP_META[t.group].bg}`} />
                              ) : (
                                <span className="text-sm">{t.icon}</span>
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">{t.name[mLang]}</div>
                                <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                                  {mono && <span className="text-amber-300 font-bold">{ui.monopolyBadge}</span>}
                                  {own.mortgaged && <span className="text-rose-400 font-bold">{ui.mortgagedBadge}</span>}
                                  {own.level > 0 && own.level < 5 && <span>{'⛺'.repeat(own.level)}</span>}
                                  {own.level === 5 && <span>🏨</span>}
                                </div>
                              </div>
                            </div>
                            <span className="text-xs font-mono font-bold text-emerald-400 shrink-0">
                              {calcRent(t, game.ownership, 7)} {ui.currency}
                            </span>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>
              ) : (
                /* LIVE EVENT LOG */
                <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                  {game.logs.map(entry => (
                    <div
                      key={entry.id}
                      className={`p-2 rounded-xl border text-xs flex items-start gap-2 ${
                        entry.accent === 'gold'
                          ? 'bg-amber-500/15 border-amber-400/35 text-amber-100'
                          : entry.accent === 'good'
                          ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-100'
                          : entry.accent === 'bad'
                          ? 'bg-rose-500/15 border-rose-400/30 text-rose-100'
                          : 'bg-slate-950/75 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="shrink-0">{entry.icon}</span>
                      <span className="leading-snug">{entry.text[mLang]}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: GUIDE (100% RU / EN / KG) ==================== */}
      {guideOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="monopoly-guide-modal"
          onClick={() => setGuideOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto bg-[#08201e] border-2 border-amber-400/50 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-amber-400/25 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center text-lg">
                  🏔️
                </div>
                <div>
                  <h2 className="font-display font-black text-lg text-white">{ui.guide.title}</h2>
                  <p className="text-xs text-emerald-200/75">{ui.guide.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5">
              {ui.guide.sections.map((sec, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl bg-slate-950/80 border border-emerald-900/70 space-y-1">
                  <div className={`font-bold text-sm ${sec.colorCls}`}>{sec.heading}</div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{sec.body}</p>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold"
              >
                {ui.guide.btnGotIt}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
