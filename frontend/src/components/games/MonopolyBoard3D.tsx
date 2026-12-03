import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  BOARD_TILES, GROUP_META, getTileGridCoords,
  type MonoLang, type TileDef,
} from './kyrgyzMonopolyData'
import {
  calcRent, getPlayerDisplayName, type MonopolyState, type TileOwnership,
} from './kyrgyzMonopolyEngine'

export type CameraPreset = 'iso' | 'follow' | 'top'

interface Props {
  game: MonopolyState
  lang: MonoLang
  currency: string
  selectedTileId: number
  rollSeq: number
  rolling: boolean
  cameraPreset: CameraPreset
  stepMs: number
  diceDurationMs: number
  zoomCmd?: { seq: number; delta: number }
  resetViewSeq?: number
  onSelectTile: (tileId: number) => void
  onHoverTile?: (tileId: number | null) => void
  onWebGLFailed?: () => void
}

const TILE_STEP = 1.96
const TILE_SIZE = 1.84
const TILE_H = 0.26

function tileWorldPos(tileId: number): [number, number] {
  const { row, col } = getTileGridCoords(tileId)
  return [(col - 3.5) * TILE_STEP, (row - 3.5) * TILE_STEP]
}

// Порядок граней BoxGeometry в Three.js: 0:+X(3), 1:-X(4), 2:+Y(1), 3:-Y(6), 4:+Z(2), 5:-Z(5)
// С rotation.order = 'YXZ' углы (rx, rz) ставят нужную грань строго вверх (+Y) при любом повороте вокруг Y!
const DIE_TOP_ROT: Record<number, [number, number]> = {
  1: [0, 0],
  2: [-Math.PI / 2, 0],
  3: [0, Math.PI / 2],
  4: [0, -Math.PI / 2],
  5: [Math.PI / 2, 0],
  6: [Math.PI, 0],
}

const DIE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.27, 0.24], [0.73, 0.24], [0.27, 0.5], [0.73, 0.5], [0.27, 0.76], [0.73, 0.76]],
}

// ─── ВЫСОКОЧЁТКИЕ ПРОЦЕДУРНЫЕ ТЕКСТУРЫ ───────────────────────────────────────

