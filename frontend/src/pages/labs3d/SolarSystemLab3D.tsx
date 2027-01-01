import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { ArrowLeft, Compass, Orbit, Pause, Play, RotateCcw, Tag } from 'lucide-react'
import { Lab3DContext, Lab3DViewport } from './components/Lab3DViewport'
import { LabLMSBar } from './components/LabLMSBar'
import { loadCompletedTasks, saveCompletedTasks } from './components/labStorage'
import { GuidedTourCard, TourStep } from './components/GuidedTourCard'
import { makeGlowSpriteTexture, makePlanetTexture, makeSaturnRingTexture } from './components/labTextures'

interface PlanetInfo {
  id: string
  name: string
  subtitle: string
  radius: number
  orbitR: number
  speed: number
  color: number
  tilt?: number
  hasRing?: boolean
  hasMoon?: boolean
  desc: string
  facts: Array<{ label: string; value: string }>
}

const BODIES: PlanetInfo[] = [
  {
    id: 'sun', name: 'Солнце', subtitle: 'Звезда G2V · Центр системы', radius: 2.25, orbitR: 0, speed: 0, color: 0xf59e0b,
    desc: 'Содержит 99.86% всей массы Солнечной системы. В его ядре каждую секунду 600 млн тонн водорода превращаются в гелий.',
    facts: [{ label: 'Диаметр', value: '1.39 млн км' }, { label: 'Температура', value: '5 500 °C' }],
  },
  {
    id: 'mercury', name: 'Меркурий', subtitle: '1-я планета от Солнца', radius: 0.34, orbitR: 4.3, speed: 1.6, color: 0x9ca3af,
    desc: 'Самая маленькая и самая быстрая планета: делает оборот вокруг Солнца всего за 88 земных суток.',
    facts: [{ label: 'Год', value: '88 дней' }, { label: 'Спутники', value: '0' }],
  },
  {
    id: 'venus', name: 'Венера', subtitle: '2-я планета от Солнца', radius: 0.54, orbitR: 6.4, speed: 1.15, color: 0xeab308,
    desc: 'Самая горячая планета (+465 °C) из-за плотного парникового эффекта из углекислого газа. Вращается в обратную сторону!',
    facts: [{ label: 'Температура', value: '+465 °C' }, { label: 'Год', value: '225 дней' }],
  },
  {
    id: 'earth', name: 'Земля', subtitle: '3-я планета · Наш дом', radius: 0.62, orbitR: 8.8, speed: 0.85, color: 0x2563eb, tilt: 0.41, hasMoon: true,
    desc: 'Единственная известная планета с жидкой водой на поверхности, атмосферой с облаками и жизнью. Имеет крупный спутник — Луну.',
    facts: [{ label: 'Год', value: '365.25 дн.' }, { label: 'Спутник', value: 'Луна' }],
  },
  {
    id: 'mars', name: 'Марс', subtitle: '4-я планета · Красная планета', radius: 0.45, orbitR: 11.4, speed: 0.62, color: 0xdc2626, tilt: 0.44,
    desc: 'Красный цвет даёт оксид железа (ржавчина) в грунте. Здесь находится самая высокая гора системы — вулкан Олимп (21 км).',
    facts: [{ label: 'Год', value: '687 дней' }, { label: 'Спутники', value: 'Фобос, Деймос' }],
  },
  {
    id: 'jupiter', name: 'Юпитер', subtitle: '5-я планета · Газовый гигант', radius: 1.42, orbitR: 16.0, speed: 0.34, color: 0xd97706,
    desc: 'Крупнейшая планета Солнечной системы — тяжелее всех остальных планет вместе взятых в 2.5 раза. Знаменит Большим Красным Пятном.',
    facts: [{ label: 'Год', value: '11.9 лет' }, { label: 'Спутники', value: '95+' }],
  },
  {
    id: 'saturn', name: 'Сатурн', subtitle: '6-я планета · Властелин колец', radius: 1.18, orbitR: 21.0, speed: 0.24, color: 0xfde047, tilt: 0.46, hasRing: true,
    desc: 'Знаменитые кольца разделены щелью Кассини и состоят из миллиардов обломков льда и камня. Средняя плотность Сатурна ниже воды!',
    facts: [{ label: 'Год', value: '29.5 лет' }, { label: 'Кольца', value: 'Лёд и пыль' }],
  },
  {
    id: 'uranus', name: 'Уран', subtitle: '7-я планета · Ледяной гигант', radius: 0.80, orbitR: 25.4, speed: 0.16, color: 0x38bdf8, tilt: 1.71,
    desc: 'Вращается почти «лёжа на боку» (наклон оси 98°), из-за чего полярный день и ночь длятся по 42 земных года.',
    facts: [{ label: 'Год', value: '84 года' }, { label: 'Наклон оси', value: '98°' }],
  },
  {
    id: 'neptune', name: 'Нептун', subtitle: '8-я планета · Ветреный гигант', radius: 0.78, orbitR: 29.4, speed: 0.12, color: 0x1d4ed8, tilt: 0.49,
    desc: 'Самая далёкая планета системы, открытая сначала математически по расчётам орбиты Урана. Ветры достигают 2100 км/ч!',
    facts: [{ label: 'Год', value: '165 лет' }, { label: 'Ветры', value: 'до 2100 км/ч' }],
  },
]

