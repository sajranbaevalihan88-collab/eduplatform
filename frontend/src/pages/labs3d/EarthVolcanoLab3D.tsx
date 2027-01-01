import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  Activity, ArrowLeft, CheckCircle2, Compass, Flame, Globe, Layers, Mountain,
  PanelRightClose, PanelRightOpen, Tag, Volume2, VolumeX,
} from 'lucide-react'
import { Lab3DContext, Lab3DViewport, loadGLB } from './components/Lab3DViewport'
import { GuidedTourCard, TourStep } from './components/GuidedTourCard'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { LabLMSBar } from './components/LabLMSBar'
import {
  makeGlowSpriteTexture,
  makeMoltenMagmaTexture,
  makePlanetTexture,
  makeVolcanoCrossSectionTexture,
  makeVolcanoSlopeTexture,
  makeVolcanicSmokeTexture,
} from './components/labTextures'
import { isLabMuted, playCannonBoom, playTaskSuccess, playVolcanoRumble, setLabMuted } from './components/labAudio'

type GeoMode = 'layers' | 'volcano' | 'tectonics'

const EARTH_LAYERS = [
  { name: 'Земная кора', depth: '0 – 70 км', temp: 'до 400 °C', color: 'bg-sky-600', desc: 'Твёрдая тонкая оболочка: материки и дно океанов.' },
  { name: 'Мантия', depth: '70 – 2 900 км', temp: '1 000 – 3 700 °C', color: 'bg-orange-600', desc: '84% объёма Земли. Медленная конвекция двигает литосферные плиты!' },
  { name: 'Внешнее ядро', depth: '2 900 – 5 150 км', temp: '4 500 °C', color: 'bg-amber-400', desc: 'Жидкое расплавленное железо и никель — создаёт магнитное поле Земли!' },
  { name: 'Внутреннее ядро', depth: '5 150 – 6 371 км', temp: '6 000 °C', color: 'bg-yellow-100', desc: 'Твёрдый железно-никелевый шар под чудовищным давлением 3.6 млн атм.' },
]

const GEO_TOUR: TourStep[] = [
  {
    title: 'Строение Земли до центра (6 371 км)',
    subtitle: 'Выдвижной 3D-сектор планеты',
    description: 'Земля похожа на гигантский персик: тончайшая твёрдая кора, раскалённая мантия, жидкое внешнее ядро и твёрдое железное внутреннее ядро (6 000 °C — как на поверхности Солнца!).',
    facts: [{ label: 'Радиус', value: '6 371 км' }, { label: 'Ядро', value: 'Fe + Ni, 6 000 °C' }],
    cameraPos: [1.5, 2.2, 8.6],
    cameraTarget: [0.75, 0, 0],
  },
  {
    title: 'Вулкан в разрезе',
    subtitle: 'Магматический очаг → Жерло → Кратер',
    description: 'Под вулканом скапливается раскалённая магма под давлением газов. Когда давление превышает прочность пород, магма вырывается наверх — и становится лавой!',
    facts: [{ label: 'Под землёй', value: 'Магма' }, { label: 'На поверхности', value: 'Лава (1 100 °C)' }],
    cameraPos: [0.4, 2.3, 8.2],
    cameraTarget: [0, 1.0, 0],
  },
  {
    title: 'Взрывное vs Лавовое извержение',
    subtitle: 'Роль вязкости магмы и давления газов',
    description: 'Жидкая магма спокойно вытекает реками (Гавайи). Вязкая магма запирает газы как пробку — и происходит мощный взрыв с тучей пепла и вулканическими бомбами!',
    facts: [{ label: 'Низкая вязкость', value: 'Реки лавы' }, { label: 'Высокая вязкость', value: 'Взрыв + пепел' }],
    cameraPos: [1.8, 3.4, 8.8],
    cameraTarget: [0, 1.6, 0],
  },
  {
    title: 'Столкновение плит — рождение гор Тянь-Шань!',
    subtitle: 'Евразийская плита ↔ Индостанская плита',
    description: 'Миллионы лет назад Индостанская плита врезалась в Евразийскую. Гигантское сжатие смяло земную кору в складки — так выросли высочайшие горы Гималаи и наш Тянь-Шань!',
    facts: [{ label: 'Скорость плит', value: '4–5 см / год' }, { label: 'Пик Победы', value: '7 439 м' }],
    cameraPos: [0.6, 3.8, 8.8],
    cameraTarget: [0, 0.8, 0],
  },
  {
    title: 'Гипоцентр и сейсмические волны',
    subtitle: 'Почему в горах бывают землетрясения?',
    description: 'При трении плит накапливается напряжение, затем порода резко разрывается в очаге (гипоцентре), и во все стороны бегут быстрые P-волны и разрушительные S-волны.',
    facts: [{ label: 'Очаг', value: 'Гипоцентр' }, { label: 'Шкала', value: 'Магнитуда M' }],
    cameraPos: [2.2, 2.8, 8.2],
    cameraTarget: [0, 0.4, 0],
  },
]

