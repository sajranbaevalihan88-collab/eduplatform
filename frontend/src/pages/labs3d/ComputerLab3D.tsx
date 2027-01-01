import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  AlertTriangle, ArrowLeft, CheckCircle2, Compass, Cpu, Eye, Layers,
  PanelRightClose, PanelRightOpen, Power, RotateCcw, Tag, Thermometer, Volume2, VolumeX, Zap,
} from 'lucide-react'
import { Lab3DContext, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { GuidedTourCard, TourStep } from './components/GuidedTourCard'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { LabLMSBar } from './components/LabLMSBar'
import {
  makeCpuIhsTexture,
  makeLabTileTexture,
  makeMotherboardPcbTexture,
  makePsuLabelTexture,
} from './components/labTextures'
import {
  isLabMuted,
  playBulbClick,
  playPcErrorBeep,
  playPcPowerOn,
  playSwitchClack,
  playTaskSuccess,
  setLabMuted,
} from './components/labAudio'

type Workload = 'idle' | 'browser' | 'gaming' | 'ai'

const WORKLOADS: Record<
  Workload,
  { label: string; cpuPct: number; gpuPct: number; ramGb: number; cpuTemp: number; gpuTemp: number; watts: number; fanRpm: number }
> = {
  idle: { label: 'Простой', cpuPct: 6, gpuPct: 3, ramGb: 4.2, cpuTemp: 36, gpuTemp: 34, watts: 68, fanRpm: 750 },
  browser: { label: 'Учёба / Код', cpuPct: 28, gpuPct: 14, ramGb: 10.6, cpuTemp: 49, gpuTemp: 44, watts: 145, fanRpm: 1150 },
  gaming: { label: '3D-Игра', cpuPct: 68, gpuPct: 96, ramGb: 18.4, cpuTemp: 72, gpuTemp: 76, watts: 410, fanRpm: 2100 },
  ai: { label: 'Обучение ИИ', cpuPct: 86, gpuPct: 99, ramGb: 28.5, cpuTemp: 81, gpuTemp: 82, watts: 520, fanRpm: 2650 },
}

const PART_INFO: Record<string, { title: string; role: string; spec: string }> = {
  cpu: {
    title: 'Процессор (CPU)',
    role: '«Мозг» компьютера: выполняет инструкции программ, арифметику и управляет всеми устройствами миллиарды раз в секунду.',
    spec: '16 ядер · 5.4 ГГц · техпроцесс 3 нм',
  },
  cooler: {
    title: 'Башенный кулер CPU',
    role: 'Медные тепловые трубки и алюминиевые рёбра с вентилятором отводят тепло от кристалла процессора. Без него CPU перегреется за секунды!',
    spec: '4 медные трубки · ШИМ-вентилятор',
  },
  ram: {
    title: 'Оперативная память (ОЗУ / RAM)',
    role: 'Сверхбыстрая временная память для открытых программ и данных. При выключении ПК очищается. Без ОЗУ компьютер не пройдёт POST-проверку!',
    spec: '32 ГБ DDR5 · 6000 МТ/с (2×16 ГБ)',
  },
  gpu: {
    title: 'Видеокарта (GPU)',
    role: 'Содержит тысячи параллельных ядер для рендеринга 3D-графики, игр, видеомонтажа и обучения нейросетей.',
    spec: '16 ГБ GDDR6X · PCIe x16 · 2 вентилятора',
  },
  ssd: {
    title: 'Накопитель NVMe SSD (M.2)',
    role: 'Долговременная память без движущихся частей: хранит ОС, уроки и файлы. В 10+ раз быстрее обычного жёсткого диска HDD.',
    spec: '1 ТБ NVMe PCIe 5.0 · до 7000 МБ/с',
  },
  mobo: {
    title: 'Материнская плата',
    role: 'Главная печатная плата, которая по медным дорожкам-шинам соединяет CPU, RAM, GPU, SSD и питание в единую систему.',
    spec: 'Форм-фактор ATX · Чипсет Z790 · CMOS',
  },
  psu: {
    title: 'Блок питания (БП / PSU)',
    role: 'Преобразует переменный ток 220 В из розетки в стабильные линии постоянного тока +12 В, +5 В и +3.3 В для всех компонентов.',
    spec: '750 Вт · Сертификат 80+ Gold',
  },
}

const PC_TOUR: TourStep[] = [
  {
    title: 'Процессор (CPU) и Кулер',
    subtitle: 'Главный вычислительный центр',
    description: 'Под алюминиевой башней кулера скрывается процессор CPU. Потяните ползунок «Разобрать ПК», чтобы заглянуть прямо на его крышку!',
    facts: [{ label: 'Частота', value: '5.4 ГГц' }, { label: 'Ядра', value: '16 ядер' }],
    cameraPos: [-0.4, 3.3, 3.6],
    cameraTarget: [-0.6, 3.2, -0.2],
  },
  {
    title: 'Оперативная память (RAM)',
    subtitle: 'Быстрая память для текущих задач',
    description: 'Две планки DDR5 стоят рядом с CPU, чтобы задержки были минимальными. Попробуйте «вытащить» RAM и включить ПК — материнская плата выдаст ошибку POST!',
    facts: [{ label: 'Объём', value: '32 ГБ DDR5' }, { label: 'Тип', value: 'Энергозависимая' }],
    cameraPos: [1.1, 3.3, 3.3],
    cameraTarget: [0.25, 3.2, -0.3],
  },
  {
    title: 'Видеокарта (GPU)',
    subtitle: '3D-графика и искусственный интеллект',
    description: 'Подключается в широкий слот PCIe x16. Включите нагрузку «3D-Игра» или «Обучение ИИ», чтобы увидеть ускорение её вентиляторов и рост потребления энергии!',
    facts: [{ label: 'Память', value: '16 ГБ VRAM' }, { label: 'Шина', value: 'PCIe x16' }],
    cameraPos: [-0.3, 2.2, 4.2],
    cameraTarget: [-0.5, 2.05, 0.0],
  },
  {
    title: 'SSD NVMe (M.2)',
    subtitle: 'Долговременное хранилище данных',
    description: 'Компактная плата прямо на материнской плате между CPU и видеокартой. Хранит ОС и файлы даже когда компьютер выключен.',
    facts: [{ label: 'Объём', value: '1 ТБ' }, { label: 'Скорость', value: '7 000 МБ/с' }],
    cameraPos: [-0.6, 2.6, 3.1],
    cameraTarget: [-0.58, 2.52, -0.5],
  },
  {
    title: 'Материнская плата и Блок питания',
    subtitle: 'Нервная система и сердце питания',
    description: 'Блок питания внизу (750 Вт) подаёт энергию по кабелям, а материнская плата связывает все устройства по высокоскоростным шинам.',
    facts: [{ label: 'Мощность БП', value: '750 Вт' }, { label: 'Линии', value: '+12V / +5V / +3.3V' }],
    cameraPos: [0.4, 2.3, 7.4],
    cameraTarget: [0, 2.1, 0],
  },
]

export default function ComputerLab3D() {
  const [powered, setPowered] = useState(true)
  const [workload, setWorkload] = useState<Workload>('browser')
  const [glassOpen, setGlassOpen] = useState(true)
  const [explode, setExplode] = useState(0) // 0..100 %
  const [ramInstalled, setRamInstalled] = useState(true)
  const [gpuInstalled, setGpuInstalled] = useState(true)
  const [coolerInstalled, setCoolerInstalled] = useState(true)
  const [selectedPart, setSelectedPart] = useState<string>('cpu')
  const [showLabels, setShowLabels] = useState(true)
  const [panelOpen, setPanelOpen] = useState(true)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [tourIdx, setTourIdx] = useState<number | null>(null)
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('computer'))

  const ctxRef = useRef<Lab3DContext | null>(null)
  const objsRef = useRef<any>({})

  // Real-time system diagnostics & fault simulation
  const diag = useMemo(() => {
    if (!powered) {
      return {
        status: 'off' as const,
        statusText: 'Компьютер выключен',
        cpuTemp: 24,
        gpuTemp: 24,
        fanRpm: 0,
        watts: 2,
        ramGb: 0,
        busActive: false,
      }
    }
    if (!ramInstalled) {
      return {
        status: 'post_error' as const,
        statusText: '❌ Ошибка POST (DRAM): нет оперативной памяти RAM! Компьютер не запускается.',
        cpuTemp: 32,
        gpuTemp: 28,
        fanRpm: 900,
        watts: 42,
        ramGb: 0,
        busActive: false,
      }
    }
    const base = WORKLOADS[workload]
    const overheat = !coolerInstalled
    const cpuTemp = overheat ? Math.min(100, base.cpuTemp + 48) : base.cpuTemp
    const gpuTemp = gpuInstalled ? base.gpuTemp : 25
    const watts = gpuInstalled ? base.watts : Math.round(base.watts * 0.38)
    const fanRpm = overheat ? 2900 : base.fanRpm
    const statusText = overheat
      ? '🔥 ПЕРЕГРЕВ CPU (>95°C): снят кулер! Включён аварийный термотроттлинг.'
      : !gpuInstalled
        ? '⚠️ Видеокарта извлечена: работает встроенная графика CPU (3D-игры и ИИ ограничены).'
        : `✅ Система работает стабильно · Режим: ${base.label}`
    return {
      status: overheat ? ('overheat' as const) : !gpuInstalled ? ('no_gpu' as const) : ('ok' as const),
      statusText,
      cpuTemp,
      gpuTemp,
      fanRpm,
      watts,
      ramGb: base.ramGb,
      busActive: true,
    }
  }, [powered, workload, ramInstalled, gpuInstalled, coolerInstalled])

  const stateRef = useRef({
    powered, workload, glassOpen, explode, ramInstalled, gpuInstalled, coolerInstalled, showLabels, diag,
    curExplode: 0, curGlass: 1, pulsePhase: 0,
  })
  useEffect(() => {
    stateRef.current = {
      ...stateRef.current,
      powered, workload, glassOpen, explode, ramInstalled, gpuInstalled, coolerInstalled, showLabels, diag,
    }
  }, [powered, workload, glassOpen, explode, ramInstalled, gpuInstalled, coolerInstalled, showLabels, diag])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('computer', next)
      playTaskSuccess()
      return next
    })
  }

  useEffect(() => {
    if (explode >= 75) markDone('pc_explode')
    if (powered && workload === 'ai' && ramInstalled && gpuInstalled) markDone('pc_ai_load')
    if (powered && !ramInstalled) markDone('pc_no_ram')
    if (powered && !coolerInstalled) markDone('pc_overheat')
    if (!glassOpen) markDone('pc_glass')
  }, [explode, powered, workload, ramInstalled, gpuInstalled, coolerInstalled, glassOpen])

  const handlePowerToggle = () => {
    setPowered((prev) => {
      const next = !prev
      if (next) {
        if (!ramInstalled) playPcErrorBeep()
        else playPcPowerOn()
      } else {
        playSwitchClack(false)
      }
      return next
    })
  }

  const toggleRam = () => {
    setRamInstalled((prev) => {
      const next = !prev
      playBulbClick(next)
      if (!next && powered) playPcErrorBeep()
      return next
    })
  }

  const tasks = [
    { id: 'pc_explode', text: 'Потяни ползунок «Разобрать ПК» ≥ 75% и загляни на процессор под кулером' },
    { id: 'pc_ai_load', text: 'Включи нагрузку «Обучение ИИ» и посмотри на рост температуры, Вт и кулеров' },
    { id: 'pc_no_ram', text: 'Извлеки ОЗУ (RAM) при включённом ПК — получи ошибку POST (DRAM)!' },
    { id: 'pc_overheat', text: 'Сними кулер CPU при работающем ПК и проверь термотроттлинг' },
    { id: 'pc_glass', text: 'Закрой стеклянную боковую крышку корпуса (клик или кнопка)' },
  ]

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    let disposed = false

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.5))
    const key = new THREE.DirectionalLight(0xffffff, 1.45)
    key.position.set(5.5, 9, 8)
    key.castShadow = true
    scene.add(key)

    // Subtle internal RGB case accent point light
    const rgbLight = new THREE.PointLight(0x38bdf8, 1.8, 7)
    rgbLight.position.set(0.2, 2.6, 0.6)
    scene.add(rgbLight)

    // Dark workshop table
    const tileTex = makeLabTileTexture(true)
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.25, 6.8),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.6, metalness: 0.1 }),
    )
    desk.position.y = -0.125
    desk.receiveShadow = true
    scene.add(desk)

    const pcRoot = new THREE.Group()
    scene.add(pcRoot)

    // Modular holders for explode animation & clickable inspection
    const parts: Record<string, { node: THREE.Object3D; basePos: THREE.Vector3; explodeOffset: THREE.Vector3 }> = {}
    const fanRotors: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; group: 'case' | 'cpu' | 'gpu' }> = []
    const rgbMats: THREE.MeshStandardMaterial[] = []

    // Motherboard diagnostic POST LED (red blink when RAM removed!)
    const postLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 })
    const postLed = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), postLedMat)
    postLed.position.set(0.75, 3.68, -0.52)
    pcRoot.add(postLed)

    // Braided power cables (PSU -> Mobo 24-pin, PSU -> GPU 8-pin)
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })
    const makeCable = (pts: THREE.Vector3[]) => {
      const curve = new THREE.CatmullRomCurve3(pts)
      return { curve, mesh: new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.045, 8, false), cableMat) }
    }
    const pwrMoboCable = makeCable([
      new THREE.Vector3(-0.55, 0.85, -0.25),
      new THREE.Vector3(0.65, 1.25, -0.42),
      new THREE.Vector3(0.95, 2.35, -0.45),
      new THREE.Vector3(0.73, 3.05, -0.52),
    ])
    const pwrGpuCable = makeCable([
      new THREE.Vector3(-0.65, 0.92, 0.15),
      new THREE.Vector3(-0.35, 1.38, 0.45),
      new THREE.Vector3(0.18, 1.98, 0.48),
    ])
    pcRoot.add(pwrMoboCable.mesh, pwrGpuCable.mesh)

    // Animated Data Bus Path: SSD -> RAM -> CPU -> GPU!
    const dataBusCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.58, 2.52, -0.46), // NVMe SSD
      new THREE.Vector3(0.18, 3.18, -0.35),  // RAM
      new THREE.Vector3(-0.60, 3.20, -0.46), // CPU
      new THREE.Vector3(-0.52, 2.08, -0.36), // PCIe -> GPU
    ])
    const pwrPulses: THREE.Mesh[] = []
    const dataPulses: THREE.Mesh[] = []
    const pGeo = new THREE.SphereGeometry(0.068, 10, 10)
    const pwrMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    const dataMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    for (let i = 0; i < 8; i++) {
      const pm = new THREE.Mesh(pGeo, pwrMat)
      pcRoot.add(pm)
      pwrPulses.push(pm)
      const dm = new THREE.Mesh(pGeo, dataMat)
      pcRoot.add(dm)
      dataPulses.push(dm)
    }

    // 3D CSS2D hardware labels
    const labels: Record<string, CSS2DObject> = {
      cpu: createLabel('CPU · i9 5.4 ГГц', 'accent'),
      cooler: createLabel('Кулер CPU', 'dark'),
      ram: createLabel('RAM · 32 ГБ DDR5', 'dark'),
      gpu: createLabel('GPU · Видеокарта 16 ГБ', 'accent'),
      ssd: createLabel('SSD NVMe 1 ТБ', 'dark'),
      psu: createLabel('Блок питания 750 Вт', 'dark'),
    }
    labels.cpu.position.set(-0.6, 3.65, -0.45)
    labels.cooler.position.set(-0.6, 3.85, 0.25)
    labels.ram.position.set(0.32, 3.85, -0.2)
    labels.gpu.position.set(-0.55, 2.42, 0.58)
    labels.ssd.position.set(-0.62, 2.75, -0.42)
    labels.psu.position.set(-1.25, 1.05, 0.55)
    Object.values(labels).forEach((l) => pcRoot.add(l))

    const moboTex = makeMotherboardPcbTexture()
    const cpuTex = makeCpuIhsTexture()
    const psuTex = makePsuLabelTexture()

    // Load Blender 5.1.1 pc_hardware.glb!
    loadGLB('/models/labs3d/pc_hardware.glb').then((glb) => {
      if (!glb || disposed) return

      // Enhance glass & RGB emissive materials cleanly
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xbfe0ff,
        transparent: true,
        opacity: 0.22,
        roughness: 0.05,
        metalness: 0.08,
        clearcoat: 1.0,
        envMapIntensity: 1.8,
        depthWrite: false,
      })

      glb.traverse((ch) => {
        const mesh = ch as THREE.Mesh
        if (!mesh.isMesh) return
        if (mesh.name === 'GlassPane') {
          mesh.material = glassMat
        } else if (/RGB/i.test(mesh.name)) {
          const rm = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x38bdf8,
            emissiveIntensity: 1.6,
            roughness: 0.2,
          })
          mesh.material = rm
          rgbMats.push(rm)
        } else {
          mesh.castShadow = true
          mesh.receiveShadow = true
        }
      })

      const register = (name: string, clickId: string, explodeOffset: [number, number, number]) => {
        const node = glb.getObjectByName(name)
        if (!node) return null
        node.traverse((ch) => {
          ch.userData.clickableId = clickId
        })
        node.userData.clickableId = clickId
        pcRoot.add(node)
        parts[name] = {
          node,
          basePos: node.position.clone(),
          explodeOffset: new THREE.Vector3(...explodeOffset),
        }
        return node
      }

      register('PCCase', 'case', [0, 0, 0])
      register('GlassPanel', 'glass', [0, 0, 3.0])
      const moboNode = register('Motherboard', 'mobo', [0, 0, 0.2])
      const cpuNode = register('CPUUnit', 'cpu', [0, 0.12, 0.85])
      const coolerNode = register('CPUCooler', 'cooler', [0, 0.25, 2.25])
      register('RAMModule1', 'ram', [0.55, 0.2, 1.55])
      register('RAMModule2', 'ram', [0.85, 0.2, 1.75])
      const gpuNode = register('GPUCard', 'gpu', [0, -0.35, 2.05])
      register('NVMeSSD', 'ssd', [0, 0, 1.25])
      const psuNode = register('PSUUnit', 'psu', [-0.65, -0.15, 1.55])

      // Attach procedural CanvasTexture decals right onto Motherboard, CPU IHS, and PSU!
      if (moboNode) {
        const pcbDecal = new THREE.Mesh(
          new THREE.PlaneGeometry(2.58, 2.8),
          new THREE.MeshStandardMaterial({ map: moboTex, roughness: 0.45 }),
        )
        pcbDecal.position.set(0, 0, 0.04)
        moboNode.add(pcbDecal)
      }
      if (cpuNode) {
        const ihsPlate = new THREE.Mesh(
          new THREE.PlaneGeometry(0.44, 0.44),
          new THREE.MeshStandardMaterial({ map: cpuTex, metalness: 0.7, roughness: 0.25 }),
        )
        ihsPlate.position.set(0, 0, 0.075)
        cpuNode.add(ihsPlate)
      }
      if (psuNode) {
        const psuPlate = new THREE.Mesh(
          new THREE.PlaneGeometry(1.42, 0.70),
          new THREE.MeshBasicMaterial({ map: psuTex }),
        )
        psuPlate.position.set(0, 0, 0.652)
        psuNode.add(psuPlate)
      }

      // Clone spinning 7-blade FanRotor from Blender onto Case, CPU Cooler, and GPU!
      const fanProto = glb.getObjectByName('FanRotor')
      if (fanProto) {
        // 2 Front RGB intake fans (right side x=2.08) + 1 Rear exhaust fan (x=-2.08)
        for (const [fx, fy] of [
          [2.08, 2.0],
          [2.08, 3.25],
          [-2.08, 3.25],
        ]) {
          const f = fanProto.clone(true)
          f.position.set(fx, fy, 0.0)
          f.rotation.z = Math.PI / 2 // local Y -> world X spin axis
          f.scale.setScalar(1.32)
          pcRoot.add(f)
          fanRotors.push({ obj: f, axis: 'x', group: 'case' })
          // RGB LED ring around front fans
          const ringMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.5 })
          rgbMats.push(ringMat)
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.032, 10, 28), ringMat)
          ring.position.set(fx, fy, 0.0)
          ring.rotation.y = Math.PI / 2
          pcRoot.add(ring)
        }
        // CPU Cooler PWM fan
        if (coolerNode) {
          const cf = fanProto.clone(true)
          cf.position.set(0.51, 0, 0.02)
          cf.rotation.z = Math.PI / 2
          cf.scale.setScalar(0.95)
          coolerNode.add(cf)
          fanRotors.push({ obj: cf, axis: 'x', group: 'cpu' })
        }
        // 2 GPU cooling fans on underside of GPUCard
        if (gpuNode) {
          for (const gx of [-0.55, 0.55]) {
            const gf = fanProto.clone(true)
            gf.position.set(gx, -0.20, 0)
            gf.scale.setScalar(0.98)
            gpuNode.add(gf)
            fanRotors.push({ obj: gf, axis: 'y', group: 'gpu' })
          }
        }
      }
    })

    objsRef.current = {
      parts, fanRotors, rgbMats, rgbLight, postLedMat,
      pwrMoboCurve: pwrMoboCable.curve, pwrGpuCurve: pwrGpuCable.curve, dataBusCurve,
      pwrPulses, dataPulses, labels,
    }

    return () => {
      disposed = true
      tileTex.dispose()
      moboTex.dispose()
      cpuTex.dispose()
      psuTex.dispose()
      pGeo.dispose()
    }
  }

  const onFrame = (dt: number, elapsed: number) => {
    const s = stateRef.current
    const o = objsRef.current
    if (!o.parts) return

    // Smoothly interpolate Exploded View (0..1) and Glass Panel slide (0=closed, 1=open)
    s.curExplode += (s.explode / 100 - s.curExplode) * Math.min(1, dt * 8)
    s.curGlass += ((s.glassOpen ? 1 : 0) - s.curGlass) * Math.min(1, dt * 8)

    Object.entries(o.parts).forEach(([name, entry]: [string, any]) => {
      if (name === 'GlassPanel') {
        const slide = Math.max(s.curGlass, s.curExplode)
        entry.node.position.copy(entry.basePos).add(new THREE.Vector3(slide * 1.4, 0, slide * 2.8))
        entry.node.visible = slide < 0.85
      } else {
        entry.node.position.copy(entry.basePos).addScaledVector(entry.explodeOffset, s.curExplode)
        if (name === 'RAMModule1' || name === 'RAMModule2') entry.node.visible = s.ramInstalled
        if (name === 'GPUCard') entry.node.visible = s.gpuInstalled
        if (name === 'CPUCooler') entry.node.visible = s.coolerInstalled
      }
    })

    // Sync 3D CSS2D labels with exploded positions!
    const syncLbl = (key: string, partName: string, dy: number, dz: number, visible = true) => {
      const l: CSS2DObject | undefined = o.labels[key]
      const p = o.parts[partName]
      if (!l) return
      l.visible = s.showLabels && visible
      if (p) {
        l.position.set(p.node.position.x, p.node.position.y + dy, p.node.position.z + dz)
      }
    }
    syncLbl('cpu', 'CPUUnit', 0.42, 0.12, s.curExplode > 0.25 || !s.coolerInstalled)
    syncLbl('cooler', 'CPUCooler', 0.62, 0.22, s.coolerInstalled)
    syncLbl('ram', 'RAMModule2', 0.65, 0.12, s.ramInstalled)
    syncLbl('gpu', 'GPUCard', 0.34, 0.56, s.gpuInstalled)
    syncLbl('ssd', 'NVMeSSD', 0.26, 0.12, true)
    syncLbl('psu', 'PSUUnit', 0.55, 0.6, true)

    // RGB Lighting + POST status LED color
    let ledHex = 0x0f172a
    if (s.powered) {
      if (s.diag.status === 'post_error') {
        ledHex = Math.sin(elapsed * 14) > 0 ? 0xef4444 : 0x3f0a0a
      } else if (s.diag.status === 'overheat') {
        ledHex = 0xf97316
      } else if (s.workload === 'ai') {
        ledHex = 0xc084fc
      } else if (s.workload === 'gaming') {
        ledHex = 0xec4899
      } else {
        ledHex = 0x38bdf8
      }
    }
    o.postLedMat.color.setHex(s.powered ? (s.diag.status === 'ok' ? 0x10b981 : 0xef4444) : 0x1e293b)
    o.rgbLight.intensity = s.powered ? 2.1 : 0.0
    o.rgbLight.color.setHex(ledHex)
    o.rgbMats.forEach((m: THREE.MeshStandardMaterial) => {
      m.emissive.setHex(ledHex)
      m.emissiveIntensity = s.powered ? 1.8 : 0.0
    })

    // Spin cooling fans proportional to real RPM!
    const omega = (s.diag.fanRpm / 60) * 0.48
    o.fanRotors.forEach((fr: any) => {
      const spin =
        fr.group === 'cpu'
          ? s.coolerInstalled && s.powered
          : fr.group === 'gpu'
            ? s.gpuInstalled && s.powered
            : s.powered
      if (!spin) return
      if (fr.axis === 'x') fr.obj.rotation.x += dt * omega
      else fr.obj.rotation.y += dt * omega
    })

    // Animated power & data bus signals!
    const pwrSpeed = s.powered ? 0.22 + (s.diag.watts / 550) * 0.6 : 0
    if (pwrSpeed > 0) {
      s.pulsePhase = (((s.pulsePhase + dt * pwrSpeed) % 1) + 1) % 1
      o.pwrPulses.forEach((m: THREE.Mesh, i: number) => {
        m.visible = s.curExplode < 0.35
        const u = THREE.MathUtils.clamp((((s.pulsePhase + i / o.pwrPulses.length) % 1) + 1) % 1, 0, 0.999)
        const curve = i % 2 === 0 || !s.gpuInstalled ? o.pwrMoboCurve : o.pwrGpuCurve
        m.position.copy(curve.getPointAt(u))
      })
      o.dataPulses.forEach((m: THREE.Mesh, i: number) => {
        m.visible = s.diag.busActive && s.curExplode < 0.35
        if (!m.visible) return
        const u = THREE.MathUtils.clamp((((s.pulsePhase * 1.45 + i / o.dataPulses.length) % 1) + 1) % 1, 0, 0.999)
        m.position.copy(o.dataBusCurve.getPointAt(u))
      })
    } else {
      o.pwrPulses.forEach((m: THREE.Mesh) => (m.visible = false))
      o.dataPulses.forEach((m: THREE.Mesh) => (m.visible = false))
    }
  }

  const startTour = () => {
    setGlassOpen(true)
    setTourIdx(0)
    ctxRef.current?.flyTo(PC_TOUR[0].cameraPos, PC_TOUR[0].cameraTarget)
  }

  const activePartInfo = PART_INFO[selectedPart] || PART_INFO.cpu

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#0b1120]">
      {/* Compact full-width dark studio top bar */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-3 py-2 text-white z-30">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs font-extrabold text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-600 shrink-0">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold leading-tight truncate">Устройство компьютера 3D</h1>
            <div className="text-[11px] text-slate-400 truncate hidden sm:block">Системный блок Blender PBR · Разборка 0→100% · Диагностика</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="computer"
            labTitle="Устройство компьютера 3D"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            theme="dark"
            compact
          />
          <button
            type="button"
            data-testid="pc-power-btn"
            onClick={handlePowerToggle}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
              powered ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 border border-rose-400/50 text-rose-200'
            }`}
          >
            <Power size={13} /> {powered ? 'Вкл' : 'Выкл'}
          </button>
          <button
            type="button"
            data-testid="pc-glass-btn"
            onClick={() => {
              playSwitchClack(!glassOpen)
              setGlassOpen((v) => !v)
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1"
          >
            <Eye size={13} /> <span className="hidden sm:inline">{glassOpen ? 'Закрыть' : 'Открыть'}</span>
          </button>
          <button
            type="button"
            data-testid="pc-tour-btn"
            onClick={startTour}
            className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-extrabold inline-flex items-center gap-1"
          >
            <Compass size={13} /> <span className="hidden sm:inline">Экскурсия</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`p-1.5 rounded-xl text-xs font-bold border ${
              showLabels ? 'bg-slate-800 border-cyan-500/50 text-cyan-300' : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
            title="Подписи"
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
            className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
            title="Звук"
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setPowered(true)
              setWorkload('browser')
              setExplode(0)
              setGlassOpen(true)
              setRamInstalled(true)
              setGpuInstalled(true)
              setCoolerInstalled(true)
              ctxRef.current?.flyTo([0.9, 2.7, 7.6], [0, 2.2, 0])
            }}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
            title="Сброс"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
            title={panelOpen ? 'Скрыть панель' : 'Показать панель'}
          >
            {panelOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        </div>
      </header>

      {/* Main Full-Window Workspace — ZERO page scroll! */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* 3D PC Tower Viewport fills entire window */}
        <div className="relative flex-1 min-h-0 h-[55dvh] lg:h-full bg-[#0b1120] overflow-hidden">
          <Lab3DViewport
            background={0x0b1120}
            cameraPos={[0.9, 2.6, 7.2]}
            cameraTarget={[0, 2.2, 0]}
            onInit={initScene}
            onFrame={onFrame}
            onObjectClick={(id) => {
              if (id === 'glass') {
                setGlassOpen((v) => !v)
                playSwitchClack(true)
              } else if (PART_INFO[id]) {
                setSelectedPart(id)
                playBulbClick(true)
              }
            }}
          />

          {/* Compact Floating Diagnostic Status Pill (top-left) */}
          <div
            data-testid="pc-status-banner"
            className={`absolute top-3 left-3 z-20 px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 backdrop-blur max-w-[92%] ${
              diag.status === 'post_error' || diag.status === 'overheat'
                ? 'bg-rose-950/90 border-rose-500 text-rose-100'
                : diag.status === 'no_gpu'
                  ? 'bg-amber-950/90 border-amber-500 text-amber-100'
                  : 'bg-slate-900/85 border-emerald-500/50 text-emerald-200'
            }`}
          >
            {(diag.status === 'post_error' || diag.status === 'overheat') && <AlertTriangle size={14} className="shrink-0" />}
            <span className="truncate">{diag.statusText}</span>
          </div>

          {/* Live Hardware Telemetry HUD (bottom-left) */}
          <div
            data-testid="pc-hud"
            className="absolute bottom-3 left-3 z-20 rounded-2xl bg-slate-900/90 border border-slate-700/80 backdrop-blur p-3 text-white text-xs space-y-1.5 min-w-[215px]"
          >
            <div className="text-[10px] font-extrabold uppercase text-cyan-400 flex items-center gap-1">
              <Cpu size={12} /> Мониторинг ПК
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              <div className="flex items-center gap-1">
                <Thermometer size={12} className={diag.cpuTemp >= 85 ? 'text-rose-400' : 'text-amber-300'} />
                CPU: <b className={diag.cpuTemp >= 85 ? 'text-rose-400' : 'text-white'}>{diag.cpuTemp}°C</b>
              </div>
              <div>GPU: <b>{gpuInstalled ? `${diag.gpuTemp}°C` : '—'}</b></div>
              <div>Кулеры: <b className="text-cyan-300">{diag.fanRpm} об/м</b></div>
              <div className="flex items-center gap-1">
                <Zap size={12} className="text-amber-300" />
                <b>{diag.watts} Вт</b>
              </div>
            </div>
            <div className="text-[11px] text-slate-300">ОЗУ: <b>{ramInstalled ? `${diag.ramGb.toFixed(1)} / 32 ГБ` : '0 ГБ (нет!)'}</b></div>
          </div>

          {/* Guided Tour Overlay */}
          {tourIdx !== null && (
            <div className="absolute top-12 left-3 right-3 sm:right-auto z-30">
              <GuidedTourCard
                steps={PC_TOUR}
                stepIndex={tourIdx}
                onFocus={(st) => ctxRef.current?.flyTo(st.cameraPos, st.cameraTarget)}
                onNext={() => {
                  const next = tourIdx + 1
                  setTourIdx(next)
                  if (PC_TOUR[next]) ctxRef.current?.flyTo(PC_TOUR[next].cameraPos, PC_TOUR[next].cameraTarget)
                }}
                onStop={() => setTourIdx(null)}
              />
            </div>
          )}
        </div>

        {/* Right Controls Drawer */}
        {panelOpen && (
          <aside className="w-full lg:w-[340px] shrink-0 h-[45dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-3.5 space-y-3 text-xs overflow-y-auto">
          {/* Exploded view slider */}
          <label className="block p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
            <div className="flex justify-between font-extrabold text-indigo-900 dark:text-indigo-200 mb-1">
              <span className="inline-flex items-center gap-1"><Layers size={13} /> Разобрать ПК (Explode)</span>
              <span>{explode}%</span>
            </div>
            <input
              data-testid="pc-explode-slider"
              type="range"
              min={0}
              max={100}
              value={explode}
              onChange={(e) => {
                const v = Number(e.target.value)
                setExplode(v)
                if (v > 0) setGlassOpen(true)
              }}
              className="w-full accent-indigo-600"
            />
          </label>

          {/* Workload modes */}
          <div className="space-y-1.5">
            <div className="font-extrabold uppercase text-slate-400 text-[11px]">Нагрузка на систему</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(WORKLOADS) as Workload[]).map((wk) => (
                <button
                  key={wk}
                  type="button"
                  data-testid={`pc-load-${wk}`}
                  onClick={() => setWorkload(wk)}
                  className={`py-1.5 px-2 rounded-xl font-bold border ${
                    workload === wk
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {WORKLOADS[wk].label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Fault / Component Removal */}
          <div className="space-y-1.5">
            <div className="font-extrabold uppercase text-slate-400 text-[11px]">Тест железа (вытащи деталь!)</div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="pc-toggle-ram"
                onClick={toggleRam}
                className={`py-2 px-1.5 rounded-xl font-bold border text-[11px] ${
                  ramInstalled ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200' : 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-700 dark:text-rose-200'
                }`}
              >
                RAM: {ramInstalled ? 'Есть' : 'Снята'}
              </button>
              <button
                type="button"
                data-testid="pc-toggle-gpu"
                onClick={() => {
                  playBulbClick(!gpuInstalled)
                  setGpuInstalled((v) => !v)
                }}
                className={`py-2 px-1.5 rounded-xl font-bold border text-[11px] ${
                  gpuInstalled ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200' : 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-800 dark:text-amber-200'
                }`}
              >
                GPU: {gpuInstalled ? 'Есть' : 'Снята'}
              </button>
              <button
                type="button"
                data-testid="pc-toggle-cooler"
                onClick={() => {
                  playBulbClick(!coolerInstalled)
                  setCoolerInstalled((v) => !v)
                }}
                className={`py-2 px-1.5 rounded-xl font-bold border text-[11px] ${
                  coolerInstalled ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200' : 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-700 dark:text-rose-200'
                }`}
              >
                Кулер: {coolerInstalled ? 'Есть' : 'Снят'}
              </button>
            </div>
          </div>

          {/* Clicked Component Inspector Card */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex flex-wrap gap-1 mb-1">
              {Object.keys(PART_INFO).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSelectedPart(k)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${
                    selectedPart === k ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <div className="font-extrabold text-sm text-slate-900 dark:text-white">{activePartInfo.title}</div>
            <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">{activePartInfo.spec}</div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{activePartInfo.role}</p>
          </div>

          {/* Missions */}
          <div className="space-y-1.5 pt-2 border-t dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-extrabold uppercase text-slate-400 text-[11px]">Задания ({doneIds.length}/{tasks.length})</span>
              <button
                type="button"
                onClick={() => {
                  resetCompletedTasks('computer')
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
                  className={`p-2 rounded-xl border flex items-start gap-2 ${
                    ok ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-900 dark:text-emerald-200' : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  <CheckCircle2 size={14} className={`shrink-0 mt-0.5 ${ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                  <span className={ok ? 'line-through opacity-80' : 'font-semibold'}>{t.text}</span>
                </div>
              )
            })}
          </div>
        </aside>
        )}
      </div>
    </div>
  )
}
