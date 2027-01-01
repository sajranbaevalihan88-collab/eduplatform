import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Eye, EyeOff,
  Pause, Play, RotateCcw, Sparkles, Target, Compass, SunMedium, Volume2, VolumeX, Tag,
} from 'lucide-react'
import { Lab3DContext, Lab3DDragConfig, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { LabLMSBar } from './components/LabLMSBar'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { makeGlowSpriteTexture, makeLabTileTexture, makeProtractorTexture } from './components/labTextures'
import { isLabMuted, playCannonBoom, playPendulumTick, playTaskSuccess, setLabMuted } from './components/labAudio'

type ExpId = 'pendulum' | 'ballistics' | 'optics'
type RightTab = 'controls' | 'tasks' | 'questions'

const PLANETS = [
  { id: 'earth', name: 'Земля', g: 9.81 },
  { id: 'moon', name: 'Луна', g: 1.62 },
  { id: 'mars', name: 'Марс', g: 3.72 },
  { id: 'jupiter', name: 'Юпитер', g: 24.79 },
]

const MEDIA = [
  { id: 'water', name: 'Вода', n: 1.33, color: 0x38bdf8 },
  { id: 'glass', name: 'Стекло', n: 1.52, color: 0x60a5fa },
  { id: 'diamond', name: 'Алмаз', n: 2.42, color: 0xc084fc },
]

const TEACHER_QA: Record<ExpId, Array<{ q: string; a: string }>> = {
  pendulum: [
    { q: 'Зависит ли период колебаний от массы груза?', a: 'Нет! В формуле T = 2π√(L / g) масса m отсутствует. Проверьте: поменяйте массу с 0.2 кг на 2.0 кг — период не изменится.' },
    { q: 'Как изменится период маятника, если перенести его на Луну?', a: 'На Луне g ≈ 1.62 м/с² (в 6 раз меньше), поэтому период вырастет в √6 ≈ 2.45 раза — маятник качается заметно медленнее.' },
    { q: 'В какой точке траектории кинетическая энергия максимальна?', a: 'В самой нижней точке (θ = 0°): вся потенциальная энергия переходит в скорость.' },
    { q: 'Что делает сопротивление воздуха?', a: 'Постепенно забирает механическую энергию, и амплитуда затухает до полной остановки.' },
  ],
  ballistics: [
    { q: 'Под каким углом дальность полёта максимальна (без сопротивления)?', a: 'При α = 45°, потому что sin(2α) = sin(90°) = 1 — максимум.' },
    { q: 'Почему выстрелы под 30° и 60° падают в одну и ту же точку?', a: 'Потому что sin(60°) = sin(120°) ≈ 0.866! Различаются только высота и время полёта.' },
    { q: 'Как изменится дальность, если увеличить скорость v₀ в 2 раза?', a: 'Дальность пропорциональна v₀², поэтому она вырастет в 4 раза!' },
  ],
  optics: [
    { q: 'В какую сторону отклоняется луч при переходе из воздуха в стекло?', a: 'К нормали (угол преломления β меньше угла падения α), так как скорость света в стекле ниже.' },
    { q: 'Что такое полное внутреннее отражение?', a: 'Когда свет идёт из более плотной среды в менее плотную (например, из стекла в воздух) под углом больше критического — луч полностью отражается внутрь! Так работает оптоволокно.' },
    { q: 'Почему алмаз так сильно блестит?', a: 'У алмаза огромный показатель преломления n = 2.42, поэтому критический угол всего 24.4° — свет многократно отражается внутри.' },
  ],
}

// Helper: volumetric glowing 3D laser beam (bright core + additive halo)
function createVolumetricBeam(coreColor: number, haloColor: number) {
  const group = new THREE.Group()
  const coreMat = new THREE.MeshBasicMaterial({ color: coreColor })
  const haloMat = new THREE.MeshBasicMaterial({
    color: haloColor,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 12), coreMat)
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 1, 16), haloMat)
  group.add(core, halo)
  return { group, coreMat, haloMat }
}

const _up = new THREE.Vector3(0, 1, 0)
const _dir = new THREE.Vector3()
const _mid = new THREE.Vector3()

function orientBeam(group: THREE.Group, p1: THREE.Vector3, p2: THREE.Vector3) {
  _dir.subVectors(p2, p1)
  const len = _dir.length()
  if (len < 0.001) {
    group.visible = false
    return
  }
  group.visible = true
  _mid.addVectors(p1, p2).multiplyScalar(0.5)
  group.position.copy(_mid)
  group.quaternion.setFromUnitVectors(_up, _dir.normalize())
  group.scale.set(1, len, 1)
}

