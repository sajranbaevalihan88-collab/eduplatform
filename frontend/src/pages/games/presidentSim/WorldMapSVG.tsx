import { useRef, useState } from 'react'
import { CountryState } from './types'
import { WORLD_COUNTRIES } from './worldData'
import { COUNTRY_CAPITALS_XY, COUNTRY_GEO_PATHS, WORLD_BG_PATH } from './worldMapPaths'

export type MapMode = 'political' | 'relations' | 'gdp' | 'army'

interface Props {
  playerCountryId: string
  countries: Record<string, CountryState>
  selectedId: string | null
  onSelect: (id: string) => void
}

interface ViewBox {
  x: number
  y: number
  w: number
  h: number
}

const WORLD_VIEW: ViewBox = { x: 0, y: 10, w: 1000, h: 480 }
const CA_VIEW: ViewBox = { x: 540, y: 74, w: 260, h: 138 }

// Subtle visual offsets (in SVG units) for tightly packed capitals when zoomed in
const LABEL_OFFSET: Record<string, [number, number]> = {
  kg: [11, -3],
  uz: [-12, -1],
  tj: [2, 8],
  tm: [-8, 5],
  gb: [-8, -6],
  de: [6, -6],
  kr: [-6, -5],
  jp: [10, 4],
}

// Countries visible with labels even at 1x World View (prevents text clutter in Central Asia)
const WORLD_MAJOR_LABELS = new Set(['us', 'ru', 'cn', 'in', 'kz', 'kg', 'tr', 'ir', 'de', 'jp'])

function getFill(c: CountryState, isPlayer: boolean, mode: MapMode): string {
  if (c.annexedByPlayer) return '#fbbf24'
  if (mode === 'political') return c.color
  if (mode === 'relations') {
    if (isPlayer) return '#38bdf8'
    if (c.atWar) return '#dc2626'
    if (c.alliance) return '#2563eb'
    if (c.relations >= 45) return '#16a34a'
    if (c.relations >= 10) return '#65a30d'
    if (c.relations >= -25) return '#d97706'
    return '#b91c1c'
  }
  if (mode === 'gdp') {
    const t = Math.min(1, Math.log10(Math.max(10, c.gdp)) / 4.5)
    return t > 0.78 ? '#10b981' : t > 0.55 ? '#06b6d4' : t > 0.35 ? '#3b82f6' : '#475569'
  }
  const a = c.armyPower
  return a > 1200 ? '#dc2626' : a > 650 ? '#ea580c' : a > 250 ? '#ca8a04' : '#475569'
}

function clampView(v: ViewBox): ViewBox {
  const w = Math.max(150, Math.min(1000, v.w))
  const h = (w / 1000) * 480
  const x = Math.max(-20, Math.min(1020 - w, v.x))
  const y = Math.max(0, Math.min(490 - h, v.y))
  return { x, y, w, h }
}

