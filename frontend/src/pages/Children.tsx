import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import client from '../api/client'
import {
  BookOpenCheck, GraduationCap, Clock, Users, TrendingUp, CalendarCheck, ChevronDown,
  AlertTriangle, CheckCircle2, MessageSquare, KeyRound, Plus, ShieldAlert, FlaskConical,
  Printer, Calendar, Trash2, X,
} from 'lucide-react'
import { useLang } from '../context/LangContext'
import { toast } from '../context/UIContext'

type Child = {
  id: number
  username: string
  first_name: string
  total: number
  graded: number
  avg: number | null
  classes: Array<{ classroom_id: number; title: string; color: string; avg: number | null; graded: number; total: number }>
}
type DiaryRow = {
  classroom_id: number; classroom_title: string; classroom_color: string
  assignment_id: number; title: string; kind: string
  score: number | null; mark: string | null; status: string
  max_score: number | null; deadline: string | null; date: string
}
type DiaryData = { rows: DiaryRow[]; classes: any[] }
type ChildOverview = {
  student: { id: number; username: string; first_name: string; last_name: string; last_login: string | null }
  summary: {
    avg: number | null; graded: number; submitted: number; pending_count: number; overdue_count: number
    attendance_pct: number | null; present_days: number; absent_days: number; late_days: number
    tests_count: number; tests_avg: number | null; anticheat_alerts: number; classes_count: number
  }
  alerts: Array<{ level: 'danger' | 'warn' | 'ok'; title: string; detail: string }>
  pending_tasks: Array<{
    id: number; title: string; kind: string; classroom_id: number; classroom_title: string
    classroom_color: string; deadline: string | null; max_score: number | null
    is_overdue: boolean; teacher_id: number | null; teacher_name: string
  }>
  recent_tests: Array<{
    id: number; test_id: number; test_title: string; score: number; max_score: number
    passed: boolean; violation_count: number; created_at: string
  }>
  teachers: Array<{ id: number; username: string; first_name: string; classrooms: string[] }>
  schedule: Array<{ weekday: number; num: number; subject: string; classroom_title: string; classroom_color: string; room: string }>
  classrooms: Array<{ id: number; title: string; color: string; subject: string; teacher_name: string }>
}

