import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../api/client'
import {
  AlertCircle, BookOpenCheck, CheckCircle2, Clock, GraduationCap, Search, Sparkles,
} from 'lucide-react'
import { useLang } from '../context/LangContext'

type StatusFilter = 'all' | 'graded' | 'pending' | 'late'

/** Дневник заданий по классам: оценки, дедлайны и быстрый переход в Э-Күндөлүк. */
export default function Diary() {
  const { t } = useLang()
  const [data, setData] = useState<{ rows: any[]; classes: any[] } | null>(null)
  const [filter, setFilter] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')

  useEffect(() => {
    client.get('/classrooms/my_diary/')
      .then(r => setData(r.data))
      .catch(() => setData({ rows: [], classes: [] }))
  }, [])

  const stats = useMemo(() => {
    const all = data?.rows || []
    const graded = all.filter(r => r.score != null)
    const late = all.filter(r => r.status === 'late')
    const pcts = graded
      .filter(r => r.max_score && r.max_score > 0)
      .map(r => (r.score / r.max_score) * 100)
    const avgPct = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null
    return {
      total: all.length,
      graded: graded.length,
      pending: all.length - graded.length,
      late: late.length,
      avgPct,
    }
  }, [data])

  const rows = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return data.rows.filter(r => {
      if (filter != null && r.classroom_id !== filter) return false
      if (statusFilter === 'graded' && r.score == null && !r.mark) return false
      if (statusFilter === 'pending' && (r.score != null || r.mark)) return false
      if (statusFilter === 'late' && r.status !== 'late') return false
      if (q && !(String(r.title || '').toLowerCase().includes(q) || String(r.classroom_title || '').toLowerCase().includes(q))) {
        return false
      }
      return true
    })
  }, [data, filter, statusFilter, query])

  const scoreCls = (s: number, max?: number) => {
    const pct = max && max > 0 ? (s / max) * 100 : s
    if (pct >= 85) return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
    if (pct >= 70) return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
    return 'bg-red-50 text-red-600 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
  }

  if (!data) {
    return (
      <div className="max-w-4xl mx-auto p-4 space-y-3">
        <div className="skeleton h-16 rounded-2xl" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-20 rounded-2xl" />)}
        </div>
        <div className="skeleton h-32 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4 min-w-0">
      {/* Шапка + понятный переход в Э-Күндөлүк */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold flex items-center gap-2 dark:text-white">
            <BookOpenCheck className="text-indigo-600 shrink-0" />
            <span>{t('diary')}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Задания и баллы по вашим классам · Расписание, четвертной табель и посещаемость — в Э-Күндөлүк
          </p>
        </div>
        <Link
          to="/kundoluk"
          className="px-3.5 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0"
        >
          <Sparkles size={14} /> {t('kundoluk_nav')} →
        </Link>
      </div>

      {/* Сводка KPI */}
      {stats.total > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`p-3 rounded-2xl border text-left transition ${statusFilter === 'all' ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}
          >
            <div className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400">{stats.total}</div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Всего заданий</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('graded')}
            className={`p-3 rounded-2xl border text-left transition ${statusFilter === 'graded' ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}
          >
            <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">{stats.avgPct != null ? `${stats.avgPct}%` : '—'}</div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Средний балл ({stats.graded})</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className={`p-3 rounded-2xl border text-left transition ${statusFilter === 'pending' ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}
          >
            <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400">{stats.pending}</div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ожидают оценки</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('late')}
            className={`p-3 rounded-2xl border text-left transition ${statusFilter === 'late' ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/30' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}
          >
            <div className={`text-xl font-extrabold ${stats.late > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{stats.late}</div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Сдано с опозданием</div>
          </button>
        </div>
      )}

      {/* Поиск + фильтр по классам */}
      {(data.classes.length > 0 || stats.total > 0) && (
        <div className="space-y-2.5">
          {stats.total > 0 && (
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Поиск задания или предмета…"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          {data.classes.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
              <button
                type="button"
                onClick={() => setFilter(null)}
                className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border transition shrink-0 ${filter === null ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 dark:text-white border-slate-200 dark:border-slate-700'}`}
              >
                {t('diary_all')}
              </button>
              {data.classes.map(c => (
                <button
                  type="button"
                  key={c.classroom_id}
                  onClick={() => setFilter(c.classroom_id)}
                  className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 shrink-0 ${filter === c.classroom_id ? 'text-white border-transparent' : 'bg-white dark:bg-slate-900 dark:text-white border-slate-200 dark:border-slate-700'}`}
                  style={filter === c.classroom_id ? { backgroundColor: c.color } : {}}
                  title={c.avg != null ? `${t('diary_avg')}: ${c.avg}` : undefined}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: filter === c.classroom_id ? 'rgba(255,255,255,.8)' : c.color }} />
                  <span>{c.title}</span>
                  {c.avg != null && <span className={`ml-0.5 px-1.5 py-0.5 rounded-md text-[11px] ${filter === c.classroom_id ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800'}`}>{c.avg}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {data.classes.length === 0 && rows.length === 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-10 text-center space-y-3">
          <GraduationCap size={40} className="mx-auto text-slate-300" />
          <div className="text-sm text-slate-500 dark:text-slate-400">{t('diary_empty')}</div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Link to="/classes" className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold">{t('classes')}</Link>
            <Link to="/kundoluk" className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold">{t('kundoluk_nav')}</Link>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {rows.map((r, i) => (
          <Link
            to={`/classes/${r.classroom_id}`}
            key={`${r.assignment_id}-${i}`}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 flex items-center justify-between gap-3 card-hover"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.classroom_color }} />
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold truncate">{r.classroom_title}</span>
                {r.status === 'late' && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-[10px] font-bold">
                    <AlertCircle size={10} /> {t('cls_late')}
                  </span>
                )}
                {r.score != null && r.status !== 'late' && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    <CheckCircle2 size={10} /> Оценено
                  </span>
                )}
              </div>
              <div className="font-bold text-sm sm:text-base mt-0.5 dark:text-white break-words">{r.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                <span className="flex items-center gap-1">
                  <Clock size={12} />
                  {new Date(r.date).toLocaleDateString()} {new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                {r.deadline && <span>· {t('cls_dl')}: {new Date(r.deadline).toLocaleDateString()}</span>}
              </div>
            </div>
            <div className="shrink-0">
              {r.score != null
                ? <span className={`inline-block px-3 py-1.5 rounded-xl border font-extrabold text-base sm:text-lg ${scoreCls(r.score, r.max_score)}`} data-testid="diary-score">{r.score}<span className="text-xs font-medium opacity-60">/{r.max_score}</span></span>
                : r.mark
                  ? <span className="inline-block px-3 py-1.5 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 font-bold">{r.mark}</span>
                  : <span className="inline-block px-2.5 py-1.5 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 text-xs font-semibold">На проверке</span>}
            </div>
          </Link>
        ))}
      </div>

      {data.classes.length > 0 && rows.length === 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-8 text-center space-y-2">
          <div className="text-sm text-slate-400">{t('diary_no_in_class')}</div>
          {(filter != null || statusFilter !== 'all' || query) && (
            <button
              type="button"
              onClick={() => { setFilter(null); setStatusFilter('all'); setQuery('') }}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold"
            >
              Сбросить фильтры
            </button>
          )}
        </div>
      )}
    </div>
  )
}