export function WorldMapSVG({ playerCountryId, countries, selectedId, onSelect }: Props) {
  const [mapMode, setMapMode] = useState<MapMode>('political')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [vb, setVb] = useState<ViewBox>(WORLD_VIEW)
  const dragRef = useRef<{ startX: number; startY: number; startVb: ViewBox; moved: boolean } | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  const zoomLevel = 1000 / vb.w
  const isZoomed = zoomLevel >= 1.85
  const playerXY = COUNTRY_CAPITALS_XY[playerCountryId]
  const hovered = hoveredId ? countries[hoveredId] : null

  const zoomBy = (factor: number) => {
    setVb((prev) => {
      const nextW = prev.w * factor
      const nextH = (nextW / 1000) * 480
      const cx = prev.x + prev.w / 2
      const cy = prev.y + prev.h / 2
      return clampView({ x: cx - nextW / 2, y: cy - nextH / 2, w: nextW, h: nextH })
    })
  }

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    dragRef.current = { startX: e.clientX, startY: e.clientY, startVb: vb, moved: false }
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current
    const svg = svgRef.current
    if (!d || !svg) return
    const rect = svg.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const dxPx = e.clientX - d.startX
    const dyPx = e.clientY - d.startY
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) d.moved = true
    if (!d.moved) return
    const dxSvg = (dxPx / rect.width) * d.startVb.w
    const dySvg = (dyPx / rect.height) * d.startVb.h
    setVb(clampView({ ...d.startVb, x: d.startVb.x - dxSvg, y: d.startVb.y - dySvg }))
  }

  const onPointerUp = () => {
    dragRef.current = null
  }

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault()
    zoomBy(e.deltaY > 0 ? 1.18 : 0.84)
  }

  const strokeScale = 1 / Math.sqrt(zoomLevel)

  return (
    <div className="relative w-full h-full bg-[#06101f] overflow-hidden select-none flex flex-col">
      {/* Top-Left Map Mode Switcher */}
      <div className="absolute top-1.5 sm:top-2.5 left-1.5 sm:left-2.5 z-20 flex gap-0.5 sm:gap-1 bg-slate-900/90 border border-slate-700/80 p-0.5 sm:p-1 rounded-xl backdrop-blur max-w-[calc(100%-12px)] overflow-x-auto">
        {([
          ['political', '🗺️ Полит.'],
          ['relations', '🤝 Отнош.'],
          ['gdp', '💰 ВВП'],
          ['army', '⚔️ Армия'],
        ] as const).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMapMode(id)}
            className={`px-1.5 sm:px-2 py-1 rounded-lg text-[9px] sm:text-[10px] font-extrabold whitespace-nowrap transition ${
              mapMode === id ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Zoom & Region Focus Controls (bottom-right on mobile so zero overlap with Mode Switcher, top-right on desktop) */}
      <div className="absolute bottom-1.5 right-1.5 sm:bottom-auto sm:top-2.5 sm:right-2.5 z-20 flex items-center gap-0.5 sm:gap-1 bg-slate-900/90 border border-slate-700/80 p-0.5 sm:p-1 rounded-xl backdrop-blur">
        <button
          type="button"
          data-testid="map-focus-world"
          onClick={() => setVb(WORLD_VIEW)}
          className={`px-1.5 sm:px-2 py-1 rounded-lg text-[9px] sm:text-[10px] font-extrabold whitespace-nowrap transition ${
            !isZoomed ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          🌍 Мир
        </button>
        <button
          type="button"
          data-testid="map-focus-ca"
          onClick={() => setVb(CA_VIEW)}
          className={`px-1.5 sm:px-2 py-1 rounded-lg text-[9px] sm:text-[10px] font-extrabold whitespace-nowrap transition ${
            isZoomed ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          🏔️ <span className="hidden sm:inline">Фокус </span>ЦА
        </button>
        <button
          type="button"
          data-testid="map-zoom-in"
          onClick={() => zoomBy(0.74)}
          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-xs"
          title="Приблизить"
        >
          +
        </button>
        <button
          type="button"
          data-testid="map-zoom-out"
          onClick={() => zoomBy(1.35)}
          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-xs"
          title="Отдалить"
        >
          −
        </button>
      </div>

      {/* Hover Tooltip (below top-right zoom bar) */}
      {hovered && (
        <div className="absolute top-12 right-2.5 z-20 px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-700 text-white text-[11px] pointer-events-none shadow-lg space-y-0.5">
          <div className="font-extrabold flex items-center gap-1.5">
            <span>{hovered.flag}</span>
            <span>{hovered.name}</span>
            {hovered.id === playerCountryId && <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500 text-slate-950">ВЫ</span>}
            {hovered.annexedByPlayer && <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950">ВАША</span>}
          </div>
          <div className="text-slate-300">
            ВВП: <b>${hovered.gdp}B</b> · Армия: <b>{hovered.armyPower}</b> · Нас.: <b>{hovered.population}M</b>
          </div>
          {hovered.id !== playerCountryId && !hovered.annexedByPlayer && (
            <div className="text-[10px] text-slate-400">
              Отношения: <b className={hovered.relations >= 20 ? 'text-emerald-400' : hovered.relations < 0 ? 'text-rose-400' : 'text-amber-300'}>{hovered.relations}</b>
              {hovered.atWar ? ' · ⚔️ ВОЙНА' : hovered.alliance ? ' · 🛡️ СОЮЗ' : hovered.tradePact ? ' · 🚢 Торговля' : ''}
            </div>
          )}
        </div>
      )}

      {/* Real Natural Earth 110m Interactive World SVG Map */}
      <svg
        ref={svgRef}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onWheel={onWheel}
      >
        <defs>
          <radialGradient id="es4OceanGrad" cx="56%" cy="40%" r="72%">
            <stop offset="0%" stopColor="#0d2340" />
            <stop offset="100%" stopColor="#040b16" />
          </radialGradient>
          <pattern id="es4LatLonGrid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(56,189,248,0.06)" strokeWidth="0.7" />
          </pattern>
        </defs>

        {/* Ocean + Coordinate Graticule */}
        <rect x="-50" y="-20" width="1100" height="540" fill="url(#es4OceanGrad)" />
        <rect x="-50" y="-20" width="1100" height="540" fill="url(#es4LatLonGrid)" />

        {/* Real World Continents & 163 Background Countries (Natural Earth 110m) */}
        <path
          d={WORLD_BG_PATH}
          fill="#11223a"
          stroke="#1f3b5c"
          strokeWidth={0.55 * strokeScale}
          strokeLinejoin="round"
        />

        {/* Diplomatic / Trade / War Curved Routes from Player Capital */}
        {playerXY &&
          WORLD_COUNTRIES.map((seed) => {
            if (seed.id === playerCountryId) return null
            const c = countries[seed.id]
            const targetXY = COUNTRY_CAPITALS_XY[seed.id]
            if (!c || !targetXY || c.annexedByPlayer) return null
            if (!c.tradePact && !c.alliance && !c.atWar) return null
            const stroke = c.atWar ? '#ef4444' : c.alliance ? '#38bdf8' : '#fbbf24'
            const mx = (playerXY[0] + targetXY[0]) / 2
            const my = (playerXY[1] + targetXY[1]) / 2 - Math.min(28, Math.hypot(playerXY[0] - targetXY[0], playerXY[1] - targetXY[1]) * 0.16)
            return (
              <path
                key={`route-${seed.id}`}
                d={`M ${playerXY[0]} ${playerXY[1]} Q ${mx} ${my} ${targetXY[0]} ${targetXY[1]}`}
                fill="none"
                stroke={stroke}
                strokeWidth={(c.atWar ? 2.2 : 1.35) * strokeScale}
                strokeDasharray={`${4 * strokeScale} ${3 * strokeScale}`}
                opacity={0.85}
              />
            )
          })}

        {/* 16 Playable Countries — Real Geographic Natural Earth Polygons */}
        {WORLD_COUNTRIES.map((seed) => {
          const c = countries[seed.id]
          const geoPath = COUNTRY_GEO_PATHS[seed.id]
          if (!c || !geoPath) return null
          const isPlayer = seed.id === playerCountryId
          const isSelected = seed.id === selectedId
          const isHovered = seed.id === hoveredId
          const fill = getFill(c, isPlayer, mapMode)

          return (
            <g
              key={seed.id}
              data-testid={`map-country-${seed.id}`}
              onClick={() => {
                if (!dragRef.current?.moved) onSelect(seed.id)
              }}
              onMouseEnter={() => setHoveredId(seed.id)}
              onMouseLeave={() => setHoveredId(null)}
              className="cursor-pointer"
            >
              <path
                d={geoPath}
                fill={fill}
                fillOpacity={isSelected || isPlayer ? 0.94 : isHovered ? 0.88 : 0.78}
                stroke={isSelected ? '#ffffff' : isPlayer ? '#fde047' : c.atWar ? '#ef4444' : '#091426'}
                strokeWidth={(isSelected ? 1.8 : isPlayer ? 1.5 : 0.75) * strokeScale}
                strokeLinejoin="round"
              />
            </g>
          )
        })}

        {/* Capitals & Crisp Zoom-Scaled Labels Layer (always above borders) */}
        {WORLD_COUNTRIES.map((seed) => {
          const c = countries[seed.id]
          const xy = COUNTRY_CAPITALS_XY[seed.id]
          if (!c || !xy) return null
          const isPlayer = seed.id === playerCountryId
          const isSelected = seed.id === selectedId
          const isHovered = seed.id === hoveredId
          const showLabel = isZoomed || isPlayer || isSelected || isHovered || WORLD_MAJOR_LABELS.has(seed.id)
          const [ox, oy] = isZoomed ? (LABEL_OFFSET[seed.id] ?? [0, -5]) : [0, -6]
          const fontSize = (isZoomed ? 9.5 : 9.2) / Math.pow(zoomLevel, 0.72)
          const labelText = isZoomed
            ? `${seed.flag} ${seed.name}`
            : seed.id === 'kg'
              ? '🇰🇬 КР'
              : `${seed.flag} ${seed.name}`

          return (
            <g
              key={`lbl-${seed.id}`}
              className="pointer-events-none"
            >
              {/* Capital Dot */}
              <circle
                cx={xy[0]}
                cy={xy[1]}
                r={(isPlayer ? 3.6 : isSelected ? 3.1 : 2.2) * strokeScale}
                fill={isPlayer ? '#fde047' : c.atWar ? '#ef4444' : '#ffffff'}
                stroke="#06101f"
                strokeWidth={0.85 * strokeScale}
              />
              {showLabel && (
                <text
                  x={xy[0] + ox * strokeScale}
                  y={xy[1] + (oy - (isPlayer ? 2 : 0)) * strokeScale}
                  textAnchor="middle"
                  fill={isPlayer ? '#fef08a' : '#f8fafc'}
                  fontSize={fontSize}
                  fontWeight="800"
                  paintOrder="stroke"
                  stroke="#040b16"
                  strokeWidth={2.4 * strokeScale}
                  strokeLinejoin="round"
                >
                  {labelText}
                </text>
              )}
              {c.atWar && (
                <text
                  x={xy[0]}
                  y={xy[1] + 9 * strokeScale}
                  textAnchor="middle"
                  fill="#fca5a5"
                  fontSize={fontSize * 0.9}
                  fontWeight="900"
                  paintOrder="stroke"
                  stroke="#040b16"
                  strokeWidth={2 * strokeScale}
                >
                  ⚔️ {c.warScore}%
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {/* Bottom Legend (desktop/tablet; hidden on compact mobile so map stays unobstructed) */}
      <div className="hidden sm:flex absolute bottom-2 left-2.5 z-10 flex-wrap gap-2 px-2.5 py-1 rounded-xl bg-slate-900/85 border border-slate-800 text-[10px] text-slate-300 pointer-events-none">
        <span>🟡 Ваша страна</span>
        <span>--- <b className="text-amber-400">Торговля</b></span>
        <span>--- <b className="text-sky-400">Союз</b></span>
        <span>--- <b className="text-rose-400">Война</b></span>
        <span className="hidden sm:inline text-slate-400">· Колёсико/перетаскивание или «🏔️ Фокус ЦА»</span>
      </div>
    </div>
  )
}
