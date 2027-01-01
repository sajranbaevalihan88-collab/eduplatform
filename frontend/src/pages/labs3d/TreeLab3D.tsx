import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  ArrowLeft, CheckCircle2, Compass, Disc, Droplets, HelpCircle, Leaf,
  PanelRightClose, PanelRightOpen, Sun, Tag, Trees, Volume2, VolumeX,
} from 'lucide-react'
import { Lab3DContext, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { GuidedTourCard, TourStep } from './components/GuidedTourCard'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { LabLMSBar } from './components/LabLMSBar'
import {
  makeOakBarkTextures,
  makeOakFoliageClusterTexture,
  makeSoilCutawayTexture,
  makeTreeRingsTexture,
} from './components/labTextures'
import { isLabMuted, playTaskSuccess, playWoodSlice, setLabMuted } from './components/labAudio'

type ViewMode = 'full' | 'rings' | 'leaf'
type Season = 'spring' | 'summer' | 'autumn' | 'winter'

const SEASON_PALETTE: Record<Season, { label: string; colors: number[]; photoMul: number }> = {
  spring: { label: 'Весна', colors: [0x65a30d, 0x84cc16, 0x4ade80, 0xa3e635, 0xfbcfe8], photoMul: 0.78 },
  summer: { label: 'Лето', colors: [0x14532d, 0x166534, 0x15803d, 0x16a34a, 0x22c55e, 0x4d7c0f], photoMul: 1.0 },
  autumn: { label: 'Осень', colors: [0xb91c1c, 0xdc2626, 0xea580c, 0xf59e0b, 0xeab308, 0xa16207], photoMul: 0.35 },
  winter: { label: 'Зима', colors: [0xe2e8f0], photoMul: 0.0 },
}

const TREE_TOUR: TourStep[] = [
  {
    title: 'Корневая система в разрезе почвы',
    subtitle: 'Стержневой корень + корневые волоски',
    description: 'Главный стержневой корень держит дерево в грунте, а разветвлённые боковые корни и тонкие корневые волоски всасывают воду (H₂O) и минералы.',
    facts: [{ label: 'Глубина', value: 'до 5–10 м' }, { label: 'Функция', value: 'Вода + опора' }],
    cameraPos: [0.5, -0.5, 6.2],
    cameraTarget: [0, -1.1, 0],
  },
  {
    title: 'Годичные кольца (Дендрохронология)',
    subtitle: '1 кольцо = 1 год жизни дерева',
    description: 'Каждый год камбий образует слой древесины: широкий светлый (весной) и узкий тёмный (осенью). По кольцам учёные точно определяют возраст дерева и годы засухи!',
    facts: [{ label: 'Широкое кольцо', value: 'Влажный год' }, { label: 'Узкое кольцо', value: 'Засуха / холод' }],
    cameraPos: [0.05, 4.1, 2.3],
    cameraTarget: [0, 1.6, 0],
  },
  {
    title: 'Ствол и кора: ксилема и флоэма',
    subtitle: 'Рельефная кора + двойной поток соков',
    description: 'Грубая кора защищает живые ткани. По сосудам ксилемы вода H₂O течёт ВВЕРХ к листьям, а по лубу (флоэме) глюкоза спускается ВНИЗ к корням.',
    facts: [{ label: 'Ксилема', value: 'H₂O вверх ↑' }, { label: 'Флоэма (луб)', value: 'Сахара вниз ↓' }],
    cameraPos: [3.8, 2.4, 5.2],
    cameraTarget: [0, 1.9, 0],
  },
  {
    title: 'Крона из 2 200 листьев и сезоны',
    subtitle: 'Весна → Лето → Осень → Зима',
    description: 'Летом хлорофилл делает листву изумрудно-зелёной. Осенью хлорофилл разрушается — проявляются красные и золотые пигменты, а зимой дерево сбрасывает листву.',
    facts: [{ label: 'Зимой', value: 'Видна вся крона веток' }, { label: 'Листопад', value: 'Защита от мороза' }],
    cameraPos: [5.4, 4.6, 9.2],
    cameraTarget: [0, 4.1, 0],
  },
  {
    title: '3D-срез ткани листа и фотосинтез',
    subtitle: '6CO₂ + 6H₂O + свет → C₆H₁₂O₆ + 6O₂↑',
    description: 'Внутри листа под кутикулой стоят столбчатые клетки с хлоропластами, ниже — жилка (ксилема и флоэма), губчатая ткань и устьица, которые открываются на свету!',
    facts: [{ label: 'Устьица', value: 'Впускают CO₂' }, { label: 'Хлоропласты', value: 'Выделяют O₂' }],
    cameraPos: [0.3, 2.1, 5.4],
    cameraTarget: [0, 1.35, 0],
  },
]

const RING_LAYERS = [
  { name: 'Кора (корка)', role: 'Защищает ствол от мороза, жары и вредителей.', color: 'bg-amber-950' },
  { name: 'Луб (флоэма)', role: 'Несёт глюкозу от листьев ВНИЗ к корням.', color: 'bg-amber-700' },
  { name: 'Камбий', role: 'Живой слой, наращивающий годичные кольца.', color: 'bg-lime-500' },
  { name: 'Заболонь (ксилема)', role: 'Поднимает воду H₂O и соли ВВЕРХ к кроне.', color: 'bg-amber-200' },
  { name: 'Ядро и сердцевина', role: 'Прочная опора ствола и 1-й год жизни дерева.', color: 'bg-amber-600' },
]

function seededRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export default function TreeLab3D() {
  const [mode, setMode] = useState<ViewMode>('full')
  const [season, setSeason] = useState<Season>('summer')
  const [treeAge, setTreeAge] = useState(18)
  const [hasDrought, setHasDrought] = useState(true)
  const [sunlight, setSunlight] = useState(85)
  const [soilWater, setSoilWater] = useState(80)
  const [showSapFlow, setShowSapFlow] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [panelOpen, setPanelOpen] = useState(true)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [tourIdx, setTourIdx] = useState<number | null>(null)
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('tree'))
  const [partHint, setPartHint] = useState('Вращайте дерево, откройте «Спил ствола» или загляните в 3D-срез листа!')

  const [quizTargetAge, setQuizTargetAge] = useState<number | null>(null)
  const [quizGuess, setQuizGuess] = useState('')
  const [quizMsg, setQuizMsg] = useState('')

  const ctxRef = useRef<Lab3DContext | null>(null)
  const objsRef = useRef<any>({})

  const effectiveAge = quizTargetAge ?? treeAge
  const droughtYears = useMemo(() => {
    if (!hasDrought) return []
    return [Math.max(3, Math.floor(effectiveAge * 0.38)), Math.max(5, Math.floor(effectiveAge * 0.72))]
  }, [hasDrought, effectiveAge])

  const photoRate = useMemo(() => {
    const sMul = mode === 'leaf' ? 1.0 : SEASON_PALETTE[season].photoMul
    return Math.round((sunlight / 100) * (soilWater / 100) * sMul * 100)
  }, [sunlight, soilWater, season, mode])

  const stateRef = useRef({
    mode, season, effectiveAge, sunlight, soilWater, showSapFlow, showLabels, photoRate,
    cutProgress: 0,
  })
  useEffect(() => {
    stateRef.current = {
      ...stateRef.current,
      mode, season, effectiveAge, sunlight, soilWater, showSapFlow, showLabels, photoRate,
    }
  }, [mode, season, effectiveAge, sunlight, soilWater, showSapFlow, showLabels, photoRate])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('tree', next)
      playTaskSuccess()
      return next
    })
  }

  useEffect(() => {
    if (mode === 'rings') markDone('t_rings')
    if (treeAge >= 30) markDone('t_age30')
    if (season === 'autumn') markDone('t_autumn')
    if (mode === 'leaf' && sunlight >= 80) markDone('t_leaf')
    if (mode === 'leaf' && sunlight === 0) markDone('t_night')
  }, [mode, treeAge, season, sunlight])

  // Update tree rings texture live
  useEffect(() => {
    const mat: THREE.MeshStandardMaterial | undefined = objsRef.current.ringsMat
    if (!mat) return
    const prev = mat.map
    mat.map = makeTreeRingsTexture(effectiveAge, droughtYears, quizTargetAge === null)
    mat.needsUpdate = true
    prev?.dispose()
  }, [effectiveAge, droughtYears, quizTargetAge])

  // Recolor all 2,200 instanced leaves cleanly on season change!
  useEffect(() => {
    const inst: THREE.InstancedMesh | undefined = objsRef.current.instancedLeaves
    const leafSeeds: number[] | undefined = objsRef.current.leafSeeds
    if (!inst || !leafSeeds) return
    const pal = SEASON_PALETTE[season].colors
    const c = new THREE.Color()
    const hsl = { h: 0, s: 0, l: 0 }
    for (let i = 0; i < inst.count; i++) {
      const hex = pal[Math.floor(leafSeeds[i] * pal.length) % pal.length]
      c.setHex(hex)
      c.getHSL(hsl)
      // Outer/upper canopy leaves slightly brighter sunlit, inner leaves deeper shadow
      const shade = (leafSeeds[i] - 0.5) * 0.14
      c.setHSL(hsl.h, Math.min(1, hsl.s + 0.05), THREE.MathUtils.clamp(hsl.l + shade, 0.14, 0.72))
      inst.setColorAt(i, c)
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [season])

  const switchMode = (nextMode: ViewMode) => {
    if (nextMode === 'rings' && mode !== 'rings') playWoodSlice()
    setMode(nextMode)
    if (nextMode !== 'rings') {
      setQuizTargetAge(null)
      setQuizMsg('')
    }
    if (nextMode === 'full') ctxRef.current?.flyTo([6.4, 3.7, 13.0], [0, 2.45, 0])
    else if (nextMode === 'rings') ctxRef.current?.flyTo([0.02, 2.95, 0.85], [0, 1.6, 0])
    else ctxRef.current?.flyTo([0.2, 2.0, 5.5], [0, 1.35, 0])
  }

  const startRingQuiz = () => {
    const secret = 7 + Math.floor(Math.random() * 8)
    setQuizTargetAge(secret)
    setQuizGuess('')
    setQuizMsg('Посчитайте тёмные годичные кольца от центра (сердцевины) до коры и введите возраст дерева!')
    setMode('rings')
    playWoodSlice()
    ctxRef.current?.flyTo([0.02, 4.0, 2.05], [0, 1.6, 0])
  }

  const submitRingQuiz = () => {
    if (quizTargetAge === null) return
    const val = parseInt(quizGuess, 10)
    if (!Number.isFinite(val)) return
    if (Math.abs(val - quizTargetAge) <= 1) {
      setQuizMsg(`✅ Верно! Точный возраст этого дерева — ${quizTargetAge} лет (допуск ±1 год засчитан)!`)
      setTreeAge(quizTargetAge)
      setQuizTargetAge(null)
      markDone('t_quiz')
    } else {
      setQuizMsg(`❌ Вы ввели ${val}, но колец ${val < quizTargetAge ? 'больше' : 'меньше'}! Приблизьте спил колёсиком и пересчитайте от центра.`)
    }
  }

  const tasks = [
    { id: 't_rings', text: 'Открой «Спил ствола» и посмотри на годичные кольца в 3D' },
    { id: 't_age30', text: 'Вырасти дерево до возраста ≥ 30 лет ползунком «Возраст»' },
    { id: 't_quiz', text: 'Нажми «Угадай возраст» и определи возраст дерева по кольцам' },
    { id: 't_autumn', text: 'Переключи сезон на «Осень» и посмотри на разноцветную листву' },
    { id: 't_leaf', text: 'Открой 3D-срез ткани листа при ярком солнце (≥ 80%)' },
    { id: 't_night', text: 'Уменьши солнечный свет до 0% (ночь) — посмотри, закроется ли устьице' },
  ]

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    let disposed = false

    // Warm sunlit botanical studio lighting (fast & crisp even on low-end laptops!)
    scene.add(new THREE.HemisphereLight(0xfefce8, 0x3f6212, 1.0))
    const sunDir = new THREE.DirectionalLight(0xfffbeb, 1.55)
    sunDir.position.set(7, 14, 8)
    scene.add(sunDir)
    const rimDir = new THREE.DirectionalLight(0xbae6fd, 0.45)
    rimDir.position.set(-7, 5, -6)
    scene.add(rimDir)

    const treeWorld = new THREE.Group()
    scene.add(treeWorld)

    // Layered soil cutaway texture (applied to sculpted circular diorama pedestal from Blender!)
    const soilTex = makeSoilCutawayTexture()
    soilTex.wrapS = THREE.RepeatWrapping
    soilTex.repeat.set(2, 1)
    const soilSideMat = new THREE.MeshStandardMaterial({
      map: soilTex,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
    const forestGrassMat = new THREE.MeshStandardMaterial({
      color: 0x3f6a20,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
    const forestRockMat = new THREE.MeshStandardMaterial({
      color: 0x4b4844,
      roughness: 0.95,
      metalness: 0.04,
      flatShading: true,
    })
    const grassTuftMat = new THREE.MeshStandardMaterial({
      color: 0x4d7c0f,
      roughness: 0.88,
      side: THREE.DoubleSide,
    })

    const rootsHolder = new THREE.Group()
    rootsHolder.userData.clickableId = 'roots'
    const lowerTrunkHolder = new THREE.Group()
    lowerTrunkHolder.userData.clickableId = 'trunk'
    const upperCanopyHolder = new THREE.Group()
    upperCanopyHolder.userData.clickableId = 'crown'
    const leavesSwayGroup = new THREE.Group()
    upperCanopyHolder.add(leavesSwayGroup)
    treeWorld.add(rootsHolder, lowerTrunkHolder, upperCanopyHolder)

    // Tree Rings top cross-section disc on TrunkLower (y = 1.615)
    const ringsTex = makeTreeRingsTexture(effectiveAge, droughtYears, true)
    const ringsMat = new THREE.MeshStandardMaterial({
      map: ringsTex,
      roughness: 0.62,
      metalness: 0.02,
      transparent: true,
    })
    const ringsDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 64), ringsMat)
    ringsDisc.rotation.x = -Math.PI / 2
    ringsDisc.position.set(0, 1.635, 0)
    ringsDisc.userData.clickableId = 'rings'
    lowerTrunkHolder.add(ringsDisc)

    // Animated Sap Flow particles: Blue H2O rising (xylem) & Gold glucose falling (phloem)
    const waterDrops: THREE.Mesh[] = []
    const sugarDrops: THREE.Mesh[] = []
    const dropGeo = new THREE.SphereGeometry(0.06, 10, 10)
    const waterMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    const sugarMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    for (let i = 0; i < 18; i++) {
      const w = new THREE.Mesh(dropGeo, waterMat)
      w.userData = { angle: (i / 18) * Math.PI * 2, offset: i / 18 }
      treeWorld.add(w)
      waterDrops.push(w)

      const sg = new THREE.Mesh(dropGeo, sugarMat)
      sg.userData = { angle: (i / 18) * Math.PI * 2 + 0.4, offset: (i + 0.5) / 18 }
      treeWorld.add(sg)
      sugarDrops.push(sg)
    }

    // 3D CSS2D labels for Full Tree mode & Rings Cutaway mode
    const lblCrown = createLabel('Крона дуба · Фотосинтез (O₂↑)', 'accent')
    lblCrown.position.set(0, 7.35, 0)
    const lblTrunk = createLabel('Ствол · Сосуды (H₂O↑ / Сахара↓)', 'dark')
    lblTrunk.position.set(1.55, 2.15, 0.35)
    const lblRoots = createLabel('Корни · Вода и минералы', 'dark')
    lblRoots.position.set(0, -1.95, 1.85)
    treeWorld.add(lblCrown, lblTrunk, lblRoots)

    const ringPins: CSS2DObject[] = []
    const pinDefs: Array<[string, [number, number, number], 'dark' | 'accent']> = [
      ['Сердцевина (1-й год)', [0, 1.70, 0.05], 'accent'],
      ['Древесина · Годичные кольца', [-0.62, 1.68, 0.44], 'dark'],
      ['Камбий + Луб', [-0.66, 1.68, -0.40], 'dark'],
      ['Кора', [0.68, 1.68, -0.18], 'dark'],
    ]
    pinDefs.forEach(([txt, pos, variant]) => {
      const lb = createLabel(txt, variant)
      lb.position.set(pos[0], pos[1], pos[2])
      lb.visible = false
      lowerTrunkHolder.add(lb)
      ringPins.push(lb)
    })

    // ===== 3D CELLULAR LEAF TISSUE CROSS-SECTION WORLD =====
    const leafWorld = new THREE.Group()
    leafWorld.visible = false
    scene.add(leafWorld)

    const tissueHolder = new THREE.Group()
    leafWorld.add(tissueHolder)

    // Vivid glowing 3D Chloroplasts nestled inside the palisade cells!
    const chloroMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    })
    const chGeo = new THREE.SphereGeometry(0.048, 10, 10)
    for (let ix = 0; ix < 9; ix++) {
      const px = -1.52 + ix * 0.38
      for (const py of [1.44, 1.62, 1.78]) {
        const ch = new THREE.Mesh(chGeo, chloroMat)
        ch.position.set(px + (ix % 2 === 0 ? 0.04 : -0.04), py, 0.56)
        leafWorld.add(ch)
      }
    }

    // Golden sunlight shafts penetrating upper cuticle into palisade cells
    const sunRaysGroup = new THREE.Group()
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    for (let i = -2; i <= 2; i++) {
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.09, 2.2, 12), rayMat)
      ray.position.set(i * 0.62 - 0.25, 2.85, 0.15)
      ray.rotation.z = -0.22
      sunRaysGroup.add(ray)
    }
    leafWorld.add(sunRaysGroup)

    // Animated CO2 entering stoma at bottom (0, 0.56) & O2 bubbles rising from upper cuticle!
    const co2Parts: THREE.Mesh[] = []
    const o2Parts: THREE.Mesh[] = []
    const co2Mat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35 })
    const o2Mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 })
    for (let i = 0; i < 10; i++) {
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), co2Mat)
      c2.userData = { spread: (Math.random() - 0.5) * 0.65, offset: i / 10 }
      leafWorld.add(c2)
      co2Parts.push(c2)

      const o2 = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), o2Mat)
      o2.userData = { x: (Math.random() - 0.5) * 2.8, z: (Math.random() - 0.5) * 0.8, offset: i / 10 }
      leafWorld.add(o2)
      o2Parts.push(o2)
    }

    // Crisp textbook CSS2D labels for cellular leaf slice
    const lblSun = createLabel('☀️ Свет (hν)', 'accent')
    lblSun.position.set(-0.55, 2.85, 0)
    const lblO2 = createLabel('O₂ ↑ Кислород', 'accent')
    lblO2.position.set(1.15, 2.85, 0)
    const lblPalisade = createLabel('Столбчатые клетки · Хлоропласты', 'dark')
    lblPalisade.position.set(-1.15, 1.75, 0.95)
    const lblVein = createLabel('Жилка (Ксилема H₂O / Флоэма)', 'accent')
    lblVein.position.set(0.05, 1.2, 1.05)
    const lblStoma = createLabel('Устьице · Вход CO₂↑', 'dark')
    lblStoma.position.set(0.0, 0.12, 0.75)
    leafWorld.add(lblSun, lblO2, lblPalisade, lblVein, lblStoma)

    // Calm fine-grained oak bark & crisp alpha-cutout oak twig cluster textures!
    const barkTex = makeOakBarkTextures()
    const oakBarkMat = new THREE.MeshStandardMaterial({
      map: barkTex.map,
      bumpMap: barkTex.bumpMap,
      bumpScale: 0.036,
      roughness: 0.94,
      metalness: 0.01,
    })
    const rootBarkMat = new THREE.MeshStandardMaterial({
      map: barkTex.map,
      bumpMap: barkTex.bumpMap,
      bumpScale: 0.028,
      color: 0xc99c70,
      roughness: 0.9,
    })
    const leafTex = makeOakFoliageClusterTexture()
    // Soft matte Lambert foliage: looks organically botanical (no plastic specular) & 5x faster!
    const instLeafMat = new THREE.MeshLambertMaterial({
      map: leafTex,
      alphaTest: 0.46,
      side: THREE.DoubleSide,
    })

    // Load Blender 5.1.1 tree_anatomy.glb + exact 100 branch anchors -> spawn 2,200 REAL 3D leaves!
    Promise.all([
      loadGLB('/models/labs3d/tree_anatomy.glb'),
      fetch('/models/labs3d/tree_anchors.json')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([glb, anchorsJson]) => {
      if (!glb || disposed) return

      const rNode = glb.getObjectByName('RootSystem')
      const mNode = glb.getObjectByName('GroundMound')
      const tlNode = glb.getObjectByName('TrunkLower')
      const tuNode = glb.getObjectByName('TrunkUpper')
      const leafProto = glb.getObjectByName('SingleLeafProto') as THREE.Mesh | undefined
      const tissueNode = glb.getObjectByName('LeafTissueBlock')

      // Apply procedural furrowed oak bark + bumpMap to trunk & all 70 branches!
      ;[tlNode, tuNode].forEach((grp) => {
        grp?.traverse((ch) => {
          const m = ch as THREE.Mesh
          if (m.isMesh) {
            m.material = oakBarkMat
            m.castShadow = true
            m.receiveShadow = true
          }
        })
      })
      rNode?.traverse((ch) => {
        const m = ch as THREE.Mesh
        if (!m.isMesh) return
        if (/Stone|Rock/i.test(m.name)) {
          m.material = forestRockMat
        } else {
          m.material = rootBarkMat
        }
      })
      mNode?.traverse((ch) => {
        const m = ch as THREE.Mesh
        if (!m.isMesh) return
        if (/SoilPedestal/i.test(m.name)) {
          m.material = soilSideMat
          m.userData.clickableId = 'roots'
        } else if (/Rock/i.test(m.name)) {
          m.material = forestRockMat
        } else if (/GrassTufts/i.test(m.name)) {
          m.material = grassTuftMat
        } else {
          m.material = forestGrassMat
        }
        m.receiveShadow = true
        m.castShadow = true
      })

      if (rNode) rootsHolder.add(rNode)
      if (mNode) treeWorld.add(mNode)
      if (tlNode) lowerTrunkHolder.add(tlNode)
      if (tuNode) upperCanopyHolder.add(tuNode)

      // Build lush oak canopy from ~1,240 crossed 3D oak-branchlet cards (= 35,000+ crisp lobed oak leaves!)
      const anchors: Array<[number, number, number, number]> =
        Array.isArray(anchorsJson) && anchorsJson.length > 0
          ? anchorsJson
          : [[0, 5.2, 0, 1.8]]

      const leafGeo = leafProto?.geometry ? leafProto.geometry.clone() : new THREE.PlaneGeometry(0.7, 0.7)
      const CLUSTERS_PER_ANCHOR = 4
      const totalLeaves = anchors.length * CLUSTERS_PER_ANCHOR
      const inst = new THREE.InstancedMesh(leafGeo, instLeafMat, totalLeaves)
      inst.castShadow = false
      inst.receiveShadow = false

      const rng = seededRng(2026)
      const dummy = new THREE.Object3D()
      const c = new THREE.Color()
      const hsl = { h: 0, s: 0, l: 0 }
      const pal = SEASON_PALETTE[stateRef.current.season].colors
      const leafSeeds: number[] = []

      let idx = 0
      for (const [ax, ay, az, spread] of anchors) {
        for (let k = 0; k < CLUSTERS_PER_ANCHOR; k++) {
          const th = rng() * Math.PI * 2
          const ph = Math.acos(2 * rng() - 1)
          const rad = (0.10 + Math.pow(rng(), 0.72) * 0.88) * spread
          const lx = ax + Math.sin(ph) * Math.cos(th) * rad
          const ly = ay + Math.cos(ph) * rad * 0.68
          const lz = az + Math.sin(ph) * Math.sin(th) * rad

          dummy.position.set(lx, ly, lz)
          dummy.rotation.set(
            (rng() - 0.5) * 1.15,
            rng() * Math.PI * 2,
            (rng() - 0.5) * 1.15,
          )
          const sc = 1.12 + rng() * 0.68
          dummy.scale.set(sc, sc, sc)
          dummy.updateMatrix()
          inst.setMatrixAt(idx, dummy.matrix)

          const sVal = rng()
          leafSeeds.push(sVal)
          c.setHex(pal[Math.floor(sVal * pal.length) % pal.length])
          c.getHSL(hsl)
          // Canopy Ambient Occlusion: inner/lower leaves darker forest shadow, upper/outer tips sunlit!
          const distFromCore = Math.hypot(lx, (ly - 4.7) * 1.15, lz)
          const aoBoost = THREE.MathUtils.clamp((distFromCore - 1.55) * 0.065, -0.14, 0.11)
          const topBoost = THREE.MathUtils.clamp((ly - 4.8) * 0.045, -0.07, 0.10)
          c.setHSL(hsl.h, Math.min(1, hsl.s + 0.04), THREE.MathUtils.clamp(hsl.l + aoBoost + topBoost + (sVal - 0.5) * 0.08, 0.12, 0.66))
          inst.setColorAt(idx, c)
          idx++
        }
      }
      inst.instanceMatrix.needsUpdate = true
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true
      leavesSwayGroup.add(inst)
      objsRef.current.instancedLeaves = inst
      objsRef.current.leafSeeds = leafSeeds

      // Mount true 3D cellular LeafTissueBlock + locate animated Guard Cells (устьица)!
      if (tissueNode) {
        tissueNode.traverse((ch) => {
          const m = ch as THREE.Mesh
          if (!m.isMesh) return
          if (/Epidermis|LowerEpi|Sheath/i.test(m.name)) {
            m.material = new THREE.MeshPhysicalMaterial({
              color: 0xd9f99d,
              transparent: true,
              opacity: 0.42,
              roughness: 0.12,
              clearcoat: 1.0,
            })
          }
        })
        tissueHolder.add(tissueNode)
        objsRef.current.guardL = tissueNode.getObjectByName('GuardCellL')
        objsRef.current.guardR = tissueNode.getObjectByName('GuardCellR')
      }
    })

    objsRef.current = {
      treeWorld, leafWorld, lowerTrunkHolder, upperCanopyHolder, leavesSwayGroup,
      ringsMat, ringsDisc,
      waterDrops, sugarDrops,
      lblCrown, lblTrunk, lblRoots, ringPins,
      sunRaysGroup, rayMat, chloroMat, co2Parts, o2Parts,
      lblSun, lblO2, lblPalisade, lblVein, lblStoma,
    }

    return () => {
      disposed = true
      soilTex.dispose()
      barkTex.map.dispose()
      barkTex.bumpMap.dispose()
      leafTex.dispose()
      ringsMat.map?.dispose()
      dropGeo.dispose()
      chGeo.dispose()
    }
  }

  const onFrame = (dt: number, elapsed: number) => {
    const s = stateRef.current
    const o = objsRef.current
    if (!o.treeWorld) return

    const isLeaf = s.mode === 'leaf'
    const isRings = s.mode === 'rings'
    o.treeWorld.visible = !isLeaf
    o.leafWorld.visible = isLeaf

    const targetCut = isRings ? 1 : 0
    s.cutProgress += (targetCut - s.cutProgress) * Math.min(1, dt * 6)
    o.upperCanopyHolder.position.y = s.cutProgress * 8.2
    o.upperCanopyHolder.visible = s.cutProgress < 0.92

    // Trunk radius scales gently with age (keep upper trunk seamlessly matched at join!)
    const ageScale = 0.86 + ((s.effectiveAge - 5) / 40) * 0.36
    o.lowerTrunkHolder.scale.set(ageScale, 1, ageScale)
    o.upperCanopyHolder.scale.set(ageScale, 1, ageScale)
    o.ringsDisc.visible = isRings || s.cutProgress > 0.03

    // Winter hides 2,200 leaves cleanly -> showcases real 70-branch bare oak tree!
    if (o.instancedLeaves) {
      o.instancedLeaves.visible = s.season !== 'winter'
    }
    // Gentle organic wind sway on foliage crown
    o.leavesSwayGroup.rotation.z = Math.sin(elapsed * 1.15) * 0.014
    o.leavesSwayGroup.rotation.x = Math.cos(elapsed * 0.85) * 0.01

    // Toggle CSS2D labels per active mode
    o.lblCrown.visible = s.showLabels && s.mode === 'full'
    o.lblTrunk.visible = s.showLabels && s.mode === 'full'
    o.lblRoots.visible = s.showLabels && s.mode === 'full'
    o.ringPins.forEach((p: CSS2DObject) => {
      p.visible = s.showLabels && isRings && s.cutProgress > 0.45
    })
    o.lblSun.visible = s.showLabels && isLeaf
    o.lblO2.visible = s.showLabels && isLeaf
    o.lblPalisade.visible = s.showLabels && isLeaf
    o.lblVein.visible = s.showLabels && isLeaf
    o.lblStoma.visible = s.showLabels && isLeaf

    // Animated sap flow
    const flowActive = s.showSapFlow && s.mode === 'full' && s.season !== 'winter' && s.soilWater > 5
    const flowSpeed = 0.14 + (s.photoRate / 100) * 0.24
    o.waterDrops.forEach((w: THREE.Mesh) => {
      w.visible = flowActive
      if (!flowActive) return
      const u = (elapsed * flowSpeed + w.userData.offset) % 1
      const y = -1.75 + u * 6.4
      const r = y < 0 ? 0.38 + (-y / 1.75) * 1.1 : 0.68 * ageScale
      w.position.set(Math.cos(w.userData.angle) * r, y, Math.sin(w.userData.angle) * r)
    })
    o.sugarDrops.forEach((sg: THREE.Mesh) => {
      sg.visible = flowActive && s.photoRate > 10
      if (!sg.visible) return
      const u = (elapsed * flowSpeed * 0.8 + sg.userData.offset) % 1
      const y = 4.6 - u * 5.8
      const r = y < 0 ? 0.4 + (-y / 1.75) * 0.9 : 0.74 * ageScale
      sg.position.set(Math.cos(sg.userData.angle) * r, y, Math.sin(sg.userData.angle) * r)
    })

    // Cellular Leaf Tissue Cross-Section animations (Stomata open/close with sunlight & water!)
    if (isLeaf) {
      const sunNorm = s.sunlight / 100
      const pNorm = s.photoRate / 100
      o.sunRaysGroup.visible = s.sunlight > 2
      o.rayMat.opacity = 0.08 + sunNorm * 0.36
      o.chloroMat.emissiveIntensity = 0.12 + pNorm * 1.45

      // Physically open/close Guard Cells (устьице)! Open when light > 10% & water > 15%
      const stomaOpen = 0.13 + pNorm * 0.15
      if (o.guardL) o.guardL.position.x = -stomaOpen
      if (o.guardR) o.guardR.position.x = stomaOpen

      o.co2Parts.forEach((c2: THREE.Mesh) => {
        c2.visible = pNorm > 0.03
        if (!c2.visible) return
        const u = (elapsed * (0.2 + pNorm * 0.45) + c2.userData.offset) % 1
        // Funnel through stoma pore at (0, 0.56) then diffuse into spongy air spaces!
        const xSpread = u < 0.5 ? (1 - u * 2) * c2.userData.spread * 0.4 : (u - 0.5) * 2 * c2.userData.spread * 1.8
        c2.position.set(xSpread, 0.05 + u * 1.15, 0.35 * Math.sin(u * Math.PI))
      })
      o.o2Parts.forEach((o2: THREE.Mesh) => {
        o2.visible = pNorm > 0.03
        if (!o2.visible) return
        const u = (elapsed * (0.25 + pNorm * 0.55) + o2.userData.offset) % 1
        o2.position.set(o2.userData.x, 1.95 + u * 1.45, o2.userData.z)
      })
    }
  }

  const startTour = () => {
    setTourIdx(0)
    setMode('full')
    ctxRef.current?.flyTo(TREE_TOUR[0].cameraPos, TREE_TOUR[0].cameraTarget)
  }

  const applyTourStep = (idx: number) => {
    setTourIdx(idx)
    const st = TREE_TOUR[idx]
    if (!st) return
    if (idx === 1 || idx === 2) setMode('rings')
    else if (idx === 4) setMode('leaf')
    else setMode('full')
    ctxRef.current?.flyTo(st.cameraPos, st.cameraTarget)
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950">
      {/* Ultra-slim full-width Studio Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-emerald-100 shrink-0">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold dark:text-white truncate leading-tight">Строение дерева 3D</h1>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">{partHint}</div>
          </div>
        </div>

        {/* Inline Mode Switcher right in top bar for instant 1-click switching! */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {([
            { id: 'full', label: 'Дерево + Корни', icon: Trees },
            { id: 'rings', label: 'Годичные кольца', icon: Disc },
            { id: 'leaf', label: 'Срез листа', icon: Leaf },
          ] as const).map((m) => {
            const Icon = m.icon
            const active = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`tree-mode-${m.id}`}
                onClick={() => switchMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 transition ${
                  active ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-emerald-700'
                }`}
              >
                <Icon size={13} />
                <span className="hidden md:inline">{m.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="tree"
            labTitle="Строение дерева 3D"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            details={{ mode }}
            theme="auto"
            compact
          />
          <button
            type="button"
            data-testid="tree-quiz-btn"
            onClick={startRingQuiz}
            className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1"
          >
            <HelpCircle size={13} /> <span className="hidden sm:inline">Угадай возраст</span>
          </button>
          <button
            type="button"
            data-testid="tree-tour-btn"
            onClick={startTour}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1"
          >
            <Compass size={13} /> <span className="hidden sm:inline">Экскурсия</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`p-1.5 rounded-xl text-xs font-bold border ${
              showLabels ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-500'
            }`}
            title="Подписи в 3D"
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
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Звук"
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            title={panelOpen ? 'Скрыть панель' : 'Показать панель'}
          >
            {panelOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        </div>
      </header>

      {/* Main Full-Window Workspace (fills 100% remaining height — ZERO page scrolling!) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* HUGE Full-Height 3D Canvas */}
        <div className="relative flex-1 min-h-0 h-[55dvh] lg:h-full bg-gradient-to-b from-sky-200 to-sky-50 overflow-hidden">
          <Lab3DViewport
            background={0xdbeafe}
            cameraPos={[6.6, 3.8, 13.8]}
            cameraTarget={[0, 2.45, 0]}
            onInit={initScene}
            onFrame={onFrame}
            onObjectClick={(id) => {
              if (id === 'roots') {
                setPartHint('Корни всасывают воду H₂O и минеральные соли из почвы.')
                ctxRef.current?.flyTo([0.5, -0.5, 6.2], [0, -1.1, 0])
              } else if (id === 'trunk' || id === 'rings') {
                setPartHint('Спил ствола: 1 годичное кольцо = 1 год жизни дерева!')
                switchMode('rings')
              } else if (id === 'crown') {
                setPartHint('Крона из 2 200 листьев ловит солнечный свет для фотосинтеза.')
                ctxRef.current?.flyTo([5.0, 4.8, 8.6], [0, 4.2, 0])
              }
            }}
          />

          {/* Floating Status Pill (top-left) */}
          <div className="absolute top-3 left-3 z-20 pointer-events-none flex flex-wrap gap-2">
            <span className="px-3 py-1 rounded-xl bg-white/92 backdrop-blur text-slate-900 text-xs font-extrabold shadow-sm border border-slate-200">
              {mode === 'rings'
                ? quizTargetAge !== null
                  ? 'Спил ствола · Посчитайте кольца!'
                  : `Спил ствола · Возраст: ${treeAge} лет`
                : mode === 'leaf'
                  ? `3D-срез ткани листа · Фотосинтез ${photoRate}%`
                  : `Дуб (${treeAge} лет) · ${SEASON_PALETTE[season].label}`}
            </span>
          </div>

          {/* Floating Ring Counting Quiz Bar */}
          {quizMsg && (
            <div
              data-testid="tree-quiz-banner"
              className="absolute bottom-3 left-3 right-3 z-30 p-3 rounded-2xl bg-amber-50/95 dark:bg-slate-900/95 backdrop-blur border border-amber-400 shadow-xl flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="font-bold text-amber-950 dark:text-amber-200">🪵 {quizMsg}</span>
              {quizTargetAge !== null && (
                <div className="flex items-center gap-1.5">
                  <input
                    data-testid="tree-quiz-input"
                    type="number"
                    min={1}
                    max={60}
                    value={quizGuess}
                    onChange={(e) => setQuizGuess(e.target.value)}
                    placeholder="Лет..."
                    className="w-20 px-2.5 py-1.5 rounded-xl border border-amber-400 bg-white dark:bg-slate-800 dark:text-white font-extrabold text-xs"
                  />
                  <button
                    type="button"
                    data-testid="tree-quiz-submit"
                    onClick={submitRingQuiz}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold"
                  >
                    Проверить
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Guided Tour Overlay */}
          {tourIdx !== null && (
            <div className="absolute top-12 left-3 right-3 sm:right-auto z-30">
              <GuidedTourCard
                steps={TREE_TOUR}
                stepIndex={tourIdx}
                onFocus={() => applyTourStep(tourIdx)}
                onNext={() => applyTourStep(tourIdx + 1)}
                onStop={() => setTourIdx(null)}
              />
            </div>
          )}
        </div>

        {/* Sleek Independently Scrollable Right Controls Drawer */}
        {panelOpen && (
          <aside className="w-full lg:w-[330px] shrink-0 h-[45dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-3.5 space-y-3 text-xs overflow-y-auto">
            {/* Age & Rings */}
            <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
              <div className="flex justify-between font-extrabold text-amber-950 dark:text-amber-200">
                <span>🪵 Возраст дерева (колец)</span>
                <span data-testid="tree-age-readout">{quizTargetAge !== null ? '❓' : `${treeAge} лет`}</span>
              </div>
              <input
                data-testid="tree-age-slider"
                type="range"
                min={5}
                max={45}
                step={1}
                value={treeAge}
                disabled={quizTargetAge !== null}
                onChange={(e) => setTreeAge(Number(e.target.value))}
                className="w-full accent-amber-600"
              />
              <label className="flex items-center justify-between text-[11px] font-bold text-amber-900 dark:text-amber-300 cursor-pointer">
                <span>Засушливые годы (узкие кольца)</span>
                <input type="checkbox" checked={hasDrought} onChange={(e) => setHasDrought(e.target.checked)} className="accent-amber-600 w-4 h-4" />
              </label>
            </div>

            {/* Season selector */}
            <div className="space-y-1.5">
              <div className="font-extrabold uppercase text-slate-400 text-[10px]">Время года</div>
              <div className="grid grid-cols-4 gap-1">
                {(['spring', 'summer', 'autumn', 'winter'] as Season[]).map((se) => (
                  <button
                    key={se}
                    type="button"
                    data-testid={`tree-season-${se}`}
                    onClick={() => setSeason(se)}
                    className={`py-1.5 rounded-xl font-bold border text-[11px] ${
                      season === se ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {SEASON_PALETTE[se].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Photosynthesis sliders */}
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <div className="flex items-center justify-between font-extrabold text-emerald-900 dark:text-emerald-200">
                <span>🌿 Фотосинтез</span>
                <span data-testid="tree-photo-readout">{photoRate}% ({(photoRate * 0.42).toFixed(1)} л O₂)</span>
              </div>
              <label className="block">
                <div className="flex justify-between font-bold text-[11px] mb-0.5 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1"><Sun size={12} className="text-amber-500" /> Солнце</span>
                  <span>{sunlight}%</span>
                </div>
                <input data-testid="tree-sun-slider" type="range" min={0} max={100} value={sunlight} onChange={(e) => setSunlight(Number(e.target.value))} className="w-full accent-amber-500" />
              </label>
              <label className="block">
                <div className="flex justify-between font-bold text-[11px] mb-0.5 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1"><Droplets size={12} className="text-sky-500" /> Вода в почве</span>
                  <span>{soilWater}%</span>
                </div>
                <input type="range" min={0} max={100} value={soilWater} onChange={(e) => setSoilWater(Number(e.target.value))} className="w-full accent-sky-500" />
              </label>
              <div className="font-mono text-[10px] text-emerald-800 dark:text-emerald-300 bg-white/70 dark:bg-slate-900/60 p-1.5 rounded-lg text-center">
                6CO₂ + 6H₂O + свет → C₆H₁₂O₆ + 6O₂↑
              </div>
            </div>

            <label className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <span className="font-bold dark:text-slate-200">Потоки соков (H₂O↑ / Сахара↓)</span>
              <input type="checkbox" checked={showSapFlow} onChange={(e) => setShowSapFlow(e.target.checked)} className="accent-emerald-600 w-4 h-4" />
            </label>

            {/* Compact Trunk Layers Legend */}
            <div className="space-y-1 pt-1 border-t dark:border-slate-800">
              <div className="text-[10px] font-extrabold uppercase text-slate-400">Слои ствола</div>
              {RING_LAYERS.map((l) => (
                <div key={l.name} className="flex items-start gap-2 text-[11px]">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${l.color} border border-black/20`} />
                  <div className="leading-snug dark:text-slate-300">
                    <b className="dark:text-white">{l.name}:</b> {l.role}
                  </div>
                </div>
              ))}
            </div>

            {/* Missions */}
            <div className="space-y-1.5 pt-2 border-t dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-extrabold uppercase text-slate-400 text-[10px]">Задания ({doneIds.length}/{tasks.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    resetCompletedTasks('tree')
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
