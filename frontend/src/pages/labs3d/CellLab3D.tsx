import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  ArrowLeft, Bug, CheckCircle2, Compass, Dna, Droplets, Flame, Leaf,
  PanelRightClose, PanelRightOpen, Tag, Volume2, VolumeX,
} from 'lucide-react'
import { Lab3DContext, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { GuidedTourCard, TourStep } from './components/GuidedTourCard'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { LabLMSBar } from './components/LabLMSBar'
import { makeGlowSpriteTexture } from './components/labTextures'
import { isLabMuted, playBulbClick, playLiquidPour, playTaskSuccess, setLabMuted } from './components/labAudio'

type CellKind = 'animal' | 'plant' | 'bacteria'
type OsmosisMode = 'fresh' | 'iso' | 'salty'

const ORGANELLES: Record<string, { title: string; role: string; where: string }> = {
  nucleus: {
    title: 'Ядро и ДНК',
    role: '«Центр управления» эукариотической клетки: хранит наследственную информацию (ДНК) и руководит синтезом белков и делением.',
    where: 'Животная и растительная клетки (у бактерий ядра НЕТ!)',
  },
  mito: {
    title: 'Митохондрия (Энергостанция)',
    role: 'Окисляет глюкозу кислородом и синтезирует молекулы АТФ — универсальное топливо клетки. Внутри видны складки-кристы.',
    where: 'Животная и растительная клетки',
  },
  chloro: {
    title: 'Хлоропласт (Фотосинтез)',
    role: 'Содержит стопки тилакоидов (граны) с зелёным хлорофиллом — превращает солнечный свет, CO₂ и воду в глюкозу и O₂.',
    where: 'Только в растительной клетке',
  },
  vacuole: {
    title: 'Центральная вакуоль',
    role: 'Огромный резервуар клеточного сока (воды). Создаёт внутреннее давление (тургор) — в солёной воде сжимается (плазмолиз!).',
    where: 'Крупная — в растительной клетке',
  },
  golgi: {
    title: 'Аппарат Гольджи',
    role: '«Почтовый центр» клетки: сортирует, упаковывает белки и липиды в пузырьки-везикулы и отправляет к месту назначения.',
    where: 'Животная и растительная клетки',
  },
  er: {
    title: 'Эндоплазматическая сеть (ЭПС)',
    role: 'Сеть мембранных каналов вокруг ядра: на шероховатой ЭПС рибосомы собирают белки, а гладкая ЭПС синтезирует липиды.',
    where: 'Животная и растительная клетки',
  },
  nucleoid: {
    title: 'Нуклеоид и жгутик (Прокариот)',
    role: 'У бактерий нет ядра — кольцевая ДНК плавает прямо в цитоплазме. Вращающийся жгутик работает как пропеллер для движения!',
    where: 'Только у бактерий (прокариот)',
  },
}

const CELL_TOUR: TourStep[] = [
  {
    title: 'Ядро — командный центр клетки',
    subtitle: 'Двойная мембрана + ядрышко + ДНК',
    description: 'Внутри ядра хранится спираль ДНК — главная инструкция организма. Через ядерные поры команды выходят в цитоплазму к рибосомам.',
    facts: [{ label: 'Тип клетки', value: 'Эукариоты' }, { label: 'Внутри', value: 'ДНК и ядрышко' }],
    cameraPos: [-0.2, 0.9, 4.2],
    cameraTarget: [-0.15, 0.2, 0],
  },
  {
    title: 'Митохондрии — электростанции АТФ',
    subtitle: 'Внутренние складки (кристы)',
    description: 'Внутри митохондрий идёт клеточное дыхание: энергия глюкозы превращается в молекулы АТФ (золотые искры!). Чем активнее клетка, тем больше митохондрий.',
    facts: [{ label: 'Энергия', value: 'Синтез АТФ' }, { label: 'Складки', value: 'Кристы' }],
    cameraPos: [1.8, 0.6, 3.8],
    cameraTarget: [1.1, -0.1, 0.2],
  },
  {
    title: 'Растительная клетка: стенка, хлоропласты и вакуоль',
    subtitle: '3 главных отличия от животной клетки',
    description: 'Жёсткая шестиугольная стенка из целлюлозы держит форму, зелёные хлоропласты проводят фотосинтез, а огромная синяя вакуоль запасает воду!',
    facts: [{ label: 'Стенка', value: 'Целлюлоза' }, { label: 'Запас воды', value: 'Вакуоль' }],
    cameraPos: [0.5, 1.4, 6.2],
    cameraTarget: [0, 0, 0],
  },
  {
    title: 'Осмос и Плазмолиз в действии',
    subtitle: 'Что будет в солёной воде (5%)?',
    description: 'Вода всегда движется туда, где выше концентрация соли! В солёной воде вода выходит из вакуоли, и мембрана отстаёт от клеточной стенки — это плазмолиз.',
    facts: [{ label: 'Пресная 0%', value: 'Тургор (набухает)' }, { label: 'Солёная 5%', value: 'Плазмолиз (сжатие)' }],
    cameraPos: [0.2, 1.1, 6.0],
    cameraTarget: [0, 0, 0],
  },
  {
    title: 'Бактерия (Прокариот)',
    subtitle: 'Без ядра, но с жгутиком!',
    description: 'Древнейшие организмы на Земле: их кольцевая ДНК (нуклеоид) лежит свободно без оболочки, а быстрый жгутик вращается как мотор.',
    facts: [{ label: 'Ядро', value: 'Отсутствует' }, { label: 'Движение', value: 'Жгутик' }],
    cameraPos: [0.8, 1.3, 6.2],
    cameraTarget: [0.4, 0, 0],
  },
]

function buildDnaHelix(): THREE.Group {
  const g = new THREE.Group()
  const strand1: THREE.Vector3[] = []
  const strand2: THREE.Vector3[] = []
  for (let i = 0; i <= 28; i++) {
    const t = i / 28
    const a = t * Math.PI * 4
    const y = (t - 0.5) * 0.95
    strand1.push(new THREE.Vector3(Math.cos(a) * 0.14, y, Math.sin(a) * 0.14))
    strand2.push(new THREE.Vector3(Math.cos(a + Math.PI) * 0.14, y, Math.sin(a + Math.PI) * 0.14))
  }
  const m1 = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 })
  const m2 = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xdb2777, emissiveIntensity: 0.45 })
  g.add(
    new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strand1), 40, 0.024, 6, false), m1),
    new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strand2), 40, 0.024, 6, false), m2),
  )
  const rungMat = new THREE.MeshBasicMaterial({ color: 0xfef08a })
  for (let i = 2; i < 27; i += 3) {
    const mid = strand1[i].clone().add(strand2[i]).multiplyScalar(0.5)
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 6), rungMat)
    bar.position.copy(mid)
    bar.lookAt(strand1[i])
    bar.rotateX(Math.PI / 2)
    g.add(bar)
  }
  return g
}

