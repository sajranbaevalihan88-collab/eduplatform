import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Award, CheckCircle2, Clock, Loader2, LogIn, Send } from 'lucide-react'
import client from '../../../api/client'
import { useLang } from '../../../context/LangContext'
import { toast } from '../../../context/UIContext'

export interface LabCompletionRecord {
  id: number
  lab_slug: string
  lab_title: string
  score: number
  max_score: number
  pct: number
  tasks_completed: number
  total_tasks: number
  duration_sec: number
  details?: Record<string, any>
  completed_at?: string
  updated_at?: string
  credited_assignments?: number[]
}

export interface LabCatalogMeta {
  slug: string
  route: string
  emoji: string
  subject: string
  defaultTotalTasks: number
  titles: { ru: string; kg: string; en: string }
}

export const LAB3D_CATALOG_META: LabCatalogMeta[] = [
  {
    slug: 'physics',
    route: '/labs-3d/physics',
    emoji: '⚛️',
    subject: 'Физика',
    defaultTotalTasks: 10,
    titles: {
      ru: 'Физическая 3D-лаборатория',
      kg: 'Физикалык 3D-лаборатория',
      en: '3D Physics Lab',
    },
  },
  {
    slug: 'circuit',
    route: '/labs-3d/circuit',
    emoji: '⚡',
    subject: 'Физика',
    defaultTotalTasks: 4,
    titles: {
      ru: 'Электрическая цепь 3D',
      kg: 'Электр чынжыры 3D',
      en: '3D Electric Circuit Lab',
    },
  },
  {
    slug: 'chemistry',
    route: '/labs-3d/chemistry',
    emoji: '🧪',
    subject: 'Химия',
    defaultTotalTasks: 10,
    titles: {
      ru: 'Химическая 3D-лаборатория',
      kg: 'Химиялык 3D-лаборатория',
      en: '3D Chemistry Lab',
    },
  },
  {
    slug: 'tree',
    route: '/labs-3d/tree',
    emoji: '🌳',
    subject: 'Биология',
    defaultTotalTasks: 6,
    titles: {
      ru: 'Строение дерева 3D',
      kg: 'Дарактын түзүлүшү 3D',
      en: '3D Tree Anatomy Lab',
    },
  },
  {
    slug: 'cell',
    route: '/labs-3d/cell',
    emoji: '🧬',
    subject: 'Биология',
    defaultTotalTasks: 5,
    titles: {
      ru: 'Строение клетки 3D',
      kg: 'Клетканын түзүлүшү 3D',
      en: '3D Cell Biology Lab',
    },
  },
  {
    slug: 'earth',
    route: '/labs-3d/earth',
    emoji: '🌋',
    subject: 'География',
    defaultTotalTasks: 4,
    titles: {
      ru: 'Земля, Вулкан и Тектоника 3D',
      kg: 'Жер, Жанар тоо жана Тектоника 3D',
      en: '3D Earth & Volcano Lab',
    },
  },
  {
    slug: 'economy',
    route: '/labs-3d/economy',
    emoji: '🏛️',
    subject: 'Экономика',
    defaultTotalTasks: 5,
    titles: {
      ru: 'Симулятор государства 3D',
      kg: 'Мамлекет симулятору 3D',
      en: '3D State Economy Simulator',
    },
  },
  {
    slug: 'computer',
    route: '/labs-3d/computer',
    emoji: '💻',
    subject: 'Информатика',
    defaultTotalTasks: 5,
    titles: {
      ru: 'Устройство компьютера 3D',
      kg: 'Компьютердин түзүлүшү 3D',
      en: '3D Computer Hardware Lab',
    },
  },
  {
    slug: 'solar',
    route: '/labs-3d/solar',
    emoji: '🪐',
    subject: 'Астрономия',
    defaultTotalTasks: 9,
    titles: {
      ru: 'Солнечная система 3D',
      kg: 'Күн системасы 3D',
      en: '3D Solar System Lab',
    },
  },
  {
    slug: 'math',
    route: '/labs-3d/math',
    emoji: '📐',
    subject: 'Математика',
    defaultTotalTasks: 5,
    titles: {
      ru: '3D-Геометрия и развёртки',
      kg: '3D-Геометрия жана жаймалар',
      en: '3D Geometry & Nets Lab',
    },
  },
  {
    slug: 'president-sim',
    route: '/games/president-sim',
    emoji: '🇰🇬',
    subject: 'Экономика / Обществознание',
    defaultTotalTasks: 0,
    titles: {
      ru: 'Симулятор Президента',
      kg: 'Президент симулятору',
      en: 'President Simulator',
    },
  },
]

