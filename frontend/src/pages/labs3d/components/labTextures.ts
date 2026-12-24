import * as THREE from 'three'

// Seeded deterministic PRNG for clean, repeatable procedural textures
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return [c, ctx]
}

function toTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** Soft radial glow texture for Sun corona, bulb filament bloom, muzzle flash */
export function makeGlowSpriteTexture(innerColor = '#fff7cc', midColor = '#fbbf24', outerColor = 'rgba(245,158,11,0)'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126)
  g.addColorStop(0, innerColor)
  g.addColorStop(0.28, midColor)
  g.addColorStop(1, outerColor)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  return toTexture(c, true)
}

/** High-resolution 0.0..3.0 A analog bench ammeter dial */
export function makeAmmeterDialTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  const cx = 256
  const cy = 256

  const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 248)
  bg.addColorStop(0, '#ffffff')
  bg.addColorStop(0.86, '#f8fafc')
  bg.addColorStop(1, '#cbd5e1')
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.arc(cx, cy, 250, 0, Math.PI * 2)
  ctx.fill()

  const pivotY = 308
  const rScale = 196
  const startA = -Math.PI / 2 - 0.88
  const endA = -Math.PI / 2 + 0.88

  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(cx, pivotY, rScale, startA, endA)
  ctx.stroke()

  const warnA = startA + (endA - startA) * (2.4 / 3.0)
  ctx.strokeStyle = '#ef4444'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(cx, pivotY, rScale - 8, warnA, endA)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i <= 30; i++) {
    const t = i / 30
    const a = startA + (endA - startA) * t
    const isMajor = i % 5 === 0
    const r0 = rScale - (isMajor ? 22 : 11)
    const r1 = rScale + 2
    ctx.strokeStyle = i >= 24 ? '#dc2626' : '#0f172a'
    ctx.lineWidth = isMajor ? 4 : 2
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r0, pivotY + Math.sin(a) * r0)
    ctx.lineTo(cx + Math.cos(a) * r1, pivotY + Math.sin(a) * r1)
    ctx.stroke()

    if (isMajor) {
      const val = (i / 10).toFixed(i % 10 === 0 ? 0 : 1)
      const rt = rScale - 44
      ctx.fillStyle = i >= 24 ? '#dc2626' : '#0f172a'
      ctx.font = 'bold 26px system-ui, sans-serif'
      ctx.fillText(val, cx + Math.cos(a) * rt, pivotY + Math.sin(a) * rt)
    }
  }

  ctx.fillStyle = '#0f172a'
  ctx.font = '900 72px Georgia, serif'
  ctx.fillText('A', cx, 232)

  ctx.fillStyle = '#475569'
  ctx.font = 'bold 20px system-ui, sans-serif'
  ctx.fillText('DC · 0–3.0 A', cx, 368)
  ctx.font = '600 16px system-ui, sans-serif'
  ctx.fillStyle = '#64748b'
  ctx.fillText('EDU-LAB CLASS 1.5', cx, 398)

  ctx.fillStyle = '#334155'
  ctx.beginPath()
  ctx.arc(cx, pivotY, 16, 0, Math.PI * 2)
  ctx.fill()

  return toTexture(c, true)
}

/** Transparent semicircular pendulum protractor (-60..0..+60 deg) */
export function makeProtractorTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256)
  ctx.clearRect(0, 0, 512, 256)

  const cx = 256
  const cy = 6
  const rOuter = 236
  const rInner = 160

  ctx.fillStyle = 'rgba(238, 242, 255, 0.78)'
  ctx.beginPath()
  ctx.arc(cx, cy, rOuter, 0.14, Math.PI - 0.14)
  ctx.arc(cx, cy, rInner, Math.PI - 0.14, 0.14, true)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = 'rgba(79, 70, 229, 0.75)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(cx, cy, rOuter, 0.14, Math.PI - 0.14)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (let deg = -75; deg <= 75; deg += 5) {
    const a = Math.PI / 2 - (deg * Math.PI) / 180
    const isMajor = deg % 15 === 0
    const r0 = rOuter - (isMajor ? 28 : 14)
    ctx.strokeStyle = deg === 0 ? '#dc2626' : '#312e81'
    ctx.lineWidth = deg === 0 ? 4 : isMajor ? 3 : 1.5
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
    ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter)
    ctx.stroke()

    if (isMajor && Math.abs(deg) <= 60) {
      const rt = rOuter - 46
      ctx.fillStyle = deg === 0 ? '#dc2626' : '#1e1b4b'
      ctx.font = 'bold 20px system-ui, sans-serif'
      ctx.fillText(`${Math.abs(deg)}°`, cx + Math.cos(a) * rt, cy + Math.sin(a) * rt)
    }
  }

  return toTexture(c, true)
}

/** Transparent white borosilicate beaker volume scale (50..250 ml) */
export function makeBeakerScaleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512)
  ctx.clearRect(0, 0, 1024, 512)

  const cx = 512
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  ctx.lineWidth = 4

  ctx.beginPath()
  ctx.moveTo(cx - 28, 74)
  ctx.lineTo(cx - 28, 438)
  ctx.stroke()

  const marks = [
    { ml: 250, y: 92 },
    { ml: 200, y: 174 },
    { ml: 150, y: 256 },
    { ml: 100, y: 338 },
    { ml: 50, y: 420 },
  ]
  ctx.font = 'bold 26px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'

  marks.forEach((m) => {
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(cx - 56, m.y)
    ctx.lineTo(cx + 12, m.y)
    ctx.stroke()
    ctx.fillText(`${m.ml} мл`, cx + 24, m.y)

    if (m.ml > 50) {
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(cx - 42, m.y + 41)
      ctx.lineTo(cx - 6, m.y + 41)
      ctx.stroke()
    }
  })

  ctx.font = '800 22px system-ui, sans-serif'
  ctx.fillStyle = 'rgba(241,245,249,0.85)'
  ctx.fillText('250 ml', cx - 180, 140)
  ctx.font = '600 17px system-ui, sans-serif'
  ctx.fillText('BORO 3.3', cx - 180, 172)
  ctx.fillText('±5% 20°C', cx - 180, 198)

  return toTexture(c, true)
}

