import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, Building2, ChevronDown, ChevronUp, Coins, Compass,
  Cpu, Factory, FastForward, Globe2, Landmark, Pause, Play, Save, Scale,
  Sparkles, Trophy, Undo2, Wrench, X,
} from 'lucide-react'
import {
  advanceMonth,
  buildStructure,
  createNewGame,
  diplomacyAction,
  formatGameDate,
  launchBattle,
  loadSavedGame,
  previewPriceChange,
  recruitUnit,
  repayImfLoan,
  researchTech,
  resolveEvent,
  sandboxCheat,
  saveGame,
  setIdeology,
  takeImfLoan,
  toggleLaw,
  tradeResource,
  upgradeMinister,
} from './simEngine'
import {
  MilitaryUnitId,
  MinisterDept,
  MinisterTier,
  PolicyLevers,
  PresidentGameState,
  PriceImpactPreview,
  ResourceId,
} from './types'
import {
  BUILDINGS,
  IDEOLOGIES,
  LAWS,
  MILITARY_UNITS,
  MINISTER_META,
  MINISTER_TIER_COST,
  RESOURCE_META,
  TECHS,
  WORLD_COUNTRIES,
} from './worldData'
import { WorldMapSVG } from './WorldMapSVG'
import { LabLMSBar } from '../../labs3d/components/LabLMSBar'

type GameTab = 'map' | 'economy' | 'build' | 'politics' | 'world'

interface TourStep {
  tab: GameTab
  title: string
  body: string
  tip: string
}

const TOUR_STEPS: TourStep[] = [
  {
    tab: 'map',
    title: '1. Реальная карта мира и дипломатия',
    body: 'Кликайте по любой из 16 стран на карте (или нажмите «🏔️ Фокус ЦА» в правом верхнем углу карты, чтобы приблизить Кыргызстан и соседей). Справа можно заключить торговый договор, союз или объявить войну.',
    tip: 'Совет: начните с торгового договора с Казахстаном — это сразу даст стабильный доход в казну.',
  },
  {
    tab: 'economy',
    title: '2. Цены, налоги и «Что будет, если…»',
    body: 'Здесь 5 главных рычагов: Бензин, Свет, Интернет, НДС и Печатный станок. Подвигайте любой ползунок — справа сразу появится 4-шаговая цепочка последствий для хлеба, инфляции, ВВП и одобрения граждан.',
    tip: 'Если нужны тонкие настройки (бизнес-налог, пошлины, ставка ЦБ, кредиты МВФ) — нажмите «Показать профи-рычаги».',
  },
  {
    tab: 'build',
    title: '3. Стройка заводов и Мировая биржа',
    body: 'Сверху — ваши главные ресурсы (Еда, Энергия, Топливо, Золото) с быстрыми кнопками «Купить 10 / Продать 10». Ниже — строительство ГЭС, ферм, заводов и IT-парков для роста экономики.',
    tip: 'Постройте ГЭС или IT-парк, чтобы получать постоянный плюс к бюджету каждый месяц.',
  },
  {
    tab: 'politics',
    title: '4. Законы, Армия и Технологии',
    body: 'Принимайте законы в 1 клик (например, Цифровизация или Бесплатное образование), нанимайте армию и открывайте технологии (ИИ, БПЛА, Зелёная энергия).',
    tip: 'В Песочнице все технологии и юниты доступны сразу без ограничений.',
  },
  {
    tab: 'world',
    title: '5. Рейтинг мира и Панель Песочницы',
    body: 'Следите за местом своей страны в мировом рейтинге ВВП. Справа — панель Песочницы: можно добавить денег, ресурсов, списать долги или вызвать кризис для эксперимента.',
    tip: 'Если случайно обрушили экономику — жмите «↩️» (Отменить ход) в верхней панели!',
  },
  {
    tab: 'map',
    title: '6. Как делать ход? Всё просто!',
    body: 'Меняйте цены, стройте здания или подписывайте договоры, затем жмите синюю кнопку «+1 мес» (или «▶» для автохода) вверху. Каждый месяц экономика пересчитывается и случаются живые события.',
    tip: 'Удачного президентства! Экскурсию можно открыть снова в любой момент кнопкой «🧭 Экскурсия».',
  },
]

const CORE_RESOURCES: ResourceId[] = ['food', 'energy', 'fuel', 'gold']
const EXTRA_RESOURCES: ResourceId[] = ['metals', 'goods', 'electronics', 'weapons']
const CORE_BUILDING_IDS = new Set(['farm', 'power_plant', 'mine', 'factory', 'it_park'])
const CORE_UNIT_IDS: MilitaryUnitId[] = ['infantry', 'armor', 'aviation']

