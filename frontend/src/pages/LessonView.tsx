import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import client from '../api/client'
import {
  Presentation, FlaskConical, Code2, PenTool, Trash2, Download, CheckCircle2, WifiOff,
  FileText, Video, Type, Upload, Maximize2, Minimize2, LayoutList, Monitor,
  ChevronLeft, ChevronRight, Play, RotateCcw, ExternalLink, Volume2,
} from 'lucide-react'
import { toast, useAccessibility } from '../context/UIContext'
import { useLang } from '../context/LangContext'
import InlineFileReader from '../components/InlineFileReader'
import { getOfflineLesson, isLessonSavedOffline, removeOfflineLesson, saveLessonOffline } from '../utils/offlineStore'
import { canTeach } from '../utils/role'
import { sanitizeHtml } from '../utils/sanitize'
import { getPyodide } from '../utils/pyodideRunner'

const PresentationView = lazy(() => import('./PresentationView'))
const Board = lazy(() => import('./Board'))
const TestTake = lazy(() => import('./TestTake'))

const QUICK_BOARD_KEY = '__quick_board__'

function toEmbedVideoUrl(raw: string): string {
  const u = (raw || '').trim()
  if (!u) return ''
  let m = u.match(/youtu\.be\/([a-zA-Z0-9_-]+)/)
  if (m) return `https://www.youtube.com/embed/${m[1]}`
  m = u.match(/[?&]v=([a-zA-Z0-9_-]+)/)
  if (m) return `https://www.youtube.com/embed/${m[1]}`
  m = u.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/)
  if (m) return `https://www.youtube.com/embed/${m[1]}`
  m = u.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]+)/)
  if (m) return `https://www.youtube.com/embed/${m[1]}`
  return u
}