const WEEKDAYS = ['', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']

/** Полноценный кабинет родителя: дети, привязка по коду, просроченные ДЗ, тесты и античит, журнал, посещаемость, расписание и связь с учителями. */
export default function Children() {
  const { t } = useLang()
  const nav = useNavigate()
  const [kids, setKids] = useState<Child[] | null>(null)
  const [sel, setSel] = useState<string>('')
  const [diary, setDiary] = useState<DiaryData | null>(null)
  const [overview, setOverview] = useState<ChildOverview | null>(null)
  const [filter, setFilter] = useState<number | null>(null)
  const [attendance, setAttendance] = useState<any>(null)
  const [progress, setProgress] = useState<any>(null)
  const [jrOpen, setJrOpen] = useState<Record<number, boolean>>({})
  const [tab, setTab] = useState<'overview' | 'journal' | 'tests' | 'attendance'>('overview')

  // Привязка ребёнка по 6-значному одноразовому коду от ученика
  const [showLinkBox, setShowLinkBox] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [linking, setLinking] = useState(false)

  const loadChildren = (selectUsername?: string) => {
    client.get('/auth/children/')
      .then(r => {
        const arr: Child[] = Array.isArray(r.data) ? r.data : []
        setKids(arr)
        if (selectUsername && arr.some(k => k.username === selectUsername)) {
          setSel(selectUsername)
        } else if (arr.length && (!sel || !arr.some(k => k.username === sel))) {
          setSel(arr[0].username)
        } else if (arr.length === 0) {
          setSel('')
        }
      })
      .catch((e: any) => {
        setKids([])
        toast(e?.response?.data?.error || t('error'), 'error')
      })
  }

  useEffect(() => { loadChildren() }, [])

  useEffect(() => {
    if (!sel) {
      setDiary(null); setOverview(null); setAttendance(null); setProgress(null)
      return
    }
    setDiary(null); setOverview(null)
    client.get(`/auth/children/${encodeURIComponent(sel)}/overview/`)
      .then(r => setOverview(r.data))
      .catch(() => setOverview(null))
    client.get('/classrooms/my_diary/', { params: { student: sel } })
      .then(r => setDiary(r.data))
      .catch(() => setDiary({ rows: [], classes: [] }))
    client.get('/classrooms/my_attendance/', { params: { student: sel, days: 90 } })
      .then(r => setAttendance(r.data))
      .catch(() => setAttendance(null))
    client.get('/classrooms/my_progress/', { params: { student: sel } })
      .then(r => setProgress(r.data))
      .catch(() => setProgress(null))
  }, [sel])

  useEffect(() => {
    if (!diary) { setJrOpen({}); return }
    const o: Record<number, boolean> = {}
    ;(diary.classes || []).slice(0, 2).forEach((c: any) => { o[c.classroom_id] = true })
    setJrOpen(o)
  }, [diary])

  const handleLinkByCode = async () => {
    const clean = inviteCode.trim()
    if (!clean || linking) return
    setLinking(true)
    try {
      const r = await client.post('/auth/children/link-by-code/', { code: clean })
      const st = r.data?.student
      toast(`Ребёнок ${st?.first_name || st?.username || ''} успешно привязан!`, 'success')
      setInviteCode('')
      setShowLinkBox(false)
      loadChildren(st?.username)
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Не удалось привязать по коду', 'error')
    }
    setLinking(false)
  }

  const handleUnlink = async (username: string, label: string) => {
    if (!confirm(`Отвязать ученика ${label} от вашего аккаунта?`)) return
    try {
      await client.post('/auth/children/unlink/', { student_username: username })
      toast('Ученик отвязан', 'info')
      loadChildren()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка отвязки', 'error')
    }
  }

  const cur = useMemo(() => (kids || []).find(k => k.username === sel) || null, [kids, sel])
  const rows = useMemo(() => {
    if (!diary) return []
    return filter == null ? diary.rows : diary.rows.filter(r => r.classroom_id === filter)
  }, [diary, filter])

  const scoreCls = (s: number, max?: number) => {
    const pct = max && max > 0 ? (s / max) * 100 : s
    if (pct >= 85) return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
    if (pct >= 70) return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
    return 'bg-red-50 text-red-600 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
  }

  const jrRows = (cid: number) => (diary?.rows || [])
    .filter(r => r.classroom_id === cid)
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const jrDate = (d: string) => {
    try {
      const x = new Date(d)
      return `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}`
    } catch { return d }
  }

  const jrVal = (r: DiaryRow) => {
    if (r.mark) return (
      <span className="px-2.5 py-1 rounded-xl border font-bold text-sm shrink-0 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700">{r.mark}</span>
    )
    if (r.score != null) return (
      <span className={`px-2.5 py-1 rounded-xl border font-bold text-sm shrink-0 ${scoreCls(r.score, r.max_score ?? undefined)}`}>
        {r.score}
        {r.max_score != null && r.max_score !== 5 && r.max_score !== 10 && (
          <span className="text-[10px] font-medium opacity-60 ml-0.5">({r.score} {t('jr_of')} {r.max_score})</span>
        )}
      </span>
    )
    return <span className="px-2.5 py-1 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 text-xs font-semibold shrink-0">—</span>
  }

  const scheduleByDay = useMemo(() => {
    const map: Record<number, ChildOverview['schedule']> = {}
    for (const sl of overview?.schedule || []) {
      ;(map[sl.weekday] ||= []).push(sl)
    }
    return map
  }, [overview])

  if (kids === null) return <div className="p-8 text-center"><div className="skeleton h-32 rounded-2xl max-w-2xl mx-auto" /></div>

  const linkFormCard = (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-800/60 p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-sm dark:text-white flex items-center gap-2">
          <KeyRound size={16} className="text-indigo-600" /> Привязать ребёнка по 6-значному коду
        </div>
        {kids.length > 0 && (
          <button type="button" onClick={() => setShowLinkBox(false)} className="p-1 text-slate-400 hover:text-slate-600"><X size={16} /></button>
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        Попросите ребёнка открыть свой <b>Профиль</b> и нажать «Код для родителя». Введите полученный код ниже (действует 15 минут) — или обратитесь к администратору школы.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          value={inviteCode}
          onChange={e => setInviteCode(e.target.value.toUpperCase())}
          onKeyDown={e => e.key === 'Enter' && handleLinkByCode()}
          placeholder="Например: 7K4-M9P"
          maxLength={9}
          className="flex-1 min-w-[180px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm font-bold tracking-widest uppercase dark:text-white outline-none focus:border-indigo-500"
        />
        <button
          type="button"
          disabled={linking || inviteCode.replace(/[^A-Za-z0-9]/g, '').length < 6}
          onClick={handleLinkByCode}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-bold transition"
        >
          {linking ? 'Проверка...' : 'Привязать'}
        </button>
      </div>
    </div>
  )

  if (kids.length === 0) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-8 text-center">
          <Users size={42} className="mx-auto mb-3 text-indigo-400" />
          <div className="text-lg font-bold dark:text-white">{t('children_empty_t')}</div>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Привяжите аккаунт ребёнка по одноразовому коду из его профиля, чтобы видеть оценки, несданные ДЗ, тесты, посещаемость и писать учителям.
          </p>
        </div>
        {linkFormCard}
      </div>
    )
  }

  const sm = overview?.summary

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-8">
      {/* Шапка */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2 dark:text-white">
          <Users className="text-indigo-600" />{t('children_t')}
        </h1>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setShowLinkBox(v => !v)}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-100 transition"
          >
            <Plus size={14} /> Добавить ребёнка
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 transition"
          >
            <Printer size={14} /> Печать отчёта
          </button>
        </div>
      </div>

      {showLinkBox && linkFormCard}

      {/* Выбор ребёнка */}
      <div className="flex flex-wrap items-center gap-2">
        {kids.map(k => (
          <div key={k.id} className="inline-flex items-center">
            <button
              onClick={() => { setSel(k.username); setFilter(null) }}
              className={`px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold border transition flex items-center gap-2 ${
                sel === k.username
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                  : 'bg-white dark:bg-slate-900 dark:text-white border-slate-200 dark:border-slate-700 hover:border-indigo-300'
              }`}
            >
              <span>{k.first_name || k.username}</span>
              {k.avg != null && (
                <span className={`px-1.5 py-0.5 rounded-md text-xs ${sel === k.username ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  <TrendingUp size={11} className="inline -mt-0.5 mr-0.5" />{k.avg}
                </span>
              )}
            </button>
            {sel === k.username && (
              <button
                type="button"
                onClick={() => handleUnlink(k.username, k.first_name || k.username)}
                title="Отвязать ребёнка"
                className="ml-1 p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 print:hidden"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Умные уведомления для родителя */}
      {overview && overview.alerts.length > 0 && (
        <div className="space-y-2">
          {overview.alerts.map((al, idx) => (
            <div
              key={idx}
              className={`rounded-2xl border p-3.5 flex items-start gap-3 ${
                al.level === 'danger'
                  ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/70 text-red-800 dark:text-red-200'
                  : al.level === 'warn'
                  ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200'
                  : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {al.level === 'ok' ? <CheckCircle2 size={18} className="shrink-0 mt-0.5" /> : <AlertTriangle size={18} className="shrink-0 mt-0.5" />}
              <div className="text-sm">
                <div className="font-bold">{al.title}</div>
                <div className="text-xs opacity-85 mt-0.5">{al.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* KPI-сводка */}
      {cur && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 text-center">
            <TrendingUp size={18} className="mx-auto text-indigo-600" />
            <div className="text-xl font-bold mt-1.5 dark:text-white">{sm?.avg ?? cur.avg ?? '—'}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('children_avg')}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 text-center">
            <Clock size={18} className={`mx-auto ${(sm?.overdue_count || 0) > 0 ? 'text-red-500' : 'text-amber-500'}`} />
            <div className={`text-xl font-bold mt-1.5 ${(sm?.overdue_count || 0) > 0 ? 'text-red-600 dark:text-red-400' : 'dark:text-white'}`}>
              {sm ? `${sm.pending_count}` : '—'}
              {(sm?.overdue_count || 0) > 0 && <span className="text-xs ml-1">({sm!.overdue_count} проср.)</span>}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Несданные ДЗ</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 text-center">
            <CalendarCheck size={18} className="mx-auto text-emerald-600" />
            <div className="text-xl font-bold mt-1.5 dark:text-white">{sm?.attendance_pct != null ? `${sm.attendance_pct}%` : '—'}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Посещаемость</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 text-center">
            <FlaskConical size={18} className="mx-auto text-violet-600" />
            <div className="text-xl font-bold mt-1.5 dark:text-white">{sm?.tests_avg != null ? `${sm.tests_avg}%` : '—'}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Тесты ({sm?.tests_count ?? 0})</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 text-center col-span-2 sm:col-span-1">
            <GraduationCap size={18} className="mx-auto text-sky-600" />
            <div className="text-xl font-bold mt-1.5 dark:text-white">{sm?.classes_count ?? cur.classes.length}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('children_classes')}</div>
          </div>
        </div>
      )}

      {/* Вкладки разделов */}
      <div className="flex flex-wrap gap-1.5 border-b dark:border-slate-800 pb-2 print:hidden">
        {[
          { id: 'overview', label: `Обзор и ДЗ${sm?.pending_count ? ` (${sm.pending_count})` : ''}` },
          { id: 'journal', label: `Журнал оценок (${cur?.graded ?? 0})` },
          { id: 'tests', label: `Тесты и Античит (${sm?.tests_count ?? 0})` },
          { id: 'attendance', label: 'Посещаемость и Расписание' },
        ].map(tb => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setTab(tb.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              tab === tb.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-300'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* ═══ ВКЛАДКА 1: ОБЗОР, НЕСДАННЫЕ ДЗ И УЧИТЕЛЯ ═══ */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Несданные и просроченные задания */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5">
            <h2 className="font-bold flex items-center gap-2 dark:text-white">
              <Clock size={17} className="text-amber-500" /> Несданные и текущие задания
            </h2>
            {!overview ? (
              <div className="text-xs text-slate-400 py-4">Загрузка заданий...</div>
            ) : overview.pending_tasks.length === 0 ? (
              <div className="text-sm text-emerald-600 dark:text-emerald-400 py-4 flex items-center gap-2">
                <CheckCircle2 size={16} /> Все задания во всех классах сданы!
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {overview.pending_tasks.map(task => (
                  <div
                    key={task.id}
                    className={`p-3 rounded-xl border flex flex-wrap items-center gap-3 ${
                      task.is_overdue
                        ? 'bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900/70'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: task.classroom_color || '#6366f1' }} />
                    <div className="flex-1 min-w-[200px]">
                      <div className="font-semibold text-sm dark:text-white">{task.title}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-2">
                        <span>{task.classroom_title}</span>
                        {task.teacher_name && <span>• Учитель: {task.teacher_name}</span>}
                        {task.deadline && (
                          <span className={task.is_overdue ? 'text-red-600 dark:text-red-400 font-bold' : ''}>
                            • Срок: {new Date(task.deadline).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      task.is_overdue
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                    }`}>
                      {task.is_overdue ? 'Просрочено' : 'Ожидает сдачи'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Учителя ребёнка + быстрая связь в 1 клик */}
          {overview && overview.teachers.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5">
              <h2 className="font-bold flex items-center gap-2 dark:text-white">
                <MessageSquare size={17} className="text-indigo-600" /> Учителя ребёнка — быстрая связь
              </h2>
              <div className="grid sm:grid-cols-2 gap-2.5 mt-3">
                {overview.teachers.map(tc => (
                  <div key={tc.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center shrink-0">
                      {(tc.first_name || tc.username).slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-sm dark:text-white truncate">{tc.first_name || tc.username}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{tc.classrooms.join(', ')}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => nav(`/messages?with=${tc.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 shrink-0 print:hidden"
                    >
                      <MessageSquare size={12} /> Написать
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Прогресс по темам */}
          {progress && progress.topics && progress.topics.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5">
              <h2 className="font-bold flex items-center gap-2 dark:text-white">
                <TrendingUp size={17} className="text-indigo-600" /> Путь обучения и темы
                <span className="text-xs font-medium text-slate-400">изучено {progress.mastered.length} · подтянуть {progress.gaps.length}</span>
              </h2>
              <div className="mt-3 space-y-2.5">
                {progress.topics.map((tp: any) => (
                  <div key={tp.topic_id}>
                    <div className="flex items-center gap-2 text-sm mb-1">
                      <span className="flex-1 truncate dark:text-white">{tp.title}</span>
                      <span className={`font-bold ${tp.pct >= 80 ? 'text-emerald-600' : tp.pct >= 50 ? 'text-sky-600' : 'text-red-600'}`}>{tp.pct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${tp.pct >= 80 ? 'bg-emerald-500' : tp.pct >= 50 ? 'bg-sky-500' : 'bg-red-500'}`} style={{ width: `${Math.max(2, tp.pct)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ ВКЛАДКА 2: ЖУРНАЛ ОЦЕНОК И ДНЕВНИК ═══ */}
      {tab === 'journal' && (
        <div className="space-y-4">
          {diary && diary.classes.length > 0 && (
            <div className="flex flex-wrap gap-2 print:hidden">
              <button onClick={() => setFilter(null)} className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold border transition ${filter === null ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 dark:text-white border-slate-200 dark:border-slate-700'}`}>
                {t('diary_all')}
              </button>
              {diary.classes.map(c => (
                <button key={c.classroom_id} onClick={() => setFilter(c.classroom_id)}
                  className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 ${filter === c.classroom_id ? 'text-white border-transparent' : 'bg-white dark:bg-slate-900 dark:text-white border-slate-200 dark:border-slate-700'}`}
                  style={filter === c.classroom_id ? { backgroundColor: c.color } : {}}>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: filter === c.classroom_id ? 'rgba(255,255,255,.8)' : c.color }} />
                  {c.title}
                  {c.avg != null && <span className={`ml-1 px-1.5 py-0.5 rounded-md ${filter === c.classroom_id ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800'}`}>{c.avg}</span>}
                </button>
              ))}
            </div>
          )}

          {diary && diary.classes.length > 0 && (
            <div className="space-y-2">
              {diary.classes.filter((c: any) => filter == null || c.classroom_id === filter).map((c: any) => {
                const open = !!jrOpen[c.classroom_id]
                const list = jrRows(c.classroom_id)
                const subj = typeof c.subject === 'string' ? c.subject : ''
                return (
                  <div key={c.classroom_id} data-testid={`jr-card-${c.classroom_id}`}
                    className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 overflow-hidden">
                    <button onClick={() => setJrOpen(m => ({ ...m, [c.classroom_id]: !open }))}
                      className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition">
                      <span className="w-1.5 self-stretch min-h-[36px] rounded-full shrink-0" style={{ backgroundColor: c.color || '#818cf8' }} />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold dark:text-white truncate">{subj || c.title}</div>
                        {subj && c.title && <div className="text-[11px] text-slate-400 truncate">{c.title}</div>}
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('jr_marks')}: {c.graded ?? 0}</div>
                      </div>
                      <div className="text-center shrink-0">
                        <div className="text-2xl font-bold dark:text-white">{c.avg != null ? c.avg : '—'}</div>
                        <div className="text-[10px] text-slate-400">{t('jr_avg')}</div>
                      </div>
                      <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && (
                      <div className="border-t dark:border-slate-700 p-3 space-y-1.5">
                        {list.length === 0 && <div className="text-center text-slate-400 py-4 text-sm">{t('jr_empty')}</div>}
                        {list.map((r, i) => (
                          <div key={`${r.assignment_id}-${i}`} data-testid="jr-row"
                            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                            {jrVal(r)}
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium dark:text-slate-100 truncate">{r.title}</div>
                              {r.status === 'late' && <span className="text-[11px] text-red-500 font-semibold">{t('cls_late')}</span>}
                            </div>
                            <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">{jrDate(r.date)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {diary && rows.length === 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-10 text-center text-slate-400">
              {t('children_diary_empty')}
            </div>
          )}
        </div>
      )}

      {/* ═══ ВКЛАДКА 3: ТЕСТЫ И АНТИЧИТ SHOTGUARD ═══ */}
      {tab === 'tests' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold flex items-center gap-2 dark:text-white">
              <FlaskConical size={17} className="text-violet-600" /> История прохождения тестов
            </h2>
            <Link to={sel ? `/portfolio?user=${encodeURIComponent(sel)}` : '/portfolio'} className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              Портфолио достижений →
            </Link>
          </div>
          {!overview || overview.recent_tests.length === 0 ? (
            <div className="text-center text-slate-400 py-8 text-sm">Ребёнок ещё не проходил тесты.</div>
          ) : (
            <div className="space-y-2">
              {overview.recent_tests.map(att => (
                <div key={att.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-semibold text-sm dark:text-white">{att.test_title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{new Date(att.created_at).toLocaleDateString()} {new Date(att.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      {att.violation_count > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 font-bold">
                          <ShieldAlert size={11} /> ShotGuard: {att.violation_count} наруш.
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-xl border font-bold text-sm ${scoreCls(att.score, 100)}`}>
                    {att.score}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══ ВКЛАДКА 4: ПОСЕЩАЕМОСТЬ И РАСПИСАНИЕ ═══ */}
      {tab === 'attendance' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5">
            <h2 className="font-bold flex items-center gap-2 dark:text-white">
              <CalendarCheck size={17} className="text-indigo-600" /> {t('diary_att') || 'Посещаемость'}
              <span className="text-xs font-medium text-slate-400">за 90 дней</span>
            </h2>
            {!attendance || !attendance.rows || attendance.rows.length === 0 ? (
              <div className="text-center text-slate-400 py-6 text-sm">Отметок посещаемости за последние 90 дней нет.</div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-2 mt-3">
                  {(attendance.classes || []).map((c: any) => (
                    <div key={c.classroom_id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 text-sm">
                      <div className="font-semibold dark:text-white">{c.title}</div>
                      <div className="flex gap-3 mt-1 text-xs">
                        <span className="text-emerald-600 font-bold">Был: {c.present || 0}</span>
                        <span className="text-red-600 font-bold">Пропуск: {c.absent || 0}</span>
                        <span className="text-amber-600 font-bold">Опоздал: {c.late || 0}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1.5 max-h-60 overflow-auto">
                  {attendance.rows.slice(0, 25).map((r: any, i: number) => (
                    <div key={i} className="flex items-center gap-2 text-xs dark:text-slate-300 py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                      <span className="font-semibold w-20">{r.date}</span>
                      <span className="text-slate-500 flex-1 truncate">{r.classroom_title}</span>
                      <span className={`px-2 py-0.5 rounded-md font-bold ${
                        r.status === 'present' ? 'bg-emerald-100 text-emerald-700'
                        : r.status === 'absent' ? 'bg-red-100 text-red-700'
                        : r.status === 'late' ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-200 text-slate-600'
                      }`}>
                        {r.status === 'present' ? 'Был' : r.status === 'absent' ? 'Не был' : r.status === 'late' ? 'Опоздал' : 'Освобождён'}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5">
            <h2 className="font-bold flex items-center gap-2 dark:text-white">
              <Calendar size={17} className="text-indigo-600" /> Расписание уроков
            </h2>
            {Object.keys(scheduleByDay).length === 0 ? (
              <div className="text-center text-slate-400 py-6 text-sm">Учителя ещё не заполнили сетку расписания для классов ребёнка.</div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {Object.entries(scheduleByDay).map(([day, slots]) => (
                  <div key={day} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 space-y-1.5">
                    <div className="font-bold text-xs uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {WEEKDAYS[Number(day)] || `День ${day}`}
                    </div>
                    {slots.map((sl, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs dark:text-slate-200">
                        <span className="w-5 h-5 rounded-md bg-white dark:bg-slate-900 border dark:border-slate-700 flex items-center justify-center font-bold">{sl.num}</span>
                        <span className="flex-1 truncate font-medium">{sl.subject}</span>
                        {sl.room && <span className="text-slate-400">каб. {sl.room}</span>}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
