import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUp, Check, Maximize2, X } from 'lucide-react'
import { useLang } from '../context/LangContext'
import { CHAPTERS, COPY, STANDBY_SLIDES, type LangKey } from './about/aboutCopy'
import { TundukAstrolabeCanvas } from './about/TundukAstrolabeCanvas'
import { TianShanHorizon } from './about/TianShanHorizon'
import './AboutCinema.css'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export default function About() {
  const { lang, setLang } = useLang()
  const lk: LangKey = (lang === 'kg' || lang === 'en') ? lang : 'ru'
  const c = COPY[lk]
  const copyRef = useRef(c)
  copyRef.current = c

  const isAuth = useMemo(() => Boolean(typeof window !== 'undefined' && (localStorage.getItem('token') || localStorage.getItem('access'))), [])

  // ONLY non-scroll React state (zero setState inside scroll!)
  const [preloaderDone, setPreloaderDone] = useState(false)
  const [standbyIdx, setStandbyIdx] = useState(0)
  const [lightbox, setLightbox] = useState<{ src: string; cap: string } | null>(null)

  // Direct DOM refs for 60–144 FPS zero-rerender scroll choreography
  const rootRef = useRef<HTMLDivElement>(null)
  const progressBarRef = useRef<HTMLDivElement>(null)
  const folioNumRef = useRef<HTMLSpanElement>(null)
  const railBtnRefs = useRef<(HTMLButtonElement | null)[]>([])
  const cursorRef = useRef<HTMLDivElement>(null)
  const cursorLabelRef = useRef<HTMLSpanElement>(null)

  const ch01Ref = useRef<HTMLElement>(null)
  const portalRef = useRef<HTMLDivElement>(null)
  const splitLeftRef = useRef<HTMLSpanElement>(null)
  const splitRightRef = useRef<HTMLSpanElement>(null)
  const heroEyebrowRef = useRef<HTMLParagraphElement>(null)
  const whisperRef = useRef<HTMLDivElement>(null)

  const ch02Ref = useRef<HTMLElement>(null)
  const dialArcARef = useRef<SVGCircleElement>(null)
  const dialArcBRef = useRef<SVGCircleElement>(null)
  const dialNumRef = useRef<HTMLSpanElement>(null)
  const villageImgRef = useRef<HTMLImageElement>(null)

  const scrubRef = useRef<HTMLParagraphElement>(null)
  const scrubWordRefs = useRef<(HTMLSpanElement | null)[]>([])
  const stackCardRefs = useRef<(HTMLDivElement | null)[]>([])
  const previewLayerRefs = useRef<(HTMLDivElement | null)[]>([])
  const thumbBtnRefs = useRef<(HTMLButtonElement | null)[]>([])
  const previewUrlRef = useRef<HTMLSpanElement>(null)
  const previewTitleRef = useRef<HTMLSpanElement>(null)
  const activeFlagshipRef = useRef(0)

  const hWrapRef = useRef<HTMLDivElement>(null)
  const hTrackRef = useRef<HTMLDivElement>(null)
  const ribbon1Ref = useRef<HTMLDivElement>(null)
  const ribbon2Ref = useRef<HTMLDivElement>(null)

  const ch07Ref = useRef<HTMLElement>(null)
  const finaleBgRef = useRef<HTMLImageElement>(null)
  const activeChapterRef = useRef(0)

  const leadWords = useMemo(() => c.ch03Lead.trim().split(/\s+/), [c.ch03Lead])

  // Direct DOM helper to swap active flagship preview (zero React re-renders!)
  const selectFlagshipDOM = (idx: number) => {
    const clamped = clamp(idx, 0, copyRef.current.flagships.length - 1)
    activeFlagshipRef.current = clamped
    const item = copyRef.current.flagships[clamped]
    stackCardRefs.current.forEach((el, i) => el?.classList.toggle('is-selected', i === clamped))
    previewLayerRefs.current.forEach((el, i) => el?.classList.toggle('is-active', i === clamped))
    thumbBtnRefs.current.forEach((el, i) => el?.classList.toggle('is-active', i === clamped))
    if (previewUrlRef.current && item) previewUrlRef.current.textContent = item.url
    if (previewTitleRef.current && item) previewTitleRef.current.textContent = `${item.roman} · ${item.title}`
  }

  // Re-sync preview labels when language switches
  useEffect(() => {
    selectFlagshipDOM(activeFlagshipRef.current)
  }, [lk])

  // 1. Theatre Split Preloader
  useEffect(() => {
    const t = window.setTimeout(() => setPreloaderDone(true), 360)
    return () => window.clearTimeout(t)
  }, [])

  // 2. Standby Auto-Carousel (4.4s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setStandbyIdx(i => (i + 1) % STANDBY_SLIDES.length)
    }, 4400)
    return () => window.clearInterval(id)
  }, [])

  // 4. Desktop Magnetic Cursor (stops rAF when cursor is still!)
  useEffect(() => {
    const el = cursorRef.current
    if (!el || window.matchMedia('(hover: none)').matches || window.innerWidth <= 960) return

    let cx = window.innerWidth / 2
    let cy = window.innerHeight / 2
    let tx = cx
    let ty = cy
    let shown = false
    let rafId = 0

    const tick = () => {
      rafId = 0
      const dx = tx - cx
      const dy = ty - cy
      cx = Math.abs(dx) < 0.2 ? tx : cx + dx * 0.2
      cy = Math.abs(dy) < 0.2 ? ty : cy + dy * 0.2
      el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`
      if (Math.abs(tx - cx) > 0.2 || Math.abs(ty - cy) > 0.2) {
        rafId = requestAnimationFrame(tick)
      }
    }

    const onMove = (e: MouseEvent) => {
      tx = e.clientX
      ty = e.clientY
      if (!shown) {
        shown = true
        cx = tx
        cy = ty
        el.classList.add('is-visible')
      }
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-ec-cursor]')
      if (target) {
        if (cursorLabelRef.current) cursorLabelRef.current.textContent = target.getAttribute('data-ec-cursor') || ''
        el.classList.add('is-expanded')
      } else {
        el.classList.remove('is-expanded')
      }
      if (!rafId) rafId = requestAnimationFrame(tick)
    }

    const onLeave = () => {
      shown = false
      el.classList.remove('is-visible', 'is-expanded')
    }

    window.addEventListener('mousemove', onMove, { passive: true })
    document.addEventListener('mouseleave', onLeave)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseleave', onLeave)
    }
  }, [])

  // 5. IntersectionObserver Reveals + Ch 02 Clockwork Dial One-Shot Sweep (Zero scroll lag!)
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const fadeNodes = Array.from(root.querySelectorAll<HTMLElement>('.ec-fade-up'))
    if (reduced || typeof IntersectionObserver === 'undefined') {
      fadeNodes.forEach(n => n.classList.add('is-in'))
    } else {
      const fObs = new IntersectionObserver(
        entries => {
          entries.forEach(e => {
            if (e.isIntersecting) {
              e.target.classList.add('is-in')
              fObs.unobserve(e.target)
            }
          })
        },
        { threshold: 0.14 }
      )
      fadeNodes.forEach(n => fObs.observe(n))
    }

    // Ch 02 Clockwork Dial smooth sweep when entering viewport (pure rAF direct DOM)
    const ch02 = ch02Ref.current
    if (!ch02) return
    const setDial = (p: number) => {
      const arcA = 955 - 229 * clamp(p / 0.55, 0, 1)
      const arcB = 955 - 726 * clamp((p - 0.12) / 0.88, 0, 1)
      if (dialArcARef.current) dialArcARef.current.style.strokeDashoffset = arcA.toFixed(1)
      if (dialArcBRef.current) dialArcBRef.current.style.strokeDashoffset = arcB.toFixed(1)
      if (dialNumRef.current) dialNumRef.current.textContent = `${Math.round(p * 100)}%`
    }

    if (reduced) {
      setDial(1)
      return
    }

    let dRaf = 0
    const dObs = new IntersectionObserver(
      entries => {
        if (!entries[0]?.isIntersecting) return
        dObs.disconnect()
        const start = performance.now()
        const dur = 1150
        const step = (now: number) => {
          const t = clamp((now - start) / dur, 0, 1)
          const eased = 1 - Math.pow(1 - t, 3)
          setDial(eased)
          if (t < 1) dRaf = requestAnimationFrame(step)
        }
        dRaf = requestAnimationFrame(step)
      },
      { threshold: 0.25 }
    )
    dObs.observe(ch02)

    return () => {
      cancelAnimationFrame(dRaf)
      dObs.disconnect()
    }
  }, [])

  // 6. UNIFIED 60–144 FPS ZERO-RERENDER SCROLL ENGINE (Lerped GPU Transforms Only!)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let rafId = 0
    let targetY = window.scrollY
    let smoothY = targetY
    let vh = window.innerHeight || 800
    let vw = window.innerWidth || 1280
    let docMax = Math.max(1, document.documentElement.scrollHeight - vh)

    // Cached layout geometry (updated ONLY on load/resize — NEVER read inside rAF!)
    let ch01Top = 0, ch01H = 1200
    let ch02Top = 0, ch02H = 800
    let scrubTop = 0, scrubH = 200
    let cardTops: number[] = []
    let hWrapTop = 0, hWrapH = 2200
    let ch07Top = 0, ch07H = 800
    let chapterBounds: { top: number; bottom: number }[] = []

    const measure = () => {
      vh = window.innerHeight || 800
      vw = window.innerWidth || 1280
      docMax = Math.max(1, document.documentElement.scrollHeight - vh)

      if (ch01Ref.current) {
        const r = ch01Ref.current.getBoundingClientRect()
        ch01Top = r.top + window.scrollY
        ch01H = r.height
      }
      if (ch02Ref.current) {
        const r = ch02Ref.current.getBoundingClientRect()
        ch02Top = r.top + window.scrollY
        ch02H = r.height
      }
      if (scrubRef.current) {
        const r = scrubRef.current.getBoundingClientRect()
        scrubTop = r.top + window.scrollY
        scrubH = Math.max(80, r.height)
      }
      // Measure natural un-stuck offsets of stack cards via offsetParent chain
      cardTops = stackCardRefs.current.map(card => {
        if (!card) return 0
        let y = 0
        let node: HTMLElement | null = card
        while (node) {
          y += node.offsetTop
          node = node.offsetParent as HTMLElement | null
        }
        return y
      })
      if (hWrapRef.current) {
        const r = hWrapRef.current.getBoundingClientRect()
        hWrapTop = r.top + window.scrollY
        hWrapH = r.height
      }
      if (ch07Ref.current) {
        const r = ch07Ref.current.getBoundingClientRect()
        ch07Top = r.top + window.scrollY
        ch07H = r.height
      }
      chapterBounds = CHAPTERS.map(ch => {
        const el = document.getElementById(ch.id)
        if (!el) return { top: 0, bottom: 0 }
        const r = el.getBoundingClientRect()
        return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY }
      })
    }

    const applyChapterDOM = (idx: number) => {
      if (idx === activeChapterRef.current) return
      activeChapterRef.current = idx
      const ch = CHAPTERS[idx]
      if (!ch) return
      if (folioNumRef.current) folioNumRef.current.textContent = ch.num
      if (rootRef.current) rootRef.current.setAttribute('data-chrome', ch.chrome)
      railBtnRefs.current.forEach((btn, i) => btn?.classList.toggle('is-active', i === idx))
    }

    let lastLitCount = -1

    const tick = () => {
      rafId = 0
      const dy = targetY - smoothY
      smoothY = Math.abs(dy) < 0.25 ? targetY : smoothY + dy * 0.14
      const isDesktop = vw > 960

      // 1) Progress Hairline (GPU scaleX)
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${clamp(smoothY / docMax, 0, 1).toFixed(4)})`
      }

      // 2) Ch 01 GPU Portal Expansion (transform scale3d + translate3d — ZERO clip-path repaint!)
      if (isDesktop && !reduced) {
        const span1 = Math.max(1, ch01H - vh)
        const p1 = clamp((smoothY - ch01Top) / span1, 0, 1)
        const sx = 0.73 + 0.27 * p1
        const sy = 0.55 + 0.45 * p1
        const ty = -6.5 * (1 - p1)
        if (portalRef.current) {
          portalRef.current.style.transform = `translate3d(0, ${ty.toFixed(2)}vh, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`
        }
        const fade = clamp(1 - p1 * 1.7, 0, 1)
        if (splitLeftRef.current) {
          splitLeftRef.current.style.transform = `translate3d(${(-24 * p1).toFixed(2)}%, 0, 0)`
          splitLeftRef.current.style.opacity = fade.toFixed(3)
        }
        if (splitRightRef.current) {
          splitRightRef.current.style.transform = `translate3d(${(24 * p1).toFixed(2)}%, 0, 0)`
          splitRightRef.current.style.opacity = fade.toFixed(3)
        }
        if (heroEyebrowRef.current) {
          heroEyebrowRef.current.style.opacity = fade.toFixed(3)
          heroEyebrowRef.current.style.transform = `translate3d(0, ${(-16 * p1).toFixed(1)}px, 0)`
        }
        if (whisperRef.current) {
          whisperRef.current.style.opacity = clamp(1 - p1 * 2.6, 0, 1).toFixed(3)
        }
      }

      // 3) Ch 02 Portrait subtle vertical GPU parallax
      if (villageImgRef.current && !reduced) {
        const rel2 = clamp((smoothY + vh - ch02Top) / (ch02H + vh), 0, 1)
        const py = (rel2 - 0.5) * -36
        villageImgRef.current.style.transform = `translate3d(0, ${py.toFixed(1)}px, 0)`
      }

      // 4) Ch 03 Word-by-word scrub (direct classList mutation, ZERO React re-render!)
      const words = scrubWordRefs.current
      if (words.length > 0) {
        const sp = reduced ? 1 : clamp((smoothY + vh * 0.86 - scrubTop) / (scrubH + vh * 0.35), 0, 1)
        const litCount = Math.round(sp * words.length)
        if (litCount !== lastLitCount) {
          lastLitCount = litCount
          words.forEach((w, i) => w?.classList.toggle('is-lit', i < litCount))
        }
      }

      // 5) Ch 03 Sticky Stack Card depth scaling + auto-preview swap (zero React setState!)
      if (isDesktop && !reduced && cardTops.length > 0) {
        let best = 0
        for (let i = 0; i < cardTops.length; i++) {
          const card = stackCardRefs.current[i]
          if (!card) continue
          if (smoothY + vh * 0.38 >= cardTops[i]) best = i
          if (i < cardTops.length - 1) {
            const nextTop = cardTops[i + 1]
            const pScale = clamp((smoothY + vh * 0.82 - nextTop) / (vh * 0.55), 0, 1)
            const s = 1 - pScale * (0.06 - i * 0.008)
            card.style.transform = `scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`
          } else {
            card.style.transform = 'scale3d(1, 1, 1)'
          }
        }
        if (best !== activeFlagshipRef.current) {
          selectFlagshipDOM(best)
        }
      }

      // 6) Ch 04 · 05 · 06 Smooth Lerped Horizontal Panorama + Opposing Kinetic Ribbons
      let hProgress = 0
      let insideH = false
      if (isDesktop && hTrackRef.current) {
        const hSpan = Math.max(1, hWrapH - vh)
        hProgress = clamp((smoothY - hWrapTop) / hSpan, 0, 1)
        insideH = smoothY + vh * 0.45 >= hWrapTop && smoothY + vh * 0.45 <= hWrapTop + hWrapH
        hTrackRef.current.style.transform = `translate3d(${(-hProgress * 200).toFixed(3)}vw, 0, 0)`
        if (ribbon1Ref.current) {
          ribbon1Ref.current.style.transform = `translate3d(${(12 - hProgress * 46).toFixed(2)}%, 0, 0)`
        }
        if (ribbon2Ref.current) {
          ribbon2Ref.current.style.transform = `translate3d(${(-26 + hProgress * 44).toFixed(2)}%, 0, 0)`
        }
      }

      // 7) Ch 07 Sunrise Finale GPU zoom-out
      if (finaleBgRef.current && !reduced) {
        const p7 = clamp((smoothY + vh - ch07Top) / (ch07H + vh * 0.5), 0, 1)
        const sc = 1.15 - 0.15 * p7
        finaleBgRef.current.style.transform = `scale3d(${sc.toFixed(4)}, ${sc.toFixed(4)}, 1)`
      }

      // 8) Active Chapter Folio + Dark/Light Chrome Flip (direct DOM, zero React re-render!)
      let nextCh = 0
      if (isDesktop && insideH) {
        if (hProgress < 0.33) nextCh = 3
        else if (hProgress < 0.67) nextCh = 4
        else nextCh = 5
      } else {
        const mid = smoothY + vh * 0.46
        const checkIds = isDesktop ? [0, 1, 2, 6] : [0, 1, 2, 3, 4, 5, 6]
        for (const idx of checkIds) {
          const b = chapterBounds[idx]
          if (!b) continue
          if (mid >= b.top && mid <= b.bottom) {
            nextCh = idx
            break
          }
          if (mid >= b.top) nextCh = idx
        }
      }
      applyChapterDOM(nextCh)

      if (Math.abs(targetY - smoothY) > 0.25) {
        rafId = requestAnimationFrame(tick)
      }
    }

    const wake = () => {
      if (!rafId) rafId = requestAnimationFrame(tick)
    }
    const onScroll = () => {
      targetY = window.scrollY
      wake()
    }
    const onResize = () => {
      measure()
      wake()
    }

    measure()
    const tInit = window.setTimeout(() => { measure(); wake() }, 350)
    const ro = typeof ResizeObserver !== 'undefined' && rootRef.current
      ? new ResizeObserver(() => { measure(); wake() })
      : null
    if (ro && rootRef.current) ro.observe(rootRef.current)
    wake()

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('load', onResize)
    return () => {
      window.clearTimeout(tInit)
      ro?.disconnect()
      cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('load', onResize)
    }
  }, [leadWords.length])

  const scrollToChapter = (idx: number) => {
    const clamped = clamp(idx, 0, CHAPTERS.length - 1)
    const ch = CHAPTERS[clamped]
    if (typeof ch.hIndex === 'number' && window.innerWidth > 960 && hWrapRef.current) {
      const wrapTop = hWrapRef.current.getBoundingClientRect().top + window.scrollY
      const span = Math.max(1, hWrapRef.current.offsetHeight - window.innerHeight)
      window.scrollTo({ top: wrapTop + span * (ch.hIndex / 2), behavior: 'smooth' })
      return
    }
    const el = document.getElementById(ch.id)
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY
      window.scrollTo({ top: y, behavior: 'smooth' })
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null)
        return
      }
      if (lightbox) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        scrollToChapter(activeChapterRef.current + 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        scrollToChapter(activeChapterRef.current - 1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        scrollToChapter(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        scrollToChapter(CHAPTERS.length - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox])

  return (
    <div ref={rootRef} className="ec-root" data-chrome="dark">
      {/* Top Scroll Progress Hairline */}
      <div className="ec-progress" aria-hidden="true">
        <div ref={progressBarRef} className="ec-progress-bar" />
      </div>

      {/* Theatre Split Preloader */}
      <div className={`ec-preloader ${preloaderDone ? 'is-done' : ''}`} aria-hidden="true">
        <div className="ec-preloader-panel ec-preloader-panel--top" />
        <div className="ec-preloader-panel ec-preloader-panel--bottom" />
        <div className="ec-preloader-center">
          <svg className="ec-tunduk-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <circle cx="32" cy="32" r="28" stroke="#dca02e" strokeWidth="1.5" strokeDasharray="176" />
            <circle cx="32" cy="32" r="22" stroke="rgba(220,160,46,0.45)" strokeWidth="1" />
            <path d="M14 24 Q32 16 50 24 M12 32 Q32 24 52 32 M14 40 Q32 32 50 40" stroke="#dca02e" strokeWidth="1.2" />
            <path d="M24 14 Q16 32 24 50 M32 12 Q24 32 32 52 M40 14 Q32 32 40 50" stroke="#dca02e" strokeWidth="1.2" />
          </svg>
          <span>{c.preloaderTag}</span>
        </div>
      </div>

      {/* Magnetic Editorial Cursor Follower */}
      <div ref={cursorRef} className="ec-cursor" aria-hidden="true">
        <span ref={cursorLabelRef} />
      </div>

      {/* Mobile Solid Adaptive Top Bar */}
      <div className="ec-mobile-topbar" aria-hidden="true" />

      {/* Minimal Floating Chrome: Top-Left Brand + Return to Platform */}
      <div className="ec-corner-left">
        <button type="button" className="ec-brand-btn" onClick={() => scrollToChapter(0)} aria-label="EduPlatform — в начало">
          <img src="/logo.svg" alt="EduPlatform" />
          <span>EduPlatform</span>
        </button>
        <Link to={isAuth ? '/dashboard' : '/login'} className="ec-nav-pill">
          {isAuth ? (
            <>
              <ArrowLeft size={13} /> {c.backToApp}
            </>
          ) : (
            <>
              {c.signIn} <ArrowRight size={13} />
            </>
          )}
        </Link>
      </div>

      {/* Minimal Floating Chrome: Top-Right Language + Folio 01/07 */}
      <div className="ec-corner-right">
        <div className="ec-lang-pills" role="group" aria-label="Язык">
          {(['ru', 'kg', 'en'] as LangKey[]).map(code => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`ec-lang-btn ${lk === code ? 'is-active' : ''}`}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="ec-folio" aria-hidden="true">
          <span ref={folioNumRef}>01</span>
          <em>/</em>
          <span>07</span>
        </div>
      </div>

      {/* Right-Edge Interactive Chapter Rail */}
      <nav className="ec-rail" aria-label="Навигация по главам">
        {CHAPTERS.map((ch, idx) => (
          <button
            key={ch.id}
            ref={el => { railBtnRefs.current[idx] = el }}
            type="button"
            onClick={() => scrollToChapter(idx)}
            className={`ec-rail-dot ${idx === 0 ? 'is-active' : ''}`}
            aria-label={`${ch.num}. ${ch.title[lk]}`}
          >
            <span className="ec-rail-name">{ch.num} · {ch.title[lk]}</span>
            <span className="ec-rail-line" />
          </button>
        ))}
      </nav>

      {/* ============================================================
          CHAPTER 01 — GOLDEN SPIRAL GLOBE + GPU EXPANDING PORTAL
         ============================================================ */}
      <section id="ch-01" ref={ch01Ref} className="ec-ch01">
        <div className="ec-ch01-stage">
          <TundukAstrolabeCanvas />

          <div className="ec-ch01-heading">
            <p ref={heroEyebrowRef} className="ec-eyebrow ec-eyebrow--gold">
              {c.heroEyebrow}
            </p>
            <h1 className="ec-ch01-title">
              <span className="ec-mask-line">
                <span ref={splitLeftRef} className="ec-hero-line">{c.heroLine1}</span>
              </span>
              <span className="ec-mask-line">
                <span ref={splitRightRef} className="ec-hero-line ec-hero-line--2">
                  <em>{c.heroLine2Em}</em>
                </span>
              </span>
            </h1>
          </div>

          <div
            ref={portalRef}
            className="ec-portal"
            data-ec-cursor={c.cursorPhoto}
            onClick={() => {
              const cur = STANDBY_SLIDES[standbyIdx]
              setLightbox({ src: cur.src, cap: cur.caption[lk] })
            }}
          >
            <div className="ec-standby-slides">
              {STANDBY_SLIDES.map((sl, i) => (
                <div key={sl.src} className={`ec-standby-slide ${i === standbyIdx ? 'is-active' : ''}`}>
                  <img src={sl.src} alt={sl.caption[lk]} loading={i === 0 ? 'eager' : 'lazy'} />
                </div>
              ))}
            </div>
            <div className="ec-portal-shade" />
          </div>

          <div className="ec-standby-hud">
            <div className="ec-standby-caption">
              <span className="ec-standby-dot" />
              <span>{STANDBY_SLIDES[standbyIdx].caption[lk]}</span>
            </div>
            <div className="ec-standby-right">
              <span className="ec-standby-counter">0{standbyIdx + 1} / 0{STANDBY_SLIDES.length}</span>
              <div className="ec-standby-bars" role="tablist" aria-label="Слайды платформы">
                {STANDBY_SLIDES.map((sl, i) => (
                  <button
                    key={sl.src}
                    type="button"
                    aria-label={sl.caption[lk]}
                    onClick={() => setStandbyIdx(i)}
                    className={`ec-standby-bar ${i < standbyIdx ? 'is-done' : ''} ${i === standbyIdx ? 'is-running' : ''}`}
                  >
                    <i key={`${standbyIdx}-${i}`} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div ref={whisperRef} className="ec-whisper" aria-hidden="true">
            <i />
            <span>{c.scrollWhisper}</span>
            <i />
          </div>
        </div>
      </section>

      <TianShanHorizon />

      {/* ============================================================
          CHAPTER 02 — CLOCKWORK ACCESS DIAL + VILLAGE PORTRAIT
         ============================================================ */}
      <section id="ch-02" ref={ch02Ref} className="ec-ch02">
        <div className="ec-container">
          <div className="ec-ch02-grid">
            <div className="ec-dial-col ec-fade-up">
              <div className="ec-dial-stage">
                <svg className="ec-dial-svg" viewBox="0 0 360 360" aria-hidden="true">
                  <circle className="ec-dial-track" cx="180" cy="180" r="152" />
                  <circle ref={dialArcARef} className="ec-dial-arc-a" cx="180" cy="180" r="152" />
                  <circle ref={dialArcBRef} className="ec-dial-arc-b" cx="180" cy="180" r="152" />
                </svg>
                <div className="ec-dial-center">
                  <span ref={dialNumRef} className="ec-dial-num">100%</span>
                  <span className="ec-dial-unit">{c.dialUnit}</span>
                  <span className="ec-dial-sub">{c.dialSub}</span>
                </div>
              </div>

              <div className="ec-kpi-strip">
                <div>
                  <strong>{c.kpi1Val}</strong>
                  <span>{c.kpi1Lbl}</span>
                </div>
                <div>
                  <strong>{c.kpi2Val}</strong>
                  <span>{c.kpi2Lbl}</span>
                </div>
                <div>
                  <strong>{c.kpi3Val}</strong>
                  <span>{c.kpi3Lbl}</span>
                </div>
              </div>
            </div>

            <div>
              <div className="ec-fade-up">
                <p className="ec-eyebrow ec-eyebrow--gold">{c.ch02Eyebrow}</p>
                <h2 className="ec-display">
                  {c.ch02Title1}
                  <em>{c.ch02TitleEm}</em>
                </h2>
              </div>
              <div className="ec-tracks">
                {c.tracks.map((tr, i) => (
                  <div
                    key={tr.title}
                    className="ec-track-row ec-fade-up"
                    style={{ '--ec-delay': `${100 + i * 90}ms` } as React.CSSProperties}
                  >
                    <div className="ec-track-head">
                      <h3>{tr.title}</h3>
                      <span>{tr.tag}</span>
                    </div>
                    <p>{tr.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <figure
              className="ec-portrait ec-fade-up"
              style={{ '--ec-delay': '180ms' } as React.CSSProperties}
              data-ec-cursor={c.cursorPhoto}
              onClick={() => setLightbox({ src: '/about/mission_village_v2.webp', cap: c.portraitCap })}
            >
              <div className="ec-portrait-box">
                <img ref={villageImgRef} src="/about/mission_village_v2.webp" alt={c.portraitCap} loading="lazy" />
              </div>
              <figcaption>{c.portraitCap}</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ============================================================
          CHAPTER 03 — WORD SCRUB + 5 STICKY STACKING FLAGSHIPS
         ============================================================ */}
      <section id="ch-03" className="ec-ch03">
        <div className="ec-container">
          <div className="ec-ch03-header">
            <div className="ec-fade-up">
              <p className="ec-eyebrow">{c.ch03Eyebrow}</p>
              <h2 className="ec-display">
                {c.ch03Title1}
                <em>{c.ch03TitleEm}</em>
              </h2>
            </div>
            <p ref={scrubRef} className="ec-scrub-text">
              {leadWords.map((word, idx) => (
                <span
                  key={`${word}-${idx}`}
                  ref={el => { scrubWordRefs.current[idx] = el }}
                  className="ec-scrub-word"
                >
                  {word}{' '}
                </span>
              ))}
            </p>
          </div>

          <div className="ec-projects-grid">
            <div className="ec-stack-deck">
              {c.flagships.map((item, idx) => (
                <div
                  key={item.roman}
                  ref={el => { stackCardRefs.current[idx] = el }}
                  className={`ec-stack-card ${idx === 0 ? 'is-selected' : ''}`}
                  style={{ '--ec-stack-i': idx } as React.CSSProperties}
                  onMouseEnter={() => selectFlagshipDOM(idx)}
                  onClick={() => selectFlagshipDOM(idx)}
                >
                  <div className="ec-stack-top">
                    <span className="ec-stack-roman">{item.roman}</span>
                    <span className="ec-stack-tag">{item.tag}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                  <Link
                    to={isAuth ? item.to : '/login'}
                    className="ec-stack-link"
                    onClick={e => e.stopPropagation()}
                  >
                    {c.openSection} <ArrowRight size={14} />
                  </Link>
                </div>
              ))}
            </div>

            <div className="ec-sticky-preview">
              <div className="ec-browser-shell">
                <div className="ec-browser-bar" aria-hidden="true">
                  <span className="ec-browser-dots"><i /><i /><i /></span>
                  <span ref={previewUrlRef} className="ec-browser-url">{c.flagships[0].url}</span>
                  <span style={{ width: 32 }} />
                </div>
                <div
                  className="ec-preview-frame"
                  data-ec-cursor={c.cursorPhoto}
                  onClick={() => {
                    const cur = copyRef.current.flagships[activeFlagshipRef.current]
                    if (cur) setLightbox({ src: cur.img, cap: `${cur.roman}. ${cur.title}` })
                  }}
                >
                  {c.flagships.map((f, i) => (
                    <div
                      key={f.roman}
                      ref={el => { previewLayerRefs.current[i] = el }}
                      className={`ec-preview-layer ${i === 0 ? 'is-active' : ''}`}
                    >
                      <img src={f.img} alt={f.title} loading="lazy" />
                    </div>
                  ))}
                  <div className="ec-preview-pill">
                    <span className="ec-preview-badge"><Maximize2 size={12} /></span>
                    <span ref={previewTitleRef}>{c.flagships[0].roman} · {c.flagships[0].title}</span>
                  </div>
                </div>
              </div>

              <div className="ec-preview-thumbs" role="tablist" aria-label="Выбор скриншота модуля">
                {c.flagships.map((f, i) => (
                  <button
                    key={f.roman}
                    ref={el => { thumbBtnRefs.current[i] = el }}
                    type="button"
                    aria-label={f.title}
                    onClick={() => selectFlagshipDOM(i)}
                    className={`ec-thumb-btn ${i === 0 ? 'is-active' : ''}`}
                  >
                    <img src={f.img} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          CHAPTERS 04 · 05 · 06 — SMOOTH LERPED 300VW HORIZONTAL PANORAMA
         ============================================================ */}
      <div ref={hWrapRef} className="ec-hwrap">
        <div className="ec-hsticky">
          <div ref={hTrackRef} className="ec-htrack">
            {/* PANEL 04: WHO IT SERVES (OBSIDIAN DARK) */}
            <section id="ch-04" className="ec-hpanel ec-hpanel--04">
              <div className="ec-hinner">
                <div className="ec-htop">
                  <div>
                    <p className="ec-eyebrow ec-eyebrow--gold">{c.ch04Eyebrow}</p>
                    <h2 className="ec-display">
                      {c.ch04Title1}
                      <em>{c.ch04TitleEm}</em>
                    </h2>
                  </div>
                  <div className="ec-htag">{c.ch04Tag}</div>
                </div>

                <div className="ec-h04-grid">
                  <div className="ec-roles-grid">
                    {c.roles.map(r => (
                      <div key={r.badge} className="ec-role-card">
                        <div>
                          <div className="ec-role-badge">{r.badge}</div>
                          <h3>{r.title}</h3>
                          <p>{r.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <figure
                    className="ec-h04-photo"
                    data-ec-cursor={c.cursorPhoto}
                    onClick={() => setLightbox({ src: '/about/courses_1000_v2.webp', cap: c.ch04PhotoCap })}
                  >
                    <div className="ec-hphoto-wrap">
                      <img src="/about/courses_1000_v2.webp" alt={c.ch04PhotoCap} loading="lazy" />
                    </div>
                    <figcaption>{c.ch04PhotoCap}</figcaption>
                  </figure>
                </div>
              </div>
            </section>

            {/* PANEL 05: ROYAL COBALT + OPPOSING KINETIC SERIF RIBBONS */}
            <section id="ch-05" className="ec-hpanel ec-hpanel--05">
              <div className="ec-ribbons" aria-hidden="true">
                <div ref={ribbon1Ref} className="ec-ribbon">
                  OFFLINE PWA · 10 3D LABS · POSTGRESQL 18 · TLDRAW 2D/3D · 1000 LEVELS ·
                </div>
                <div ref={ribbon2Ref} className="ec-ribbon">
                  KYRGYZ · RUSSIAN · ENGLISH · ZERO PAYWALLS · ACCESSIBILITY FIRST ·
                </div>
              </div>

              <div className="ec-hinner ec-h05-inner">
                <div className="ec-htop">
                  <div>
                    <p className="ec-eyebrow ec-eyebrow--gold">{c.ch05Eyebrow}</p>
                    <h2 className="ec-display">
                      {c.ch05Title1}
                      <em>{c.ch05TitleEm}</em>
                    </h2>
                  </div>
                  <div className="ec-htag">{c.ch05Tag}</div>
                </div>

                <div className="ec-h05-gallery">
                  {c.ch05Gallery.map(item => (
                    <figure
                      key={item.src}
                      className="ec-shot"
                      data-ec-cursor={c.cursorPhoto}
                      onClick={() => setLightbox({ src: item.src, cap: item.cap })}
                    >
                      <div className="ec-shot-box">
                        <span className="ec-shot-chip">{item.chip}</span>
                        <img src={item.src} alt={item.cap} loading="lazy" />
                      </div>
                      <figcaption>{item.cap}</figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            </section>

            {/* PANEL 06: ALABASTER HONEST COMPARISON */}
            <section id="ch-06" className="ec-hpanel ec-hpanel--06">
              <div className="ec-hinner">
                <div className="ec-htop">
                  <div>
                    <p className="ec-eyebrow">{c.ch06Eyebrow}</p>
                    <h2 className="ec-display">
                      {c.ch06Title1}
                      <em>{c.ch06TitleEm}</em>
                    </h2>
                  </div>
                  <div className="ec-htag">{c.ch06Tag}</div>
                </div>

                <div className="ec-pills">
                  {c.pills.map(p => (
                    <span key={p}>{p}</span>
                  ))}
                </div>

                <div className="ec-compare-wrap">
                  <table className="ec-compare-table">
                    <thead>
                      <tr>
                        {c.compareCols.map((col, i) => (
                          <th key={col} className={i === 1 ? 'is-us' : ''}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {c.compareRows.map(row => (
                        <tr key={row[0]}>
                          {row.map((cell, i) => (
                            <td key={i} className={i === 1 ? 'is-us' : ''}>
                              {i === 1 ? (
                                <span className="ec-check-us"><Check size={15} /> {cell}</span>
                              ) : cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* ============================================================
          CHAPTER 07 — EXECUTIVE SUNRISE FINALE
         ============================================================ */}
      <section id="ch-07" ref={ch07Ref} className="ec-ch07">
        <div className="ec-ch07-backdrop">
          <img ref={finaleBgRef} src="/about/finale_horizon_v2.webp" alt="" loading="lazy" />
          <div className="ec-ch07-shade" />
        </div>

        <div className="ec-container">
          <div className="ec-ch07-content">
            <div className="ec-fade-up">
              <div className="ec-ch07-badge">
                <img src="/logo.svg" alt="" />
                <span>{c.ch07Badge}</span>
              </div>
              <h2 className="ec-ch07-title">
                <span>{c.ch07Line1}</span>
                <span>{c.ch07Line2}</span>
                <em>{c.ch07Line3Em}</em>
              </h2>
              <p className="ec-ch07-sub">{c.ch07Sub}</p>

              <div className="ec-ch07-actions">
                <Link to={isAuth ? '/dashboard' : '/login'} className="ec-cta-primary">
                  {isAuth ? c.ctaMainAuth : c.ctaMainGuest} <ArrowRight size={17} />
                </Link>
                {isAuth && (
                  <>
                    <Link to="/lessons/new" className="ec-cta-secondary">{c.ctaBuilder}</Link>
                    <Link to="/duo-courses" className="ec-cta-secondary">{c.ctaCourses}</Link>
                  </>
                )}
                <button type="button" onClick={() => scrollToChapter(0)} className="ec-top-link">
                  <ArrowUp size={15} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 4 }} />
                  {c.backTop}
                </button>
              </div>
            </div>

            <aside className="ec-author-card ec-fade-up" style={{ '--ec-delay': '120ms' } as React.CSSProperties}>
              <div className="ec-author-kicker">{c.authorKicker}</div>
              <div className="ec-author-name">{c.authorName}</div>
              <div className="ec-author-meta">{c.authorMeta}</div>
              <div className="ec-author-badges">
                {c.authorBadges.map(b => (
                  <span key={b}>{b}</span>
                ))}
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* Fullscreen Lightbox */}
      {lightbox && (
        <div
          className="ec-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.cap}
          onClick={() => setLightbox(null)}
        >
          <button type="button" className="ec-lightbox-close" onClick={() => setLightbox(null)} aria-label="Закрыть просмотр">
            <X size={20} />
          </button>
          <div className="ec-lightbox-inner" onClick={e => e.stopPropagation()}>
            <img src={lightbox.src} alt={lightbox.cap} />
            <p className="ec-lightbox-cap">{lightbox.cap}</p>
          </div>
        </div>
      )}
    </div>
  )
}