/** Inline Word document viewer preserving layout metadata (orientation, borders, header/footer) + .docx download */
function InlineWordDoc({ doc, speak }: { doc: any; speak: (s: string) => void }) {
  const parsed = useMemo(() => {
    const rawHtml = String(doc?.body_html || '')
    let meta: Record<string, any> = {}
    const m = rawHtml.match(/<div[^>]*data-word-meta=["']([^"']+)["'][^>]*>[\s\S]*?<\/div>/i)
    if (m?.[1]) {
      try {
        const rawMeta = m[1]
          .replace(/&quot;/g, '"')
          .replace(/&#x27;/g, "'")
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, '&')
        const decoded = rawMeta.startsWith('{') ? rawMeta : decodeURIComponent(rawMeta)
        meta = JSON.parse(decoded)
      } catch {}
    }
    const cleanHtml = sanitizeHtml(rawHtml).replace(
      /<div[^>]*class=["'][^"']*word-meta[^"']*["'][^>]*>[\s\S]*?<\/div>/gi,
      '',
    )
    const plainText = cleanHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    return { meta, cleanHtml, plainText }
  }, [doc?.body_html])

  const isLandscape = parsed.meta.ori === 'landscape' || parsed.meta.o === 'landscape'
  const borderKind = parsed.meta.pb || 'none'
  const borderColor = /^#[0-9a-fA-F]{6}$/.test(String(parsed.meta.pbc || '')) ? parsed.meta.pbc : '#2b579a'
  const borderWidth = Math.max(1, Math.min(4, Number(parsed.meta.pbw || 2)))
  const borderCss =
    borderKind === 'double'
      ? `${borderWidth * 2}px double ${borderColor}`
      : borderKind === 'dashed'
        ? `${borderWidth}px dashed ${borderColor}`
        : borderKind === 'gold'
          ? `4px double #ca8a04`
          : borderKind !== 'none'
            ? `${borderWidth}px solid ${borderColor}`
            : undefined

  const downloadDocx = async () => {
    try {
      const res = await client.post(
        '/word-docs/export/',
        {
          title: doc.title || 'Документ',
          body_html: doc.body_html || '',
          page_size: doc.page_size || 'A4',
        },
        { responseType: 'blob' },
      )
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = `${(doc.title || 'document').replace(/[\\/:*?"<>|]+/g, '_')}.docx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 8000)
    } catch (e: any) {
      toast(e?.response?.status === 401 ? 'Войдите, чтобы скачать .docx' : 'Не удалось скачать .docx', 'error')
    }
  }

  return (
    <div className="w-full max-w-5xl mx-auto p-3 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center shrink-0">W</div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-base dark:text-white truncate">{doc.title}</div>
            <div className="text-[11px] text-slate-500">
              {doc.page_size || 'A4'} · {isLandscape ? 'Альбомная' : 'Книжная'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => speak(`${doc.title}. ${parsed.plainText.slice(0, 1200)}`)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-xs font-bold inline-flex items-center gap-1 dark:text-white"
          >
            <Volume2 size={14} /> Озвучить
          </button>
          <button
            type="button"
            onClick={downloadDocx}
            className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1"
          >
            <Download size={14} /> .docx
          </button>
          <Link
            to="/word"
            target="_blank"
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1"
          >
            В Word <ExternalLink size={12} />
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div
          className="mx-auto bg-white text-slate-900 rounded-xl shadow-md p-6 sm:p-10 min-h-[420px] prose max-w-none"
          style={{
            maxWidth: isLandscape ? '920px' : '760px',
            border: borderCss || '1px solid #e2e8f0',
          }}
        >
          {parsed.meta.ht && (
            <div className="text-xs text-slate-400 border-b border-slate-200 pb-2 mb-4 flex justify-between">
              <span>{parsed.meta.ht}</span>
              <span>{doc.page_size || 'A4'}</span>
            </div>
          )}
          <div dangerouslySetInnerHTML={{ __html: parsed.cleanHtml || '<p class="text-slate-400">Пустой документ</p>' }} />
          {parsed.meta.ft && (
            <div className="text-xs text-slate-400 border-t border-slate-200 pt-2 mt-6">{parsed.meta.ft}</div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Inline live Python (Pyodide WASM) / JS code runner directly inside the Lesson Stage */
function InlineCodeRunner({
  initialCode,
  language,
  title,
  description,
}: {
  initialCode: string
  language: string
  title: string
  description?: string
}) {
  const [code, setCode] = useState(initialCode)
  const [output, setOutput] = useState('')
  const [running, setRunning] = useState(false)
  const [isErr, setIsErr] = useState(false)
  const langNorm = (language || 'python').toLowerCase()

  const runCode = async () => {
    setRunning(true)
    setIsErr(false)
    setOutput(langNorm === 'python' ? 'Запуск Python…' : 'Выполнение…')
    try {
      if (langNorm === 'javascript' || langNorm === 'js') {
        const logs: string[] = []
        const fakeConsole = {
          log: (...a: any[]) => logs.push(a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ')),
          error: (...a: any[]) => logs.push('ERR: ' + a.map(String).join(' ')),
        }
        // eslint-disable-next-line no-new-func
        const fn = new Function('console', code)
        const ret = fn(fakeConsole)
        if (ret !== undefined) logs.push(String(ret))
        setOutput(logs.join('\n') || '(выполнено без вывода)')
      } else {
        const hasToken = Boolean(localStorage.getItem('token') || localStorage.getItem('access'))
        let ranServer = false
        if (hasToken && typeof navigator !== 'undefined' && navigator.onLine) {
          try {
            const r = await client.post('/code-tasks/run_code/', { language: 'python', code })
            const out = r.data?.output ?? [r.data?.stdout, r.data?.stderr, r.data?.error].filter(Boolean).join('\n')
            setIsErr(r.data?.passed === false || Boolean(r.data?.stderr || r.data?.error))
            setOutput(out || '(выполнено без вывода)')
            ranServer = true
          } catch {
            // Fall through to in-browser Pyodide WASM runner
          }
        }
        if (!ranServer) {
          const py = await getPyodide()
          py.globals.set('__edu_src__', code)
          const resJson = await py.runPythonAsync(`
import io, sys, json, traceback
_buf = io.StringIO()
_err = ''
_old_out, _old_err = sys.stdout, sys.stderr
sys.stdout = sys.stderr = _buf
try:
    exec(__edu_src__, {})
except Exception:
    _err = traceback.format_exc()
finally:
    sys.stdout, sys.stderr = _old_out, _old_err
json.dumps({'out': _buf.getvalue(), 'err': _err})
`)
          const parsed = JSON.parse(String(resJson))
          if (parsed.err) {
            setIsErr(true)
            setOutput((parsed.out ? parsed.out + '\n' : '') + parsed.err)
          } else {
            setOutput(parsed.out || '(выполнено без вывода)')
          }
        }
      }
    } catch (e: any) {
      setIsErr(true)
      setOutput(e?.response?.data?.error || e?.message || 'Ошибка выполнения')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="w-full max-w-4xl mx-auto p-3 sm:p-5 space-y-3">
      <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 text-white shadow-lg">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Code2 size={18} className="text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{title || 'Практика кода'}</div>
              {description && <div className="text-xs text-slate-400 truncate">{description}</div>}
            </div>
            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] font-mono text-emerald-300 uppercase">
              {langNorm}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setCode(initialCode); setOutput(''); setIsErr(false) }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1"
            >
              <RotateCcw size={13} /> Сброс
            </button>
            <button
              type="button"
              data-testid="lesson-code-run"
              disabled={running}
              onClick={runCode}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Play size={13} /> {running ? 'Выполняю…' : 'Запустить'}
            </button>
          </div>
        </div>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          rows={9}
          className="w-full p-4 bg-slate-950 text-emerald-300 font-mono text-xs sm:text-sm focus:outline-none resize-y"
        />
        <div className="border-t border-slate-800 bg-slate-900/70 px-4 py-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Вывод</div>
          <pre
            data-testid="lesson-code-output"
            className={`font-mono text-xs whitespace-pre-wrap min-h-[36px] ${isErr ? 'text-rose-400' : 'text-slate-100'}`}
          >
            {output || 'Нажмите «Запустить», чтобы выполнить код прямо в уроке.'}
          </pre>
        </div>
      </div>
    </div>
  )
}

function getBlockMeta(block: any, related: any, sameTypeIdx: number, sameTypeTotal: number) {
  const numSuffix = sameTypeTotal > 1 ? ` ${sameTypeIdx + 1}` : ''
  switch (block.type) {
    case 'text':
      return {
        icon: Type,
        short: `Текст${numSuffix}`,
        fullTitle: block.data?.title?.trim() || `Текст${numSuffix}`,
        color: 'text-indigo-600 dark:text-indigo-400',
      }
    case 'presentation': {
      const p = related.pres.find((x: any) => String(x.id) === String(block.data?.presentation_id))
      return {
        icon: Presentation,
        short: `Презентация${numSuffix}`,
        fullTitle: p?.title || `Презентация${numSuffix}`,
        color: 'text-orange-600 dark:text-orange-400',
      }
    }
    case 'video':
      return {
        icon: Video,
        short: `Видео${numSuffix}`,
        fullTitle: block.data?.title?.trim() || `Видео${numSuffix}`,
        color: 'text-purple-600 dark:text-purple-400',
      }
    case 'board':
      return {
        icon: PenTool,
        short: `Доска${numSuffix}`,
        fullTitle: `Интерактивная доска 2D/3D${numSuffix}`,
        color: 'text-emerald-600 dark:text-emerald-400',
      }
    case 'word': {
      const w = (related.words || []).find((x: any) => String(x.id) === String(block.data?.word_id))
      return {
        icon: FileText,
        short: `Word${numSuffix}`,
        fullTitle: w?.title || block.data?.title || `Word-документ${numSuffix}`,
        color: 'text-blue-600 dark:text-blue-400',
      }
    }
    case 'file': {
      const f = related.files.find((x: any) => String(x.id) === String(block.data?.file_id))
      return {
        icon: Upload,
        short: `Файл${numSuffix}`,
        fullTitle: f?.title || `Файл${numSuffix}`,
        color: 'text-sky-600 dark:text-sky-400',
      }
    }
    case 'test': {
      const tst = related.tests.find((x: any) => String(x.id) === String(block.data?.test_id))
      return {
        icon: FlaskConical,
        short: `Тест${numSuffix}`,
        fullTitle: tst?.title || `Тест${numSuffix}`,
        color: 'text-rose-600 dark:text-rose-400',
      }
    }
    case 'code':
      return {
        icon: Code2,
        short: `Код${numSuffix}`,
        fullTitle: block.data?.title?.trim() || `Код${numSuffix}`,
        color: 'text-emerald-600 dark:text-emerald-400',
      }
    default:
      return { icon: FileText, short: block.type, fullTitle: block.type, color: 'text-slate-600' }
  }
}

export default function LessonView() {
  const { id } = useParams()
  const { t } = useLang()
  const nav = useNavigate()
  const [lesson, setLesson] = useState<any>(null)
  const [related, setRelated] = useState<any>({ files: [], pres: [], tests: [], codes: [], words: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [me, setMe] = useState<any>(null)
  const [savedOffline, setSavedOffline] = useState(false)
  const [savingOffline, setSavingOffline] = useState(false)
  const [fromOffline, setFromOffline] = useState(false)
  const { speech, autoRead, speak } = useAccessibility()

  // Single-Window Stage mode (default) vs Classic Feed mode
  const [viewMode, setViewMode] = useState<'stage' | 'feed'>('stage')
  const [fullscreen, setFullscreen] = useState(false)
  const [activeKey, setActiveKey] = useState<string>('0')
  const [visitedKeys, setVisitedKeys] = useState<Set<string>>(() => new Set(['0']))

  const selectStageTab = (key: string) => {
    setActiveKey(key)
    setVisitedKeys((prev) => {
      if (prev.has(key)) return prev
      const next = new Set(prev)
      next.add(key)
      return next
    })
  }

  useEffect(() => {
    if (speech && autoRead && lesson) {
      speak(`${lesson.title}. ${lesson.description || ''}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech, autoRead, lesson?.id])

  useEffect(() => {
    const raw = localStorage.getItem('user')
    if (raw) try { setMe(JSON.parse(raw)) } catch {}
  }, [])

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setError(null)
    setFromOffline(false)
    setSavedOffline(isLessonSavedOffline(id))
    setActiveKey('0')
    setVisitedKeys(new Set(['0']))
    client
      .get(`/lessons/${id}/`)
      .then(async (r) => {
        setLesson(r.data)
        const blocks = r.data.blocks || []
        const embeddedWords: any[] = Array.isArray(r.data.embedded_words) ? r.data.embedded_words : []
        const embeddedWordIds = new Set(embeddedWords.map((w: any) => String(w.id)))
        const [files, pres, tests, codes, extraWords] = await Promise.all([
          Promise.all(
            blocks
              .filter((b: any) => b.type === 'file' && b.data?.file_id)
              .map((b: any) => client.get(`/files/${b.data.file_id}/`).then((x) => x.data).catch(() => null)),
          ),
          Promise.all(
            blocks
              .filter((b: any) => b.type === 'presentation' && b.data?.presentation_id)
              .map((b: any) => client.get(`/presentations/${b.data.presentation_id}/`).then((x) => x.data).catch(() => null)),
          ),
          Promise.all(
            blocks
              .filter((b: any) => b.type === 'test' && b.data?.test_id)
              .map((b: any) => client.get(`/tests/${b.data.test_id}/`).then((x) => x.data).catch(() => null)),
          ),
          Promise.all(
            blocks
              .filter((b: any) => b.type === 'code' && b.data?.code_id)
              .map((b: any) => client.get(`/code-tasks/${b.data.code_id}/`).then((x) => x.data).catch(() => null)),
          ),
          Promise.all(
            blocks
              .filter((b: any) => b.type === 'word' && b.data?.word_id && !embeddedWordIds.has(String(b.data.word_id)))
              .map((b: any) => client.get(`/word-docs/${b.data.word_id}/`).then((x) => x.data).catch(() => null)),
          ),
        ])
        const rel = {
          files: files.filter(Boolean),
          pres: pres.filter(Boolean),
          tests: tests.filter(Boolean),
          codes: codes.filter(Boolean),
          words: [...embeddedWords, ...extraWords.filter(Boolean)],
        }
        setRelated(rel)
        if (isLessonSavedOffline(id)) saveLessonOffline(r.data, rel).catch(() => {})
        setLoading(false)
      })
      .catch((err) => {
        const cached = getOfflineLesson(id)
        if (cached) {
          setLesson(cached.lesson)
          setRelated({ words: [], ...cached.related })
          setFromOffline(true)
          setSavedOffline(true)
          setLoading(false)
          return
        }
        setError(err.response?.status === 404 ? t('lv_not_found') : t('lv_load_err'))
        setLoading(false)
      })
  }, [id])

  const blocks: any[] = lesson?.blocks || []
  const hasExplicitBoard = blocks.some((b) => b.type === 'board')
  const showQuickBoardInDock = canTeach() && !hasExplicitBoard

  const dockItems = useMemo(() => {
    const totals: Record<string, number> = {}
    blocks.forEach((b) => { totals[b.type] = (totals[b.type] || 0) + 1 })
    const seen: Record<string, number> = {}
    const items = blocks.map((b, i) => {
      const stIdx = seen[b.type] || 0
      seen[b.type] = stIdx + 1
      return {
        key: String(i),
        block: b,
        meta: getBlockMeta(b, related, stIdx, totals[b.type] || 1),
      }
    })
    if (showQuickBoardInDock) {
      items.push({
        key: QUICK_BOARD_KEY,
        block: { id: QUICK_BOARD_KEY, type: 'board', data: {} },
        meta: { icon: PenTool, short: 'Доска', fullTitle: 'Быстрая доска 2D/3D', color: 'text-emerald-600 dark:text-emerald-400' },
      })
    }
    return items
  }, [blocks, related, showQuickBoardInDock])

  // Ensure activeKey always points to an existing dock tab (e.g. empty lesson with Quick Board)
  useEffect(() => {
    if (dockItems.length > 0 && !dockItems.some((it) => it.key === activeKey)) {
      selectStageTab(dockItems[0].key)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dockItems, activeKey])

  // Keyboard Alt+Left / Alt+Right quick dock switching in Stage mode
  useEffect(() => {
    if (viewMode !== 'stage' || dockItems.length < 2) return
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      const curIdx = dockItems.findIndex((it) => it.key === activeKey)
      if (curIdx < 0) return
      const nextIdx = e.key === 'ArrowRight' ? Math.min(dockItems.length - 1, curIdx + 1) : Math.max(0, curIdx - 1)
      if (nextIdx !== curIdx) {
        e.preventDefault()
        selectStageTab(dockItems[nextIdx].key)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewMode, dockItems, activeKey])

  const toggleOfflineSave = async () => {
    if (!lesson || savingOffline) return
    if (savedOffline) {
      removeOfflineLesson(lesson.id)
      setSavedOffline(false)
      toast('Урок удалён из офлайн-памяти', 'info')
      return
    }
    setSavingOffline(true)
    const ok = await saveLessonOffline(lesson, related)
    setSavingOffline(false)
    if (ok) {
      setSavedOffline(true)
      toast('Урок и тесты сохранены офлайн — откроются даже без интернета!', 'success')
    } else {
      toast('Не удалось сохранить в память устройства', 'error')
    }
  }

  const canEdit =
    me &&
    (me.role === 'admin' ||
      me.is_staff ||
      String(lesson?.owner) === String(me.id) ||
      String(lesson?.owner_id) === String(me.id))

  const handleDelete = async () => {
    if (!confirm(t('lessons_del_confirm'))) return
    try {
      await client.delete(`/lessons/${id}/`)
      toast(t('lessons_deleted'), 'success')
      nav('/lessons')
    } catch (err: any) {
      toast(err?.response?.data?.detail || t('lessons_del_err'), 'error')
    }
  }

  if (loading)
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-80 rounded-2xl" />
      </div>
    )
  if (error)
    return (
      <div className="max-w-4xl mx-auto text-center py-16">
        <div className="text-red-600 font-bold">{error}</div>
        <Link to="/lessons" className="mt-4 inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white">
          {t('lv_to_lessons')}
        </Link>
      </div>
    )
  if (!lesson) return <div>{t('loading')}</div>

  const renderBlock = (block: any, inStage: boolean) => {
    switch (block.type) {
      case 'text':
        return (
          <div className={inStage ? 'w-full max-w-4xl mx-auto p-4 sm:p-8' : ''}>
            <div className={inStage ? 'bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-8 shadow-sm' : ''}>
              <h3 className="font-display font-extrabold text-xl sm:text-2xl flex flex-wrap items-center gap-2 dark:text-white">
                <span>{block.data?.title || lesson.title}</span>
                <button
                  type="button"
                  onClick={() => speak(`${block.data?.title || ''}. ${block.data?.content || ''}`)}
                  className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-base font-normal"
                  title={t('lv_read_aloud')}
                  aria-label={t('lv_read_aloud')}
                >
                  🔊
                </button>
              </h3>
              <div className="whitespace-pre-wrap mt-3 text-slate-700 dark:text-slate-200 text-sm sm:text-base leading-relaxed">
                {block.data?.content}
              </div>
            </div>
          </div>
        )

      case 'file': {
        const f = related.files.find((x: any) => String(x.id) === String(block.data?.file_id))
        if (!f) {
          return (
            <div className="m-4 p-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {t('lv_file_missing_a')}
              {String(block.data?.file_id ?? '—')}
              {t('lv_file_missing_b')}
            </div>
          )
        }
        return (
          <div className={inStage ? 'w-full max-w-5xl mx-auto p-3 sm:p-5' : ''}>
            <InlineFileReader file={f} defaultOpen={true} />
          </div>
        )
      }

      case 'word': {
        const w = (related.words || []).find((x: any) => String(x.id) === String(block.data?.word_id))
        if (!w) {
          return (
            <div className="m-4 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-sm text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
              <span>Word-документ #{String(block.data?.word_id ?? '—')} не найден или недоступен.</span>
              <Link to="/word" className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">
                Открыть Word
              </Link>
            </div>
          )
        }
        return <InlineWordDoc doc={w} speak={speak} />
      }

      case 'presentation': {
        const p = related.pres.find((x: any) => String(x.id) === String(block.data?.presentation_id))
        if (!p) {
          return (
            <div className="m-4 p-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 text-sm">
              {t('lv_pres_missing_a')}
              {String(block.data?.presentation_id ?? '—')}
              {t('lv_pres_missing_b')}{' '}
              <Link to="/presentations" className="text-indigo-600 underline">
                {t('lv_to_pres')}
              </Link>
            </div>
          )
        }
        if (inStage) {
          return (
            <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Загружаю презентацию…</div>}>
              <PresentationView embeddedId={p.id} />
            </Suspense>
          )
        }
        return (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                const idx = blocks.indexOf(block)
                setViewMode('stage')
                if (idx >= 0) selectStageTab(String(idx))
              }}
              className="w-full text-left p-4 rounded-xl bg-indigo-600 text-white hover:shadow-lg transition"
            >
              <div className="flex items-center gap-2 font-bold">
                <Presentation size={20} />
                {p.title}
              </div>
              <div className="text-sm opacity-80">
                {p.slides_count ?? p.slides?.length ?? 0} слайдов — открыть прямо в окне урока
              </div>
            </button>
          </div>
        )
      }

      case 'test': {
        const tst = related.tests.find((x: any) => String(x.id) === String(block.data?.test_id))
        if (!tst) {
          return (
            <div className="m-4 p-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 text-sm">
              {t('lv_test_missing_a')}
              {String(block.data?.test_id ?? '—')}
              {t('lv_test_missing_b')}
            </div>
          )
        }
        if (inStage) {
          return (
            <div className="w-full max-w-4xl mx-auto p-3 sm:p-5">
              <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Загружаю тест…</div>}>
                <TestTake embeddedId={tst.id} />
              </Suspense>
            </div>
          )
        }
        return (
          <Link
            to={`/tests/${tst.id}/take`}
            className="block p-4 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition"
          >
            <div className="flex items-center gap-2 font-semibold dark:text-amber-200">
              <FlaskConical size={20} />
              {tst.title}
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300">
              {t('lv_take_test')} {tst.questions_count ?? tst.questions?.length ?? 0} {t('lv_qs')}
            </div>
          </Link>
        )
      }

      case 'code': {
        const linkedTask = block.data?.code_id
          ? related.codes.find((x: any) => String(x.id) === String(block.data.code_id))
          : null
        const snippet = block.data?.code || linkedTask?.starter_code || linkedTask?.template_code || ''
        if (snippet || linkedTask) {
          return (
            <InlineCodeRunner
              initialCode={snippet || '# Напишите код здесь\nprint("Hello!")\n'}
              language={block.data?.language || linkedTask?.language || 'python'}
              title={block.data?.title || linkedTask?.title || 'Практика кода'}
              description={linkedTask?.description}
            />
          )
        }
        return (
          <div className="m-4 p-4 rounded-xl bg-red-50 border border-red-200 text-sm">
            {t('lv_code_missing_a')}
            {String(block.data?.code_id ?? '—')}
            {t('lv_code_missing_b')}
          </div>
        )
      }

      case 'board': {
        if (!canTeach()) {
          return (
            <div className="m-4 p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-sm flex items-center gap-2">
              <PenTool size={18} /> Интерактивная доска учителя (доступна преподавателю на уроке)
            </div>
          )
        }
        if (inStage) {
          return (
            <div className="w-full h-full flex-1 min-h-0">
              <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Загружаю доску 2D/3D…</div>}>
                <Board embedded={true} />
              </Suspense>
            </div>
          )
        }
        return (
          <button
            type="button"
            onClick={() => {
              const idx = blocks.indexOf(block)
              setViewMode('stage')
              selectStageTab(idx >= 0 ? String(idx) : QUICK_BOARD_KEY)
            }}
            className="w-full text-left p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-semibold flex items-center gap-2"
          >
            <PenTool size={18} /> Открыть доску 2D/3D прямо внутри урока
          </button>
        )
      }

      case 'video': {
        const raw = (block.data?.url || '').trim()
        const url = toEmbedVideoUrl(raw)
        const allowed =
          url.startsWith('https://www.youtube.com/embed/') ||
          url.startsWith('https://player.vimeo.com/') ||
          url.startsWith('https://www.youtube-nocookie.com/embed/')
        if (!allowed) {
          return (
            <div className="m-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 text-sm">
              {t('lv_video_hint')}{' '}
              <code className="text-xs bg-white dark:bg-slate-800 px-1 rounded">{raw.slice(0, 60)}</code>
            </div>
          )
        }
        return (
          <div className={inStage ? 'w-full max-w-5xl mx-auto p-3 sm:p-6 flex items-center justify-center min-h-full' : ''}>
            <div className="w-full aspect-video rounded-2xl overflow-hidden border dark:border-slate-700 shadow-lg bg-black">
              <iframe
                src={url}
                className="w-full h-full"
                allowFullScreen
                sandbox="allow-scripts allow-same-origin allow-presentation"
                title="video"
              />
            </div>
          </div>
        )
      }

      default:
        return <div className="p-4 text-sm text-slate-500">{block.type}</div>
    }
  }

  const activeDockIdx = dockItems.findIndex((it) => it.key === activeKey)
  const isStageActive = viewMode === 'stage' && dockItems.length > 0

  return (
    <>
      {/* =====================================================================
          STAGE MODE: ALWAYS MOUNTED (hidden when Feed active -> 0 state loss!)
         ===================================================================== */}
      {dockItems.length > 0 && (
        <div
          data-testid="lesson-stage-root"
          className={
            !isStageActive
              ? 'hidden'
              : fullscreen
                ? 'fixed inset-0 z-[70] h-[100dvh] w-full bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden'
                : 'flex flex-col h-[calc(100dvh-152px)] -mx-2 -mt-2 lg:h-[calc(100dvh-96px)] lg:mx-0 lg:-mt-4 rounded-none sm:rounded-3xl bg-slate-100/80 dark:bg-slate-950 border-y sm:border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm'
          }
        >
        {/* Compact Top Lesson Bar */}
        <div className="shrink-0 px-2.5 sm:px-4 py-2 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              to="/lessons"
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0"
            >
              <ChevronLeft size={14} /> <span className="hidden sm:inline">{t('back')}</span>
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-xs sm:text-sm font-display font-extrabold text-slate-900 dark:text-white truncate">
                  {lesson.title}
                </h1>
                {fromOffline && (
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0">
                    <WifiOff size={10} /> Офлайн
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                {lesson.subject_name || t('lv_lesson')} · {blocks.length} блоков · переключайтесь внизу без выхода из урока
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Stage / Feed View Switcher */}
            <div className="flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <button
                type="button"
                data-testid="lesson-mode-stage"
                onClick={() => setViewMode('stage')}
                className="px-2 sm:px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Monitor size={13} /> <span className="hidden md:inline">Сцена</span>
              </button>
              <button
                type="button"
                data-testid="lesson-mode-feed"
                onClick={() => { setFullscreen(false); setViewMode('feed') }}
                className="px-2 sm:px-2.5 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white text-[11px] font-bold inline-flex items-center gap-1"
              >
                <LayoutList size={13} /> <span className="hidden md:inline">Лента</span>
              </button>
            </div>

            <button
              type="button"
              onClick={toggleOfflineSave}
              disabled={savingOffline}
              data-testid="lesson-offline-btn"
              title={savedOffline ? 'Доступно офлайн' : 'Сохранить офлайн'}
              className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1 transition ${
                savedOffline
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {savedOffline ? <CheckCircle2 size={14} /> : <Download size={14} />}
              <span className="hidden lg:inline">{savedOffline ? 'Доступно офлайн' : 'Офлайн'}</span>
            </button>

            {canEdit && (
              <Link
                to={`/lessons/${id}/edit`}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold hidden sm:inline-flex items-center"
              >
                {t('edit')}
              </Link>
            )}

            <button
              type="button"
              data-testid="lesson-fullscreen-btn"
              onClick={() => setFullscreen((v) => !v)}
              title={fullscreen ? 'Свернуть экран' : 'На весь экран'}
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
            >
              {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          </div>
        </div>

        {/* Keep-Alive Main Workspace (Board/Slides stay mounted when hidden -> 0 state loss!) */}
        <div className="flex-1 min-h-0 relative overflow-hidden">
          {dockItems.map((it) => {
            if (!visitedKeys.has(it.key)) return null
            const isActive = activeKey === it.key
            const isBoardBlock = it.block.type === 'board'
            return (
              <div
                key={it.key}
                data-testid={`lesson-stage-panel-${it.block.type}`}
                className={
                  isActive
                    ? isBoardBlock
                      ? 'w-full h-full flex flex-col min-h-0 overflow-hidden'
                      : 'w-full h-full overflow-y-auto'
                    : 'hidden'
                }
              >
                {renderBlock(it.block, true)}
              </div>
            )
          })}
        </div>

        {/* Floating tldraw-Style Bottom Switcher Dock */}
        <div className="shrink-0 px-2 py-2 bg-gradient-to-t from-slate-200/80 dark:from-slate-950 via-slate-100/70 dark:via-slate-950/80 to-transparent flex items-center justify-center">
          <div
            data-testid="lesson-bottom-dock"
            className="inline-flex items-center gap-1 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/90 shadow-[0_8px_28px_rgba(15,23,42,0.14)] px-1.5 py-1.5"
          >
            {dockItems.length > 1 && (
              <button
                type="button"
                disabled={activeDockIdx <= 0}
                onClick={() => activeDockIdx > 0 && selectStageTab(dockItems[activeDockIdx - 1].key)}
                aria-label="Предыдущий блок"
                className="hidden sm:flex w-8 h-9 rounded-xl items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 shrink-0"
              >
                <ChevronLeft size={16} />
              </button>
            )}

            {dockItems.map((it, idx) => {
              const Icon = it.meta.icon
              const active = activeKey === it.key
              return (
                <button
                  key={it.key}
                  type="button"
                  title={it.meta.fullTitle}
                  data-testid={`lesson-dock-${it.block.type}-${idx}`}
                  onClick={() => selectStageTab(it.key)}
                  className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-blue-600 text-white shadow-md scale-[1.02]'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon size={16} className={active ? 'text-white' : it.meta.color} />
                  <span>{it.meta.short}</span>
                </button>
              )
            })}

            {dockItems.length > 1 && (
              <button
                type="button"
                disabled={activeDockIdx >= dockItems.length - 1}
                onClick={() => activeDockIdx < dockItems.length - 1 && selectStageTab(dockItems[activeDockIdx + 1].key)}
                aria-label="Следующий блок"
                className="hidden sm:flex w-8 h-9 rounded-xl items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 shrink-0"
              >
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
      )}

      {/* =====================================================================
          CLASSIC FEED MODE (vertical scroll of all blocks)
         ===================================================================== */}
      {!isStageActive && (
      <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-6 shadow-sm">
        <div className="text-sm text-indigo-600 dark:text-indigo-400 font-semibold">
          {lesson.subject_name || t('lv_lesson')} {lesson.course_title ? `• ${lesson.course_title}` : ''}
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-extrabold mt-1 dark:text-white">{lesson.title}</h1>
        {lesson.description && <p className="text-slate-600 dark:text-slate-300 mt-2">{lesson.description}</p>}
        <div className="flex flex-wrap gap-2 mt-4">
          {dockItems.length > 0 && (
            <button
              type="button"
              data-testid="lesson-mode-stage"
              onClick={() => setViewMode('stage')}
              className="px-4 py-2.5 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm"
            >
              <Monitor size={16} /> Режим сцены (док снизу)
            </button>
          )}
          {fromOffline && (
            <span className="px-3 py-2 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs sm:text-sm font-semibold">
              <WifiOff size={15} /> Офлайн-копия
            </span>
          )}
          <button
            type="button"
            onClick={toggleOfflineSave}
            disabled={savingOffline}
            data-testid="lesson-offline-btn"
            className={`px-4 py-2.5 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl text-sm font-semibold border transition ${
              savedOffline
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
            }`}
          >
            {savedOffline ? (
              <>
                <CheckCircle2 size={16} /> Доступно офлайн
              </>
            ) : (
              <>
                <Download size={16} /> {savingOffline ? 'Сохраняем…' : 'Сохранить офлайн'}
              </>
            )}
          </button>
          {canEdit ? (
            <Link
              to={`/lessons/${id}/edit`}
              className="px-4 py-2.5 min-h-[44px] inline-flex items-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
            >
              {t('edit')}
            </Link>
          ) : (
            <span
              className="px-4 py-2.5 min-h-[44px] inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-sm"
              title={t('lv_locked')}
            >
              {t('lv_locked')}
            </span>
          )}
          {canEdit && (
            <button
              onClick={handleDelete}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800 text-sm font-semibold flex items-center gap-1 hover:bg-red-100"
            >
              <Trash2 size={16} />
              {t('delete')}
            </button>
          )}
          <Link
            to="/lessons"
            className="px-4 py-2.5 min-h-[44px] inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 text-sm font-semibold"
          >
            {t('back')}
          </Link>
        </div>
      </div>

      <div className="space-y-4">
        {blocks.map((b: any, i: number) => (
          <div key={b.id || i} className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-5 sm:p-6 shadow-sm">
            <div className="text-xs font-bold tracking-widest text-slate-400 mb-3">
              {t('lv_block')} {i + 1} • {b.type.toUpperCase()}
            </div>
            {renderBlock(b, false)}
          </div>
        ))}
        {blocks.length === 0 && (
          <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 text-slate-400">
            {t('lv_no_blocks')}
          </div>
        )}
      </div>
    </div>
      )}
    </>
  )
}
