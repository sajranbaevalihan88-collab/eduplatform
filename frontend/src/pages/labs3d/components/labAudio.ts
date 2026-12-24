// Zero-KB procedural Web Audio API sound effects for 3D Laboratories

const MUTE_KEY = 'edu_labs3d_muted_v1'

let audioCtx: AudioContext | null = null

export function isLabMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function setLabMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    // ignore storage quota errors
  }
}

function getCtx(): AudioContext | null {
  if (isLabMuted() || typeof window === 'undefined') return null
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    if (!audioCtx) audioCtx = new Ctor()
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume()
    }
    return audioCtx
  } catch {
    return null
  }
}

function makeNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1
  }
  return buf
}

export function playSwitchClack(closed: boolean): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    // Metallic clack transient
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(closed ? 520 : 380, now)
    osc.frequency.exponentialRampToValueAtTime(closed ? 140 : 110, now + 0.06)
    gain.gain.setValueAtTime(0.18, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.07)

    // Short snap noise
    const noise = ctx.createBufferSource()
    noise.buffer = makeNoiseBuffer(ctx, 0.04)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(closed ? 2100 : 1500, now)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.15, now)
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.04)
    noise.connect(bp).connect(ng).connect(ctx.destination)
    noise.start(now)
  } catch {
    // ignore
  }
}

export function playBulbClick(screwedIn: boolean): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(screwedIn ? 620 : 780, now)
    osc.frequency.exponentialRampToValueAtTime(screwedIn ? 940 : 440, now + 0.07)
    gain.gain.setValueAtTime(0.11, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.085)
  } catch {
    // ignore
  }
}

export function playLiquidPour(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const dur = 0.42
    const noise = ctx.createBufferSource()
    noise.buffer = makeNoiseBuffer(ctx, dur)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 3.2
    bp.frequency.setValueAtTime(580, now)
    bp.frequency.exponentialRampToValueAtTime(1250, now + dur)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.01, now)
    gain.gain.linearRampToValueAtTime(0.14, now + 0.06)
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    noise.connect(bp).connect(gain).connect(ctx.destination)
    noise.start(now)
  } catch {
    // ignore
  }
}

export function playFizzBurst(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const dur = 0.65
    const noise = ctx.createBufferSource()
    noise.buffer = makeNoiseBuffer(ctx, dur)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(3200, now)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.01, now)
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    noise.connect(hp).connect(gain).connect(ctx.destination)
    noise.start(now)
  } catch {
    // ignore
  }
}

export function playFlameWhoosh(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const dur = 0.32
    const noise = ctx.createBufferSource()
    noise.buffer = makeNoiseBuffer(ctx, dur)
    const lp = ctx.createBiquadFilter()
    lp.type = 'bandpass'
    lp.Q.value = 1.4
    lp.frequency.setValueAtTime(220, now)
    lp.frequency.exponentialRampToValueAtTime(480, now + 0.14)
    lp.frequency.exponentialRampToValueAtTime(160, now + dur)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.01, now)
    gain.gain.linearRampToValueAtTime(0.16, now + 0.07)
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    noise.connect(lp).connect(gain).connect(ctx.destination)
    noise.start(now)
  } catch {
    // ignore
  }
}

export function playPopTest(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(460, now)
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.12)
    gain.gain.setValueAtTime(0.24, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.15)
  } catch {
    // ignore
  }
}

export function playCannonBoom(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    // Low punch
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(160, now)
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28)
    g.gain.setValueAtTime(0.28, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34)
    osc.connect(g).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.35)

    // Blast crack
    const noise = ctx.createBufferSource()
    noise.buffer = makeNoiseBuffer(ctx, 0.25)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(950, now)
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.24)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.2, now)
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.25)
    noise.connect(lp).connect(ng).connect(ctx.destination)
    noise.start(now)
  } catch {
    // ignore
  }
}

export function playPendulumTick(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1320, now)
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.025)
    g.gain.setValueAtTime(0.045, now)
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.028)
    osc.connect(g).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.03)
  } catch {
    // ignore
  }
}

export function playTaskSuccess(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    ;[587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      const t0 = now + i * 0.09
      osc.frequency.setValueAtTime(freq, t0)
      g.gain.setValueAtTime(0.001, t0)
      g.gain.linearRampToValueAtTime(0.1, t0 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24)
      osc.connect(g).connect(ctx.destination)
      osc.start(t0)
      osc.stop(t0 + 0.25)
    })
  } catch {
    // ignore
  }
}

export function playPcPowerOn(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    // Relay click + ascending boot tone
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(440, now)
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14)
    g.gain.setValueAtTime(0.001, now)
    g.gain.linearRampToValueAtTime(0.12, now + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
    osc.connect(g).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.24)
  } catch {
    // ignore
  }
}

export function playPcErrorBeep(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    // Classic BIOS POST DRAM error 3 short beeps
    ;[0, 0.18, 0.36].forEach((offset) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'square'
      osc.frequency.setValueAtTime(920, now + offset)
      g.gain.setValueAtTime(0.08, now + offset)
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12)
      osc.connect(g).connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.13)
    })
  } catch {
    // ignore
  }
}

export function playWoodSlice(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const dur = 0.24
    const noise = ctx.createBufferSource()
    noise.buffer = makeNoiseBuffer(ctx, dur)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 2.0
    bp.frequency.setValueAtTime(900, now)
    bp.frequency.exponentialRampToValueAtTime(340, now + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.14, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + dur)
    noise.connect(bp).connect(g).connect(ctx.destination)
    noise.start(now)
  } catch {
    // ignore
  }
}

export function playVolcanoRumble(): void {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const dur = 0.85
    const noise = ctx.createBufferSource()
    noise.buffer = makeNoiseBuffer(ctx, dur)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(220, now)
    lp.frequency.exponentialRampToValueAtTime(65, now + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.02, now)
    g.gain.linearRampToValueAtTime(0.28, now + 0.1)
    g.gain.exponentialRampToValueAtTime(0.001, now + dur)
    noise.connect(lp).connect(g).connect(ctx.destination)
    noise.start(now)
  } catch {
    // ignore
  }
}