const TXT = {
  ru: {
    hwBadge: 'Задание класса',
    credited: 'Засчитано',
    submitTeacher: 'Сдать учителю',
    updateTeacher: 'Обновить сдачу',
    creditLms: 'Засчитать в LMS',
    updateLms: 'Обновить',
    saving: 'Сохраняем…',
    loginHint: 'Войти для зачёта',
    toastSaved: 'Лабораторная засчитана в LMS!',
    toastAssigned: 'Результат сдан учителю в класс!',
    toastErr: 'Не удалось сохранить результат в LMS',
    tasks: 'зад.',
  },
  kg: {
    hwBadge: 'Класс тапшырмасы',
    credited: 'Эсептелди',
    submitTeacher: 'Мугалимге тапшыруу',
    updateTeacher: 'Жаңыртуу',
    creditLms: 'LMSке эсептөө',
    updateLms: 'Жаңыртуу',
    saving: 'Сакталууда…',
    loginHint: 'Эсептөө үчүн кирүү',
    toastSaved: 'Лаборатория LMSте эсептелди!',
    toastAssigned: 'Жыйынтык мугалимге тапшырылды!',
    toastErr: 'LMSке сактоо мүмкүн болгон жок',
    tasks: 'тапш.',
  },
  en: {
    hwBadge: 'Class Task',
    credited: 'Credited',
    submitTeacher: 'Submit to Teacher',
    updateTeacher: 'Update Submission',
    creditLms: 'Record in LMS',
    updateLms: 'Update',
    saving: 'Saving…',
    loginHint: 'Sign in to record',
    toastSaved: 'Lab recorded in LMS!',
    toastAssigned: 'Result submitted to your class!',
    toastErr: 'Could not save lab completion',
    tasks: 'tasks',
  },
} as const

export interface UseLabLMSOptions {
  labSlug: string
  labTitle: string
  tasksCompleted?: number
  totalTasks?: number
  scorePct?: number
  details?: Record<string, any>
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function useLabLMS({
  labSlug,
  labTitle,
  tasksCompleted = 0,
  totalTasks = 0,
  scorePct,
  details,
}: UseLabLMSOptions) {
  const { lang } = useLang()
  const tr = TXT[lang] || TXT.ru
  const [searchParams] = useSearchParams()
  const rawAid = searchParams.get('assignment')
  const assignmentId = rawAid && /^\d+$/.test(rawAid) ? Number(rawAid) : null

  const isAuth = useMemo(() => {
    try {
      return Boolean(localStorage.getItem('token') || localStorage.getItem('access'))
    } catch {
      return false
    }
  }, [])

  const [completion, setCompletion] = useState<LabCompletionRecord | null>(null)
  const [durationSec, setDurationSec] = useState(0)
  const [saving, setSaving] = useState(false)
  const [submittedThisSession, setSubmittedThisSession] = useState(false)
  const autoCreditedRef = useRef(false)

  // Live timer (ticks while tab is visible)
  useEffect(() => {
    const iv = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        setDurationSec((s) => s + 1)
      }
    }, 1000)
    return () => window.clearInterval(iv)
  }, [])

  // Fetch existing completion for this lab
  useEffect(() => {
    if (!isAuth) return
    let active = true
    client
      .get('/classrooms/lab-completions/')
      .then((r) => {
        if (!active) return
        const arr: LabCompletionRecord[] = Array.isArray(r.data) ? r.data : r.data?.results || []
        const found = arr.find((item) => item.lab_slug === labSlug) || null
        setCompletion(found)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isAuth, labSlug])

  const computedScore = useMemo(() => {
    if (typeof scorePct === 'number' && !Number.isNaN(scorePct)) {
      return Math.max(0, Math.min(100, Math.round(scorePct)))
    }
    if (totalTasks > 0) {
      if (tasksCompleted > 0) {
        return Math.max(10, Math.min(100, Math.round((tasksCompleted / totalTasks) * 100)))
      }
      return 60
    }
    return 100
  }, [scorePct, tasksCompleted, totalTasks])

  const submitToLMS = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!isAuth || saving) return null
      setSaving(true)
      try {
        const body: Record<string, any> = {
          lab_slug: labSlug,
          lab_title: labTitle,
          score: computedScore,
          max_score: 100,
          tasks_completed: tasksCompleted,
          total_tasks: totalTasks,
          duration_sec: durationSec,
          details: details || {},
        }
        if (assignmentId) {
          body.assignment_id = assignmentId
        }
        const r = await client.post('/classrooms/lab-completions/', body)
        const saved: LabCompletionRecord = r.data
        setCompletion(saved)
        setSubmittedThisSession(true)
        if (!opts?.silent) {
          const hasCreditedAsgn = Array.isArray(saved.credited_assignments) && saved.credited_assignments.length > 0
          toast(hasCreditedAsgn ? tr.toastAssigned : tr.toastSaved, 'success')
        }
        return saved
      } catch (e: any) {
        if (!opts?.silent) {
          toast(e?.response?.data?.detail || tr.toastErr, 'error')
        }
        return null
      } finally {
        setSaving(false)
      }
    },
    [isAuth, saving, labSlug, labTitle, computedScore, tasksCompleted, totalTasks, durationSec, details, assignmentId, tr]
  )

  // Auto-record once when student completes 100% of tasks in the lab
  useEffect(() => {
    if (!isAuth || autoCreditedRef.current) return
    if (totalTasks > 0 && tasksCompleted >= totalTasks) {
      const alreadyFull = completion && completion.pct >= 100 && (!assignmentId || submittedThisSession)
      if (!alreadyFull) {
        autoCreditedRef.current = true
        void submitToLMS({ silent: false })
      }
    }
  }, [isAuth, totalTasks, tasksCompleted, completion, assignmentId, submittedThisSession, submitToLMS])

  return {
    isAuth,
    assignmentId,
    completion,
    durationSec,
    formattedDuration: fmtDuration(durationSec),
    computedScore,
    saving,
    submittedThisSession,
    submitToLMS,
  }
}

