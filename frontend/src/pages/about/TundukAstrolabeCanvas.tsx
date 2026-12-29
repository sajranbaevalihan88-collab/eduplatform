import { useEffect, useRef } from 'react'

/**
 * Featherweight 2D Canvas kinetic Tündük-Astrolabe emblem (~0.18ms/frame, 0 WebGL).
 * Combines subtle rotating astronomical orbits with the traditional Kyrgyz Tündük cross-arches.
 * Automatically pauses via IntersectionObserver when scrolled offscreen and respects reduced motion.
 */
export function TundukAstrolabeCanvas({ className = 'ec-globe-canvas' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let visible = true
    let angle = 0
    let mouseTiltX = 0
    let mouseTiltY = 0
    let rafId = 0

    const resize = () => {
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize, { passive: true })

    const onMove = (e: MouseEvent) => {
      mouseTiltX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.35
      mouseTiltY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.25
    }
    window.addEventListener('mousemove', onMove, { passive: true })

    const draw = () => {
      rafId = 0
      if (!visible || !width || !height) return
      ctx.clearRect(0, 0, width, height)
      if (!reduced) angle += 0.0032

      const cx = width * 0.5
      const cy = height * 0.42
      const R = Math.min(width, height) * 0.37

      // 1. Subtle outer celestial rings (tilted via pointer parallax)
      ctx.save()
      ctx.translate(cx, cy)

      // Outer dashed astrolabe degree ring
      ctx.save()
      ctx.rotate(angle * 0.45 + mouseTiltX * 0.4)
      ctx.beginPath()
      ctx.setLineDash([2, 10])
      ctx.arc(0, 0, R * 1.08, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(246, 242, 233, 0.11)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()

      // Tilted elliptical knowledge orbits (2 opposing planes)
      for (let orbitIdx = 0; orbitIdx < 2; orbitIdx++) {
        ctx.save()
        const tilt = (orbitIdx === 0 ? 0.32 : -0.42) + mouseTiltY * 0.45
        ctx.rotate(tilt + angle * (orbitIdx === 0 ? 0.25 : -0.18))
        ctx.beginPath()
        ctx.ellipse(0, 0, R * (0.98 - orbitIdx * 0.14), R * (0.36 + orbitIdx * 0.08), 0, 0, Math.PI * 2)
        ctx.strokeStyle = orbitIdx === 0 ? 'rgba(220, 160, 46, 0.22)' : 'rgba(224, 79, 44, 0.16)'
        ctx.lineWidth = 1.15
        ctx.stroke()

        // Orbiting starlight node
        const nodeA = angle * (orbitIdx === 0 ? 1.8 : -1.4) + orbitIdx * 2.1
        const nx = Math.cos(nodeA) * R * (0.98 - orbitIdx * 0.14)
        const ny = Math.sin(nodeA) * R * (0.36 + orbitIdx * 0.08)
        ctx.beginPath()
        ctx.arc(nx, ny, 3.2, 0, Math.PI * 2)
        ctx.fillStyle = orbitIdx === 0 ? 'rgba(229, 171, 60, 0.72)' : 'rgba(246, 242, 233, 0.55)'
        ctx.fill()
        ctx.restore()
      }

      // 2. Refined Kyrgyz Tündük core geometry (double ring + 3x3 curved chamgarak ribs)
      ctx.save()
      ctx.rotate(-angle * 0.15 + mouseTiltX * 0.2)
      const tR = R * 0.54

      // Outer and inner Tündük rim
      ctx.beginPath()
      ctx.arc(0, 0, tR, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(220, 160, 46, 0.28)'
      ctx.lineWidth = 1.4
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(0, 0, tR * 0.9, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(220, 160, 46, 0.12)'
      ctx.lineWidth = 1
      ctx.stroke()

      // Curved chamgarak lattice (2 perpendicular sets of 3 arched ribs)
      ctx.strokeStyle = 'rgba(220, 160, 46, 0.2)'
      ctx.lineWidth = 1.1
      for (let setIdx = 0; setIdx < 2; setIdx++) {
        ctx.save()
        if (setIdx === 1) ctx.rotate(Math.PI / 2)
        for (const offset of [-0.26, 0, 0.26]) {
          const halfChord = Math.sqrt(Math.max(0.01, 1 - offset * offset)) * tR * 0.9
          const yOff = offset * tR * 0.9
          ctx.beginPath()
          ctx.moveTo(-halfChord, yOff)
          ctx.quadraticCurveTo(0, yOff - tR * 0.13, halfChord, yOff)
          ctx.stroke()
        }
        ctx.restore()
      }

      // 12 subtle radial solar rays (40-ray sun motif abstracted cleanly)
      ctx.strokeStyle = 'rgba(220, 160, 46, 0.14)'
      ctx.lineWidth = 1
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(Math.cos(a) * tR * 1.03, Math.sin(a) * tR * 1.03)
        ctx.lineTo(Math.cos(a) * tR * 1.14, Math.sin(a) * tR * 1.14)
        ctx.stroke()
      }
      ctx.restore()

      ctx.restore()

      if (!reduced && visible) rafId = requestAnimationFrame(draw)
    }

    const obs = new IntersectionObserver(
      entries => {
        visible = entries[0]?.isIntersecting ?? true
        if (visible && !rafId) rafId = requestAnimationFrame(draw)
      },
      { threshold: 0.02 }
    )
    obs.observe(canvas)
    rafId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(rafId)
      obs.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
    }
  }, [])

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />
}
