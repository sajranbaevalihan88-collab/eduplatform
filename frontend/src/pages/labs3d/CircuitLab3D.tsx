import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { ArrowLeft, CheckCircle2, Compass, Power, RotateCcw, Tag, Volume2, VolumeX, Zap } from 'lucide-react'
import { Lab3DContext, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { GuidedTourCard, TourStep } from './components/GuidedTourCard'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { LabLMSBar } from './components/LabLMSBar'
import {
  makeAmmeterDialTexture,
  makeBatteryLabelTexture,
  makeGlowSpriteTexture,
  makeLabTileTexture,
} from './components/labTextures'
import { isLabMuted, playBulbClick, playSwitchClack, playTaskSuccess, setLabMuted } from './components/labAudio'

type Mode = 'series' | 'parallel'

const CIRCUIT_TOUR: TourStep[] = [
  {
    title: 'Источник тока (Батарея)',
    subtitle: 'ЭДС U = 1.5 В / 4.5 В / 9 В',
    description: 'Батарея создаёт разность потенциалов и «толкает» заряды по замкнутому контуру от красного плюса (+) к чёрному минусу (−).',
    facts: [{ label: 'Напряжения', value: '1.5 / 4.5 / 9 В' }, { label: 'Роль', value: 'Источник энергии' }],
    cameraPos: [-3.6, 2.7, 3.8],
    cameraTarget: [-2.4, 0.7, 0.4],
  },
  {
    title: 'Ключ (Рубильник)',
    subtitle: 'Кликай прямо по 3D-рубильнику!',
    description: 'Пока медный нож поднят, цепь разомкнута — ток равен 0 А. Опусти рубильник в медные губки, чтобы замкнуть контур.',
    facts: [{ label: 'Разомкнут', value: 'I = 0 A' }, { label: 'Замкнут', value: 'Ток течёт' }],
    cameraPos: [0, 2.4, 4.4],
    cameraTarget: [0, 0.4, 1.9],
  },
  {
    title: 'Амперметр (0–3.0 A)',
    subtitle: 'Измеряет силу тока I в амперах (A)',
    description: 'Амперметр включается в цепь последовательно. Его стрелка на градуированной шкале показывает точный ток I = U / R.',
    facts: [{ label: 'Шкала', value: '0.0 — 3.0 A' }, { label: 'Формула', value: 'I = U / R' }],
    cameraPos: [3.6, 2.6, 3.6],
    cameraTarget: [2.4, 0.65, 0.4],
  },
  {
    title: 'Лампы накаливания (E10)',
    subtitle: 'Видимая вольфрамовая спираль · R = 6 Ω',
    description: 'Кликни по любой лампочке прямо в 3D, чтобы выкрутить её! В последовательной цепи погаснут обе, а в параллельной вторая ветвь продолжит работать независимо.',
    facts: [{ label: 'R одной лампы', value: '6.0 Ω' }, { label: 'Фишка', value: 'Клик = выкрутить' }],
    cameraPos: [0, 3.2, 3.6],
    cameraTarget: [0, 0.75, -1.6],
  },
  {
    title: 'Последовательное vs Параллельное',
    subtitle: 'Независимые ветви тока',
    description: 'Последовательно: R_общ = 12 Ω (один контур). Параллельно: R_общ = 3 Ω — заряды бегут по ДВУМ независимым веткам, и ток в 4 раза выше!',
    facts: [{ label: 'Посл. R_общ', value: '12.0 Ω' }, { label: 'Паралл. R_общ', value: '3.0 Ω' }],
    cameraPos: [0, 5.2, 6.2],
    cameraTarget: [0, 0.4, 0],
  },
]

function makeHelixFilament(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = []
  const turns = 6
  const steps = 48
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = t * turns * Math.PI * 2
    const x = (t - 0.5) * 0.24
    const y = 0.72 + Math.sin(a) * 0.036
    const z = Math.cos(a) * 0.036
    pts.push(new THREE.Vector3(x, y, z))
  }
  const curve = new THREE.CatmullRomCurve3(pts)
  return new THREE.TubeGeometry(curve, 54, 0.011, 6, false)
}