function createRadialRingGeometry(innerR: number, outerR: number, segs = 96): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, segs)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const r = Math.hypot(x, y)
    const u = THREE.MathUtils.clamp((r - innerR) / (outerR - innerR), 0, 1)
    uv.setXY(i, u, 0.5)
  }
  uv.needsUpdate = true
  return geo
}

export default function SolarSystemLab3D() {
  const [speedMul, setSpeedMul] = useState(1)
  const [showOrbits, setShowOrbits] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tourIdx, setTourIdx] = useState<number | null>(null)
  const [daysElapsed, setDaysElapsed] = useState(0)
  const [visitedIds, setVisitedIds] = useState<string[]>(() => loadCompletedTasks('solar'))

  useEffect(() => {
    const activeBodyId = selectedId || (tourIdx != null ? BODIES[tourIdx]?.id : null)
    if (!activeBodyId) return
    setVisitedIds((prev) => {
      if (prev.includes(activeBodyId)) return prev
      const next = [...prev, activeBodyId]
      saveCompletedTasks('solar', next)
      return next
    })
  }, [selectedId, tourIdx])

  const ctxRef = useRef<Lab3DContext | null>(null)
  const objsRef = useRef<any>({})
  const stateRef = useRef({ speedMul, showOrbits, showLabels, days: 0, frame: 0 })

  useEffect(() => {
    stateRef.current.speedMul = speedMul
    stateRef.current.showOrbits = showOrbits
    stateRef.current.showLabels = showLabels
  }, [speedMul, showOrbits, showLabels])

  const focusBody = (id: string) => {
    const mesh: THREE.Object3D | undefined = objsRef.current.bodyMeshes?.[id]
    const info = BODIES.find((b) => b.id === id)
    if (!mesh || !info || !ctxRef.current) return
    const p = new THREE.Vector3()
    mesh.getWorldPosition(p)
    const dist = Math.max(3.3, info.radius * 4.0)
    ctxRef.current.flyTo([p.x + dist, p.y + dist * 0.5, p.z + dist], [p.x, p.y, p.z])
  }

  const tourSteps: TourStep[] = BODIES.map((b) => ({
    title: b.name,
    subtitle: b.subtitle,
    description: b.desc,
    facts: b.facts,
    cameraPos: [b.orbitR + Math.max(4, b.radius * 4), Math.max(3, b.radius * 2.5), Math.max(4, b.radius * 4)],
    cameraTarget: [b.orbitR, 0, 0],
  }))

  const initScene = (ctx: Lab3DContext) => {
    ctxRef.current = ctx
    const { scene, createLabel } = ctx
    const textures: THREE.Texture[] = []

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.36))
    const sunLight = new THREE.PointLight(0xfffbeb, 3.2, 160, 0.28)
    scene.add(sunLight)

    // Starfield with warm/cool star tints
    const starPos = new Float32Array(1200 * 3)
    const starCol = new Float32Array(1200 * 3)
    const cTmp = new THREE.Color()
    for (let i = 0; i < 1200; i++) {
      const r = 70 + Math.random() * 60
      const th = Math.random() * Math.PI * 2
      const ph = Math.acos(2 * Math.random() - 1)
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th)
      starPos[i * 3 + 1] = r * Math.cos(ph)
      starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th)
      cTmp.setHSL(0.55 + (Math.random() - 0.5) * 0.22, 0.35, 0.78 + Math.random() * 0.22)
      starCol[i * 3] = cTmp.r
      starCol[i * 3 + 1] = cTmp.g
      starCol[i * 3 + 2] = cTmp.b
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3))
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ vertexColors: true, size: 0.28 })))

    // Asteroid belt between Mars (11.4) and Jupiter (16.0)
    const astPos = new Float32Array(440 * 3)
    for (let i = 0; i < 440; i++) {
      const r = 12.8 + Math.random() * 2.0
      const a = Math.random() * Math.PI * 2
      astPos[i * 3] = Math.cos(a) * r
      astPos[i * 3 + 1] = (Math.random() - 0.5) * 0.48
      astPos[i * 3 + 2] = Math.sin(a) * r
    }
    const astGeo = new THREE.BufferGeometry()
    astGeo.setAttribute('position', new THREE.BufferAttribute(astPos, 3))
    const belt = new THREE.Points(astGeo, new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.14 }))
    scene.add(belt)

    const bodyMeshes: Record<string, THREE.Object3D> = {}
    const pivots: Array<{ id: string; pivot: THREE.Group; speed: number; mesh: THREE.Object3D }> = []
    const orbitLines: THREE.Line[] = []
    const labels: CSS2DObject[] = []
    let moonPivot: THREE.Group | null = null
    let earthClouds: THREE.Mesh | null = null

    BODIES.forEach((b, idx) => {
      if (b.orbitR > 0) {
        const pts: THREE.Vector3[] = []
        for (let k = 0; k <= 128; k++) {
          const a = (k / 128) * Math.PI * 2
          pts.push(new THREE.Vector3(Math.cos(a) * b.orbitR, 0, Math.sin(a) * b.orbitR))
        }
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.6 }),
        )
        scene.add(line)
        orbitLines.push(line)
      }

      const pivot = new THREE.Group()
      pivot.rotation.y = idx * 0.92
      scene.add(pivot)

      const tex = makePlanetTexture(b.id)
      textures.push(tex)

      const mat =
        b.id === 'sun'
          ? new THREE.MeshBasicMaterial({ map: tex })
          : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.04 })

      const holder = new THREE.Group()
      holder.position.x = b.orbitR
      holder.userData.clickableId = b.id

      const mesh = new THREE.Mesh(new THREE.SphereGeometry(b.radius, 40, 40), mat)
      if (b.tilt) mesh.rotation.z = b.tilt
      mesh.userData.clickableId = b.id
      holder.add(mesh)

      if (b.id === 'sun') {
        const coronaTex = makeGlowSpriteTexture('#fffbeb', '#f59e0b', 'rgba(234,88,12,0)')
        textures.push(coronaTex)
        const corona = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: coronaTex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          }),
        )
        corona.scale.set(b.radius * 3.8, b.radius * 3.8, 1)
        holder.add(corona)
      }

      if (b.id === 'earth') {
        const cloudTex = makePlanetTexture('earth_clouds')
        textures.push(cloudTex)
        earthClouds = new THREE.Mesh(
          new THREE.SphereGeometry(b.radius * 1.028, 36, 36),
          new THREE.MeshStandardMaterial({ map: cloudTex, transparent: true, opacity: 0.88, roughness: 0.9, depthWrite: false }),
        )
        holder.add(earthClouds)
        // Blue atmospheric glow rim
        const atmo = new THREE.Mesh(
          new THREE.SphereGeometry(b.radius * 1.08, 32, 32),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            side: THREE.BackSide,
            depthWrite: false,
          }),
        )
        holder.add(atmo)
      }

      if (b.hasRing) {
        const ringTex = makeSaturnRingTexture()
        textures.push(ringTex)
        const ring = new THREE.Mesh(
          createRadialRingGeometry(b.radius * 1.32, b.radius * 2.42, 96),
          new THREE.MeshBasicMaterial({ map: ringTex, side: THREE.DoubleSide, transparent: true, depthWrite: false }),
        )
        ring.rotation.x = Math.PI / 2.25
        holder.add(ring)
      }

      if (b.hasMoon) {
        moonPivot = new THREE.Group()
        const moonTex = makePlanetTexture('moon')
        textures.push(moonTex)
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(0.165, 20, 20),
          new THREE.MeshStandardMaterial({ map: moonTex, roughness: 0.92 }),
        )
        moon.position.x = 1.25
        moonPivot.add(moon)
        holder.add(moonPivot)
      }

      // CSS2D planet label (rendered at z-10, strictly under z-30 tour card!)
      const lbl = createLabel(b.name, b.id === 'sun' ? 'accent' : 'dark')
      lbl.position.set(0, b.radius + 0.55, 0)
      holder.add(lbl)
      labels.push(lbl)

      pivot.add(holder)
      bodyMeshes[b.id] = holder
      pivots.push({ id: b.id, pivot, speed: b.speed, mesh })
    })

    objsRef.current = { bodyMeshes, pivots, orbitLines, labels, belt, moonPivot, earthClouds }

    return () => {
      textures.forEach((t) => t.dispose())
    }
  }

  const onFrame = (dt: number) => {
    const s = stateRef.current
    const o = objsRef.current
    if (!o.pivots) return

    o.orbitLines.forEach((l: THREE.Line) => {
      l.visible = s.showOrbits
    })
    o.labels.forEach((lbl: CSS2DObject) => {
      lbl.visible = s.showLabels
    })

    if (s.speedMul > 0) {
      s.days += dt * s.speedMul * 30
      o.pivots.forEach((p: any) => {
        p.pivot.rotation.y += dt * p.speed * s.speedMul * 0.45
        p.mesh.rotation.y += dt * (p.id === 'venus' ? -0.35 : 0.55)
      })
      if (o.earthClouds) o.earthClouds.rotation.y += dt * 0.72
      if (o.belt) o.belt.rotation.y += dt * 0.04 * s.speedMul
      if (o.moonPivot) o.moonPivot.rotation.y += dt * 2.2 * s.speedMul
      s.frame++
      if (s.frame % 6 === 0) setDaysElapsed(Math.floor(s.days))
    }
  }

  const years = Math.floor(daysElapsed / 365)
  const remDays = daysElapsed % 365
  const selectedBody = BODIES.find((b) => b.id === selectedId)

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#040712]">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-3 py-2 text-white z-30">
        <div className="flex items-center gap-2.5">
          <Link to="/labs-3d" className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs font-extrabold text-slate-200 inline-flex items-center gap-1 hover:bg-indigo-600">
            <ArrowLeft size={14} /> Каталог 3D
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold leading-tight">Солнечная система 3D</h1>
            <div className="text-[11px] text-slate-400">Текстуры планет · Кольца Сатурна · Прошло: {years} лет {remDays} дн.</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LabLMSBar
            labSlug="solar"
            labTitle="Солнечная система 3D"
            tasksCompleted={visitedIds.length}
            totalTasks={BODIES.length}
            details={{ visited: visitedIds }}
            theme="dark"
          />
          <button
            type="button"
            data-testid="solar-tour-btn"
            onClick={() => {
              setSelectedId(null)
              setTourIdx(0)
              setSpeedMul(0)
              focusBody(BODIES[0].id)
            }}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-extrabold inline-flex items-center gap-1"
          >
            <Compass size={14} /> Экскурсия
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((l) => !l)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 ${
              showLabels ? 'bg-slate-800 border-cyan-500/50 text-cyan-300' : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            <Tag size={13} /> Подписи
          </button>
          <button
            type="button"
            onClick={() => setShowOrbits((o) => !o)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 ${
              showOrbits ? 'bg-slate-800 border-cyan-500/50 text-cyan-300' : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            <Orbit size={13} /> Орбиты
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedId(null)
              setTourIdx(null)
              setSpeedMul(1)
              ctxRef.current?.flyTo([0, 22, 34], [0, 0, 0])
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <RotateCcw size={13} /> Общий вид
          </button>
        </div>
      </div>

      {/* Quick planet picker bar */}
      <div className="shrink-0 flex gap-1.5 overflow-x-auto px-3 py-1.5 bg-slate-950/90 border-b border-slate-800/80">
        {BODIES.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              setTourIdx(null)
              setSelectedId(b.id)
              focusBody(b.id)
            }}
            className={`px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap border transition ${
              selectedId === b.id
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-indigo-400'
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>

      <div className="relative flex-1 min-h-0 overflow-hidden bg-[#040712]">
        <Lab3DViewport
          background={0x040712}
          useEnvironment={false}
          cameraPos={[0, 22, 34]}
          cameraTarget={[0, 0, 0]}
          onInit={initScene}
          onFrame={onFrame}
          onObjectClick={(id) => {
            setTourIdx(null)
            setSelectedId(id)
            focusBody(id)
          }}
        />

        {/* Guided Tour overlay (z-30 strictly above CSS2D labels z-10!) */}
        {tourIdx !== null && (
          <div className="absolute top-3 left-3 right-3 sm:right-auto z-30">
            <GuidedTourCard
              steps={tourSteps}
              stepIndex={tourIdx}
              onFocus={() => focusBody(BODIES[tourIdx].id)}
              onNext={() => {
                const next = tourIdx + 1
                setTourIdx(next)
                if (BODIES[next]) focusBody(BODIES[next].id)
              }}
              onStop={() => {
                setTourIdx(null)
                setSpeedMul(1)
              }}
            />
          </div>
        )}

        {/* Selected Planet Info Card */}
        {selectedBody && tourIdx === null && (
          <div className="absolute top-3 left-3 right-3 sm:right-auto z-30 max-w-xs rounded-2xl bg-slate-900/94 border border-slate-700 backdrop-blur-md p-4 text-white space-y-2 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-base font-extrabold">{selectedBody.name}</div>
                <div className="text-[11px] text-cyan-300">{selectedBody.subtitle}</div>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="text-xs text-slate-400 hover:text-white px-2 py-1">
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{selectedBody.desc}</p>
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              {selectedBody.facts.map((f, i) => (
                <div key={i} className="p-2 rounded-xl bg-slate-800/80">
                  <div className="text-slate-400">{f.label}</div>
                  <div className="font-extrabold">{f.value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bottom time speed bar */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-slate-900/90 border border-slate-700 backdrop-blur px-2.5 py-2 rounded-2xl text-xs font-bold text-white shadow-xl">
          <button
            type="button"
            onClick={() => setSpeedMul((m) => (m === 0 ? 1 : 0))}
            className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 inline-flex items-center gap-1"
          >
            {speedMul === 0 ? <Play size={12} /> : <Pause size={12} />}
            <span className="hidden sm:inline">{speedMul === 0 ? 'Старт' : 'Пауза'}</span>
          </button>
          {[
            { v: 0.2, label: 'Медл.' },
            { v: 1, label: '1 мес/с' },
            { v: 4, label: '1 год/с' },
          ].map((sp) => (
            <button
              key={sp.v}
              type="button"
              onClick={() => setSpeedMul(sp.v)}
              className={`px-2.5 py-1.5 rounded-xl transition ${
                speedMul === sp.v ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
