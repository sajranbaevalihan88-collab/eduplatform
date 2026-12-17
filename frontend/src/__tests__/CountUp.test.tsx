import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, act } from '@testing-library/react'
import { CountUp } from '../pages/Dashboard'

describe('CountUp', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('never renders negative values even when RAF timestamp precedes performance.now()', () => {
    let rafCb: FrameRequestCallback | null = null
    vi.spyOn(performance, 'now').mockReturnValue(1000)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCb = cb
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    const { container } = render(<CountUp value={42} />)
    expect(Number(container.textContent)).toBeGreaterThanOrEqual(0)

    // Simulate frame timestamp earlier than t0 (classic browser RAF edge case)
    act(() => {
      rafCb?.(950)
    })
    expect(container.textContent).toBe('0')

    // Simulate animation completion
    act(() => {
      rafCb?.(1900)
    })
    expect(container.textContent).toBe('42')
  })

  it('clamps negative and NaN values safely to 0', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(performance.now() + 1000)
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    const { container: c1 } = render(<CountUp value={-15} />)
    expect(c1.textContent).toBe('0')

    const { container: c2 } = render(<CountUp value={Number.NaN} />)
    expect(c2.textContent).toBe('0')
  })
})