export default function CircuitLab3D() {
  const [closed, setClosed] = useState(false)
  const [mode, setMode] = useState<Mode>('series')
  const [voltage, setVoltage] = useState<1.5 | 4.5 | 9>(4.5)
  const [bulb1On, setBulb1On] = useState(true)
  const [bulb2On, setBulb2On] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [tourIdx, setTourIdx] = useState<number | null>(null)
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('circuit'))
  const [clickedHint, setClickedHint] = useState('Кликните по 3D-рубильнику, батарее или лампочке!')

  const ctxRef = useRef<Lab3DContext | null>(null)
  const objsRef = useRef<any>({})

  const R_BULB = 6.0
  const physics = useMemo(() => {
    if (!closed) {
      return { current: 0, totalR: Infinity, b1Power: 0, b2Power: 0, b1Lit: false, b2Lit: false }
    }
    if (mode === 'series') {
      if (!bulb1On || !bulb2On) {
        return { current: 0, totalR: Infinity, b1Power: 0, b2Power: 0, b1Lit: false, b2Lit: false }
      }
      const totalR = R_BULB * 2
      const current = voltage / totalR
      const pEach = current * current * R_BULB
      return { current, totalR, b1Power: pEach, b2Power: pEach, b1Lit: true, b2Lit: true }
    }
    const g1 = bulb1On ? 1 / R_BULB : 0
    const g2 = bulb2On ? 1 / R_BULB : 0
    const gTot = g1 + g2
    if (gTot <= 0) {
      return { current: 0, totalR: Infinity, b1Power: 0, b2Power: 0, b1Lit: false, b2Lit: false }
    }
    const totalR = 1 / gTot
    const current = voltage / totalR
    const p1 = bulb1On ? (voltage * voltage) / R_BULB : 0
    const p2 = bulb2On ? (voltage * voltage) / R_BULB : 0
    return { current, totalR, b1Power: p1, b2Power: p2, b1Lit: bulb1On, b2Lit: bulb2On }
  }, [closed, mode, voltage, bulb1On, bulb2On])

  const stateRef = useRef({ closed, mode, voltage, bulb1On, bulb2On, showLabels, physics, phaseMain: 0, phaseB1: 0, phaseB2: 0 })
  useEffect(() => {
    stateRef.current = { ...stateRef.current, closed, mode, voltage, bulb1On, bulb2On, showLabels, physics }
  }, [closed, mode, voltage, bulb1On, bulb2On, showLabels, physics])

  // Update battery front label plate texture when voltage changes
  useEffect(() => {
    const mat: THREE.MeshBasicMaterial | undefined = objsRef.current.batPlateMat
    if (!mat) return
    const prev = mat.map
    mat.map = makeBatteryLabelTexture(voltage)
    mat.needsUpdate = true
    prev?.dispose()
  }, [voltage])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('circuit', next)
      playTaskSuccess()
      return next
    })
  }

  useEffect(() => {
    if (closed && physics.current > 0) markDone('c_close')
    if (closed && mode === 'parallel' && bulb1On && bulb2On) markDone('c_parallel')
    if (closed && mode === 'series' && (!bulb1On || !bulb2On)) markDone('c_series_unscrew')
    if (closed && mode === 'parallel' && bulb1On !== bulb2On) markDone('c_parallel_unscrew')
  }, [closed, mode, bulb1On, bulb2On, physics.current])

  const tasks = [
    { id: 'c_close', text: 'Замкни рубильник и получи ток в цепи (I > 0 A)' },
    { id: 'c_series_unscrew', text: 'В последовательной цепи кликни по лампе, чтобы выкрутить её — посмотри на ток' },
    { id: 'c_parallel', text: 'Переключи схему на «Параллельное» соединение и сравни ток с последовательным' },
    { id: 'c_parallel_unscrew', text: 'В параллельной цепи выкрути одну лампу — убедись, что вторая ветвь горит!' },
  ]

  const toggleSwitch = () => {
    setClosed((prev) => {
      const next = !prev
      playSwitchClack(next)
      setClickedHint(next ? 'Рубильник замкнут — цепь под напряжением!' : 'Рубильник разомкнут — ток остановлен.')
      return next
    })
  }

  const toggleBulb1 = () => {
    setBulb1On((prev) => {
      const next = !prev
      playBulbClick(next)
      setClickedHint(next ? 'Лампа №1 вкручена в цоколь.' : 'Лампа №1 выкручена!')
      return next
    })
  }

  const toggleBulb2 = () => {
    setBulb2On((prev) => {
      const next = !prev
      playBulbClick(next)
      setClickedHint(next ? 'Лампа №2 вкручена в цоколь.' : 'Лампа №2 выкручена!')
      return next
    })
  }

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    let disposed = false

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.55))
    const key = new THREE.DirectionalLight(0xffffff, 1.4)
    key.position.set(5, 10, 6)
    key.castShadow = true
    scene.add(key)

    // Tiled dark laboratory bench
    const tileTex = makeLabTileTexture(true)
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.24, 6.8),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.65, metalness: 0.08 }),
    )
    table.position.y = -0.12
    table.receiveShadow = true
    scene.add(table)

    // 1. Battery (left)
    const batGroup = new THREE.Group()
    batGroup.position.set(-2.4, 0, 0.4)
    batGroup.userData.clickableId = 'battery'
    const fbBat = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.04, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
    )
    fbBat.position.y = 0.52
    const batPlateTex = makeBatteryLabelTexture(voltage)
    const batPlateMat = new THREE.MeshBasicMaterial({ map: batPlateTex })
    const batPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.68), batPlateMat)
    batPlate.position.set(0, 0.48, 0.365)
    const batLabel = createLabel('Батарея · 4.5 В', 'dark')
    batLabel.position.set(0, 1.55, 0)
    batGroup.add(fbBat, batPlate, batLabel)
    scene.add(batGroup)

    // 2. Knife switch (front center)
    const swGroup = new THREE.Group()
    swGroup.position.set(0, 0, 1.9)
    swGroup.userData.clickableId = 'switch'
    const fbSwBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.16, 0.68),
      new THREE.MeshStandardMaterial({ color: 0x334155 }),
    )
    fbSwBase.position.y = 0.08
    const swPivot = new THREE.Group()
    swPivot.position.set(-0.45, 0.24, 0)
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.055, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.92, roughness: 0.18 }),
    )
    blade.position.x = 0.46
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.075, 0.34, 18),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28 }),
    )
    handle.rotation.z = Math.PI / 2
    handle.position.x = 0.98
    swPivot.add(blade, handle)
    const swLabel = createLabel('Ключ: разомкнут', 'dark')
    swLabel.position.set(0, 0.95, 0)
    swGroup.add(fbSwBase, swPivot, swLabel)
    scene.add(swGroup)

    // 3. Ammeter (right) with graduated 0..3.0 A CanvasTexture dial!
    const ammGroup = new THREE.Group()
    ammGroup.position.set(2.4, 0, 0.4)
    ammGroup.userData.clickableId = 'ammeter'
    const fbAmmBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.18, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 }),
    )
    fbAmmBody.position.y = 0.59
    const dialTex = makeAmmeterDialTexture()
    const ammFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 40),
      new THREE.MeshBasicMaterial({ map: dialTex }),
    )
    ammFace.position.set(0, 0.65, 0.365)
    const needlePivot = new THREE.Group()
    needlePivot.position.set(0, 0.565, 0.375)
    const needle = new THREE.Mesh(
      new THREE.ConeGeometry(0.018, 0.36, 4),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
    )
    needle.position.y = 0.17
    const needleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 }),
    )
    needleCap.rotation.x = Math.PI / 2
    needlePivot.add(needle, needleCap)
    // Glossy protective dial glass cover
    const dialGlass = new THREE.Mesh(
      new THREE.CircleGeometry(0.43, 36),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, roughness: 0.04, clearcoat: 1.0 }),
    )
    dialGlass.position.set(0, 0.65, 0.39)
    const ammLabel = createLabel('0.00 A', 'accent')
    ammLabel.position.set(0, 1.52, 0)
    ammGroup.add(fbAmmBody, ammFace, needlePivot, dialGlass, ammLabel)
    scene.add(ammGroup)

    // 4. Two detailed incandescent bulbs with visible glowing tungsten coil & halo sprite
    const glowTex = makeGlowSpriteTexture('#fffbeb', '#fbbf24', 'rgba(245,158,11,0)')
    const filamentGeo = makeHelixFilament()

    const makeBulb = (x: number, id: string, title: string) => {
      const g = new THREE.Group()
      g.position.set(x, 0, -1.6)
      g.userData.clickableId = id
      const fbSocket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.42, 0.3, 24),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 }),
      )
      fbSocket.position.y = 0.15

      const removable = new THREE.Group()
      // Brass E10 threaded screw base
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.17, 0.22, 22),
        new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.22 }),
      )
      screw.position.y = 0.34
      // Glass inner pinch + lead wires + coiled tungsten filament!
      const leadMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 })
      for (const lx of [-0.11, 0.11]) {
        const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), leadMat)
        lead.position.set(lx, 0.58, 0)
        removable.add(lead)
      }
      const filamentMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0xff9f1c,
        emissiveIntensity: 0,
        metalness: 0.8,
        roughness: 0.25,
      })
      const filament = new THREE.Mesh(filamentGeo, filamentMat)
      removable.add(filament)

      // Crystal clear glass bulb envelope
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xfef9c3,
        emissive: 0xf59e0b,
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0.36,
        roughness: 0.06,
        metalness: 0.02,
        clearcoat: 1.0,
        envMapIntensity: 1.5,
      })
      const glass = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 28), glassMat)
      glass.position.y = 0.72
      const haloMat = new THREE.SpriteMaterial({
        map: glowTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
      const halo = new THREE.Sprite(haloMat)
      halo.position.y = 0.72
      halo.scale.set(1.75, 1.75, 1)

      const glowLight = new THREE.PointLight(0xfbbf24, 0, 5.5)
      glowLight.position.y = 0.78
      removable.add(screw, glass, halo, glowLight)

      const lbl = createLabel(`${title} · 6 Ω`, 'dark')
      lbl.position.set(0, 1.38, 0)
      g.add(fbSocket, removable, lbl)
      scene.add(g)
      return { group: g, fbSocket, removable, filamentMat, glassMat, haloMat, glowLight, lbl }
    }
    const b1 = makeBulb(-1.1, 'bulb1', 'Лампа 1')
    const b2 = makeBulb(1.1, 'bulb2', 'Лампа 2')

    // Load Blender 5.1.1 circuit_kit.glb and mount high-detail beveled hardware
    loadGLB('/models/labs3d/circuit_kit.glb').then((glb) => {
      if (!glb || disposed) return
      const batNode = glb.getObjectByName('BatteryUnit')
      const swNode = glb.getObjectByName('SwitchBase')
      const ammNode = glb.getObjectByName('AmmeterCase')
      const sockNode = glb.getObjectByName('BulbSocket')
      if (batNode) {
        batGroup.add(batNode)
        fbBat.visible = false
      }
      if (swNode) {
        swGroup.add(swNode)
        fbSwBase.visible = false
      }
      if (ammNode) {
        ammGroup.add(ammNode)
        fbAmmBody.visible = false
      }
      if (sockNode) {
        b1.group.add(sockNode.clone(true))
        b2.group.add(sockNode.clone(true))
        b1.fbSocket.visible = false
        b2.fbSocket.visible = false
      }
    })

    // 5. Realistic insulated red (+) & black (-) wires for SERIES and PARALLEL topologies!
    const redWireMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.08 })
    const blkWireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.12 })
    const cyanWireMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.08 })

    const makeTube = (pts: THREE.Vector3[], mat: THREE.Material) => {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.08)
      return { curve, mesh: new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.044, 10, false), mat) }
    }

    // Shared lower return path: Ammeter -> Switch -> Battery (-)
    const returnPts = [
      new THREE.Vector3(2.4, 0.2, 0.4),
      new THREE.Vector3(2.4, 0.2, 1.9),
      new THREE.Vector3(0.58, 0.2, 1.9),
      new THREE.Vector3(-0.58, 0.2, 1.9),
      new THREE.Vector3(-2.4, 0.2, 1.9),
      new THREE.Vector3(-2.4, 0.2, 0.4),
    ]
    const returnWire = makeTube(returnPts, blkWireMat)
    scene.add(returnWire.mesh)

    // SERIES upper loop: Battery (+) -> Bulb 1 -> Bulb 2 -> Ammeter (+)
    const seriesGroup = new THREE.Group()
    const seriesRedPts = [
      new THREE.Vector3(-2.4, 0.2, 0.4),
      new THREE.Vector3(-2.4, 0.2, -1.6),
      new THREE.Vector3(-1.46, 0.2, -1.6),
      new THREE.Vector3(-0.74, 0.2, -1.6),
      new THREE.Vector3(0.74, 0.2, -1.6),
      new THREE.Vector3(1.46, 0.2, -1.6),
      new THREE.Vector3(2.4, 0.2, -1.6),
      new THREE.Vector3(2.4, 0.2, 0.4),
    ]
    const seriesWire = makeTube(seriesRedPts, redWireMat)
    seriesGroup.add(seriesWire.mesh)
    scene.add(seriesGroup)

    // Full series path curve for pulses
    const seriesFullCurve = new THREE.CatmullRomCurve3(
      [...seriesRedPts, ...returnPts.slice(1)],
      false,
      'catmullrom',
      0.06,
    )

    // PARALLEL topology: Front red (+) bus at z=-0.82 feeding both branches, Back blue return bus at z=-2.38!
    const parallelGroup = new THREE.Group()
    parallelGroup.visible = false
    const parInBus = makeTube(
      [
        new THREE.Vector3(-2.4, 0.2, 0.4),
        new THREE.Vector3(-2.4, 0.2, -0.82),
        new THREE.Vector3(-1.1, 0.2, -0.82),
        new THREE.Vector3(1.1, 0.2, -0.82),
      ],
      redWireMat,
    )
    const parOutBus = makeTube(
      [
        new THREE.Vector3(-1.1, 0.2, -2.38),
        new THREE.Vector3(1.1, 0.2, -2.38),
        new THREE.Vector3(2.4, 0.2, -2.38),
        new THREE.Vector3(2.4, 0.2, 0.4),
      ],
      cyanWireMat,
    )
    // Branch 1 path: front bus (-1.1, -0.82) -> Bulb 1 (-1.1, -1.6) -> back bus (-1.1, -2.38)
    const branch1Path = makeTube(
      [
        new THREE.Vector3(-1.1, 0.2, -0.82),
        new THREE.Vector3(-1.1, 0.2, -1.6),
        new THREE.Vector3(-1.1, 0.2, -2.38),
      ],
      redWireMat,
    )
    // Branch 2 path: front bus (+1.1, -0.82) -> Bulb 2 (+1.1, -1.6) -> back bus (+1.1, -2.38)
    const branch2Path = makeTube(
      [
        new THREE.Vector3(1.1, 0.2, -0.82),
        new THREE.Vector3(1.1, 0.2, -1.6),
        new THREE.Vector3(1.1, 0.2, -2.38),
      ],
      redWireMat,
    )
    // Brass T-junction nodes for visual clarity
    const jGeo = new THREE.SphereGeometry(0.085, 14, 14)
    const jMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 })
    for (const [jx, jz] of [
      [-1.1, -0.82],
      [1.1, -0.82],
      [-1.1, -2.38],
      [1.1, -2.38],
    ]) {
      const jn = new THREE.Mesh(jGeo, jMat)
      jn.position.set(jx, 0.2, jz)
      parallelGroup.add(jn)
    }
    parallelGroup.add(parInBus.mesh, parOutBus.mesh, branch1Path.mesh, branch2Path.mesh)
    scene.add(parallelGroup)

    // Parallel main-trunk curves (return loop + feeder)
    const parTrunkCurve1 = parInBus.curve
    const parTrunkCurve2 = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(1.1, 0.2, -2.38),
        new THREE.Vector3(2.4, 0.2, -2.38),
        new THREE.Vector3(2.4, 0.2, 0.4),
        new THREE.Vector3(2.4, 0.2, 1.9),
        new THREE.Vector3(0, 0.2, 1.9),
        new THREE.Vector3(-2.4, 0.2, 1.9),
        new THREE.Vector3(-2.4, 0.2, 0.4),
      ],
      false,
      'catmullrom',
      0.06,
    )

    // Animated charge pulses: series/main + independent branch1 + independent branch2!
    const pulseGeo = new THREE.SphereGeometry(0.082, 12, 12)
    const mainPulseMat = new THREE.MeshBasicMaterial({ color: 0xfef08a })
    const bPulseMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    const makePool = (count: number, mat: THREE.Material) => {
      const arr: THREE.Mesh[] = []
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(pulseGeo, mat)
        m.visible = false
        scene.add(m)
        arr.push(m)
      }
      return arr
    }
    const mainPulses = makePool(16, mainPulseMat)
    const b1Pulses = makePool(5, bPulseMat)
    const b2Pulses = makePool(5, bPulseMat)

    objsRef.current = {
      swPivot, needlePivot, b1, b2, batPlateMat,
      batLabel, swLabel, ammLabel,
      seriesGroup, parallelGroup,
      seriesFullCurve, parTrunkCurve1, parTrunkCurve2,
      branch1Curve: branch1Path.curve, branch2Curve: branch2Path.curve,
      mainPulses, b1Pulses, b2Pulses,
    }

    return () => {
      disposed = true
      tileTex.dispose()
      dialTex.dispose()
      glowTex.dispose()
      filamentGeo.dispose()
      batPlateMat.map?.dispose()
    }
  }

  const onObjectClick = (id: string) => {
    if (id === 'switch') {
      toggleSwitch()
    } else if (id === 'bulb1') {
      toggleBulb1()
    } else if (id === 'bulb2') {
      toggleBulb2()
    } else if (id === 'battery') {
      playBulbClick(true)
      setVoltage((v) => (v === 1.5 ? 4.5 : v === 4.5 ? 9 : 1.5))
      setClickedHint('Напряжение батареи переключено!')
    } else if (id === 'ammeter') {
      setClickedHint('Амперметр показывает ток I = U / R на шкале 0–3.0 A.')
    }
  }

  const onFrame = (dt: number) => {
    const s = stateRef.current
    const o = objsRef.current
    if (!o.swPivot) return

    // Toggle 3D CSS2D labels cleanly
    const vis = s.showLabels
    o.batLabel.visible = vis
    o.swLabel.visible = vis
    o.ammLabel.visible = vis
    o.b1.lbl.visible = vis
    o.b2.lbl.visible = vis
    ;(o.batLabel as CSS2DObject).element.textContent = `Батарея · ${s.voltage} В`
    ;(o.swLabel as CSS2DObject).element.textContent = s.closed ? 'Ключ: замкнут' : 'Ключ: разомкнут'
    ;(o.ammLabel as CSS2DObject).element.textContent = `${s.physics.current.toFixed(2)} A`
    ;(o.b1.lbl as CSS2DObject).element.textContent = s.bulb1On ? `Лампа 1 · ${s.physics.b1Power.toFixed(1)} Вт` : 'Лампа 1 (выкручена)'
    ;(o.b2.lbl as CSS2DObject).element.textContent = s.bulb2On ? `Лампа 2 · ${s.physics.b2Power.toFixed(1)} Вт` : 'Лампа 2 (выкручена)'

    // Knife switch smooth hinge animation
    const targetSw = s.closed ? 0 : 0.95
    o.swPivot.rotation.z += (targetSw - o.swPivot.rotation.z) * Math.min(1, dt * 11)

    // Switch wire topology meshes
    o.seriesGroup.visible = s.mode === 'series'
    o.parallelGroup.visible = s.mode === 'parallel'

    // Bulbs unscrew lift + spiral tungsten filament incandescent glow!
    const lift1 = s.bulb1On ? 0 : 0.48
    const lift2 = s.bulb2On ? 0 : 0.48
    o.b1.removable.position.y += (lift1 - o.b1.removable.position.y) * Math.min(1, dt * 10)
    o.b2.removable.position.y += (lift2 - o.b2.removable.position.y) * Math.min(1, dt * 10)

    const updateBulbGlow = (b: any, lit: boolean, power: number) => {
      const intensity = lit ? Math.min(3.5, 0.45 + power * 0.28) : 0
      const normP = Math.min(1, power / 10)
      b.filamentMat.emissiveIntensity = intensity * 1.9
      b.filamentMat.emissive.setHSL(0.08 + normP * 0.05, 1.0, 0.52 + normP * 0.35)
      b.glassMat.emissiveIntensity = intensity * 0.45
      b.haloMat.opacity = lit ? Math.min(0.85, 0.2 + normP * 0.65) : 0
      b.glowLight.intensity = intensity * 1.45
    }
    updateBulbGlow(o.b1, s.physics.b1Lit, s.physics.b1Power)
    updateBulbGlow(o.b2, s.physics.b2Lit, s.physics.b2Power)

    // Ammeter needle (+0.86 rad at 0A -> -0.86 rad at 3.0A matching CanvasTexture scale!)
    const normI = Math.min(1, s.physics.current / 3.0)
    const targetNeedle = 0.86 - normI * 1.72
    o.needlePivot.rotation.z += (targetNeedle - o.needlePivot.rotation.z) * Math.min(1, dt * 9)

    // Animated charge pulses
    if (s.mode === 'series') {
      o.b1Pulses.forEach((m: THREE.Mesh) => (m.visible = false))
      o.b2Pulses.forEach((m: THREE.Mesh) => (m.visible = false))
      if (s.physics.current > 0.01) {
        s.phaseMain = (s.phaseMain + dt * Math.min(0.55, 0.09 + s.physics.current * 0.14)) % 1
        o.mainPulses.forEach((m: THREE.Mesh, idx: number) => {
          m.visible = true
          const u = (s.phaseMain + idx / o.mainPulses.length) % 1
          m.position.copy(o.seriesFullCurve.getPointAt(u))
        })
      } else {
        o.mainPulses.forEach((m: THREE.Mesh) => (m.visible = false))
      }
    } else {
      // PARALLEL MODE: independent charge flow per branch!
      if (s.physics.current > 0.01) {
        s.phaseMain = (s.phaseMain + dt * Math.min(0.65, 0.11 + s.physics.current * 0.13)) % 1
        // Split 16 main pulses: 5 on input bus, 11 on return trunk
        for (let i = 0; i < 5; i++) {
          const m = o.mainPulses[i]
          m.visible = true
          m.position.copy(o.parTrunkCurve1.getPointAt((s.phaseMain * 1.4 + i / 5) % 1))
        }
        for (let i = 5; i < o.mainPulses.length; i++) {
          const m = o.mainPulses[i]
          m.visible = true
          m.position.copy(o.parTrunkCurve2.getPointAt((s.phaseMain + (i - 5) / 11) % 1))
        }
      } else {
        o.mainPulses.forEach((m: THREE.Mesh) => (m.visible = false))
      }

      const branchSpeed = Math.min(1.6, 0.35 + (s.voltage / R_BULB) * 0.45)
      if (s.physics.b1Lit) {
        s.phaseB1 = (s.phaseB1 + dt * branchSpeed) % 1
        o.b1Pulses.forEach((m: THREE.Mesh, idx: number) => {
          m.visible = true
          m.position.copy(o.branch1Curve.getPointAt((s.phaseB1 + idx / o.b1Pulses.length) % 1))
        })
      } else {
        o.b1Pulses.forEach((m: THREE.Mesh) => (m.visible = false))
      }

      if (s.physics.b2Lit) {
        s.phaseB2 = (s.phaseB2 + dt * branchSpeed) % 1
        o.b2Pulses.forEach((m: THREE.Mesh, idx: number) => {
          m.visible = true
          m.position.copy(o.branch2Curve.getPointAt((s.phaseB2 + idx / o.b2Pulses.length) % 1))
        })
      } else {
        o.b2Pulses.forEach((m: THREE.Mesh) => (m.visible = false))
      }
    }
  }

  const startTour = () => {
    setTourIdx(0)
    ctxRef.current?.flyTo(CIRCUIT_TOUR[0].cameraPos, CIRCUIT_TOUR[0].cameraTarget)
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#0b1020]">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-3 py-2 text-white z-30">
        <div className="flex items-center gap-2.5">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs font-extrabold text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-600">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold leading-tight">Электрическая 3D-цепь</h1>
            <div className="text-[11px] text-slate-400">{clickedHint}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="circuit"
            labTitle="Электрическая цепь 3D"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            theme="dark"
            compact
          />
          <button
            type="button"
            data-testid="circuit-switch-btn"
            onClick={toggleSwitch}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
              closed ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 border border-rose-400/50 text-rose-200'
            }`}
          >
            <Power size={14} /> {closed ? 'Цепь замкнута' : 'Цепь разомкнута'}
          </button>
          <button
            type="button"
            data-testid="circuit-tour-btn"
            onClick={startTour}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-extrabold inline-flex items-center gap-1"
          >
            <Compass size={14} /> Экскурсия
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 ${
              showLabels ? 'bg-slate-800 border-cyan-500/50 text-cyan-300' : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            <Tag size={13} />
            <span className="hidden sm:inline">Подписи</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !muted
              setMuted(next)
              setLabMuted(next)
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-bold"
            title={muted ? 'Включить звук' : 'Выключить звук'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setClosed(false)
              setMode('series')
              setVoltage(4.5)
              setBulb1On(true)
              setBulb2On(true)
              ctxRef.current?.flyTo([0, 4.6, 6.2], [0, 0.4, 0])
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <RotateCcw size={13} /> Сброс
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Full-Height 3D Canvas */}
        <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0b1020] h-[55dvh] lg:h-full">
          <Lab3DViewport
            background={0x0b1020}
            cameraPos={[0, 4.6, 6.2]}
            cameraTarget={[0, 0.4, 0]}
            onInit={initScene}
            onFrame={onFrame}
            onObjectClick={onObjectClick}
          />

          <div
            data-testid="circuit-hud"
            className="absolute bottom-3 left-3 z-20 rounded-2xl bg-slate-900/90 border border-slate-700/80 backdrop-blur p-3 text-white text-xs space-y-1 max-w-[240px]"
          >
            <div className="text-[10px] font-extrabold uppercase text-cyan-400 flex items-center gap-1">
              <Zap size={12} /> Закон Ома · I = U / R
            </div>
            <div>Ток I: <b className="text-amber-300">{physics.current.toFixed(2)} A</b></div>
            <div>Общее R: <b>{Number.isFinite(physics.totalR) ? `${physics.totalR.toFixed(1)} Ω` : '∞ (разрыв)'}</b></div>
            <div>Мощность P₁ / P₂: <b>{physics.b1Power.toFixed(1)} / {physics.b2Power.toFixed(1)} Вт</b></div>
          </div>

          {tourIdx !== null && (
            <div className="absolute top-3 left-3 right-3 sm:right-auto z-30">
              <GuidedTourCard
                steps={CIRCUIT_TOUR}
                stepIndex={tourIdx}
                onFocus={(st) => ctxRef.current?.flyTo(st.cameraPos, st.cameraTarget)}
                onNext={() => {
                  const next = tourIdx + 1
                  setTourIdx(next)
                  if (CIRCUIT_TOUR[next]) ctxRef.current?.flyTo(CIRCUIT_TOUR[next].cameraPos, CIRCUIT_TOUR[next].cameraTarget)
                }}
                onStop={() => setTourIdx(null)}
              />
            </div>
          )}
        </div>

        {/* Right control & tasks panel */}
        <div className="w-full lg:w-[325px] shrink-0 h-[45dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-4 space-y-4 text-xs overflow-y-auto">
          <div className="space-y-2">
            <div className="font-extrabold uppercase text-slate-400 text-[11px]">Схема соединения</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="circuit-mode-series"
                onClick={() => {
                  playSwitchClack(true)
                  setMode('series')
                }}
                className={`py-2 rounded-xl font-extrabold border ${
                  mode === 'series' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                Последовательно
              </button>
              <button
                type="button"
                data-testid="circuit-mode-parallel"
                onClick={() => {
                  playSwitchClack(true)
                  setMode('parallel')
                }}
                className={`py-2 rounded-xl font-extrabold border ${
                  mode === 'parallel' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                Параллельно
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-extrabold uppercase text-slate-400 text-[11px]">Напряжение батареи U</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([1.5, 4.5, 9] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    playBulbClick(true)
                    setVoltage(v)
                  }}
                  className={`py-2 rounded-xl font-extrabold border ${
                    voltage === v ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {v} В
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-extrabold uppercase text-slate-400 text-[11px]">Лампы (клик в 3D = выкрутить)</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="circuit-bulb1-btn"
                onClick={toggleBulb1}
                className={`py-2 rounded-xl font-bold border ${
                  bulb1On ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200' : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
                }`}
              >
                Лампа 1: {bulb1On ? 'Вкручена' : 'Выкручена'}
              </button>
              <button
                type="button"
                data-testid="circuit-bulb2-btn"
                onClick={toggleBulb2}
                className={`py-2 rounded-xl font-bold border ${
                  bulb2On ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200' : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
                }`}
              >
                Лампа 2: {bulb2On ? 'Вкручена' : 'Выкручена'}
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-extrabold uppercase text-slate-400 text-[11px]">Задания ({doneIds.length}/{tasks.length})</span>
              <button
                type="button"
                onClick={() => {
                  resetCompletedTasks('circuit')
                  setDoneIds([])
                }}
                className="text-[11px] font-bold text-slate-400 hover:text-rose-500"
              >
                Сброс
              </button>
            </div>
            {tasks.map((t) => {
              const ok = doneIds.includes(t.id)
              return (
                <div
                  key={t.id}
                  className={`p-2.5 rounded-xl border flex items-start gap-2 ${
                    ok
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  <CheckCircle2 size={15} className={`shrink-0 mt-0.5 ${ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                  <span className={ok ? 'line-through opacity-80' : 'font-semibold'}>{t.text}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