export interface LabLMSBarProps extends UseLabLMSOptions {
  theme?: 'dark' | 'auto'
  compact?: boolean
}

export function LabLMSBar({
  labSlug,
  labTitle,
  tasksCompleted = 0,
  totalTasks = 0,
  scorePct,
  details,
  theme = 'dark',
  compact = false,
}: LabLMSBarProps) {
  const { lang } = useLang()
  const tr = TXT[lang] || TXT.ru
  const {
    isAuth,
    assignmentId,
    completion,
    formattedDuration,
    computedScore,
    saving,
    submittedThisSession,
    submitToLMS,
  } = useLabLMS({ labSlug, labTitle, tasksCompleted, totalTasks, scorePct, details })

  const isDarkSurface = theme === 'dark'
  const wrapCls = isDarkSurface
    ? 'bg-slate-800/90 border-slate-700 text-slate-200'
    : 'bg-slate-100/90 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'

  const showSubmitBtn =
    isAuth &&
    (!completion ||
      (assignmentId != null && !submittedThisSession) ||
      computedScore > (completion.pct ?? 0))

  return (
    <div
      data-testid="lab-lms-bar"
      className={`inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-xl border text-[11px] font-bold shrink-0 ${wrapCls}`}
    >
      {assignmentId != null && (
        <span
          data-testid="lab-lms-assignment-badge"
          className="px-2 py-0.5 rounded-lg bg-indigo-600 text-white text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <Award size={11} />
          <span className={compact ? 'hidden sm:inline' : ''}>{tr.hwBadge}</span> #{assignmentId}
        </span>
      )}

      {!compact && totalTasks > 0 && (
        <span className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-black/10 dark:bg-white/10 text-[10px] tabular-nums">
          {tasksCompleted}/{totalTasks} {tr.tasks}
        </span>
      )}

      <span className="hidden lg:inline-flex items-center gap-1 opacity-75 text-[10px] font-mono tabular-nums">
        <Clock size={11} />
        {formattedDuration}
      </span>

      {completion && (
        <span
          data-testid="lab-lms-status"
          className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <CheckCircle2 size={12} />
          <span>
            {tr.credited} · {completion.pct}%
          </span>
        </span>
      )}

      {!isAuth ? (
        <Link
          to="/login"
          className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap transition"
        >
          <LogIn size={11} />
          <span>{tr.loginHint}</span>
        </Link>
      ) : (
        showSubmitBtn && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitToLMS()}
            data-testid="lab-lms-submit-btn"
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shadow-xs transition"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Send size={11} />}
            <span>
              {saving
                ? tr.saving
                : assignmentId != null
                  ? completion
                    ? tr.updateTeacher
                    : tr.submitTeacher
                  : completion
                    ? `${tr.updateLms} (${computedScore}%)`
                    : tr.creditLms}
            </span>
          </button>
        )
      )}
    </div>
  )
}

export default LabLMSBar
