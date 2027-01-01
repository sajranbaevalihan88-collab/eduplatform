import { Fragment, useMemo } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { useLang, type Lang } from '../context/LangContext'

export interface MathSegment {
  type: 'text' | 'inline' | 'display'
  content: string
}

const MATH_LABELS: Record<Lang, {
  toolbarHint: string
  pow: string
  sqrt: string
  frac: string
  sub: string
  sum: string
  pi: string
  alpha: string
  le: string
  ne: string
  times: string
  deg: string
  chem: string
}> = {
  ru: {
    toolbarHint: 'Вставить формулу (KaTeX):',
    pow: 'Степень',
    sqrt: 'Квадратный корень',
    frac: 'Дробь',
    sub: 'Индекс',
    sum: 'Сумма',
    pi: 'Число пи',
    alpha: 'Альфа',
    le: 'Меньше или равно',
    ne: 'Не равно',
    times: 'Умножение',
    deg: 'Градусы',
    chem: 'Химическая формула (H₂O)',
  },
  kg: {
    toolbarHint: 'Формула кошуу (KaTeX):',
    pow: 'Даража',
    sqrt: 'Квадраттык тамыр',
    frac: 'Бөлчөк',
    sub: 'Индекс',
    sum: 'Сумма',
    pi: 'Пи саны',
    alpha: 'Альфа',
    le: 'Кичине же барабар',
    ne: 'Барабар эмес',
    times: 'Көбөйтүү',
    deg: 'Градус',
    chem: 'Химиялык формула (H₂O)',
  },
  en: {
    toolbarHint: 'Insert formula (KaTeX):',
    pow: 'Power',
    sqrt: 'Square root',
    frac: 'Fraction',
    sub: 'Subscript',
    sum: 'Summation',
    pi: 'Pi',
    alpha: 'Alpha',
    le: 'Less than or equal',
    ne: 'Not equal',
    times: 'Multiplication',
    deg: 'Degrees',
    chem: 'Chemical formula (H₂O)',
  },
}

/**
 * Линейный парсер сегментов текста и LaTeX-формул.
 * Поддерживает $$...$$, \[...\], $...$, \(...\) и экранированный \$.
 */
export function parseMathSegments(input: string): MathSegment[] {
  if (!input) return []
  const segments: MathSegment[] = []
  let textBuf = ''
  const flushText = () => {
    if (textBuf) {
      segments.push({ type: 'text', content: textBuf })
      textBuf = ''
    }
  }

  let i = 0
  const len = input.length
  while (i < len) {
    // Экранированный доллар \$ -> буквальный $
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '$') {
      textBuf += '$'
      i += 2
      continue
    }

    // Блочная формула $$...$$
    if (input[i] === '$' && i + 1 < len && input[i + 1] === '$') {
      let j = i + 2
      let found = -1
      while (j + 1 < len) {
        if (input[j] === '\\' && j + 1 < len) {
          j += 2
          continue
        }
        if (input[j] === '$' && input[j + 1] === '$') {
          found = j
          break
        }
        j += 1
      }
      if (found !== -1) {
        const inner = input.slice(i + 2, found).trim()
        if (inner) {
          flushText()
          segments.push({ type: 'display', content: inner })
          i = found + 2
          continue
        }
      }
      textBuf += '$$'
      i += 2
      continue
    }

    // Блочная формула \[...\]
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '[') {
      const found = input.indexOf('\\]', i + 2)
      if (found !== -1) {
        const inner = input.slice(i + 2, found).trim()
        if (inner) {
          flushText()
          segments.push({ type: 'display', content: inner })
          i = found + 2
          continue
        }
      }
      textBuf += '\\['
      i += 2
      continue
    }

    // Строчная формула \(...\)
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '(') {
      const found = input.indexOf('\\)', i + 2)
      if (found !== -1) {
        const inner = input.slice(i + 2, found).trim()
        if (inner) {
          flushText()
          segments.push({ type: 'inline', content: inner })
          i = found + 2
          continue
        }
      }
      textBuf += '\\('
      i += 2
      continue
    }

    // Строчная формула $...$ (в пределах одной строки, без пробелов у границ)
    if (input[i] === '$' && i + 1 < len && input[i + 1] !== '$' && !/\s/.test(input[i + 1])) {
      let j = i + 1
      let found = -1
      while (j < len && input[j] !== '\n') {
        if (input[j] === '\\' && j + 1 < len) {
          j += 2
          continue
        }
        if (input[j] === '$') {
          if (j > i + 1 && !/\s/.test(input[j - 1])) {
            found = j
          }
          break
        }
        j += 1
      }
      if (found !== -1) {
        const inner = input.slice(i + 1, found)
        if (inner) {
          flushText()
          segments.push({ type: 'inline', content: inner })
          i = found + 1
          continue
        }
      }
      textBuf += '$'
      i += 1
      continue
    }

    textBuf += input[i]
    i += 1
  }

  flushText()
  return segments
}