function makeSkyBackdropTexture(a11yLight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!

  if (a11yLight) {
    const g = ctx.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, '#cbd5e1')
    g.addColorStop(1, '#f1f5f9')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 512)
  } else {
    // Богатый горный закат/сумерки Тянь-Шаня вместо глухой темноты
    const g = ctx.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, '#04131c')
    g.addColorStop(0.38, '#082630')
    g.addColorStop(0.72, '#0c3534')
    g.addColorStop(1, '#061a19')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 512)

    // Тёплое золотое сияние за горами по центру
    const halo = ctx.createRadialGradient(256, 210, 20, 256, 210, 280)
    halo.addColorStop(0, 'rgba(250, 204, 21, 0.17)')
    halo.addColorStop(0.45, 'rgba(14, 165, 233, 0.11)')
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, 512, 512)

    // Нежные звёзды высокогорья в верхней части неба
    let seed = 4219
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
    for (let i = 0; i < 65; i++) {
      const sx = rand() * 512
      const sy = rand() * 210
      const r = 0.6 + rand() * 1.4
      ctx.fillStyle = `rgba(254, 249, 195, ${0.22 + rand() * 0.55})`
      ctx.beginPath()
      ctx.arc(sx, sy, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeCenterMeadowTexture(a11yLight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!

  // Сочный альпийский луг Жайлоо с градиентом глубины
  const rad = ctx.createRadialGradient(256, 270, 45, 256, 256, 330)
  if (a11yLight) {
    rad.addColorStop(0, '#bbf7d0')
    rad.addColorStop(0.65, '#86efac')
    rad.addColorStop(1, '#4ade80')
  } else {
    rad.addColorStop(0, '#0f4c3e')
    rad.addColorStop(0.55, '#0b382f')
    rad.addColorStop(1, '#072420')
  }
  ctx.fillStyle = rad
  ctx.fillRect(0, 0, 512, 512)

  // Декоративные топографические линии горной долины
  ctx.strokeStyle = a11yLight ? 'rgba(6, 78, 59, 0.16)' : 'rgba(52, 211, 153, 0.12)'
  ctx.lineWidth = 2
  for (let r = 115; r <= 245; r += 34) {
    ctx.beginPath()
    ctx.ellipse(256, 286, r * 1.06, r * 0.92, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Тёплая дорога Шёлкового пути вокруг золотой чаши
  ctx.strokeStyle = a11yLight ? 'rgba(180, 83, 9, 0.35)' : 'rgba(250, 204, 21, 0.25)'
  ctx.lineWidth = 10
  ctx.setLineDash([12, 10])
  ctx.beginPath()
  ctx.arc(256, 288, 146, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  // Золотой кыргызский орнамент Оюу в 4 углах внутреннего поля
  ctx.strokeStyle = a11yLight ? '#0f172a' : 'rgba(250, 204, 21, 0.55)'
  ctx.lineWidth = 5
  const corners = [
    [22, 22, 1, 1],
    [490, 22, -1, 1],
    [22, 490, 1, -1],
    [490, 490, -1, -1],
  ]
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + dy * 52)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx + dx * 52, cy)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(cx + dx * 22, cy + dy * 22, 10, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Внутренняя тонкая золотая рамка
  ctx.strokeStyle = a11yLight ? '#0f172a' : 'rgba(250, 204, 21, 0.38)'
  ctx.lineWidth = 4
  ctx.strokeRect(8, 8, 496, 496)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeGlowDotTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  g.addColorStop(0, 'rgba(254, 240, 138, 1)')
  g.addColorStop(0.45, 'rgba(250, 204, 21, 0.55)')
  g.addColorStop(1, 'rgba(250, 204, 21, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeDieFaceTexture(val: number, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  // Полированная слоновая кость с тёплым объёмом и двойной золотой фаской
  const grad = ctx.createLinearGradient(0, 0, 256, 256)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.55, '#f9f0dc')
  grad.addColorStop(1, '#e2caa0')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  // Внешняя золотая рамка
  ctx.strokeStyle = '#c58a24'
  ctx.lineWidth = 10
  ctx.strokeRect(7, 7, 242, 242)

  // Внутренний мягкий блик фаски
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)'
  ctx.lineWidth = 3
  ctx.strokeRect(18, 18, 220, 220)

  const pips = DIE_PIPS[val] || DIE_PIPS[1]
  const isOne = val === 1
  for (const [px, py] of pips) {
    const cx = px * 256
    const cy = py * 256
    const r = isOne ? 36 : 24
    // Светлое углубление вокруг точки
    ctx.beginPath()
    ctx.arc(cx + 2, cy + 2, r + 3, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
    ctx.fill()

    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    const pGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.12, cx, cy, r)
    if (isOne) {
      pGrad.addColorStop(0, '#fda4af')
      pGrad.addColorStop(0.55, '#e11d48')
      pGrad.addColorStop(1, '#881337')
    } else {
      pGrad.addColorStop(0, '#475569')
      pGrad.addColorStop(0.65, '#0f172a')
      pGrad.addColorStop(1, '#020617')
    }
    ctx.fillStyle = pGrad
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = Math.min(8, maxAniso)
  return tex
}

/** 512×512 кристально-чёткие текстуры клеток — названия и цены легко читаются даже на дальнем ряду! */
function makeTileTexture(
  tile: TileDef,
  lang: MonoLang,
  currency: string,
  own: TileOwnership | undefined,
  ownerColor: string | null,
  ownerEmoji: string | null,
  rentValue: number,
  jailooPot: number,
  a11yLight: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!

  const isSpecialCorner = tile.kind === 'start' || tile.kind === 'jailoo' || tile.kind === 'jail' || tile.kind === 'gotojail'

  // Градиентный фон карточки клетки
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512)
  if (a11yLight) {
    if (isSpecialCorner) {
      bgGrad.addColorStop(0, '#1d4ed8')
      bgGrad.addColorStop(1, '#1e3a8a')
    } else {
      bgGrad.addColorStop(0, '#ffffff')
      bgGrad.addColorStop(1, '#f1f5f9')
    }
  } else if (tile.kind === 'start') {
    bgGrad.addColorStop(0, '#059669')
    bgGrad.addColorStop(1, '#064e3b')
  } else if (tile.kind === 'jailoo') {
    bgGrad.addColorStop(0, '#b45309')
    bgGrad.addColorStop(1, '#78350f')
  } else if (tile.kind === 'gotojail') {
    bgGrad.addColorStop(0, '#0284c7')
    bgGrad.addColorStop(1, '#0c4a6e')
  } else if (tile.kind === 'jail') {
    bgGrad.addColorStop(0, '#be123c')
    bgGrad.addColorStop(1, '#881337')
  } else if (own?.mortgaged) {
    bgGrad.addColorStop(0, '#334155')
    bgGrad.addColorStop(1, '#1e293b')
  } else {
    bgGrad.addColorStop(0, '#123834')
    bgGrad.addColorStop(1, '#09211f')
  }
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, 512, 512)

  // Внутренняя золотая или владелецкая окантовка
  ctx.strokeStyle = a11yLight
    ? '#0f172a'
    : own && ownerColor && !own.mortgaged
    ? ownerColor
    : 'rgba(250, 204, 21, 0.6)'
  ctx.lineWidth = own && !own.mortgaged ? 18 : 11
  ctx.strokeRect(9, 9, 494, 494)

  // Яркая глянцевая цветная шапка региона
  if (tile.group) {
    ctx.fillStyle = GROUP_META[tile.group].hex
    ctx.fillRect(14, 14, 484, 96)
    const sheen = ctx.createLinearGradient(0, 14, 0, 110)
    sheen.addColorStop(0, 'rgba(255,255,255,0.32)')
    sheen.addColorStop(0.48, 'rgba(255,255,255,0.06)')
    sheen.addColorStop(1, 'rgba(0,0,0,0.18)')
    ctx.fillStyle = sheen
    ctx.fillRect(14, 14, 484, 96)
  }

  const darkBg = !a11yLight || isSpecialCorner

  // Крупный эмодзи локации
  ctx.font = '118px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(tile.icon, 256, tile.group ? 202 : 172)

  // Крупное контрастное название с мягкой обводкой для 100% читаемости издалека
  const label = tile.shortName[lang]
  const fontSize = label.length > 11 ? 50 : label.length > 8 ? 58 : 66
  ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`
  ctx.lineJoin = 'round'
  if (darkBg) {
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)'
    ctx.lineWidth = 10
    ctx.strokeText(label, 256, 324, 456)
  }
  ctx.fillStyle = darkBg ? '#fffbeb' : '#0f172a'
  ctx.fillText(label, 256, 324, 456)

  // Нижняя полоса: владелец + аренда, цена покупки или джекпот Жайлоо
  if (own && ownerColor) {
    ctx.fillStyle = own.mortgaged ? '#64748b' : ownerColor
    ctx.beginPath()
    ctx.roundRect(24, 392, 464, 92, 18)
    ctx.fill()
    ctx.fillStyle = '#020617'
    ctx.font = '900 48px ui-monospace, monospace'
    const tag = own.mortgaged ? 'ЗАЛОГ' : `${ownerEmoji || ''} ${rentValue} ${currency}`
    ctx.fillText(tag, 256, 440, 440)
  } else if (tile.price) {
    ctx.fillStyle = darkBg ? 'rgba(2, 6, 23, 0.55)' : 'rgba(15, 23, 42, 0.1)'
    ctx.beginPath()
    ctx.roundRect(42, 396, 428, 84, 18)
    ctx.fill()
    ctx.fillStyle = darkBg ? '#fde047' : '#0f172a'
    ctx.font = '900 50px ui-monospace, monospace'
    ctx.fillText(`${tile.price} ${currency}`, 256, 440, 404)
  } else if (tile.kind === 'jailoo') {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)'
    ctx.beginPath()
    ctx.roundRect(42, 396, 428, 84, 18)
    ctx.fill()
    ctx.fillStyle = '#fef08a'
    ctx.font = '900 50px ui-monospace, monospace'
    ctx.fillText(`+${jailooPot} ${currency}`, 256, 440, 404)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = Math.min(8, maxAniso)
  return tex
}

function makeBadgeSprite(emoji: string, bgHex: string, title?: string, subName?: string): THREE.Sprite {
  const canvas = document.createElement('canvas')
  if (title) {
    canvas.width = 420
    canvas.height = 196
    const ctx = canvas.getContext('2d')!

    // Мягкая тень под бейджем
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)'
    ctx.beginPath()
    ctx.roundRect(18, 18, 388, 108, 28)
    ctx.fill()

    // Основная плашка цвета активного игрока
    ctx.fillStyle = bgHex
    ctx.beginPath()
    ctx.roundRect(14, 10, 392, 108, 28)
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 8
    ctx.stroke()

    ctx.fillStyle = '#020617'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '900 38px system-ui, -apple-system, sans-serif'
    ctx.fillText(title, 210, subName ? 46 : 64, 360)

    if (subName) {
      ctx.font = '800 28px system-ui, -apple-system, sans-serif'
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)'
      ctx.fillText(subName, 210, 88, 360)
    }

    // Белая стрелка вниз точно на фишку
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(182, 124)
    ctx.lineTo(238, 124)
    ctx.lineTo(210, 174)
    ctx.closePath()
    ctx.fill()

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
    const sprite = new THREE.Sprite(mat)
    sprite.scale.set(2.9, 1.35, 1)
    return sprite
  } else {
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')!
    // Внешнее золотое кольцо медальона
    ctx.beginPath()
    ctx.arc(128, 128, 108, 0, Math.PI * 2)
    ctx.fillStyle = bgHex
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 14
    ctx.stroke()

    // Глянцевый верхний блик медальона
    const gloss = ctx.createLinearGradient(0, 24, 0, 140)
    gloss.addColorStop(0, 'rgba(255,255,255,0.45)')
    gloss.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gloss
    ctx.beginPath()
    ctx.arc(128, 108, 86, Math.PI, 0)
    ctx.fill()

    ctx.font = '126px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(emoji, 128, 136)

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
    const sprite = new THREE.Sprite(mat)
    sprite.scale.set(0.95, 0.95, 1)
    return sprite
  }
}

// ─── КЭШ ОБЩИХ 3D-ГЕОМЕТРИЙ И МАТЕРИАЛОВ (60 FPS + НОЛЬ УТЕЧЕК GPU) ─────────

const sharedYurtWallGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.25, 16)
const sharedYurtBandGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16)
const sharedYurtDomeGeo = new THREE.ConeGeometry(0.27, 0.23, 16)
const sharedYurtTundukGeo = new THREE.TorusGeometry(0.065, 0.018, 6, 14)
const sharedYurtDoorGeo = new THREE.BoxGeometry(0.08, 0.14, 0.06)
const sharedYurtBaseMat = new THREE.MeshStandardMaterial({ color: 0xfffbf2, roughness: 0.48 })
const sharedYurtRoofMat = new THREE.MeshStandardMaterial({ color: 0xf4e8d1, roughness: 0.46 })
const sharedYurtDoorMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75, emissive: 0xd97706, emissiveIntensity: 0.35 })
const sharedGoldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.82 })

const sharedHotelTowerGeo = new THREE.BoxGeometry(0.56, 0.92, 0.56)
const sharedHotelGlassGeo = new THREE.BoxGeometry(0.6, 0.58, 0.38)
const sharedHotelRoofGeo = new THREE.BoxGeometry(0.62, 0.08, 0.62)
const sharedHotelCrownGeo = new THREE.OctahedronGeometry(0.19)
const sharedHotelGlassMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  roughness: 0.12,
  metalness: 0.68,
  emissive: 0x0ea5e9,
  emissiveIntensity: 0.35,
})

const sharedOwnerBorderHGeo = new THREE.BoxGeometry(TILE_SIZE + 0.04, 0.045, 0.08)
const sharedOwnerBorderVGeo = new THREE.BoxGeometry(0.08, 0.045, TILE_SIZE + 0.04)

const colorMatCache = new Map<string, THREE.MeshStandardMaterial>()
function getOwnerColorMat(colorHex: string): THREE.MeshStandardMaterial {
  let m = colorMatCache.get(colorHex)
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.28,
      metalness: 0.24,
      emissive: colorHex,
      emissiveIntensity: 0.14,
    })
    colorMatCache.set(colorHex, m)
  }
  return m
}

/** 3D-модель традиционной кыргызской юрты (Боз Үй) с тёплой резной дверью и золотым түндүком */
function createYurtMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group()
  const trimMat = getOwnerColorMat(colorHex)

  const wall = new THREE.Mesh(sharedYurtWallGeo, sharedYurtBaseMat)
  wall.position.y = 0.125
  wall.castShadow = true
  g.add(wall)

  const band = new THREE.Mesh(sharedYurtBandGeo, trimMat)
  band.position.y = 0.21
  g.add(band)

  const door = new THREE.Mesh(sharedYurtDoorGeo, sharedYurtDoorMat)
  door.position.set(0, 0.08, 0.25)
  g.add(door)

  const dome = new THREE.Mesh(sharedYurtDomeGeo, sharedYurtRoofMat)
  dome.position.y = 0.355
  dome.castShadow = true
  g.add(dome)

  const tunduk = new THREE.Mesh(sharedYurtTundukGeo, sharedGoldMat)
  tunduk.rotation.x = Math.PI / 2
  tunduk.position.y = 0.46
  g.add(tunduk)

  return g
}

/** 3D-модель 5★ Курортного отеля с панорамным стеклом и золотой короной */
function createHotelMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group()
  const bodyMat = getOwnerColorMat(colorHex)

  const tower = new THREE.Mesh(sharedHotelTowerGeo, bodyMat)
  tower.position.y = 0.46
  tower.castShadow = true
  g.add(tower)

  const glass = new THREE.Mesh(sharedHotelGlassGeo, sharedHotelGlassMat)
  glass.position.y = 0.48
  g.add(glass)

  const roof = new THREE.Mesh(sharedHotelRoofGeo, sharedGoldMat)
  roof.position.y = 0.94
  g.add(roof)

  const crown = new THREE.Mesh(sharedHotelCrownGeo, sharedGoldMat)
  crown.position.y = 1.15
  g.add(crown)

  return g
}

/** Тонкая светящаяся 3D-рамка владельца по периметру купленной клетки */
function createOwnerBorderFrame(colorHex: string): THREE.Group {
  const g = new THREE.Group()
  const mat = getOwnerColorMat(colorHex)
  const half = TILE_SIZE / 2 - 0.02
  const north = new THREE.Mesh(sharedOwnerBorderHGeo, mat)
  north.position.set(0, 0.02, -half)
  g.add(north)
  const south = new THREE.Mesh(sharedOwnerBorderHGeo, mat)
  south.position.set(0, 0.02, half)
  g.add(south)
  const west = new THREE.Mesh(sharedOwnerBorderVGeo, mat)
  west.position.set(-half, 0.02, 0)
  g.add(west)
  const east = new THREE.Mesh(sharedOwnerBorderVGeo, mat)
  east.position.set(half, 0.02, 0)
  g.add(east)
  return g
}

/** Скульптурная коллекционная 3D-фигура игрока (многоступенчатый пьедестал + сияющий кристалл + медальон) */
function createSculptedTokenGroup(emoji: string, colorHex: string): THREE.Group {
  const g = new THREE.Group()
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.2,
    metalness: 0.52,
    emissive: colorHex,
    emissiveIntensity: 0.24,
  })

  // Широкое золотое основание
  const baseRim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.1, 20), sharedGoldMat)
  baseRim.position.y = 0.05
  baseRim.castShadow = true
  g.add(baseRim)

  // Фигурная колонна в цвете игрока
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 0.38, 20), bodyMat)
  stem.position.y = 0.29
  stem.castShadow = true
  g.add(stem)

  // Золотой воротничок
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.038, 8, 20), sharedGoldMat)
  collar.rotation.x = Math.PI / 2
  collar.position.y = 0.49
  g.add(collar)

  // Сияющий граненый кристалл-вершина
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), bodyMat)
  gem.position.y = 0.65
  g.add(gem)

  // Глянцевый медальон с символом игрока
  const badge = makeBadgeSprite(emoji, colorHex)
  badge.position.y = 1.18
  g.add(badge)

  return g
}

export default function MonopolyBoard3D({
  game,
  lang,
  currency,
  selectedTileId,
  rollSeq,
  rolling,
  cameraPreset,
  stepMs,
  diceDurationMs,
  zoomCmd,
  resetViewSeq,
  onSelectTile,
  onHoverTile,
  onWebGLFailed,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const gameRef = useRef(game)
  gameRef.current = game
  const langRef = useRef(lang)
  langRef.current = lang
  const curRef = useRef(currency)
  curRef.current = currency
  const selectedRef = useRef(selectedTileId)
  selectedRef.current = selectedTileId
  const rollingRef = useRef(rolling)
  rollingRef.current = rolling
  const stepMsRef = useRef(stepMs)
  stepMsRef.current = stepMs
  const diceDurRef = useRef(diceDurationMs)
  diceDurRef.current = diceDurationMs

  const presetRef = useRef(cameraPreset)
  const presetSnapRef = useRef<number>(0)
  if (presetRef.current !== cameraPreset) {
    presetRef.current = cameraPreset
    presetSnapRef.current = 1.2
  }
  const onSelectRef = useRef(onSelectTile)
  onSelectRef.current = onSelectTile
  const onHoverRef = useRef(onHoverTile)
  onHoverRef.current = onHoverTile

  const zoomActionRef = useRef<(delta: number) => void>(() => {})
  const resetActionRef = useRef<() => void>(() => {})

  useEffect(() => {
    if (zoomCmd && zoomCmd.seq > 0) zoomActionRef.current(zoomCmd.delta)
  }, [zoomCmd])

  useEffect(() => {
    if (resetViewSeq && resetViewSeq > 0) resetActionRef.current()
  }, [resetViewSeq])

  const rollAnimRef = useRef<{ seq: number; startAt: number; durationSec: number; targetDice: [number, number] }>({
    seq: 0,
    startAt: 0,
    durationSec: 1.0,
    targetDice: game.dice,
  })
  const syncVisualsRef = useRef<(() => void) | null>(null)
  const [webglError, setWebglError] = useState(false)

  // Триггерим плавную 3D-физику броска при новом rollSeq
  useEffect(() => {
    if (rollSeq > 0) {
      rollAnimRef.current = {
        seq: rollSeq,
        startAt: performance.now(),
        durationSec: Math.max(0.55, diceDurRef.current / 1000),
        targetDice: [game.dice[0], game.dice[1]],
      }
    }
  }, [rollSeq, game.dice])

  // Перерисовываем только изменившиеся текстуры/юрты/подсветку при изменении state/lang
  useEffect(() => {
    syncVisualsRef.current?.()
  }, [game.ownership, game.players, game.currentPlayerIdx, game.jailooPot, selectedTileId, lang, currency])

  useEffect(() => {
    const container = hostRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    } catch {
      setWebglError(true)
      onWebGLFailed?.()
      return
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy()
    const dpr = Math.min(window.devicePixelRatio || 1, 1.85)
    renderer.setPixelRatio(dpr)
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 560)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.16
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    let skyTex: THREE.CanvasTexture | null = makeSkyBackdropTexture(false)
    scene.background = skyTex
    scene.fog = new THREE.FogExp2('#071d20', 0.0115)

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 560),
      0.5,
      140
    )

    // Плавная орбита камеры с мягкой инерцией (никаких резких рывков!)
    let camYaw = 0.0
    let targetYaw = 0.0
    let camPitch = 0.82
    let targetPitch = 0.82
    let camDist = 24.4
    let targetDist = 24.4
    const camTarget = new THREE.Vector3(0, 0.1, 1.35)
    const desiredTarget = new THREE.Vector3(0, 0.1, 1.35)

    zoomActionRef.current = (delta: number) => {
      targetDist = Math.max(13.5, Math.min(31.5, targetDist + delta))
    }
    resetActionRef.current = () => {
      targetYaw = 0
      const p = presetRef.current
      targetPitch = p === 'top' ? 1.36 : p === 'follow' ? 0.72 : 0.82
      targetDist = p === 'top' ? 26.8 : p === 'follow' ? 18.0 : 24.4
    }

    // ─── КИНЕМАТОГРАФИЧНОЕ СТУДИЙНОЕ ОСВЕЩЕНИЕ ────────────────────────────────
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x064e3b, 1.05)
    scene.add(hemi)

    const sun = new THREE.DirectionalLight(0xfff5e4, 1.65)
    sun.position.set(12, 24, 14)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 4
    sun.shadow.camera.far = 58
    sun.shadow.camera.left = -13.5
    sun.shadow.camera.right = 13.5
    sun.shadow.camera.top = 13.5
    sun.shadow.camera.bottom = -13.5
    sun.shadow.bias = -0.0005
    scene.add(sun)

    // Холодный контровой свет с Тянь-Шаня (подчёркивает грани гор и юрт)
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65)
    rimLight.position.set(-15, 11, -13)
    scene.add(rimLight)

    // Подвижный прожектор, который подсвечивает строго ходящего игрока
    const activeLight = new THREE.PointLight(0xfacc15, 4.2, 10, 1.4)
    activeLight.position.set(0, 3.8, 0)
    scene.add(activeLight)

    // Тёплый огонёк костра у кыргызского юрточного лагеря
    const campLight = new THREE.PointLight(0xf97316, 1.6, 5.5, 1.8)
    campLight.position.set(-2.35, 0.55, 2.55)
    scene.add(campLight)

    // ─── КОРПУС КОЛЛЕКЦИОННОЙ 3D-ДОСКИ (ОРЕХ + НЕФРИТ + ЗОЛОТАЯ ОКАНТОВКА) ───
    const boardGroup = new THREE.Group()
    scene.add(boardGroup)

    // Студийный стол-подиум под доской
    const plinthBase = new THREE.Mesh(
      new THREE.BoxGeometry(17.7, 0.42, 17.7),
      new THREE.MeshStandardMaterial({ color: 0x1e140e, roughness: 0.55, metalness: 0.22 })
    )
    plinthBase.position.y = -0.68
    plinthBase.receiveShadow = true
    boardGroup.add(plinthBase)

    const outerFrame = new THREE.Mesh(
      new THREE.BoxGeometry(16.75, 0.56, 16.75),
      new THREE.MeshStandardMaterial({ color: 0x072320, roughness: 0.42, metalness: 0.28 })
    )
    outerFrame.position.y = -0.28
    outerFrame.receiveShadow = true
    boardGroup.add(outerFrame)

    const goldRim = new THREE.Mesh(
      new THREE.BoxGeometry(17.0, 0.18, 17.0),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.82 })
    )
    goldRim.position.y = -0.15
    boardGroup.add(goldRim)

    // 4 золотых угловых медальона на раме доски
    for (const [cx, cz] of [[-8.48, -8.48], [8.48, -8.48], [-8.48, 8.48], [8.48, 8.48]]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.26, 8), sharedGoldMat)
      cap.position.set(cx, -0.09, cz)
      boardGroup.add(cap)
    }

    // Центральное расписное поле Жайлоо (внутри 6×6)
    let meadowTex: THREE.CanvasTexture = makeCenterMeadowTexture(false)
    const centerPadMat = new THREE.MeshStandardMaterial({ map: meadowTex, roughness: 0.72, metalness: 0.06 })
    const centerPad = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.14, 11.6), centerPadMat)
    centerPad.position.y = -0.01
    centerPad.receiveShadow = true
    boardGroup.add(centerPad)

    // ─── БОГАТАЯ 3D-ДИОРАМА КЫРГЫЗСТАНА: ТЯНЬ-ШАНЬ, ИССЫК-КУЛЬ, БУРАНА, ЮРТЫ ──
    const scenicGroup = new THREE.Group()
    boardGroup.add(scenicGroup)

    // Золотистый берег и лазурное озеро Иссык-Куль
    const shore = new THREE.Mesh(
      new THREE.CylinderGeometry(2.38, 2.5, 0.05, 32),
      new THREE.MeshStandardMaterial({ color: 0xd4b475, roughness: 0.85 })
    )
    shore.scale.set(1.26, 1, 0.7)
    shore.position.set(2.35, 0.04, -2.55)
    scenicGroup.add(shore)

    const lakeMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.34,
      roughness: 0.11,
      metalness: 0.52,
    })
    const lake = new THREE.Mesh(new THREE.CylinderGeometry(2.18, 2.28, 0.07, 32), lakeMat)
    lake.scale.set(1.26, 1, 0.7)
    lake.position.set(2.35, 0.065, -2.55)
    scenicGroup.add(lake)

    // Две мягкие анимированные волны на глади Иссык-Куля
    const lakeRipple1Mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    const lakeRipple1 = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.54, 28), lakeRipple1Mat)
    lakeRipple1.rotation.x = -Math.PI / 2
    lakeRipple1.position.set(2.1, 0.11, -2.5)
    scenicGroup.add(lakeRipple1)

    const lakeRipple2Mat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    const lakeRipple2 = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 28), lakeRipple2Mat)
    lakeRipple2.rotation.x = -Math.PI / 2
    lakeRipple2.position.set(3.2, 0.11, -2.75)
    scenicGroup.add(lakeRipple2)

    // Миниатюрный парусник, покачивающийся на озере Иссык-Куль
    const boatGroup = new THREE.Group()
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.1, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 })
    )
    hull.position.y = 0.05
    boatGroup.add(hull)
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.48, 6),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7 })
    )
    mast.position.y = 0.28
    boatGroup.add(mast)
    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.38, 3),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0xfffbeb, emissiveIntensity: 0.15 })
    )
    sail.position.set(0.04, 0.32, 0)
    sail.rotation.y = Math.PI / 2
    boatGroup.add(sail)
    boatGroup.position.set(2.45, 0.1, -2.45)
    scenicGroup.add(boatGroup)

    // Ледниковая речка, стекающая с гор Тянь-Шаня прямо в Иссык-Куль
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.45,
    })
    const river = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.03, 0.32), riverMat)
    river.position.set(-0.2, 0.075, -2.95)
    river.rotation.y = -0.22
    scenicGroup.add(river)

    // Величественный хребет Тянь-Шаня (7 заснеженных вершин с тёплым и холодным сланцем)
    const rockDarkMat = new THREE.MeshStandardMaterial({ color: 0x2c3b4f, roughness: 0.82, flatShading: true })
    const rockWarmMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, flatShading: true })
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, emissive: 0xe2e8f0, emissiveIntensity: 0.08, flatShading: true })
    const peaks: Array<[number, number, number, number, boolean]> = [
      [-3.85, -3.55, 1.45, 2.65, false],
      [-2.15, -3.9, 1.72, 3.45, true],   // Пик Победы!
      [-0.45, -3.7, 1.32, 2.45, false],
      [-4.2, -1.85, 1.15, 1.95, true],
      [-2.9, -2.55, 1.05, 1.85, false],
      [4.1, -0.35, 1.2, 2.05, true],
      [4.35, -1.65, 0.85, 1.35, false],
    ]
    for (const [mx, mz, rad, h, warm] of peaks) {
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), warm ? rockWarmMat : rockDarkMat)
      mtn.position.set(mx, h / 2 + 0.04, mz)
      mtn.rotation.y = mx * 0.7
      mtn.castShadow = true
      mtn.receiveShadow = true
      scenicGroup.add(mtn)

      const capH = h * 0.4
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.43, capH, 7), snowMat)
      cap.position.set(mx, h - capH / 2 + 0.06, mz)
      cap.rotation.y = mx * 0.7
      scenicGroup.add(cap)
    }

    // Миниатюрная Башня Бурана (тёплый терракотовый минарет с золотыми поясами)
    const burana = new THREE.Group()
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 })
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.25, 8), brickMat)
    bBase.position.y = 0.125
    bBase.castShadow = true
    burana.add(bBase)
    const bShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.15, 14), brickMat)
    bShaft.position.y = 0.82
    bShaft.castShadow = true
    burana.add(bShaft)
    const bRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 16), sharedGoldMat)
    bRing1.rotation.x = Math.PI / 2
    bRing1.position.y = 0.95
    burana.add(bRing1)
    const bRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 16), sharedGoldMat)
    bRing2.rotation.x = Math.PI / 2
    bRing2.position.y = 1.32
    burana.add(bRing2)
    burana.position.set(3.85, 0.05, 1.3)
    scenicGroup.add(burana)

    // Трёхъярусные тянь-шаньские ели
    const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.72, flatShading: true })
    const pineLightMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.68, flatShading: true })
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    const trees: Array<[number, number, number]> = [
      [-4.1, 3.1, 1.05], [-3.4, 3.65, 0.88], [-4.35, 1.35, 0.95], [-4.1, 0.1, 0.82],
      [3.9, 3.15, 1.05], [4.35, 2.35, 0.88], [3.05, 3.7, 0.92],
      [-1.1, -2.05, 0.82], [0.4, -3.35, 0.86], [0.95, -2.0, 0.72],
    ]
    for (const [tx, tz, sc] of trees) {
      const tree = new THREE.Group()
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.3, 6), trunkMat)
      tr.position.y = 0.15
      tree.add(tr)
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.52, 7), pineDarkMat)
      c1.position.y = 0.48
      c1.castShadow = true
      tree.add(c1)
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.44, 7), pineLightMat)
      c2.position.y = 0.76
      tree.add(c2)
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 7), pineLightMat)
      c3.position.y = 1.0
      tree.add(c3)
      tree.position.set(tx, 0.05, tz)
      tree.scale.setScalar(sc)
      scenicGroup.add(tree)
    }

    // Уютный юрточный лагерь на Жайлоо + тёплый мерцающий костёр
    const decoYurt1 = createYurtMesh('#f59e0b')
    decoYurt1.position.set(-3.1, 0.06, 2.55)
    decoYurt1.scale.setScalar(1.38)
    decoYurt1.rotation.y = 0.65
    scenicGroup.add(decoYurt1)

    const decoYurt2 = createYurtMesh('#10b981')
    decoYurt2.position.set(-2.25, 0.06, 3.45)
    decoYurt2.scale.setScalar(1.15)
    decoYurt2.rotation.y = -0.35
    scenicGroup.add(decoYurt2)

    const decoYurt3 = createYurtMesh('#06b6d4')
    decoYurt3.position.set(3.2, 0.06, 2.55)
    decoYurt3.scale.setScalar(1.28)
    decoYurt3.rotation.y = -0.75
    scenicGroup.add(decoYurt3)

    const campfireMat = new THREE.MeshBasicMaterial({ color: 0xfb923c })
    const campfire = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 6), campfireMat)
    campfire.position.set(-2.35, 0.18, 2.55)
    scenicGroup.add(campfire)

    // Золотые светлячки / искорки над долиной Тянь-Шаня
    const moteCount = 42
    const motePos = new Float32Array(moteCount * 3)
    const moteBaseY = new Float32Array(moteCount)
    for (let i = 0; i < moteCount; i++) {
      const ang = (i / moteCount) * Math.PI * 2 * 2.7
      const rad = 1.5 + ((i * 37) % 100) / 100 * 5.2
      motePos[i * 3] = Math.cos(ang) * rad
      const by = 0.65 + ((i * 53) % 100) / 100 * 3.2
      motePos[i * 3 + 1] = by
      moteBaseY[i] = by
      motePos[i * 3 + 2] = Math.sin(ang) * rad
    }
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
    const moteTex = makeGlowDotTexture()
    const moteMat = new THREE.PointsMaterial({
      map: moteTex,
      size: 0.34,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const motes = new THREE.Points(moteGeo, moteMat)
    scenicGroup.add(motes)

    // ─── КРУГЛАЯ ЗОЛОТАЯ ЧАША-ПОДИУМ В ЦЕНТРЕ ДЛЯ НАСТОЯЩИХ 3D-КОСТЕЙ ────────
    const bowlOuterMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0xb45309,
      emissiveIntensity: 0.14,
      roughness: 0.24,
      metalness: 0.82,
    })
    const bowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.68, 2.92, 0.26, 40), bowlOuterMat)
    bowlOuter.position.set(0, 0.15, 0.75)
    bowlOuter.receiveShadow = true
    scenicGroup.add(bowlOuter)

    const bowlFelt = new THREE.Mesh(
      new THREE.CylinderGeometry(2.44, 2.44, 0.28, 40),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.88 })
    )
    bowlFelt.position.set(0, 0.16, 0.75)
    bowlFelt.receiveShadow = true
    scenicGroup.add(bowlFelt)

    // Золотой Түндүк, инкрустированный в бархат арены для костей
    const tundukGroup = new THREE.Group()
    tundukGroup.position.set(0, 0.305, 0.75)
    const tundukOuter = new THREE.Mesh(new THREE.RingGeometry(1.66, 1.78, 40), sharedGoldMat)
    tundukOuter.rotation.x = -Math.PI / 2
    tundukGroup.add(tundukOuter)
    const tundukInner = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.28, 40), sharedGoldMat)
    tundukInner.rotation.x = -Math.PI / 2
    tundukGroup.add(tundukInner)
    for (const off of [-0.45, 0, 0.45]) {
      const barX = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.015, 0.055), sharedGoldMat)
      barX.position.set(0, 0.005, off)
      tundukGroup.add(barX)
      const barZ = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.015, 2.4), sharedGoldMat)
      barZ.position.set(off, 0.005, 0)
      tundukGroup.add(barZ)
    }
    scenicGroup.add(tundukGroup)

    // ─── НАСТОЯЩИЕ 3D-КОСТИ В THREE.JS (СЛОНОВАЯ КОСТЬ + РУБИНОВАЯ ЕДИНИЦА) ───
    const dieFaceTextures = [
      makeDieFaceTexture(3, maxAniso), // +X
      makeDieFaceTexture(4, maxAniso), // -X
      makeDieFaceTexture(1, maxAniso), // +Y
      makeDieFaceTexture(6, maxAniso), // -Y
      makeDieFaceTexture(2, maxAniso), // +Z
      makeDieFaceTexture(5, maxAniso), // -Z
    ]
    const dieMaterials = dieFaceTextures.map(
      tex => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.24, metalness: 0.08 })
    )
    const dieGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02)
    const dieMeshA = new THREE.Mesh(dieGeo, dieMaterials)
    const dieMeshB = new THREE.Mesh(dieGeo, dieMaterials)
    dieMeshA.rotation.order = 'YXZ'
    dieMeshB.rotation.order = 'YXZ'
    dieMeshA.castShadow = true
    dieMeshB.castShadow = true
    dieMeshA.position.set(-0.82, 0.81, 0.75)
    dieMeshB.position.set(0.82, 0.81, 0.75)
    scene.add(dieMeshA)
    scene.add(dieMeshB)

    // ─── 28 ОБЪЁМНЫХ 3D-КЛЕТОК ДОСКИ + СВЕТЯЩИЙСЯ СЛЕД ШАГОВ ─────────────────
    const tileMeshes: THREE.Mesh[] = []
    const tileTexKeys: string[] = new Array(BOARD_TILES.length).fill('')
    const tileSideMat = new THREE.MeshStandardMaterial({ color: 0x163d39, roughness: 0.5, metalness: 0.24 })
    const tileGeo = new THREE.BoxGeometry(TILE_SIZE, TILE_H, TILE_SIZE)

    const stepGlowMeshes: THREE.Mesh[] = []
    const stepGlowAlpha: number[] = new Array(BOARD_TILES.length).fill(0)
    const stepGlowGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.94, TILE_SIZE * 0.94)

    for (const tile of BOARD_TILES) {
      const [wx, wz] = tileWorldPos(tile.id)
      const topMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.05 })
      const mats = [tileSideMat, tileSideMat, topMat, tileSideMat, tileSideMat, tileSideMat]
      const mesh = new THREE.Mesh(tileGeo, mats)
      mesh.position.set(wx, TILE_H / 2, wz)
      mesh.receiveShadow = true
      mesh.userData = { tileId: tile.id }
      boardGroup.add(mesh)
      tileMeshes.push(mesh)

      // Подсветка следа при прохождении клетки фишкой
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
      const glow = new THREE.Mesh(stepGlowGeo, glowMat)
      glow.rotation.x = -Math.PI / 2
      glow.position.set(wx, TILE_H + 0.015, wz)
      boardGroup.add(glow)
      stepGlowMeshes.push(glow)
    }

    // Золотая рамка выбранной клетки + нежная рамка при наведении мыши
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(1.06, 1.22, 4),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    )
    selRing.rotation.x = -Math.PI / 2
    selRing.rotation.z = Math.PI / 4
    selRing.position.y = TILE_H + 0.035
    boardGroup.add(selRing)

    const hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(1.04, 1.18, 4),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    )
    hoverRing.rotation.x = -Math.PI / 2
    hoverRing.rotation.z = Math.PI / 4
    hoverRing.position.y = TILE_H + 0.04
    hoverRing.visible = false
    boardGroup.add(hoverRing)

    // ─── ДИНАМИЧЕСКАЯ ГРУППА ПОСТРОЕК (3D-ЮРТЫ, ОТЕЛИ И РАМКИ ВЛАДЕЛЬЦЕВ) ────
    const buildingsGroup = new THREE.Group()
    boardGroup.add(buildingsGroup)

    // ─── СКУЛЬПТУРНЫЕ 3D-ФИШКИ ИГРОКОВ + ПРОЖЕКТОР + СТРЕЛКА «ХОДИТ!» ────────
    interface TokenRig {
      group: THREE.Group
      startPos: THREE.Vector3
      curPos: THREE.Vector3
      targetPos: THREE.Vector3
      hopProgress: number
      lastTile: number
    }
    const tokenRigs = new Map<number, TokenRig>()
    const tokensRoot = new THREE.Group()
    scene.add(tokensRoot)

    const activeHaloMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.94, side: THREE.DoubleSide })
    const activeHalo = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.66, 32), activeHaloMat)
    activeHalo.rotation.x = -Math.PI / 2
    activeHalo.position.y = TILE_H + 0.05
    scene.add(activeHalo)

    const activeRippleMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })
    const activeRipple = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.76, 32), activeRippleMat)
    activeRipple.rotation.x = -Math.PI / 2
    activeRipple.position.y = TILE_H + 0.06
    scene.add(activeRipple)

    const activeBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const activeBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.64, 4.1, 22, 1, true), activeBeamMat)
    activeBeam.position.y = 2.15
    scene.add(activeBeam)

    let activeArrowSprite: THREE.Sprite | null = null
    let lastArrowKey = ''
    let lastA11yLight: boolean | null = null

    const ensureTokens = (st: MonopolyState) => {
      for (const pl of st.players) {
        let rig = tokenRigs.get(pl.id)
        if (!rig) {
          const g = createSculptedTokenGroup(pl.emoji, pl.colorHex)
          const [wx, wz] = tileWorldPos(pl.pos)
          g.position.set(wx, TILE_H, wz)
          tokensRoot.add(g)
          rig = {
            group: g,
            startPos: new THREE.Vector3(wx, TILE_H, wz),
            curPos: new THREE.Vector3(wx, TILE_H, wz),
            targetPos: new THREE.Vector3(wx, TILE_H, wz),
            hopProgress: 1,
            lastTile: pl.pos,
          }
          tokenRigs.set(pl.id, rig)
        }
        rig.group.visible = !pl.bankrupt
      }
    }

    const syncVisuals = () => {
      const st = gameRef.current
      const lg = langRef.current
      const cur = curRef.current
      const a11yLight =
        document.documentElement.classList.contains('poor-vision') &&
        (document.documentElement.getAttribute('data-a11y-scheme') === 'wb' ||
          document.documentElement.getAttribute('data-a11y-scheme') === 'blue')

      if (lastA11yLight !== a11yLight) {
        lastA11yLight = a11yLight
        skyTex?.dispose()
        skyTex = makeSkyBackdropTexture(a11yLight)
        scene.background = skyTex
        scene.fog = new THREE.FogExp2(a11yLight ? '#e2e8f0' : '#071d20', a11yLight ? 0.01 : 0.0115)

        meadowTex.dispose()
        meadowTex = makeCenterMeadowTexture(a11yLight)
        centerPadMat.map = meadowTex
        centerPadMat.needsUpdate = true
      }

      // 1. Обновляем только изменившиеся 512px текстуры 28 клеток
      for (const tile of BOARD_TILES) {
        const own = st.ownership[tile.id]
        const owner = own ? st.players[own.ownerId] : null
        const rentVal = own ? calcRent(tile, st.ownership, 7) : 0
        const key = `${lg}|${cur}|${a11yLight}|${own?.ownerId ?? -1}|${own?.level ?? 0}|${own?.mortgaged ? 1 : 0}|${rentVal}|${tile.kind === 'jailoo' ? st.jailooPot : 0}`
        if (tileTexKeys[tile.id] !== key) {
          tileTexKeys[tile.id] = key
          const mesh = tileMeshes[tile.id]
          const mats = mesh.material as THREE.MeshStandardMaterial[]
          mats[2].map?.dispose()
          mats[2].map = makeTileTexture(
            tile, lg, cur, own, owner?.colorHex || null, owner?.emoji || null, rentVal, st.jailooPot, a11yLight, maxAniso
          )
          mats[2].needsUpdate = true
        }
      }

      // 2. Перестраиваем 3D-рамки владения, юрты и 5★ отели на купленных клетках
      while (buildingsGroup.children.length > 0) {
        buildingsGroup.remove(buildingsGroup.children[0])
      }
      for (const tile of BOARD_TILES) {
        const own = st.ownership[tile.id]
        if (!own) continue
        const owner = st.players[own.ownerId]
        if (!owner) continue
        const [wx, wz] = tileWorldPos(tile.id)
        const { side } = getTileGridCoords(tile.id)

        // Яркая 3D-рамка владельца вокруг клетки — сразу видно, чьи области на карте!
        if (!own.mortgaged) {
          const frame = createOwnerBorderFrame(owner.colorHex)
          frame.position.set(wx, TILE_H, wz)
          buildingsGroup.add(frame)
        }
        if (own.mortgaged) continue

        // Смещаем юрты/отели к внутреннему краю клетки, чтобы они не мешали фишкам
        const off = 0.62
        const bx = side === 'left' ? wx + off : side === 'right' ? wx - off : wx
        const bz = side === 'top' ? wz + off : side === 'bottom' ? wz - off : wz

        if (own.level === 5) {
          const hotel = createHotelMesh(owner.colorHex)
          hotel.position.set(bx, TILE_H, bz)
          buildingsGroup.add(hotel)
        } else if (own.level > 0) {
          for (let i = 0; i < own.level; i++) {
            const yurt = createYurtMesh(owner.colorHex)
            const spread = (i - (own.level - 1) / 2) * 0.44
            const yx = side === 'top' || side === 'bottom' ? bx + spread : bx
            const yz = side === 'left' || side === 'right' ? bz + spread : bz
            yurt.position.set(yx, TILE_H, yz)
            buildingsGroup.add(yurt)
          }
        }
      }

      // 3. Обновляем цели 3D-фишек игроков + зажигаем световой след при каждом шаге!
      ensureTokens(st)
      const byTile = new Map<number, number[]>()
      for (const pl of st.players) {
        if (pl.bankrupt) continue
        const arr = byTile.get(pl.pos) || []
        arr.push(pl.id)
        byTile.set(pl.pos, arr)
      }
      const offsets: Array<[number, number]> = [
        [-0.36, -0.32], [0.36, -0.32], [-0.36, 0.34], [0.36, 0.34],
      ]
      for (const pl of st.players) {
        const rig = tokenRigs.get(pl.id)
        if (!rig || pl.bankrupt) continue
        const [wx, wz] = tileWorldPos(pl.pos)
        const groupIds = byTile.get(pl.pos) || [pl.id]
        const slot = groupIds.indexOf(pl.id)
        const [ox, oz] = groupIds.length === 1 ? [0, 0] : offsets[slot % offsets.length]
        if (rig.lastTile !== pl.pos) {
          rig.lastTile = pl.pos
          rig.startPos.copy(rig.curPos)
          rig.hopProgress = 0
          // Подсвечиваем клетку золотистым следом в цвете ходящего игрока!
          stepGlowAlpha[pl.pos] = 0.72
          const glowMat = stepGlowMeshes[pl.pos].material as THREE.MeshBasicMaterial
          glowMat.color.set(pl.colorHex)
        }
        rig.targetPos.set(wx + ox, TILE_H, wz + oz)
      }

      // 4. Рамка выбранной клетки
      const [sx, sz] = tileWorldPos(selectedRef.current)
      selRing.position.set(sx, TILE_H + 0.035, sz)

      // 5. Яркий 3D-маркер «ХОДИТ · <Имя>» строго над активной фишкой
      const curPl = st.players[st.currentPlayerIdx]
      if (curPl && !curPl.bankrupt) {
        const col = new THREE.Color(curPl.colorHex)
        activeHaloMat.color.copy(col)
        activeRippleMat.color.copy(col)
        activeBeamMat.color.copy(col)
        activeLight.color.copy(col)
        const turnTag = lg === 'en' ? 'TURN!' : lg === 'kg' ? 'ЖҮРҮШ!' : 'ХОДИТ!'
        const dispName = getPlayerDisplayName(curPl, lg)
        const arrowKey = `${curPl.id}|${curPl.colorHex}|${turnTag}|${dispName}`
        if (lastArrowKey !== arrowKey) {
          lastArrowKey = arrowKey
          if (activeArrowSprite) {
            scene.remove(activeArrowSprite)
            activeArrowSprite.material.map?.dispose()
            activeArrowSprite.material.dispose()
          }
          activeArrowSprite = makeBadgeSprite(curPl.emoji, curPl.colorHex, `${curPl.emoji} ${turnTag}`, dispName)
          scene.add(activeArrowSprite)
        }
      }
    }

    syncVisualsRef.current = syncVisuals
    syncVisuals()

    const a11yObserver = new MutationObserver(() => syncVisuals())
    a11yObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-a11y-scheme'] })

    // ─── ПОЛЬЗОВАТЕЛЬСКОЕ УПРАВЛЕНИЕ: ПЛАВНАЯ ОРБИТА + ЗУМ + НАВЕДЕНИЕ + КЛИК ─
    let isDragging = false
    let draggedDist = 0
    let prevX = 0
    let prevY = 0
    let lastHoveredId: number | null = null
    let lastHoverRayTs = 0
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    const pickTileAt = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect()
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(tileMeshes, false)
      if (hits.length > 0 && typeof hits[0].object.userData?.tileId === 'number') {
        return hits[0].object.userData.tileId as number
      }
      return null
    }

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true
      draggedDist = 0
      prevX = e.clientX
      prevY = e.clientY
    }
    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - prevX
        const dy = e.clientY - prevY
        prevX = e.clientX
        prevY = e.clientY
        draggedDist += Math.hypot(dx, dy)
        targetYaw -= dx * 0.0065
        targetPitch = Math.max(0.36, Math.min(1.38, targetPitch + dy * 0.0055))
        return
      }
      const now = performance.now()
      if (now - lastHoverRayTs < 45) return
      lastHoverRayTs = now
      const tid = pickTileAt(e.clientX, e.clientY)
      if (tid !== lastHoveredId) {
        lastHoveredId = tid
        if (tid !== null) {
          const [hx, hz] = tileWorldPos(tid)
          hoverRing.position.set(hx, TILE_H + 0.04, hz)
          hoverRing.visible = true
          renderer.domElement.style.cursor = 'pointer'
        } else {
          hoverRing.visible = false
          renderer.domElement.style.cursor = 'grab'
        }
        onHoverRef.current?.(tid)
      }
    }
    const onPointerLeave = () => {
      if (lastHoveredId !== null) {
        lastHoveredId = null
        hoverRing.visible = false
        onHoverRef.current?.(null)
      }
    }
    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return
      isDragging = false
      if (draggedDist < 7) {
        const tid = pickTileAt(e.clientX, e.clientY)
        if (tid !== null) onSelectRef.current(tid)
      }
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      targetDist = Math.max(13.5, Math.min(31.5, targetDist + e.deltaY * 0.011))
    }

    const domEl = renderer.domElement
    domEl.addEventListener('pointerdown', onPointerDown)
    domEl.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    domEl.addEventListener('wheel', onWheel, { passive: false })

    const onResize = () => {
      const w = Math.max(300, container.clientWidth)
      const h = Math.max(280, container.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(container)

    // ─── ГЛАВНЫЙ 60 FPS ЦИКЛ 3D-РЕНДЕРА ──────────────────────────────────────
    let rafId = 0
    let lastTs = performance.now()
    let elapsed = 0
    let hidden = document.hidden
    const onVis = () => {
      hidden = document.hidden
      if (!hidden) lastTs = performance.now()
    }
    document.addEventListener('visibilitychange', onVis)

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      if (hidden) return
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000))
      lastTs = now
      elapsed += dt

      const st = gameRef.current

      // 1. Плавные, неторопливые параболические шаги 3D-фишек (синхронизированы с stepMs!)
      const hopRate = 1000 / Math.max(115, stepMsRef.current * 0.94)
      for (const pl of st.players) {
        const rig = tokenRigs.get(pl.id)
        if (!rig || pl.bankrupt) continue
        if (rig.hopProgress < 1) {
          rig.hopProgress = Math.min(1, rig.hopProgress + dt * hopRate)
          // Плавная S-кривая (smoothstep) перемещения между клетками + красивый высокий прыжок!
          const t = rig.hopProgress
          const s = t * t * (3 - 2 * t)
          rig.curPos.x = rig.startPos.x + (rig.targetPos.x - rig.startPos.x) * s
          rig.curPos.z = rig.startPos.z + (rig.targetPos.z - rig.startPos.z) * s
        } else {
          const settle = 1 - Math.exp(-10 * dt)
          rig.curPos.x += (rig.targetPos.x - rig.curPos.x) * settle
          rig.curPos.z += (rig.targetPos.z - rig.curPos.z) * settle
        }
        const isAct = pl.id === st.currentPlayerIdx
        const hopY = rig.hopProgress < 1 ? Math.sin(rig.hopProgress * Math.PI) * 0.88 : 0
        const idleBob = isAct && rig.hopProgress >= 1 ? Math.abs(Math.sin(elapsed * 3.1)) * 0.14 : 0
        rig.group.position.set(rig.curPos.x, TILE_H + hopY + idleBob, rig.curPos.z)
        const targetSc = isAct ? 1.16 : 0.95
        const nextSc = rig.group.scale.x + (targetSc - rig.group.scale.x) * Math.min(1, dt * 6.5)
        rig.group.scale.setScalar(nextSc)
      }

      // Затухание светового следа шагов на клетках
      for (let i = 0; i < stepGlowAlpha.length; i++) {
        if (stepGlowAlpha[i] > 0) {
          stepGlowAlpha[i] = Math.max(0, stepGlowAlpha[i] - dt * 0.78)
          const mat = stepGlowMeshes[i].material as THREE.MeshBasicMaterial
          mat.opacity = stepGlowAlpha[i]
        }
      }

      // 2. Прожектор, двойное пульсирующее кольцо и парящий бейдж «ХОДИТ · Имя»
      const curPl = st.players[st.currentPlayerIdx]
      const activeRig = curPl ? tokenRigs.get(curPl.id) : null
      if (activeRig && curPl && !curPl.bankrupt) {
        const ax = activeRig.group.position.x
        const az = activeRig.group.position.z
        activeHalo.visible = true
        activeRipple.visible = true
        activeBeam.visible = true
        activeHalo.position.set(ax, TILE_H + 0.045, az)
        const pulse = 1 + Math.sin(elapsed * 4.2) * 0.14
        activeHalo.scale.set(pulse, pulse, 1)

        const ripPhase = (elapsed * 0.85) % 1
        activeRipple.position.set(ax, TILE_H + 0.055, az)
        activeRipple.scale.set(0.85 + ripPhase * 1.4, 0.85 + ripPhase * 1.4, 1)
        activeRippleMat.opacity = (1 - ripPhase) * 0.62

        activeBeam.position.set(ax, 2.1, az)
        activeLight.position.set(ax, 3.9, az)
        if (activeArrowSprite) {
          activeArrowSprite.visible = true
          activeArrowSprite.position.set(ax, 2.85 + Math.sin(elapsed * 3.4) * 0.16, az)
        }
      } else {
        activeHalo.visible = false
        activeRipple.visible = false
        activeBeam.visible = false
        if (activeArrowSprite) activeArrowSprite.visible = false
      }

      // 3. Кинематографичный, читаемый бросок 3D-костей в золотой чаше
      bowlOuterMat.emissiveIntensity = rollingRef.current
        ? 0.48 + Math.sin(elapsed * 14) * 0.2
        : 0.14

      const ra = rollAnimRef.current
      const rollAge = (now - ra.startAt) / 1000
      const dur = ra.durationSec
      const [rx1, rz1] = DIE_TOP_ROT[ra.targetDice[0]] || [0, 0]
      const [rx2, rz2] = DIE_TOP_ROT[ra.targetDice[1]] || [0, 0]
      const restY = 0.81

      if (ra.seq > 0 && rollAge < dur) {
        const t = rollAge / dur
        const arcA = t < 0.66
          ? Math.sin((t / 0.66) * Math.PI) * 3.3
          : Math.sin(((t - 0.66) / 0.34) * Math.PI) * 0.72
        const arcB = t < 0.71
          ? Math.sin((t / 0.71) * Math.PI) * 3.75
          : Math.sin(((t - 0.71) / 0.29) * Math.PI) * 0.6

        const ease = 1 - Math.pow(1 - t, 3)
        const spins = 3.5 * Math.PI * (1 - ease)

        dieMeshA.position.set(-0.82 - (1 - ease) * 0.75, restY + arcA, 0.75 + Math.sin(t * Math.PI) * 0.45)
        dieMeshA.rotation.set(rx1 + spins, 0.22 + spins * 0.8, rz1 + spins * 0.65)

        dieMeshB.position.set(0.82 + (1 - ease) * 0.75, restY + arcB, 0.75 - Math.sin(t * Math.PI) * 0.45)
        dieMeshB.rotation.set(rx2 + spins * 1.1, -0.25 - spins * 0.85, rz2 - spins * 0.6)
      } else {
        dieMeshA.position.set(-0.82, restY, 0.75)
        dieMeshA.rotation.set(rx1, 0.22, rz1)
        dieMeshB.position.set(0.82, restY, 0.75)
        dieMeshB.rotation.set(rx2, -0.24, rz2)
      }

      // Живой пейзаж: волны Иссык-Куля, парусник, тёплый костёр и золотые светлячки
      lakeMat.emissiveIntensity = 0.28 + Math.sin(elapsed * 1.8) * 0.08
      const w1 = (elapsed * 0.38) % 1
      lakeRipple1.scale.setScalar(0.55 + w1 * 1.65)
      lakeRipple1Mat.opacity = (1 - w1) * 0.32
      const w2 = ((elapsed * 0.38) + 0.5) % 1
      lakeRipple2.scale.setScalar(0.45 + w2 * 1.55)
      lakeRipple2Mat.opacity = (1 - w2) * 0.28

      boatGroup.position.y = 0.1 + Math.sin(elapsed * 1.7) * 0.03
      boatGroup.rotation.z = Math.sin(elapsed * 1.3) * 0.09
      boatGroup.rotation.y = 0.4 + Math.sin(elapsed * 0.45) * 0.22

      campLight.intensity = 1.45 + Math.sin(elapsed * 9.5) * 0.35
      campfire.scale.y = 0.9 + Math.sin(elapsed * 11) * 0.18

      const mAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < moteCount; i++) {
        mAttr.setY(i, moteBaseY[i] + Math.sin(elapsed * 0.9 + i * 0.7) * 0.32)
      }
      mAttr.needsUpdate = true

      // 4. Плавная камера с инерцией (никаких рывков, фокус на чаше при броске в Follow-режиме!)
      const preset = presetRef.current
      if (preset === 'follow') {
        if (rollingRef.current) {
          desiredTarget.set(0, 0.45, 0.9)
        } else if (activeRig) {
          desiredTarget.set(activeRig.curPos.x * 0.45, 0.3, activeRig.curPos.z * 0.45 + 0.95)
        }
      } else if (preset === 'top') {
        desiredTarget.set(0, 0, 0.85)
      } else {
        desiredTarget.set(0, 0.1, 1.35)
      }

      if (presetSnapRef.current > 0 && !isDragging) {
        presetSnapRef.current = Math.max(0, presetSnapRef.current - dt * 1.1)
        targetPitch = preset === 'top' ? 1.36 : preset === 'follow' ? 0.72 : 0.82
        targetDist = preset === 'top' ? 26.8 : preset === 'follow' ? 18.0 : 24.4
        targetYaw = 0
      }

      const damp = 1 - Math.exp(-6.5 * dt)
      camYaw += (targetYaw - camYaw) * damp
      camPitch += (targetPitch - camPitch) * damp
      camDist += (targetDist - camDist) * damp
      camTarget.lerp(desiredTarget, 1 - Math.exp(-3.8 * dt))

      const horiz = Math.cos(camPitch) * camDist
      camera.position.set(
        camTarget.x + Math.sin(camYaw) * horiz,
        camTarget.y + Math.sin(camPitch) * camDist,
        camTarget.z + Math.cos(camYaw) * horiz
      )
      camera.lookAt(camTarget)

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      a11yObserver.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      domEl.removeEventListener('pointerdown', onPointerDown)
      domEl.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      domEl.removeEventListener('wheel', onWheel)
      skyTex?.dispose()
      meadowTex.dispose()
      moteTex.dispose()
      moteGeo.dispose()
      moteMat.dispose()
      dieFaceTextures.forEach(t => t.dispose())
      dieMaterials.forEach(m => m.dispose())
      dieGeo.dispose()
      tileGeo.dispose()
      stepGlowGeo.dispose()
      renderer.dispose()
    }
  }, [onWebGLFailed])

  if (webglError) return null

  return (
    <div
      ref={hostRef}
      data-testid="monopoly-3d-canvas"
      className="w-full h-full min-h-[460px] sm:min-h-[600px] rounded-2xl sm:rounded-3xl overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none"
    />
  )
}
