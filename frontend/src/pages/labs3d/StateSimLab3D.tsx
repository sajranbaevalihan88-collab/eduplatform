import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  Activity, AlertTriangle, ArrowLeft, BarChart3, Building2, CheckCircle2,
  FastForward, Landmark, PanelRightClose, PanelRightOpen, Pause, Play,
  RotateCcw, ShoppingBasket, Sliders, Sparkles, Tag, Undo2, Volume2, VolumeX, Zap,
} from 'lucide-react'
import { Lab3DContext, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { loadCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { LabLMSBar } from './components/LabLMSBar'
import { makeVolcanicSmokeTexture } from './components/labTextures'
import { isLabMuted, playBulbClick, playTaskSuccess, setLabMuted } from './components/labAudio'
import {
  applySandboxShock,
  BASE_LEVERS,
  CausalChainReport,
  createInitialState,
  explainLeverChange,
  PolicyLevers,
  SCENARIOS,
  StateSimState,
  stepQuarter,
} from './economy/economyEngine'

type SideTab = 'controls' | 'people' | 'charts' | 'scenarios'

const SECTOR_INFO: Record<string, { title: string; icon: string; desc: string }> = {
  parliament: { title: 'Парламент и Нацбанк', icon: '🏛️', desc: 'Управляет бюджетом, госдолгом, налогами, ключевой ставкой и курсом сома.' },
  city: { title: 'Жилые кварталы и рынок', icon: '🏙️', desc: 'Показывает уровень жизни: свет в окнах гаснет при энергодефиците, новостройки растут при буме ВВП.' },
  industry: { title: 'Промзона и заводы', icon: '🏭', desc: 'Чувствительна к налогу на бизнес, ставке по кредитам и стабильности энергосети.' },
  hydro: { title: 'ГЭС и энергосистема', icon: '⚡', desc: 'Если тариф ниже себестоимости без вложений бюджета — зимой наступают веерные отключения!' },
  farms: { title: 'Фермы и сельское хозяйство', icon: '🌾', desc: 'Сильно зависит от цены солярки/ГСМ, субсидий АПК и пошлин на импорт продуктов.' },
  mine: { title: 'Золотой рудник (Кумтор / недра)', icon: '🥇', desc: 'Даёт валютную выручку и укрепляет сом, но истощает запасы и давит на экологию при >75%.' },
}

function MiniChart({
  title,
  values,
  color,
  unit,
  currentText,
}: {
  title: string
  values: number[]
  color: string
  unit: string
  currentText: string
}) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(0.01, max - min)
  const pts = values
    .map((v, i) => {
      const x = values.length === 1 ? 110 : (i / (values.length - 1)) * 220
      const y = 46 - ((v - min) / span) * 38
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
      <div className="flex items-center justify-between text-[11px] font-extrabold mb-1">
        <span className="text-slate-600 dark:text-slate-300">{title}</span>
        <span style={{ color }}>{currentText}</span>
      </div>
      <svg viewBox="0 0 220 52" className="w-full h-11 overflow-visible">
        <polyline fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={pts} />
      </svg>
      <div className="flex justify-between text-[9px] text-slate-400">
        <span>Мин: {min.toFixed(1)}{unit}</span>
        <span>Макс: {max.toFixed(1)}{unit}</span>
      </div>
    </div>
  )
}

export default function StateSimLab3D() {
  const [sim, setSim] = useState<StateSimState>(() => createInitialState('sandbox_kg'))
  const [draftLevers, setDraftLevers] = useState<PolicyLevers>(() => ({ ...BASE_LEVERS }))
  const [undoStack, setUndoStack] = useState<StateSimState[]>([])
  const [activeChain, setActiveChain] = useState<CausalChainReport | null>(null)
  const [selectedSector, setSelectedSector] = useState<string | null>(null)
  const [tab, setTab] = useState<SideTab>('controls')
  const [autoPlay, setAutoPlay] = useState(false)
  const [showLabels, setShowLabels] = useState(true)
  const [panelOpen, setPanelOpen] = useState(true)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('economy'))

  const ctxRef = useRef<Lab3DContext | null>(null)
  const objsRef = useRef<any>({})
  const simRef = useRef(sim)
  const labelsRef = useRef(showLabels)

  useEffect(() => {
    simRef.current = sim
  }, [sim])
  useEffect(() => {
    labelsRef.current = showLabels
  }, [showLabels])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('economy', next)
      playTaskSuccess()
      return next
    })
  }

  // Track educational missions automatically
  useEffect(() => {
    if (activeChain?.leverKey === 'fuelPrice' && draftLevers.fuelPrice >= 90) markDone('ec_fuel')
    if (sim.inflation >= 25) markDone('ec_hyper')
    if (sim.shadowEconomy >= 35) markDone('ec_laffer')
    if (sim.quarter >= 5 && sim.gdp > 1300 && sim.inflation < 8) markDone('ec_growth')
    if (sim.energyReserve >= 20) markDone('ec_energy')
  }, [sim, activeChain, draftLevers.fuelPrice])

  const tasks = [
    { id: 'ec_fuel', text: 'Подними цену на бензин ≥ 90 сом и изучи цепочку последствий для хлеба и проезда' },
    { id: 'ec_hyper', text: 'Включи печатный станок и доведи инфляцию ≥ 25%, чтобы увидеть обвал курса' },
    { id: 'ec_laffer', text: 'Проверь кривую Лаффера: задери налоги и доведи теневую экономику ≥ 35%' },
    { id: 'ec_energy', text: 'Укрепи энергосистему ГЭС/ТЭЦ (запас мощности ≥ +20%)' },
    { id: 'ec_growth', text: 'Проживи ≥ 5 кварталов с ВВП > 1 300 млрд и инфляцией < 8%' },
  ]

  const advanceQuarter = (overrideLevers?: PolicyLevers) => {
    setSim((prev) => {
      if (prev.failedReason && !prev.sandboxMode) return prev
      setUndoStack((st) => [...st.slice(-14), prev])
      return stepQuarter(prev, overrideLevers ?? draftLevers)
    })
  }

  useEffect(() => {
    if (!autoPlay) return
    const id = window.setInterval(() => {
      advanceQuarter()
    }, 2400)
    return () => window.clearInterval(id)
  }, [autoPlay, draftLevers])

  const updateLever = (key: keyof PolicyLevers, val: number) => {
    const next = { ...draftLevers, [key]: val }
    setDraftLevers(next)
    setActiveChain(explainLeverChange(sim, key, val))
  }

  const handleUndo = () => {
    if (undoStack.length === 0) return
    playBulbClick(false)
    const prev = undoStack[undoStack.length - 1]
    setUndoStack((st) => st.slice(0, -1))
    setSim(prev)
    setDraftLevers({ ...prev.levers })
    setActiveChain(null)
  }

  const loadScenario = (id: string) => {
    playBulbClick(true)
    setAutoPlay(false)
    const fresh = createInitialState(id)
    setSim(fresh)
    setDraftLevers({ ...fresh.levers })
    setUndoStack([])
    setActiveChain(null)
  }

  const triggerShock = (shock: 'oil' | 'winter' | 'helicopter' | 'it_boom' | 'bailout') => {
    playBulbClick(true)
    setUndoStack((st) => [...st.slice(-14), sim])
    const shocked = applySandboxShock(sim, shock)
    setSim(shocked)
    setDraftLevers({ ...shocked.levers })
  }

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    let disposed = false

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.95)
    scene.add(hemi)
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.5)
    sun.position.set(8, 12, 9)
    scene.add(sun)
    const smogFog = new THREE.FogExp2(0x94a3b8, 0.0)
    scene.fog = smogFog

    const world = new THREE.Group()
    scene.add(world)

    // 1. Dynamic Traffic Vehicles on Highway (Blender Y = -2.35 -> Three.js Z = +2.35!)
    const cars: THREE.Group[] = []
    const carColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xf8fafc, 0x8b5cf6]
    for (let i = 0; i < 12; i++) {
      const car = new THREE.Group()
      const isBus = i % 3 === 0
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isBus ? 0.52 : 0.34, isBus ? 0.22 : 0.14, isBus ? 0.22 : 0.18),
        new THREE.MeshStandardMaterial({ color: carColors[i % carColors.length], roughness: 0.4 }),
      )
      body.position.y = isBus ? 0.14 : 0.1
      car.add(body)
      const lane = i % 2 === 0 ? 1 : -1
      car.userData = { lane, offset: (i / 12) * 11.4, speed: 1.4 + (i % 4) * 0.35 }
      car.position.set(-5.7 + (i / 12) * 11.4, 0.03, 2.35 + lane * 0.22)
      world.add(car)
      cars.push(car)
    }

    // 2. Factory Smokestack Smoke Plumes (Right industrial zone: Blender x=4.15, y=0.35 -> Three.js x=4.15, z=-0.35!)
    const smokeTex = makeVolcanicSmokeTexture()
    const factorySmoke: THREE.Sprite[] = []
    const stackOrigins: Array<[number, number, number]> = [
      [4.7, 1.9, -0.9],
      [4.7, 1.6, -0.4],
      [4.3, 1.4, 0.5],
    ]
    for (let i = 0; i < 15; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: smokeTex, color: 0xcbd5e1, transparent: true, opacity: 0.55, depthWrite: false }),
      )
      sp.userData = { origin: stackOrigins[i % 3], offset: i / 15 }
      world.add(sp)
      factorySmoke.push(sp)
    }

    // 3. Growth Skyscrapers (rise smoothly during economic boom when GDP > 1320!)
    const boomTowers = new THREE.Group()
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      metalness: 0.75,
      roughness: 0.18,
    })
    for (const [tx, tz, h] of [
      [-2.5, 0.85, 2.1],
      [2.65, -0.25, 2.4],
      [-0.25, 1.45, 1.85],
    ]) {
      const tw = new THREE.Mesh(new THREE.BoxGeometry(0.58, h, 0.58), glassMat)
      tw.position.set(tx, h * 0.5, tz)
      boomTowers.add(tw)
    }
    boomTowers.scale.y = 0.01
    boomTowers.visible = false
    world.add(boomTowers)

    // 4. Hydro Dam Power Status Beacon (above dam at Three.js x=-3.85, z=-1.85)
    const hydroBeaconMat = new THREE.MeshBasicMaterial({ color: 0x22c55e })
    const hydroBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), hydroBeaconMat)
    hydroBeacon.position.set(-3.85, 1.65, -1.85)
    world.add(hydroBeacon)

    // 5. Protesters Cluster on Central Square (appears when approval < 32!)
    const protestGroup = new THREE.Group()
    protestGroup.position.set(0, 0.06, 0.45)
    protestGroup.visible = false
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    const protestRing = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.82, 32), ringMat)
    protestRing.rotation.x = -Math.PI / 2
    protestGroup.add(protestRing)
    const personMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.4 })
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const r = 0.2 + (i % 3) * 0.16
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.28, 8), personMat)
      dot.position.set(Math.cos(a) * r, 0.14, Math.sin(a) * r)
      protestGroup.add(dot)
    }
    world.add(protestGroup)

    // 6. CSS2D Sector Labels
    const labels: CSS2DObject[] = []
    const addLbl = (txt: string, pos: [number, number, number], variant: 'dark' | 'accent' = 'dark') => {
      const lb = createLabel(txt, variant)
      lb.position.set(pos[0], pos[1], pos[2])
      world.add(lb)
      labels.push(lb)
    }
    addLbl('🏛️ Парламент / ЦБ', [0, 1.75, -0.85], 'accent')
    addLbl('⚡ ГЭС и сети', [-3.85, 2.05, -1.85], 'dark')
    addLbl('🏭 Заводы', [4.55, 2.35, -0.15], 'dark')
    addLbl('🌾 Фермы', [-4.05, 1.15, 1.05], 'dark')
    addLbl('🥇 Рудник (золото)', [3.05, 1.55, -2.55], 'dark')
    addLbl('🏙️ Город и цены', [1.65, 1.85, 0.75], 'dark')

    // 7. Load Blender 5.1.1 state_diorama.glb!
    let cityWinMat: THREE.MeshStandardMaterial | null = null
    loadGLB('/models/labs3d/state_diorama.glb').then((glb) => {
      if (!glb || disposed) return
      const tag = (nodeName: string, sectorId: string) => {
        const nd = glb.getObjectByName(nodeName)
        if (!nd) return
        nd.traverse((ch) => {
          ch.userData.clickableId = sectorId
        })
      }
      tag('SectorParliament', 'parliament')
      tag('SectorCity', 'city')
      tag('SectorCityWindows', 'city')
      tag('SectorIndustry', 'industry')
      tag('SectorHydro', 'hydro')
      tag('SectorFarms', 'farms')
      tag('SectorGoldMine', 'mine')

      // Separate controllable emissive material for City Windows (lights up normally -> turns OFF in blackout!)
      const winNode = glb.getObjectByName('SectorCityWindows')
      if (winNode) {
        cityWinMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 1.25,
          roughness: 0.2,
        })
        winNode.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).material = cityWinMat!
        })
        objsRef.current.cityWinMat = cityWinMat
      }
      world.add(glb)
    })

    objsRef.current = {
      world, hemi, sun, smogFog, cars, factorySmoke, boomTowers, hydroBeacon, hydroBeaconMat, protestGroup, protestRing, labels, cityWinMat,
    }

    return () => {
      disposed = true
      smokeTex.dispose()
    }
  }

  const onFrame = (dt: number, elapsed: number) => {
    const o = objsRef.current
    if (!o.world) return
    const s = simRef.current

    o.labels.forEach((l: CSS2DObject) => (l.visible = labelsRef.current))

    // 1. Traffic density & speed respond to fuel price & car tax!
    const fuelFactor = Math.max(0.25, 1.25 - (s.levers.fuelPrice - 55) / 110 - (s.levers.carTax - 10) / 140)
    const visibleCars = Math.max(2, Math.round(o.cars.length * Math.min(1, fuelFactor)))
    o.cars.forEach((car: THREE.Group, i: number) => {
      car.visible = i < visibleCars
      if (!car.visible) return
      const spd = car.userData.speed * Math.max(0.4, fuelFactor)
      car.position.x += dt * spd * car.userData.lane
      if (car.position.x > 5.75) car.position.x = -5.75
      if (car.position.x < -5.75) car.position.x = 5.75
    })

    // 2. Energy blackout visual: dim sky & flicker/turn off city windows!
    const isBlackout = s.energyReserve < 0
    const flicker = isBlackout ? (Math.sin(elapsed * 19) > 0.55 ? 0.35 : 0.02) : 1.15
    if (o.cityWinMat) {
      o.cityWinMat.emissiveIntensity = flicker
      o.cityWinMat.color.setHex(isBlackout ? 0x334155 : 0xfef08a)
    }
    o.sun.intensity = isBlackout ? 0.85 : 1.5
    o.hydroBeaconMat.color.setHex(isBlackout ? 0xef4444 : s.energyReserve < 10 ? 0xf59e0b : 0x22c55e)
    o.hydroBeacon.scale.setScalar(isBlackout ? 1 + Math.sin(elapsed * 10) * 0.3 : 1)

    // 3. Air quality smog fog
    const smog = Math.max(0, (52 - s.airQuality) / 52)
    o.smogFog.density = smog * 0.042

    // 4. Factory smoke activity (drops during blackout or recession)
    const indActive = !isBlackout && s.gdpGrowth > -4
    o.factorySmoke.forEach((sp: THREE.Sprite) => {
      sp.visible = indActive
      if (!indActive) return
      const u = (elapsed * 0.32 + sp.userData.offset) % 1
      const [ox, oy, oz] = sp.userData.origin
      sp.position.set(ox + u * 0.55, oy + u * 1.45, oz - u * 0.25)
      const sz = 0.28 + u * 0.85
      sp.scale.set(sz, sz, 1)
      ;(sp.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.52
    })

    // 5. Economic boom glass skyscrapers rise smoothly when GDP > 1300!
    const boomScale = THREE.MathUtils.clamp((s.gdp - 1290) / 360, 0, 1)
    o.boomTowers.visible = boomScale > 0.04
    if (o.boomTowers.visible) {
      o.boomTowers.scale.y += (boomScale - o.boomTowers.scale.y) * Math.min(1, dt * 4)
    }

    // 6. Central square protests when approval < 32%!
    const protesting = s.approval < 32
    o.protestGroup.visible = protesting
    if (protesting) {
      o.protestRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.14)
    }
  }

  const yr = Math.floor((sim.quarter - 1) / 4) + 1
  const qNum = ((sim.quarter - 1) % 4) + 1
  const leversDirty = useMemo(
    () => (Object.keys(BASE_LEVERS) as Array<keyof PolicyLevers>).some((k) => draftLevers[k] !== sim.levers[k]),
    [draftLevers, sim.levers],
  )

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#0f172a]">
      {/* Slim Full-Window Studio Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-3 py-2 text-white z-30">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs font-extrabold text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-600 shrink-0">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold leading-tight truncate flex items-center gap-1.5">
              <Landmark size={15} className="text-amber-400 shrink-0" />
              Симулятор государства 3D
            </h1>
            <div className="text-[11px] text-slate-400 truncate hidden sm:block">
              Год {yr} · Квартал {qNum} · Валюта: сом (KGS)
            </div>
          </div>
        </div>

        {/* Time & Sandbox Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <LabLMSBar
            labSlug="economy"
            labTitle="Симулятор государства 3D"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            details={{ year: yr, quarter: qNum }}
            theme="dark"
            compact
          />
          <button
            type="button"
            data-testid="sim-sandbox-toggle"
            onClick={() => setSim((s) => ({ ...s, sandboxMode: !s.sandboxMode, failedReason: null }))}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${
              sim.sandboxMode
                ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                : 'bg-amber-600/20 border-amber-500 text-amber-300'
            }`}
            title="В песочнице нет принудительного проигрыша — полный контроль"
          >
            {sim.sandboxMode ? '🏖️ Песочница' : '🏆 Испытание'}
          </button>

          <button
            type="button"
            data-testid="sim-step-btn"
            onClick={() => {
              playBulbClick(true)
              advanceQuarter()
            }}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-extrabold inline-flex items-center gap-1 shadow"
          >
            <FastForward size={13} /> +1 квартал{leversDirty ? ' *' : ''}
          </button>

          <button
            type="button"
            data-testid="sim-autoplay-btn"
            onClick={() => setAutoPlay((v) => !v)}
            className={`p-1.5 rounded-xl text-xs font-bold ${autoPlay ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}
            title={autoPlay ? 'Пауза' : 'Автоход'}
          >
            {autoPlay ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            type="button"
            data-testid="sim-undo-btn"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
            title="Откатить последний квартал (Undo)"
          >
            <Undo2 size={14} />
          </button>

          <button
            type="button"
            onClick={() => loadScenario(sim.scenarioId)}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
            title="Сбросить страну"
          >
            <RotateCcw size={14} />
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`p-1.5 rounded-xl border ${showLabels ? 'bg-slate-800 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}
          >
            <Tag size={14} />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !muted
              setMuted(next)
              setLabMuted(next)
            }}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-300"
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-200"
          >
            {panelOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* 3D Living State Diorama */}
        <div className="relative flex-1 min-h-0 h-[52dvh] lg:h-full bg-gradient-to-b from-sky-900 to-slate-950 overflow-hidden">
          <Lab3DViewport
            background={0x1e293b}
            cameraPos={[0.4, 6.8, 10.6]}
            cameraTarget={[0, 0.35, 0]}
            onInit={initScene}
            onFrame={onFrame}
            onObjectClick={(id) => {
              if (SECTOR_INFO[id]) {
                setSelectedSector(id)
                playBulbClick(true)
              }
            }}
          />

          {/* Top Floating Macro KPI Bar */}
          <div data-testid="sim-kpi-strip" className="absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-wrap gap-1.5 pointer-events-none">
            {[
              { label: 'ВВП', val: `${sim.gdp.toFixed(0)} млрд`, sub: `${sim.gdpGrowth >= 0 ? '+' : ''}${sim.gdpGrowth}%`, ok: sim.gdpGrowth >= 1.5 },
              { label: 'Инфляция', val: `${sim.inflation}%`, sub: sim.inflation > 15 ? 'Высокая!' : 'Норма', ok: sim.inflation <= 9 },
              { label: 'Курс', val: `${sim.exchangeRate} сом`, sub: 'за $1', ok: sim.exchangeRate <= 98 },
              { label: 'Казна / Долг', val: `${sim.treasury} млрд`, sub: `Долг ${sim.debtPctGdp}%`, ok: sim.debtPctGdp < 70 && sim.treasury > 10 },
              { label: 'Энергия', val: `${sim.energyReserve >= 0 ? '+' : ''}${sim.energyReserve}%`, sub: sim.energyReserve < 0 ? 'БЛЭКАУТ!' : 'Сеть ОК', ok: sim.energyReserve >= 0 },
              { label: 'Одобрение', val: `${sim.approval}%`, sub: sim.approval < 32 ? 'Митинги!' : 'Стабильно', ok: sim.approval >= 45 },
            ].map((k) => (
              <div key={k.label} className="px-2.5 py-1.5 rounded-xl bg-slate-900/88 border border-slate-700/80 backdrop-blur text-white">
                <div className="text-[9px] uppercase font-bold text-slate-400">{k.label}</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs font-extrabold">{k.val}</span>
                  <span className={`text-[10px] font-bold ${k.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{k.sub}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Active Crisis Banners */}
          {sim.activeCrises.length > 0 && (
            <div className="absolute top-16 left-2.5 z-20 flex flex-col gap-1 max-w-sm pointer-events-none">
              {sim.activeCrises.slice(0, 3).map((c) => (
                <div key={c} className="px-2.5 py-1 rounded-xl bg-rose-950/90 border border-rose-500/70 text-rose-100 text-[11px] font-bold flex items-center gap-1.5 shadow">
                  <AlertTriangle size={13} className="text-rose-400 shrink-0" />
                  <span>{c}</span>
                </div>
              ))}
            </div>
          )}

          {/* Selected 3D Sector Popup */}
          {selectedSector && SECTOR_INFO[selectedSector] && (
            <div className="absolute top-16 right-2.5 z-30 w-64 p-3 rounded-2xl bg-slate-900/95 border border-indigo-500/60 text-white text-xs shadow-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold">{SECTOR_INFO[selectedSector].icon} {SECTOR_INFO[selectedSector].title}</span>
                <button type="button" onClick={() => setSelectedSector(null)} className="text-slate-400 hover:text-white text-xs">✕</button>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{SECTOR_INFO[selectedSector].desc}</p>
            </div>
          )}

          {/* Instant Causal Chain Explorer ("Что будет, если...") */}
          {activeChain && (
            <div
              data-testid="causal-chain-card"
              className="absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:max-w-[540px] z-30 rounded-2xl bg-slate-900/95 border border-amber-500/70 backdrop-blur p-3 text-white shadow-2xl space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <Sparkles size={14} /> Прогноз: {activeChain.leverLabel} ({activeChain.fromVal} → {activeChain.toVal})
                </div>
                <button type="button" onClick={() => setActiveChain(null)} className="text-slate-400 hover:text-white text-xs px-1">✕</button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {activeChain.steps.map((st) => (
                  <div
                    key={st.step}
                    className={`p-1.5 rounded-xl border text-[10px] ${
                      st.tone === 'pos'
                        ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-100'
                        : st.tone === 'neg'
                          ? 'bg-rose-950/60 border-rose-700/70 text-rose-100'
                          : st.tone === 'warn'
                            ? 'bg-amber-950/60 border-amber-700/70 text-amber-100'
                            : 'bg-slate-800/80 border-slate-700 text-slate-200'
                    }`}
                  >
                    <div className="font-bold opacity-80 truncate">{st.step}. {st.icon} {st.label}</div>
                    <div className="font-extrabold mt-0.5 leading-tight">{st.deltaText}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <div className="space-y-0.5">
                  <div><span className="text-emerald-400 font-extrabold">Выиграют:</span> <span className="text-slate-200">{activeChain.winners.join(' · ')}</span></div>
                  <div><span className="text-rose-400 font-extrabold">Проиграют:</span> <span className="text-slate-200">{activeChain.losers.join(' · ')}</span></div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playBulbClick(true)
                    advanceQuarter()
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] shrink-0"
                >
                  Применить (+1 кв.)
                </button>
              </div>
            </div>
          )}

          {/* Victory / Failure Modal Overlay (only in Challenge mode!) */}
          {(sim.failedReason || sim.victoryReached) && (
            <div className="absolute inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-slate-700 p-5 text-white space-y-3 shadow-2xl">
                <div className={`text-lg font-extrabold ${sim.victoryReached ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {sim.victoryReached ? '🏆 Сценарий успешно пройден!' : '💥 Кризис государства!'}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {sim.victoryReached
                    ? `Отличная макроэкономическая политика! ВВП: ${sim.gdp} млрд сом, инфляция: ${sim.inflation}%, одобрение: ${sim.approval}%.`
                    : sim.failedReason}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSim((s) => ({ ...s, sandboxMode: true, failedReason: null, victoryReached: false }))}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold"
                  >
                    Продолжить в Песочнице
                  </button>
                  <button
                    type="button"
                    onClick={() => loadScenario(sim.scenarioId)}
                    className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-extrabold"
                  >
                    Начать заново
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Interactive Economics Panel */}
        {panelOpen && (
          <aside className="w-full lg:w-[375px] shrink-0 h-[48dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
            {/* 4 Tabs */}
            <div className="shrink-0 grid grid-cols-4 gap-1 p-2 border-b dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
              {([
                { id: 'controls', label: 'Рычаги', icon: Sliders },
                { id: 'people', label: 'Цены', icon: ShoppingBasket },
                { id: 'charts', label: 'Графики', icon: BarChart3 },
                { id: 'scenarios', label: 'Миссии', icon: Activity },
              ] as const).map((t) => {
                const Icon = t.icon
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`sim-tab-${t.id}`}
                    onClick={() => setTab(t.id)}
                    className={`py-1.5 px-1 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition ${
                      tab === t.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon size={12} /> {t.label}
                  </button>
                )
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              {tab === 'controls' && (
                <>
                  {/* Prices & Tariffs */}
                  <div className="p-2.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 space-y-2">
                    <div className="font-extrabold text-amber-950 dark:text-amber-200 text-[11px] uppercase">⛽ Цены и тарифы</div>
                    {[
                      { k: 'fuelPrice' as const, label: 'Бензин / ГСМ', min: 45, max: 150, step: 1, unit: ' сом/л' },
                      { k: 'electricityTariff' as const, label: 'Электроэнергия', min: 0.8, max: 5.5, step: 0.05, unit: ' сом/кВт·ч' },
                      { k: 'internetTariff' as const, label: 'Интернет и связь', min: 300, max: 2500, step: 50, unit: ' сом/мес' },
                    ].map((s) => (
                      <label key={s.k} className="block">
                        <div className="flex justify-between font-bold dark:text-slate-200">
                          <span>{s.label}</span>
                          <span className="text-amber-700 dark:text-amber-300">
                            {s.k === 'electricityTariff' ? draftLevers[s.k].toFixed(2) : draftLevers[s.k]}{s.unit}
                          </span>
                        </div>
                        <input
                          data-testid={`lever-${s.k}`}
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={draftLevers[s.k]}
                          onChange={(e) => updateLever(s.k, Number(e.target.value))}
                          className="w-full accent-amber-600"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Taxes & Trade */}
                  <div className="p-2.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-800 space-y-2">
                    <div className="font-extrabold text-indigo-950 dark:text-indigo-200 text-[11px] uppercase">🧾 Налоги, пошлины и авто</div>
                    {[
                      { k: 'vatRate' as const, label: 'НДС (налог на покупки)', min: 0, max: 28, step: 1, unit: '%' },
                      { k: 'businessTax' as const, label: 'Налог на бизнес (МСБ)', min: 2, max: 35, step: 1, unit: '%' },
                      { k: 'importTariff' as const, label: 'Пошлины на импорт', min: 0, max: 45, step: 1, unit: '%' },
                      { k: 'carTax' as const, label: 'Налог и растаможка авто', min: 0, max: 50, step: 1, unit: '%' },
                    ].map((s) => (
                      <label key={s.k} className="block">
                        <div className="flex justify-between font-bold dark:text-slate-200">
                          <span>{s.label}</span>
                          <span className="text-indigo-600 dark:text-indigo-300">{draftLevers[s.k]}{s.unit}</span>
                        </div>
                        <input
                          data-testid={`lever-${s.k}`}
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={draftLevers[s.k]}
                          onChange={(e) => updateLever(s.k, Number(e.target.value))}
                          className="w-full accent-indigo-600"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Money, Wages & Resources */}
                  <div className="p-2.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800 space-y-2">
                    <div className="font-extrabold text-rose-950 dark:text-rose-200 text-[11px] uppercase">🏦 Деньги, зарплаты и недра</div>
                    {[
                      { k: 'keyRate' as const, label: 'Ключевая ставка ЦБ', min: 3, max: 28, step: 0.5, unit: '%' },
                      { k: 'moneyPrinting' as const, label: 'Печатный станок (эмиссия)', min: 0, max: 35, step: 1, unit: '%' },
                      { k: 'minWage' as const, label: 'Мин. зарплата и пенсии', min: 10000, max: 65000, step: 1000, unit: ' сом' },
                      { k: 'goldExportRate' as const, label: 'Экспорт золота / недр', min: 0, max: 100, step: 5, unit: '%' },
                    ].map((s) => (
                      <label key={s.k} className="block">
                        <div className="flex justify-between font-bold dark:text-slate-200">
                          <span>{s.label}</span>
                          <span className="text-rose-600 dark:text-rose-300">{draftLevers[s.k].toLocaleString('ru-RU')}{s.unit}</span>
                        </div>
                        <input
                          data-testid={`lever-${s.k}`}
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={draftLevers[s.k]}
                          onChange={(e) => updateLever(s.k, Number(e.target.value))}
                          className="w-full accent-rose-600"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Budget Allocation */}
                  <div className="p-2.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 space-y-2">
                    <div className="font-extrabold text-emerald-950 dark:text-emerald-200 text-[11px] uppercase">💼 Расходы бюджета</div>
                    {[
                      { k: 'eduItBudget' as const, label: 'Образование и IT (лаг 4 кв.)', min: 5, max: 60, step: 1 },
                      { k: 'energyInfraBudget' as const, label: 'Энергетика, ГЭС и дороги', min: 5, max: 60, step: 1 },
                      { k: 'socialAgroBudget' as const, label: 'Медицина и субсидии АПК', min: 5, max: 60, step: 1 },
                    ].map((s) => (
                      <label key={s.k} className="block">
                        <div className="flex justify-between font-bold dark:text-slate-200">
                          <span>{s.label}</span>
                          <span className="text-emerald-700 dark:text-emerald-300">{draftLevers[s.k]}%</span>
                        </div>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={draftLevers[s.k]}
                          onChange={(e) => updateLever(s.k, Number(e.target.value))}
                          className="w-full accent-emerald-600"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Sandbox God/Shock Buttons */}
                  <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="font-extrabold text-slate-700 dark:text-slate-200 text-[11px] uppercase flex items-center gap-1">
                      <Zap size={12} className="text-amber-500" /> События и шоки (Песочница)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" data-testid="shock-oil" onClick={() => triggerShock('oil')} className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700 font-bold text-[10px] hover:border-amber-500">
                        🌍 Нефть +50%
                      </button>
                      <button type="button" data-testid="shock-winter" onClick={() => triggerShock('winter')} className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700 font-bold text-[10px] hover:border-sky-500">
                        ❄️ Суровая зима
                      </button>
                      <button type="button" data-testid="shock-helicopter" onClick={() => triggerShock('helicopter')} className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700 font-bold text-[10px] hover:border-rose-500">
                        💸 Раздать 100к сом
                      </button>
                      <button type="button" data-testid="shock-it" onClick={() => triggerShock('it_boom')} className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700 font-bold text-[10px] hover:border-emerald-500">
                        🚀 IT-бум инвесторов
                      </button>
                    </div>
                    <button type="button" onClick={() => triggerShock('bailout')} className="w-full p-1.5 rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 font-extrabold text-[10px]">
                      🏦 Добавить +60 млрд сом в казну
                    </button>
                  </div>
                </>
              )}

              {tab === 'people' && (
                <>
                  {/* Everyday Citizen Basket in KGS */}
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShoppingBasket size={14} className="text-indigo-500" /> Корзина гражданина (в сомах)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {[
                        ['🍞 Лепёшка / хлеб', `${sim.basket.bread} сом`],
                        ['🥩 Мясо (1 кг)', `${sim.basket.meatKg} сом`],
                        ['🚌 Проезд', `${sim.basket.transit} сом`],
                        ['💡 Свет / ЖКХ', `${sim.basket.utilities.toLocaleString('ru-RU')} сом`],
                        ['📶 Интернет', `${sim.basket.internet} сом`],
                        ['🏠 Аренда 1-к', `${sim.basket.rent1Br.toLocaleString('ru-RU')} сом`],
                      ].map(([k, v]) => (
                        <div key={k} className="p-2 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700 flex justify-between">
                          <span className="text-slate-500">{k}</span>
                          <b className="dark:text-white">{v}</b>
                        </div>
                      ))}
                    </div>
                    <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex justify-between text-[11px]">
                      <span>Средняя ЗП: <b>{sim.basket.avgSalary.toLocaleString('ru-RU')}</b></span>
                      <span className={sim.basket.disposable >= 0 ? 'text-emerald-600 font-extrabold' : 'text-rose-600 font-extrabold'}>
                        Остаток: {sim.basket.disposable >= 0 ? '+' : ''}{sim.basket.disposable.toLocaleString('ru-RU')} сом
                      </span>
                    </div>
                  </div>

                  {/* 6 Population Groups */}
                  <div className="space-y-1.5">
                    <div className="font-extrabold uppercase text-[10px] text-slate-400">Реакция 6 групп населения</div>
                    {sim.groups.map((g) => (
                      <div key={g.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
                        <div className="flex justify-between font-extrabold dark:text-white">
                          <span>{g.name}</span>
                          <span className={g.approval >= 50 ? 'text-emerald-600' : g.approval >= 30 ? 'text-amber-600' : 'text-rose-600'}>
                            {g.approval}% {g.delta !== 0 ? `(${g.delta > 0 ? '+' : ''}${g.delta})` : ''}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${g.approval >= 50 ? 'bg-emerald-500' : g.approval >= 30 ? 'bg-amber-500' : 'bg-rose-500'}`}
                            style={{ width: `${g.approval}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{g.moodNote}</div>
                      </div>
                    ))}
                  </div>

                  {/* Country News Feed */}
                  <div className="space-y-1">
                    <div className="font-extrabold uppercase text-[10px] text-slate-400">📰 Лента новостей страны</div>
                    {sim.news.map((n, i) => (
                      <div key={i} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] dark:text-slate-200">
                        {n}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'charts' && (
                <div className="space-y-2.5">
                  <MiniChart title="ВВП страны" values={sim.history.map((h) => h.gdp)} color="#4f46e5" unit=" млрд" currentText={`${sim.gdp} млрд сом`} />
                  <MiniChart title="Инфляция (г/г)" values={sim.history.map((h) => h.inflation)} color="#e11d48" unit="%" currentText={`${sim.inflation}%`} />
                  <MiniChart title="Курс доллара (сом/$)" values={sim.history.map((h) => h.exchangeRate)} color="#d97706" unit=" с" currentText={`${sim.exchangeRate} сом`} />
                  <MiniChart title="Одобрение граждан" values={sim.history.map((h) => h.approval)} color="#059669" unit="%" currentText={`${sim.approval}%`} />
                  <MiniChart title="Запас энергосети" values={sim.history.map((h) => h.energyReserve)} color="#0284c7" unit="%" currentText={`${sim.energyReserve}%`} />

                  <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1">
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                      <div className="text-slate-400 text-[10px]">Теневая экономика</div>
                      <div className="font-extrabold dark:text-white">{sim.shadowEconomy}%</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                      <div className="text-slate-400 text-[10px]">Безработица</div>
                      <div className="font-extrabold dark:text-white">{sim.unemployment}%</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                      <div className="text-slate-400 text-[10px]">Чистота воздуха</div>
                      <div className="font-extrabold dark:text-white">{sim.airQuality}/100</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                      <div className="text-slate-400 text-[10px]">Запасы золота</div>
                      <div className="font-extrabold dark:text-white">{sim.goldReservesLeft}%</div>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'scenarios' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="font-extrabold uppercase text-[10px] text-slate-400 flex items-center gap-1">
                      <Building2 size={12} /> 5 готовых сценариев
                    </div>
                    {SCENARIOS.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        data-testid={`scenario-${sc.id}`}
                        onClick={() => loadScenario(sc.id)}
                        className={`w-full text-left p-2.5 rounded-2xl border transition space-y-0.5 ${
                          sim.scenarioId === sc.id
                            ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        <div className="font-extrabold text-slate-900 dark:text-white">{sc.title}</div>
                        <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">{sc.subtitle}</div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">{sc.description}</div>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t dark:border-slate-800">
                    <div className="font-extrabold uppercase text-[10px] text-slate-400">
                      Экономические задания ({doneIds.length}/{tasks.length})
                    </div>
                    {tasks.map((t) => {
                      const ok = doneIds.includes(t.id)
                      return (
                        <div
                          key={t.id}
                          className={`p-2 rounded-xl border flex items-start gap-2 ${
                            ok
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-900 dark:text-emerald-200'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <CheckCircle2 size={14} className={`shrink-0 mt-0.5 ${ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                          <span className={ok ? 'line-through opacity-80' : 'font-semibold'}>{t.text}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