export default function PresidentSimGame() {
  const [started, setStarted] = useState(false)
  const [pickCountry, setPickCountry] = useState('kg')
  const [pickSandbox, setPickSandbox] = useState(true)
  const [pickPeaceful, setPickPeaceful] = useState(false)
  const savedOnDisk = useMemo(() => loadSavedGame(), [])

  const [game, setGame] = useState<PresidentGameState>(() => createNewGame('kg', true, false))
  const [draftLevers, setDraftLevers] = useState<PolicyLevers>(() => ({ ...game.levers }))
  const [undoStack, setUndoStack] = useState<PresidentGameState[]>([])
  const [preview, setPreview] = useState<PriceImpactPreview | null>(null)
  const [tab, setTab] = useState<GameTab>('map')
  const [selectedCountryId, setSelectedCountryId] = useState<string>('kz')
  const [autoPlay, setAutoPlay] = useState(false)
  const [saveToast, setSaveToast] = useState('')

  // Progressive disclosure toggles (keeps mechanics simple by default, deep on demand)
  const [showProLevers, setShowProLevers] = useState(false)
  const [showExtraDip, setShowExtraDip] = useState(false)
  const [showAllResources, setShowAllResources] = useState(false)
  const [showMinisters, setShowMinisters] = useState(false)

  // Interactive Guided Tour («Экскурсия»)
  const [tourStep, setTourStep] = useState<number | null>(null)

  const openTour = () => {
    setTourStep(0)
    setTab(TOUR_STEPS[0].tab)
  }

  const goTourStep = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= TOUR_STEPS.length) {
      setTourStep(null)
      return
    }
    setTourStep(nextIdx)
    setTab(TOUR_STEPS[nextIdx].tab)
  }

  const startNew = (withTour = false) => {
    const fresh = createNewGame(pickCountry, pickSandbox, pickPeaceful)
    setGame(fresh)
    setDraftLevers({ ...fresh.levers })
    setUndoStack([])
    setPreview(null)
    setSelectedCountryId(pickCountry === 'kz' ? 'kg' : 'kz')
    setTab('map')
    setStarted(true)
    if (withTour) {
      setTourStep(0)
    } else {
      setTourStep(null)
    }
  }

  const continueSaved = () => {
    if (!savedOnDisk) return
    setGame(savedOnDisk)
    setDraftLevers({ ...savedOnDisk.levers })
    setUndoStack([])
    setPreview(null)
    setTourStep(null)
    setStarted(true)
  }

  const pushNext = (next: PresidentGameState, recordUndo = false) => {
    if (recordUndo) setUndoStack((st) => [...st.slice(-19), game])
    setGame(next)
    setDraftLevers({ ...next.levers })
  }

  const doNextMonth = () => {
    setGame((prev) => {
      if (prev.pendingEvent || (prev.gameOverReason && !prev.sandboxMode)) return prev
      setUndoStack((st) => [...st.slice(-19), prev])
      const next = advanceMonth(prev, draftLevers)
      if (next.turn % 3 === 0) saveGame(next)
      return next
    })
  }

  useEffect(() => {
    if (!autoPlay || !started || game.pendingEvent || (game.gameOverReason && !game.sandboxMode)) return
    const id = window.setInterval(() => {
      doNextMonth()
    }, 1800)
    return () => window.clearInterval(id)
  }, [autoPlay, started, game.pendingEvent, game.gameOverReason, game.sandboxMode, draftLevers])

  const handleUndo = () => {
    if (undoStack.length === 0) return
    const prev = undoStack[undoStack.length - 1]
    setUndoStack((st) => st.slice(0, -1))
    setGame(prev)
    setDraftLevers({ ...prev.levers })
    setPreview(null)
  }

  const handleSave = () => {
    saveGame(game)
    setSaveToast('Сохранено!')
    window.setTimeout(() => setSaveToast(''), 1800)
  }

  const updateLever = (key: keyof PolicyLevers, val: number) => {
    const next = { ...draftLevers, [key]: val }
    setDraftLevers(next)
    setPreview(previewPriceChange(game, key, val))
  }

  const playerCountry = game.countries[game.playerCountryId]
  const selectedCountry =
    game.countries[selectedCountryId] ?? Object.values(game.countries).find((c) => c.id !== game.playerCountryId)!
  const activeWars = Object.values(game.countries).filter((c) => c.atWar)
  const rankedCountries = useMemo(
    () => Object.values(game.countries).filter((c) => !c.annexedByPlayer).sort((a, b) => b.gdp - a.gdp),
    [game.countries],
  )

  const visibleResources = showAllResources ? [...CORE_RESOURCES, ...EXTRA_RESOURCES] : CORE_RESOURCES
  const visibleBuildings = showAllResources
    ? BUILDINGS
    : BUILDINGS.filter((b) => CORE_BUILDING_IDS.has(b.id))

  // ========================================================
  // START SCREEN (Choose Country + Sandbox / Career)
  // ========================================================
  if (!started) {
    const pickedSeed = WORLD_COUNTRIES.find((c) => c.id === pickCountry) ?? WORLD_COUNTRIES[0]
    return (
      <div className="h-[100dvh] w-full bg-[#060d1a] text-white flex flex-col overflow-hidden">
        <header className="shrink-0 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2">
          <Link to="/games" className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600 text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
            <ArrowLeft size={14} /> <span className="hidden xs:inline sm:inline">Все игры</span><span className="sm:hidden">Игры</span>
          </Link>
          <div className="text-center">
            <h1 className="text-base sm:text-xl font-extrabold tracking-tight flex items-center justify-center gap-2">
              <Landmark size={19} className="text-amber-400" /> ЭС: Симулятор Президента
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">Реальная карта мира · Цены и налоги · Стройка · Дипломатия · Песочница</p>
          </div>
          <LabLMSBar
            labSlug="president-sim"
            labTitle="Симулятор Президента"
            scorePct={100}
            details={{ country: pickCountry, stage: 'lobby' }}
            theme="dark"
            compact
          />
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="p-4 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950/50 to-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase text-amber-400">Выбрано государство</div>
                <div className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
                  <span>{pickedSeed.flag}</span> {pickedSeed.name}
                  <span className="text-xs font-bold text-slate-400">({pickedSeed.capital})</span>
                </div>
                <div className="text-xs text-slate-300">{pickedSeed.specialty}</div>
                <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-lg bg-slate-800">💰 ВВП: ${pickedSeed.startGdp}B</span>
                  <span className="px-2 py-0.5 rounded-lg bg-slate-800">🏦 Казна: ${pickedSeed.startTreasury}M</span>
                  <span className="px-2 py-0.5 rounded-lg bg-slate-800">👥 Население: {pickedSeed.startPop}M</span>
                  <span className="px-2 py-0.5 rounded-lg bg-slate-800">⚔️ Армия: {pickedSeed.startArmy}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2 shrink-0">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    data-testid="start-mode-sandbox"
                    onClick={() => setPickSandbox(true)}
                    className={`flex-1 px-3 py-2 rounded-xl text-xs font-extrabold border ${
                      pickSandbox ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300' : 'bg-slate-800/80 border-slate-700 text-slate-400'
                    }`}
                  >
                    🏖️ Песочница
                  </button>
                  <button
                    type="button"
                    data-testid="start-mode-career"
                    onClick={() => setPickSandbox(false)}
                    className={`flex-1 px-3 py-2 rounded-xl text-xs font-extrabold border ${
                      !pickSandbox ? 'bg-amber-600/25 border-amber-500 text-amber-300' : 'bg-slate-800/80 border-slate-700 text-slate-400'
                    }`}
                  >
                    🏆 Карьера
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer px-1">
                  <input type="checkbox" checked={pickPeaceful} onChange={(e) => setPickPeaceful(e.target.checked)} className="accent-indigo-500 w-4 h-4" />
                  <span>🕊️ Мирный режим (без войн, только экономика)</span>
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="es4-start-btn"
                    onClick={() => startNew(false)}
                    className="flex-1 px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm shadow-lg"
                  >
                    Начать игру →
                  </button>
                  <button
                    type="button"
                    data-testid="es4-start-tour-btn"
                    onClick={() => startNew(true)}
                    className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5"
                  >
                    <Compass size={14} /> С экскурсией
                  </button>
                  {savedOnDisk && (
                    <button
                      type="button"
                      data-testid="es4-continue-btn"
                      onClick={continueSaved}
                      className="px-4 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-extrabold"
                    >
                      Продолжить ({formatGameDate(savedOnDisk.year, savedOnDisk.month)})
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase text-slate-400">Выберите страну (16 государств)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WORLD_COUNTRIES.map((c) => {
                  const active = pickCountry === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-testid={`pick-country-${c.id}`}
                      onClick={() => setPickCountry(c.id)}
                      className={`p-3 rounded-2xl border text-left transition space-y-1 ${
                        active
                          ? 'bg-indigo-950/70 border-amber-400 shadow-md'
                          : 'bg-slate-900/90 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-xs sm:text-sm truncate">{c.flag} {c.name}</span>
                        <span className="text-[10px] text-slate-400">${c.startGdp}B</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{c.capital} · {c.region}</div>
                      <div className="text-[10px] text-slate-500 truncate">⚔️ {c.startArmy} · 👥 {c.startPop}M</div>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const currentTour = tourStep !== null ? TOUR_STEPS[tourStep] : null

  // ========================================================
  // MAIN SIMPLIFIED FULL-VIEWPORT GAME HUD (5 CLEAN TABS)
  // ========================================================
  return (
    <div className="h-[100dvh] w-full bg-[#060d1a] text-white flex flex-col overflow-hidden">
      {/* Streamlined Top HUD */}
      <header className="shrink-0 px-2 sm:px-2.5 py-1.5 sm:py-2 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 z-30">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setAutoPlay(false)
              setStarted(false)
            }}
            className="px-2 py-1 sm:py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            <ArrowLeft size={13} /> Меню
          </button>
          <div className="text-xs sm:text-sm font-extrabold truncate flex items-center gap-1">
            <span>{playerCountry?.flag}</span>
            <span className="truncate">{playerCountry?.name}</span>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-800 text-[10px] text-amber-300 shrink-0">{formatGameDate(game.year, game.month)}</span>
          </div>
        </div>

        {/* 4 Clean Core KPIs */}
        <div data-testid="es4-hud-stats" className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[
            { lbl: 'Казна', val: `$${game.treasury.toFixed(0)}M`, sub: `${game.monthlyBalance >= 0 ? '+' : ''}${game.monthlyBalance.toFixed(0)}/м`, ok: game.monthlyBalance >= 0 },
            { lbl: 'ВВП', val: `$${game.gdp.toFixed(1)}B`, sub: `${game.gdpGrowth >= 0 ? '+' : ''}${game.gdpGrowth}%`, ok: game.gdpGrowth >= 1 },
            { lbl: 'Одобр.', val: `${game.approval}%`, sub: `Ст.${game.stability}%`, ok: game.approval >= 45 },
            { lbl: 'Инфл.', val: `${game.inflation}%`, sub: `${game.exchangeRate}с`, ok: game.inflation <= 9 },
          ].map((k) => (
            <div key={k.lbl} className="px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-slate-900 border border-slate-800 shrink-0">
              <div className="text-[8px] sm:text-[9px] text-slate-400 uppercase font-bold leading-none">{k.lbl}</div>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-[10px] sm:text-[11px] font-extrabold">{k.val}</span>
                <span className={`text-[8px] sm:text-[9px] font-bold ${k.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{k.sub}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Turn / Tour / Undo / Save */}
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          <LabLMSBar
            labSlug="president-sim"
            labTitle="Симулятор Президента"
            scorePct={Math.min(100, Math.max(60, Math.round((game.approval + game.stability) / 2)))}
            details={{
              country: playerCountry?.id || pickCountry,
              year: game.year,
              month: game.month,
              gdp: Number(game.gdp.toFixed(1)),
              approval: game.approval,
              stability: game.stability,
            }}
            theme="dark"
            compact
          />
          <button
            type="button"
            data-testid="es4-tour-btn"
            onClick={openTour}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
            title="Интерактивная экскурсия по игре"
          >
            <Compass size={13} /> <span className="hidden xs:inline sm:inline">Экскурсия</span><span className="sm:hidden">Гид</span>
          </button>
          <button
            type="button"
            data-testid="es4-next-month"
            onClick={doNextMonth}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <FastForward size={13} /> +1 мес
          </button>
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`p-1.5 rounded-xl ${autoPlay ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}
            title={autoPlay ? 'Пауза' : 'Автоход'}
          >
            {autoPlay ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            type="button"
            data-testid="es4-undo-btn"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
            title="Отменить ход"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="p-1.5 sm:px-2 sm:py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
            title="Сохранить игру"
          >
            <Save size={13} /> {saveToast && <span className="text-emerald-400">{saveToast}</span>}
          </button>
        </div>
      </header>

      {/* Crisis Alert Ticker */}
      {game.crises.length > 0 && (
        <div className="shrink-0 px-3 py-1 bg-rose-950/90 border-b border-rose-800/70 flex items-center gap-2 overflow-x-auto text-[11px] font-bold text-rose-100">
          <AlertTriangle size={13} className="text-rose-400 shrink-0" />
          {game.crises.map((c) => (
            <span key={c} className="whitespace-nowrap">{c}</span>
          ))}
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 min-h-0 overflow-hidden flex flex-col lg:flex-row relative">
        {/* TAB 1: REAL WORLD MAP & SIMPLIFIED DIPLOMACY */}
        {tab === 'map' && (
          <>
            <div className="flex-1 min-h-0 h-[55dvh] lg:h-full relative">
              <WorldMapSVG
                playerCountryId={game.playerCountryId}
                countries={game.countries}
                selectedId={selectedCountryId}
                onSelect={(id) => setSelectedCountryId(id)}
              />
            </div>

            <aside className="w-full lg:w-[330px] shrink-0 h-[45dvh] lg:h-full bg-slate-950 border-t lg:border-t-0 lg:border-l border-slate-800 p-3 overflow-y-auto space-y-3 text-xs">
              {selectedCountry && (
                <>
                  <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-extrabold text-sm flex items-center gap-1.5">
                        <span>{selectedCountry.flag}</span> {selectedCountry.name}
                      </div>
                      <span className="text-[10px] text-slate-400">{selectedCountry.capital}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <div className="p-1.5 rounded-xl bg-slate-950 border border-slate-800">
                        <div className="text-[9px] text-slate-400">ВВП</div>
                        <div className="font-extrabold">${selectedCountry.gdp}B</div>
                      </div>
                      <div className="p-1.5 rounded-xl bg-slate-950 border border-slate-800">
                        <div className="text-[9px] text-slate-400">Армия</div>
                        <div className="font-extrabold">{selectedCountry.armyPower}</div>
                      </div>
                      <div className="p-1.5 rounded-xl bg-slate-950 border border-slate-800">
                        <div className="text-[9px] text-slate-400">Отнош.</div>
                        <div className={`font-extrabold ${selectedCountry.relations >= 20 ? 'text-emerald-400' : selectedCountry.relations < 0 ? 'text-rose-400' : 'text-amber-300'}`}>
                          {selectedCountry.relations}
                        </div>
                      </div>
                    </div>

                    {selectedCountry.id !== game.playerCountryId && !selectedCountry.annexedByPlayer && (
                      <div className="flex flex-wrap gap-1 pt-1 text-[10px] font-bold">
                        {selectedCountry.tradePact && <span className="px-2 py-0.5 rounded bg-amber-900/60 text-amber-300">🚢 Торговля</span>}
                        {selectedCountry.alliance && <span className="px-2 py-0.5 rounded bg-sky-900/60 text-sky-300">🛡️ Союз</span>}
                        {selectedCountry.embassy && <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200">🏛️ Посольство</span>}
                        {selectedCountry.ourSanctions && <span className="px-2 py-0.5 rounded bg-rose-900/60 text-rose-300">🚫 Санкции</span>}
                        {selectedCountry.atWar && <span className="px-2 py-0.5 rounded bg-rose-600 text-white">⚔️ ВОЙНА ({selectedCountry.warScore}%)</span>}
                      </div>
                    )}
                  </div>

                  {/* Clean 4 Primary Diplomatic Actions + Expandable Extra */}
                  {selectedCountry.id !== game.playerCountryId && !selectedCountry.annexedByPlayer ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-testid="dip-improve"
                          onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'improve'))}
                          className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 font-bold text-[11px]"
                        >
                          🤝 Дружба (+14)
                        </button>
                        <button
                          type="button"
                          data-testid="dip-trade"
                          disabled={selectedCountry.tradePact}
                          onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'trade_pact'))}
                          className="p-2.5 rounded-xl bg-amber-950/60 hover:bg-amber-900/60 border border-amber-700/70 text-amber-200 font-bold text-[11px] disabled:opacity-40"
                        >
                          🚢 Торговля
                        </button>
                        <button
                          type="button"
                          data-testid="dip-alliance"
                          disabled={selectedCountry.alliance}
                          onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'alliance'))}
                          className="p-2.5 rounded-xl bg-sky-950/60 hover:bg-sky-900/60 border border-sky-700/70 text-sky-200 font-bold text-[11px] disabled:opacity-40"
                        >
                          🛡️ Союз
                        </button>
                        {!game.peacefulMode && !selectedCountry.atWar && (
                          <button
                            type="button"
                            data-testid="dip-war"
                            onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'declare_war'))}
                            className="p-2.5 rounded-xl bg-rose-900/70 hover:bg-rose-700 border border-rose-600 text-white font-extrabold text-[11px]"
                          >
                            ⚔️ Война
                          </button>
                        )}
                        {selectedCountry.atWar && (
                          <>
                            <button
                              type="button"
                              data-testid="dip-battle"
                              onClick={() => pushNext(launchBattle(game, selectedCountry.id), true)}
                              className="p-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-[11px]"
                            >
                              💥 Атаковать!
                            </button>
                            <button
                              type="button"
                              onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'make_peace'))}
                              className="col-span-2 p-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-[11px]"
                            >
                              🕊️ Предложить мир
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowExtraDip((v) => !v)}
                        className="w-full py-1.5 rounded-xl bg-slate-900/70 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-400 font-bold inline-flex items-center justify-center gap-1"
                      >
                        {showExtraDip ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        {showExtraDip ? 'Скрыть доп. действия' : 'Ещё: Посольство, Санкции, Шпион'}
                      </button>

                      {showExtraDip && (
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            data-testid="dip-embassy"
                            disabled={selectedCountry.embassy}
                            onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'embassy'))}
                            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 font-bold text-[10px] disabled:opacity-40"
                          >
                            🏛️ Посол.
                          </button>
                          <button
                            type="button"
                            onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'sanctions'))}
                            className="p-2 rounded-xl bg-slate-900 hover:bg-rose-950/50 border border-slate-700 font-bold text-[10px]"
                          >
                            🚫 {selectedCountry.ourSanctions ? 'Снять' : 'Санкции'}
                          </button>
                          <button
                            type="button"
                            onClick={() => pushNext(diplomacyAction(game, selectedCountry.id, 'spy'))}
                            className="p-2 rounded-xl bg-slate-900 hover:bg-purple-950/60 border border-slate-700 font-bold text-[10px]"
                          >
                            🕵️ Шпион
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-indigo-950/50 border border-indigo-800/70 text-[11px] text-indigo-200">
                      {selectedCountry.annexedByPlayer
                        ? '🏆 Эта территория входит в состав вашего государства.'
                        : 'Это ваша страна. Нажмите на любую другую страну на карте, чтобы торговать или дружить.'}
                    </div>
                  )}

                  {game.lastBattle && (
                    <div className={`p-2.5 rounded-xl border text-[11px] space-y-0.5 ${game.lastBattle.won ? 'bg-emerald-950/60 border-emerald-700' : 'bg-rose-950/60 border-rose-700'}`}>
                      <div className="font-extrabold">{game.lastBattle.summary}</div>
                      <div className="text-[10px] text-slate-300">
                        Силы: {game.lastBattle.ourPower} vs {game.lastBattle.enemyPower} · Потери: -{game.lastBattle.ourLosses} / -{game.lastBattle.enemyLosses}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Live News Feed */}
              <div className="space-y-1 pt-2 border-t border-slate-800">
                <div className="text-[10px] font-extrabold uppercase text-slate-400">📰 Последние новости</div>
                {game.news.slice(0, 4).map((n, i) => (
                  <div key={i} className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] text-slate-200">
                    {n}
                  </div>
                ))}
              </div>
            </aside>
          </>
        )}

        {/* TAB 2: SIMPLIFIED PRICES (5 MAIN LEVERS + EXPANDABLE PRO LEVERS) */}
        {tab === 'economy' && (
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {/* Left: 5 Core Levers + Toggle for Pro Levers */}
              <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-3.5">
                <div className="font-extrabold text-amber-300 text-sm">⛽ Главные цены и налоги</div>
                {[
                  { k: 'fuelPrice' as const, lbl: '⛽ Бензин / ГСМ', min: 45, max: 150, step: 1, u: ' сом/л' },
                  { k: 'electricityTariff' as const, lbl: '💡 Электроэнергия', min: 0.8, max: 5.5, step: 0.05, u: ' сом/кВт·ч' },
                  { k: 'internetTariff' as const, lbl: '📶 Интернет и связь', min: 300, max: 2500, step: 50, u: ' сом/мес' },
                  { k: 'vatRate' as const, lbl: '🧾 НДС (налог на покупки)', min: 0, max: 28, step: 1, u: '%' },
                  { k: 'moneyPrinting' as const, lbl: '🖨️ Печатный станок (эмиссия)', min: 0, max: 35, step: 1, u: '%' },
                ].map((s) => (
                  <label key={s.k} className="block space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>{s.lbl}</span>
                      <span className="text-amber-300">
                        {s.k === 'electricityTariff' ? draftLevers[s.k].toFixed(2) : draftLevers[s.k].toLocaleString('ru-RU')}
                        {s.u}
                      </span>
                    </div>
                    <input
                      data-testid={`es4-lever-${s.k}`}
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={draftLevers[s.k]}
                      onChange={(e) => updateLever(s.k, Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </label>
                ))}

                {/* Toggle for 5 Advanced Pro Levers & IMF */}
                <button
                  type="button"
                  data-testid="es4-toggle-pro-levers"
                  onClick={() => setShowProLevers((v) => !v)}
                  className="w-full py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 font-bold text-slate-300 inline-flex items-center justify-center gap-1.5"
                >
                  {showProLevers ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {showProLevers ? 'Скрыть профи-рычаги' : '⚙️ Показать ещё 5 профи-рычагов и МВФ'}
                </button>

                {showProLevers && (
                  <div className="pt-2 border-t border-slate-800 space-y-3">
                    {[
                      { k: 'minWage' as const, lbl: '💵 Мин. зарплата и пенсии', min: 10000, max: 65000, step: 1000, u: ' сом' },
                      { k: 'businessTax' as const, lbl: '🏢 Налог на бизнес (МСБ)', min: 2, max: 35, step: 1, u: '%' },
                      { k: 'importTariff' as const, lbl: '🚢 Таможенные пошлины', min: 0, max: 45, step: 1, u: '%' },
                      { k: 'carTax' as const, lbl: '🚗 Налог / растаможка авто', min: 0, max: 50, step: 1, u: '%' },
                      { k: 'keyRate' as const, lbl: '🏦 Ключевая ставка ЦБ', min: 3, max: 28, step: 0.5, u: '%' },
                    ].map((s) => (
                      <label key={s.k} className="block space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{s.lbl}</span>
                          <span className="text-indigo-300">{draftLevers[s.k].toLocaleString('ru-RU')}{s.u}</span>
                        </div>
                        <input
                          data-testid={`es4-lever-${s.k}`}
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={draftLevers[s.k]}
                          onChange={(e) => updateLever(s.k, Number(e.target.value))}
                          className="w-full accent-indigo-500"
                        />
                      </label>
                    ))}

                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <div className="flex justify-between font-extrabold">
                        <span>🏦 Кредиты МВФ</span>
                        <span className="text-rose-400">Долг: ${game.imfDebt}M</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => pushNext(takeImfLoan(game, 300))} className="py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-extrabold">
                          Взять +$300M
                        </button>
                        <button type="button" disabled={game.imfDebt <= 0} onClick={() => pushNext(repayImfLoan(game, 300))} className="py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold disabled:opacity-40">
                          Погасить -$300M
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Instant 4-step Causal Chain + Citizen Basket */}
              <div className="space-y-3">
                {preview ? (
                  <div data-testid="es4-price-preview" className="p-4 rounded-3xl bg-slate-900 border-2 border-amber-500/70 space-y-3">
                    <div className="font-extrabold text-amber-300 text-sm flex items-center gap-1.5">
                      <Sparkles size={15} /> Что будет через 3 мес.: {preview.label}
                    </div>
                    <div className="text-[11px] text-slate-300">{preview.fromText} → <b className="text-white">{preview.toText}</b></div>
                    <div className="space-y-1.5">
                      {preview.steps.map((st) => (
                        <div
                          key={st.step}
                          className={`p-2 rounded-xl border text-[11px] flex items-center justify-between ${
                            st.tone === 'pos'
                              ? 'bg-emerald-950/60 border-emerald-700'
                              : st.tone === 'neg'
                                ? 'bg-rose-950/60 border-rose-700'
                                : st.tone === 'warn'
                                  ? 'bg-amber-950/60 border-amber-700'
                                  : 'bg-slate-950 border-slate-800'
                          }`}
                        >
                          <span>{st.step}. {st.icon} {st.title}</span>
                          <b>{st.delta}</b>
                        </div>
                      ))}
                    </div>
                    <div className="text-[11px] space-y-1">
                      <div><b className="text-emerald-400">Выиграют:</b> {preview.winners.join(' · ')}</div>
                      <div><b className="text-rose-400">Проиграют:</b> {preview.losers.join(' · ')}</div>
                    </div>
                    <button type="button" onClick={doNextMonth} className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold">
                      Применить реформу (+1 мес)
                    </button>
                  </div>
                ) : (
                  <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 text-slate-300 space-y-2">
                    <div className="font-extrabold text-white text-sm">📊 Мгновенный прогноз последствий</div>
                    <p className="leading-relaxed">Подвигайте любой ползунок слева (Бензин, Свет, Интернет, НДС или Печатный станок) — сразу увидите, как изменятся цены в магазинах, инфляция и довольство людей.</p>
                  </div>
                )}

                {/* Citizen Basket in KGS */}
                <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-2">
                  <div className="font-extrabold text-slate-200 text-sm">🛒 Жизнь гражданина (в сомах)</div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex justify-between"><span>🍞 Хлеб</span><b>{game.basket.bread} с</b></div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex justify-between"><span>🥩 Мясо</span><b>{game.basket.meatKg} с</b></div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex justify-between"><span>🚌 Проезд</span><b>{game.basket.transit} с</b></div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-indigo-950/60 border border-indigo-800 flex justify-between text-[11px]">
                    <span>Средняя ЗП: <b>{game.basket.avgSalary.toLocaleString('ru-RU')} с</b></span>
                    <span className={game.basket.disposable >= 0 ? 'text-emerald-400 font-extrabold' : 'text-rose-400 font-extrabold'}>
                      Свободных денег: {game.basket.disposable >= 0 ? '+' : ''}{game.basket.disposable.toLocaleString('ru-RU')} с
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] pt-1 text-slate-400">
                    <span>Бюджет: <b className="text-emerald-400">+${game.monthlyRevenue}M</b> / <b className="text-rose-400">-${game.monthlyExpense}M</b></span>
                    <span>Тень: <b className="text-white">{game.shadowEconomy}%</b></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: COMBINED BUILD + EXCHANGE (SIMPLE 4 RESOURCES + 5 BUILDINGS, EXPANDABLE) */}
        {tab === 'build' && (
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
            <div className="max-w-5xl mx-auto space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-sm">📦 Ресурсы и быстрая биржа (Купить / Продать)</div>
                <button
                  type="button"
                  onClick={() => setShowAllResources((v) => !v)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 font-bold text-[11px] text-slate-300"
                >
                  {showAllResources ? 'Показать только главные' : 'Показать все 8 ресурсов и 8 зданий'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {visibleResources.map((rk) => {
                  const m = RESOURCE_META[rk]
                  return (
                    <div key={rk} className="p-3 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm">{m.icon} {m.name}</span>
                        <span className="text-[11px] text-amber-300 font-bold">${game.marketPrices[rk]}M</span>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-lg font-extrabold">{game.resources[rk]}</span>
                        <span className={`text-[11px] font-bold ${game.netResources[rk] >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {game.netResources[rk] >= 0 ? '+' : ''}{game.netResources[rk]}/мес
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button type="button" data-testid={`trade-buy-${rk}`} onClick={() => pushNext(tradeResource(game, rk, 10))} className="py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 font-extrabold text-[11px]">
                          +10 Купить
                        </button>
                        <button type="button" data-testid={`trade-sell-${rk}`} onClick={() => pushNext(tradeResource(game, rk, -10))} className="py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-extrabold text-[11px]">
                          -10 Продать
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="font-extrabold text-sm pt-1">🏗️ Строительство объектов</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {visibleBuildings.map((b) => {
                  const cnt = game.buildings[b.id] || 0
                  const canAfford = game.sandboxMode || game.treasury >= b.cost
                  return (
                    <div key={b.id} className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sm">{b.icon} {b.name}</span>
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-950 text-indigo-300 font-extrabold">×{cnt}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">{b.desc}</p>
                        <div className="text-[10px] text-emerald-400 font-bold">
                          Выработка: {Object.entries(b.produces).map(([k, v]) => `+${v} ${RESOURCE_META[k as ResourceId].icon}`).join(' ') || 'Рост населения / Одобрение'}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`build-${b.id}`}
                        disabled={!canAfford}
                        onClick={() => pushNext(buildStructure(game, b.id), true)}
                        className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-extrabold"
                      >
                        Построить (${b.cost}M)
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: COMBINED LAWS, ARMY & TECH (STREAMLINED) */}
        {tab === 'politics' && (
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
            <div className="max-w-5xl mx-auto space-y-4 text-xs">
              {/* Compact Ideology Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-extrabold text-slate-400 mr-1">🏛️ Курс страны:</span>
                {IDEOLOGIES.map((idg) => {
                  const active = game.ideology === idg.id
                  return (
                    <button
                      key={idg.id}
                      type="button"
                      onClick={() => pushNext(setIdeology(game, idg.id))}
                      className={`px-3 py-1.5 rounded-xl border font-extrabold transition ${
                        active ? 'bg-indigo-600 border-amber-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                      title={idg.desc}
                    >
                      {idg.icon} {idg.name}
                    </button>
                  )
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left: Key Laws */}
                <div className="space-y-2">
                  <div className="font-extrabold text-sm">📜 Законы президента</div>
                  <div className="space-y-2">
                    {LAWS.slice(0, 6).map((lw) => {
                      const active = game.laws[lw.id]
                      return (
                        <div key={lw.id} className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${active ? 'bg-emerald-950/35 border-emerald-700' : 'bg-slate-900 border-slate-800'}`}>
                          <div>
                            <div className="font-extrabold">{lw.icon} {lw.name} <span className="text-[10px] text-slate-400">(${lw.costPerMonth}M/м)</span></div>
                            <div className="text-[10px] text-slate-400">{lw.desc}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => pushNext(toggleLaw(game, lw.id))}
                            className={`px-3 py-1.5 rounded-xl font-extrabold shrink-0 ${active ? 'bg-rose-700 hover:bg-rose-600' : 'bg-emerald-600 hover:bg-emerald-500'}`}
                          >
                            {active ? 'Отменить' : 'Принять'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Right: Army & Tech */}
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-extrabold text-sm">⚔️ Армия (Сила: {game.armyPower})</div>
                      <span className="text-slate-400">Оружие: <b className="text-white">{game.resources.weapons} 🛡️</b></span>
                    </div>
                    {CORE_UNIT_IDS.map((uId) => {
                      const u = MILITARY_UNITS[uId]
                      return (
                        <div key={uId} className="p-2.5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-extrabold">{u.icon} {u.name} <span className="text-amber-400">×{game.units[uId]}</span></div>
                            <div className="text-[10px] text-slate-400">Сила +{u.power} · Цена ${u.cost}M</div>
                          </div>
                          <button type="button" onClick={() => pushNext(recruitUnit(game, uId, 1))} className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 font-extrabold">
                            Нанять +1
                          </button>
                        </div>
                      )
                    })}
                    {activeWars.length > 0 && (
                      <div className="p-2.5 rounded-2xl bg-rose-950/60 border border-rose-700 space-y-1.5">
                        {activeWars.map((w) => (
                          <div key={w.id} className="flex items-center justify-between">
                            <span className="font-bold">{w.flag} {w.name} ({w.warScore}%)</span>
                            <button type="button" onClick={() => pushNext(launchBattle(game, w.id), true)} className="px-3 py-1 rounded-xl bg-rose-600 font-extrabold">
                              Атаковать
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 4 Key Technologies */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-extrabold text-sm">🔬 Главные технологии</div>
                      <span className="text-cyan-400 font-extrabold">Наука: {game.sciencePoints}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {TECHS.slice(0, 4).map((t) => {
                        const done = game.unlockedTechs.includes(t.id)
                        const can = game.sandboxMode || (game.sciencePoints >= t.scienceCost && game.treasury >= t.moneyCost)
                        return (
                          <div key={t.id} className={`p-2.5 rounded-2xl border flex flex-col justify-between gap-2 ${done ? 'bg-cyan-950/40 border-cyan-600' : 'bg-slate-900 border-slate-800'}`}>
                            <div>
                              <div className="font-extrabold">{t.icon} {t.name}</div>
                              <div className="text-[10px] text-cyan-300 font-bold">{t.effectText}</div>
                            </div>
                            {done ? (
                              <div className="text-center py-1 rounded-lg bg-cyan-900/50 text-cyan-200 font-extrabold">✅ Изучено</div>
                            ) : (
                              <button type="button" disabled={!can} onClick={() => pushNext(researchTech(game, t.id))} className="w-full py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-extrabold">
                                Изучить (🔬{t.scienceCost})
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Expandable Ministers Cabinet */}
              <button
                type="button"
                onClick={() => setShowMinisters((v) => !v)}
                className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 font-bold text-slate-300 inline-flex items-center justify-center gap-1.5"
              >
                {showMinisters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {showMinisters ? 'Скрыть кабинет министров' : '👔 Кабинет министров (уровень советников)'}
              </button>

              {showMinisters && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  {(Object.keys(MINISTER_META) as MinisterDept[]).map((dept) => {
                    const meta = MINISTER_META[dept]
                    const tier = game.ministers[dept]
                    return (
                      <div key={dept} className="p-3 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                        <div className="font-extrabold">{meta.icon} {meta.name}</div>
                        <div className="text-[10px] text-slate-400">{meta.effect}</div>
                        <div className="grid grid-cols-3 gap-1">
                          {([0, 1, 2] as MinisterTier[]).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => pushNext(upgradeMinister(game, dept, t))}
                              className={`py-1 rounded-lg text-[10px] font-extrabold border ${
                                tier === t ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-950 border-slate-800 text-slate-400'
                              }`}
                            >
                              {t === 0 ? 'Баз.' : t === 1 ? 'Профи' : 'Топ'}
                              <div className="text-[8px] opacity-80">${MINISTER_TIER_COST[t]}M</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: WORLD RANKINGS & SANDBOX GOD PANEL */}
        {tab === 'world' && (
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="lg:col-span-2 p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-2">
                <div className="font-extrabold text-sm flex items-center gap-1.5">
                  <Trophy size={16} className="text-amber-400" /> Мировой рейтинг стран (по ВВП)
                </div>
                <div className="space-y-1">
                  {rankedCountries.map((c, idx) => (
                    <div
                      key={c.id}
                      className={`px-3 py-2 rounded-xl flex items-center justify-between border ${
                        c.id === game.playerCountryId ? 'bg-indigo-950/70 border-amber-400' : 'bg-slate-950/70 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-extrabold">
                        <span className="w-5 text-slate-500">#{idx + 1}</span>
                        <span>{c.flag} {c.name}</span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px]">
                        <span>ВВП: <b className="text-emerald-400">${c.gdp}B</b></span>
                        <span>⚔️ <b>{c.armyPower}</b></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-slate-900 border border-emerald-700/60 space-y-3 h-fit">
                <div className="font-extrabold text-emerald-300 text-sm flex items-center gap-1.5">
                  <Wrench size={15} /> Песочница (Полный контроль)
                </div>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <span className="font-bold">Без проигрыша</span>
                  <input
                    type="checkbox"
                    checked={game.sandboxMode}
                    onChange={(e) => setGame((g) => ({ ...g, sandboxMode: e.target.checked, gameOverReason: null }))}
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <button type="button" onClick={() => pushNext(sandboxCheat(game, 'add_cash'))} className="py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 font-extrabold">
                    💰 +$1 500M в казну
                  </button>
                  <button type="button" onClick={() => pushNext(sandboxCheat(game, 'add_resources'))} className="py-2 rounded-xl bg-indigo-700 hover:bg-indigo-600 font-extrabold">
                    📦 +100 ко всем ресурсам
                  </button>
                  <button type="button" onClick={() => pushNext(sandboxCheat(game, 'clear_debt'))} className="py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-extrabold">
                    🏦 Списать долги и успокоить народ
                  </button>
                  <button type="button" onClick={() => pushNext(sandboxCheat(game, 'trigger_event'))} className="py-2 rounded-xl bg-rose-700 hover:bg-rose-600 font-extrabold">
                    ⚡ Вызвать событие / кризис
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Guided Tour («Экскурсия») Floating Card */}
        {currentTour && tourStep !== null && (
          <div
            data-testid="es4-tour-card"
            className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 w-[94vw] max-w-md rounded-3xl bg-slate-900/95 border-2 border-amber-400 p-4 shadow-2xl backdrop-blur space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                <Compass size={14} /> Экскурсия · Шаг {tourStep + 1} из {TOUR_STEPS.length}
              </div>
              <button
                type="button"
                data-testid="es4-tour-close"
                onClick={() => setTourStep(null)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X size={14} />
              </button>
            </div>
            <div className="font-extrabold text-sm text-white">{currentTour.title}</div>
            <p className="text-xs text-slate-200 leading-relaxed">{currentTour.body}</p>
            <div className="p-2 rounded-xl bg-amber-950/50 border border-amber-700/60 text-[11px] text-amber-200">
              💡 {currentTour.tip}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={tourStep === 0}
                onClick={() => goTourStep(tourStep - 1)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-extrabold"
              >
                ← Назад
              </button>
              <div className="flex gap-1">
                {TOUR_STEPS.map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full ${idx === tourStep ? 'bg-amber-400' : 'bg-slate-700'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                data-testid="es4-tour-next"
                onClick={() => goTourStep(tourStep + 1)}
                className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
              >
                {tourStep === TOUR_STEPS.length - 1 ? 'Понятно! ✓' : 'Далее →'}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Simplified 5-Tab Bottom Navigation (crisp 1-word labels on mobile, full on tablet/desktop) */}
      <nav className="shrink-0 bg-slate-950 border-t border-slate-800 px-1.5 sm:px-2 py-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] grid grid-cols-5 gap-1 sm:gap-1.5 z-30">
        {([
          { id: 'map', short: 'Карта', label: 'Карта', icon: Globe2 },
          { id: 'economy', short: 'Цены', label: 'Цены', icon: Coins },
          { id: 'build', short: 'Стройка', label: 'Стройка и Биржа', icon: Factory },
          { id: 'politics', short: 'Законы', label: 'Законы и Армия', icon: Scale },
          { id: 'world', short: 'Мир', label: 'Мир и Песочница', icon: Trophy },
        ] as const).map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`es4-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`min-w-0 py-1.5 sm:py-2 px-1 sm:px-1.5 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-[10px] sm:text-xs font-extrabold transition ${
                active ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Icon size={15} className="shrink-0" />
              <span className="sm:hidden truncate max-w-full">{item.short}</span>
              <span className="hidden sm:inline truncate">{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Interactive Event / Crisis Dilemma Modal */}
      {game.pendingEvent && (
        <div data-testid="es4-event-modal" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-3xl bg-slate-900 border border-amber-500/70 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-extrabold uppercase">
              <Building2 size={14} /> {game.pendingEvent.category} · Событие
            </div>
            <h2 className="text-lg font-extrabold">{game.pendingEvent.icon} {game.pendingEvent.title}</h2>
            <p className="text-xs text-slate-300 leading-relaxed">{game.pendingEvent.description}</p>
            <div className="space-y-2 pt-1">
              {game.pendingEvent.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-testid={`es4-event-opt-${idx}`}
                  onClick={() => pushNext(resolveEvent(game, idx), true)}
                  className="w-full text-left p-3 rounded-2xl bg-slate-950 hover:bg-indigo-950/70 border border-slate-800 hover:border-indigo-500 transition space-y-0.5"
                >
                  <div className="font-extrabold text-xs text-white">{opt.label}</div>
                  <div className="text-[11px] text-slate-400">{opt.hint}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Career Game Over Modal */}
      {game.gameOverReason && !game.sandboxMode && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-rose-600 p-5 space-y-3 shadow-2xl">
            <div className="text-lg font-extrabold text-rose-400 flex items-center gap-2">
              <Cpu size={18} /> Конец президентского срока
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{game.gameOverReason}</p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGame((g) => ({ ...g, sandboxMode: true, gameOverReason: null }))}
                className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-extrabold text-xs"
              >
                Продолжить в Песочнице
              </button>
              <button
                type="button"
                onClick={() => setStarted(false)}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 font-extrabold text-xs"
              >
                В меню стран
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