export function hasMathSyntax(text?: string | null): boolean {
  if (!text) return false
  return parseMathSegments(text).some((s) => s.type !== 'text')
}

function renderKatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      maxSize: 10,
      maxExpand: 500,
    })
  } catch {
    return ''
  }
}

export interface MathTextProps {
  text?: string | null
  className?: string
  as?: 'span' | 'div' | 'p'
}

/**
 * Безопасный рендерер текста с формулами KaTeX.
 * Обычный текст рендерится строго как React-ноды (без dangerouslySetInnerHTML),
 * HTML используется исключительно для сегментов, сгенерированных KaTeX с trust: false.
 */
export function MathText({ text, className = '', as = 'span' }: MathTextProps) {
  const safeText = typeof text === 'string' ? text : text == null ? '' : String(text)

  const rendered = useMemo(() => {
    const segments = parseMathSegments(safeText)
    return segments.map((seg, idx) => {
      if (seg.type === 'text') {
        return <Fragment key={idx}>{seg.content}</Fragment>
      }
      const html = renderKatexHtml(seg.content, seg.type === 'display')
      if (!html) {
        return <Fragment key={idx}>{seg.content}</Fragment>
      }
      if (seg.type === 'display') {
        return (
          <span
            key={idx}
            className="block my-2 overflow-x-auto max-w-full text-center py-0.5"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )
      }
      return (
        <span
          key={idx}
          className="inline-block align-baseline max-w-full overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )
    })
  }, [safeText])

  const Tag = as
  return <Tag className={`whitespace-pre-wrap break-words ${className}`.trim()}>{rendered}</Tag>
}

export interface MathToolbarProps {
  onInsert: (snippet: string) => void
  className?: string
  compact?: boolean
}

interface MathBtnSpec {
  label: string
  snippet: string
  tipKey: keyof (typeof MATH_LABELS)['ru']
}

const MATH_BUTTONS: MathBtnSpec[] = [
  { label: 'x²', snippet: '$x^2$', tipKey: 'pow' },
  { label: '√x', snippet: '$\\sqrt{x}$', tipKey: 'sqrt' },
  { label: 'a/b', snippet: '$\\frac{a}{b}$', tipKey: 'frac' },
  { label: 'x₁', snippet: '$x_1$', tipKey: 'sub' },
  { label: '∑', snippet: '$\\sum_{i=1}^{n} x_i$', tipKey: 'sum' },
  { label: 'π', snippet: '$\\pi$', tipKey: 'pi' },
  { label: 'α', snippet: '$\\alpha$', tipKey: 'alpha' },
  { label: '≤', snippet: '$\\le$', tipKey: 'le' },
  { label: '≠', snippet: '$\\ne$', tipKey: 'ne' },
  { label: '×', snippet: '$\\times$', tipKey: 'times' },
  { label: '°', snippet: '$90^\\circ$', tipKey: 'deg' },
  { label: 'H₂O', snippet: '$\\text{H}_2\\text{O}$', tipKey: 'chem' },
]

export function MathToolbar({ onInsert, className = '', compact = false }: MathToolbarProps) {
  const { lang } = useLang()
  const dict = MATH_LABELS[lang] || MATH_LABELS.ru

  return (
    <div
      className={`flex flex-wrap items-center gap-1 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 ${className}`.trim()}
      role="toolbar"
      aria-label={dict.toolbarHint}
    >
      {!compact && (
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1.5 select-none">
          {dict.toolbarHint}
        </span>
      )}
      {MATH_BUTTONS.map((btn) => (
        <button
          key={btn.label}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert(btn.snippet)}
          title={`${dict[btn.tipKey]} (${btn.snippet})`}
          aria-label={dict[btn.tipKey]}
          className="px-2 py-1 min-w-[30px] min-h-[28px] rounded-lg text-xs font-bold bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 dark:bg-slate-900 dark:hover:bg-indigo-950/60 dark:text-slate-100 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 text-slate-700 transition active:scale-95"
        >
          {btn.label}
        </button>
      ))}
    </div>
  )
}

export default MathText
