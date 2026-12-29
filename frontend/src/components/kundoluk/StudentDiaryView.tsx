import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../../api/client'
import { toast } from '../../context/UIContext'
import {
  AlertCircle, AlertTriangle, Bell, BookOpen, BookOpenCheck, CalendarDays, CheckCircle2,
  ChevronLeft, ChevronRight, Circle, ClipboardList, Clock, FlaskConical, GraduationCap,
  ListChecks, Search, Users,
} from 'lucide-react'
import {
  WEEKDAYS_FULL, attendanceBadgeClass, attendanceLabel, extractApiError,
  formatShortDate, gradePillClass, isCanceledErr, useKT, workTypeLabel,
} from './i18n'

type Props = {
  academicYear: string
  quarter: number
  onQuarterChange: (q: number) => void
  childrenList: Array<{ id: number; username: string; full_name: string }>
  isParent: boolean
}

type DiaryTab = 'schedule' | 'assignments' | 'marks' | 'tabel' | 'attendance' | 'notices'
type AssignmentStatusFilter = 'all' | 'graded' | 'pending' | 'late'

function todayIso(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function addDays(iso: string, delta: number): string {
  const base = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayIso()
  const d = new Date(base + 'T12:00:00')
  if (Number.isNaN(d.getTime())) return todayIso()
  d.setDate(d.getDate() + delta)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export default function StudentDiaryView({ academicYear, quarter, onQuarterChange, childrenList, isParent }: Props) {
  const { kt, lang } = useKT()
  const [selectedChild, setSelectedChild] = useState<string>(childrenList[0]?.username || '')
  const [tab, setTab] = useState<DiaryTab>('schedule')
  const [weekStart, setWeekStart] = useState(todayIso())
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [subjFilter, setSubjFilter] = useState('')
  const [onlyWithHw, setOnlyWithHw] = useState(false)
  const [showAllHw, setShowAllHw] = useState(false)

  // Серверно-синхронизируемые галочки выполнения ДЗ (ключ = lesson_id)
  const [hwDone, setHwDone] = useState<Record<number, boolean>>({})
  const [hwBusy, setHwBusy] = useState<Record<number, boolean>>({})

  // Вкладка «Задания» (объединённый /classrooms/my_diary/ для ученика)
  const [clsDiary, setClsDiary] = useState<{ rows: any[]; classes: any[] } | null>(null)
  const [clsDiaryLoading, setClsDiaryLoading] = useState(false)
  const [clsFilter, setClsFilter] = useState<number | null>(null)
  const [clsStatus, setClsStatus] = useState<AssignmentStatusFilter>('all')
  const [clsQuery, setClsQuery] = useState('')

  const todayStr = useMemo(() => todayIso(), [])

  const toggleHwDone = async (lessonId: number | null | undefined) => {
    if (isParent || !lessonId || hwBusy[lessonId]) return
    const prev = !!hwDone[lessonId]
    const next = !prev
    setHwDone(m => ({ ...m, [lessonId]: next }))
    setHwBusy(m => ({ ...m, [lessonId]: true }))
    try {
      const r = await client.post('/kundoluk/homework_toggle/', { lesson_id: lessonId, is_done: next })
      setHwDone(m => ({ ...m, [lessonId]: !!r.data.is_done }))
    } catch (e: any) {
      setHwDone(m => ({ ...m, [lessonId]: prev }))
      toast(extractApiError(e, 'Не удалось сохранить отметку ДЗ'), 'error')
    } finally {
      setHwBusy(m => ({ ...m, [lessonId]: false }))
    }
  }

  useEffect(() => {
    if (isParent && !selectedChild && childrenList.length > 0) {
      setSelectedChild(childrenList[0].username)
    }
  }, [isParent, childrenList, selectedChild])

  useEffect(() => {
    setSubjFilter('')
  }, [selectedChild, quarter])

  const load = useCallback((signal?: AbortSignal) => {
    if (isParent && !selectedChild) return
    setLoading(true)
    setError(null)
    client.get('/kundoluk/student_diary/', {
      params: {
        student: isParent ? selectedChild : undefined,
        academic_year: academicYear,
        quarter,
        week_start: weekStart,
      },
      signal,
    })
      .then(r => {
        const d = r.data
        setData(d)
        setError(null)
        const synced: Record<number, boolean> = {}
        ;(d?.week_schedule || []).forEach((w: any) => {
          if (w.lesson_id) synced[w.lesson_id] = !!w.hw_done
        })
        ;(d?.homeworks || []).forEach((h: any) => {
          const lid = h.lesson_id || h.id
          if (lid) synced[lid] = !!h.hw_done
        })
        setHwDone(synced)
      })
      .catch(e => {
        if (isCanceledErr(e)) return
        setData(null)
        const msg = extractApiError(e, kt('load_error'))
        setError(msg)
        toast(msg, 'error')
      })
      .finally(() => { if (!signal?.aborted) setLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isParent, selectedChild, academicYear, quarter, weekStart])

  useEffect(() => {
    const ctrl = new AbortController()
    load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  // Загружаем задания из классов один раз для ученика (вкладка «Задания»)
  useEffect(() => {
    if (isParent) return
    const ctrl = new AbortController()
    setClsDiaryLoading(true)
    client.get('/classrooms/my_diary/', { signal: ctrl.signal })
      .then(r => setClsDiary(r.data))
      .catch(e => { if (!isCanceledErr(e)) setClsDiary({ rows: [], classes: [] }) })
      .finally(() => { if (!ctrl.signal.aborted) setClsDiaryLoading(false) })
    return () => ctrl.abort()
  }, [isParent])

  const weekByDay = useMemo(() => {
    const map: Record<string, any[]> = {}
    ;(data?.week_schedule || []).forEach((w: any) => {
      if (onlyWithHw && !w.homework && !w.linked_test_id) return
      ;(map[w.date] = map[w.date] || []).push(w)
    })
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b))
  }, [data, onlyWithHw])

  const filteredMarks = useMemo(() => {
    const arr = data?.daily_marks?.rows || []
    return subjFilter ? arr.filter((m: any) => m.subject_name === subjFilter) : arr
  }, [data, subjFilter])

  const summary = useMemo(() => {
    const avg = data?.daily_marks?.kpi?.avg_grade ?? null
    const hws = data?.homeworks || []
    const hwCompleted = hws.filter((h: any) => hwDone[h.lesson_id || h.id]).length
    const missed = data?.attendance?.kpi?.total_missed ?? 0
    const lowGradeSubjects = (data?.tabel || []).filter((t: any) => t.needs_more_grades > 0).length
    return { avg, hwTotal: hws.length, hwCompleted, missed, lowGradeSubjects }
  }, [data, hwDone])

  const clsStats = useMemo(() => {
    const all = clsDiary?.rows || []
    const graded = all.filter(r => r.score != null)
    const late = all.filter(r => r.status === 'late')
    const pcts = graded.filter(r => r.max_score > 0).map(r => (r.score / r.max_score) * 100)
    const avgPct = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null
    return { total: all.length, graded: graded.length, pending: all.length - graded.length, late: late.length, avgPct }
  }, [clsDiary])

  const clsRows = useMemo(() => {
    const all = clsDiary?.rows || []
    const q = clsQuery.trim().toLowerCase()
    return all.filter(r => {
      if (clsFilter != null && r.classroom_id !== clsFilter) return false
      if (clsStatus === 'graded' && r.score == null && !r.mark) return false
      if (clsStatus === 'pending' && (r.score != null || r.mark)) return false
      if (clsStatus === 'late' && r.status !== 'late') return false
      if (q && !(String(r.title || '').toLowerCase().includes(q) || String(r.classroom_title || '').toLowerCase().includes(q))) return false
      return true
    })
  }, [clsDiary, clsFilter, clsStatus, clsQuery])

  const scoreCls = (s: number, max?: number) => {
    const pct = max && max > 0 ? (s / max) * 100 : s
    if (pct >= 85) return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
    if (pct >= 70) return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
    return 'bg-red-50 text-red-600 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
  }

  if (isParent && childrenList.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-10 text-center space-y-3">
        <Users size={38} className="mx-auto text-slate-300" />
        <div className="font-bold dark:text-white">К вашему аккаунту родителя пока не привязаны дети</div>
        <Link to="/children" className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">Привязать ребёнка по коду →</Link>
      </div>
    )
  }

  const avgColor = summary.avg == null
    ? 'text-slate-400'
    : summary.avg >= 4.5
      ? 'text-emerald-600 dark:text-emerald-400'
      : summary.avg >= 3.5
        ? 'text-indigo-600 dark:text-indigo-400'
        : 'text-amber-600 dark:text-amber-400'

  const tabs: Array<{ k: DiaryTab; l: string; icon: any }> = [
    { k: 'schedule', l: kt('diary_schedule'), icon: CalendarDays },
    ...(!isParent ? [{ k: 'assignments' as DiaryTab, l: `Задания (${clsStats.total})`, icon: ClipboardList }] : []),
    { k: 'marks', l: `${kt('diary_marks')} (${data?.daily_marks?.kpi?.total_marks ?? 0})`, icon: BookOpenCheck },
    { k: 'tabel', l: kt('diary_tabel'), icon: GraduationCap },
    { k: 'attendance', l: `${kt('diary_attendance')} (${data?.attendance?.kpi?.total_missed ?? 0})`, icon: Clock },
    { k: 'notices', l: `${kt('diary_notices')} (${data?.notices?.length ?? 0})`, icon: Bell },
  ]

  return (
    <div className="space-y-4 min-w-0">
      {/* Верхняя панель: ученик/дети + четверть */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {isParent && childrenList.map(ch => (
            <button key={ch.id} type="button" onClick={() => setSelectedChild(ch.username)}
              className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold border transition ${selectedChild === ch.username ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'}`}>
              {ch.full_name}
            </button>
          ))}
          {!isParent && data?.student && (
            <div className="flex items-center gap-2 min-w-0">
              <GraduationCap size={18} className="text-indigo-600 shrink-0" />
              <span className="font-bold text-sm dark:text-white truncate">{data.student.full_name}</span>
              <span className="text-xs text-slate-400 shrink-0">· {academicYear}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4].map(q => (
            <button key={q} type="button" onClick={() => onQuarterChange(q)}
              className={`px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border transition ${quarter === q ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}>
              {['I', 'II', 'III', 'IV'][q - 1]} {kt('q_short')}
            </button>
          ))}
        </div>
      </div>

      {/* Быстрая сводка дневника (4 карточки — сразу видно главное) */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setTab('marks')}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-indigo-400 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{kt('col_avg')}</span>
              <BookOpenCheck size={14} className="text-indigo-500" />
            </div>
            <div className={`text-2xl font-extrabold mt-0.5 ${avgColor}`}>{summary.avg != null ? Number(summary.avg).toFixed(2) : '—'}</div>
            <div className="text-[11px] text-slate-400">Оценок: {data.daily_marks?.kpi?.total_marks ?? 0}</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('schedule')
              const hasWeekHw = (data.week_schedule || []).some((l: any) => !!(l.homework || '').trim())
              setOnlyWithHw(hasWeekHw)
              window.setTimeout(() => {
                document.getElementById('diary-hw-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }, 80)
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-amber-400 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{kt('hw_label')}</span>
              <ListChecks size={14} className="text-amber-500" />
            </div>
            <div className="text-2xl font-extrabold mt-0.5 text-amber-600 dark:text-amber-400">{summary.hwTotal}</div>
            <div className="text-[11px] text-slate-400">
              {summary.hwTotal > 0 ? `Выполнено: ${summary.hwCompleted}/${summary.hwTotal}` : 'На эту неделю'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('attendance')}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-rose-400 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{kt('diary_attendance')}</span>
              <Clock size={14} className="text-rose-500" />
            </div>
            <div className={`text-2xl font-extrabold mt-0.5 ${summary.missed > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{summary.missed}</div>
            <div className="text-[11px] text-slate-400">{summary.missed === 0 ? 'Без пропусков' : 'Пропущено уроков'}</div>
          </button>

          <button
            type="button"
            onClick={() => setTab('tabel')}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-indigo-400 transition shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{kt('diary_tabel')}</span>
              <GraduationCap size={14} className={summary.lowGradeSubjects > 0 ? 'text-amber-500' : 'text-emerald-500'} />
            </div>
            <div className={`text-xl sm:text-2xl font-extrabold mt-0.5 ${summary.lowGradeSubjects > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {summary.lowGradeSubjects > 0 ? `${summary.lowGradeSubjects}` : 'Допущен'}
            </div>
            <div className="text-[11px] text-slate-400">
              {summary.lowGradeSubjects > 0 ? `Мало оценок (<3) по ${summary.lowGradeSubjects} предм.` : `Предметов: ${data.tabel?.length ?? 0}`}
            </div>
          </button>
        </div>
      )}

      {/* Вкладки дневника — одна аккуратная полоса на телефоне */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap">
        {tabs.map(t => (
          <button key={t.k} type="button" onClick={() => setTab(t.k)}
            className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold border flex items-center gap-1.5 transition shrink-0 ${tab === t.k ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'}`}>
            <t.icon size={14} /> {t.l}
          </button>
        ))}
      </div>

      {/* Вкладка «Задания» (объединённые задания из классов) */}
      {tab === 'assignments' && !isParent && (
        <div className="space-y-3.5">
          {clsDiaryLoading && !clsDiary ? (
            <div className="skeleton h-40 rounded-2xl" />
          ) : (
            <>
              {clsStats.total > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button type="button" onClick={() => setClsStatus('all')}
                    className={`p-3 rounded-2xl border text-left transition ${clsStatus === 'all' ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
                    <div className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400">{clsStats.total}</div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Всего заданий</div>
                  </button>
                  <button type="button" onClick={() => setClsStatus('graded')}
                    className={`p-3 rounded-2xl border text-left transition ${clsStatus === 'graded' ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
                    <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">{clsStats.avgPct != null ? `${clsStats.avgPct}%` : '—'}</div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Средний балл ({clsStats.graded})</div>
                  </button>
                  <button type="button" onClick={() => setClsStatus('pending')}
                    className={`p-3 rounded-2xl border text-left transition ${clsStatus === 'pending' ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
                    <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400">{clsStats.pending}</div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">На проверке</div>
                  </button>
                  <button type="button" onClick={() => setClsStatus('late')}
                    className={`p-3 rounded-2xl border text-left transition ${clsStatus === 'late' ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
                    <div className={`text-xl font-extrabold ${clsStats.late > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{clsStats.late}</div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">С опозданием</div>
                  </button>
                </div>
              )}

              {(clsDiary?.classes?.length || 0) > 0 && (
                <div className="space-y-2">
                  <div className="relative">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={clsQuery}
                      onChange={e => setClsQuery(e.target.value)}
                      placeholder="Поиск задания или класса…"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap">
                    <button type="button" onClick={() => setClsFilter(null)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border shrink-0 ${clsFilter === null ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 dark:text-white border-slate-200 dark:border-slate-700'}`}>
                      Все классы
                    </button>
                    {(clsDiary?.classes || []).map(c => (
                      <button key={c.classroom_id} type="button" onClick={() => setClsFilter(c.classroom_id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 shrink-0 ${clsFilter === c.classroom_id ? 'text-white border-transparent' : 'bg-white dark:bg-slate-900 dark:text-white border-slate-200 dark:border-slate-700'}`}
                        style={clsFilter === c.classroom_id ? { backgroundColor: c.color } : {}}>
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: clsFilter === c.classroom_id ? 'rgba(255,255,255,.85)' : c.color }} />
                        <span>{c.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {clsRows.map((r, i) => (
                  <Link
                    to={`/classes/${r.classroom_id}`}
                    key={`${r.assignment_id}-${i}`}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 hover:border-indigo-400 transition shadow-sm"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.classroom_color }} />
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold truncate">{r.classroom_title}</span>
                        {r.status === 'late' && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-[10px] font-bold">
                            <AlertCircle size={10} /> С опозданием
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-sm mt-0.5 dark:text-white break-words">{r.title}</div>
                      <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                        <span className="flex items-center gap-1"><Clock size={12} />{new Date(r.date).toLocaleDateString()}</span>
                        {r.deadline && <span>· Срок: {new Date(r.deadline).toLocaleDateString()}</span>}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {r.score != null
                        ? <span className={`inline-block px-3 py-1.5 rounded-xl border font-extrabold text-base ${scoreCls(r.score, r.max_score)}`}>{r.score}<span className="text-xs font-medium opacity-60">/{r.max_score}</span></span>
                        : r.mark
                          ? <span className="inline-block px-3 py-1.5 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 font-bold">{r.mark}</span>
                          : <span className="inline-block px-2.5 py-1.5 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 text-xs font-semibold">На проверке</span>}
                    </div>
                  </Link>
                ))}
                {clsRows.length === 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-8 text-center space-y-2">
                    <div className="text-sm text-slate-400">Заданий по выбранным фильтрам нет.</div>
                    {(clsFilter != null || clsStatus !== 'all' || clsQuery) && (
                      <button type="button" onClick={() => { setClsFilter(null); setClsStatus('all'); setClsQuery('') }} className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                        Сбросить фильтры
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {tab !== 'assignments' && (
        loading && !data ? (
          <div className="skeleton h-48 rounded-2xl" />
        ) : error && !data ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-10 text-center space-y-3">
            <div className="text-sm text-rose-600 dark:text-rose-400">{error}</div>
            <button type="button" onClick={() => load()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
          </div>
        ) : data && (
          <>
            {tab === 'schedule' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={() => setWeekStart(addDays(weekStart, -7))} className="px-2.5 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1 dark:text-white"><ChevronLeft size={14} /> {kt('prev_week')}</button>
                    <button type="button" onClick={() => setWeekStart(todayIso())} className="px-3 py-2 min-h-[38px] rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold">{kt('today')}</button>
                    <button type="button" onClick={() => setWeekStart(addDays(weekStart, 7))} className="px-2.5 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1 dark:text-white">{kt('next_week')} <ChevronRight size={14} /></button>
                    <button
                      type="button"
                      onClick={() => setOnlyWithHw(v => !v)}
                      className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border transition ${onlyWithHw ? 'bg-amber-500 text-white border-amber-500' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
                    >
                      📝 Только с ДЗ
                    </button>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">{formatShortDate(data.week_start)} — {formatShortDate(data.week_end)}</span>
                </div>

                {!isParent && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
                    Синяя рамка — сегодня · Нажмите на кружок рядом с домашним заданием, чтобы отметить его выполненным.
                  </div>
                )}

                {weekByDay.length > 0 ? (
                  <div className="grid md:grid-cols-2 gap-3">
                    {weekByDay.map(([d, items]) => {
                      const wd = items[0]?.weekday || 1
                      const isToday = d === todayStr
                      return (
                        <div key={d} className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden shadow-sm ${isToday ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-slate-800'}`}>
                          <div className={`px-4 py-2.5 border-b dark:border-slate-800 flex items-center justify-between ${isToday ? 'bg-indigo-600 text-white' : 'bg-indigo-50/70 dark:bg-indigo-950/40'}`}>
                            <div className="flex items-center gap-2">
                              <span className={`font-bold text-xs ${isToday ? 'text-white' : 'text-indigo-900 dark:text-indigo-200'}`}>{WEEKDAYS_FULL[lang][wd]}</span>
                              {isToday && <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-extrabold uppercase">Сегодня</span>}
                            </div>
                            <span className={`text-xs font-semibold ${isToday ? 'text-indigo-100' : 'text-indigo-600 dark:text-indigo-400'}`}>{formatShortDate(d)}</span>
                          </div>
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {items.map((w: any) => {
                              const lid = w.lesson_id as number | null
                              const done = lid ? !!hwDone[lid] : false
                              return (
                                <div key={w.id} className="p-3 space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="font-bold text-xs dark:text-white flex items-center gap-1.5 flex-wrap">
                                        <span className="text-slate-400">{w.lesson_num}.</span>
                                        <span>{w.subject_name}</span>
                                        {w.slot_time && <span className="text-[10px] font-normal text-slate-400">{w.slot_time}</span>}
                                        {w.room && <span className="text-[10px] font-normal text-amber-600 dark:text-amber-400">{kt('room_short')}{w.room}</span>}
                                      </div>
                                      {w.topic && <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{w.topic}</div>}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {w.grade != null && <span className={`px-2 py-0.5 rounded-lg border font-extrabold text-xs ${gradePillClass(w.grade)}`}>{w.grade2 ? `${w.grade}/${w.grade2}` : w.grade}</span>}
                                      {w.attendance && <span className={`px-1.5 py-0.5 rounded-lg border font-bold text-[10px] ${attendanceBadgeClass(w.attendance)}`}>{attendanceLabel(w.attendance, lang)}</span>}
                                    </div>
                                  </div>
                                  {w.homework && (
                                    <div className={`text-xs p-2 rounded-xl flex items-start justify-between gap-2 ${done ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300' : 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'}`}>
                                      <div className="flex items-start gap-2 min-w-0">
                                        {!isParent && lid && (
                                          <button
                                            type="button"
                                            disabled={!!hwBusy[lid]}
                                            onClick={() => toggleHwDone(lid)}
                                            aria-label={done ? 'Отметить как невыполненное' : 'Отметить ДЗ выполненным'}
                                            className="mt-0.5 shrink-0 disabled:opacity-50"
                                          >
                                            {done ? <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400" /> : <Circle size={15} className="text-amber-600 dark:text-amber-400" />}
                                          </button>
                                        )}
                                        <span className={done ? 'line-through opacity-75' : ''}>📝 {w.homework}</span>
                                      </div>
                                      {isParent && done && (
                                        <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">✓ Выполнено</span>
                                      )}
                                    </div>
                                  )}
                                  {(w.linked_lesson_id || w.linked_test_id) && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {w.linked_lesson_id && (
                                        <Link to={`/lessons/${w.linked_lesson_id}`} className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-indigo-100">
                                          <BookOpen size={12} /> {w.linked_lesson_title}
                                        </Link>
                                      )}
                                      {w.linked_test_id && (
                                        isParent ? (
                                          <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1">
                                            <FlaskConical size={12} /> Тест: {w.linked_test_title}
                                          </span>
                                        ) : (
                                          <Link to={`/tests/${w.linked_test_id}/take`} className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-emerald-100">
                                            <FlaskConical size={12} /> {w.linked_test_title}
                                          </Link>
                                        )
                                      )}
                                    </div>
                                  )}
                                  {w.comment && <div className="text-[11px] text-indigo-600 dark:text-indigo-400">💬 {w.comment}</div>}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-8 text-center space-y-2">
                    <div className="text-sm text-slate-400">{onlyWithHw ? 'На этой неделе нет уроков с домашним заданием.' : 'На этой неделе уроков нет.'}</div>
                    {onlyWithHw && (
                      <button type="button" onClick={() => setOnlyWithHw(false)} className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                        Показать все уроки
                      </button>
                    )}
                  </div>
                )}

                {(data.homeworks?.length > 0) && (() => {
                  const sortedHw = [...data.homeworks].sort((a: any, b: any) => {
                    const aDone = hwDone[a.lesson_id || a.id] ? 1 : 0
                    const bDone = hwDone[b.lesson_id || b.id] ? 1 : 0
                    return aDone - bDone
                  })
                  const visibleHw = showAllHw ? sortedHw : sortedHw.slice(0, 8)
                  return (
                  <div id="diary-hw-section" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-sm dark:text-white">{kt('hw_label')} ({data.homeworks.length})</h3>
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Выполнено: {summary.hwCompleted} / {summary.hwTotal}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {visibleHw.map((h: any) => {
                        const lid = (h.lesson_id || h.id) as number
                        const done = !!hwDone[lid]
                        return (
                          <div key={h.id} className={`p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs ${done ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
                            <div className="flex items-start gap-2 min-w-0 flex-1">
                              {!isParent ? (
                                <button type="button" disabled={!!hwBusy[lid]} onClick={() => toggleHwDone(lid)} className="mt-0.5 shrink-0 disabled:opacity-50" aria-label="Отметить ДЗ">
                                  {done ? <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" /> : <Circle size={16} className="text-slate-400" />}
                                </button>
                              ) : done ? (
                                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              ) : null}
                              <div className="min-w-0">
                                <div className="font-bold dark:text-white">{h.subject_name} <span className="font-normal text-slate-400">· {formatShortDate(h.date)}{h.homework_due ? ` · ${kt('hw_due')} ${formatShortDate(h.homework_due)}` : ''}</span></div>
                                <div className={`text-slate-600 dark:text-slate-300 mt-0.5 ${done ? 'line-through opacity-70' : ''}`}>{h.homework || h.topic}</div>
                              </div>
                            </div>
                            <div className="flex gap-1.5 shrink-0">
                              {h.linked_lesson_id && <Link to={`/lessons/${h.linked_lesson_id}`} className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-bold text-[11px]">{kt('open_btn')}</Link>}
                              {h.linked_test_id && !isParent && <Link to={`/tests/${h.linked_test_id}/take`} className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px]">Тест</Link>}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    {sortedHw.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setShowAllHw(v => !v)}
                        className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 transition"
                      >
                        {showAllHw ? 'Свернуть' : `Показать все задания (${sortedHw.length})`}
                      </button>
                    )}
                  </div>
                  )
                })()}
              </div>
            )}

            {tab === 'marks' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">{data.daily_marks.kpi.total_marks}</div>
                    <div className="text-xs text-slate-500">Всего оценок</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{data.daily_marks.kpi.avg_grade ?? '—'}</div>
                    <div className="text-xs text-slate-500">{kt('col_avg')}</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold dark:text-white">{data.daily_marks.kpi.graded_days}</div>
                    <div className="text-xs text-slate-500">Дней</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold dark:text-white">{data.daily_marks.kpi.subjects_count}</div>
                    <div className="text-xs text-slate-500">{kt('subject')}</div>
                  </div>
                </div>

                {(data.daily_marks.by_subject?.length > 0) && (
                  <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap">
                    <button type="button" onClick={() => setSubjFilter('')} className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 ${!subjFilter ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}>Все</button>
                    {data.daily_marks.by_subject.map((s: any) => (
                      <button key={s.subject} type="button" onClick={() => setSubjFilter(s.subject)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 ${subjFilter === s.subject ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}>
                        {s.subject} ({s.count})
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  {filteredMarks.map((m: any) => (
                    <div key={m.id} className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 shadow-sm">
                      <div className="min-w-0">
                        <div className="font-bold text-sm dark:text-white">{m.subject_name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {formatShortDate(m.date)} · {workTypeLabel(m.work_type, lang)} ({m.weight}×){m.topic ? ` · ${m.topic}` : ''}
                        </div>
                        {m.comment && <div className="text-xs text-indigo-600 dark:text-indigo-400 mt-0.5">💬 {m.comment}</div>}
                      </div>
                      <span className={`px-3 py-1.5 rounded-xl border font-extrabold text-base shrink-0 ${gradePillClass(m.grade)}`}>
                        {m.grade2 ? `${m.grade}/${m.grade2}` : m.grade}
                      </span>
                    </div>
                  ))}
                  {filteredMarks.length === 0 && <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-8 text-center text-sm text-slate-400">Оценок в этой четверти пока нет.</div>}
                </div>
              </div>
            )}

            {tab === 'tabel' && (
              <div className="space-y-3">
                {/* Мобильные карточки табеля (без горизонтального скролла на 390px!) */}
                <div className="md:hidden space-y-2.5">
                  {(data.tabel || []).map((t: any) => (
                    <div key={t.classroom_id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm dark:text-white">{t.subject_name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{t.classroom_title} · {t.teacher_name}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-base font-extrabold dark:text-white">{t.current_avg != null ? t.current_avg.toFixed(2) : '—'}</div>
                          <div className={`text-[10px] font-bold ${t.needs_more_grades > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                            {t.needs_more_grades > 0 ? `Нужно ещё ${t.needs_more_grades} оц.` : `Оценок: ${t.current_count}`}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-6 gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                        {([
                          ['q1', 'I'],
                          ['q2', 'II'],
                          ['q3', 'III'],
                          ['q4', 'IV'],
                          ['annual', 'Год'],
                          ['final', 'Итог'],
                        ] as const).map(([k, lbl]) => (
                          <div key={k} className="text-center">
                            <div className="text-[10px] text-slate-400 mb-1">{lbl}</div>
                            {t[k] ? (
                              <span className={`inline-block w-full py-1 rounded-lg border font-extrabold text-xs ${gradePillClass(t[k])}`}>
                                {String(t[k]).toUpperCase()}
                              </span>
                            ) : (
                              <span className="inline-block w-full py-1 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-slate-400 text-xs">—</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!(data.tabel?.length) && (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-8 text-center text-sm text-slate-400">Пока нет предметов.</div>
                  )}
                </div>

                {/* Десктопная таблица табеля */}
                <div className="hidden md:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
                  <table className="w-full text-xs border-collapse min-w-[660px]">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 border-b dark:border-slate-700">
                        <th className="p-3 text-left">{kt('subject')}</th>
                        <th className="p-3 text-center">{kt('col_avg')}</th>
                        <th className="p-3 text-center">{kt('col_count')}</th>
                        <th className="p-3 text-center">I {kt('q_short')}</th>
                        <th className="p-3 text-center">II {kt('q_short')}</th>
                        <th className="p-3 text-center">III {kt('q_short')}</th>
                        <th className="p-3 text-center">IV {kt('q_short')}</th>
                        <th className="p-3 text-center">{kt('annual')}</th>
                        <th className="p-3 text-center">Итог</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.tabel || []).map((t: any) => (
                        <tr key={t.classroom_id} className="border-t border-slate-100 dark:border-slate-800">
                          <td className="p-3">
                            <div className="font-bold dark:text-white">{t.subject_name}</div>
                            <div className="text-[11px] text-slate-400">{t.classroom_title} · {t.teacher_name}</div>
                          </td>
                          <td className="p-3 text-center font-extrabold dark:text-white">{t.current_avg != null ? t.current_avg.toFixed(2) : '—'}</td>
                          <td className="p-3 text-center">
                            <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg font-bold ${t.needs_more_grades > 0 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : 'text-slate-600 dark:text-slate-300'}`}>
                              {t.current_count}
                              {t.needs_more_grades > 0 && <AlertTriangle size={10} />}
                            </span>
                          </td>
                          {(['q1', 'q2', 'q3', 'q4', 'annual', 'final'] as const).map(k => (
                            <td key={k} className="p-2.5 text-center">
                              {t[k] ? <span className={`inline-block px-2 py-0.5 rounded-lg border font-extrabold ${gradePillClass(t[k])}`}>{String(t[k]).toUpperCase()}</span> : <span className="text-slate-400">—</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {!(data.tabel?.length) && <tr><td colSpan={9} className="p-8 text-center text-slate-400">Пока нет предметов.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'attendance' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400">{data.attendance.kpi.total_missed}</div>
                    <div className="text-xs text-slate-500">Пропущено уроков</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">{data.attendance.kpi.late}</div>
                    <div className="text-xs text-slate-500">{kt('att_late_full')}</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold dark:text-white">{data.attendance.kpi.days_absent}</div>
                    <div className="text-xs text-slate-500">Дней пропусков</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3.5 text-center">
                    <div className="text-2xl font-extrabold text-cyan-600 dark:text-cyan-400">{data.attendance.kpi.sick + data.attendance.kpi.excused}</div>
                    <div className="text-xs text-slate-500">{kt('att_sick')} / {kt('att_excused')}</div>
                  </div>
                </div>
                <div className="space-y-2">
                  {data.attendance.rows.map((a: any) => (
                    <div key={a.id} className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold dark:text-white">{a.subject_name} <span className="font-normal text-slate-400">· {formatShortDate(a.date)} · {kt('lesson_short')}{a.lesson_num}</span></div>
                        {a.comment && <div className="text-slate-500 mt-0.5">{a.comment}</div>}
                      </div>
                      <span className={`px-2.5 py-1 rounded-lg border font-bold ${attendanceBadgeClass(a.attendance)}`}>{attendanceLabel(a.attendance, lang)}</span>
                    </div>
                  ))}
                  {data.attendance.rows.length === 0 && <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-8 text-center text-sm text-emerald-600 font-semibold">Пропусков и опозданий в этой четверти нет!</div>}
                </div>
              </div>
            )}

            {tab === 'notices' && (
              <div className="space-y-2.5">
                {(data.notices || []).map((n: any) => (
                  <div key={n.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-1 shadow-sm">
                    <div className="font-bold text-sm dark:text-white">{n.title}</div>
                    <div className="text-[11px] text-slate-400">{n.author_name} · {formatShortDate(n.created_at)}{n.classroom_title ? ` · ${n.classroom_title}` : ''}</div>
                    {n.body && <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 whitespace-pre-line">{n.body}</p>}
                  </div>
                ))}
                {!(data.notices?.length) && <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-8 text-center text-sm text-slate-400">Уведомлений пока нет.</div>}
              </div>
            )}
          </>
        )
      )}
    </div>
  )
}
