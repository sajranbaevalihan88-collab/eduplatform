import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { ArrowLeft, Box, CheckCircle2, Layers, Scissors, Tag } from 'lucide-react'
import { Lab3DContext, Lab3DViewport } from './components/Lab3DViewport'
import { LabLMSBar } from './components/LabLMSBar'
import { loadCompletedTasks, resetCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { makeLabTileTexture } from './components/labTextures'
import { playTaskSuccess } from './components/labAudio'

type SolidId = 'cube' | 'pyramid' | 'cylinder' | 'cone' | 'sphere'
type StyleMode = 'solid' | 'glass' | 'wire'

function buildTriangleFaceGeo(slantUnit: number): THREE.ShapeGeometry {
  const triShape = new THREE.Shape()
  triShape.moveTo(-0.5, 0)
  triShape.lineTo(0.5, 0)
  triShape.lineTo(0, slantUnit)
  triShape.closePath()
  return new THREE.ShapeGeometry(triShape)
}

export default function MathLab3D() {
  const [solid, setSolid] = useState<SolidId>('cube')
  const [style, setStyle] = useState<StyleMode>('solid')
  const [sizeA, setSizeA] = useState(2.0)
  const [heightH, setHeightH] = useState(2.4)
  const [unfold, setUnfold] = useState(0)
  const [showSection, setShowSection] = useState(false)
  const [sectionPct, setSectionPct] = useState(50) // 5..95 % of solid height
  const [showLabels, setShowLabels] = useState(true)
  const [doneIds, setDoneIds] = useState<string[]>(() => loadCompletedTasks('math'))

  const objsRef = useRef<any>({})
  const stateRef = useRef({ solid, style, sizeA, heightH, unfold, showSection, sectionPct, showLabels, lastRatioH: -1 })

  useEffect(() => {
    stateRef.current = {
      ...stateRef.current,
      solid, style, sizeA, heightH, unfold, showSection, sectionPct, showLabels,
    }
  }, [solid, style, sizeA, heightH, unfold, showSection, sectionPct, showLabels])

  const markDone = (id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      saveCompletedTasks('math', next)
      playTaskSuccess()
      return next
    })
  }

  // Exact geometry formulas + cross-section area at sectionPct
  const metrics = useMemo(() => {
    const t = sectionPct / 100
    if (solid === 'cube') {
      const S = 6 * sizeA * sizeA
      const V = sizeA ** 3
      const sectionArea = sizeA * sizeA
      return {
        S, V, sectionArea,
        formulaS: `S = 6·a² = 6·${sizeA.toFixed(1)}² = ${S.toFixed(2)}`,
        formulaV: `V = a³ = ${sizeA.toFixed(1)}³ = ${V.toFixed(2)}`,
        faces: '6 граней · 12 рёбер · 8 вершин',
      }
    }
    if (solid === 'pyramid') {
      const slant = Math.sqrt((sizeA / 2) ** 2 + heightH ** 2)
      const S = sizeA * sizeA + 2 * sizeA * slant
      const V = (sizeA * sizeA * heightH) / 3
      const sliceSide = sizeA * (1 - t)
      return {
        S, V, sectionArea: sliceSide * sliceSide,
        formulaS: `S = a² + 2·a·l = ${S.toFixed(2)}`,
        formulaV: `V = (1/3)·a²·h = ${V.toFixed(2)}`,
        faces: '5 граней · 8 рёбер · 5 вершин',
      }
    }
    if (solid === 'cylinder') {
      const S = 2 * Math.PI * sizeA * (sizeA + heightH)
      const V = Math.PI * sizeA * sizeA * heightH
      return {
        S, V, sectionArea: Math.PI * sizeA * sizeA,
        formulaS: `S = 2πr(r + h) = ${S.toFixed(2)}`,
        formulaV: `V = πr²h = ${V.toFixed(2)}`,
        faces: '2 круга + боковая поверхность',
      }
    }
    if (solid === 'cone') {
      const l = Math.sqrt(sizeA * sizeA + heightH * heightH)
      const S = Math.PI * sizeA * (sizeA + l)
      const V = (Math.PI * sizeA * sizeA * heightH) / 3
      const rSlice = sizeA * (1 - t)
      return {
        S, V, sectionArea: Math.PI * rSlice * rSlice,
        formulaS: `S = πr(r + l) = ${S.toFixed(2)}`,
        formulaV: `V = (1/3)πr²h = ${V.toFixed(2)}`,
        faces: '1 основание + вершина',
      }
    }
    const S = 4 * Math.PI * sizeA * sizeA
    const V = (4 / 3) * Math.PI * sizeA ** 3
    const dy = (t - 0.5) * 2 * sizeA
    const rSliceSq = Math.max(0, sizeA * sizeA - dy * dy)
    return {
      S, V, sectionArea: Math.PI * rSliceSq,
      formulaS: `S = 4πr² = ${S.toFixed(2)}`,
      formulaV: `V = (4/3)πr³ = ${V.toFixed(2)}`,
      faces: 'Идеальная симметрия во всех направлениях',
    }
  }, [solid, sizeA, heightH, sectionPct])

  useEffect(() => {
    if (solid === 'cube' && unfold >= 95) markDone('m_cube_net')
    if (solid === 'pyramid' && unfold >= 95) markDone('m_pyr_net')
    if (solid === 'cube' && Math.abs(metrics.V - 27) < 0.2) markDone('m_cube_27')
    if (style === 'glass' || style === 'wire') markDone('m_xray')
    if (showSection) markDone('m_section')
  }, [solid, unfold, metrics.V, style, showSection])

  const tasks = [
    { id: 'm_cube_net', text: 'Разверни куб на плоскость (ползунок Развёртка → 100%)' },
    { id: 'm_cube_27', text: 'Подбери сторону куба a так, чтобы объём V стал равен 27.0' },
    { id: 'm_pyr_net', text: 'Выбери Пирамиду и полностью раскрой её развёртку (100%)' },
    { id: 'm_section', text: 'Включи «Сечение плоскостью» и исследуй форму среза по высоте' },
    { id: 'm_xray', text: 'Переключи режим отображения на «Стекло» или «Каркас»' },
  ]

  const initScene = (ctx: Lab3DContext) => {
    const { scene, createLabel } = ctx

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.9))
    const dir = new THREE.DirectionalLight(0xffffff, 1.35)
    dir.position.set(6, 11, 8)
    dir.castShadow = true
    scene.add(dir)

    const floorTex = makeLabTileTexture(false)
    floorTex.repeat.set(6, 6)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)
    const grid = new THREE.GridHelper(22, 22, 0x94a3b8, 0xcbd5e1)
    grid.position.y = 0.004
    scene.add(grid)

    const faceMat = new THREE.MeshPhysicalMaterial({
      color: 0x4f46e5,
      roughness: 0.28,
      metalness: 0.08,
      clearcoat: 0.4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })

    // Vertex indicator sphere helper
    const vtxGeo = new THREE.SphereGeometry(0.055, 14, 14)
    const vtxMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.25 })

    // 1. Hinged unfolding CUBE (unit 1x1x1 scaled by sizeA)
    const cubeRoot = new THREE.Group()
    const makeSq = (color: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), faceMat.clone())
      ;(m.material as THREE.MeshPhysicalMaterial).color.setHex(color)
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)),
        new THREE.LineBasicMaterial({ color: 0xffffff }),
      )
      m.add(edges)
      return m
    }
    const cBottom = makeSq(0x4f46e5)
    cBottom.rotation.x = -Math.PI / 2
    cBottom.position.y = 0.015
    cubeRoot.add(cBottom)
    // Highlighted base vertices
    for (const vx of [-0.5, 0.5]) {
      for (const vz of [-0.5, 0.5]) {
        const dot = new THREE.Mesh(vtxGeo, vtxMat)
        dot.position.set(vx, 0.02, vz)
        cubeRoot.add(dot)
      }
    }

    const makeHinge = (px: number, pz: number, rotY: number, color: number) => {
      const pivot = new THREE.Group()
      pivot.rotation.order = 'YXZ'
      pivot.position.set(px, 0.015, pz)
      pivot.rotation.y = rotY
      const sq = makeSq(color)
      sq.rotation.x = -Math.PI / 2
      sq.position.z = 0.5
      pivot.add(sq)
      // Far edge vertices on side faces
      for (const vx of [-0.5, 0.5]) {
        const dot = new THREE.Mesh(vtxGeo, vtxMat)
        dot.position.set(vx, 0, 1.0)
        pivot.add(dot)
      }
      cubeRoot.add(pivot)
      return pivot
    }
    const cFront = makeHinge(0, 0.5, 0, 0x6366f1)
    const cBack = makeHinge(0, -0.5, Math.PI, 0x6366f1)
    const cRight = makeHinge(0.5, 0, Math.PI / 2, 0x818cf8)
    const cLeft = makeHinge(-0.5, 0, -Math.PI / 2, 0x818cf8)
    const cTop = new THREE.Group()
    cTop.position.set(0, 0, 1)
    const topSq = makeSq(0x38bdf8)
    topSq.rotation.x = -Math.PI / 2
    topSq.position.z = 0.5
    cTop.add(topSq)
    cBack.add(cTop)
    scene.add(cubeRoot)

    // 2. Exact dynamic zero-gap Hinged SQUARE PYRAMID
    const pyrRoot = new THREE.Group()
    pyrRoot.visible = false
    const pBase = makeSq(0x059669)
    pBase.rotation.x = -Math.PI / 2
    pBase.position.y = 0.015
    pyrRoot.add(pBase)
    for (const vx of [-0.5, 0.5]) {
      for (const vz of [-0.5, 0.5]) {
        const dot = new THREE.Mesh(vtxGeo, vtxMat)
        dot.position.set(vx, 0.02, vz)
        pyrRoot.add(dot)
      }
    }
    const pyrSides: Array<{ piv: THREE.Group; tri: THREE.Mesh; edge: THREE.LineSegments; apexDot: THREE.Mesh }> = []
    const pyrDirs: Array<[number, number, number]> = [
      [0, 0.5, 0],
      [0, -0.5, Math.PI],
      [0.5, 0, Math.PI / 2],
      [-0.5, 0, -Math.PI / 2],
    ]
    const initTriGeo = buildTriangleFaceGeo(1.3)
    for (const [px, pz, ry] of pyrDirs) {
      const piv = new THREE.Group()
      piv.rotation.order = 'YXZ'
      piv.position.set(px, 0.015, pz)
      piv.rotation.y = ry
      const triMat = faceMat.clone()
      triMat.color.setHex(0x10b981)
      const tri = new THREE.Mesh(initTriGeo.clone(), triMat)
      tri.rotation.x = Math.PI / 2
      const edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(initTriGeo),
        new THREE.LineBasicMaterial({ color: 0xffffff }),
      )
      tri.add(edge)
      const apexDot = new THREE.Mesh(vtxGeo, vtxMat)
      apexDot.position.set(0, 0, 1.3)
      piv.add(tri, apexDot)
      pyrRoot.add(piv)
      pyrSides.push({ piv, tri, edge, apexDot })
    }
    initTriGeo.dispose()
    scene.add(pyrRoot)

    // 3. Cylinder, Cone, Sphere
    const cylMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48), faceMat.clone())
    ;(cylMesh.material as THREE.MeshPhysicalMaterial).color.setHex(0x0ea5e9)
    cylMesh.visible = false
    scene.add(cylMesh)

    const coneMesh = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 48), faceMat.clone())
    ;(coneMesh.material as THREE.MeshPhysicalMaterial).color.setHex(0xf59e0b)
    coneMesh.visible = false
    scene.add(coneMesh)

    const sphereMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 42, 42), faceMat.clone())
    ;(sphereMesh.material as THREE.MeshPhysicalMaterial).color.setHex(0xec4899)
    sphereMesh.visible = false
    scene.add(sphereMesh)

    // 4. Interactive Horizontal Cross-Section Plane + glowing slice polygon/disc
    const sectionGroup = new THREE.Group()
    sectionGroup.visible = false
    const cutPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    )
    cutPlane.rotation.x = -Math.PI / 2
    const cutFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(5.6, 5.6)),
      new THREE.LineBasicMaterial({ color: 0x0284c7 }),
    )
    cutFrame.rotation.x = -Math.PI / 2

    const sliceMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    const sliceSq = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sliceMat)
    sliceSq.rotation.x = -Math.PI / 2
    sliceSq.position.y = 0.008
    const sliceSqBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)),
      new THREE.LineBasicMaterial({ color: 0xb45309 }),
    )
    sliceSq.add(sliceSqBorder)

    const sliceCircle = new THREE.Mesh(new THREE.CircleGeometry(1, 48), sliceMat)
    sliceCircle.rotation.x = -Math.PI / 2
    sliceCircle.position.y = 0.008
    const sliceCircleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1.03, 48),
      new THREE.MeshBasicMaterial({ color: 0xb45309, side: THREE.DoubleSide }),
    )
    sliceCircle.add(sliceCircleRing)

    const secLabel = createLabel('S_сеч = 4.00', 'accent')
    secLabel.position.set(2.0, 0.22, 0)
    sectionGroup.add(cutPlane, cutFrame, sliceSq, sliceCircle, secLabel)
    scene.add(sectionGroup)

    // 5. CSS2D live dimension labels (a/r and h)
    const dimALabel = createLabel('a = 2.0', 'dark')
    const dimHLabel = createLabel('h = 2.4', 'dark')
    scene.add(dimALabel, dimHLabel)

    objsRef.current = {
      cubeRoot, cFront, cBack, cRight, cLeft, cTop,
      pyrRoot, pyrSides, cylMesh, coneMesh, sphereMesh,
      sectionGroup, sliceSq, sliceCircle, secLabel,
      dimALabel, dimHLabel,
    }

    return () => {
      floorTex.dispose()
      vtxGeo.dispose()
      vtxMat.dispose()
    }
  }

  const onFrame = () => {
    const s = stateRef.current
    const o = objsRef.current
    if (!o.cubeRoot) return

    o.cubeRoot.visible = s.solid === 'cube'
    o.pyrRoot.visible = s.solid === 'pyramid'
    o.cylMesh.visible = s.solid === 'cylinder'
    o.coneMesh.visible = s.solid === 'cone'
    o.sphereMesh.visible = s.solid === 'sphere'

    const applyMat = (root: THREE.Object3D) => {
      root.traverse((ch) => {
        const m = (ch as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined
        if (m && 'wireframe' in m && m.transparent) {
          m.wireframe = s.style === 'wire'
          m.opacity = s.style === 'glass' ? 0.32 : s.showSection ? 0.58 : 0.90
        }
      })
    }

    const u = s.unfold / 100
    const t = s.sectionPct / 100
    let solidTopY = s.sizeA

    if (s.solid === 'cube') {
      o.cubeRoot.scale.setScalar(s.sizeA)
      const ang = -(Math.PI / 2) * (1 - u)
      o.cFront.rotation.x = ang
      o.cBack.rotation.x = ang
      o.cRight.rotation.x = ang
      o.cLeft.rotation.x = ang
      o.cTop.rotation.x = ang
      applyMat(o.cubeRoot)
      solidTopY = s.sizeA
    } else if (s.solid === 'pyramid') {
      o.pyrRoot.scale.setScalar(s.sizeA)
      const ratioH = s.heightH / s.sizeA
      const slantUnit = Math.sqrt(0.25 + ratioH * ratioH)
      // Rebuild triangle geometries cleanly whenever aspect ratio h/a changes!
      if (Math.abs(ratioH - s.lastRatioH) > 0.001) {
        s.lastRatioH = ratioH
        const newGeo = buildTriangleFaceGeo(slantUnit)
        const newEdge = new THREE.EdgesGeometry(newGeo)
        o.pyrSides.forEach((ps: any) => {
          ps.tri.geometry.dispose()
          ps.tri.geometry = newGeo.clone()
          ps.edge.geometry.dispose()
          ps.edge.geometry = newEdge.clone()
          ps.apexDot.position.set(0, 0, slantUnit)
        })
        newGeo.dispose()
        newEdge.dispose()
      }
      // Exact zero-gap closing angle: at u=0, apex lands at exact (0, heightH, 0)!
      const closedTilt = -(Math.PI - Math.acos(0.5 / slantUnit))
      const ang = closedTilt * (1 - u)
      o.pyrSides.forEach((ps: any) => {
        ps.piv.rotation.x = ang
      })
      applyMat(o.pyrRoot)
      solidTopY = s.heightH
    } else if (s.solid === 'cylinder') {
      const rVis = s.sizeA * 0.65
      o.cylMesh.scale.set(rVis, s.heightH, rVis)
      o.cylMesh.position.y = s.heightH / 2
      applyMat(o.cylMesh)
      solidTopY = s.heightH
    } else if (s.solid === 'cone') {
      const rVis = s.sizeA * 0.65
      o.coneMesh.scale.set(rVis, s.heightH, rVis)
      o.coneMesh.position.y = s.heightH / 2
      applyMat(o.coneMesh)
      solidTopY = s.heightH
    } else if (s.solid === 'sphere') {
      const rVis = s.sizeA * 0.75
      o.sphereMesh.scale.setScalar(rVis)
      o.sphereMesh.position.y = rVis
      applyMat(o.sphereMesh)
      solidTopY = rVis * 2
    }

    // Update 3D dimension CSS2D labels
    o.dimALabel.visible = s.showLabels
    if (s.solid === 'cube' || s.solid === 'pyramid') {
      (o.dimALabel as CSS2DObject).element.textContent = `a = ${s.sizeA.toFixed(1)}`
      o.dimALabel.position.set(0, 0.18, s.sizeA * 0.58)
    } else {
      const rVis = s.solid === 'sphere' ? s.sizeA * 0.75 : s.sizeA * 0.65
      ;(o.dimALabel as CSS2DObject).element.textContent = `r = ${s.sizeA.toFixed(1)}`
      o.dimALabel.position.set(rVis + 0.35, 0.25, 0)
    }

    const hasH = s.solid === 'pyramid' || s.solid === 'cylinder' || s.solid === 'cone'
    o.dimHLabel.visible = s.showLabels && hasH
    if (hasH) {
      (o.dimHLabel as CSS2DObject).element.textContent = `h = ${s.heightH.toFixed(1)}`
      o.dimHLabel.position.set(-s.sizeA * 0.72 - 0.35, solidTopY * 0.5, 0)
    }

    // Interactive horizontal cross-section plane & exact slice shape!
    const canSlice = s.showSection && ((s.solid !== 'cube' && s.solid !== 'pyramid') || s.unfold === 0)
    o.sectionGroup.visible = canSlice
    o.secLabel.visible = canSlice && s.showLabels
    if (canSlice) {
      const yCut = Math.max(0.05, t * solidTopY)
      o.sectionGroup.position.y = yCut
      if (s.solid === 'cube') {
        o.sliceSq.visible = true
        o.sliceCircle.visible = false
        o.sliceSq.scale.set(s.sizeA, s.sizeA, 1)
        ;(o.secLabel as CSS2DObject).element.textContent = `Сечение: квадрат · S = ${(s.sizeA * s.sizeA).toFixed(2)}`
      } else if (s.solid === 'pyramid') {
        const side = Math.max(0.02, s.sizeA * (1 - t))
        o.sliceSq.visible = true
        o.sliceCircle.visible = false
        o.sliceSq.scale.set(side, side, 1)
        ;(o.secLabel as CSS2DObject).element.textContent = `Сечение: квадрат · S = ${(side * side).toFixed(2)}`
      } else if (s.solid === 'cylinder') {
        const rVis = s.sizeA * 0.65
        o.sliceSq.visible = false
        o.sliceCircle.visible = true
        o.sliceCircle.scale.set(rVis, rVis, 1)
        ;(o.secLabel as CSS2DObject).element.textContent = `Сечение: круг · S = ${(Math.PI * s.sizeA * s.sizeA).toFixed(2)}`
      } else if (s.solid === 'cone') {
        const rVis = Math.max(0.02, s.sizeA * 0.65 * (1 - t))
        const rMath = s.sizeA * (1 - t)
        o.sliceSq.visible = false
        o.sliceCircle.visible = true
        o.sliceCircle.scale.set(rVis, rVis, 1)
        ;(o.secLabel as CSS2DObject).element.textContent = `Сечение: круг · S = ${(Math.PI * rMath * rMath).toFixed(2)}`
      } else {
        const rVis = s.sizeA * 0.75
        const dyVis = yCut - rVis
        const rSliceVis = Math.sqrt(Math.max(0.001, rVis * rVis - dyVis * dyVis))
        const dyMath = (t - 0.5) * 2 * s.sizeA
        const areaMath = Math.PI * Math.max(0, s.sizeA * s.sizeA - dyMath * dyMath)
        o.sliceSq.visible = false
        o.sliceCircle.visible = true
        o.sliceCircle.scale.set(rSliceVis, rSliceVis, 1)
        ;(o.secLabel as CSS2DObject).element.textContent = `Сечение: круг · S = ${areaMath.toFixed(2)}`
      }
    }
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 z-30">
        <div className="flex items-center gap-2.5">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-100">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold dark:text-white leading-tight">Математическая 3D-лаборатория</h1>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Стереометрия · Точные развёртки · Интерактивное сечение</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="math"
            labTitle="3D-Геометрия и развёртки"
            tasksCompleted={doneIds.length}
            totalTasks={tasks.length}
            theme="auto"
          />
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border ${
              showLabels ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/50 dark:border-indigo-700 dark:text-indigo-300' : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600'
            }`}
          >
            <Tag size={13} /> Размеры
          </button>
          <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
            Заданий: {doneIds.length} / {tasks.length}
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="relative flex-1 min-h-0 overflow-hidden bg-slate-100 h-[55dvh] lg:h-full">
          <Lab3DViewport
            background={0xeef2f6}
            cameraPos={[4.6, 4.2, 5.6]}
            cameraTarget={[0, 1.1, 0]}
            onInit={initScene}
            onFrame={onFrame}
          />
        </div>

        <div className="w-full lg:w-[335px] shrink-0 h-[45dvh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-4 space-y-3.5 text-xs overflow-y-auto">
          <div className="space-y-1.5">
            <div className="font-extrabold uppercase text-slate-400 text-[11px] flex items-center gap-1">
              <Box size={13} /> 3D-фигура
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                ['cube', 'Куб'],
                ['pyramid', 'Пирамида'],
                ['cylinder', 'Цилиндр'],
                ['cone', 'Конус'],
                ['sphere', 'Сфера'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`math-solid-${id}`}
                  onClick={() => setSolid(id)}
                  className={`py-2 rounded-xl font-bold border ${
                    solid === id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {(solid === 'cube' || solid === 'pyramid') && (
            <label className="block p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div className="flex justify-between font-extrabold text-emerald-900 dark:text-emerald-200 mb-1">
                <span>📐 3D-развёртка</span>
                <span>{unfold}%</span>
              </div>
              <input
                data-testid="math-unfold-slider"
                type="range"
                min={0}
                max={100}
                value={unfold}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  setUnfold(val)
                  if (val > 0) setShowSection(false)
                }}
                className="w-full accent-emerald-600"
              />
            </label>
          )}

          {/* Cross-section plane controls */}
          <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2">
            <label className="flex items-center justify-between cursor-pointer font-extrabold text-sky-900 dark:text-sky-200">
              <span className="inline-flex items-center gap-1.5">
                <Scissors size={14} /> Сечение плоскостью
              </span>
              <input
                data-testid="math-section-toggle"
                type="checkbox"
                checked={showSection}
                onChange={(e) => {
                  const checked = e.target.checked
                  setShowSection(checked)
                  if (checked) setUnfold(0)
                }}
                className="accent-sky-600 w-4 h-4"
              />
            </label>
            {showSection && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-sky-800 dark:text-sky-300">
                  <span>Высота среза: {sectionPct}%</span>
                  <span data-testid="math-section-area">S_сеч = {metrics.sectionArea.toFixed(2)}</span>
                </div>
                <input
                  data-testid="math-section-slider"
                  type="range"
                  min={5}
                  max={95}
                  value={sectionPct}
                  onChange={(e) => setSectionPct(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="block">
              <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                <span>{solid === 'cube' || solid === 'pyramid' ? 'Сторона a' : 'Радиус r'}</span>
                <span className="text-indigo-600">{sizeA.toFixed(1)}</span>
              </div>
              <input type="range" min={1.0} max={3.5} step={0.1} value={sizeA} onChange={(e) => setSizeA(Number(e.target.value))} className="w-full accent-indigo-600" />
            </label>
            {(solid === 'pyramid' || solid === 'cylinder' || solid === 'cone') && (
              <label className="block">
                <div className="flex justify-between font-bold mb-1 dark:text-slate-200">
                  <span>Высота h</span>
                  <span className="text-indigo-600">{heightH.toFixed(1)}</span>
                </div>
                <input type="range" min={1.0} max={4.0} step={0.1} value={heightH} onChange={(e) => setHeightH(Number(e.target.value))} className="w-full accent-indigo-600" />
              </label>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="font-extrabold uppercase text-slate-400 text-[11px] flex items-center gap-1">
              <Layers size={13} /> Отображение
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['solid', 'Сплошной'],
                ['glass', 'Стекло'],
                ['wire', 'Каркас'],
              ] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setStyle(m)}
                  className={`py-1.5 rounded-xl font-bold border ${
                    style === m ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 font-mono text-[11px] space-y-1 dark:text-slate-200">
            <div>{metrics.formulaS}</div>
            <div>{metrics.formulaV}</div>
            <div className="text-slate-500 dark:text-slate-400 font-sans pt-0.5">{metrics.faces}</div>
          </div>

          <div className="space-y-1.5 pt-2 border-t dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-extrabold uppercase text-slate-400 text-[11px]">Задания ({doneIds.length}/{tasks.length})</span>
              <button
                type="button"
                onClick={() => {
                  resetCompletedTasks('math')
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
        </div>
      </div>
    </div>
  )
}
