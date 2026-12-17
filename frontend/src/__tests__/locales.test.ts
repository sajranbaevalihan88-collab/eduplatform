import { describe, it, expect } from 'vitest'
import ru from '../locales/ru.json'
import en from '../locales/en.json'
import kg from '../locales/kg.json'

describe('i18n locale dictionaries', () => {
  const ruKeys = Object.keys(ru)
  const enKeys = Object.keys(en)
  const kgKeys = Object.keys(kg)

  it('keeps ru, en, and kg key sets 100% synchronized', () => {
    expect(ruKeys.length).toBeGreaterThan(1500)
    expect(enKeys.length).toBe(ruKeys.length)
    expect(kgKeys.length).toBe(ruKeys.length)

    const ruSet = new Set(ruKeys)
    const missingInEn = ruKeys.filter((k) => !(k in en))
    const missingInKg = ruKeys.filter((k) => !(k in kg))
    const extraInEn = enKeys.filter((k) => !ruSet.has(k))
    const extraInKg = kgKeys.filter((k) => !ruSet.has(k))

    expect(missingInEn).toEqual([])
    expect(missingInKg).toEqual([])
    expect(extraInEn).toEqual([])
    expect(extraInKg).toEqual([])
  })

  it('has non-empty string values for core navigation keys', () => {
    for (const key of ['dashboard', 'subjects', 'lessons', 'presentations', 'tests', 'login']) {
      expect(typeof (ru as Record<string, string>)[key]).toBe('string')
      expect((ru as Record<string, string>)[key].length).toBeGreaterThan(0)
      expect((en as Record<string, string>)[key].length).toBeGreaterThan(0)
      expect((kg as Record<string, string>)[key].length).toBeGreaterThan(0)
    }
  })
})