function makeQuarterDisc(rInner: number, rOuter: number, color: number, emissive = 0x000000, eInt = 0) {
  const geo = new THREE.RingGeometry(rInner, rOuter, 32, 1, 0, Math.PI / 2)
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: eInt,
    roughness: 0.45,
    side: THREE.DoubleSide,
  })
  return new THREE.Mesh(geo, mat)
}

export default function EarthVolcanoLab3D() {
  const [mode, setMode] = useState<GeoMode>('volcano')
  const [wedgeOut, setWedgeOut] = useState(65) // 0..100%
  const [gasPressure, setGasPressure] = useState(80)
  const [viscosity, setViscosity] = useState(70)
  const [erupting, setErupting] = useState(false)
  const [plateAgeMln, setPlateAgeMln] = useState(28) // 0..50 million years -> mountain height!
  const [quakeMag, setQuakeMag] = useState(6.8)
  const [showLabels, setShowLabels] = useState(true)
  const [panelOpen, setPanelOpen] = useState(true)
  const [muted, setMuted] = useState(() => isLabMuted())
  const [tourIdx, setTourIdx] = useState<number | null>(null)
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('earth'))

  const ctxRef = useRef<Lab3DContext | null>(null)
  const objsRef = useRef<any>({})

  const stateRef = useRef({
    mode, wedgeOut, gasPressure, viscosity, erupting, plateAgeMln, showLabels,
    eruptTimer: 0, quakeWave: 99, curWedge: 0.65,
  })
  useEffect(() => {
    stateRef.current = { ...stateRef.current, mode, wedgeOut, gasPressure, viscosity, erupting, plateAgeMln, showLabels }
  }, [mode, wedgeOut, gasPressure, viscosity, erupting, plateAgeMln, showLabels])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('earth', next)
      playTaskSuccess()
      return next
    })
  }

  useEffect(() => {
    if (mode === 'layers' && wedgeOut >= 60) markDone('e_layers')
    if (mode === 'tectonics' && plateAgeMln >= 40) markDone('e_tianshan')
  }, [mode, wedgeOut, plateAgeMln])

  const switchMode = (next: GeoMode) => {
    setMode(next)
    setErupting(false)
    if (next === 'layers') ctxRef.current?.flyTo([1.5, 2.2, 8.6], [0.75, 0, 0])
    else if (next === 'volcano') ctxRef.current?.flyTo([0.4, 2.3, 8.4], [0, 0.9, 0])
    else ctxRef.current?.flyTo([0.4, 3.3, 8.4], [0, 0.65, 0])
  }

  const triggerEruption = () => {
    setErupting(true)
    stateRef.current.eruptTimer = 7.0
    if (viscosity >= 55 && gasPressure >= 60) playCannonBoom()
    playVolcanoRumble()
    markDone('e_erupt')
  }

  const triggerQuake = () => {
    const mag = Number((4.5 + (plateAgeMln / 50) * 3.6).toFixed(1))
    setQuakeMag(mag)
    stateRef.current.quakeWave = 0.01
    playVolcanoRumble()
    markDone('e_quake')
  }

  const tasks = [
    { id: 'e_erupt', text: 'Запусти извержение вулкана в разрезе (кнопка «Извержение!»)' },
    { id: 'e_layers', text: 'Открой «Разрез Земли» и выдвини 3D-сектор ≥ 60% до ядра' },
    { id: 'e_tianshan', text: 'В «Тектонике плит» столкни плиты (≥ 40 млн лет), чтобы выросли горы Тянь-Шань!' },
    { id: 'e_quake', text: 'Запусти «Землетрясение» и посмотри на расходящиеся P- и S-волны из гипоцентра' },
  ]

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    let disposed = false

    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.85))
    const sun = new THREE.DirectionalLight(0xffffff, 1.5)
    sun.position.set(7, 10, 8)
    scene.add(sun)

    const earthTex = makePlanetTexture('earth')
    const cloudTex = makePlanetTexture('earth_clouds')
    const glowTex = makeGlowSpriteTexture('#fffbeb', '#f97316', 'rgba(239,68,68,0)')
    const emberTex = makeGlowSpriteTexture('#ffffff', '#ff6b00', 'rgba(220,38,38,0)')
    const volcCutTex = makeVolcanoCrossSectionTexture()
    const volcSlopeTex = makeVolcanoSlopeTexture()
    const magmaTex = makeMoltenMagmaTexture()
    const smokeTex = makeVolcanicSmokeTexture()

    // ==================================================
    // MODE 1: EARTH LAYERS 3D CUTAWAY GLOBE
    // ==================================================
    const layersGroup = new THREE.Group()
    layersGroup.visible = mode === 'layers'
    scene.add(layersGroup)

    // 270-degree main Earth shell (cutaway open on front-right +X/+Z quadrant: phi = pi/2..pi!)
    const earthMat = new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.72, side: THREE.DoubleSide })
    const earthMain = new THREE.Mesh(new THREE.SphereGeometry(2.55, 48, 32, Math.PI, Math.PI * 1.5), earthMat)
    const mainClouds = new THREE.Mesh(
      new THREE.SphereGeometry(2.61, 48, 32, Math.PI, Math.PI * 1.5),
      new THREE.MeshStandardMaterial({ map: cloudTex, transparent: true, opacity: 0.45, depthWrite: false }),
    )
    layersGroup.add(earthMain, mainClouds)

    // Concentric exposed internal geological layers on BOTH cut faces (z=0/+X plane & x=0/+Z plane)
    const addCutFace = (rotY: number) => {
      const f = new THREE.Group()
      f.rotation.y = rotY
      // Crust (2.42..2.55), Mantle (1.35..2.42), Outer Core (0.68..1.35), Inner Core (0..0.68)
      const discs = [
        makeQuarterDisc(2.42, 2.55, 0x3b1f0e),
        makeQuarterDisc(1.35, 2.42, 0xdc2626, 0xb91c1c, 0.6),
        makeQuarterDisc(0.68, 1.35, 0xf59e0b, 0xf59e0b, 0.95),
        makeQuarterDisc(0.0, 0.68, 0xfffbeb, 0xfef08a, 1.45),
      ]
      discs.forEach((d) => {
        // Mirror top & bottom quadrants
        const dBot = d.clone()
        dBot.rotation.z = -Math.PI / 2
        f.add(d, dBot)
      })
      return f
    }
    layersGroup.add(addCutFace(0), addCutFace(-Math.PI / 2))

    // Glowing solid Inner Core 3D sphere peeking out at exact center!
    const innerCoreSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 28, 28),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.5, roughness: 0.15 }),
    )
    layersGroup.add(innerCoreSphere)

    // Sliding 90-degree Cutaway Earth Wedge (+X/+Z quadrant) with solid geological inner faces!
    const wedgeGroup = new THREE.Group()
    const wedgeShell = new THREE.Mesh(new THREE.SphereGeometry(2.55, 24, 24, Math.PI / 2, Math.PI / 2), earthMat)
    const wedgeClouds = new THREE.Mesh(
      new THREE.SphereGeometry(2.61, 24, 24, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: cloudTex, transparent: true, opacity: 0.45, depthWrite: false }),
    )
    const wFaceZ = addCutFace(0)
    wFaceZ.position.z = 0.008
    const wFaceX = addCutFace(-Math.PI / 2)
    wFaceX.position.x = 0.008
    wedgeGroup.add(wedgeShell, wedgeClouds, wFaceZ, wFaceX)
    layersGroup.add(wedgeGroup)

    const layerLabels: CSS2DObject[] = []
    const addLL = (txt: string, pos: [number, number, number], variant: 'dark' | 'accent' = 'dark') => {
      const lb = createLabel(txt, variant)
      lb.position.set(pos[0], pos[1], pos[2])
      layersGroup.add(lb)
      layerLabels.push(lb)
    }
    addLL('Внутреннее ядро · 6 000 °C', [0.15, -0.55, 0.65], 'accent')
    addLL('Внешнее жидкое ядро', [0.95, 0.65, 0.12], 'dark')
    addLL('Мантия (2 900 км)', [1.85, -0.35, 0.12], 'dark')
    addLL('Земная кора (0–70 км)', [1.85, 1.95, 0.12], 'dark')

    // ==================================================
    // MODE 2: STRATOVOLCANO CUTAWAY & ERUPTION
    // ==================================================
    const volcGroup = new THREE.Group()
    volcGroup.visible = mode === 'volcano'
    scene.add(volcGroup)

    const magmaLight = new THREE.PointLight(0xff5500, 3.2, 9)
    magmaLight.position.set(0, 2.8, 0.8)
    volcGroup.add(magmaLight)

    // Flowing molten lava stream hugging the rugged dark basalt right slope (in -Z!)
    const lavaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 2.95, -0.22),
      new THREE.Vector3(1.02, 1.85, -0.58),
      new THREE.Vector3(1.78, 1.18, -0.78),
      new THREE.Vector3(2.62, 0.48, -1.16),
      new THREE.Vector3(3.48, 0.08, -1.48),
    ])
    const lavaRiverMat = new THREE.MeshStandardMaterial({
      map: magmaTex,
      emissiveMap: magmaTex,
      color: 0xff5500,
      emissive: 0xff5500,
      emissiveIntensity: 2.0,
      roughness: 0.25,
    })
    const lavaRiver = new THREE.Mesh(new THREE.TubeGeometry(lavaCurve, 44, 0.11, 10, false), lavaRiverMat)
    lavaRiver.visible = false
    volcGroup.add(lavaRiver)

    // Crater fiery glow sprite
    const craterGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.85, depthWrite: false }),
    )
    craterGlow.position.set(0, 3.05, 0)
    craterGlow.scale.set(2.8, 2.8, 1)
    volcGroup.add(craterGlow)

    // 30 glowing fiery volcanic lava bombs & glowing ember trails (sprites — no bare geometric hexagons!)
    const bombs: THREE.Sprite[] = []
    for (let i = 0; i < 30; i++) {
      const bm = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: emberTex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        }),
      )
      bm.visible = false
      const a = (i / 30) * Math.PI * 2 + (i % 3) * 0.2
      const fromSide = i >= 24
      bm.userData = {
        ox: fromSide ? 1.62 : 0,
        oy: fromSide ? 1.32 : 2.95,
        vx: (fromSide ? 1.1 + (i % 3) * 0.35 : Math.cos(a) * (0.95 + (i % 5) * 0.42)),
        vz: Math.sin(a) * (0.75 + (i % 4) * 0.32),
        vy: fromSide ? 2.8 + (i % 3) * 0.6 : 4.2 + (i % 5) * 0.85,
        phase: (i / 30) * 1.45,
        baseScale: fromSide ? 0.26 : 0.28 + (i % 4) * 0.08,
      }
      volcGroup.add(bm)
      bombs.push(bm)
    }

    // 32 soft volumetric billowy pyroclastic ash & underlit smoke sprites (NO bare grey spheres!)
    const ashClouds: THREE.Sprite[] = []
    for (let i = 0; i < 32; i++) {
      const isHotCore = i % 4 === 0
      const am = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: smokeTex,
          color: isHotCore ? 0xf97316 : i % 2 === 0 ? 0x334155 : 0x475569,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        }),
      )
      am.visible = false
      am.userData = {
        isHotCore,
        dx: (Math.sin(i * 2.7) * 0.85 + Math.cos(i * 5.1) * 0.45),
        dz: (Math.cos(i * 3.3) * 0.7),
        offset: i / 32,
      }
      volcGroup.add(am)
      ashClouds.push(am)
    }

    const volcLabels: CSS2DObject[] = []
    const addVL = (txt: string, pos: [number, number, number], variant: 'dark' | 'accent' = 'dark') => {
      const lb = createLabel(txt, variant)
      lb.position.set(pos[0], pos[1], pos[2])
      volcGroup.add(lb)
      volcLabels.push(lb)
    }
    addVL('Кратер · Выброс лавы и пепла', [0, 3.65, 0.2], 'accent')
    addVL('Жерло вулкана', [0.72, 1.65, 0.28], 'dark')
    addVL('Побочный кратер', [2.05, 1.48, 0.28], 'dark')
    addVL('Магматический очаг (1 200 °C)', [0, -1.25, 0.55], 'accent')

    // Load Blender 5.1.1 v2 high-detail Stratovolcano with UV-mapped wavy strata & organic magma!
    loadGLB('/models/labs3d/earth_volcano.glb').then((glb) => {
      if (!glb || disposed) return
      const vNode = glb.getObjectByName('VolcanoCutaway')
      if (vNode) {
        vNode.traverse((ch) => {
          const m = ch as THREE.Mesh
          if (!m.isMesh) return
          if (/Magma|Vent|Dike/i.test(m.name)) {
            m.material = new THREE.MeshStandardMaterial({
              map: magmaTex,
              emissiveMap: magmaTex,
              color: 0xff5a1f,
              emissive: 0xff4500,
              emissiveIntensity: 1.65,
              roughness: 0.28,
            })
          } else if (/CutFace/i.test(m.name)) {
            m.material = new THREE.MeshStandardMaterial({
              map: volcCutTex,
              roughness: 0.94,
              metalness: 0.02,
              side: THREE.DoubleSide,
            })
          } else {
            m.material = new THREE.MeshStandardMaterial({
              map: volcSlopeTex,
              roughness: 0.95,
              metalness: 0.03,
              flatShading: true,
              side: THREE.DoubleSide,
            })
          }
        })
        volcGroup.add(vNode)
      }
    })

    // ==================================================
    // MODE 3: TECTONIC PLATES (TIAN SHAN UPLIFT + EARTHQUAKE WAVES!)
    // ==================================================
    const tectGroup = new THREE.Group()
    tectGroup.visible = mode === 'tectonics'
    scene.add(tectGroup)

    // Glowing molten asthenosphere mantle underneath
    const astheno = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 1.2, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xc2410c, emissive: 0xea580c, emissiveIntensity: 0.65, roughness: 0.5 }),
    )
    astheno.position.set(0, -1.0, 0)
    tectGroup.add(astheno)

    // Two colliding continental lithospheric plates (Left: Eurasian, Right: Indian)
    const crustMatL = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 })
    const crustMatR = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.85 })
    const grassTopMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.85 })
    const plateL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 4.1), [crustMatL, crustMatL, grassTopMat, crustMatL, crustMatL, crustMatL])
    plateL.position.set(-2.35, -0.05, 0)
    const plateR = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 4.1), [crustMatR, crustMatR, grassTopMat, crustMatR, crustMatR, crustMatR])
    plateR.position.set(2.35, -0.05, 0)
    tectGroup.add(plateL, plateR)

    // Sculpted jagged Alpine 3D Mountain Range (Тянь-Шань!) with rock/snow vertex colors!
    const mountainRange = new THREE.Group()
    const ridgeGeo = new THREE.PlaneGeometry(3.4, 4.05, 32, 36)
    ridgeGeo.rotateX(-Math.PI / 2)
    const pos = ridgeGeo.attributes.position
    const colors: number[] = []
    const col = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vz = pos.getZ(i)
      // Envelope fades smoothly to 0 at left/right plate seams (|x| -> 1.7)
      const envX = Math.max(0, Math.cos((vx / 1.7) * (Math.PI / 2)))
      const envZ = Math.max(0.18, 1 - Math.pow(Math.abs(vz) / 2.25, 4))
      // Multi-peak Tian Shan fold ridges (Victory Peak / Khan Tengri silhouette!)
      const p1 = Math.exp(-((vx + 0.12) ** 2 * 2.2 + (vz - 0.15) ** 2 * 1.1)) * 2.05
      const p2 = Math.exp(-((vx - 0.58) ** 2 * 2.8 + (vz + 0.95) ** 2 * 1.4)) * 1.72
      const p3 = Math.exp(-((vx + 0.55) ** 2 * 2.6 + (vz - 1.05) ** 2 * 1.5)) * 1.65
      const p4 = Math.exp(-((vx - 0.35) ** 2 * 2.6 + (vz - 1.35) ** 2 * 1.6)) * 1.48
      const crag =
        (Math.sin(vx * 5.2 + vz * 2.1) * 0.14 +
          Math.cos(vx * 9.5 - vz * 6.3) * 0.08 +
          Math.abs(Math.sin(vz * 4.1 - vx * 3.4)) * 0.2) *
        envX
      const h = Math.max(0, (Math.max(p1, p2, p3, p4) + crag) * envX * envZ)
      pos.setY(i, h)

      // Elevation-based alpine coloring: emerald foothills -> slate granite cliffs -> bright snow glaciers
      if (h > 1.28 + Math.sin(vx * 6 + vz * 4) * 0.12) {
        col.setHex(0xf8fafc)
      } else if (h > 0.38) {
        const t = (h - 0.38) / 0.9
        col.setHex(0x334155).lerp(new THREE.Color(0x94a3b8), t * 0.55)
      } else {
        const t = h / 0.38
        col.setHex(0x3f6212).lerp(new THREE.Color(0x57534e), t)
      }
      colors.push(col.r, col.g, col.b)
    }
    ridgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    ridgeGeo.computeVertexNormals()
    const ridgeMesh = new THREE.Mesh(
      ridgeGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.04,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
    )
    ridgeMesh.position.y = 0.28
    mountainRange.add(ridgeMesh)
    tectGroup.add(mountainRange)

    // Earthquake Hypocenter (underground focus) + expanding 3D seismic P- & S-wave rings!
    const hypoDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xff2222 }),
    )
    hypoDot.position.set(0, -0.45, 0.85)
    tectGroup.add(hypoDot)

    const pWave = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.0, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    )
    pWave.position.set(0, -0.35, 2.1)
    const sWave = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    )
    sWave.position.set(0, -0.35, 2.12)
    tectGroup.add(pWave, sWave)

    const tectLabels: CSS2DObject[] = []
    const addTL = (txt: string, pos: [number, number, number], variant: 'dark' | 'accent' = 'dark') => {
      const lb = createLabel(txt, variant)
      lb.position.set(pos[0], pos[1], pos[2])
      tectGroup.add(lb)
      tectLabels.push(lb)
    }
    addTL('Евразийская плита →', [-2.5, 0.65, 1.4], 'dark')
    addTL('← Индостанская плита', [2.5, 0.65, 1.4], 'dark')
    addTL('Горы Тянь-Шань (складчатость)', [0, 2.65, 0], 'accent')
    addTL('Гипоцентр (очаг землетрясения)', [0, -0.95, 2.1], 'accent')

    objsRef.current = {
      layersGroup, wedgeGroup, innerCoreSphere, layerLabels,
      volcGroup, lavaRiver, craterGlow, magmaLight, magmaTex, bombs, ashClouds, volcLabels,
      tectGroup, plateL, plateR, mountainRange, hypoDot, pWave, sWave, tectLabels,
    }

    return () => {
      disposed = true
      earthTex.dispose()
      cloudTex.dispose()
      glowTex.dispose()
      emberTex.dispose()
      volcCutTex.dispose()
      volcSlopeTex.dispose()
      magmaTex.dispose()
      smokeTex.dispose()
    }
  }

  const onFrame = (dt: number, elapsed: number) => {
    const s = stateRef.current
    const o = objsRef.current
    if (!o.layersGroup) return

    o.layersGroup.visible = s.mode === 'layers'
    o.volcGroup.visible = s.mode === 'volcano'
    o.tectGroup.visible = s.mode === 'tectonics'

    o.layerLabels.forEach((l: CSS2DObject) => (l.visible = s.showLabels && s.mode === 'layers'))
    o.volcLabels.forEach((l: CSS2DObject) => (l.visible = s.showLabels && s.mode === 'volcano'))
    o.tectLabels.forEach((l: CSS2DObject) => (l.visible = s.showLabels && s.mode === 'tectonics'))

    // 1. Earth Cutaway Wedge slides cleanly to the RIGHT so camera sees both glowing core & detached slice!
    if (s.mode === 'layers') {
      s.curWedge += (s.wedgeOut / 100 - s.curWedge) * Math.min(1, dt * 6)
      o.wedgeGroup.position.set(s.curWedge * 2.55, s.curWedge * 0.2, -s.curWedge * 0.25)
      o.innerCoreSphere.scale.setScalar(1 + Math.sin(elapsed * 3) * 0.025)
    }

    // 2. Volcano Eruption animation (Explosive Ash + Bombs vs Effusive Lava River!)
    if (s.mode === 'volcano') {
      if (s.eruptTimer > 0) {
        s.eruptTimer = Math.max(0, s.eruptTimer - dt)
        if (s.eruptTimer === 0) setErupting(false)
      }
      const active = s.eruptTimer > 0
      const explosiveFactor = (s.gasPressure / 100) * (0.4 + (s.viscosity / 100) * 0.9)
      o.lavaRiver.visible = active
      o.magmaLight.intensity = active ? 4.8 + Math.sin(elapsed * 24) * 1.2 : 2.5 + Math.sin(elapsed * 3) * 0.4
      o.craterGlow.scale.setScalar(active ? 3.2 + Math.sin(elapsed * 18) * 0.45 : 1.7)

      // Live animated convective upward magma flow inside chamber & conduit!
      if (o.magmaTex) {
        o.magmaTex.offset.y = (o.magmaTex.offset.y - dt * (active ? 0.52 : 0.14)) % 1
      }

      o.bombs.forEach((bm: THREE.Sprite) => {
        bm.visible = active
        if (!active) return
        const t = (elapsed * (0.85 + explosiveFactor * 0.4) + bm.userData.phase) % 1.45
        const x = bm.userData.ox + bm.userData.vx * t * explosiveFactor
        const z = bm.userData.vz * t * explosiveFactor
        const y = bm.userData.oy + bm.userData.vy * explosiveFactor * t - 4.9 * t * t
        bm.position.set(x, Math.max(0.05, y), z)
        const sPop = bm.userData.baseScale * (1.25 - t * 0.35)
        bm.scale.set(sPop, sPop, 1)
      })

      o.ashClouds.forEach((am: THREE.Sprite) => {
        am.visible = active || s.gasPressure > 40
        if (!am.visible) return
        const spd = active ? 0.42 : 0.14
        const u = (elapsed * spd + am.userData.offset) % 1
        const height = active ? 3.8 * (0.65 + explosiveFactor * 0.48) : 1.45
        const spread = active ? (0.45 + u * u * 2.6) : (0.25 + u * 0.7)
        am.position.set(am.userData.dx * spread, 2.92 + u * height, am.userData.dz * spread - 0.15)
        const sz = (active ? 1.15 : 0.65) + u * (active ? 3.1 : 1.35)
        am.scale.set(sz, sz * 0.9, 1)
        const mat = am.material as THREE.SpriteMaterial
        mat.opacity = Math.sin(u * Math.PI) * (active ? (am.userData.isHotCore && u < 0.38 ? 0.72 : 0.64) : 0.32)
        if (am.userData.isHotCore) {
          mat.color.setHex(active && u < 0.35 ? 0xff7a1a : 0x334155)
        }
      })
    }

    // 3. Tectonic Plates convergence & Mountain Uplift + Earthquake P/S Waves!
    if (s.mode === 'tectonics') {
      const comp = s.plateAgeMln / 50 // 0..1
      o.plateL.position.x = -2.55 + comp * 0.65
      o.plateR.position.x = 2.55 - comp * 0.65
      const mH = 0.08 + comp * 0.95
      o.mountainRange.scale.set(0.95 + comp * 0.35, mH, 1)

      if (s.quakeWave < 1.2) {
        s.quakeWave += dt * 0.65
        const pAlpha = Math.max(0, 1 - s.quakeWave / 0.9)
        const sAlpha = Math.max(0, 1 - Math.max(0, s.quakeWave - 0.18) / 0.95)
        o.pWave.scale.setScalar(0.3 + s.quakeWave * 5.2)
        ;(o.pWave.material as THREE.MeshBasicMaterial).opacity = pAlpha * 0.85
        o.sWave.scale.setScalar(0.2 + Math.max(0, s.quakeWave - 0.15) * 3.6)
        ;(o.sWave.material as THREE.MeshBasicMaterial).opacity = sAlpha * 0.85
        o.hypoDot.scale.setScalar(1 + Math.sin(elapsed * 30) * 0.35)
      } else {
        (o.pWave.material as THREE.MeshBasicMaterial).opacity = 0
        ;(o.sWave.material as THREE.MeshBasicMaterial).opacity = 0
        o.hypoDot.scale.setScalar(1)
      }
    }
  }

  const applyTour = (idx: number) => {
    setTourIdx(idx)
    const st = GEO_TOUR[idx]
    if (!st) return
    if (idx === 0) setMode('layers')
    else if (idx === 1 || idx === 2) {
      setMode('volcano')
      if (idx === 2) triggerEruption()
    } else {
      setMode('tectonics')
      if (idx === 4) triggerQuake()
    }
    ctxRef.current?.flyTo(st.cameraPos, st.cameraTarget)
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#0b0f1a]">
      {/* Slim Full-Window Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-3 py-2 text-white z-30">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs font-extrabold text-slate-200 inline-flex items-center gap-1 hover:bg-orange-600 shrink-0">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold leading-tight truncate">Земля, Вулкан и Тектоника 3D</h1>
            <div className="text-[11px] text-slate-400 truncate hidden sm:block">География · Разрез до ядра · Извержение · Горы Тянь-Шань</div>
          </div>
        </div>

        {/* 3 Geology Mode Pills */}
        <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl">
          {([
            { id: 'volcano', label: 'Вулкан', icon: Flame },
            { id: 'layers', label: 'Разрез Земли', icon: Globe },
            { id: 'tectonics', label: 'Плиты и горы', icon: Mountain },
          ] as const).map((m) => {
            const Icon = m.icon
            const active = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`geo-mode-${m.id}`}
                onClick={() => switchMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 transition ${
                  active ? 'bg-orange-600 text-white' : 'text-slate-300 hover:text-white'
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
            labSlug="earth"
            labTitle="Земля, Вулкан и Тектоника 3D"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            details={{ mode }}
            theme="dark"
            compact
          />
          <button
            type="button"
            data-testid="geo-tour-btn"
            onClick={() => applyTour(0)}
            className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-extrabold inline-flex items-center gap-1"
          >
            <Compass size={13} /> <span className="hidden sm:inline">Экскурсия</span>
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
        <div className="relative flex-1 min-h-0 h-[55dvh] lg:h-full bg-[#0b0f1a] overflow-hidden">
          <Lab3DViewport
            background={0x0b0f1a}
            cameraPos={[0.5, 2.4, 8.6]}
            cameraTarget={[0, 1.0, 0]}
            onInit={initScene}
            onFrame={onFrame}
          />

          {/* Quick Bottom Floating Action for Volcano / Earthquake */}
          {mode === 'volcano' && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30">
              <button
                type="button"
                data-testid="volcano-erupt-btn"
                onClick={triggerEruption}
                className={`px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-xl transition ${
                  erupting ? 'bg-amber-500 text-slate-950 animate-pulse' : 'bg-orange-600 hover:bg-orange-500 text-white'
                }`}
              >
                <Flame size={16} /> {erupting ? 'Идёт извержение!' : 'Запустить извержение!'}
              </button>
            </div>
          )}

          {mode === 'tectonics' && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
              <button
                type="button"
                data-testid="earth-quake-btn"
                onClick={triggerQuake}
                className="px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-xl"
              >
                <Activity size={16} /> Запустить землетрясение (M {quakeMag})
              </button>
            </div>
          )}

          {tourIdx !== null && (
            <div className="absolute top-3 left-3 right-3 sm:right-auto z-30">
              <GuidedTourCard
                steps={GEO_TOUR}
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
            {mode === 'volcano' && (
              <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 space-y-2.5">
                <div className="font-extrabold text-orange-950 dark:text-orange-200">🌋 Параметры вулкана</div>
                <label className="block">
                  <div className="flex justify-between font-bold mb-0.5 dark:text-slate-200">
                    <span>Давление газов</span>
                    <span className="text-orange-600">{gasPressure}%</span>
                  </div>
                  <input type="range" min={10} max={100} value={gasPressure} onChange={(e) => setGasPressure(Number(e.target.value))} className="w-full accent-orange-600" />
                </label>
                <label className="block">
                  <div className="flex justify-between font-bold mb-0.5 dark:text-slate-200">
                    <span>Вязкость магмы</span>
                    <span className="text-orange-600">{viscosity}%</span>
                  </div>
                  <input type="range" min={10} max={100} value={viscosity} onChange={(e) => setViscosity(Number(e.target.value))} className="w-full accent-orange-600" />
                </label>
                <div className="text-[11px] font-bold text-orange-900 dark:text-orange-300 bg-white/70 dark:bg-slate-900/60 p-2 rounded-lg">
                  Тип извержения:{' '}
                  <b>{viscosity >= 55 && gasPressure >= 55 ? 'Взрывное (пепел + вулканические бомбы)' : 'Спокойное лавовое (потоки лавы)'}</b>
                </div>
              </div>
            )}

            {mode === 'layers' && (
              <div className="space-y-2.5">
                <label className="block p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <div className="flex justify-between font-extrabold text-amber-950 dark:text-amber-200 mb-1">
                    <span className="inline-flex items-center gap-1"><Layers size={13} /> Выдвинуть 3D-разрез</span>
                    <span>{wedgeOut}%</span>
                  </div>
                  <input data-testid="earth-wedge-slider" type="range" min={0} max={100} value={wedgeOut} onChange={(e) => setWedgeOut(Number(e.target.value))} className="w-full accent-amber-600" />
                </label>
                <div className="space-y-1.5">
                  {EARTH_LAYERS.map((l) => (
                    <div key={l.name} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-0.5">
                      <div className="flex items-center justify-between font-extrabold dark:text-white">
                        <span className="flex items-center gap-1.5">
                          <span className={`w-2.5 h-2.5 rounded-full ${l.color} border border-black/20`} />
                          {l.name}
                        </span>
                        <span className="text-[10px] text-orange-600 dark:text-orange-400">{l.temp}</span>
                      </div>
                      <div className="text-[10px] text-slate-500">{l.depth} · {l.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {mode === 'tectonics' && (
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2.5">
                <div className="font-extrabold text-indigo-950 dark:text-indigo-200">⛰️ Столкновение плит (Тянь-Шань)</div>
                <label className="block">
                  <div className="flex justify-between font-bold mb-0.5 dark:text-slate-200">
                    <span>Сжатие плит (время)</span>
                    <span className="text-indigo-600">{plateAgeMln} млн лет</span>
                  </div>
                  <input data-testid="tectonics-age-slider" type="range" min={0} max={50} value={plateAgeMln} onChange={(e) => setPlateAgeMln(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Высота хребта</div>
                    <div className="font-extrabold text-sm dark:text-white">{Math.round(400 + plateAgeMln * 140)} м</div>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Магнитуда M</div>
                    <div className="font-extrabold text-sm text-rose-600">{quakeMag}</div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Синяя волна — быстрые продольные <b>P-волны</b>, оранжевая — поперечные <b>S-волны</b>, вызывающие основные колебания на поверхности.
                </p>
              </div>
            )}

            {/* Missions */}
            <div className="space-y-1.5 pt-2 border-t dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-extrabold uppercase text-slate-400 text-[10px]">Задания ({doneIds.length}/{tasks.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    resetCompletedTasks('earth')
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
