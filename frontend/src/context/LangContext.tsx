import { createContext, useCallback, useContext, useState, useEffect } from 'react'
import { setDomTranslateLang } from './autoTranslate'
import ruDict from '../locales/ru.json'

export type Lang = 'ru' | 'en' | 'kg'
const VALID_LANGS: Lang[] = ['ru', 'en', 'kg']

function initialLang(): Lang {
  try {
    const v = localStorage.getItem('lang')
    return VALID_LANGS.includes(v as Lang) ? (v as Lang) : 'ru'
  } catch {
    return 'ru'
  }
}

/** Monaco знает не все локали: кыргызской нет — берём русскую. */
export function monacoLocale(lang: Lang): 'ru' | 'en' {
  return lang === 'en' ? 'en' : 'ru'
}

const ruMessages: Record<string, string> = ruDict
const localeCache: Partial<Record<Lang, Record<string, string>>> = {
  ru: ruMessages,
}

async function loadLocale(lang: Lang): Promise<Record<string, string>> {
  const cached = localeCache[lang]
  if (cached) return cached
  if (lang === 'en') {
    const mod = await import('../locales/en.json')
    localeCache.en = mod.default
    return mod.default
  }
  if (lang === 'kg') {
    const mod = await import('../locales/kg.json')
    localeCache.kg = mod.default
    return mod.default
  }
  return ruMessages
}

const Ctx = createContext<{ lang: Lang; t: (k: string) => string; setLang: (l: Lang) => void }>({
  lang: 'ru',
  t: (k) => ruMessages[k] || k,
  setLang: () => {},
})

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>(initialLang)
  const [messages, setMessages] = useState<Record<string, string>>(() => localeCache[initialLang()] || ruMessages)

  useEffect(() => {
    let active = true
    try {
      localStorage.setItem('lang', lang)
    } catch {
      /* ignore storage errors */
    }
    document.documentElement.lang = lang
    setDomTranslateLang(lang)

    const cached = localeCache[lang]
    if (cached) {
      setMessages(cached)
    } else {
      loadLocale(lang)
        .then((dict) => {
          if (active) setMessages(dict)
        })
        .catch(() => {
          if (active) setMessages(ruMessages)
        })
    }
    return () => {
      active = false
    }
  }, [lang])

  const t = useCallback((k: string) => messages[k] || ruMessages[k] || k, [messages])
  return <Ctx.Provider value={{ lang, t, setLang }}>{children}</Ctx.Provider>
}

export const useLang = () => useContext(Ctx)
export const useT = () => useContext(Ctx).t
