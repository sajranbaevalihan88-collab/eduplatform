import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft, Undo2, RotateCcw, Lightbulb, Maximize2, Minimize2, Star, Trophy,
  ChevronLeft, ChevronRight, ArrowUp, ArrowDown, Terminal, Wrench, Play, Copy,
  Download, Trash2, Sparkles, Check, AlertTriangle, Code2, Shuffle, BookOpen,
  X, Flame, CheckCircle2, ShieldCheck,
} from 'lucide-react'
import {
  createInitialState, stepMove, detectWedgedWord, NOUN_META, PROP_META, OP_META,
  formatRuleLabel, getLocalizedNoun, getLocalizedProp,
  type EntityKind, type GameEvent, type GameLang, type GameState, type NounId, type PropId, type OpId,
} from '../components/games/bugFeatureEngine'
import {
  BUG_LEVELS, encodeCustomLevel, decodeCustomLevel,
  type BugLevelDef, type CustomLevelPayload,
} from '../components/games/bugFeatureLevels'
import {
  generateProceduralLevel, solveLevelBFS,
  type Difficulty, type GeneratedLevel,
} from '../components/games/bugFeatureGenerator'
import { BUG_UI, CAMPAIGN_LEVEL_I18N } from '../components/games/bugFeatureI18n'
import BugFeatureCanvas from '../components/games/BugFeatureCanvas'
import { sfx } from '../utils/sfx'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'

const PROGRESS_KEY = 'edu-bugfeature-progress'
const BEST_KEY = 'edu-bugfeature-best'
const STREAK_KEY = 'edu-bugfeature-gen-solved'
// Сразу запускаем хардкор: хардкорные + лучшие экспертные архетипы.
const DEFAULT_DIFFICULTY: Difficulty = 'hard'

type ProgressMap = Record<number, { stars: number; bestMoves: number }>

function readProgress(): ProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveProgress(next: ProgressMap, genSolved: number) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(next))
    localStorage.setItem(STREAK_KEY, String(genSolved))
    const totalStars = Object.values(next).reduce((acc, v) => acc + (v?.stars || 0), 0)
    const maxStars = BUG_LEVELS.length * 3
    localStorage.setItem(BEST_KEY, `${totalStars}/${maxStars} ⭐ · ${genSolved} ген.`)
  } catch {}
}

function readGenSolved(): number {
  try {
    const n = parseInt(localStorage.getItem(STREAK_KEY) || '0', 10)
    return Number.isFinite(n) ? n : 0
  } catch {
    return 0
  }
}

function calcStars(moves: number, par: number): number {
  if (moves <= par + 2) return 3
  if (moves <= par + 7) return 2
  return 1
}

const DEFAULT_EDITOR_ENTITIES: Array<{ kind: EntityKind; x: number; y: number }> = [
  { kind: 'w_noun:bot', x: 0, y: 0 }, { kind: 'w_op:is', x: 1, y: 0 }, { kind: 'w_prop:you', x: 2, y: 0 },
  { kind: 'w_noun:flag', x: 8, y: 0 }, { kind: 'w_op:is', x: 9, y: 0 }, { kind: 'w_prop:win', x: 10, y: 0 },
  { kind: 'w_noun:wall', x: 0, y: 6 }, { kind: 'w_op:is', x: 1, y: 6 }, { kind: 'w_prop:stop', x: 2, y: 6 },
  { kind: 'obj:bot', x: 2, y: 3 },
  { kind: 'obj:flag', x: 8, y: 3 },
  { kind: 'obj:wall', x: 5, y: 1 }, { kind: 'obj:wall', x: 5, y: 2 }, { kind: 'obj:wall', x: 5, y: 3 },
  { kind: 'obj:wall', x: 5, y: 4 }, { kind: 'obj:wall', x: 5, y: 5 },
]

