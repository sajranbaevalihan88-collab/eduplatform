import { useEffect, useRef } from 'react'
import {
  getObjNoun, getWordLabel, isWordEntity,
  type EntityKind, type GameEvent, type GameLang, type GameState, type GridEntity, type NounId,
} from './bugFeatureEngine'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  color: string
  size: number
  age: number
  ttl: number
}

interface VisualPos {
  x: number
  y: number
}

interface A11yPalette {
  outer: string
  board: string
  grid: string
  border: string
  tileBg: string
  tileBgActive: string
  tileFg: string
  tileFgActive: string
  tileStroke: string
}

interface Props {
  state: GameState
  events: GameEvent[]
  eventTick: number
  lang?: GameLang
  onSwipeMove?: (dx: number, dy: number) => void
  editorMode?: boolean
  onCellClick?: (x: number, y: number, rightClick?: boolean) => void
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function readA11yPalette(): A11yPalette | null {
  if (typeof document === 'undefined') return null
  const root = document.documentElement
  if (!root.classList.contains('poor-vision')) return null
  const scheme = root.getAttribute('data-a11y-scheme') || 'wb'
  if (scheme === 'yb') {
    return { outer: '#14130e', board: '#1e1c14', grid: 'rgba(253,224,71,0.28)', border: '#facc15', tileBg: '#29261b', tileBgActive: '#facc15', tileFg: '#fde047', tileFgActive: '#14130e', tileStroke: '#fde047' }
  }
  if (scheme === 'bw') {
    return { outer: '#0c1017', board: '#151b26', grid: 'rgba(248,250,252,0.22)', border: '#f8fafc', tileBg: '#1e2736', tileBgActive: '#f8fafc', tileFg: '#e2e8f0', tileFgActive: '#0c1017', tileStroke: '#f8fafc' }
  }
  if (scheme === 'blue') {
    return { outer: '#dcecfd', board: '#f4f9ff', grid: 'rgba(11,37,69,0.20)', border: '#0f3b75', tileBg: '#dcecfd', tileBgActive: '#0f3b75', tileFg: '#0b2545', tileFgActive: '#ffffff', tileStroke: '#0f3b75' }
  }
  return { outer: '#eef2f7', board: '#ffffff', grid: 'rgba(15,23,42,0.20)', border: '#0f172a', tileBg: '#e2e8f0', tileBgActive: '#0f172a', tileFg: '#0f172a', tileFgActive: '#ffffff', tileStroke: '#0f172a' }
}

export default function BugFeatureCanvas({
  state,
  events,
  eventTick,
  lang = 'ru',
  onSwipeMove,
  editorMode = false,
  onCellClick,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<GameState>(state)
  stateRef.current = state
  const langRef = useRef<GameLang>(lang)
  langRef.current = lang

  const visualMapRef = useRef<Map<number, VisualPos>>(new Map())
  const particlesRef = useRef<Particle[]>([])
  const shakeRef = useRef<number>(0)
  const hoverCellRef = useRef<{ x: number; y: number } | null>(null)

  const swipeStartRef = useRef<{ x: number; y: number } | null>(null)
  const onSwipeRef = useRef(onSwipeMove)
  onSwipeRef.current = onSwipeMove
  const onCellClickRef = useRef(onCellClick)
  onCellClickRef.current = onCellClick
  const editorModeRef = useRef(editorMode)
  editorModeRef.current = editorMode

  // Reset visual lerp map on fresh level (moves === 0)
  useEffect(() => {
    if (state.moves === 0) {
      const m = new Map<number, VisualPos>()
      for (const e of state.entities) m.set(e.id, { x: e.x, y: e.y })
      visualMapRef.current = m
      particlesRef.current = []
      shakeRef.current = 0
    }
  }, [state.moves, state.width, state.height, state.entities])

  // Spawn particles & camera shake on discrete game events
  useEffect(() => {
    if (!events || events.length === 0) return
    const parts = particlesRef.current
    for (const ev of events) {
      if (ev.type === 'step') continue
      const count =
        ev.type === 'win' ? 28
          : ev.type === 'transform' ? 12
          : ev.type === 'kill' ? 18
          : ev.type === 'open' || ev.type === 'sink' ? 14
          : ev.type === 'tele' ? 14
          : ev.type === 'rule' ? 10
          : 4
      if (ev.type === 'kill' || ev.type === 'transform' || ev.type === 'open') {
        shakeRef.current = Math.max(shakeRef.current, ev.type === 'kill' ? 8 : 4)
      }
      const color =
        ev.color ||
        (ev.type === 'win' ? '#facc15' : ev.type === 'push' ? '#38bdf8' : '#a78bfa')
      for (let i = 0; i < count; i++) {
        if (parts.length > 90) break
        const angle = Math.random() * Math.PI * 2
        const spd = (ev.type === 'win' ? 1.8 : 1.0) + Math.random() * 3.2
        parts.push({
          x: ev.x + 0.5,
          y: ev.y + 0.5,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          color: ev.type === 'win'
            ? ['#facc15', '#22d3ee', '#34d399', '#e879f9', '#fb923c'][i % 5]
            : color,
          size: ev.type === 'win' ? 4 + Math.random() * 3.5 : 2.5 + Math.random() * 2.5,
          age: 0,
          ttl: (ev.type === 'win' ? 0.85 : 0.42) + Math.random() * 0.3,
        })
      }
    }
  }, [eventTick]) // eslint-disable-line react-hooks/exhaustive-deps

  // Zero-lag 60 FPS Canvas render loop:
  // • ZERO ctx.shadowBlur calls (uses fast soft alpha halos instead of 1800 Gaussian blurs/sec)
  // • ZERO parseRules() in RAF (uses cached state.propsByNoun)
  // • ZERO DOM layout reads in RAF (ResizeObserver + MutationObserver for a11y)
  // • Cached sorted entity list & wallSet (rebuilt ONLY when state reference changes)
  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0
    let paused = document.hidden

    // Cached layout metrics (updated ONLY via ResizeObserver)
    let cw = Math.max(300, container.clientWidth)
    let ch = Math.max(240, container.clientHeight)
    let dpr = Math.min(window.devicePixelRatio || 1, 1.75)

    const syncCanvasSize = () => {
      cw = Math.max(300, container.clientWidth)
      ch = Math.max(240, container.clientHeight)
      dpr = Math.min(window.devicePixelRatio || 1, 1.75)
      const pw = Math.round(cw * dpr)
      const ph = Math.round(ch * dpr)
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw
        canvas.height = ph
      }
    }
    syncCanvasSize()

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncCanvasSize)
      ro.observe(container)
    }

    // Cached a11y palette (updated ONLY when html class or data-a11y-scheme changes)
    let a11y: A11yPalette | null = readA11yPalette()
    const mo = new MutationObserver(() => { a11y = readA11yPalette() })
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-a11y-scheme'] })

    const onVis = () => {
      paused = document.hidden
      if (!paused) lastTime = performance.now()
    }
    document.addEventListener('visibilitychange', onVis)

    // Cached per-state derived data (wallSet + render-layer-sorted entities + stacked-cell badges)
    let cachedState: GameState | null = null
    let cachedWallSet = new Set<string>()
    let cachedOrdered: GridEntity[] = []
    let cachedStackedBadges: Array<{ x: number; y: number; under: GridEntity }> = []

    const ensureStateCache = (s: GameState) => {
      if (cachedState === s) return
      cachedState = s
      const ws = new Set<string>()
      for (const e of s.entities) {
        if (e.kind === 'obj:wall') ws.add(`${e.x},${e.y}`)
      }
      cachedWallSet = ws
      const propsByNoun = s.propsByNoun
      const priority = (e: GridEntity) => {
        const n = getObjNoun(e.kind)
        if (n) {
          if (propsByNoun[n]?.has('you')) return 4
          if (n === 'lava' || n === 'wall' || n === 'portal' || n === 'laser' || n === 'door') return 1
          return 2
        }
        return 3
      }
      cachedOrdered = [...s.entities].sort((a, b) => priority(a) - priority(b))

      // Находим клетки с наложением (например, баг/ключ/куб под словесным блоком или под игроком),
      // чтобы всегда рисовать чёткий мини-индикатор в углу клетки и объекты никогда «не пропадали»!
      const byCell = new Map<string, GridEntity[]>()
      for (const e of cachedOrdered) {
        const k = `${e.x},${e.y}`
        const list = byCell.get(k)
        if (list) list.push(e)
        else byCell.set(k, [e])
      }
      const badges: Array<{ x: number; y: number; under: GridEntity }> = []
      for (const list of byCell.values()) {
        if (list.length < 2) continue
        const top = list[list.length - 1]
        // Показываем самый важный скрытый объект под верхним тайлом
        for (let idx = list.length - 2; idx >= 0; idx--) {
          const u = list[idx]
          if (u.kind === top.kind) continue
          badges.push({ x: top.x, y: top.y, under: u })
          break
        }
      }
      cachedStackedBadges = badges

      // Prune dead visual entries only when state changes (not 60×/sec)
      const vMap = visualMapRef.current
      if (vMap.size > s.entities.length) {
        const alive = new Set<number>()
        for (const e of s.entities) alive.add(e.id)
        for (const id of vMap.keys()) {
          if (!alive.has(id)) vMap.delete(id)
        }
      }
    }

    const drawSoftGlow = (cx: number, cy: number, r: number, color: string, alpha = 0.22) => {
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    const drawObjectSprite = (
      kind: NounId,
      cx: number,
      cy: number,
      tile: number,
      dir: 'up' | 'down' | 'left' | 'right',
      props: Set<string>,
      wallSet: Set<string>,
      gx: number,
      gy: number
    ) => {
      const isWin = props.has('win')
      const isYou = props.has('you')
      const isFloat = props.has('float')
      const isKill = props.has('kill')
      const isStop = props.has('stop')
      const isTele = props.has('tele')
      const isPull = props.has('pull')
      const isSwap = props.has('swap')

      const bob = isFloat ? Math.sin(elapsed * 4.5 + gx) * (tile * 0.08) - tile * 0.06 : 0
      const y = cy + bob

      if (isWin) {
        ctx.save()
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + Math.sin(elapsed * 5) * 0.25})`
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(cx, y, tile * 0.44, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }
      if (isPull) {
        ctx.save()
        ctx.strokeStyle = `rgba(163, 230, 53, ${0.5 + Math.sin(elapsed * 4) * 0.2})`
        ctx.lineWidth = 2
        ctx.setLineDash([4, 3])
        drawRoundedRect(ctx, cx - tile * 0.44, y - tile * 0.44, tile * 0.88, tile * 0.88, 6)
        ctx.stroke()
        ctx.restore()
      }
      if (isSwap) {
        ctx.save()
        const rot = elapsed * 2.4
        ctx.strokeStyle = `rgba(45, 212, 191, ${0.65 + Math.sin(elapsed * 5) * 0.25})`
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.arc(cx, y, tile * 0.43, rot, rot + Math.PI * 0.72)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(cx, y, tile * 0.43, rot + Math.PI, rot + Math.PI * 1.72)
        ctx.stroke()
        ctx.restore()
      }
      if (isFloat) {
        ctx.save()
        ctx.fillStyle = 'rgba(34, 211, 238, 0.24)'
        ctx.beginPath()
        ctx.ellipse(cx, cy + tile * 0.36, tile * 0.28, tile * 0.09, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      if (kind === 'wall') {
        const s = tile
        const x0 = cx - s / 2
        const y0 = cy - s / 2
        ctx.save()
        ctx.globalAlpha = isStop ? 1 : 0.38
        ctx.fillStyle = isStop ? '#1e293b' : '#0f172a'
        ctx.fillRect(x0 + 1, y0 + 1, s - 2, s - 2)
        ctx.fillStyle = isStop ? '#334155' : '#1e293b'
        ctx.fillRect(x0 + 5, y0 + 5, s - 10, s - 10)
        ctx.strokeStyle = isStop ? '#64748b' : '#38bdf8'
        ctx.lineWidth = isStop ? 2.5 : 1.5
        if (!isStop) ctx.setLineDash([4, 3])
        ctx.beginPath()
        if (!wallSet.has(`${gx},${gy - 1}`)) { ctx.moveTo(x0 + 1, y0 + 1); ctx.lineTo(x0 + s - 1, y0 + 1) }
        if (!wallSet.has(`${gx},${gy + 1}`)) { ctx.moveTo(x0 + 1, y0 + s - 1); ctx.lineTo(x0 + s - 1, y0 + s - 1) }
        if (!wallSet.has(`${gx - 1},${gy}`)) { ctx.moveTo(x0 + 1, y0 + 1); ctx.lineTo(x0 + 1, y0 + s - 1) }
        if (!wallSet.has(`${gx + 1},${gy}`)) { ctx.moveTo(x0 + s - 1, y0 + 1); ctx.lineTo(x0 + s - 1, y0 + s - 1) }
        ctx.stroke()
        ctx.restore()
        return
      }

      if (kind === 'bot') {
        const r = tile * 0.36
        if (isYou && !a11y) drawSoftGlow(cx, y, r * 1.38, '#22d3ee', 0.22)
        ctx.save()
        ctx.strokeStyle = '#67e8f9'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(cx, y - r)
        ctx.lineTo(cx, y - r - tile * 0.1)
        ctx.stroke()
        ctx.fillStyle = '#fde047'
        ctx.beginPath()
        ctx.arc(cx, y - r - tile * 0.11, tile * 0.055, 0, Math.PI * 2)
        ctx.fill()
        drawRoundedRect(ctx, cx - r, y - r * 0.92, r * 2, r * 1.84, r * 0.42)
        ctx.fillStyle = '#0891b2'
        ctx.fill()
        ctx.strokeStyle = '#67e8f9'
        ctx.lineWidth = 2
        ctx.stroke()
        drawRoundedRect(ctx, cx - r * 0.72, y - r * 0.45, r * 1.44, r * 0.76, r * 0.22)
        ctx.fillStyle = '#020617'
        ctx.fill()
        const blink = Math.sin(elapsed * 1.9) > 0.96
        const exOff = dir === 'right' ? r * 0.14 : dir === 'left' ? -r * 0.14 : 0
        const eyOff = dir === 'down' ? r * 0.1 : dir === 'up' ? -r * 0.1 : 0
        ctx.fillStyle = '#22d3ee'
        const eyeH = blink ? 2 : r * 0.28
        ctx.fillRect(cx - r * 0.36 + exOff, y - r * 0.18 + eyOff, r * 0.22, eyeH)
        ctx.fillRect(cx + r * 0.14 + exOff, y - r * 0.18 + eyOff, r * 0.22, eyeH)
        ctx.restore()
        return
      }

      if (kind === 'flag') {
        const s = tile * 0.38
        if (!a11y) drawSoftGlow(cx, y, s * 1.25, '#facc15', 0.2)
        ctx.save()
        ctx.strokeStyle = a11y ? '#b45309' : '#fef08a'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(cx - s * 0.55, y + s * 0.9)
        ctx.lineTo(cx - s * 0.55, y - s * 0.85)
        ctx.stroke()
        const wave = Math.sin(elapsed * 5 + gx) * (s * 0.14)
        ctx.fillStyle = '#facc15'
        ctx.beginPath()
        ctx.moveTo(cx - s * 0.5, y - s * 0.82)
        ctx.lineTo(cx + s * 0.78, y - s * 0.35 + wave)
        ctx.lineTo(cx - s * 0.5, y + s * 0.15)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = '#ca8a04'
        ctx.fillRect(cx - s * 0.8, y + s * 0.78, s * 0.6, s * 0.18)
        ctx.restore()
        return
      }

      if (kind === 'box') {
        const r = tile * 0.36
        if (isYou && !a11y) drawSoftGlow(cx, y, r * 1.35, '#38bdf8', 0.22)
        ctx.save()
        drawRoundedRect(ctx, cx - r, y - r, r * 2, r * 2, r * 0.22)
        ctx.fillStyle = '#9a3412'
        ctx.fill()
        ctx.strokeStyle = isYou ? '#38bdf8' : '#fb923c'
        ctx.lineWidth = 2.5
        ctx.stroke()
        ctx.strokeStyle = 'rgba(253, 186, 116, 0.55)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(cx - r * 0.6, y - r * 0.6)
        ctx.lineTo(cx + r * 0.6, y + r * 0.6)
        ctx.moveTo(cx + r * 0.6, y - r * 0.6)
        ctx.lineTo(cx - r * 0.6, y + r * 0.6)
        ctx.stroke()
        if (isYou) {
          ctx.fillStyle = '#e0f2fe'
          ctx.fillRect(cx - r * 0.38, y - r * 0.14, r * 0.24, r * 0.24)
          ctx.fillRect(cx + r * 0.14, y - r * 0.14, r * 0.24, r * 0.24)
        }
        ctx.restore()
        return
      }

      if (kind === 'laser') {
        const s = tile
        ctx.save()
        if (isKill) {
          const pulse = 0.72 + Math.sin(elapsed * 10 + gy) * 0.22
          ctx.fillStyle = `rgba(244, 63, 94, ${0.26 * pulse})`
          ctx.fillRect(cx - s * 0.32, cy - s * 0.5, s * 0.64, s)
          ctx.fillStyle = `rgba(251, 113, 133, ${0.38 * pulse})`
          ctx.fillRect(cx - s * 0.14, cy - s * 0.5, s * 0.28, s)
          ctx.strokeStyle = '#fb7185'
          ctx.lineWidth = 3.5
          ctx.beginPath()
          ctx.moveTo(cx, cy - s * 0.5)
          ctx.lineTo(cx + Math.sin(elapsed * 18 + gy) * 2.2, cy)
          ctx.lineTo(cx, cy + s * 0.5)
          ctx.stroke()
          ctx.strokeStyle = '#ffe4e6'
          ctx.lineWidth = 1.4
          ctx.stroke()
        } else {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
          ctx.setLineDash([3, 4])
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(cx, cy - s * 0.45)
          ctx.lineTo(cx, cy + s * 0.45)
          ctx.stroke()
        }
        ctx.restore()
        return
      }

      if (kind === 'lava') {
        const s = tile
        ctx.save()
        ctx.fillStyle = '#7c2d12'
        ctx.fillRect(cx - s / 2 + 1, cy - s / 2 + 1, s - 2, s - 2)
        const wave = Math.sin(elapsed * 3.5 + gx * 0.9 + gy * 1.1)
        ctx.fillStyle = '#ea580c'
        ctx.fillRect(cx - s / 2 + 3, cy - s / 2 + 3, s - 6, s - 6)
        ctx.fillStyle = '#facc15'
        ctx.globalAlpha = 0.55 + wave * 0.25
        ctx.beginPath()
        ctx.arc(cx + wave * s * 0.14, cy - wave * s * 0.1, s * 0.13, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(cx - wave * s * 0.16, cy + s * 0.15, s * 0.08, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
        return
      }

      if (kind === 'door') {
        const r = tile * 0.4
        ctx.save()
        drawRoundedRect(ctx, cx - r, cy - r, r * 2, r * 2, 5)
        ctx.fillStyle = '#065f46'
        ctx.fill()
        ctx.strokeStyle = '#34d399'
        ctx.lineWidth = 2.5
        ctx.stroke()
        ctx.fillStyle = '#a7f3d0'
        ctx.beginPath()
        ctx.arc(cx, cy - r * 0.14, r * 0.24, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillRect(cx - r * 0.1, cy - r * 0.05, r * 0.2, r * 0.44)
        ctx.restore()
        return
      }

      if (kind === 'key') {
        const r = tile * 0.34
        if (!a11y) drawSoftGlow(cx, y, r * 1.25, '#fde047', 0.18)
        ctx.save()
        ctx.strokeStyle = '#eab308'
        ctx.lineWidth = 3.2
        ctx.beginPath()
        ctx.arc(cx - r * 0.35, y, r * 0.36, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(cx, y)
        ctx.lineTo(cx + r * 0.78, y)
        ctx.lineTo(cx + r * 0.78, y + r * 0.34)
        ctx.moveTo(cx + r * 0.45, y)
        ctx.lineTo(cx + r * 0.45, y + r * 0.26)
        ctx.stroke()
        ctx.restore()
        return
      }

      if (kind === 'bug') {
        const r = tile * 0.34
        const glitch = Math.sin(elapsed * 11 + gx * 3) > 0.9 ? 2.5 : 0
        if (!a11y) drawSoftGlow(cx, y, r * 1.28, isWin ? '#facc15' : '#e879f9', 0.18)
        ctx.save()
        ctx.strokeStyle = isWin ? '#fde047' : '#f0abfc'
        ctx.lineWidth = 2
        for (const dy of [-0.35, 0, 0.35]) {
          ctx.beginPath()
          ctx.moveTo(cx - r * 1.1, y + dy * r)
          ctx.lineTo(cx + r * 1.1, y + dy * r)
          ctx.stroke()
        }
        ctx.fillStyle = isWin ? '#ca8a04' : '#a21caf'
        ctx.beginPath()
        ctx.ellipse(cx + glitch, y, r * 0.76, r * 0.92, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = isWin ? '#fef08a' : '#f5d0fe'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(cx - r * 0.3 + glitch, y - r * 0.38, r * 0.2, r * 0.2)
        ctx.fillRect(cx + r * 0.1 + glitch, y - r * 0.38, r * 0.2, r * 0.2)
        ctx.restore()
        return
      }

      if (kind === 'portal') {
        const r = tile * 0.38
        if (isTele && !a11y) drawSoftGlow(cx, cy, r * 1.35, '#a78bfa', 0.22)
        ctx.save()
        const spin = elapsed * (isTele ? 3.5 : 0.6)
        ctx.strokeStyle = isTele ? '#c084fc' : '#4c1d95'
        ctx.lineWidth = 3.5
        ctx.beginPath()
        ctx.arc(cx, cy, r, spin, spin + Math.PI * 1.55)
        ctx.stroke()
        ctx.strokeStyle = isTele ? '#38bdf8' : '#312e81'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(cx, cy, r * 0.62, -spin * 1.4, -spin * 1.4 + Math.PI * 1.4)
        ctx.stroke()
        if (isTele) {
          ctx.fillStyle = 'rgba(192, 132, 252, 0.25)'
          ctx.beginPath()
          ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
    }

    const drawWordTile = (
      kind: EntityKind,
      cx: number,
      cy: number,
      tile: number,
      active: boolean
    ) => {
      const meta = getWordLabel(kind, langRef.current)
      const pad = Math.max(2, tile * 0.07)
      const w = tile - pad * 2
      const h = tile - pad * 2
      const x = cx - w / 2
      const y = cy - h / 2
      const rad = Math.max(5, tile * 0.16)

      ctx.save()
      // Быстрая замена ctx.shadowBlur: полупрозрачный внешний неоновый ореол без GPU blur pass!
      if (active && !a11y) {
        ctx.globalAlpha = 0.24
        drawRoundedRect(ctx, x - 2.5, y - 2.5, w + 5, h + 5, rad + 2)
        ctx.fillStyle = meta.color
        ctx.fill()
      }
      ctx.globalAlpha = a11y ? (active ? 1 : 0.85) : (active ? 1 : 0.7)
      drawRoundedRect(ctx, x, y, w, h, rad)
      ctx.fillStyle = a11y ? (active ? a11y.tileBgActive : a11y.tileBg) : meta.bg
      ctx.fill()
      ctx.strokeStyle = a11y ? a11y.tileStroke : (active ? meta.color : '#475569')
      ctx.lineWidth = a11y ? (active ? 3 : 2) : (active ? 2.4 : 1.4)
      ctx.stroke()

      const txt = meta.label
      let fontSize = Math.floor(tile * (txt.length <= 2 ? 0.42 : txt.length <= 4 ? 0.27 : txt.length <= 6 ? 0.21 : 0.175))
      fontSize = Math.max(10, fontSize)
      ctx.font = `900 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = a11y ? (active ? a11y.tileFgActive : a11y.tileFg) : (active ? meta.color : '#cbd5e1')
      ctx.fillText(txt, cx, cy + 0.5, w - 5)
      ctx.restore()
    }

    const render = (now: number) => {
      rafId = requestAnimationFrame(render)
      if (paused) return

      const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000))
      lastTime = now
      elapsed += dt

      const s = stateRef.current
      ensureStateCache(s)

      const pad = 16
      const tile = Math.floor(Math.min((cw - pad * 2) / s.width, (ch - pad * 2) / s.height))
      const boardW = tile * s.width
      const boardH = tile * s.height
      const ox = Math.floor((cw - boardW) / 2)
      const oy = Math.floor((ch - boardH) / 2)

      // Smooth lerp entity visual coordinates
      const lerpAlpha = 1 - Math.exp(-26 * dt)
      const vMap = visualMapRef.current
      for (let i = 0; i < s.entities.length; i++) {
        const e = s.entities[i]
        const cur = vMap.get(e.id)
        if (!cur) {
          vMap.set(e.id, { x: e.x, y: e.y })
        } else {
          const dx = e.x - cur.x
          const dy = e.y - cur.y
          if (dx * dx + dy * dy > 4.84) {
            cur.x = e.x
            cur.y = e.y
          } else if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
            cur.x += dx * lerpAlpha
            cur.y += dy * lerpAlpha
          } else {
            cur.x = e.x
            cur.y = e.y
          }
        }
      }

      // Camera shake decay
      let shakeX = 0
      let shakeY = 0
      if (shakeRef.current > 0.1) {
        shakeX = (Math.random() - 0.5) * shakeRef.current
        shakeY = (Math.random() - 0.5) * shakeRef.current
        shakeRef.current *= Math.exp(-12 * dt)
      } else {
        shakeRef.current = 0
      }

      ctx.save()
      ctx.scale(dpr, dpr)

      ctx.fillStyle = a11y ? a11y.outer : '#050814'
      ctx.fillRect(0, 0, cw, ch)

      ctx.translate(ox + shakeX, oy + shakeY)

      // Board background & batched grid lines (1 stroke call instead of 18!)
      drawRoundedRect(ctx, -4, -4, boardW + 8, boardH + 8, 12)
      ctx.fillStyle = a11y ? a11y.board : '#090f20'
      ctx.fill()
      ctx.strokeStyle = a11y ? a11y.border : 'rgba(56, 189, 248, 0.25)'
      ctx.lineWidth = a11y ? 3 : 2
      ctx.stroke()

      ctx.strokeStyle = a11y ? a11y.grid : 'rgba(30, 41, 59, 0.65)'
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let gx = 1; gx < s.width; gx++) {
        ctx.moveTo(gx * tile, 0)
        ctx.lineTo(gx * tile, boardH)
      }
      for (let gy = 1; gy < s.height; gy++) {
        ctx.moveTo(0, gy * tile)
        ctx.lineTo(boardW, gy * tile)
      }
      ctx.stroke()

      if (editorModeRef.current && hoverCellRef.current) {
        const hc = hoverCellRef.current
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)'
        ctx.fillRect(hc.x * tile, hc.y * tile, tile, tile)
        ctx.strokeStyle = '#38bdf8'
        ctx.lineWidth = 2
        ctx.strokeRect(hc.x * tile + 1, hc.y * tile + 1, tile - 2, tile - 2)
      }

      const propsByNoun = s.propsByNoun
      for (let i = 0; i < cachedOrdered.length; i++) {
        const e = cachedOrdered[i]
        const vp = vMap.get(e.id)
        const cx = ((vp ? vp.x : e.x) + 0.5) * tile
        const cy = ((vp ? vp.y : e.y) + 0.5) * tile
        if (isWordEntity(e.kind)) {
          drawWordTile(e.kind, cx, cy, tile, s.activeWordIds.has(e.id))
        } else {
          const noun = getObjNoun(e.kind)!
          drawObjectSprite(noun, cx, cy, tile, e.dir, propsByNoun[noun], cachedWallSet, e.x, e.y)
        }
      }

      // Мини-бейджи для объектов, лежащих под словесными блоками или под героем (чтобы ничего не скрывалось!)
      if (cachedStackedBadges.length > 0) {
        for (let i = 0; i < cachedStackedBadges.length; i++) {
          const b = cachedStackedBadges[i]
          const bx = (b.x + 0.77) * tile
          const by = (b.y + 0.23) * tile
          const br = Math.max(8, tile * 0.24)
          ctx.save()
          ctx.fillStyle = a11y ? a11y.board : '#070d1f'
          ctx.beginPath()
          ctx.arc(bx, by, br, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = a11y ? a11y.border : '#38bdf8'
          ctx.lineWidth = 1.8
          ctx.stroke()
          ctx.restore()
          if (isWordEntity(b.under.kind)) {
            drawWordTile(b.under.kind, bx, by, tile * 0.5, s.activeWordIds.has(b.under.id))
          } else {
            const uNoun = getObjNoun(b.under.kind)!
            drawObjectSprite(uNoun, bx, by, tile * 0.48, b.under.dir, propsByNoun[uNoun], cachedWallSet, b.x, b.y)
          }
        }
      }

      // Particles
      const parts = particlesRef.current
      if (parts.length > 0) {
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i]
          p.age += dt
          if (p.age >= p.ttl) {
            parts.splice(i, 1)
            continue
          }
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.vx *= 0.96
          p.vy *= 0.96
          ctx.globalAlpha = 1 - p.age / p.ttl
          ctx.fillStyle = p.color
          ctx.fillRect(p.x * tile - p.size / 2, p.y * tile - p.size / 2, p.size, p.size)
        }
        ctx.globalAlpha = 1
      }

      ctx.restore()
    }

    rafId = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(rafId)
      ro?.disconnect()
      mo.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  const getGridCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const s = stateRef.current
    const pad = 16
    const tile = Math.floor(Math.min((rect.width - pad * 2) / s.width, (rect.height - pad * 2) / s.height))
    const ox = Math.floor((rect.width - tile * s.width) / 2)
    const oy = Math.floor((rect.height - tile * s.height) / 2)
    const gx = Math.floor((clientX - rect.left - ox) / tile)
    const gy = Math.floor((clientY - rect.top - oy) / tile)
    if (gx < 0 || gx >= s.width || gy < 0 || gy >= s.height) return null
    return { x: gx, y: gy }
  }

  return (
    <div
      ref={containerRef}
      data-testid="bugfeature-canvas-wrap"
      className="w-full h-full min-h-[340px] sm:min-h-[440px] select-none touch-none relative"
      onPointerMove={e => {
        if (editorModeRef.current) {
          hoverCellRef.current = getGridCoords(e.clientX, e.clientY)
        }
      }}
      onPointerLeave={() => { hoverCellRef.current = null }}
      onPointerDown={e => {
        if (editorModeRef.current) {
          const cell = getGridCoords(e.clientX, e.clientY)
          if (cell) onCellClickRef.current?.(cell.x, cell.y, e.button === 2)
          return
        }
        swipeStartRef.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={e => {
        if (editorModeRef.current || !swipeStartRef.current) return
        const dx = e.clientX - swipeStartRef.current.x
        const dy = e.clientY - swipeStartRef.current.y
        swipeStartRef.current = null
        if (Math.hypot(dx, dy) < 22) return
        if (Math.abs(dx) > Math.abs(dy)) onSwipeRef.current?.(dx > 0 ? 1 : -1, 0)
        else onSwipeRef.current?.(0, dy > 0 ? 1 : -1)
      }}
      onContextMenu={e => {
        if (editorModeRef.current) e.preventDefault()
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block rounded-2xl" />
    </div>
  )
}