export default function PhysicsLab3D() {
  const [exp, setExp] = useState<ExpId>('pendulum')
  const [tab, setTab] = useState<RightTab>('controls')
  const [projector, setProjector] = useState(false)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [showLabels, setShowLabels] = useState(true)
  const [openQa, setOpenQa] = useState<number | null>(0)
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('physics'))

  // Shared sim controls
  const [running, setRunning] = useState(false)
  const [slowMo, setSlowMo] = useState(false)
  const [planetIdx, setPlanetIdx] = useState(0)

  // Pendulum state
  const [lengthM, setLengthM] = useState(1.0)
  const [massKg, setMassKg] = useState(0.5)
  const [initAngleDeg, setInitAngleDeg] = useState(25)
  const [airDrag, setAirDrag] = useState(false)
  const [pendTelemetry, setPendTelemetry] = useState({ angleDeg: 25, omega: 0, epPct: 100, ekPct: 0, cycles: 0 })
  const [angleHistory, setAngleHistory] = useState<number[]>([25])

  // Ballistics state
  const [v0, setV0] = useState(16)
  const [launchAngle, setLaunchAngle] = useState(45)
  const [shotCount, setShotCount] = useState(0)
  const [ballTelemetry, setBallTelemetry] = useState({ x: 0, y: 0, t: 0, maxH: 0, range: 0 })

  // Optics state
  const [optAngle, setOptAngle] = useState(35)
  const [mediaIdx, setMediaIdx] = useState(1) // glass
  const [fromDense, setFromDense] = useState(false)

  const ctxRef = useRef<Lab3DContext | null>(null)
  const planet = PLANETS[planetIdx]
  const medium = MEDIA[mediaIdx]

  const simRef = useRef({
    exp, running, slowMo, g: planet.g, showLabels,
    lengthM, massKg, initAngleDeg, airDrag, isDraggingBob: false,
    theta: (25 * Math.PI) / 180, omega: 0, prevTheta: (25 * Math.PI) / 180, zeroCross: 0,
    v0, launchAngle, bTime: 0, bFlying: false, bTrailPts: [] as THREE.Vector3[], bPrevPts: [] as THREE.Vector3[],
    bFlashAge: 99, bSmokeVel: [] as THREE.Vector3[],
    optAngle, mediumN: medium.n, mediumColor: medium.color, fromDense,
    frameTick: 0,
  })

  useEffect(() => {
    simRef.current.exp = exp
    simRef.current.running = running
    simRef.current.slowMo = slowMo
    simRef.current.g = planet.g
    simRef.current.showLabels = showLabels
    simRef.current.lengthM = lengthM
    simRef.current.massKg = massKg
    simRef.current.initAngleDeg = initAngleDeg
    simRef.current.airDrag = airDrag
    simRef.current.v0 = v0
    simRef.current.launchAngle = launchAngle
    simRef.current.optAngle = optAngle
    simRef.current.mediumN = medium.n
    simRef.current.mediumColor = medium.color
    simRef.current.fromDense = fromDense
  }, [exp, running, slowMo, planet.g, showLabels, lengthM, massKg, initAngleDeg, airDrag, v0, launchAngle, optAngle, medium, fromDense])

  // Theoretical formulas
  const theoPeriod = 2 * Math.PI * Math.sqrt(lengthM / planet.g)
  const radLaunch = (launchAngle * Math.PI) / 180
  const theoRange = (v0 * v0 * Math.sin(2 * radLaunch)) / planet.g
  const theoMaxH = (v0 * v0 * Math.sin(radLaunch) ** 2) / (2 * planet.g)
  const theoFlightT = (2 * v0 * Math.sin(radLaunch)) / planet.g

  const n1 = fromDense ? medium.n : 1.0
  const n2 = fromDense ? 1.0 : medium.n
  const sinAlpha = Math.sin((optAngle * Math.PI) / 180)
  const sinBeta = (n1 / n2) * sinAlpha
  const isTIR = sinBeta > 1.0
  const betaDeg = isTIR ? 90 : (Math.asin(Math.min(1, sinBeta)) * 180) / Math.PI
  const critDeg = fromDense ? (Math.asin(1 / medium.n) * 180) / Math.PI : null

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('physics', next)
      playTaskSuccess()
      return next
    })
  }

  useEffect(() => {
    if (exp === 'pendulum') {
      if (Math.abs(theoPeriod - 2.0) <= 0.03 && planet.id === 'earth') markDone('p_t2')
      if (planet.id === 'moon' && running) markDone('p_moon')
      if (airDrag && running) markDone('p_drag')
      if (running && pendTelemetry.cycles >= 2) markDone('p_osc')
    } else if (exp === 'ballistics') {
      if (launchAngle === 45 && shotCount > 0) markDone('b_45')
      if (planet.id === 'moon' && shotCount > 0) markDone('b_moon')
      if (theoRange >= 30 && shotCount > 0) markDone('b_30m')
    } else if (exp === 'optics') {
      if (isTIR) markDone('o_tir')
      if (medium.id === 'diamond') markDone('o_diamond')
      if (!fromDense && optAngle >= 50) markDone('o_refract')
    }
  }, [exp, theoPeriod, planet.id, running, airDrag, pendTelemetry.cycles, launchAngle, shotCount, theoRange, isTIR, medium.id, fromDense, optAngle])

  const tasks = useMemo(
    () => ({
      pendulum: [
        { id: 'p_t2', text: 'На Земле подбери длину нити L так, чтобы период T был равен 2.00 ± 0.03 с' },
        { id: 'p_osc', text: 'Запусти маятник (или оттяни груз мышкой!) и дождись 2 колебаний' },
        { id: 'p_moon', text: 'Переключи планету на Луну и запусти маятник' },
        { id: 'p_drag', text: 'Включи сопротивление воздуха и запусти затухающие колебания' },
      ],
      ballistics: [
        { id: 'b_45', text: 'Выстави оптимальный угол 45° и сделай выстрел' },
        { id: 'b_30m', text: 'Добейся дальности полёта не менее 30 метров' },
        { id: 'b_moon', text: 'Сделай выстрел в гравитации Луны (1.62 м/с²)' },
      ],
      optics: [
        { id: 'o_refract', text: 'Установи угол падения ≥ 50° из воздуха в среду и посмотри на преломление' },
        { id: 'o_diamond', text: 'Выбери алмаз (n = 2.42) и сравни угол преломления со стеклом' },
        { id: 'o_tir', text: 'Включи «Из среды в воздух» и добейся полного внутреннего отражения!' },
      ],
    }),
    [],
  )

  const objsRef = useRef<any>({})

  const resetExp = () => {
    setRunning(false)
    simRef.current.theta = (initAngleDeg * Math.PI) / 180
    simRef.current.prevTheta = simRef.current.theta
    simRef.current.omega = 0
    simRef.current.zeroCross = 0
    simRef.current.bTime = 0
    simRef.current.bFlying = false
    simRef.current.bTrailPts = []
    setPendTelemetry({ angleDeg: initAngleDeg, omega: 0, epPct: 100, ekPct: 0, cycles: 0 })
    setAngleHistory([initAngleDeg])
    setBallTelemetry({ x: 0, y: 0, t: 0, maxH: 0, range: 0 })
    if (objsRef.current.flagGroup) objsRef.current.flagGroup.visible = false
    if (objsRef.current.trailTube) objsRef.current.trailTube.visible = false
  }

  const handleStartToggle = () => {
    if (exp === 'ballistics') {
      if (simRef.current.bTrailPts.length > 2) {
        simRef.current.bPrevPts = [...simRef.current.bTrailPts]
        // Rebuild previous shot translucent tube
        const o = objsRef.current
        if (o.prevTrailTube && simRef.current.bPrevPts.length >= 3) {
          o.prevTrailTube.geometry.dispose()
          const curve = new THREE.CatmullRomCurve3(simRef.current.bPrevPts)
          o.prevTrailTube.geometry = new THREE.TubeGeometry(curve, 48, 0.03, 8, false)
          o.prevTrailTube.visible = true
        }
      }
      simRef.current.bTime = 0
      simRef.current.bFlying = true
      simRef.current.bTrailPts = []
      simRef.current.bFlashAge = 0
      const angRad = (launchAngle * Math.PI) / 180
      const mx = -3.3 + Math.cos(angRad) * 1.04
      const my = 0.45 + Math.sin(angRad) * 1.04
      const o = objsRef.current
      if (o.muzzleFlash) {
        o.muzzleFlash.position.set(mx, my, 0)
        o.muzzleFlash.visible = true
      }
      if (o.smokePuffs) {
        simRef.current.bSmokeVel = o.smokePuffs.map((sp: THREE.Mesh) => {
          sp.position.set(mx, my, (Math.random() - 0.5) * 0.14)
          sp.scale.setScalar(0.14)
          sp.visible = true
          return new THREE.Vector3(
            Math.cos(angRad) * (1.2 + Math.random() * 1.4),
            Math.sin(angRad) * (1.0 + Math.random() * 1.2) + 0.6,
            (Math.random() - 0.5) * 0.7,
          )
        })
      }
      if (o.flagGroup) o.flagGroup.visible = false
      playCannonBoom()
      setShotCount((c) => c + 1)
      setRunning(true)
      return
    }
    setRunning((r) => !r)
  }

  // Drag plane for direct 3D pendulum bob grabbing
  const dragPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), [])
  const dragHit = useMemo(() => new THREE.Vector3(), [])

  const dragConfig = useMemo<Lab3DDragConfig>(
    () => ({
      canDrag: (obj) => (simRef.current.exp === 'pendulum' && obj.userData?.draggableId === 'pendulum_bob' ? 'pendulum_bob' : null),
      onStart: () => {
        simRef.current.isDraggingBob = true
        simRef.current.running = false
        simRef.current.omega = 0
        setRunning(false)
      },
      onMove: (_id, ray) => {
        if (!ray.intersectPlane(dragPlane, dragHit)) return
        const dx = dragHit.x - 0.15
        const dy = 3.62 - dragHit.y
        const rawRad = Math.atan2(dx, Math.max(0.15, dy))
        const clamped = THREE.MathUtils.clamp(rawRad, (-60 * Math.PI) / 180, (60 * Math.PI) / 180)
        simRef.current.theta = clamped
        simRef.current.prevTheta = clamped
        simRef.current.omega = 0
        const deg = Math.round((clamped * 180) / Math.PI)
        setInitAngleDeg(Math.max(5, Math.abs(deg)))
        setPendTelemetry({ angleDeg: deg, omega: 0, epPct: 100, ekPct: 0, cycles: 0 })
      },
      onEnd: () => {
        simRef.current.isDraggingBob = false
        if (Math.abs(simRef.current.theta) > 0.04) {
          setRunning(true)
        }
      },
    }),
    [dragPlane, dragHit],
  )

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    let disposed = false

    // Studio lighting (enhanced by RoomEnvironment HDRI!)
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.85)
    scene.add(hemi)
    const dir = new THREE.DirectionalLight(0xffffff, 1.45)
    dir.position.set(6, 13, 8)
    dir.castShadow = true
    dir.shadow.mapSize.set(1024, 1024)
    dir.shadow.bias = -0.0005
    scene.add(dir)

    // Ceramic tiled studio floor
    const tileTex = makeLabTileTexture(false)
    tileTex.repeat.set(18, 18)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.72, metalness: 0.05 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)

    // ===== GROUP 1: PENDULUM =====
    const pendGroup = new THREE.Group()
    const fallbackStand = new THREE.Group()
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.25 })
    const fbBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 1.4), metalMat)
    fbBase.position.set(-0.1, 0.07, 0)
    const fbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 3.6, 16), metalMat)
    fbPole.position.set(-0.9, 1.87, 0)
    const fbArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 16), metalMat)
    fbArm.rotation.z = Math.PI / 2
    fbArm.position.set(-0.32, 3.62, 0)
    fallbackStand.add(fbBase, fbPole, fbArm)
    pendGroup.add(fallbackStand)

    // High-resolution transparent protractor behind pivot
    const protTex = makeProtractorTexture()
    const protractor = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.71),
      new THREE.MeshBasicMaterial({ map: protTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    )
    protractor.position.set(0.15, 3.62 - 0.34, -0.06)
    pendGroup.add(protractor)

    // Pivot + braided steel cord + draggable brass bob
    const pivot = new THREE.Group()
    pivot.position.set(0.15, 3.62, 0)
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 1, 12),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 }),
    )
    const bobHolder = new THREE.Group()
    bobHolder.userData.draggableId = 'pendulum_bob'
    const fallbackBob = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.18 }),
    )
    fallbackBob.castShadow = true
    // Generous invisible touch/mouse grab proxy
    const grabProxy = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    )
    grabProxy.userData.draggableId = 'pendulum_bob'
    bobHolder.add(fallbackBob, grabProxy)

    const pendLabel = createLabel('L = 1.00 м · θ = 25°', 'accent')
    pendLabel.position.set(0, -0.46, 0)
    bobHolder.add(pendLabel)

    pivot.add(rod, bobHolder)
    pendGroup.add(pivot)
    scene.add(pendGroup)

    // Load Blender 5.1.1 lab_stand.glb
    loadGLB('/models/labs3d/lab_stand.glb').then((glb) => {
      if (!glb || disposed) return
      const standNode = glb.getObjectByName('StandAssembly')
      const bobNode = glb.getObjectByName('BrassBob')
      if (standNode) {
        standNode.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            ch.castShadow = true
            ch.receiveShadow = true
          }
        })
        pendGroup.add(standNode)
        fallbackStand.visible = false
      }
      if (bobNode) {
        bobNode.position.set(0, 0, 0)
        bobNode.traverse((ch) => {
          ch.userData.draggableId = 'pendulum_bob'
          if ((ch as THREE.Mesh).isMesh) {
            ch.castShadow = true
          }
        })
        bobHolder.add(bobNode)
        fallbackBob.visible = false
      }
    })

    // ===== GROUP 2: BALLISTICS =====
    const ballGroup = new THREE.Group()
    ballGroup.visible = false
    const cannonPivot = new THREE.Group()
    cannonPivot.position.set(-3.3, 0.45, 0)
    const fallbackBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.2, 1.3, 20),
      new THREE.MeshStandardMaterial({ color: 0x3b4890, metalness: 0.75, roughness: 0.25 }),
    )
    fallbackBarrel.rotation.z = -Math.PI / 2
    fallbackBarrel.position.x = 0.55
    cannonPivot.add(fallbackBarrel)
    ballGroup.add(cannonPivot)

    // Distance ruler markers along floor every 5 m (scale = 0.17)
    for (let m = 5; m <= 55; m += 5) {
      const mx = -3.3 + m * 0.17
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.02, 0.9),
        new THREE.MeshBasicMaterial({ color: m % 10 === 0 ? 0x4f46e5 : 0x94a3b8 }),
      )
      tick.position.set(mx, 0.015, 0)
      ballGroup.add(tick)
    }

    // Steel/crimson cannonball
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.65, roughness: 0.22 }),
    )
    ballMesh.castShadow = true
    ballMesh.position.set(-3.3, 0.45, 0)
    ballGroup.add(ballMesh)

    // Muzzle flash sprite + smoke puffs
    const flashTex = makeGlowSpriteTexture('#ffffff', '#fb923c', 'rgba(239,68,68,0)')
    const muzzleFlash = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    )
    muzzleFlash.scale.set(1.3, 1.3, 1)
    muzzleFlash.visible = false
    ballGroup.add(muzzleFlash)

    const smokePuffs: THREE.Mesh[] = []
    const smokeGeo = new THREE.SphereGeometry(0.28, 12, 12)
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(
        smokeGeo,
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65, roughness: 1.0 }),
      )
      sp.visible = false
      ballGroup.add(sp)
      smokePuffs.push(sp)
    }

    // 3D Volumetric trajectory tubes
    const trailTube = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4, roughness: 0.3 }),
    )
    trailTube.visible = false
    const prevTrailTube = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.45, roughness: 0.5 }),
    )
    prevTrailTube.visible = false
    ballGroup.add(trailTube, prevTrailTube)

    // 3D Landing Flag + CSS2D label
    const flagGroup = new THREE.Group()
    flagGroup.visible = false
    const flagPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 }),
    )
    flagPole.position.y = 0.55
    const flagCloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.3, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
    )
    flagCloth.position.set(0.28, 0.92, 0)
    const flagLabel = createLabel('S = 0.0 м', 'accent')
    flagLabel.position.set(0, 1.35, 0)
    flagGroup.add(flagPole, flagCloth, flagLabel)
    ballGroup.add(flagGroup)
    scene.add(ballGroup)

    // Load Blender 5.1.1 physics_cannon.glb
    loadGLB('/models/labs3d/physics_cannon.glb').then((glb) => {
      if (!glb || disposed) return
      const car = glb.getObjectByName('CannonCarriage')
      const bar = glb.getObjectByName('CannonBarrel')
      if (car) {
        car.position.set(-3.3, 0.45, 0)
        car.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            ch.castShadow = true
            ch.receiveShadow = true
          }
        })
        ballGroup.add(car)
      }
      if (bar) {
        bar.position.set(0, 0, 0)
        bar.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) ch.castShadow = true
        })
        cannonPivot.add(bar)
        fallbackBarrel.visible = false
      }
    })

    // ===== GROUP 3: OPTICS =====
    const optGroup = new THREE.Group()
    optGroup.visible = false
    const blockMat = new THREE.MeshPhysicalMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.44,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.6,
    })
    const block = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.2, 2.4), blockMat)
    block.position.set(0, 1.1, 0)
    optGroup.add(block)
    const blockEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(5.8, 2.2, 2.4)),
      new THREE.LineBasicMaterial({ color: 0x2563eb }),
    )
    blockEdges.position.copy(block.position)
    optGroup.add(blockEdges)

    // Normal dashed vertical line through (0, 2.2, 0)
    const normLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, 4.5, 0)]),
      new THREE.LineDashedMaterial({ color: 0x475569, dashSize: 0.14, gapSize: 0.09 }),
    )
    normLine.computeLineDistances()
    optGroup.add(normLine)

    // Volumetric 3D laser beams
    const beamIn = createVolumetricBeam(0xff3b3b, 0xef4444)
    const beamRefl = createVolumetricBeam(0xfde047, 0xf59e0b)
    const beamRefr = createVolumetricBeam(0x34d399, 0x10b981)
    optGroup.add(beamIn.group, beamRefl.group, beamRefr.group)

    // Glowing laser hit dot at medium interface
    const hitDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    )
    hitDot.position.set(0, 2.2, 0)
    const hitHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowSpriteTexture('#ffffff', '#ff5252', 'rgba(239,68,68,0)'),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    hitHalo.scale.set(0.65, 0.65, 1)
    hitHalo.position.set(0, 2.2, 0)
    optGroup.add(hitDot, hitHalo)

    // Laser emitter housing (beveled cylinder + brass aperture + red power ring)
    const laserMesh = new THREE.Group()
    const lBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.72, 20),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.22 }),
    )
    const lTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, 0.14, 20),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 }),
    )
    lTip.position.y = 0.40
    const lRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.015, 10, 24),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    )
    lRing.rotation.x = Math.PI / 2
    lRing.position.y = 0.12
    laserMesh.add(lBody, lTip, lRing)
    optGroup.add(laserMesh)

    // Angle arc indicator rings + CSS2D angle labels
    const arcInMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.70, 24, 1, 0, Math.PI / 4),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }),
    )
    arcInMesh.position.set(0, 2.2, 0.04)
    const arcRefrMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.70, 24, 1, 0, Math.PI / 4),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }),
    )
    arcRefrMesh.position.set(0, 2.2, 0.04)
    const optAlphaLabel = createLabel('α = 35°', 'dark')
    const optBetaLabel = createLabel('β = 22.2°', 'accent')
    optGroup.add(arcInMesh, arcRefrMesh, optAlphaLabel, optBetaLabel)
    scene.add(optGroup)

    objsRef.current = {
      pendGroup, pivot, rod, bobHolder, pendLabel,
      ballGroup, cannonPivot, ballMesh, trailTube, prevTrailTube, muzzleFlash, smokePuffs, flagGroup, flagLabel,
      optGroup, blockMat, beamIn, beamRefl, beamRefr, laserMesh, arcInMesh, arcRefrMesh, optAlphaLabel, optBetaLabel,
    }

    return () => {
      disposed = true
      tileTex.dispose()
      protTex.dispose()
      flashTex.dispose()
    }
  }

  // Switch experiment camera & visibility cleanly
  useEffect(() => {
    setRunning(false)
    const o = objsRef.current
    if (!o.pendGroup) return
    o.pendGroup.visible = exp === 'pendulum'
    o.ballGroup.visible = exp === 'ballistics'
    o.optGroup.visible = exp === 'optics'
    if (exp === 'pendulum') ctxRef.current?.flyTo([0.2, 2.4, 6.2], [0, 2.0, 0])
    else if (exp === 'ballistics') ctxRef.current?.flyTo([-0.4, 3.6, 13.8], [-0.4, 1.5, 0])
    else ctxRef.current?.flyTo([0, 2.9, 7.4], [0, 2.0, 0])
  }, [exp])

  // Sync initial pendulum angle when paused & not dragging
  useEffect(() => {
    if (!running && exp === 'pendulum' && !simRef.current.isDraggingBob) {
      simRef.current.theta = (initAngleDeg * Math.PI) / 180
      simRef.current.prevTheta = simRef.current.theta
      simRef.current.omega = 0
      setPendTelemetry({ angleDeg: initAngleDeg, omega: 0, epPct: 100, ekPct: 0, cycles: 0 })
    }
  }, [initAngleDeg, running, exp])

  const onFrame = (dt: number) => {
    const s = simRef.current
    const o = objsRef.current
    if (!o.pendGroup) return
    const effDt = dt * (s.slowMo ? 0.3 : 1.0)
    s.frameTick++

    // Keep CSS2D labels visible ONLY for active experiment + user toggle
    if (o.pendLabel) o.pendLabel.visible = s.showLabels && s.exp === 'pendulum'
    if (o.flagLabel) o.flagLabel.visible = s.showLabels && s.exp === 'ballistics' && o.flagGroup.visible
    if (o.optAlphaLabel) o.optAlphaLabel.visible = s.showLabels && s.exp === 'optics'
    if (o.optBetaLabel) o.optBetaLabel.visible = s.showLabels && s.exp === 'optics'

    if (s.exp === 'pendulum') {
      const visualLen = 0.8 + s.lengthM * 1.25
      o.rod.scale.y = visualLen
      o.rod.position.y = -visualLen / 2
      o.bobHolder.position.y = -visualLen
      const bobScale = 0.76 + Math.cbrt(s.massKg) * 0.42
      o.bobHolder.scale.setScalar(bobScale)

      if (s.running && !s.isDraggingBob) {
        const drag = s.airDrag ? 0.28 : 0.0
        const acc = (th: number, om: number) => -(s.g / s.lengthM) * Math.sin(th) - drag * om
        const steps = 4
        const h = effDt / steps
        let crossed = false
        for (let i = 0; i < steps; i++) {
          const th = s.theta
          const om = s.omega
          const k1t = om
          const k1o = acc(th, om)
          const k2t = om + 0.5 * h * k1o
          const k2o = acc(th + 0.5 * h * k1t, k2t)
          const k3t = om + 0.5 * h * k2o
          const k3o = acc(th + 0.5 * h * k2t, k3t)
          const k4t = om + h * k3o
          const k4o = acc(th + h * k3t, k4t)
          s.prevTheta = s.theta
          s.theta += (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t)
          s.omega += (h / 6) * (k1o + 2 * k2o + 2 * k3o + k4o)
          if ((s.prevTheta < 0 && s.theta >= 0) || (s.prevTheta > 0 && s.theta <= 0)) {
            s.zeroCross++
            crossed = true
          }
        }
        if (crossed) playPendulumTick()
        if (s.frameTick % 4 === 0) {
          const ep = s.massKg * s.g * s.lengthM * (1 - Math.cos(s.theta))
          const ek = 0.5 * s.massKg * (s.lengthM * s.omega) ** 2
          const tot = Math.max(1e-6, ep + ek)
          const deg = (s.theta * 180) / Math.PI
          setPendTelemetry({
            angleDeg: Number(deg.toFixed(1)),
            omega: Number(s.omega.toFixed(2)),
            epPct: Math.round((ep / tot) * 100),
            ekPct: Math.round((ek / tot) * 100),
            cycles: Math.floor(s.zeroCross / 2),
          })
          setAngleHistory((prev) => [...prev.slice(-59), deg])
        }
      }
      o.pivot.rotation.z = s.theta
      if (o.pendLabel) {
        const deg = Math.round((s.theta * 180) / Math.PI)
        ;(o.pendLabel as CSS2DObject).element.textContent = `L = ${s.lengthM.toFixed(2)} м · θ = ${deg}°`
      }
    } else if (s.exp === 'ballistics') {
      const angRad = (s.launchAngle * Math.PI) / 180
      o.cannonPivot.rotation.z = angRad
      const scale = 0.17

      // Animate muzzle flash + expanding smoke puffs
      if (s.bFlashAge < 0.75) {
        s.bFlashAge += dt
        if (o.muzzleFlash) {
          const fAlpha = Math.max(0, 1 - s.bFlashAge / 0.14)
          o.muzzleFlash.visible = fAlpha > 0.02
          o.muzzleFlash.material.opacity = fAlpha
          o.muzzleFlash.scale.setScalar(1.0 + s.bFlashAge * 7.5)
        }
        if (o.smokePuffs && s.bSmokeVel.length) {
          const sAlpha = Math.max(0, 0.65 * (1 - s.bFlashAge / 0.75))
          o.smokePuffs.forEach((sp: THREE.Mesh, i: number) => {
            sp.visible = sAlpha > 0.02
            const vel = s.bSmokeVel[i]
            if (vel) sp.position.addScaledVector(vel, dt * (1 - s.bFlashAge))
            sp.scale.setScalar(0.18 + s.bFlashAge * (1.2 + i * 0.18))
            ;(sp.material as THREE.MeshStandardMaterial).opacity = sAlpha
          })
        }
      }

      if (s.bFlying) {
        s.bTime += effDt
        const x = s.v0 * Math.cos(angRad) * s.bTime
        const y = s.v0 * Math.sin(angRad) * s.bTime - 0.5 * s.g * s.bTime * s.bTime
        if (y <= 0 && s.bTime > 0.05) {
          s.bFlying = false
          setRunning(false)
          const finalX = (s.v0 * s.v0 * Math.sin(2 * angRad)) / s.g
          const endPos = new THREE.Vector3(-3.3 + finalX * scale, 0.15, 0)
          o.ballMesh.position.copy(endPos)
          s.bTrailPts.push(endPos.clone())
          if (s.bTrailPts.length >= 2) {
            o.trailTube.geometry.dispose()
            const curve = new THREE.CatmullRomCurve3(s.bTrailPts)
            o.trailTube.geometry = new THREE.TubeGeometry(curve, Math.min(72, s.bTrailPts.length * 2), 0.042, 8, false)
            o.trailTube.visible = true
          }
          // Plant 3D landing flag
          o.flagGroup.position.set(endPos.x, 0, 0)
          o.flagGroup.visible = true
          ;(o.flagLabel as CSS2DObject).element.textContent = `S = ${finalX.toFixed(1)} м`
          setBallTelemetry({
            x: Number(finalX.toFixed(2)),
            y: 0,
            t: Number(((2 * s.v0 * Math.sin(angRad)) / s.g).toFixed(2)),
            maxH: Number(((s.v0 * s.v0 * Math.sin(angRad) ** 2) / (2 * s.g)).toFixed(2)),
            range: Number(finalX.toFixed(2)),
          })
        } else {
          const pos = new THREE.Vector3(-3.3 + x * scale, 0.45 + Math.max(0, y) * scale, 0)
          o.ballMesh.position.copy(pos)
          const last = s.bTrailPts[s.bTrailPts.length - 1]
          if (!last || last.distanceTo(pos) > 0.12) {
            s.bTrailPts.push(pos.clone())
            if (s.bTrailPts.length >= 2) {
              o.trailTube.geometry.dispose()
              const curve = new THREE.CatmullRomCurve3(s.bTrailPts)
              o.trailTube.geometry = new THREE.TubeGeometry(curve, Math.min(64, s.bTrailPts.length * 2), 0.042, 8, false)
              o.trailTube.visible = true
            }
          }
          if (s.frameTick % 4 === 0) {
            setBallTelemetry((prev) => ({
              ...prev,
              x: Number(x.toFixed(2)),
              y: Number(Math.max(0, y).toFixed(2)),
              t: Number(s.bTime.toFixed(2)),
              maxH: Number(Math.max(prev.maxH, y).toFixed(2)),
            }))
          }
        }
      } else if (s.bTrailPts.length === 0) {
        o.ballMesh.position.set(-3.3 + Math.cos(angRad) * 0.95, 0.45 + Math.sin(angRad) * 0.95, 0)
        o.trailTube.visible = false
      }
    } else if (s.exp === 'optics') {
      o.blockMat.color.setHex(s.mediumColor)
      const hitPt = new THREE.Vector3(0, 2.2, 0)
      const aRad = (s.optAngle * Math.PI) / 180
      const len = 2.65
      const srcY = s.fromDense ? hitPt.y - Math.cos(aRad) * len : hitPt.y + Math.cos(aRad) * len
      const srcPt = new THREE.Vector3(-Math.sin(aRad) * len, srcY, 0)
      orientBeam(o.beamIn.group, srcPt, hitPt)

      o.laserMesh.position.copy(srcPt)
      o.laserMesh.lookAt(hitPt)
      o.laserMesh.rotateX(Math.PI / 2)

      // Reflected volumetric ray
      const reflPt = new THREE.Vector3(Math.sin(aRad) * len, srcY, 0)
      orientBeam(o.beamRefl.group, hitPt, reflPt)

      // Angle arc for α
      o.arcInMesh.geometry.dispose()
      const aStart = s.fromDense ? -Math.PI / 2 - aRad : Math.PI / 2
      o.arcInMesh.geometry = new THREE.RingGeometry(0.58, 0.66, 20, 1, aStart, aRad)
      o.optAlphaLabel.position.set(
        -Math.sin(aRad * 0.5) * 1.05,
        hitPt.y + (s.fromDense ? -Math.cos(aRad * 0.5) * 1.05 : Math.cos(aRad * 0.5) * 1.05),
        0.08,
      )
      ;(o.optAlphaLabel as CSS2DObject).element.textContent = `α = ${s.optAngle}°`

      // Refracted volumetric ray
      const n1v = s.fromDense ? s.mediumN : 1.0
      const n2v = s.fromDense ? 1.0 : s.mediumN
      const sb = (n1v / n2v) * Math.sin(aRad)
      if (sb <= 1.0) {
        const bRad = Math.asin(sb)
        const dstY = s.fromDense ? hitPt.y + Math.cos(bRad) * len : hitPt.y - Math.cos(bRad) * len
        orientBeam(o.beamRefr.group, hitPt, new THREE.Vector3(Math.sin(bRad) * len, dstY, 0))
        o.beamRefl.haloMat.opacity = 0.22

        o.arcRefrMesh.visible = true
        o.arcRefrMesh.geometry.dispose()
        const bStart = s.fromDense ? Math.PI / 2 - bRad : -Math.PI / 2
        o.arcRefrMesh.geometry = new THREE.RingGeometry(0.58, 0.66, 20, 1, bStart, bRad)
        o.optBetaLabel.position.set(
          Math.sin(bRad * 0.5) * 1.05,
          hitPt.y + (s.fromDense ? Math.cos(bRad * 0.5) * 1.05 : -Math.cos(bRad * 0.5) * 1.05),
          0.08,
        )
        ;(o.optBetaLabel as CSS2DObject).element.textContent = `β = ${((bRad * 180) / Math.PI).toFixed(1)}°`
      } else {
        o.beamRefr.group.visible = false
        o.arcRefrMesh.visible = false
        o.beamRefl.haloMat.opacity = 0.55 // Bright TIR reflection!
        o.optBetaLabel.position.set(1.2, hitPt.y - 0.55, 0.08)
        ;(o.optBetaLabel as CSS2DObject).element.textContent = 'Полное отражение!'
      }
    }
  }

  const curTasks = tasks[exp]

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950">
      {/* Header bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 z-30">
        <div className="flex items-center gap-2.5">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-100">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold dark:text-white leading-tight">Физическая 3D-лаборатория</h1>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Blender PBR · 3D-перетаскивание груза · Объёмный лазер</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="physics"
            labTitle="Физическая 3D-лаборатория"
            tasksCompleted={doneIds.length}
            totalTasks={10}
            details={{ exp, planet: planet.id }}
            theme="auto"
          />
          <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
            Заданий: {doneIds.length} / 10
          </span>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border ${
              showLabels ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/50 dark:border-indigo-700 dark:text-indigo-300' : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
            }`}
            title="Показать/скрыть 3D-подписи"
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
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
            title={muted ? 'Включить звук' : 'Выключить звук'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            onClick={() => setProjector((p) => !p)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
            title="Скрыть панели для проектора"
          >
            {projector ? <Eye size={14} /> : <EyeOff size={14} />}
            <span className="hidden sm:inline">{projector ? 'Панели' : 'Проектор'}</span>
          </button>
        </div>
      </div>

      {/* Main 3-column full-window workbench */}
      <div className={`flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden`}>
        {!projector && (
          <div className="w-full lg:w-[235px] shrink-0 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-2.5 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto">
            <div className="text-[11px] font-extrabold uppercase text-slate-400 px-1">Опыты</div>
            {([
              { id: 'pendulum', title: 'Маятник', desc: 'Оттяни латунный груз рукой в 3D!', grade: '7–9 кл.', icon: Compass },
              { id: 'ballistics', title: 'Бросок под углом', desc: 'Пушка, вспышка, 3D-траектория и флажок', grade: '9 кл.', icon: Target },
              { id: 'optics', title: 'Оптика (Снеллиус)', desc: 'Объёмный лазер и дуги углов α/β', grade: '8 кл.', icon: SunMedium },
            ] as const).map((item) => {
              const Icon = item.icon
              const active = exp === item.id
              const tList = tasks[item.id]
              const done = tList.filter((t) => doneIds.includes(t.id)).length
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`exp-btn-${item.id}`}
                  onClick={() => setExp(item.id)}
                  className={`w-full text-left p-3 rounded-2xl border transition space-y-1 ${
                    active
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-600'
                      : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-xs text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Icon size={14} className="text-indigo-600" /> {item.title}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 text-slate-500">
                      {done}/{tList.length}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{item.desc}</div>
                  <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">{item.grade}</div>
                </button>
              )
            })}
          </div>
        )}

        {/* CENTER: Full-Height 3D Canvas */}
        <div className={`relative flex-1 min-h-0 overflow-hidden bg-slate-100 ${projector ? 'h-full' : 'h-[50dvh] lg:h-full'}`}>
          <Lab3DViewport
            background={0xeef2f6}
            cameraPos={[0.4, 2.4, 5.8]}
            cameraTarget={[0, 2.0, 0]}
            onInit={initScene}
            onFrame={onFrame}
            onDrag={dragConfig}
          />

          {/* Top-left badge & camera presets (z-30 above CSS2D z-10) */}
          <div className="absolute top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <span className="px-3 py-1 rounded-xl bg-white/92 backdrop-blur text-slate-900 text-xs font-extrabold shadow-sm border border-slate-200 pointer-events-auto">
              {exp === 'pendulum'
                ? 'Маятник · потяните груз в 3D!'
                : exp === 'ballistics'
                  ? 'Баллистическая пушка'
                  : 'Преломление лазера'}
            </span>
            <div className="flex gap-1 pointer-events-auto">
              <button
                type="button"
                onClick={() => {
                  if (exp === 'ballistics') ctxRef.current?.flyTo([-0.4, 3.6, 13.8], [-0.4, 1.5, 0])
                  else if (exp === 'optics') ctxRef.current?.flyTo([0, 2.9, 7.4], [0, 2.0, 0])
                  else ctxRef.current?.flyTo([0.2, 2.4, 6.2], [0, 2.0, 0])
                }}
                className="px-2 py-1 rounded-lg bg-white/92 text-[10px] font-bold text-slate-700 border border-slate-200 hover:bg-indigo-50"
              >
                Спереди
              </button>
              <button
                type="button"
                onClick={() => {
                  if (exp === 'ballistics') ctxRef.current?.flyTo([4.2, 5.2, 11.8], [-0.4, 1.4, 0])
                  else ctxRef.current?.flyTo([4.8, 4.0, 6.0], [0, 1.8, 0])
                }}
                className="px-2 py-1 rounded-lg bg-white/92 text-[10px] font-bold text-slate-700 border border-slate-200 hover:bg-indigo-50"
              >
                Изометрия
              </button>
            </div>
          </div>

          {exp !== 'optics' && (
            <div className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 sm:gap-2 bg-white/95 backdrop-blur px-2 sm:px-3 py-1.5 sm:py-2 rounded-2xl shadow-lg border border-slate-200 max-w-[94%]">
              <button
                type="button"
                data-testid="physics-start-btn"
                onClick={handleStartToggle}
                className="px-3 sm:px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
              >
                {exp === 'ballistics' ? (
                  <>
                    <Play size={13} /> Выстрел!
                  </>
                ) : running ? (
                  <>
                    <Pause size={13} /> Пауза
                  </>
                ) : (
                  <>
                    <Play size={13} /> Старт
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={resetExp}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw size={13} /> Сброс
              </button>
              <button
                type="button"
                onClick={() => setSlowMo((m) => !m)}
                className={`px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold border whitespace-nowrap ${
                  slowMo ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                🐢 0.3x
              </button>
            </div>
          )}
        </div>

        {/* RIGHT: Inspector */}
        {!projector && (
          <div className="w-full lg:w-[325px] shrink-0 h-[38dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-3.5 space-y-3 overflow-y-auto">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
              {([
                ['controls', 'Управление'],
                ['tasks', `Задания (${curTasks.filter((t) => doneIds.includes(t.id)).length}/${curTasks.length})`],
                ['questions', 'Вопросы'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`py-1.5 px-2 rounded-lg transition ${
                    tab === id ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'controls' && exp === 'pendulum' && (
              <div className="space-y-3 text-xs">
                <div className="space-y-2">
                  <label className="block">
                    <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                      <span>Длина нити L</span>
                      <span className="text-indigo-600">{lengthM.toFixed(2)} м</span>
                    </div>
                    <input type="range" min={0.2} max={2.0} step={0.01} value={lengthM} onChange={(e) => setLengthM(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </label>
                  <label className="block">
                    <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                      <span>Масса груза m</span>
                      <span className="text-indigo-600">{massKg.toFixed(1)} кг</span>
                    </div>
                    <input type="range" min={0.1} max={2.0} step={0.1} value={massKg} onChange={(e) => setMassKg(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </label>
                  <label className="block">
                    <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                      <span>Начальный угол θ₀</span>
                      <span className="text-indigo-600">{initAngleDeg}°</span>
                    </div>
                    <input type="range" min={5} max={60} step={1} value={initAngleDeg} onChange={(e) => setInitAngleDeg(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </label>
                </div>

                <div>
                  <div className="font-bold mb-1.5 dark:text-slate-200">Планета (g = {planet.g} м/с²)</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PLANETS.map((pl, idx) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setPlanetIdx(idx)}
                        className={`py-1.5 rounded-xl font-bold border ${
                          planetIdx === idx
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {pl.name}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span className="font-bold dark:text-slate-200">Сопротивление воздуха</span>
                  <input type="checkbox" checked={airDrag} onChange={(e) => setAirDrag(e.target.checked)} className="accent-indigo-600 w-4 h-4" />
                </label>

                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 font-mono text-[11px] space-y-1">
                  <div className="font-bold text-indigo-700 dark:text-indigo-300">Формула периода:</div>
                  <div className="dark:text-slate-200">
                    T = 2π√({lengthM.toFixed(2)} / {planet.g}) ≈ <b>{theoPeriod.toFixed(2)} с</b>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Угол θ</div>
                    <div className="font-extrabold text-sm dark:text-white">{pendTelemetry.angleDeg}°</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Колебаний</div>
                    <div className="font-extrabold text-sm dark:text-white">{pendTelemetry.cycles}</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-amber-600">Потенциальная Eп: {pendTelemetry.epPct}%</span>
                    <span className="text-emerald-600">Кинетическая Eк: {pendTelemetry.ekPct}%</span>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                    <div className="bg-amber-500 transition-all duration-75" style={{ width: `${pendTelemetry.epPct}%` }} />
                    <div className="bg-emerald-500 transition-all duration-75" style={{ width: `${pendTelemetry.ekPct}%` }} />
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 font-bold mb-1">График угла θ(t) в реальном времени</div>
                  <svg viewBox="0 0 240 60" className="w-full h-14">
                    <line x1="0" y1="30" x2="240" y2="30" stroke="#334155" strokeDasharray="3 3" />
                    <polyline
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="2"
                      points={angleHistory
                        .map((a, i) => `${(i / Math.max(1, angleHistory.length - 1)) * 240},${30 - (a / 65) * 26}`)
                        .join(' ')}
                    />
                  </svg>
                </div>
              </div>
            )}

            {tab === 'controls' && exp === 'ballistics' && (
              <div className="space-y-3 text-xs">
                <label className="block">
                  <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                    <span>Начальная скорость v₀</span>
                    <span className="text-indigo-600">{v0} м/с</span>
                  </div>
                  <input type="range" min={6} max={28} step={1} value={v0} onChange={(e) => setV0(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
                <label className="block">
                  <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                    <span>Угол выстрела α</span>
                    <span className="text-indigo-600">{launchAngle}°</span>
                  </div>
                  <input type="range" min={10} max={80} step={1} value={launchAngle} onChange={(e) => setLaunchAngle(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
                <div>
                  <div className="font-bold mb-1.5 dark:text-slate-200">Планета (g = {planet.g} м/с²)</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PLANETS.map((pl, idx) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setPlanetIdx(idx)}
                        className={`py-1.5 rounded-xl font-bold border ${
                          planetIdx === idx ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {pl.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 font-mono text-[11px] space-y-1 dark:text-slate-200">
                  <div>Дальность S = v₀²·sin(2α)/g = <b>{theoRange.toFixed(1)} м</b></div>
                  <div>Макс. высота H = <b>{theoMaxH.toFixed(1)} м</b></div>
                  <div>Время полёта t = <b>{theoFlightT.toFixed(2)} с</b></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Координата X</div>
                    <div className="font-extrabold text-sm dark:text-white">{ballTelemetry.x} м</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Высота Y</div>
                    <div className="font-extrabold text-sm dark:text-white">{ballTelemetry.y} м</div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'controls' && exp === 'optics' && (
              <div className="space-y-3 text-xs">
                <label className="block">
                  <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                    <span>Угол падения α</span>
                    <span className="text-indigo-600">{optAngle}°</span>
                  </div>
                  <input type="range" min={5} max={80} step={1} value={optAngle} onChange={(e) => setOptAngle(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
                <div>
                  <div className="font-bold mb-1.5 dark:text-slate-200">Оптическая среда</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MEDIA.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMediaIdx(idx)}
                        className={`py-1.5 rounded-xl font-bold border ${
                          mediaIdx === idx ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {m.name} ({m.n})
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span className="font-bold dark:text-slate-200">Из среды в воздух (ПВО)</span>
                  <input type="checkbox" checked={fromDense} onChange={(e) => setFromDense(e.target.checked)} className="accent-indigo-600 w-4 h-4" />
                </label>
                <div className={`p-3 rounded-xl border font-mono text-[11px] space-y-1 ${isTIR ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700' : 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800'}`}>
                  <div className="font-bold dark:text-white">Закон Снеллиуса: n₁·sin(α) = n₂·sin(β)</div>
                  <div className="dark:text-slate-200">n₁ = {n1.toFixed(2)}, n₂ = {n2.toFixed(2)}</div>
                  {isTIR ? (
                    <div className="font-extrabold text-amber-700 dark:text-amber-300">⚡ ПОЛНОЕ ВНУТРЕННЕЕ ОТРАЖЕНИЕ!</div>
                  ) : (
                    <div className="dark:text-slate-200">Угол преломления β = <b>{betaDeg.toFixed(1)}°</b></div>
                  )}
                  {critDeg !== null && <div className="text-slate-500">Критический угол: {critDeg.toFixed(1)}°</div>}
                </div>
              </div>
            )}

            {tab === 'tasks' && (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-500 flex items-center gap-1"><Sparkles size={13} /> Интерактивные задания</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetCompletedTasks('physics')
                      setDoneIds([])
                    }}
                    className="text-[11px] font-bold text-slate-400 hover:text-rose-500"
                  >
                    Сбросить
                  </button>
                </div>
                {curTasks.map((t) => {
                  const ok = doneIds.includes(t.id)
                  return (
                    <div
                      key={t.id}
                      className={`p-2.5 rounded-xl border flex items-start gap-2 ${
                        ok
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <CheckCircle2 size={16} className={`shrink-0 mt-0.5 ${ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                      <span className={ok ? 'line-through opacity-80' : 'font-semibold'}>{t.text}</span>
                    </div>
                  )
                })}
              </div>
            )}

            {tab === 'questions' && (
              <div className="space-y-2 text-xs">
                {TEACHER_QA[exp].map((item, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenQa(openQa === idx ? null : idx)}
                      className="w-full p-2.5 text-left font-bold flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800 dark:text-white"
                    >
                      <span>{item.q}</span>
                      {openQa === idx ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                    {openQa === idx && (
                      <div className="p-2.5 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800">
                        {item.a}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