export default function BugIsFeature() {
  const { lang } = useLang()
  const gameLang: GameLang = (lang === 'en' || lang === 'kg') ? lang : 'ru'
  const ui = BUG_UI[gameLang]
  const rootRef = useRef<HTMLDivElement | null>(null)

  // По умолчанию при запуске сразу открываем процедурный Генератор в Хардкоре!
  const [mode, setMode] = useState<'gen' | 'play' | 'editor' | 'test'>('gen')
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY)
  const [genLevel, setGenLevel] = useState<GeneratedLevel>(() => generateProceduralLevel(DEFAULT_DIFFICULTY))
  const [genSolved, setGenSolved] = useState<number>(() => readGenSolved())

  const [levelIdx, setLevelIdx] = useState<number>(0)
  const [progress, setProgress] = useState<ProgressMap>(() => readProgress())
  const [showHint, setShowHint] = useState(false)
  const [showLevels, setShowLevels] = useState(false)
  const [isFull, setIsFull] = useState(false)

  // Отдельный модальный Гайд (вкладки: правила игры / инструкция по конструктору)
  const [guideOpen, setGuideOpen] = useState(false)
  const [guideTab, setGuideTab] = useState<'rules' | 'editor'>('rules')

  // Active game state + synchronous ref for zero-lag single-pass input handling
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialState(genLevel.width, genLevel.height, genLevel.entities)
  )
  const gameStateRef = useRef<GameState>(gameState)
  gameStateRef.current = gameState
  const initStateRef = useRef<GameState>(gameState)
  const progressRef = useRef<ProgressMap>(progress)
  progressRef.current = progress
  const genSolvedRef = useRef<number>(genSolved)
  genSolvedRef.current = genSolved

  const undoRef = useRef<GameState[]>([])
  const [undoCount, setUndoCount] = useState(0)
  const [lastEvents, setLastEvents] = useState<GameEvent[]>([])
  const [eventTick, setEventTick] = useState(0)

  // Editor state
  const [editorTitle, setEditorTitle] = useState(ui.defaultEditorTitle)
  const [editorEntities, setEditorEntities] = useState<Array<{ kind: EntityKind; x: number; y: number }>>(DEFAULT_EDITOR_ENTITIES)
  const editorDimsRef = useRef<{ w: number; h: number }>({ w: 11, h: 7 })
  const [brush, setBrush] = useState<EntityKind | 'erase'>('obj:wall')
  const [importCode, setImportCode] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)
  const [editorCheck, setEditorCheck] = useState<{ ok: boolean; msg: string } | null>(null)

  const currentCampaignLevel: BugLevelDef = BUG_LEVELS[levelIdx] || BUG_LEVELS[0]
  const activeLevel: BugLevelDef = mode === 'gen' ? genLevel : currentCampaignLevel
  const totalStars = useMemo(() => Object.values(progress).reduce((a, b) => a + (b?.stars || 0), 0), [progress])
  const maxStars = BUG_LEVELS.length * 3

  const activeMeta = useMemo(() => {
    if (mode === 'gen') return genLevel.i18n[gameLang] || genLevel.i18n.ru
    const cMeta = CAMPAIGN_LEVEL_I18N[currentCampaignLevel.id]?.[gameLang]
    return cMeta || { title: currentCampaignLevel.title, subtitle: currentCampaignLevel.subtitle, hint: currentCampaignLevel.hint }
  }, [currentCampaignLevel, gameLang, genLevel, mode])

  const setFreshState = useCallback((next: GameState) => {
    initStateRef.current = next
    gameStateRef.current = next
    undoRef.current = []
    setUndoCount(0)
    setLastEvents([])
    setGameState(next)
  }, [])

  const launchGenerated = useCallback((diff: Difficulty) => {
    const fresh = generateProceduralLevel(diff)
    setDifficulty(diff)
    setGenLevel(fresh)
    setMode('gen')
    setShowHint(false)
    setShowLevels(false)
    setFreshState(createInitialState(fresh.width, fresh.height, fresh.entities))
    sfx('ws.go')
  }, [setFreshState])

  const loadCampaignLevel = useCallback((idx: number) => {
    const safeIdx = Math.max(0, Math.min(BUG_LEVELS.length - 1, idx))
    const l = BUG_LEVELS[safeIdx]
    setLevelIdx(safeIdx)
    setMode('play')
    setShowHint(false)
    setShowLevels(false)
    setFreshState(createInitialState(l.width, l.height, l.entities))
  }, [setFreshState])

  const restartCurrent = useCallback(() => {
    if (mode === 'test') {
      setFreshState(createInitialState(editorDimsRef.current.w, editorDimsRef.current.h, editorEntities))
    } else if (mode === 'gen') {
      setFreshState(createInitialState(genLevel.width, genLevel.height, genLevel.entities))
    } else {
      const l = BUG_LEVELS[levelIdx]
      setFreshState(createInitialState(l.width, l.height, l.entities))
    }
    sfx('ui.click')
  }, [editorEntities, genLevel, levelIdx, mode, setFreshState])

  const undoMove = useCallback(() => {
    if (undoRef.current.length === 0) return
    const prev = undoRef.current.pop()!
    gameStateRef.current = prev
    setUndoCount(undoRef.current.length)
    setGameState(prev)
    setLastEvents([])
    sfx('ui.click')
  }, [])

  const wedgedWord = useMemo(
    () => (mode === 'editor' ? null : detectWedgedWord(initStateRef.current, gameState, gameLang)),
    [gameLang, gameState, mode]
  )

  const unwedgeMoves = useCallback(() => {
    if (undoRef.current.length === 0) return
    let target = undoRef.current.pop()!
    while (undoRef.current.length > 0 && detectWedgedWord(initStateRef.current, target, gameLang) !== null) {
      target = undoRef.current.pop()!
    }
    gameStateRef.current = target
    setUndoCount(undoRef.current.length)
    setGameState(target)
    setLastEvents([])
    sfx('ui.click')
  }, [gameLang])

  // Вычисляем stepMove ровно 1 раз ВНЕ updater-а (без двойного вызова в StrictMode и с батчингом React 18!)
  const doMove = useCallback((dx: number, dy: number) => {
    if (mode === 'editor' || guideOpen) return
    const prev = gameStateRef.current
    if (prev.won) return
    const { next, moved, events } = stepMove(prev, dx, dy)
    if (!moved) return

    gameStateRef.current = next
    undoRef.current.push(prev)
    if (undoRef.current.length > 200) undoRef.current.shift()

    setGameState(next)
    setUndoCount(undoRef.current.length)
    setLastEvents(events)
    setEventTick(t => t + 1)

    if (next.won) {
      sfx('ui.win')
      if (mode === 'gen') {
        const ns = genSolvedRef.current + 1
        genSolvedRef.current = ns
        setGenSolved(ns)
        saveProgress(progressRef.current, ns)
      } else if (mode === 'play') {
        const curLvl = BUG_LEVELS[levelIdx]
        const stars = calcStars(next.moves, curLvl.parMoves)
        const prevRec = progressRef.current[curLvl.id]
        const updated: ProgressMap = {
          ...progressRef.current,
          [curLvl.id]: {
            stars: Math.max(prevRec?.stars || 0, stars),
            bestMoves: prevRec ? Math.min(prevRec.bestMoves, next.moves) : next.moves,
          },
        }
        progressRef.current = updated
        setProgress(updated)
        saveProgress(updated, genSolvedRef.current)
      }
    } else if (next.dead || events.some(e => e.type === 'kill')) {
      sfx('ui.error')
    } else if (events.some(e => e.type === 'transform' || e.type === 'open')) {
      sfx('fb.level')
    } else if (events.some(e => e.type === 'rule')) {
      sfx('ws.found')
    } else if (events.some(e => e.type === 'tele')) {
      sfx('mem.bonus')
    } else if (events.some(e => e.type === 'push')) {
      sfx('fb.plant')
    } else {
      sfx('sprint.key')
    }
  }, [guideOpen, levelIdx, mode])

  // Single persistent keyboard listener (zero add/remove churn per move + smooth hold throttle)
  const keyCtxRef = useRef({
    guideOpen, mode, difficulty, levelIdx,
    doMove, undoMove, restartCurrent, launchGenerated, loadCampaignLevel,
  })
  keyCtxRef.current = {
    guideOpen, mode, difficulty, levelIdx,
    doMove, undoMove, restartCurrent, launchGenerated, loadCampaignLevel,
  }

  useEffect(() => {
    let lastRepeatAt = 0
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const c = keyCtxRef.current
      if (c.guideOpen) {
        if (e.key === 'Escape') setGuideOpen(false)
        return
      }
      if (c.mode === 'editor') return

      if (gameStateRef.current.won && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        if (c.mode === 'gen') c.launchGenerated(c.difficulty)
        else if (c.mode === 'play' && c.levelIdx < BUG_LEVELS.length - 1) c.loadCampaignLevel(c.levelIdx + 1)
        else if (c.mode === 'test') setMode('editor')
        return
      }

      if (e.repeat) {
        const now = performance.now()
        if (now - lastRepeatAt < 85) { e.preventDefault(); return }
        lastRepeatAt = now
      }

      const k = e.key.toLowerCase()
      if (k === 'arrowup' || k === 'w' || k === 'ц') { e.preventDefault(); c.doMove(0, -1) }
      else if (k === 'arrowdown' || k === 's' || k === 'ы') { e.preventDefault(); c.doMove(0, 1) }
      else if (k === 'arrowleft' || k === 'a' || k === 'ф') { e.preventDefault(); c.doMove(-1, 0) }
      else if (k === 'arrowright' || k === 'd' || k === 'в') { e.preventDefault(); c.doMove(1, 0) }
      else if (k === 'z' || k === 'я' || k === 'backspace') { e.preventDefault(); c.undoMove() }
      else if (k === 'r' || k === 'к') { e.preventDefault(); c.restartCurrent() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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

  // Editor cell paint / erase
  const editorPreviewState = useMemo(
    () => createInitialState(11, 7, editorEntities),
    [editorEntities]
  )

  const handleEditorCellClick = useCallback((x: number, y: number, rightClick?: boolean) => {
    setEditorCheck(null)
    if (rightClick || brush === 'erase') {
      setEditorEntities(prev => prev.filter(e => !(e.x === x && e.y === y)))
      return
    }
    setEditorEntities(prev => {
      const without = prev.filter(e => !(e.x === x && e.y === y))
      return [...without, { kind: brush, x, y }]
    })
  }, [brush])

  const checkEditorSolvability = () => {
    const res = solveLevelBFS(11, 7, editorEntities, 25000)
    if (res.solved) {
      if (res.moves === 0) {
        setEditorCheck({ ok: false, msg: ui.solvableAlreadyWon })
        sfx('ui.error')
      } else {
        setEditorCheck({ ok: true, msg: ui.solvableOk(res.moves, res.explored) })
        sfx('ui.success')
      }
    } else {
      setEditorCheck({ ok: false, msg: ui.solvableFail })
      sfx('ui.error')
    }
  }

  const startEditorTest = () => {
    setFreshState(createInitialState(11, 7, editorEntities))
    setMode('test')
    sfx('ws.go')
  }

  const handleCopyEditorCode = () => {
    const payload: CustomLevelPayload = { title: editorTitle || ui.defaultEditorTitle, width: 11, height: 7, entities: editorEntities }
    const code = encodeCustomLevel(payload)
    if (!code) return
    try {
      navigator.clipboard.writeText(code)
      setCopiedCode(true)
      toast(ui.toastCodeCopied, 'success')
      setTimeout(() => setCopiedCode(false), 2500)
    } catch {
      toast(ui.toastCopyFail, 'error')
    }
  }

  const handleLoadCode = () => {
    const decoded = decodeCustomLevel(importCode)
    if (!decoded) {
      toast(ui.toastBadCode, 'error')
      return
    }
    editorDimsRef.current = { w: decoded.width, h: decoded.height }
    setEditorTitle(decoded.title)
    setEditorEntities(decoded.entities)
    setImportCode('')
    setFreshState(createInitialState(decoded.width, decoded.height, decoded.entities))
    setMode('test')
    toast(ui.toastLoaded(decoded.title), 'success')
  }

  const activeDisplayState = mode === 'editor' ? editorPreviewState : gameState
  const earnedStarsThisWin = gameState.won && (mode === 'play' || mode === 'gen')
    ? calcStars(gameState.moves, activeLevel.parMoves)
    : 3

  const g = ui.guide

  return (
    <div
      ref={rootRef}
      data-no-translate="1"
      className={`${isFull ? 'fixed inset-0 z-50 overflow-y-auto p-3 sm:p-4' : 'max-w-6xl mx-auto pb-8'} bg-[#040712] text-slate-100 rounded-2xl sm:rounded-3xl border border-cyan-500/20 p-3 sm:p-5 space-y-3.5`}
    >
      {/* TOP BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-900/90 border border-slate-800 rounded-2xl px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          {!isFull && (
            <Link to="/games" className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition" title={ui.backToGames}>
              <ArrowLeft size={16} />
            </Link>
          )}
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 via-indigo-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Terminal size={18} className="text-white" />
          </div>
          <div>
            <h1 className="font-display font-black text-base sm:text-lg tracking-tight text-white leading-tight flex items-center gap-2">
              {ui.gameTitle}
              <span className="hidden sm:inline-flex text-[10px] font-mono px-2 py-0.5 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/30 text-fuchsia-300">
                CODE PUZZLE
              </span>
            </h1>
            <div className="text-[11px] text-slate-400">
              {ui.gameSubtitle}
            </div>
          </div>
        </div>

        {/* MODE SWITCH + GUIDE BUTTON + STATS */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-950/80 p-1 rounded-xl border border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                if (mode !== 'gen') {
                  setMode('gen')
                  setFreshState(createInitialState(genLevel.width, genLevel.height, genLevel.entities))
                }
              }}
              data-testid="bugfeature-gen-tab"
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition ${
                mode === 'gen' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Shuffle size={13} /> {ui.tabGenerator}
            </button>
            <button
              type="button"
              onClick={() => { if (mode !== 'play') loadCampaignLevel(levelIdx) }}
              data-testid="bugfeature-campaign-tab"
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition ${
                mode === 'play' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Play size={13} /> <span>{ui.tabCampaign(levelIdx + 1, BUG_LEVELS.length)}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('editor')}
              data-testid="bugfeature-editor-tab"
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition ${
                mode === 'editor' || mode === 'test' ? 'bg-fuchsia-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Wrench size={13} /> {ui.tabEditor}
            </button>
          </div>

          <button
            type="button"
            onClick={() => { setGuideTab(mode === 'editor' || mode === 'test' ? 'editor' : 'rules'); setGuideOpen(true) }}
            data-testid="bugfeature-guide-btn"
            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold flex items-center gap-1.5 transition"
          >
            <BookOpen size={14} /> {ui.btnGuide}
          </button>

          <button
            type="button"
            onClick={() => setShowLevels(v => !v)}
            className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-300 text-xs font-extrabold flex items-center gap-1.5 hover:bg-amber-500/20 transition"
            title={ui.btnCampaignTooltip}
          >
            <Trophy size={13} /> {totalStars}/{maxStars} ⭐
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            title={isFull ? ui.fullscreenExit : ui.fullscreenEnter}
          >
            {isFull ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      {/* PROCEDURAL DIFFICULTY BAR (WHEN IN GENERATOR MODE) */}
      {mode === 'gen' && (
        <div className="bg-slate-900/90 border border-cyan-500/25 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-400">{ui.difficultyLabel}</span>
            {([
              { id: 'easy' as Difficulty, label: ui.diffEasy, cls: 'bg-emerald-500 text-slate-950 border-emerald-400' },
              { id: 'medium' as Difficulty, label: ui.diffMedium, cls: 'bg-amber-400 text-slate-950 border-amber-300' },
              { id: 'hard' as Difficulty, label: ui.diffHard, cls: 'bg-rose-500 text-white border-rose-400' },
              { id: 'expert' as Difficulty, label: ui.diffExpert, cls: 'bg-fuchsia-500 text-slate-950 border-fuchsia-300 shadow-lg shadow-fuchsia-500/25' },
            ]).map(d => (
              <button
                key={d.id}
                type="button"
                data-testid={`bugfeature-diff-${d.id}`}
                onClick={() => launchGenerated(d.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                  difficulty === d.id
                    ? d.cls
                    : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="bugfeature-grid-size"
              className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/30 text-indigo-300"
            >
              {genLevel.width}×{genLevel.height}
            </span>
            <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
              {ui.seedLabel(genLevel.seedCode)}
            </span>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center gap-1">
              <Flame size={13} /> <span>{ui.solvedLabel(genSolved)}</span>
            </span>
            <button
              type="button"
              data-testid="bugfeature-new-random"
              onClick={() => launchGenerated(difficulty)}
              className="px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow transition"
            >
              <Shuffle size={13} /> {ui.btnNewLevel}
            </button>
          </div>
        </div>
      )}

      {/* LEVEL PICKER DRAWER (15 CAMPAIGN LEVELS) */}
      {showLevels && (
        <div className="bg-slate-900/95 border border-cyan-500/30 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-sm text-white">{ui.campaignDrawerTitle}</div>
            <button type="button" onClick={() => setShowLevels(false)} className="text-xs text-slate-400 hover:text-white">{ui.btnClose}</button>
          </div>
          {([1, 2, 3] as const).map(w => {
            const worldLevels = BUG_LEVELS.filter(l => l.world === w)
            return (
              <div key={w} className="space-y-1.5">
                <div className="text-[11px] font-bold text-cyan-300/90 uppercase tracking-wider">
                  {ui.worldNames[w]}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {worldLevels.map(l => {
                    const rec = progress[l.id]
                    const active = mode === 'play' && currentCampaignLevel.id === l.id
                    const locTitle = CAMPAIGN_LEVEL_I18N[l.id]?.[gameLang]?.title || l.title
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => loadCampaignLevel(l.id - 1)}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          active
                            ? 'bg-cyan-500/20 border-cyan-400 text-white'
                            : rec
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-slate-100 hover:border-emerald-400'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-black">
                          <span>#{l.id}</span>
                          <span className="text-amber-400 text-[11px]">
                            {'★'.repeat(rec?.stars || 0)}
                            <span className="text-slate-600">{'★'.repeat(3 - (rec?.stars || 0))}</span>
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold truncate mt-0.5">{locTitle}</div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* LIVE ACTIVE RULES RIBBON */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl px-3.5 py-2 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-mono font-bold text-slate-400 flex items-center gap-1 shrink-0">
          <Code2 size={13} className="text-cyan-400" /> {ui.activeRulesLabel}
        </span>
        {activeDisplayState.rules.length === 0 ? (
          <span className="text-xs text-rose-400 font-mono">{ui.noActiveRules}</span>
        ) : (
          activeDisplayState.rules.map((r, i) => (
            <span
              key={i}
              data-testid="active-rule-pill"
              className={`px-2.5 py-0.5 rounded-lg font-mono text-xs font-bold border ${
                r.negated
                  ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                  : r.targetProp === 'win'
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                  : r.targetProp === 'you'
                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                  : r.targetNoun
                  ? 'bg-fuchsia-500/15 border-fuchsia-400/40 text-fuchsia-200'
                  : 'bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {formatRuleLabel(r, gameLang)}
            </span>
          ))
        )}
      </div>

      {/* MAIN CONTENT */}
      {mode !== 'editor' ? (
        <div className="space-y-3">
          {/* LEVEL HEADER BAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  {mode === 'test'
                    ? ui.customTestBadge
                    : mode === 'gen'
                    ? ui.diffBadges[genLevel.difficulty]
                    : ui.levelBadge(currentCampaignLevel.id, BUG_LEVELS.length)}
                </span>
                <h2 className="font-display font-bold text-base sm:text-lg text-white" data-testid="bugfeature-level-title">
                  {mode === 'test' ? editorTitle : activeMeta.title}
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {mode === 'test' ? ui.customTestSubtitle : activeMeta.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200" data-testid="bugfeature-moves">
                {ui.movesLabel} <b className="text-cyan-300">{gameState.moves}</b>
                {mode !== 'test' && <span className="text-slate-500"> · 3⭐ ≤ {activeLevel.parMoves + 2}</span>}
              </span>
              {mode === 'test' && (
                <button
                  type="button"
                  onClick={() => setMode('editor')}
                  className="px-3 py-1.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 font-sans font-bold"
                >
                  {ui.btnBackToEditor}
                </button>
              )}
            </div>
          </div>

          {/* 60 FPS CANVAS VIEWPORT */}
          <div className="relative rounded-2xl border border-cyan-500/25 bg-[#050814] overflow-hidden h-[380px] sm:h-[515px]">
            <BugFeatureCanvas
              state={gameState}
              events={lastEvents}
              eventTick={eventTick}
              lang={gameLang}
              onSwipeMove={doMove}
            />

            {/* NO "YOU" SOFT-DEATH BANNER */}
            {gameState.dead && !gameState.won && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-rose-950/95 border border-rose-400/60 backdrop-blur px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-3 z-10">
                <AlertTriangle size={18} className="text-rose-400 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-white">{ui.deadTitle}</div>
                  <div className="text-rose-200/80">
                    {ui.deadSubPrefix} <b>Z</b> {ui.deadSubUndo} {ui.deadSubOr} <b>R</b> {ui.deadSubRestart}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={undoMove}
                  className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold"
                >
                  {ui.btnUndo}
                </button>
              </div>
            )}

            {/* WEDGED WORD / SOFTLOCK ASSISTANT BANNER */}
            {wedgedWord && !gameState.dead && !gameState.won && (
              <div
                data-testid="bugfeature-softlock-banner"
                className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-amber-950/95 border border-amber-400/70 backdrop-blur px-4 py-2.5 rounded-2xl shadow-2xl flex flex-wrap items-center gap-3 z-10 max-w-[92%]"
              >
                <AlertTriangle size={18} className="text-amber-400 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-amber-100">{ui.softlockTitle(wedgedWord)}</div>
                  <div className="text-amber-200/80">{ui.softlockSub}</div>
                </div>
                <button
                  type="button"
                  data-testid="bugfeature-unwedge-btn"
                  onClick={unwedgeMoves}
                  className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap"
                >
                  {ui.btnUnwedge}
                </button>
              </div>
            )}

            {/* VICTORY MODAL OVERLAY */}
            {gameState.won && (
              <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-20" data-testid="bugfeature-win-modal">
                <div className="bg-slate-900 border border-amber-400/50 rounded-3xl p-6 max-w-md w-full text-center space-y-4 shadow-2xl">
                  <div className="flex justify-center gap-2 text-3xl">
                    {[1, 2, 3].map(s => (
                      <Star
                        key={s}
                        size={36}
                        className={s <= earnedStarsThisWin ? 'text-amber-400 fill-amber-400 drop-shadow' : 'text-slate-700'}
                      />
                    ))}
                  </div>
                  <div>
                    <div className="text-xs font-mono text-emerald-400 font-bold uppercase tracking-widest">
                      {ui.winBanner}
                    </div>
                    <h3 className="text-2xl font-display font-black text-white mt-0.5">
                      {mode === 'test'
                        ? ui.winCustomTitle(editorTitle)
                        : mode === 'gen'
                        ? ui.winSeedTitle(genLevel.seedCode)
                        : ui.winLevelTitle(currentCampaignLevel.id)}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      {ui.movesUsedLabel} <b className="text-cyan-300">{gameState.moves}</b>
                      {mode !== 'test' && ` ${ui.movesParHint(activeLevel.parMoves + 2)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {gameState.rules.slice(0, 4).map((r, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 font-mono text-[11px] text-cyan-200">
                        {formatRuleLabel(r, gameLang)}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 justify-center pt-1">
                    <button
                      type="button"
                      onClick={restartCurrent}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold flex items-center gap-1.5"
                    >
                      <RotateCcw size={15} /> {ui.btnPlayAgain}
                    </button>
                    {mode === 'gen' ? (
                      <button
                        type="button"
                        onClick={() => launchGenerated(difficulty)}
                        data-testid="bugfeature-next-level"
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 text-sm font-extrabold flex items-center gap-1.5 shadow-lg"
                      >
                        <Shuffle size={15} /> {ui.btnNextRandom}
                      </button>
                    ) : mode === 'play' && levelIdx < BUG_LEVELS.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => loadCampaignLevel(levelIdx + 1)}
                        data-testid="bugfeature-next-level"
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 text-sm font-extrabold flex items-center gap-1.5 shadow-lg"
                      >
                        {ui.btnNextLevel} <ChevronRight size={16} />
                      </button>
                    ) : mode === 'test' ? (
                      <button
                        type="button"
                        onClick={() => setMode('editor')}
                        className="px-5 py-2.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-sm font-extrabold"
                      >
                        {ui.btnReturnEditor}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => launchGenerated('hard')}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 text-sm font-extrabold flex items-center gap-1.5"
                      >
                        <Sparkles size={15} /> {ui.btnTryHardcore}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* BOTTOM CONTROLS & TOUCH D-PAD */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'play' && (
                <>
                  <button
                    type="button"
                    disabled={levelIdx === 0}
                    onClick={() => loadCampaignLevel(levelIdx - 1)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={levelIdx === BUG_LEVELS.length - 1}
                    onClick={() => loadCampaignLevel(levelIdx + 1)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200"
                  >
                    <ChevronRight size={16} />
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={undoCount === 0}
                onClick={undoMove}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-xs font-bold text-slate-200 flex items-center gap-1.5"
              >
                <Undo2 size={14} /> {ui.btnUndo}
              </button>
              <button
                type="button"
                onClick={restartCurrent}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
              >
                <RotateCcw size={14} /> {ui.btnRestart}
              </button>
              {mode !== 'test' && (
                <button
                  type="button"
                  onClick={() => setShowHint(v => !v)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
                    showHint
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-amber-200'
                  }`}
                >
                  <Lightbulb size={14} /> {ui.btnHint}
                </button>
              )}
            </div>

            {/* On-screen D-Pad */}
            <div className="flex items-center gap-1.5">
              <span className="hidden md:inline text-[11px] text-slate-500 mr-2">{ui.controlsHint}</span>
              <button type="button" onClick={() => doMove(-1, 0)} aria-label="Left" className="p-2.5 rounded-xl bg-slate-800 hover:bg-cyan-500/25 border border-slate-700 text-slate-100 active:scale-95">
                <ChevronLeft size={16} />
              </button>
              <div className="flex flex-col gap-1">
                <button type="button" onClick={() => doMove(0, -1)} aria-label="Up" className="p-2 rounded-xl bg-slate-800 hover:bg-cyan-500/25 border border-slate-700 text-slate-100 active:scale-95">
                  <ArrowUp size={14} />
                </button>
                <button type="button" onClick={() => doMove(0, 1)} aria-label="Down" className="p-2 rounded-xl bg-slate-800 hover:bg-cyan-500/25 border border-slate-700 text-slate-100 active:scale-95">
                  <ArrowDown size={14} />
                </button>
              </div>
              <button type="button" onClick={() => doMove(1, 0)} aria-label="Right" className="p-2.5 rounded-xl bg-slate-800 hover:bg-cyan-500/25 border border-slate-700 text-slate-100 active:scale-95">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {showHint && mode !== 'test' && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/30 text-amber-100 text-xs sm:text-sm flex items-start gap-2.5">
              <Lightbulb size={17} className="text-amber-400 shrink-0 mt-0.5" />
              <span>{activeMeta.hint}</span>
            </div>
          )}
        </div>
      ) : (
        /* ==================== BUILT-IN LEVEL EDITOR ==================== */
        <div className="grid lg:grid-cols-12 gap-3.5 items-start">
          <div className="lg:col-span-8 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                value={editorTitle}
                onChange={e => setEditorTitle(e.target.value)}
                placeholder={ui.levelTitlePlaceholder}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white flex-1 min-w-[160px]"
              />
              <button
                type="button"
                onClick={checkEditorSolvability}
                data-testid="bugfeature-check-solvable"
                className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center gap-1.5"
              >
                <ShieldCheck size={14} /> {ui.btnCheckSolvable}
              </button>
              <button
                type="button"
                onClick={startEditorTest}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5"
              >
                <Play size={15} /> {ui.btnTestPlay}
              </button>
              <button
                type="button"
                onClick={handleCopyEditorCode}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5"
              >
                {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                {copiedCode ? ui.btnCopied : ui.btnLevelCode}
              </button>
              <button
                type="button"
                onClick={() => { setGuideTab('editor'); setGuideOpen(true) }}
                className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5"
              >
                <BookOpen size={14} /> {ui.btnGuideShort}
              </button>
              <button
                type="button"
                onClick={() => { setEditorEntities(DEFAULT_EDITOR_ENTITIES); setEditorCheck(null) }}
                className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300"
                title={ui.btnClear}
              >
                <Trash2 size={15} />
              </button>
            </div>

            {editorCheck && (
              <div
                data-testid="bugfeature-solvable-result"
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  editorCheck.ok
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                }`}
              >
                {editorCheck.ok ? <CheckCircle2 size={16} className="shrink-0" /> : <AlertTriangle size={16} className="shrink-0" />}
                <span>{editorCheck.msg}</span>
              </div>
            )}

            <div className="rounded-2xl border border-fuchsia-500/35 bg-[#050814] overflow-hidden h-[360px] sm:h-[440px]">
              <BugFeatureCanvas
                state={editorPreviewState}
                events={[]}
                eventTick={0}
                lang={gameLang}
                editorMode
                onCellClick={handleEditorCellClick}
              />
            </div>

            <div className="text-[11px] text-slate-400 flex flex-wrap justify-between gap-2 px-1">
              <span>{ui.editorTip}</span>
              <span>{ui.gridBadge}</span>
            </div>
          </div>

          {/* PALETTE & IMPORT */}
          <div className="lg:col-span-4 bg-slate-900/95 border border-slate-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">{ui.paletteTitle}</span>
              <button
                type="button"
                onClick={() => setBrush('erase')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  brush === 'erase' ? 'bg-rose-500 text-white border-rose-400' : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {ui.btnEraser}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">{ui.paletteObjects}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(NOUN_META) as NounId[]).map(n => {
                  const k: EntityKind = `obj:${n}`
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setBrush(k)}
                      className={`px-2 py-1.5 rounded-lg text-xs font-bold border text-left transition ${
                        brush === k ? 'bg-cyan-500/20 border-cyan-400 text-white' : 'bg-slate-950/70 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: NOUN_META[n].color }} />
                      {getLocalizedNoun(n, gameLang)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">{ui.paletteWordsOps}</div>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(OP_META) as OpId[]).map(op => {
                  const k: EntityKind = `w_op:${op}`
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setBrush(k)}
                      className={`px-2 py-1 rounded-md font-mono text-[11px] font-black border ${
                        brush === k ? 'border-white ring-1 ring-white' : 'border-slate-700'
                      }`}
                      style={{ background: OP_META[op].bg, color: OP_META[op].color }}
                    >
                      {OP_META[op].label}
                    </button>
                  )
                })}
                {(Object.keys(NOUN_META) as NounId[]).map(n => {
                  const k: EntityKind = `w_noun:${n}`
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setBrush(k)}
                      className={`px-2 py-1 rounded-md font-mono text-[11px] font-bold border ${
                        brush === k ? 'border-white ring-1 ring-white' : 'border-slate-700'
                      }`}
                      style={{ background: NOUN_META[n].bg, color: NOUN_META[n].color }}
                    >
                      {getLocalizedNoun(n, gameLang)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">{ui.paletteProps}</div>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(PROP_META) as PropId[]).map(p => {
                  const k: EntityKind = `w_prop:${p}`
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setBrush(k)}
                      className={`px-2 py-1 rounded-md font-mono text-[11px] font-bold border ${
                        brush === k ? 'border-white ring-1 ring-white' : 'border-slate-700'
                      }`}
                      style={{ background: PROP_META[p].bg, color: PROP_META[p].color }}
                    >
                      {getLocalizedProp(p, gameLang)}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* IMPORT FRIEND'S LEVEL CODE */}
            <div className="pt-2 border-t border-slate-800 space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">{ui.importTitle}</div>
              <div className="flex gap-1.5">
                <input
                  value={importCode}
                  onChange={e => setImportCode(e.target.value)}
                  placeholder={ui.importPlaceholder}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  disabled={!importCode.trim()}
                  onClick={handleLoadCode}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center gap-1"
                >
                  <Download size={13} /> {ui.btnImportPlay}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ОТДЕЛЬНОЕ МОДАЛЬНОЕ ОКНО: ГАЙД (100% RU / EN / KG) ==================== */}
      {guideOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="bugfeature-guide-modal"
          onClick={() => setGuideOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto bg-slate-900 border border-cyan-500/40 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                  <BookOpen size={18} />
                </div>
                <div>
                  <h2 className="font-display font-black text-lg text-white">{g.modalTitle}</h2>
                  <p className="text-xs text-slate-400">{g.modalSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
                aria-label={ui.btnClose}
              >
                <X size={18} />
              </button>
            </div>

            {/* Guide Tabs */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setGuideTab('rules')}
                data-testid="bugfeature-guide-rules-tab"
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
                  guideTab === 'rules'
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {g.tabRules}
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('editor')}
                data-testid="bugfeature-guide-editor-tab"
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
                  guideTab === 'editor'
                    ? 'bg-fuchsia-500 text-slate-950 border-fuchsia-400'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {g.tabEditor}
              </button>
            </div>

            {guideTab === 'rules' ? (
              <div className="space-y-3.5 text-xs sm:text-sm text-slate-200 leading-relaxed">
                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-cyan-300">{g.coreTitle}</div>
                  <p>
                    {g.coreBefore}
                    <code className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">{g.coreCode}</code>
                    {g.coreAfter}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {g.cards.map((card, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                      <div className={`font-mono font-bold ${card.colorClass}`}>{card.title}</div>
                      <p className="text-xs text-slate-400 mt-1">
                        {card.items.map((part, j) =>
                          part.bold ? <b key={j} className="text-slate-200">{part.bold}</b> : <span key={j}>{part.text}</span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="text-xs text-slate-400 flex flex-wrap gap-3 pt-1">
                  <span>{g.ctrlControls} <b className="text-white">{g.ctrlControlsVal}</b></span>
                  <span>{g.ctrlUndo} <b className="text-white">Z / Backspace</b></span>
                  <span>{g.ctrlRestart} <b className="text-white">R</b></span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-fuchsia-500/30 space-y-2">
                  <div className="font-bold text-fuchsia-300">{g.step1Title}</div>
                  <p className="text-xs text-slate-300">{g.step1Intro}</p>
                  <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                    {g.step1Bullets.map((b, i) => (
                      <li key={i}>
                        {b.before}<b>{b.bold}</b>{b.mid}
                        <code className="px-1 rounded bg-slate-800 text-cyan-300">{b.code}</code>
                        {b.after}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-cyan-300">{g.step2Title}</div>
                  <p className="text-xs text-slate-300">
                    {g.step2Before}
                    <code className="px-1 rounded bg-slate-800">{g.step2Code}</code>
                    {g.step2After}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-amber-300">{g.step3Title}</div>
                  <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                    {g.step3Bullets.map((b, i) => (
                      <li key={i}>
                        <b>{b.bold}</b>
                        {b.parts.map((p, j) =>
                          p.code ? <code key={j} className="px-1 rounded bg-slate-800">{p.code}</code> : <span key={j}>{p.text}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-emerald-500/30 space-y-1.5">
                  <div className="font-bold text-emerald-300">{g.step4Title}</div>
                  <p className="text-xs text-slate-300">
                    {g.step4Parts.map((p, j) =>
                      p.bold ? <b key={j}>{p.bold}</b> : <span key={j}>{p.text}</span>
                    )}
                  </p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => { setGuideOpen(false); setMode('editor') }}
                    className="px-4 py-2 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5"
                  >
                    <Wrench size={14} /> {g.btnGoToEditor}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
