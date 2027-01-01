import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import { ArrowLeft, CheckCircle2, Flame, FlaskConical, HelpCircle, Sparkles, Trash2, Volume2, VolumeX, Wind } from 'lucide-react'
import { Lab3DContext, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { LabLMSBar } from './components/LabLMSBar'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import {
  makeBeakerScaleTexture,
  makeBottleLabelTexture,
  makeGlowSpriteTexture,
  makeLabTileTexture,
  makePeriodicTableTexture,
} from './components/labTextures'
import {
  isLabMuted,
  playFizzBurst,
  playFlameWhoosh,
  playLiquidPour,
  playPopTest,
  playTaskSuccess,
  setLabMuted,
} from './components/labAudio'

interface Reagent {
  id: string
  formula: string
  name: string
  group: 'base' | 'acid' | 'alkali' | 'salt' | 'metal' | 'indicator'
  pH?: number
  colorHex: number
}

const REAGENTS: Reagent[] = [
  { id: 'H2O', formula: 'H₂O', name: 'Вода', group: 'base', pH: 7.0, colorHex: 0xbae6fd },
  { id: 'HCl', formula: 'HCl', name: 'Соляная к-та', group: 'acid', pH: 1.2, colorHex: 0xe0f2fe },
  { id: 'H2SO4', formula: 'H₂SO₄', name: 'Серная к-та', group: 'acid', pH: 1.0, colorHex: 0xe0f2fe },
  { id: 'NaOH', formula: 'NaOH', name: 'Гидроксид натрия', group: 'alkali', pH: 13.2, colorHex: 0xe0f2fe },
  { id: 'CaOH2', formula: 'Ca(OH)₂', name: 'Известковая вода', group: 'alkali', pH: 12.4, colorHex: 0xe0f2fe },
  { id: 'CuSO4', formula: 'CuSO₄', name: 'Медный купорос', group: 'salt', pH: 5.5, colorHex: 0x38bdf8 },
  { id: 'AgNO3', formula: 'AgNO₃', name: 'Нитрат серебра', group: 'salt', pH: 6.5, colorHex: 0xe2e8f0 },
  { id: 'BaCl2', formula: 'BaCl₂', name: 'Хлорид бария', group: 'salt', pH: 7.0, colorHex: 0xe2e8f0 },
  { id: 'Na2CO3', formula: 'Na₂CO₃', name: 'Сода', group: 'salt', pH: 11.2, colorHex: 0xe0f2fe },
  { id: 'FeCl3', formula: 'FeCl₃', name: 'Хлорид железа(III)', group: 'salt', pH: 3.0, colorHex: 0xf59e0b },
  { id: 'KI', formula: 'KI', name: 'Иодид калия', group: 'salt', pH: 7.0, colorHex: 0xe0f2fe },
  { id: 'PbNO3', formula: 'Pb(NO₃)₂', name: 'Нитрат свинца', group: 'salt', pH: 5.8, colorHex: 0xe2e8f0 },
  { id: 'Zn', formula: 'Zn', name: 'Цинк', group: 'metal', colorHex: 0x94a3b8 },
  { id: 'Mg', formula: 'Mg', name: 'Магний', group: 'metal', colorHex: 0xcbd5e1 },
  { id: 'Cu', formula: 'Cu', name: 'Медь', group: 'metal', colorHex: 0xd97706 },
  { id: 'phen', formula: 'ФФ', name: 'Фенолфталеин', group: 'indicator', colorHex: 0xf8fafc },
  { id: 'litmus', formula: 'Лакм.', name: 'Лакмус', group: 'indicator', colorHex: 0x8b5cf6 },
  { id: 'methyl', formula: 'МО', name: 'Метилоранж', group: 'indicator', colorHex: 0xf97316 },
]

interface ReactionRule {
  id: string
  need: [string, string]
  equation: string
  desc: string
  liquidColor?: number
  precipitateColor?: number
  gas?: string
  tempDelta?: number
}

const REACTIONS: ReactionRule[] = [
  { id: 'neut_hcl', need: ['HCl', 'NaOH'], equation: 'HCl + NaOH → NaCl + H₂O', desc: 'Реакция нейтрализации! Раствор нагревается, pH приближается к 7.', tempDelta: 12 },
  { id: 'neut_h2so4', need: ['H2SO4', 'NaOH'], equation: 'H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O', desc: 'Нейтрализация серной кислоты щёлочью с выделением тепла.', tempDelta: 16 },
  { id: 'cuoh2', need: ['CuSO4', 'NaOH'], equation: 'CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄', desc: 'Выпадает красивый голубой студенистый осадок Cu(OH)₂!', precipitateColor: 0x0284c7, liquidColor: 0x7dd3fc },
  { id: 'agcl', need: ['AgNO3', 'HCl'], equation: 'AgNO₃ + HCl → AgCl↓ + HNO₃', desc: 'Качественная реакция на Cl⁻: белый творожистый осадок AgCl!', precipitateColor: 0xf8fafc },
  { id: 'baso4', need: ['BaCl2', 'H2SO4'], equation: 'BaCl₂ + H₂SO₄ → BaSO₄↓ + 2HCl', desc: 'Качественная реакция на SO₄²⁻: плотный белый осадок BaSO₄!', precipitateColor: 0xffffff },
  { id: 'baso4_cu', need: ['BaCl2', 'CuSO4'], equation: 'BaCl₂ + CuSO₄ → BaSO₄↓ + CuCl₂', desc: 'Белый осадок сульфата бария BaSO₄ в голубом растворе.', precipitateColor: 0xffffff, liquidColor: 0x38bdf8 },
  { id: 'feoh3', need: ['FeCl3', 'NaOH'], equation: 'FeCl₃ + 3NaOH → Fe(OH)₃↓ + 3NaCl', desc: 'Выпадает буро-рыжий осадок гидроксида железа(III)!', precipitateColor: 0x9a3412, liquidColor: 0xfdba74 },
  { id: 'pbi2', need: ['PbNO3', 'KI'], equation: 'Pb(NO₃)₂ + 2KI → PbI₂↓ + 2KNO₃', desc: '«Золотой дождь» — ярко-жёлтый кристаллический осадок PbI₂!', precipitateColor: 0xfacc15, liquidColor: 0xfef08a },
  { id: 'zn_hcl', need: ['Zn', 'HCl'], equation: 'Zn + 2HCl → ZnCl₂ + H₂↑', desc: 'Бурно выделяются пузырьки водорода H₂! Нажмите «Проверить газ»!', gas: 'H₂', tempDelta: 8 },
  { id: 'mg_hcl', need: ['Mg', 'HCl'], equation: 'Mg + 2HCl → MgCl₂ + H₂↑', desc: 'Очень бурная реакция магния с кислотой и газом H₂!', gas: 'H₂', tempDelta: 15 },
  { id: 'soda_hcl', need: ['Na2CO3', 'HCl'], equation: 'Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂↑', desc: 'Шипение! Выделяется углекислый газ CO₂.', gas: 'CO₂' },
  { id: 'soda_h2so4', need: ['Na2CO3', 'H2SO4'], equation: 'Na₂CO₃ + H₂SO₄ → Na₂SO₄ + H₂O + CO₂↑', desc: 'Выделение углекислого газа CO₂.', gas: 'CO₂' },
  { id: 'caco3', need: ['CaOH2', 'Na2CO3'], equation: 'Ca(OH)₂ + Na₂CO₃ → CaCO₃↓ + 2NaOH', desc: 'Раствор мутнеет — выпадает белый осадок мела CaCO₃!', precipitateColor: 0xf1f5f9 },
  { id: 'zn_cuso4', need: ['Zn', 'CuSO4'], equation: 'Zn + CuSO₄ → ZnSO₄ + Cu↓', desc: 'Цинк вытесняет медь — раствор светлеет, на дне рыжий налёт меди!', precipitateColor: 0xb45309, liquidColor: 0xdbeafe },
]

const MYSTERY_POOL = [
  { id: 'HCl', label: 'HCl (Соляная кислота)' },
  { id: 'NaOH', label: 'NaOH (Щёлочь)' },
  { id: 'CuSO4', label: 'CuSO₄ (Медный купорос)' },
  { id: 'Na2CO3', label: 'Na₂CO₃ (Сода)' },
]

const SHELF_BOTTLES: Array<{ id: string; formula: string; name: string; color: number; accent: string }> = [
  { id: 'HCl', formula: 'HCl', name: 'Кислота', color: 0xe0f2fe, accent: '#ef4444' },
  { id: 'NaOH', formula: 'NaOH', name: 'Щёлочь', color: 0xe0f2fe, accent: '#3b82f6' },
  { id: 'CuSO4', formula: 'CuSO₄', name: 'Купорос', color: 0x0284c7, accent: '#0284c7' },
  { id: 'FeCl3', formula: 'FeCl₃', name: 'Железо', color: 0xd97706, accent: '#d97706' },
  { id: 'KI', formula: 'KI', name: 'Иодид K', color: 0xfef3c7, accent: '#9333ea' },
  { id: 'phen', formula: 'ФФ', name: 'Индикатор', color: 0xfce7f3, accent: '#ec4899' },
]

function detectFlameIon(beaker: string[]): { ion: string; colorName: string; colorHex: number } | null {
  const s = new Set(beaker)
  if (s.has('CuSO4') || s.has('Cu')) return { ion: 'Cu²⁺', colorName: 'изумрудно-зелёный', colorHex: 0x10b981 }
  if (s.has('NaOH') || s.has('Na2CO3')) return { ion: 'Na⁺', colorName: 'ярко-жёлтый', colorHex: 0xfacc15 }
  if (s.has('KI')) return { ion: 'K⁺', colorName: 'фиолетово-сиреневый', colorHex: 0xa855f7 }
  if (s.has('CaOH2')) return { ion: 'Ca²⁺', colorName: 'кирпично-красный', colorHex: 0xef4444 }
  if (s.has('BaCl2')) return { ion: 'Ba²⁺', colorName: 'жёлто-зелёный', colorHex: 0x84cc16 }
  return null
}

export default function ChemistryLab3D() {
  const [beaker, setBeaker] = useState<string[]>([])
  const [heating, setHeating] = useState(false)
  const [tempC, setTempC] = useState(22)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [log, setLog] = useState<Array<{ eq: string; desc: string }>>([])
  const [leftTab, setLeftTab] = useState<'reagents' | 'tasks'>('reagents')
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('chemistry'))
  const [mysterySecret, setMysterySecret] = useState<string | null>(null)
  const [mysteryMsg, setMysteryMsg] = useState('')
  const [flameBanner, setFlameBanner] = useState<string | null>(null)

  const objsRef = useRef<any>({})

  // Animation triggers ref (pouring stream, metal granules, flame test wire, gas splint pop)
  const animRef = useRef({
    pourTimer: 0,
    pourColor: 0xbae6fd,
    granules: [] as Array<{ y: number; x: number; z: number; color: number }>,
    flameTestTimer: 0,
    flameColorHex: 0xf97316,
    gasPopTimer: 0,
  })

  const chemState = useMemo(() => {
    const set = new Set(beaker)
    const hasAcid = set.has('HCl') || set.has('H2SO4')
    const hasAlkali = set.has('NaOH') || set.has('CaOH2')
    let pH = 7.0
    if (beaker.length === 0) {
      pH = 7.0
    } else if (hasAcid && hasAlkali) {
      const acidCnt = beaker.filter((x) => x === 'HCl' || x === 'H2SO4').length
      const alkCnt = beaker.filter((x) => x === 'NaOH' || x === 'CaOH2').length
      pH = acidCnt === alkCnt ? 7.0 : acidCnt > alkCnt ? 2.2 : 12.0
    } else {
      const phVals = beaker.map((id) => REAGENTS.find((r) => r.id === id)?.pH).filter((v): v is number => typeof v === 'number')
      if (phVals.length) {
        pH = phVals.reduce((a, b) => (Math.abs(b - 7) > Math.abs(a - 7) ? b : a), 7)
      }
    }

    let liquidColor = 0xbae6fd
    if (set.has('CuSO4')) liquidColor = 0x38bdf8
    if (set.has('FeCl3')) liquidColor = 0xf59e0b

    let precipColor: number | null = null
    let gas: string | null = null
    const matched: ReactionRule[] = []
    for (const rule of REACTIONS) {
      if (set.has(rule.need[0]) && set.has(rule.need[1])) {
        matched.push(rule)
        if (rule.liquidColor) liquidColor = rule.liquidColor
        if (rule.precipitateColor) precipColor = rule.precipitateColor
        if (rule.gas) gas = rule.gas
      }
    }

    if (set.has('phen') && pH > 8.2) liquidColor = 0xec4899
    else if (set.has('litmus')) liquidColor = pH < 5.5 ? 0xef4444 : pH > 8.5 ? 0x2563eb : 0x8b5cf6
    else if (set.has('methyl')) liquidColor = pH < 4.5 ? 0xef4444 : pH > 6.5 ? 0xfacc15 : 0xf97316

    return {
      pH: Number(pH.toFixed(1)),
      pHLabel: pH < 5.5 ? 'кислая' : pH > 8.5 ? 'щелочная' : 'нейтральная',
      liquidColor,
      precipColor,
      gas,
      matched,
      fillRatio: Math.min(1, beaker.length / 6),
    }
  }, [beaker])

  const stateRef = useRef({ chemState, heating, tempC })
  useEffect(() => {
    stateRef.current = { chemState, heating, tempC }
  }, [chemState, heating, tempC])

  useEffect(() => {
    const iv = setInterval(() => {
      setTempC((t) => {
        if (heating && beaker.length > 0) return Math.min(100, t + 2)
        if (t > 22) return Math.max(22, t - 1)
        return t
      })
    }, 350)
    return () => clearInterval(iv)
  }, [heating, beaker.length])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('chemistry', next)
      playTaskSuccess()
      return next
    })
  }

  const addReagent = (id: string) => {
    if (beaker.length >= 8) return
    const info = REAGENTS.find((r) => r.id === id)
    if (info?.group === 'metal') {
      // Spawn dropping metal granules into beaker!
      for (let k = 0; k < 4; k++) {
        animRef.current.granules.push({
          x: (Math.random() - 0.5) * 0.72,
          z: (Math.random() - 0.5) * 0.72,
          y: 3.55 + k * 0.22,
          color: info.colorHex,
        })
      }
      playLiquidPour()
    } else {
      animRef.current.pourTimer = 0.58
      animRef.current.pourColor = info?.colorHex ?? 0xbae6fd
      playLiquidPour()
    }

    const next = [...beaker, id]
    setBeaker(next)
    const nextSet = new Set(next)

    for (const rule of REACTIONS) {
      if (rule.need.includes(id) && nextSet.has(rule.need[0]) && nextSet.has(rule.need[1])) {
        setLog((prev) => [{ eq: rule.equation, desc: rule.desc }, ...prev].slice(0, 12))
        if (rule.tempDelta) setTempC((t) => Math.min(100, t + rule.tempDelta!))
        if (rule.gas) playFizzBurst()
        if (rule.id === 'neut_hcl' || rule.id === 'neut_h2so4') markDone('ch_neut')
        if (rule.id === 'cuoh2') markDone('ch_cuoh2')
        if (rule.id === 'agcl') markDone('ch_agcl')
        if (rule.id === 'pbi2') markDone('ch_gold')
        if (rule.gas === 'H₂') markDone('ch_h2')
        if (rule.gas === 'CO₂') markDone('ch_co2')
      }
    }
    if ((id === 'phen' && (nextSet.has('NaOH') || nextSet.has('CaOH2'))) || (id === 'NaOH' && nextSet.has('phen'))) {
      setLog((prev) => [{ eq: 'NaOH + фенолфталеин', desc: 'Индикатор стал ярко-малиновым в щелочной среде (pH > 8.2)!' }, ...prev].slice(0, 12))
      markDone('ch_phen')
    }
  }

  const runFlameTest = () => {
    setHeating(true)
    playFlameWhoosh()
    const ion = detectFlameIon(beaker)
    if (ion) {
      animRef.current.flameTestTimer = 4.2
      animRef.current.flameColorHex = ion.colorHex
      setFlameBanner(`🔥 Проба пламени: ион ${ion.ion} окрасил пламя в ${ion.colorName} цвет!`)
      setLog((prev) => [
        { eq: `Проба пламени · ${ion.ion}`, desc: `Характерная окраска пламени: ${ion.colorName}!` },
        ...prev,
      ].slice(0, 12))
      markDone('ch_flame')
    } else {
      animRef.current.flameTestTimer = 2.2
      animRef.current.flameColorHex = 0xf97316
      setFlameBanner('🔥 Обычное оранжевое пламя. Добавьте CuSO₄, NaOH, KI, Ca(OH)₂ или BaCl₂ для цветного спектра!')
    }
  }

  const runGasTest = () => {
    if (chemState.gas === 'H₂') {
      animRef.current.gasPopTimer = 0.85
      playPopTest()
      setLog((prev) => [
        { eq: '2H₂ + O₂ → 2H₂O (Хлопок!)', desc: 'Горящая лучинка вызвала характерный резкий хлопок («лай») — подтверждён водород H₂!' },
        ...prev,
      ].slice(0, 12))
      markDone('ch_gas_test')
    } else if (chemState.gas === 'CO₂') {
      playFizzBurst()
      setLog((prev) => [
        { eq: 'CO₂ + Ca(OH)₂ → CaCO₃↓ + H₂O', desc: 'Известковая вода помутнела, лучинка гаснет — подтверждён углекислый газ CO₂!' },
        ...prev,
      ].slice(0, 12))
      markDone('ch_gas_test')
    } else {
      setLog((prev) => [
        { eq: 'Проверка газа', desc: 'Сейчас газ не выделяется. Смешайте Zn + HCl (для H₂) или Na₂CO₃ + HCl (для CO₂).' },
        ...prev,
      ].slice(0, 12))
    }
  }

  useEffect(() => {
    if (heating && tempC >= 60) markDone('ch_heat')
  }, [heating, tempC])

  const clearBeaker = () => {
    setBeaker([])
    setHeating(false)
    setTempC(22)
    setMysterySecret(null)
    setMysteryMsg('')
    setFlameBanner(null)
    animRef.current.granules = []
    animRef.current.flameTestTimer = 0
  }

  const startMystery = () => {
    const pick = MYSTERY_POOL[Math.floor(Math.random() * MYSTERY_POOL.length)]
    setBeaker([pick.id])
    setHeating(false)
    setTempC(22)
    setMysterySecret(pick.id)
    setMysteryMsg('В стакане неизвестное вещество! Добавьте индикаторы, реактивы или сделайте пробу пламени.')
    setLog([{ eq: '❓ Загадка началась', desc: 'Определите вещество в стакане с помощью реакций, pH и пробы пламени.' }])
  }

  const tasks = [
    { id: 'ch_phen', text: 'Сделай малиновый раствор: добавь NaOH + Фенолфталеин' },
    { id: 'ch_neut', text: 'Проведи реакцию нейтрализации: HCl + NaOH' },
    { id: 'ch_cuoh2', text: 'Получи голубой осадок Cu(OH)₂ (CuSO₄ + NaOH)' },
    { id: 'ch_agcl', text: 'Получи белый осадок AgCl (AgNO₃ + HCl)' },
    { id: 'ch_gold', text: 'Создай «золотой дождь» PbI₂ (Pb(NO₃)₂ + KI)' },
    { id: 'ch_h2', text: 'Получи пузырьки водорода H₂ (Zn или Mg + HCl)' },
    { id: 'ch_co2', text: 'Получи углекислый газ CO₂ (Na₂CO₃ + HCl)' },
    { id: 'ch_flame', text: 'Сделай «Пробу пламени» с солью металла (например, CuSO₄ → зелёное пламя!)' },
    { id: 'ch_gas_test', text: 'Получи газ и нажми «Проверить газ» (хлопок H₂ или проба CO₂)' },
    { id: 'ch_heat', text: 'Включи спиртовку и нагрей раствор выше 60°C' },
  ]

  const initScene = (ctx: Lab3DContext) => {
    const { scene } = ctx
    let disposed = false

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.9))
    const dir = new THREE.DirectionalLight(0xffffff, 1.3)
    dir.position.set(4.5, 9.5, 6.5)
    dir.castShadow = true
    dir.shadow.mapSize.set(1024, 1024)
    scene.add(dir)

    // 1. Ceramic tiled lab bench + chemistry classroom backsplash wall
    const benchTex = makeLabTileTexture(false)
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 0.28, 6.6),
      new THREE.MeshStandardMaterial({ map: benchTex, roughness: 0.65, metalness: 0.05 }),
    )
    bench.position.y = -0.14
    bench.receiveShadow = true
    scene.add(bench)

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 6.2, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 }),
    )
    backWall.position.set(0, 2.95, -3.2)
    backWall.receiveShadow = true
    scene.add(backWall)

    // Periodic Table wall poster!
    const periodicTex = makePeriodicTableTexture()
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 3.4),
      new THREE.MeshStandardMaterial({ map: periodicTex, roughness: 0.55 }),
    )
    poster.position.set(0, 3.85, -3.08)
    scene.add(poster)

    // Wooden wall reagent shelf
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.12, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.65 }),
    )
    shelf.position.set(0, 1.55, -2.65)
    shelf.castShadow = true
    shelf.receiveShadow = true
    scene.add(shelf)
    for (const bx of [-2.8, 2.8]) {
      const br = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.45, 0.65),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }),
      )
      br.position.set(bx, 1.28, -2.75)
      scene.add(br)
    }

    // Fallback tripod & beaker (hidden once chem_glassware.glb loads)
    const fbHardware = new THREE.Group()
    const metal = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.3 })
    const fbRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.048, 12, 32), metal)
    fbRing.rotation.x = Math.PI / 2
    fbRing.position.y = 1.2
    fbHardware.add(fbRing)
    const fbBeaker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.84, 2.0, 32, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.05, side: THREE.DoubleSide }),
    )
    fbBeaker.position.y = 2.25
    fbHardware.add(fbBeaker)
    scene.add(fbHardware)

    // Crisp wrapped borosilicate graduation scale (50..250 ml) around beaker!
    const scaleTex = makeBeakerScaleTexture()
    const scaleCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.885, 0.855, 1.85, 36, 1, true),
      new THREE.MeshBasicMaterial({ map: scaleTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    )
    scaleCyl.position.y = 2.22
    scaleCyl.rotation.y = -Math.PI / 2
    scene.add(scaleCyl)

    // Spirit burner flame (inner blue + outer dynamic color + additive glow sprite)
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92 })
    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 18), flameOuterMat)
    flameOuter.position.y = 1.02
    flameOuter.visible = false
    const flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.42, 14),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    )
    flameInner.position.y = 0.9
    flameInner.visible = false
    const flameGlowTex = makeGlowSpriteTexture('#ffffff', '#fb923c', 'rgba(249,115,22,0)')
    const flameGlowMat = new THREE.SpriteMaterial({
      map: flameGlowTex,
      color: 0xf97316,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
    const flameGlow = new THREE.Sprite(flameGlowMat)
    flameGlow.position.y = 1.0
    flameGlow.scale.set(1.55, 1.55, 1)
    flameGlow.visible = false
    const flameLight = new THREE.PointLight(0xf97316, 0, 5)
    flameLight.position.y = 1.05
    scene.add(flameOuter, flameInner, flameGlow, flameLight)

    // 3D Platinum Flame-Test Wire Loop (swings into flame when pressing "Проба пламени")
    const wireGroup = new THREE.Group()
    wireGroup.visible = false
    const wHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.04, 1.1, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
    )
    wHandle.rotation.z = Math.PI / 2
    wHandle.position.set(1.3, 0.96, 0.15)
    const wRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 }),
    )
    wRod.rotation.z = Math.PI / 2
    wRod.position.set(0.45, 0.96, 0.15)
    const wLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.012, 10, 18),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.8 }),
    )
    wLoop.position.set(0.0, 0.96, 0.15)
    wireGroup.add(wHandle, wRod, wLoop)
    scene.add(wireGroup)

    // Dynamic liquid + meniscus inside beaker
    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.76,
      roughness: 0.1,
      clearcoat: 0.8,
    })
    const liquidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.77, 1.5, 32), liquidMat)
    liquidMesh.position.y = 1.32
    liquidMesh.visible = false
    scene.add(liquidMesh)

    // Precipitate layer
    const precipMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 })
    const precipMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.16, 28), precipMat)
    precipMesh.position.y = 1.40
    precipMesh.visible = false
    scene.add(precipMesh)

    // Foam ring when gas bubbles vigorously
    const foamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.78, 0.09, 28),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, roughness: 0.9 }),
    )
    foamMesh.visible = false
    scene.add(foamMesh)

    // Animated pouring liquid stream + pipette tip above beaker
    const pourMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82, roughness: 0.08 })
    const pourStream = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 1, 14), pourMat)
    pourStream.visible = false
    const pipette = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.025, 0.75, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, roughness: 0.05 }),
    )
    pipette.position.set(0, 3.95, 0)
    pipette.visible = false
    scene.add(pourStream, pipette)

    // Pool of metal granules (Zn, Mg, Cu) that drop & rest on beaker bottom
    const granPool: THREE.Mesh[] = []
    const granGeo = new THREE.DodecahedronGeometry(0.075, 0)
    for (let i = 0; i < 16; i++) {
      const gm = new THREE.Mesh(granGeo, new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 }))
      gm.visible = false
      scene.add(gm)
      granPool.push(gm)
    }

    // Rising gas bubbles
    const bubbles: THREE.Mesh[] = []
    const bGeo = new THREE.SphereGeometry(0.048, 10, 10)
    const bMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })
    for (let i = 0; i < 28; i++) {
      const bm = new THREE.Mesh(bGeo, bMat)
      bm.visible = false
      bm.userData = {
        rx: (Math.random() - 0.5) * 1.15,
        rz: (Math.random() - 0.5) * 1.15,
        speed: 0.75 + Math.random() * 1.2,
        offset: Math.random(),
      }
      scene.add(bm)
      bubbles.push(bm)
    }

    // Rising steam clouds (> 75°C)
    const steamPuffs: THREE.Mesh[] = []
    const stGeo = new THREE.SphereGeometry(0.24, 10, 10)
    for (let i = 0; i < 10; i++) {
      const sm = new THREE.Mesh(
        stGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 1, depthWrite: false }),
      )
      sm.visible = false
      sm.userData = {
        rx: (Math.random() - 0.5) * 0.65,
        rz: (Math.random() - 0.5) * 0.65,
        offset: i / 10,
      }
      scene.add(sm)
      steamPuffs.push(sm)
    }

    // H2 Pop-test flash sprite at beaker mouth
    const popFlash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowSpriteTexture('#ffffff', '#38bdf8', 'rgba(59,130,246,0)'),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    popFlash.position.set(0, 3.35, 0)
    popFlash.visible = false
    scene.add(popFlash)

    // Thermometer dipped in beaker
    const thermTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 2.35, 14),
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.62, roughness: 0.05 }),
    )
    thermTube.position.set(0.45, 2.6, 0)
    thermTube.rotation.z = -0.14
    const mercury = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 1.0, 10),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    )
    mercury.position.set(0.55, 1.95, 0)
    mercury.rotation.z = -0.14
    scene.add(thermTube, mercury)

    // Load Blender 5.1.1 chem_glassware.glb and populate the full chemistry workbench!
    const bottleLabelTexs: THREE.CanvasTexture[] = []
    loadGLB('/models/labs3d/chem_glassware.glb').then((glb) => {
      if (!glb || disposed) return

      // Upgrade borosilicate glass meshes to crisp studio physical glass
      const crispGlass = new THREE.MeshPhysicalMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.3,
        roughness: 0.05,
        metalness: 0.02,
        clearcoat: 1.0,
        envMapIntensity: 1.7,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      glb.traverse((ch) => {
        const mesh = ch as THREE.Mesh
        if (!mesh.isMesh) return
        if (/Glass|Beaker|ErlenmeyerMesh|GradBody|TestTube_/i.test(mesh.name)) {
          mesh.material = crispGlass
        } else {
          mesh.castShadow = true
          mesh.receiveShadow = true
        }
      })

      const tripod = glb.getObjectByName('TripodStand')
      const burner = glb.getObjectByName('SpiritBurner')
      const beakerNode = glb.getObjectByName('LabBeaker')
      const flask = glb.getObjectByName('ErlenmeyerFlask')
      const gcyl = glb.getObjectByName('GraduatedCylinder')
      const rack = glb.getObjectByName('TestTubeRack')
      const bottleTemplate = glb.getObjectByName('ReagentBottle')

      if (tripod) {
        tripod.position.set(0, 0, 0)
        scene.add(tripod)
      }
      if (burner) {
        burner.position.set(0, 0, 0)
        scene.add(burner)
      }
      if (beakerNode) {
        beakerNode.position.set(0, 1.25, 0)
        scene.add(beakerNode)
        fbHardware.visible = false
      }
      if (flask) {
        flask.position.set(-2.35, 0, 0.35)
        scene.add(flask)
      }
      if (gcyl) {
        gcyl.position.set(-3.25, 0, -0.35)
        scene.add(gcyl)
      }
      if (rack) {
        rack.position.set(2.6, 0, -0.25)
        rack.rotation.y = -0.35
        scene.add(rack)
      }
      if (bottleTemplate) {
        SHELF_BOTTLES.forEach((bInfo, idx) => {
          const bClone = bottleTemplate.clone(true)
          const bx = -2.5 + idx * 1.0
          bClone.position.set(bx, 1.61, -2.55)
          bClone.userData.clickableId = `bottle_${bInfo.id}`
          // Colored liquid inside bottle
          const liq = new THREE.Mesh(
            new THREE.CylinderGeometry(0.20, 0.20, 0.38, 18),
            new THREE.MeshStandardMaterial({ color: bInfo.color, transparent: true, opacity: 0.78, roughness: 0.15 }),
          )
          liq.position.y = 0.24
          bClone.add(liq)
          // Readable reagent label on bottle front!
          const lTex = makeBottleLabelTexture(bInfo.formula, bInfo.name, bInfo.accent)
          bottleLabelTexs.push(lTex)
          const lbl = new THREE.Mesh(
            new THREE.PlaneGeometry(0.42, 0.21),
            new THREE.MeshBasicMaterial({ map: lTex }),
          )
          lbl.position.set(0, 0.30, 0.27)
          bClone.add(lbl)
          scene.add(bClone)
        })
      }
    })

    objsRef.current = {
      liquidMesh, liquidMat, precipMesh, precipMat, foamMesh,
      bubbles, steamPuffs, granPool, pourStream, pourMat, pipette,
      flameOuter, flameOuterMat, flameInner, flameGlow, flameGlowMat, flameLight,
      wireGroup, popFlash, mercury,
    }

    return () => {
      disposed = true
      benchTex.dispose()
      periodicTex.dispose()
      scaleTex.dispose()
      flameGlowTex.dispose()
      bottleLabelTexs.forEach((t) => t.dispose())
    }
  }

  const onFrame = (dt: number, elapsed: number) => {
    const s = stateRef.current
    const o = objsRef.current
    const a = animRef.current
    if (!o.liquidMesh) return

    // Liquid height & color
    let topY = 1.35
    if (s.chemState.fillRatio > 0) {
      o.liquidMesh.visible = true
      const h = 0.26 + s.chemState.fillRatio * 1.38
      o.liquidMesh.scale.y = h / 1.5
      o.liquidMesh.position.y = 1.32 + h / 2
      topY = 1.32 + h
      o.liquidMat.color.lerp(new THREE.Color(s.chemState.liquidColor), 0.12)
    } else {
      o.liquidMesh.visible = false
    }

    // Animated pouring liquid stream
    if (a.pourTimer > 0) {
      a.pourTimer = Math.max(0, a.pourTimer - dt)
      o.pourStream.visible = true
      o.pipette.visible = true
      o.pourMat.color.setHex(a.pourColor)
      const streamLen = Math.max(0.2, 3.6 - topY)
      o.pourStream.scale.set(1, streamLen, 1)
      o.pourStream.position.set(0, topY + streamLen / 2, 0)
    } else {
      o.pourStream.visible = false
      o.pipette.visible = false
    }

    // Dropping metal granules settling on bottom
    o.granPool.forEach((gm: THREE.Mesh, idx: number) => {
      const g = a.granules[idx]
      if (!g) {
        gm.visible = false
        return
      }
      gm.visible = true
      if (g.y > 1.40) {
        g.y = Math.max(1.40, g.y - dt * 3.8)
      }
      gm.position.set(g.x, g.y, g.z)
      ;(gm.material as THREE.MeshStandardMaterial).color.setHex(g.color)
    })

    // Precipitate
    if (s.chemState.precipColor !== null) {
      o.precipMesh.visible = true
      o.precipMat.color.setHex(s.chemState.precipColor)
    } else {
      o.precipMesh.visible = false
    }

    // Flame & Flame Test coloration!
    if (a.flameTestTimer > 0) {
      a.flameTestTimer = Math.max(0, a.flameTestTimer - dt)
      o.wireGroup.visible = true
      o.wireGroup.position.x = THREE.MathUtils.lerp(o.wireGroup.position.x, 0, dt * 7)
    } else {
      o.wireGroup.visible = false
      o.wireGroup.position.x = 1.2
    }

    const activeFlameColor = a.flameTestTimer > 0 ? a.flameColorHex : 0xf97316
    o.flameOuter.visible = s.heating
    o.flameInner.visible = s.heating
    o.flameGlow.visible = s.heating
    o.flameLight.intensity = s.heating ? 2.1 : 0
    if (s.heating) {
      o.flameOuterMat.color.lerp(new THREE.Color(activeFlameColor), 0.2)
      o.flameGlowMat.color.copy(o.flameOuterMat.color)
      o.flameLight.color.copy(o.flameOuterMat.color)
      const flicker = 0.92 + Math.sin(elapsed * 24) * 0.11
      o.flameOuter.scale.set(flicker, 0.95 + Math.cos(elapsed * 19) * 0.14, flicker)
    }

    // H2 pop flash animation
    if (a.gasPopTimer > 0) {
      a.gasPopTimer = Math.max(0, a.gasPopTimer - dt)
      o.popFlash.visible = true
      const p = a.gasPopTimer / 0.85
      o.popFlash.scale.setScalar(0.8 + (1 - p) * 2.2)
      o.popFlash.material.opacity = p
    } else {
      o.popFlash.visible = false
    }

    // Mercury column
    o.mercury.scale.y = Math.max(0.15, (s.tempC - 15) / 90)

    // Bubbles + foam (gas reaction OR boiling >= 92°C)
    const showBubbles = (Boolean(s.chemState.gas) || s.tempC >= 92) && s.chemState.fillRatio > 0
    o.foamMesh.visible = Boolean(s.chemState.gas) && s.chemState.fillRatio > 0
    if (o.foamMesh.visible) {
      o.foamMesh.position.y = topY + 0.02 + Math.sin(elapsed * 8) * 0.015
    }
    o.bubbles.forEach((bm: THREE.Mesh) => {
      bm.visible = showBubbles
      if (showBubbles) {
        const u = (elapsed * bm.userData.speed + bm.userData.offset) % 1
        bm.position.set(bm.userData.rx, 1.38 + u * Math.max(0.2, topY - 1.4), bm.userData.rz)
      }
    })

    // Rising steam clouds above 75°C
    const showSteam = s.tempC >= 75 && s.chemState.fillRatio > 0
    o.steamPuffs.forEach((sm: THREE.Mesh) => {
      sm.visible = showSteam
      if (showSteam) {
        const u = (elapsed * 0.45 + sm.userData.offset) % 1
        sm.position.set(sm.userData.rx * (1 + u * 0.6), topY + 0.35 + u * 1.9, sm.userData.rz * (1 + u * 0.6))
        sm.scale.setScalar(0.45 + u * 1.3)
        ;(sm.material as THREE.MeshStandardMaterial).opacity = Math.sin(u * Math.PI) * 0.32
      }
    })
  }

  const groups: Array<{ key: Reagent['group']; label: string }> = [
    { key: 'acid', label: 'Кислоты' },
    { key: 'alkali', label: 'Щёлочи' },
    { key: 'salt', label: 'Соли' },
    { key: 'metal', label: 'Металлы' },
    { key: 'indicator', label: 'Индикаторы' },
    { key: 'base', label: 'Вода' },
  ]

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 z-30">
        <div className="flex items-center gap-2.5">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-100">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold dark:text-white leading-tight">Химическая 3D-лаборатория</h1>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">3D-кабинет · Таблица Менделеева · Проба пламени и газов</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="chemistry"
            labTitle="Химическая 3D-лаборатория"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            details={{ reactions_logged: log.length }}
            theme="auto"
          />
          <button
            type="button"
            onClick={startMystery}
            className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold inline-flex items-center gap-1"
          >
            <HelpCircle size={14} /> Загадка
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !muted
              setMuted(next)
              setLabMuted(next)
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
            title={muted ? 'Включить звук' : 'Выключить звук'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
            Заданий: {doneIds.length} / {tasks.length}
          </span>
        </div>
      </div>

      {flameBanner && (
        <div
          data-testid="chem-flame-banner"
          className="px-3.5 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2"
        >
          <span>{flameBanner}</span>
          <button type="button" onClick={() => setFlameBanner(null)} className="text-emerald-700 dark:text-emerald-300 px-1.5">
            ✕
          </button>
        </div>
      )}

      {mysterySecret && (
        <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-700 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-purple-900 dark:text-purple-200">🧪 {mysteryMsg}</span>
          <div className="flex flex-wrap gap-1.5">
            {MYSTERY_POOL.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  if (m.id === mysterySecret) {
                    setMysteryMsg(`✅ Верно! В стакане было вещество ${m.label}!`)
                    setMysterySecret(null)
                    playTaskSuccess()
                  } else {
                    setMysteryMsg(`❌ Нет, это не ${m.label}. Проверьте pH или сделайте пробу пламени!`)
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 font-bold text-purple-800 dark:text-purple-200 hover:bg-purple-100"
              >
                Это {m.id}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT: Reagents / Tasks */}
        <div className="w-full lg:w-[260px] shrink-0 h-[28dvh] lg:h-full bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-3 space-y-3 overflow-y-auto">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setLeftTab('reagents')}
              className={`py-1.5 rounded-lg ${leftTab === 'reagents' ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Реактивы (18)
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('tasks')}
              className={`py-1.5 rounded-lg ${leftTab === 'tasks' ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Задания ({doneIds.length}/{tasks.length})
            </button>
          </div>

          {leftTab === 'reagents' ? (
            <div className="space-y-2.5">
              {groups.map((grp) => (
                <div key={grp.key} className="space-y-1">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400">{grp.label}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {REAGENTS.filter((r) => r.group === grp.key).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        data-testid={`reagent-${r.id}`}
                        onClick={() => addReagent(r.id)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-left transition"
                      >
                        <div className="font-extrabold text-xs text-slate-900 dark:text-white">{r.formula}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{r.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {tasks.map((t) => {
                const ok = doneIds.includes(t.id)
                return (
                  <div
                    key={t.id}
                    className={`p-2.5 rounded-xl border flex items-start gap-2 ${
                      ok ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-900 dark:text-emerald-200' : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <CheckCircle2 size={15} className={`shrink-0 mt-0.5 ${ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span className={ok ? 'line-through opacity-80' : 'font-semibold'}>{t.text}</span>
                  </div>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  resetCompletedTasks('chemistry')
                  setDoneIds([])
                }}
                className="text-[11px] font-bold text-slate-400 hover:text-rose-500"
              >
                Сбросить прогресс
              </button>
            </div>
          )}
        </div>

        {/* CENTER: Full-Height 3D Chemistry Room */}
        <div className="relative flex-1 min-h-0 overflow-hidden bg-slate-100 h-[44dvh] lg:h-full">
          <Lab3DViewport
            background={0xeef2f6}
            cameraPos={[0.1, 3.1, 9.2]}
            cameraTarget={[0, 2.0, -0.5]}
            onInit={initScene}
            onFrame={onFrame}
            onObjectClick={(id) => {
              if (id.startsWith('bottle_')) {
                addReagent(id.replace('bottle_', ''))
              }
            }}
          />
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-white/95 backdrop-blur px-2 py-1.5 rounded-2xl shadow-lg border border-slate-200 max-w-[96%] overflow-x-auto">
            <button
              type="button"
              data-testid="chem-heat-btn"
              onClick={() => {
                setHeating((h) => {
                  if (!h) playFlameWhoosh()
                  return !h
                })
              }}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${
                heating ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-800 hover:bg-orange-100'
              }`}
            >
              <Flame size={13} /> {heating ? 'Выкл.' : 'Огонь'}
            </button>
            <button
              type="button"
              data-testid="chem-flame-btn"
              onClick={runFlameTest}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1 border border-emerald-200 whitespace-nowrap"
            >
              <Sparkles size={12} /> Пламя
            </button>
            <button
              type="button"
              data-testid="chem-gas-btn"
              onClick={runGasTest}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 border whitespace-nowrap ${
                chemState.gas
                  ? 'bg-indigo-600 text-white border-indigo-600 animate-pulse'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-indigo-50'
              }`}
            >
              <Wind size={12} /> Газ
            </button>
            <button
              type="button"
              data-testid="chem-clear-btn"
              onClick={clearBeaker}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 size={13} /> Вылить
            </button>
          </div>
        </div>

        {/* RIGHT: Live pH, Temp & Reaction Log */}
        <div className="w-full lg:w-[295px] shrink-0 h-[28dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-3.5 space-y-3.5 text-xs overflow-y-auto">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-extrabold dark:text-white">
              <span>Шкала pH</span>
              <span data-testid="chem-ph-readout" className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                pH {chemState.pH} · {chemState.pHLabel}
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-gradient-to-r from-red-500 via-yellow-400 via-green-500 to-indigo-700">
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-900 shadow transition-all"
                style={{ left: `${(chemState.pH / 14) * 100}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-bold">
              <span>0 (кислота)</span>
              <span>7</span>
              <span>14 (щёлочь)</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
              <div className="text-[10px] text-slate-400">Температура</div>
              <div className="font-extrabold text-sm dark:text-white">{tempC}°C</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
              <div className="text-[10px] text-slate-400">Порций в стакане</div>
              <div className="font-extrabold text-sm dark:text-white">{beaker.length} / 8</div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] font-extrabold uppercase text-slate-400">В стакане сейчас</div>
            {beaker.length === 0 ? (
              <div className="text-slate-400 italic">Пусто — нажмите на реактив слева или баночку на полке!</div>
            ) : (
              <div className="flex flex-wrap gap-1">
                {beaker.map((id, i) => (
                  <span key={i} className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-[11px] dark:text-slate-200">
                    {mysterySecret && i === 0 ? '❓' : REAGENTS.find((r) => r.id === id)?.formula || id}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t dark:border-slate-800">
            <div className="text-[10px] font-extrabold uppercase text-slate-400 flex items-center gap-1">
              <FlaskConical size={12} /> Журнал реакций
            </div>
            {log.length === 0 ? (
              <div className="text-slate-400 text-[11px]">Смешайте 2 вещества, чтобы увидеть уравнение реакции.</div>
            ) : (
              <div className="space-y-1.5">
                {log.map((item, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-0.5">
                    <div className="font-mono font-extrabold text-[11px] text-indigo-800 dark:text-indigo-300">{item.eq}</div>
                    <div className="text-[11px] text-slate-700 dark:text-slate-300">{item.desc}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