/** Readable classroom Periodic Table wall poster for ChemistryLab3D */
export function makePeriodicTableTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 600)

  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 1024, 600)
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(14, 14, 996, 572)

  ctx.fillStyle = '#0f172a'
  ctx.font = '900 32px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('ПЕРИОДИЧЕСКАЯ СИСТЕМА ЭЛЕМЕНТОВ Д. И. МЕНДЕЛЕЕВА', 512, 56)

  const cellW = 50
  const cellH = 56
  const startX = 62
  const startY = 82

  const elements: Array<[number, number, string, number, string]> = [
    [0, 0, 'H', 1, '#38bdf8'], [17, 0, 'He', 2, '#a78bfa'],
    [0, 1, 'Li', 3, '#f87171'], [1, 1, 'Be', 4, '#fb923c'], [12, 1, 'B', 5, '#4ade80'], [13, 1, 'C', 6, '#38bdf8'], [14, 1, 'N', 7, '#38bdf8'], [15, 1, 'O', 8, '#38bdf8'], [16, 1, 'F', 9, '#facc15'], [17, 1, 'Ne', 10, '#a78bfa'],
    [0, 2, 'Na', 11, '#f87171'], [1, 2, 'Mg', 12, '#fb923c'], [12, 2, 'Al', 13, '#34d399'], [13, 2, 'Si', 14, '#4ade80'], [14, 2, 'P', 15, '#38bdf8'], [15, 2, 'S', 16, '#38bdf8'], [16, 2, 'Cl', 17, '#facc15'], [17, 2, 'Ar', 18, '#a78bfa'],
    [0, 3, 'K', 19, '#f87171'], [1, 3, 'Ca', 20, '#fb923c'], [2, 3, 'Sc', 21, '#60a5fa'], [3, 3, 'Ti', 22, '#60a5fa'], [4, 3, 'V', 23, '#60a5fa'], [5, 3, 'Cr', 24, '#60a5fa'], [6, 3, 'Mn', 25, '#60a5fa'], [7, 3, 'Fe', 26, '#60a5fa'], [8, 3, 'Co', 27, '#60a5fa'], [9, 3, 'Ni', 28, '#60a5fa'], [10, 3, 'Cu', 29, '#60a5fa'], [11, 3, 'Zn', 30, '#60a5fa'], [12, 3, 'Ga', 31, '#34d399'], [13, 3, 'Ge', 32, '#4ade80'], [14, 3, 'As', 33, '#4ade80'], [15, 3, 'Se', 34, '#38bdf8'], [16, 3, 'Br', 35, '#facc15'], [17, 3, 'Kr', 36, '#a78bfa'],
    [0, 4, 'Rb', 37, '#f87171'], [1, 4, 'Sr', 38, '#fb923c'], [2, 4, 'Y', 39, '#60a5fa'], [3, 4, 'Zr', 40, '#60a5fa'], [4, 4, 'Nb', 41, '#60a5fa'], [5, 4, 'Mo', 42, '#60a5fa'], [6, 4, 'Tc', 43, '#60a5fa'], [7, 4, 'Ru', 44, '#60a5fa'], [8, 4, 'Rh', 45, '#60a5fa'], [9, 4, 'Pd', 46, '#60a5fa'], [10, 4, 'Ag', 47, '#60a5fa'], [11, 4, 'Cd', 48, '#60a5fa'], [12, 4, 'In', 49, '#34d399'], [13, 4, 'Sn', 50, '#34d399'], [14, 4, 'Sb', 51, '#4ade80'], [15, 4, 'Te', 52, '#4ade80'], [16, 4, 'I', 53, '#facc15'], [17, 4, 'Xe', 54, '#a78bfa'],
    [0, 5, 'Cs', 55, '#f87171'], [1, 5, 'Ba', 56, '#fb923c'], [2, 5, 'La', 57, '#f472b6'], [3, 5, 'Hf', 72, '#60a5fa'], [4, 5, 'Ta', 73, '#60a5fa'], [5, 5, 'W', 74, '#60a5fa'], [6, 5, 'Re', 75, '#60a5fa'], [7, 5, 'Os', 76, '#60a5fa'], [8, 5, 'Ir', 77, '#60a5fa'], [9, 5, 'Pt', 78, '#60a5fa'], [10, 5, 'Au', 79, '#60a5fa'], [11, 5, 'Hg', 80, '#60a5fa'], [12, 5, 'Tl', 81, '#34d399'], [13, 5, 'Pb', 82, '#34d399'], [14, 5, 'Bi', 83, '#34d399'], [15, 5, 'Po', 84, '#4ade80'], [16, 5, 'At', 85, '#facc15'], [17, 5, 'Rn', 86, '#a78bfa'],
  ]

  elements.forEach(([col, row, sym, num, color]) => {
    const x = startX + col * cellW
    const y = startY + row * cellH
    ctx.fillStyle = color
    ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4)
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 1.5
    ctx.strokeRect(x + 2, y + 2, cellW - 4, cellH - 4)

    ctx.fillStyle = '#0f172a'
    ctx.textAlign = 'left'
    ctx.font = 'bold 11px system-ui, sans-serif'
    ctx.fillText(String(num), x + 6, y + 15)

    ctx.textAlign = 'center'
    ctx.font = '900 20px system-ui, sans-serif'
    ctx.fillText(sym, x + cellW / 2, y + 40)
  })

  const legend: Array<[string, string]> = [
    ['Щелочные', '#f87171'],
    ['Щёл.-зем.', '#fb923c'],
    ['Переходные', '#60a5fa'],
    ['Неметаллы', '#38bdf8'],
    ['Галогены', '#facc15'],
    ['Благородные', '#a78bfa'],
  ]
  legend.forEach(([lbl, col], i) => {
    const lx = 70 + i * 150
    ctx.fillStyle = col
    ctx.fillRect(lx, 468, 22, 22)
    ctx.strokeStyle = '#0f172a'
    ctx.strokeRect(lx, 468, 22, 22)
    ctx.fillStyle = '#1e293b'
    ctx.textAlign = 'left'
    ctx.font = 'bold 16px system-ui, sans-serif'
    ctx.fillText(lbl, lx + 30, 485)
  })

  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(62, 514, 900, 44)
  ctx.fillStyle = '#334155'
  ctx.textAlign = 'center'
  ctx.font = 'bold 18px system-ui, sans-serif'
  ctx.fillText('Окраска пламени:  Na⁺ — жёлтый   ·   Cu²⁺ — зелёный   ·   K⁺ — фиолетовый   ·   Ca²⁺ — кирпично-красный', 512, 542)

  return toTexture(c, true)
}