export default function CellLab3D() {
  const [cellKind, setCellKind] = useState<CellKind>('animal')
  const [osmosis, setOsmosis] = useState<OsmosisMode>('iso')
  const [atpLevel, setAtpLevel] = useState(75)
  const [selectedOrg, setSelectedOrg] = useState('nucleus')
  const [showLabels, setShowLabels] = useState(true)
  const [panelOpen, setPanelOpen] = useState(true)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [tourIdx, setTourIdx] = useState<number | null>(null)
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('cell'))

  const ctxRef = useRef<Lab3DContext | null>(null)
  const objsRef = useRef<any>({})

  const stateRef = useRef({ cellKind, osmosis, atpLevel, showLabels, cellScale: 1.0, vacScale: 1.0 })
  useEffect(() => {
    stateRef.current = { ...stateRef.current, cellKind, osmosis, atpLevel, showLabels }
  }, [cellKind, osmosis, atpLevel, showLabels])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('cell', next)
      playTaskSuccess()
      return next
    })
  }

  useEffect(() => {
    if (cellKind === 'plant') markDone('cl_plant')
    if (cellKind === 'bacteria') markDone('cl_bact')
    if (osmosis === 'salty') markDone('cl_salty')
    if (osmosis === 'fresh') markDone('cl_fresh')
    if (atpLevel >= 95) markDone('cl_atp')
  }, [cellKind, osmosis, atpLevel])

  const tasks = [
    { id: 'cl_plant', text: 'Переключи на «Растительную клетку» и найди хлоропласты + вакуоль' },
    { id: 'cl_salty', text: 'Помести клетку в «Солёную воду (5%)» и наблюдай сжатие (плазмолиз)' },
    { id: 'cl_fresh', text: 'Верни «Пресную воду (0%)» — посмотри на набухание (тургор)' },
    { id: 'cl_bact', text: 'Открой «Бактерию» и сравни нуклеоид без ядра с эукариотами' },
    { id: 'cl_atp', text: 'Ускорь клеточное дыхание (АТФ ≥ 95%) в митохондриях' },
  ]

  const switchCell = (kind: CellKind) => {
    playBulbClick(true)
    setCellKind(kind)
    if (kind === 'bacteria') {
      setSelectedOrg('nucleoid')
      ctxRef.current?.flyTo([0.85, 1.1, 7.4], [0.65, 0, 0])
    } else if (kind === 'plant') {
      setSelectedOrg('chloro')
      ctxRef.current?.flyTo([0.35, 1.15, 6.8], [0, 0, 0])
    } else {
      setSelectedOrg('nucleus')
      ctxRef.current?.flyTo([0.4, 1.2, 6.1], [0, 0, 0])
    }
  }

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    let disposed = false

    scene.add(new THREE.HemisphereLight(0xfef2f2, 0x1e293b, 0.85))
    const key = new THREE.DirectionalLight(0xffffff, 1.45)
    key.position.set(5, 8, 9)
    scene.add(key)
    const backGlow = new THREE.PointLight(0x38bdf8, 1.4, 14)
    backGlow.position.set(-4, -3, 3)
    scene.add(backGlow)

    // 3 Cell World Groups
    const animalGroup = new THREE.Group()
    const plantGroup = new THREE.Group()
    plantGroup.visible = false
    const bactGroup = new THREE.Group()
    bactGroup.visible = false
    scene.add(animalGroup, plantGroup, bactGroup)

    // Inner deformable plasma membrane containers (shrink in salty water!)
    const animalInner = new THREE.Group()
    animalGroup.add(animalInner)
    const plantInner = new THREE.Group()
    plantGroup.add(plantInner)
    const bactInner = new THREE.Group()
    bactGroup.add(bactInner)

    // Floating DNA helix inside Animal & Plant nucleus
    const dnaAnimal = buildDnaHelix()
    dnaAnimal.position.set(-0.15, 0.25, 0.25)
    dnaAnimal.scale.setScalar(0.65)
    animalInner.add(dnaAnimal)

    // Ribosomes & lysosomes in animal cell
    const riboGeo = new THREE.SphereGeometry(0.055, 10, 10)
    const riboMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.3 })
    for (let i = 0; i < 20; i++) {
      const a = i * 1.15
      const r = 0.95 + (i % 4) * 0.28
      const rb = new THREE.Mesh(riboGeo, riboMat)
      rb.position.set(Math.cos(a) * r, Math.sin(a * 1.3) * 1.2, -0.3 + (i % 3) * 0.22)
      animalInner.add(rb)
    }

    // Bacteria Nucleoid tangled DNA knot + 2 circular plasmids
    const nucleoid = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.55, 0.065, 96, 10, 3, 5),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, roughness: 0.25 }),
    )
    nucleoid.scale.set(1.55, 0.65, 0.65)
    nucleoid.position.set(-0.15, 0, 0.1)
    nucleoid.userData.clickableId = 'nucleoid'
    bactInner.add(nucleoid)
    for (const [px, py] of [
      [-1.35, 0.35],
      [1.25, -0.35],
    ]) {
      const pl = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.028, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xdb2777, emissiveIntensity: 0.5 }),
      )
      pl.position.set(px, py, 0.22)
      bactInner.add(pl)
    }

    // ATP golden sparks emanating from mitochondria!
    const atpSparks: THREE.Mesh[] = []
    const atpGeo = new THREE.SphereGeometry(0.052, 8, 8)
    const atpMat = new THREE.MeshBasicMaterial({ color: 0xfef08a })
    const mitoOrigins = [
      new THREE.Vector3(1.25, 0.55, 0.35),
      new THREE.Vector3(-1.35, -0.65, 0.35),
      new THREE.Vector3(0.45, -1.35, 0.3),
    ]
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Mesh(atpGeo, atpMat)
      sp.userData = {
        origin: mitoOrigins[i % mitoOrigins.length],
        dir: new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.6),
        offset: i / 18,
      }
      scene.add(sp)
      atpSparks.push(sp)
    }

    // Osmosis H2O molecules streaming IN (fresh) or OUT (salty) across membrane!
    const h2oParts: THREE.Mesh[] = []
    const h2oGeo = new THREE.SphereGeometry(0.072, 10, 10)
    const h2oMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      const hm = new THREE.Mesh(h2oGeo, h2oMat)
      hm.userData = { dir: new THREE.Vector3(Math.cos(a), Math.sin(a), 0.25), offset: i / 18 }
      scene.add(hm)
      h2oParts.push(hm)
    }

    // Soft glowing ATP aura sprites
    const glowTex = makeGlowSpriteTexture('#ffffff', '#fbbf24', 'rgba(245,158,11,0)')

    // CSS2D labels per cell kind
    const animalLabels: CSS2DObject[] = []
    const plantLabels: CSS2DObject[] = []
    const bactLabels: CSS2DObject[] = []
    const addLbl = (arr: CSS2DObject[], parent: THREE.Object3D, txt: string, pos: [number, number, number], variant: 'dark' | 'accent' = 'dark') => {
      const lb = createLabel(txt, variant)
      lb.position.set(pos[0], pos[1], pos[2])
      parent.add(lb)
      arr.push(lb)
    }
    addLbl(animalLabels, animalInner, 'Ядро + ДНК', [-0.15, 1.15, 0.3], 'accent')
    addLbl(animalLabels, animalInner, 'Митохондрия (АТФ ⚡)', [1.35, 0.95, 0.45], 'dark')
    addLbl(animalLabels, animalInner, 'Аппарат Гольджи', [1.1, -0.95, 0.45], 'dark')
    addLbl(animalLabels, animalInner, 'ЭПС', [-1.25, 0.95, 0.35], 'dark')

    addLbl(plantLabels, plantGroup, 'Клеточная стенка (целлюлоза)', [0, 2.38, 0.2], 'accent')
    addLbl(plantLabels, plantInner, 'Вакуоль (вода / тургор)', [0.75, -0.15, 1.05], 'accent')
    addLbl(plantLabels, plantInner, 'Хлоропласт (фотосинтез)', [-1.25, -1.1, 0.55], 'dark')
    addLbl(plantLabels, plantInner, 'Ядро', [-1.05, 1.2, 0.35], 'dark')

    addLbl(bactLabels, bactInner, 'Нуклеоид (ДНК без ядра!)', [-0.2, 1.05, 0.3], 'accent')
    addLbl(bactLabels, bactInner, 'Плазмиды', [-1.4, -0.75, 0.35], 'dark')
    addLbl(bactLabels, bactGroup, 'Жгутик (пропеллер)', [3.1, 0.55, 0.15], 'accent')

    let vacuoleNode: THREE.Object3D | null = null
    let flagellumNode: THREE.Object3D | null = null

    // Load Blender 5.1.1 cell_organelles.glb!
    loadGLB('/models/labs3d/cell_organelles.glb').then((glb) => {
      if (!glb || disposed) return

      const makeGlassCell = (hex: number, op: number) =>
        new THREE.MeshPhysicalMaterial({
          color: hex,
          transparent: true,
          opacity: op,
          roughness: 0.14,
          clearcoat: 1.0,
          side: THREE.DoubleSide,
        })

      const aShell = glb.getObjectByName('AnimalShell')
      const pWall = glb.getObjectByName('PlantWall')
      const nuc = glb.getObjectByName('NucleusUnit')
      const mito = glb.getObjectByName('MitochondrionProto')
      const chloro = glb.getObjectByName('ChloroplastProto')
      const er = glb.getObjectByName('ERUnit')
      const golgi = glb.getObjectByName('GolgiUnit')
      const vac = glb.getObjectByName('VacuoleSac')
      const bact = glb.getObjectByName('BacteriaBody')
      const flag = glb.getObjectByName('BacteriaFlagellum')

      const tagClick = (obj: THREE.Object3D, id: string) => {
        obj.userData.clickableId = id
        obj.traverse((ch) => (ch.userData.clickableId = id))
      }

      // --- Populate ANIMAL CELL ---
      if (aShell) {
        aShell.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).material = makeGlassCell(0xfda4af, 0.42)
        })
        animalInner.add(aShell)
      }
      if (nuc) {
        const nA = nuc.clone(true)
        nA.position.set(-0.15, 0.2, 0.05)
        tagClick(nA, 'nucleus')
        animalInner.add(nA)
      }
      if (er) {
        const erA = er.clone(true)
        erA.position.set(-0.15, 0.2, 0.05)
        tagClick(erA, 'er')
        animalInner.add(erA)
      }
      if (golgi) {
        const gA = golgi.clone(true)
        gA.position.set(1.05, -0.75, 0.32)
        gA.rotation.set(0.3, -0.4, 0.4)
        tagClick(gA, 'golgi')
        animalInner.add(gA)
      }
      if (mito) {
        const mCoords: Array<[number, number, number, number]> = [
          [1.25, 0.55, 0.35, 0.4],
          [-1.35, -0.65, 0.35, -0.7],
          [0.35, -1.35, 0.3, 0.15],
        ]
        mCoords.forEach(([mx, my, mz, rz]) => {
          const mc = mito.clone(true)
          mc.position.set(mx, my, mz)
          mc.rotation.set(0.25, -0.2, rz)
          tagClick(mc, 'mito')
          animalInner.add(mc)
        })
      }

      // --- Populate PLANT CELL ---
      if (pWall) {
        pWall.traverse((ch) => {
          const m = ch as THREE.Mesh
          if (!m.isMesh) return
          m.material = new THREE.MeshStandardMaterial({
            color: 0x15803d,
            roughness: 0.6,
            metalness: 0.05,
            side: THREE.DoubleSide,
          })
        })
        plantGroup.add(pWall)
      }
      if (aShell) {
        // Inner plasma membrane inside rigid hexagonal cell wall (pulls away during plasmolysis!)
        const pMem = aShell.clone(true)
        pMem.scale.setScalar(0.84)
        pMem.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).material = makeGlassCell(0xa3e635, 0.24)
        })
        plantInner.add(pMem)
      }
      if (vac) {
        vac.position.set(0.52, -0.1, 0.15)
        vac.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).material = makeGlassCell(0x38bdf8, 0.58)
        })
        tagClick(vac, 'vacuole')
        plantInner.add(vac)
        vacuoleNode = vac
        objsRef.current.vacuoleNode = vac
      }
      if (nuc) {
        const nP = nuc.clone(true)
        nP.position.set(-0.98, 0.65, 0.18)
        nP.scale.setScalar(0.78)
        tagClick(nP, 'nucleus')
        plantInner.add(nP)
      }
      if (chloro) {
        const cCoords: Array<[number, number, number, number]> = [
          [-1.25, -0.85, 0.42, 0.5],
          [-0.45, -1.42, 0.35, -0.2],
          [0.95, 1.25, 0.35, -0.5],
          [-0.25, 1.48, 0.32, 0.25],
          [1.42, -1.05, 0.32, 0.85],
        ]
        cCoords.forEach(([cx, cy, cz, rz]) => {
          const cc = chloro.clone(true)
          cc.position.set(cx, cy, cz)
          cc.rotation.set(0.2, -0.2, rz)
          tagClick(cc, 'chloro')
          plantInner.add(cc)
        })
      }
      if (mito) {
        const mp = mito.clone(true)
        mp.position.set(-1.35, -0.1, 0.35)
        mp.scale.setScalar(0.75)
        tagClick(mp, 'mito')
        plantInner.add(mp)
      }

      // --- Populate BACTERIA (PROKARYOTE) ---
      if (bact) {
        bact.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).material = makeGlassCell(0xf59e0b, 0.48)
        })
        tagClick(bact, 'nucleoid')
        bactInner.add(bact)
      }
      if (flag) {
        tagClick(flag, 'nucleoid')
        bactGroup.add(flag)
        flagellumNode = flag
        objsRef.current.flagellumNode = flag
      }
    })

    objsRef.current = {
      animalGroup, plantGroup, bactGroup, animalInner, plantInner, bactInner,
      dnaAnimal, nucleoid, atpSparks, h2oParts,
      animalLabels, plantLabels, bactLabels, vacuoleNode, flagellumNode,
    }

    return () => {
      disposed = true
      riboGeo.dispose()
      atpGeo.dispose()
      h2oGeo.dispose()
      glowTex.dispose()
    }
  }

  const onFrame = (dt: number, elapsed: number) => {
    const s = stateRef.current
    const o = objsRef.current
    if (!o.animalGroup) return

    o.animalGroup.visible = s.cellKind === 'animal'
    o.plantGroup.visible = s.cellKind === 'plant'
    o.bactGroup.visible = s.cellKind === 'bacteria'

    // Toggle CSS2D labels per active cell type
    o.animalLabels.forEach((l: CSS2DObject) => (l.visible = s.showLabels && s.cellKind === 'animal'))
    o.plantLabels.forEach((l: CSS2DObject) => (l.visible = s.showLabels && s.cellKind === 'plant'))
    o.bactLabels.forEach((l: CSS2DObject) => (l.visible = s.showLabels && s.cellKind === 'bacteria'))

    // Rotate DNA helix & spinning bacterial flagellum!
    o.dnaAnimal.rotation.y += dt * 1.1
    o.nucleoid.rotation.x = Math.sin(elapsed * 0.7) * 0.15
    if (o.flagellumNode) {
      o.flagellumNode.rotation.x += dt * 6.5
    }

    // Live Osmosis physical volume animation (Turgor vs Plasmolysis!)
    const targetScale = s.osmosis === 'fresh' ? 1.09 : s.osmosis === 'salty' ? 0.74 : 1.0
    const targetVac = s.osmosis === 'fresh' ? 1.16 : s.osmosis === 'salty' ? 0.56 : 1.0
    s.cellScale += (targetScale - s.cellScale) * Math.min(1, dt * 5)
    s.vacScale += (targetVac - s.vacScale) * Math.min(1, dt * 5)
    o.animalInner.scale.setScalar(s.cellScale)
    o.plantInner.scale.setScalar(s.osmosis === 'salty' ? s.cellScale : Math.min(1.02, s.cellScale))
    o.bactInner.scale.setScalar(s.cellScale)
    if (o.vacuoleNode) o.vacuoleNode.scale.setScalar(s.vacScale)

    // Osmosis H2O particle stream IN (fresh) or OUT (salty)
    const showOsmosis = s.osmosis !== 'iso'
    o.h2oParts.forEach((hm: THREE.Mesh) => {
      hm.visible = showOsmosis
      if (!showOsmosis) return
      const u = (elapsed * 0.45 + hm.userData.offset) % 1
      const r = s.osmosis === 'fresh' ? 3.4 - u * 1.8 : 1.6 + u * 1.8
      hm.position.copy(hm.userData.dir).multiplyScalar(r)
    })

    // Mitochondrial ATP energy sparks (eukaryotes)
    const showAtp = s.cellKind !== 'bacteria' && s.atpLevel > 5
    const atpSpd = 0.2 + (s.atpLevel / 100) * 0.75
    o.atpSparks.forEach((sp: THREE.Mesh) => {
      sp.visible = showAtp
      if (!showAtp) return
      const u = (elapsed * atpSpd + sp.userData.offset) % 1
      sp.position.copy(sp.userData.origin).addScaledVector(sp.userData.dir, u * 0.9)
      sp.scale.setScalar(Math.sin(u * Math.PI) * 1.15)
    })
  }

  const applyTour = (idx: number) => {
    setTourIdx(idx)
    const st = CELL_TOUR[idx]
    if (!st) return
    if (idx === 2) setCellKind('plant')
    else if (idx === 3) {
      setCellKind('plant')
      setOsmosis('salty')
    } else if (idx === 4) {
      setCellKind('bacteria')
      setOsmosis('iso')
    } else {
      setCellKind('animal')
      setOsmosis('iso')
    }
    ctxRef.current?.flyTo(st.cameraPos, st.cameraTarget)
  }

  const info = ORGANELLES[selectedOrg] || ORGANELLES.nucleus

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#0a0f1e]">
      {/* Slim Full-Window Studio Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-3 py-2 text-white z-30">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs font-extrabold text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-600 shrink-0">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold leading-tight truncate">Строение клетки 3D (Цитология)</h1>
            <div className="text-[11px] text-slate-400 truncate hidden sm:block">Органоиды в разрезе · Живой осмос · Синтез АТФ</div>
          </div>
        </div>

        {/* Cell Kind Switcher */}
        <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl">
          {([
            { id: 'animal', label: 'Животная', icon: Dna },
            { id: 'plant', label: 'Растительная', icon: Leaf },
            { id: 'bacteria', label: 'Бактерия', icon: Bug },
          ] as const).map((item) => {
            const Icon = item.icon
            const active = cellKind === item.id
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`cell-kind-${item.id}`}
                onClick={() => switchCell(item.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 transition ${
                  active ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon size={13} />
                <span className="hidden md:inline">{item.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="cell"
            labTitle="Строение клетки 3D"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            details={{ cellKind }}
            theme="dark"
            compact
          />
          <button
            type="button"
            data-testid="cell-tour-btn"
            onClick={() => applyTour(0)}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold inline-flex items-center gap-1"
          >
            <Compass size={13} /> <span className="hidden sm:inline">Экскурсия</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`p-1.5 rounded-xl border ${showLabels ? 'bg-slate-800 border-cyan-500/50 text-cyan-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}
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
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            {panelOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        </div>
      </header>

      {/* Main Full-Window Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="relative flex-1 min-h-0 h-[55dvh] lg:h-full bg-[#0a0f1e] overflow-hidden">
          <Lab3DViewport
            background={0x0a0f1e}
            cameraPos={[0.4, 1.2, 6.1]}
            cameraTarget={[0, 0, 0]}
            onInit={initScene}
            onFrame={onFrame}
            onObjectClick={(id) => {
              if (ORGANELLES[id]) {
                setSelectedOrg(id)
                playBulbClick(true)
              }
            }}
          />

          <div
            data-testid="cell-hud"
            className="absolute bottom-3 left-3 z-20 rounded-2xl bg-slate-900/90 border border-slate-700/80 backdrop-blur p-3 text-white text-xs space-y-1 max-w-[260px]"
          >
            <div className="text-[10px] font-extrabold uppercase text-cyan-400">
              {cellKind === 'animal' ? 'Животная клетка (Эукариот)' : cellKind === 'plant' ? 'Растительная клетка (Эукариот)' : 'Бактерия (Прокариот)'}
            </div>
            <div>
              Осмос:{' '}
              <b className={osmosis === 'salty' ? 'text-rose-400' : osmosis === 'fresh' ? 'text-sky-300' : 'text-emerald-300'}>
                {osmosis === 'salty' ? 'Плазмолиз (вода выходит ↑)' : osmosis === 'fresh' ? 'Тургор (вода входит ↓)' : 'Норма (0.9% NaCl)'}
              </b>
            </div>
            <div>Синтез АТФ: <b className="text-amber-300">{cellKind === 'bacteria' ? 'В мембране' : `${atpLevel}%`}</b></div>
          </div>

          {tourIdx !== null && (
            <div className="absolute top-3 left-3 right-3 sm:right-auto z-30">
              <GuidedTourCard
                steps={CELL_TOUR}
                stepIndex={tourIdx}
                onFocus={() => applyTour(tourIdx)}
                onNext={() => applyTour(tourIdx + 1)}
                onStop={() => setTourIdx(null)}
              />
            </div>
          )}
        </div>

        {panelOpen && (
          <aside className="w-full lg:w-[340px] shrink-0 h-[45dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-3.5 space-y-3.5 text-xs overflow-y-auto">
            {/* Osmosis Simulator */}
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2">
              <div className="font-extrabold text-sky-900 dark:text-sky-200 flex items-center gap-1">
                <Droplets size={14} /> Опыт «Осмос» (среда вокруг клетки)
              </div>
              <div className="grid grid-cols-3 gap-1">
                {([
                  ['fresh', '0% Пресная'],
                  ['iso', '0.9% Норма'],
                  ['salty', '5% Солёная'],
                ] as const).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    data-testid={`cell-osmosis-${k}`}
                    onClick={() => {
                      playLiquidPour()
                      setOsmosis(k)
                    }}
                    className={`py-1.5 px-1 rounded-xl font-bold border text-[11px] ${
                      osmosis === k ? 'bg-sky-600 text-white border-sky-600' : 'bg-white dark:bg-slate-900 border-sky-200 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* ATP Energy Slider */}
            <label className="block p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1">
              <div className="flex justify-between font-extrabold text-amber-950 dark:text-amber-200">
                <span className="inline-flex items-center gap-1"><Flame size={13} /> Клеточное дыхание (АТФ)</span>
                <span>{atpLevel}%</span>
              </div>
              <input
                data-testid="cell-atp-slider"
                type="range"
                min={0}
                max={100}
                value={atpLevel}
                onChange={(e) => setAtpLevel(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </label>

            {/* Organelle Inspector Card */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <div className="flex flex-wrap gap-1 mb-1">
                {Object.entries(ORGANELLES).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedOrg(k)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      selectedOrg === k ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {v.title.split(' ')[0]}
                  </button>
                ))}
              </div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">{info.title}</div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{info.role}</p>
              <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">Где есть: {info.where}</div>
            </div>

            {/* Missions */}
            <div className="space-y-1.5 pt-2 border-t dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-extrabold uppercase text-slate-400 text-[10px]">Задания ({doneIds.length}/{tasks.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    resetCompletedTasks('cell')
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
