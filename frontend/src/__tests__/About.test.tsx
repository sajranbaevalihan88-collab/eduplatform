import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from '../context/LangContext'
import About from '../pages/About'

// Minimal browser API mocks for jsdom
beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
  // @ts-expect-error minimal jsdom mock
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // Silence jsdom unimplemented 2D canvas warning cleanly
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext
})

describe('About page', () => {
  it('renders Russian editorial hero and switches smoothly to KG and EN', () => {
    localStorage.setItem('lang', 'ru')
    render(
      <MemoryRouter>
        <LangProvider>
          <About />
        </LangProvider>
      </MemoryRouter>
    )

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Образование')

    fireEvent.click(screen.getByRole('button', { name: 'KG' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent?.toLowerCase()).toContain('тоскоолдуксуз')

    fireEvent.click(screen.getByRole('button', { name: 'EN' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Education')
  })
})