/** Ceramic tiled lab bench top texture */
export function makeLabTileTexture(dark = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  const rng = mulberry32(dark ? 911 : 404)

  ctx.fillStyle = dark ? '#182234' : '#e6edf5'
  ctx.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 1800; i++) {
    const x = rng() * 512
    const y = rng() * 512
    const alpha = rng() * 0.08
    ctx.fillStyle = dark ? `rgba(255,255,255,${alpha})` : `rgba(15,23,42,${alpha})`
    ctx.fillRect(x, y, 2, 2)
  }

  ctx.strokeStyle = dark ? '#0f172a' : '#cbd5e1'
  ctx.lineWidth = 3
  for (let k = 0; k <= 4; k++) {
    const p = k * 128
    ctx.beginPath()
    ctx.moveTo(p, 0)
    ctx.lineTo(p, 512)
    ctx.moveTo(0, p)
    ctx.lineTo(512, p)
    ctx.stroke()
  }

  const tex = toTexture(c, true)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 3)
  return tex
}

/** Reagent shelf bottle label */
export function makeBottleLabelTexture(formula: string, name: string, accentHex = '#4f46e5'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128)
  ctx.fillStyle = '#fffdf7'
  ctx.fillRect(0, 0, 256, 128)
  ctx.fillStyle = accentHex
  ctx.fillRect(0, 0, 256, 22)
  ctx.strokeStyle = '#0f172a'
  ctx.lineWidth = 4
  ctx.strokeRect(4, 4, 248, 120)

  ctx.fillStyle = '#0f172a'
  ctx.textAlign = 'center'
  ctx.font = '900 40px system-ui, sans-serif'
  ctx.fillText(formula, 128, 72)

  ctx.fillStyle = '#475569'
  ctx.font = 'bold 18px system-ui, sans-serif'
  ctx.fillText(name, 128, 108)
  return toTexture(c, true)
}

/** Front voltage label plate for the 3D battery */
export function makeBatteryLabelTexture(voltage: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 192)
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 256, 192)
  ctx.fillStyle = '#f59e0b'
  ctx.fillRect(0, 0, 256, 36)
  ctx.fillStyle = '#0f172a'
  ctx.font = '900 20px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('EDU-LAB POWER', 128, 25)

  ctx.fillStyle = '#f8fafc'
  ctx.font = '900 54px system-ui, sans-serif'
  ctx.fillText(`${voltage} В`, 128, 118)

  ctx.fillStyle = '#ef4444'
  ctx.font = '900 28px system-ui, sans-serif'
  ctx.fillText('+', 44, 168)
  ctx.fillStyle = '#94a3b8'
  ctx.fillText('−', 212, 168)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 16px system-ui, sans-serif'
  ctx.fillText('DC SOURCE', 128, 166)
  return toTexture(c, true)
}

