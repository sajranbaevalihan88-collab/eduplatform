import { describe, it, expect, beforeEach } from 'vitest'
import { render, fireEvent, waitFor } from '@testing-library/react'
import { LangProvider, useLang, monacoLocale } from '../context/LangContext'

function Probe() {
  const { lang, t, setLang } = useLang()
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="label">{t('dashboard')}</span>
      <button onClick={() => setLang('en')}>EN</button>
      <button onClick={() => setLang('kg')}>KG</button>
      <button onClick={() => setLang('ru')}>RU</button>
    </div>
  )
}

describe('LangContext lazy locales', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults to Russian synchronously and lazily switches to EN and KG', async () => {
    const { getByTestId, getByText } = render(
      <LangProvider>
        <Probe />
      </LangProvider>,
    )

    expect(getByTestId('lang').textContent).toBe('ru')
    expect(getByTestId('label').textContent).toBe('Дашборд')

    fireEvent.click(getByText('EN'))
    await waitFor(() => {
      expect(getByTestId('lang').textContent).toBe('en')
      expect(getByTestId('label').textContent).toBe('Dashboard')
    })

    fireEvent.click(getByText('KG'))
    await waitFor(() => {
      expect(getByTestId('lang').textContent).toBe('kg')
      expect(getByTestId('label').textContent).toBeTruthy()
    })
  })

  it('maps monacoLocale safely for all supported languages', () => {
    expect(monacoLocale('en')).toBe('en')
    expect(monacoLocale('ru')).toBe('ru')
    expect(monacoLocale('kg')).toBe('ru')
  })
})