/** Saturn multi-band radial ring texture (alpha + color) */
export function makeSaturnRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 32)
  ctx.clearRect(0, 0, 512, 32)
  for (let x = 0; x < 512; x++) {
    const t = x / 511
    let alpha = 0
    let r = 238
    let g = 216
    let b = 165
    if (t < 0.08) {
      alpha = 0
    } else if (t < 0.24) {
      alpha = 0.28 + Math.sin(t * 95) * 0.06
      r = 190
      g = 172
      b = 142
    } else if (t < 0.62) {
      alpha = 0.85 + Math.sin(t * 140) * 0.1
      r = 248
      g = 228
      b = 178
    } else if (t < 0.70) {
      alpha = 0.05
    } else if (t < 0.94) {
      alpha = 0.68 + Math.sin(t * 180) * 0.09
      r = 226
      g = 205
      b = 162
      if (t > 0.85 && t < 0.875) alpha = 0.12
    } else {
      alpha = 0
    }
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`
    ctx.fillRect(x, 0, 1, 32)
  }
  return toTexture(c, true)
}

/** Procedural equirectangular planetary textures for SolarSystemLab3D */
export function makePlanetTexture(id: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256)
  const rng = mulberry32(id.split('').reduce((s, ch) => s * 31 + ch.charCodeAt(0), 17))

  if (id === 'sun') {
    ctx.fillStyle = '#f97316'
    ctx.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 650; i++) {
      const x = rng() * 512
      const y = rng() * 256
      const rad = 4 + rng() * 20
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
      const hot = rng() > 0.25
      g.addColorStop(0, hot ? 'rgba(255,251,210,0.82)' : 'rgba(180,52,12,0.55)')
      g.addColorStop(1, 'rgba(249,115,22,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
    }
    return toTexture(c, true)
  }

  if (id === 'earth') {
    const ocean = ctx.createLinearGradient(0, 0, 0, 256)
    ocean.addColorStop(0, '#0c4a6e')
    ocean.addColorStop(0.5, '#1d4ed8')
    ocean.addColorStop(1, '#0c4a6e')
    ctx.fillStyle = ocean
    ctx.fillRect(0, 0, 512, 256)

    const drawContinent = (cx: number, cy: number, rx: number, ry: number, blobs: number, col: string) => {
      for (let i = 0; i < blobs; i++) {
        const x = cx + (rng() - 0.5) * rx * 1.4
        const y = cy + (rng() - 0.5) * ry * 1.3
        const br = 10 + rng() * Math.min(rx, ry) * 0.72
        ctx.fillStyle = rng() > 0.7 ? '#a3b18a' : col
        ctx.beginPath()
        ctx.ellipse(x, y, br * 1.25, br * 0.85, rng() * Math.PI, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    drawContinent(122, 92, 42, 34, 18, '#2d6a4f')
    drawContinent(154, 174, 28, 42, 14, '#40916c')
    drawContinent(305, 86, 86, 36, 30, '#3a7d44')
    drawContinent(285, 152, 38, 44, 16, '#c29b61')
    drawContinent(418, 182, 26, 20, 10, '#c77d48')

    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, 512, 20)
    ctx.fillRect(0, 236, 512, 20)
    for (let i = 0; i < 40; i++) {
      ctx.beginPath()
      ctx.arc(rng() * 512, 18 + rng() * 8, 5 + rng() * 10, 0, Math.PI * 2)
      ctx.arc(rng() * 512, 238 - rng() * 8, 5 + rng() * 10, 0, Math.PI * 2)
      ctx.fill()
    }
    return toTexture(c, true)
  }

  if (id === 'earth_clouds') {
    ctx.clearRect(0, 0, 512, 256)
    for (let i = 0; i < 180; i++) {
      const x = rng() * 512
      const y = 20 + rng() * 216
      const w = 18 + rng() * 52
      const h = 6 + rng() * 16
      ctx.fillStyle = `rgba(255,255,255,${(0.18 + rng() * 0.38).toFixed(2)})`
      ctx.beginPath()
      ctx.ellipse(x, y, w, h, (rng() - 0.5) * 0.4, 0, Math.PI * 2)
      ctx.fill()
    }
    return toTexture(c, true)
  }

  if (id === 'jupiter') {
    const bands = [
      '#d4b483', '#b87d4b', '#e8d5b7', '#9c5a3c', '#e6cca5', '#c97b4b', '#f0dec2', '#a85f3a', '#dcb98a', '#8c5638', '#d4b483',
    ]
    for (let y = 0; y < 256; y++) {
      const idx = Math.floor((y / 256) * bands.length)
      ctx.fillStyle = bands[Math.min(bands.length - 1, idx)]
      ctx.fillRect(0, y, 512, 1)
    }
    for (let i = 0; i < 220; i++) {
      const y = rng() * 256
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,245,225,0.28)' : 'rgba(120,52,24,0.28)'
      ctx.lineWidth = 2 + rng() * 4
      ctx.beginPath()
      const sx = rng() * 512
      ctx.moveTo(sx, y)
      ctx.bezierCurveTo(sx + 30, y - 6, sx + 60, y + 6, sx + 95, y)
      ctx.stroke()
    }
    const grs = ctx.createRadialGradient(210, 168, 4, 210, 168, 34)
    grs.addColorStop(0, '#c2410c')
    grs.addColorStop(0.65, '#ea580c')
    grs.addColorStop(1, 'rgba(234,88,12,0)')
    ctx.fillStyle = grs
    ctx.beginPath()
    ctx.ellipse(210, 168, 36, 22, 0, 0, Math.PI * 2)
    ctx.fill()
    return toTexture(c, true)
  }

  if (id === 'saturn') {
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#bfa77a')
    g.addColorStop(0.22, '#e8d5a3')
    g.addColorStop(0.45, '#f5e4b8')
    g.addColorStop(0.58, '#d9bd86')
    g.addColorStop(0.78, '#ebd9a8')
    g.addColorStop(1, '#ab9366')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 256)
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,235,0.12)' : 'rgba(130,98,52,0.1)'
      ctx.fillRect(0, y, 512, 2)
    }
    return toTexture(c, true)
  }

  if (id === 'mars') {
    ctx.fillStyle = '#c25934'
    ctx.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 160; i++) {
      const x = rng() * 512
      const y = rng() * 256
      const rad = 8 + rng() * 34
      ctx.fillStyle = rng() > 0.5 ? 'rgba(124,45,18,0.32)' : 'rgba(234,138,85,0.28)'
      ctx.beginPath()
      ctx.ellipse(x, y, rad * 1.4, rad, rng(), 0, Math.PI * 2)
      ctx.fill()
    }
    for (let i = 0; i < 65; i++) {
      const x = rng() * 512
      const y = 24 + rng() * 208
      const r = 2 + rng() * 8
      ctx.strokeStyle = 'rgba(67,20,7,0.45)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(248,250,252,0.88)'
    ctx.fillRect(0, 0, 512, 12)
    ctx.fillRect(0, 244, 512, 12)
    return toTexture(c, true)
  }

  if (id === 'venus') {
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#c89b3c')
    g.addColorStop(0.5, '#f3d078')
    g.addColorStop(1, '#b8862e')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 120; i++) {
      const y = rng() * 256
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,215,0.24)' : 'rgba(161,98,7,0.18)'
      ctx.beginPath()
      ctx.ellipse(rng() * 512, y, 40 + rng() * 80, 5 + rng() * 10, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    return toTexture(c, true)
  }

  if (id === 'uranus') {
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#a5f3fc')
    g.addColorStop(0.45, '#38bdf8')
    g.addColorStop(1, '#0284c7')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 256)
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      ctx.fillRect(0, y, 512, 2)
    }
    return toTexture(c, true)
  }

  if (id === 'neptune') {
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#1e3a8a')
    g.addColorStop(0.5, '#2563eb')
    g.addColorStop(1, '#172554')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rng() > 0.75 ? 'rgba(186,230,253,0.34)' : 'rgba(30,58,138,0.35)'
      ctx.fillRect(rng() * 512, rng() * 256, 30 + rng() * 75, 2 + rng() * 3)
    }
    ctx.fillStyle = 'rgba(15,23,66,0.62)'
    ctx.beginPath()
    ctx.ellipse(310, 150, 28, 16, 0, 0, Math.PI * 2)
    ctx.fill()
    return toTexture(c, true)
  }

  // Mercury & Moon
  ctx.fillStyle = id === 'moon' ? '#cbd5e1' : '#8c8881'
  ctx.fillRect(0, 0, 512, 256)
  for (let i = 0; i < 120; i++) {
    const x = rng() * 512
    const y = rng() * 256
    const r = 6 + rng() * 28
    ctx.fillStyle = rng() > 0.5 ? 'rgba(71,85,105,0.28)' : 'rgba(241,245,249,0.2)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 140; i++) {
    const x = rng() * 512
    const y = 10 + rng() * 236
    const r = 2 + rng() * 10
    ctx.fillStyle = 'rgba(51,65,85,0.35)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(248,250,252,0.45)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(x - 0.5, y - 0.5, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  return toTexture(c, true)
}

/** High-resolution botanical tree cross-section with EXACT countable annual growth rings */
export function makeTreeRingsTexture(
  age: number,
  droughtYears: number[] = [],
  showGuides = true,
): THREE.CanvasTexture {
  const size = 1024
  const [c, ctx] = makeCanvas(size, size)
  const cx = size / 2
  const cy = size / 2
  const rng = mulberry32(age * 131 + 7)
  const droughtSet = new Set(droughtYears)

  ctx.clearRect(0, 0, size, size)

  const wobble = (ang: number, amp: number) =>
    1 + amp * (Math.sin(ang * 3 + 0.5) * 0.5 + Math.cos(ang * 5 - 0.8) * 0.35 + Math.sin(ang * 7) * 0.15)

  const traceRingPath = (radius: number, amp = 0.018) => {
    ctx.beginPath()
    const steps = 128
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const r = radius * wobble(a, amp)
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
  }

  // 1. Outer rugged dark brown bark (Кора)
  traceRingPath(496, 0.028)
  ctx.fillStyle = '#3e2718'
  ctx.fill()
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2 + rng() * 0.05
    ctx.strokeStyle = '#24150c'
    ctx.lineWidth = 3 + rng() * 4
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * 452, cy + Math.sin(a) * 452)
    ctx.lineTo(cx + Math.cos(a) * 504, cy + Math.sin(a) * 504)
    ctx.stroke()
  }

  // 2. Phloem (Луб)
  traceRingPath(454, 0.02)
  ctx.fillStyle = '#a06035'
  ctx.fill()

  // 3. Cambium (Камбий)
  traceRingPath(436, 0.018)
  ctx.fillStyle = '#a3c96e'
  ctx.fill()

  // 4. Sapwood (Заболонь)
  traceRingPath(426, 0.018)
  ctx.fillStyle = '#ebd0a2'
  ctx.fill()

  // 5. Heartwood core (Ядро)
  const heartR = 426 * 0.56
  traceRingPath(heartR, 0.018)
  const hg = ctx.createRadialGradient(cx, cy, 12, cx, cy, heartR)
  hg.addColorStop(0, '#9a6234')
  hg.addColorStop(0.7, '#b97f47')
  hg.addColorStop(1, '#d9b179')
  ctx.fillStyle = hg
  ctx.fill()

  // 6. Exact countable annual rings (narrower on drought years)
  const weights: number[] = []
  let totalW = 0
  for (let yr = 1; yr <= age; yr++) {
    const isDrought = droughtSet.has(yr)
    const w = isDrought ? 0.45 : 0.92 + rng() * 0.34
    weights.push(w)
    totalW += w
  }

  const pithR = 16
  const maxWoodR = 420
  let acc = 0
  const ringRadii: number[] = []
  for (let yr = 1; yr <= age; yr++) {
    acc += weights[yr - 1]
    const r = pithR + (acc / totalW) * (maxWoodR - pithR)
    ringRadii.push(r)
    const isDrought = droughtSet.has(yr)
    traceRingPath(r, 0.015)
    ctx.strokeStyle = isDrought ? '#4a1d08' : '#7c4820'
    ctx.lineWidth = Math.max(1.8, Math.min(4.6, (maxWoodR / Math.max(8, age)) * (isDrought ? 0.25 : 0.17)))
    ctx.stroke()
  }

  // 7. Medullary rays
  ctx.strokeStyle = 'rgba(110, 62, 24, 0.15)'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * pithR, cy + Math.sin(a) * pithR)
    ctx.lineTo(cx + Math.cos(a) * 424, cy + Math.sin(a) * 424)
    ctx.stroke()
  }

  // 8. Central Pith (Сердцевина)
  ctx.fillStyle = '#5c3317'
  ctx.beginPath()
  ctx.arc(cx, cy, pithR, 0, Math.PI * 2)
  ctx.fill()

  // 9. Optional radial counting ruler line
  if (showGuides) {
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.72)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + maxWoodR + 12, cy)
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let yr = 1; yr <= age; yr++) {
      const r = ringRadii[yr - 1]
      const isMark = yr === age || yr % 5 === 0 || (age <= 12 && yr % 2 === 0)
      if (isMark) {
        ctx.fillStyle = '#dc2626'
        ctx.beginPath()
        ctx.arc(cx + r, cy, 5.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#0f172a'
        ctx.font = '900 20px system-ui, sans-serif'
        ctx.fillText(String(yr), cx + r, cy - 20)
      }
    }
  }

  return toTexture(c, true)
}

/** Layered soil cross-section texture for underground root cutaway */
export function makeSoilCutawayTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  const rng = mulberry32(773)
  const grad = ctx.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0.0, '#3f6212')
  grad.addColorStop(0.08, '#422006')
  grad.addColorStop(0.35, '#5c3418')
  grad.addColorStop(0.72, '#784826')
  grad.addColorStop(1.0, '#57534e')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 1600; i++) {
    const x = rng() * 512
    const y = 30 + rng() * 482
    const r = 1 + rng() * (y > 350 ? 6 : 3)
    ctx.fillStyle = rng() > 0.5 ? 'rgba(28, 25, 23, 0.25)' : 'rgba(214, 180, 140, 0.18)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  return toTexture(c, true)
}

/** High-detail ATX Motherboard PCB trace & silkscreen texture */
export function makeMotherboardPcbTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 560)
  ctx.fillStyle = '#0c1c18'
  ctx.fillRect(0, 0, 512, 560)

  ctx.strokeStyle = 'rgba(52, 211, 153, 0.24)'
  ctx.lineWidth = 2
  for (let i = 0; i < 14; i++) {
    const y = 115 + i * 11
    ctx.beginPath()
    ctx.moveTo(220, y)
    ctx.lineTo(310, y)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.26)'
  for (let i = 0; i < 12; i++) {
    const x = 135 + i * 10
    ctx.beginPath()
    ctx.moveTo(x, 225)
    ctx.lineTo(x, 385)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)'
  for (let i = 0; i < 10; i++) {
    ctx.beginPath()
    ctx.moveTo(210 + i * 12, 395)
    ctx.lineTo(335 + i * 8, 435)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(226, 232, 240, 0.82)'
  ctx.font = 'bold 14px monospace'
  ctx.fillText('EDU-Z790 PRO', 28, 34)
  ctx.font = 'bold 11px monospace'
  ctx.fillText('LGA1700 CPU', 150, 96)
  ctx.fillText('DDR5 DUAL CH', 330, 96)
  ctx.fillText('M.2 NVMe PCIe 5.0', 110, 290)
  ctx.fillText('PCIe x16 GPU', 115, 366)
  ctx.fillText('CHIPSET', 345, 422)
  ctx.fillText('24-PIN ATX', 418, 220)

  for (const [mx, my] of [
    [22, 22], [490, 22], [22, 538], [490, 538], [256, 22], [256, 538],
  ]) {
    ctx.strokeStyle = '#fbbf24'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(mx, my, 8, 0, Math.PI * 2)
    ctx.stroke()
  }

  return toTexture(c, true)
}

/** Laser-etched nickel CPU Heatspreader plate */
export function makeCpuIhsTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  const g = ctx.createLinearGradient(0, 0, 256, 256)
  g.addColorStop(0, '#cbd5e1')
  g.addColorStop(0.5, '#f1f5f9')
  g.addColorStop(1, '#94a3b8')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = '#64748b'
  ctx.lineWidth = 8
  ctx.strokeRect(10, 10, 236, 236)

  ctx.fillStyle = '#1e293b'
  ctx.textAlign = 'center'
  ctx.font = '900 28px system-ui, sans-serif'
  ctx.fillText('EDU-CORE', 128, 86)
  ctx.font = '800 34px monospace'
  ctx.fillStyle = '#0284c7'
  ctx.fillText('i9 · 5.4GHz', 128, 136)
  ctx.fillStyle = '#334155'
  ctx.font = 'bold 18px monospace'
  ctx.fillText('16 CORES · 3nm', 128, 178)
  ctx.font = 'bold 14px monospace'
  ctx.fillText('▲ PIN 1', 54, 228)
  return toTexture(c, true)
}

/** PSU side specification plate */
export function makePsuLabelTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(320, 160)
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 320, 160)
  ctx.fillStyle = '#f59e0b'
  ctx.fillRect(0, 0, 320, 14)
  ctx.fillRect(0, 146, 320, 14)
  ctx.fillStyle = '#f8fafc'
  ctx.font = '900 30px system-ui, sans-serif'
  ctx.fillText('EDU-POWER 750W', 22, 66)
  ctx.fillStyle = '#fbbf24'
  ctx.font = '800 20px monospace'
  ctx.fillText('80+ GOLD MODULAR', 22, 104)
  ctx.fillStyle = '#94a3b8'
  ctx.font = 'bold 15px monospace'
  ctx.fillText('+12V 62A · +5V 20A · +3.3V', 22, 132)
  return toTexture(c, true)
}

/** Calm, realistic fine-grained oak bark color + bump map pair (no high-contrast zebra stripes!) */
export function makeOakBarkTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [cCol, ctxC] = makeCanvas(512, 512)
  const [cBmp, ctxB] = makeCanvas(512, 512)
  const rng = mulberry32(31415)

  // Warm muted oak grey-brown base
  ctxC.fillStyle = '#4e3c2e'
  ctxC.fillRect(0, 0, 512, 512)
  ctxB.fillStyle = '#828282'
  ctxB.fillRect(0, 0, 512, 512)

  // Subtle organic mottled base variation (prevents vertical stripe repetition)
  for (let i = 0; i < 180; i++) {
    const x = rng() * 512
    const y = rng() * 512
    const rx = 10 + rng() * 24
    const ry = 28 + rng() * 70
    ctxC.fillStyle = rng() > 0.5 ? 'rgba(60, 44, 32, 0.24)' : 'rgba(104, 84, 66, 0.20)'
    ctxC.beginPath()
    ctxC.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.2, 0, Math.PI * 2)
    ctxC.fill()
  }

  // Fine braided vertical bark plates & narrow natural fissures
  for (let i = 0; i < 220; i++) {
    const x = rng() * 512
    const w = 1.5 + rng() * 4.5
    const isCrevice = rng() > 0.45
    ctxC.strokeStyle = isCrevice
      ? `rgba(38, 27, 19, ${(0.28 + rng() * 0.28).toFixed(2)})`
      : `rgba(112, 92, 74, ${(0.20 + rng() * 0.22).toFixed(2)})`
    ctxB.strokeStyle = isCrevice ? 'rgba(42, 42, 42, 0.58)' : 'rgba(208, 208, 208, 0.52)'
    ctxC.lineWidth = w
    ctxB.lineWidth = w
    ctxC.beginPath()
    ctxB.beginPath()
    let cx = x
    const yStart = rng() * 240
    const yEnd = Math.min(512, yStart + 140 + rng() * 340)
    ctxC.moveTo(cx, yStart)
    ctxB.moveTo(cx, yStart)
    for (let y = yStart + 24; y <= yEnd; y += 24) {
      cx += (rng() - 0.5) * 8
      ctxC.lineTo(cx, y)
      ctxB.lineTo(cx, y)
    }
    ctxC.stroke()
    ctxB.stroke()
  }

  // Subtle horizontal bark scales & soft mossy lichen flecks
  for (let i = 0; i < 260; i++) {
    const x = rng() * 512
    const y = rng() * 512
    const len = 5 + rng() * 14
    ctxC.strokeStyle = rng() > 0.88 ? 'rgba(92, 118, 66, 0.28)' : 'rgba(34, 24, 16, 0.24)'
    ctxC.lineWidth = 1.2 + rng() * 1.4
    ctxC.beginPath()
    ctxC.moveTo(x, y)
    ctxC.lineTo(x + len, y + (rng() - 0.5) * 3)
    ctxC.stroke()
  }

  const map = toTexture(cCol, true)
  const bumpMap = toTexture(cBmp, false)
  ;[map, bumpMap].forEach((t) => {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(3, 3)
  })
  return { map, bumpMap }
}

/** Alpha-cutout 512x512 oak twig cluster with 15 realistic lobed oak leaves (tinted via InstancedMesh color!) */
export function makeOakFoliageClusterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  ctx.clearRect(0, 0, 512, 512)

  // Delicate dark woody central twig & side petioles
  ctx.strokeStyle = '#5a4636'
  ctx.lineCap = 'round'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(256, 488)
  ctx.quadraticCurveTo(252, 320, 258, 128)
  ctx.stroke()

  const drawOakLeaf = (cx: number, cy: number, ang: number, len: number, wid: number, shade: number) => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(ang)

    // Petiole stem
    ctx.strokeStyle = 'rgba(130, 140, 118, 0.9)'
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.moveTo(0, 8)
    ctx.lineTo(0, -len * 0.14)
    ctx.stroke()

    // Characteristic multi-lobed oak leaf silhouette!
    ctx.beginPath()
    ctx.moveTo(0, 0)
    // Right side lobes (bottom to tip)
    ctx.bezierCurveTo(wid * 0.35, -len * 0.12, wid * 0.85, -len * 0.18, wid * 0.62, -len * 0.34)
    ctx.bezierCurveTo(wid * 0.42, -len * 0.38, wid * 1.05, -len * 0.46, wid * 0.82, -len * 0.62)
    ctx.bezierCurveTo(wid * 0.56, -len * 0.68, wid * 0.86, -len * 0.78, wid * 0.46, -len * 0.88)
    ctx.bezierCurveTo(wid * 0.25, -len * 0.96, wid * 0.14, -len * 1.02, 0, -len)
    // Left side lobes (tip to bottom)
    ctx.bezierCurveTo(-wid * 0.14, -len * 1.02, -wid * 0.25, -len * 0.96, -wid * 0.46, -len * 0.88)
    ctx.bezierCurveTo(-wid * 0.86, -len * 0.78, -wid * 0.56, -len * 0.68, -wid * 0.82, -len * 0.62)
    ctx.bezierCurveTo(-wid * 1.05, -len * 0.46, -wid * 0.42, -len * 0.38, -wid * 0.62, -len * 0.34)
    ctx.bezierCurveTo(-wid * 0.85, -len * 0.18, -wid * 0.35, -len * 0.12, 0, 0)
    ctx.closePath()

    // Subtle tonal depth gradient in light neutral grayscale (multiplied by instanceColor!)
    const lo = Math.round(168 * shade)
    const hi = Math.min(255, Math.round(252 * shade))
    const lg = ctx.createLinearGradient(0, 0, 0, -len)
    lg.addColorStop(0, `rgb(${lo},${Math.min(255, lo + 12)},${lo})`)
    lg.addColorStop(0.55, `rgb(${Math.round((lo + hi) * 0.52)},${Math.min(255, Math.round((lo + hi) * 0.55))},${Math.round((lo + hi) * 0.49)})`)
    lg.addColorStop(1, `rgb(${hi},${hi},${Math.max(0, hi - 8)})`)
    ctx.fillStyle = lg
    ctx.fill()

    // Subtle darker edge contour so overlapping leaves separate cleanly
    ctx.strokeStyle = `rgba(60, 72, 54, 0.35)`
    ctx.lineWidth = 2.2
    ctx.stroke()

    // Crisp central midrib + lateral lobe veins
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(0, -4)
    ctx.lineTo(0, -len * 0.92)
    ctx.stroke()
    ctx.lineWidth = 1.4
    ctx.strokeStyle = 'rgba(235, 245, 225, 0.36)'
    for (const [vy, vx] of [
      [-len * 0.25, wid * 0.5],
      [-len * 0.52, wid * 0.68],
      [-len * 0.78, wid * 0.44],
    ]) {
      ctx.beginPath()
      ctx.moveTo(0, vy + 10)
      ctx.lineTo(vx, vy - 8)
      ctx.moveTo(0, vy + 10)
      ctx.lineTo(-vx, vy - 8)
      ctx.stroke()
    }
    ctx.restore()
  }

  // 15 overlapping oak leaves fanning organically around the twig cluster (back shaded -> front bright)
  const leaves: Array<[number, number, number, number, number, number]> = [
    [248, 420, -1.18, 128, 56, 0.76],
    [268, 415, 1.15, 130, 56, 0.78],
    [215, 360, -1.42, 138, 60, 0.80],
    [298, 355, 1.38, 136, 58, 0.82],
    [186, 295, -0.95, 146, 62, 0.85],
    [325, 290, 0.92, 144, 62, 0.86],
    [250, 325, -0.35, 148, 64, 0.88],
    [266, 320, 0.42, 146, 62, 0.90],
    [172, 220, -0.78, 138, 58, 0.92],
    [340, 218, 0.74, 136, 58, 0.92],
    [224, 240, -0.45, 152, 64, 0.96],
    [290, 236, 0.46, 150, 64, 0.97],
    [218, 175, -0.28, 136, 56, 1.0],
    [294, 172, 0.30, 134, 56, 1.0],
    [256, 165, 0.02, 146, 60, 1.02],
  ]
  for (const [lx, ly, ang, len, wid, sh] of leaves) {
    drawOakLeaf(lx, ly, ang, len, wid, sh)
  }

  return toTexture(c, true)
}

/** Crisp botanical veined leaf texture (kept for backwards compatibility) */
export function makeLeafBladeTexture(): THREE.CanvasTexture {
  return makeOakFoliageClusterTexture()
}

/** National-Geographic style 1024x768 geological cross-section texture for Volcano cutaway face (wavy basalt/tuff/ash strata!) */
export function makeVolcanoCrossSectionTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 768)
  const rng = mulberry32(9091)

  // Deep fractured dark basalt lithosphere background
  ctx.fillStyle = '#1f1a18'
  ctx.fillRect(0, 0, 1024, 768)

  // 11 undulating tilted volcanic strata bands — painted TOP-DOWN so every geological stratum stays crisp & visible!
  const layers = [
    { y: 45, col: '#2c2624', amp: 12, dip: 105 },
    { y: 110, col: '#6e432b', amp: 14, dip: 95 },
    { y: 175, col: '#342d2a', amp: 16, dip: 82 },
    { y: 240, col: '#804c30', amp: 18, dip: 68 },
    { y: 305, col: '#282322', amp: 18, dip: 56 },
    { y: 370, col: '#694430', amp: 20, dip: 44 },
    { y: 435, col: '#3a322e', amp: 18, dip: 34 },
    { y: 500, col: '#78452a', amp: 20, dip: 26 },
    { y: 565, col: '#262221', amp: 16, dip: 18 },
    { y: 630, col: '#573a29', amp: 16, dip: 14 },
    { y: 695, col: '#1f1b19', amp: 14, dip: 10 },
  ]

  for (const ly of layers) {
    ctx.fillStyle = ly.col
    ctx.beginPath()
    ctx.moveTo(0, 768)
    for (let x = 0; x <= 1024; x += 16) {
      const nx = (x - 512) / 512 // -1..+1 (0 is central vent!)
      // Strata arch UP toward the volcanic cone center and droop slightly at flanks!
      const coneArch = -Math.exp(-nx * nx * 2.8) * ly.dip
      const wave = Math.sin(x * 0.022 + ly.y * 0.07) * ly.amp + Math.cos(x * 0.055) * 6
      ctx.lineTo(x, ly.y + coneArch + wave)
    }
    ctx.lineTo(1024, 768)
    ctx.closePath()
    ctx.fill()

    // Thin dark ash seam separating strata layers
    ctx.strokeStyle = 'rgba(15, 11, 10, 0.55)'
    ctx.lineWidth = 3
    ctx.stroke()
  }

  // Natural volcanic rock grain, dark fissures & mineral speckles
  for (let i = 0; i < 4200; i++) {
    const x = rng() * 1024
    const y = rng() * 768
    const r = 1 + rng() * 4.5
    ctx.fillStyle = rng() > 0.55 ? 'rgba(14, 10, 9, 0.34)' : 'rgba(160, 128, 102, 0.16)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Diagonal rock fractures radiating near the central conduit
  ctx.strokeStyle = 'rgba(12, 9, 8, 0.45)'
  for (let i = 0; i < 28; i++) {
    const sx = 240 + rng() * 540
    const sy = 120 + rng() * 560
    ctx.lineWidth = 1.2 + rng() * 2.2
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx + (rng() - 0.5) * 90, sy + (rng() - 0.5) * 70)
    ctx.stroke()
  }

  // Warm thermal glow baked subtly around bottom magma chamber & central conduit wall
  const heat = ctx.createRadialGradient(512, 650, 40, 512, 650, 290)
  heat.addColorStop(0, 'rgba(255, 92, 16, 0.52)')
  heat.addColorStop(0.55, 'rgba(180, 42, 8, 0.22)')
  heat.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = heat
  ctx.fillRect(0, 0, 1024, 768)

  const ventHeat = ctx.createLinearGradient(440, 0, 584, 0)
  ventHeat.addColorStop(0, 'rgba(0,0,0,0)')
  ventHeat.addColorStop(0.5, 'rgba(234, 88, 12, 0.28)')
  ventHeat.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = ventHeat
  ctx.fillRect(440, 0, 144, 650)

  return toTexture(c, true)
}

/** Rugged outer Stratovolcano basalt & ash slope texture (UV.y = 0 crater -> 1 outer base!) */
export function makeVolcanoSlopeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512)
  const rng = mulberry32(4411)

  // Elevation gradient: crater scorched rim -> dark grey basalt -> earthy volcanic foothill apron
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0.0, '#2a1d19')
  g.addColorStop(0.16, '#3a3432')
  g.addColorStop(0.45, '#2e2927')
  g.addColorStop(0.76, '#3b352c')
  g.addColorStop(1.0, '#364424')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1024, 512)

  // Radial eroded basalt ridges, dark cooled lava gullies & ash streaks running downslope
  for (let i = 0; i < 180; i++) {
    const x = rng() * 1024
    const w = 4 + rng() * 18
    const dark = rng() > 0.38
    ctx.strokeStyle = dark ? 'rgba(18, 15, 14, 0.42)' : 'rgba(110, 96, 86, 0.24)'
    ctx.lineWidth = w
    ctx.beginPath()
    let cx = x
    ctx.moveTo(cx, 0)
    for (let y = 32; y <= 512; y += 32) {
      cx += (rng() - 0.5) * 14
      ctx.lineTo(cx, y)
    }
    ctx.stroke()
  }

  // Subtle sulfur/ash rim highlights near the summit crater (y < 90)
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(180, 170, 156, 0.16)' : 'rgba(202, 138, 4, 0.12)'
    ctx.beginPath()
    ctx.ellipse(rng() * 1024, 15 + rng() * 75, 14 + rng() * 34, 6 + rng() * 18, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Coarse basalt scree & rocky pebbles
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(16, 14, 13, 0.35)' : 'rgba(148, 136, 124, 0.20)'
    ctx.fillRect(rng() * 1024, rng() * 512, 2 + rng() * 4, 2 + rng() * 4)
  }

  const tex = toTexture(c, true)
  tex.wrapS = THREE.RepeatWrapping
  return tex
}

/** Realistic incandescent molten magma with flowing bright rivers & jagged dark basalt crust cracks */
export function makeMoltenMagmaTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  const rng = mulberry32(6661)

  // Deep crimson-orange molten magma base
  const bg = ctx.createLinearGradient(0, 0, 512, 512)
  bg.addColorStop(0, '#c2250a')
  bg.addColorStop(0.5, '#ea580c')
  bg.addColorStop(1, '#991b1b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 512)

  // Turbulent glowing golden-white upward magma streams
  for (let i = 0; i < 42; i++) {
    let x = rng() * 512
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 251, 210, 0.72)' : 'rgba(251, 146, 60, 0.65)'
    ctx.lineWidth = 4 + rng() * 14
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, 0)
    for (let y = 32; y <= 512; y += 32) {
      x += (rng() - 0.5) * 28
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // Soft fiery hot-spots
  for (let i = 0; i < 48; i++) {
    const x = rng() * 512
    const y = rng() * 512
    const r = 18 + rng() * 44
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r)
    rg.addColorStop(0, 'rgba(255, 248, 185, 0.78)')
    rg.addColorStop(0.5, 'rgba(249, 115, 22, 0.42)')
    rg.addColorStop(1, 'rgba(185, 28, 28, 0)')
    ctx.fillStyle = rg
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Jagged cooling dark-crimson / charcoal magma crust veins (NO smooth polka-dots!)
  for (let i = 0; i < 38; i++) {
    let x = rng() * 512
    let y = rng() * 512
    ctx.strokeStyle = 'rgba(62, 12, 8, 0.55)'
    ctx.lineWidth = 2.5 + rng() * 6
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 44
      y += 14 + rng() * 32
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  const tex = toTexture(c, true)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** Soft volumetric billowy pyroclastic smoke/ash cloud puff sprite */
export function makeVolcanicSmokeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  ctx.clearRect(0, 0, 256, 256)
  const blobs = [
    [128, 128, 92, 0.82],
    [94, 114, 64, 0.65],
    [164, 118, 62, 0.65],
    [122, 88, 60, 0.62],
    [138, 158, 62, 0.6],
    [88, 148, 52, 0.5],
    [168, 152, 52, 0.5],
  ]
  for (const [bx, by, br, al] of blobs) {
    const g = ctx.createRadialGradient(bx, by, br * 0.12, bx, by, br)
    g.addColorStop(0, `rgba(225, 228, 234, ${al})`)
    g.addColorStop(0.55, `rgba(148, 156, 168, ${(al * 0.55).toFixed(2)})`)
    g.addColorStop(1, 'rgba(60, 65, 74, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(bx, by, br, 0, Math.PI * 2)
    ctx.fill()
  }
  return toTexture(c, true)
}
