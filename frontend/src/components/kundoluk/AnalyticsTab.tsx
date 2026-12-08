import { useCallback, useEffect, useState } from 'react'
import client from '../../api/client'
import { toast } from '../../context/UIContext'
import { BarChart3, CheckCircle2, Download, Printer, TrendingUp, Users } from 'lucide-react'
import { downloadKundolukCsv, extractApiError, isCanceledErr, useKT } from './i18n'

type Props = {
  academicYear: string
  quarter: number
  subjects: any[]
}

export default function AnalyticsTab({ academicYear, quarter, subjects }: Props) {
  const { kt } = useKT()
  const [subTab, setSubTab] = useState<'achievement' | 'grading' | 'attendance'>('achievement')
  const [subjectId, setSubjectId] = useState('')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback((signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    client.get('/kundoluk/analytics/', {
      params: { academic_year: academicYear, quarter, subject: subjectId || undefined },
      signal,
    })
      .then(r => { setData(r.data); setError(null) })
      .catch(e => {
        if (isCanceledErr(e)) return
        const msg = extractApiError(e, kt('load_error'))
        setError(msg)
        toast(msg, 'error')
      })
      .finally(() => { if (!signal?.aborted) setLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academicYear, quarter, subjectId])

  useEffect(() => {
    const ctrl = new AbortController()
    load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  const ach = data?.achievement
  const gp = data?.grading_percentage
  const att = data?.attendance
  const trends = data?.quarter_trends || []
  const exportType = subTab === 'attendance' ? 'attendance' : (subTab === 'grading' ? 'grading' : 'achievement')

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 gap-1">
          <button type="button" onClick={() => setSubTab('achievement')} className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${subTab === 'achievement' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <BarChart3 size={14} /> {kt('achievement')}
          </button>
          <button type="button" onClick={() => setSubTab('grading')} className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${subTab === 'grading' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <CheckCircle2 size={14} /> {kt('grading_pct')}
          </button>
          <button type="button" onClick={() => setSubTab('attendance')} className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${subTab === 'attendance' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <Users size={14} /> {kt('attendance_rep')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={kt('subject')} value={subjectId} onChange={e => setSubjectId(e.target.value)}
            className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold dark:text-white">
            <option value="">{kt('subject')}: все</option>
            {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.icon} {s.name}</option>)}
          </select>
          <button
            type="button"
            onClick={() => downloadKundolukCsv({ type: exportType, academic_year: academicYear, quarter, subject: subjectId }, `report-${exportType}-q${quarter}.csv`, kt('export_error'))}
            className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1 hover:border-emerald-400"
          >
            <Download size={13} /> {kt('export_excel')}
          </button>
          <button type="button" onClick={() => window.print()} className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1">
            <Printer size={13} /> {kt('print')}
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="skeleton h-48 rounded-2xl" />
      ) : error && !data ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-10 text-center space-y-3">
          <div className="text-sm text-rose-600 dark:text-rose-400">{error}</div>
          <button type="button" onClick={() => load()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
        </div>
      ) : (
        <>
          {subTab === 'achievement' && ach && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{kt('quality_pct')}</div>
                  <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{ach.totals.quality_pct}%</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">«5» ({ach.totals.n5}) + «4» ({ach.totals.n4})</div>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{kt('passing_pct')}</div>
                  <div className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">{ach.totals.passing_pct}%</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">«5» + «4» + «3»</div>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{kt('sou_pct')} (Симонов)</div>
                  <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">{ach.totals.sou_pct}%</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">СОУ</div>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{kt('col_student')}</div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{ach.totals.graded_count} <span className="text-sm font-semibold text-slate-400">/ {ach.totals.students}</span></div>
                  <div className="text-[11px] text-slate-400 mt-0.5">«2»: {ach.totals.n2} · НС: {ach.totals.n_ns}</div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[740px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b dark:border-slate-700">
                      <th className="p-2.5 text-center">№</th>
                      <th className="p-2.5 text-left">{kt('classroom')}</th>
                      <th className="p-2.5 text-left">{kt('subject')}</th>
                      <th className="p-2.5 text-center">{kt('students_short')}</th>
                      <th className="p-2.5 text-center text-emerald-600 dark:text-emerald-400">«5»</th>
                      <th className="p-2.5 text-center text-sky-600 dark:text-sky-400">«4»</th>
                      <th className="p-2.5 text-center text-amber-600 dark:text-amber-400">«3»</th>
                      <th className="p-2.5 text-center text-rose-600 dark:text-rose-400">«2»</th>
                      <th className="p-2.5 text-center">НС</th>
                      <th className="p-2.5 text-center">Осв</th>
                      <th className="p-2.5 text-center font-bold">{kt('quality_pct')}</th>
                      <th className="p-2.5 text-center font-bold">{kt('passing_pct')}</th>
                      <th className="p-2.5 text-center font-bold">{kt('sou_pct')}</th>
                      <th className="p-2.5 text-center">Источник</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ach.rows.map((r: any, idx: number) => (
                      <tr key={r.classroom_id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 text-center text-slate-400">{idx + 1}</td>
                        <td className="p-2.5 font-bold dark:text-white">{r.classroom_title}</td>
                        <td className="p-2.5 text-slate-600 dark:text-slate-300">{r.subject_name}</td>
                        <td className="p-2.5 text-center font-semibold dark:text-slate-200">{r.students_count}</td>
                        <td className="p-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">{r.n5}</td>
                        <td className="p-2.5 text-center font-bold text-sky-600 dark:text-sky-400">{r.n4}</td>
                        <td className="p-2.5 text-center font-bold text-amber-600 dark:text-amber-400">{r.n3}</td>
                        <td className="p-2.5 text-center font-bold text-rose-600 dark:text-rose-400">{r.n2}</td>
                        <td className="p-2.5 text-center text-slate-500 dark:text-slate-400">{r.n_ns}</td>
                        <td className="p-2.5 text-center text-slate-500 dark:text-slate-400">{r.n_osv}</td>
                        <td className="p-2.5 text-center font-extrabold text-emerald-700 dark:text-emerald-300">{r.quality_pct}%</td>
                        <td className="p-2.5 text-center font-extrabold text-sky-700 dark:text-sky-300">{r.passing_pct}%</td>
                        <td className="p-2.5 text-center font-extrabold text-indigo-700 dark:text-indigo-300">{r.sou_pct}%</td>
                        <td className="p-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.source === 'quarter' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'}`}>
                            {r.source === 'quarter' ? kt('col_quarter') : kt('col_forecast')}
                          </span>
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-extrabold dark:text-white">
                      <td className="p-2.5" colSpan={3}>{kt('totals')}</td>
                      <td className="p-2.5 text-center">{ach.totals.students}</td>
                      <td className="p-2.5 text-center text-emerald-600 dark:text-emerald-400">{ach.totals.n5}</td>
                      <td className="p-2.5 text-center text-sky-600 dark:text-sky-400">{ach.totals.n4}</td>
                      <td className="p-2.5 text-center text-amber-600 dark:text-amber-400">{ach.totals.n3}</td>
                      <td className="p-2.5 text-center text-rose-600 dark:text-rose-400">{ach.totals.n2}</td>
                      <td className="p-2.5 text-center">{ach.totals.n_ns}</td>
                      <td className="p-2.5 text-center">{ach.totals.n_osv}</td>
                      <td className="p-2.5 text-center text-emerald-700 dark:text-emerald-300">{ach.totals.quality_pct}%</td>
                      <td className="p-2.5 text-center text-sky-700 dark:text-sky-300">{ach.totals.passing_pct}%</td>
                      <td className="p-2.5 text-center text-indigo-700 dark:text-indigo-300">{ach.totals.sou_pct}%</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                {ach.rows.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-bold text-sm dark:text-white flex items-center gap-1.5"><BarChart3 size={15} className="text-indigo-600" /> {kt('classroom')} (%)</h4>
                      <div className="flex items-center gap-3 text-[11px] font-semibold">
                        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="w-2.5 h-2.5 rounded bg-emerald-500" /> {kt('quality_pct')}</span>
                        <span className="flex items-center gap-1 text-sky-600 dark:text-sky-400"><span className="w-2.5 h-2.5 rounded bg-sky-500" /> {kt('passing_pct')}</span>
                        <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400"><span className="w-2.5 h-2.5 rounded bg-indigo-500" /> {kt('sou_pct')}</span>
                      </div>
                    </div>
                    <div className="space-y-3">
                      {ach.rows.map((r: any) => (
                        <div key={r.classroom_id} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold dark:text-white truncate">{r.classroom_title}</span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                              <b>{r.quality_pct}%</b> · <b>{r.passing_pct}%</b> · <b>{r.sou_pct}%</b>
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${Math.min(100, r.quality_pct)}%` }} /></div>
                            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-sky-500 rounded-full transition-all" style={{ width: `${Math.min(100, r.passing_pct)}%` }} /></div>
                            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${Math.min(100, r.sou_pct)}%` }} /></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
                  <h4 className="font-bold text-sm dark:text-white flex items-center gap-1.5"><TrendingUp size={15} className="text-emerald-600" /> {kt('quarter')} (I → IV)</h4>
                  <div className="grid grid-cols-4 gap-2 pt-2">
                    {trends.map((tr: any) => (
                      <div key={tr.quarter} className={`p-3 rounded-xl border text-center space-y-1.5 ${tr.quarter === quarter ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700' : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'}`}>
                        <div className="text-xs font-extrabold dark:text-white">{['I', 'II', 'III', 'IV'][tr.quarter - 1]} {kt('q_short')}</div>
                        <div className="h-24 flex items-end justify-center gap-1.5">
                          <div className="w-3.5 rounded-t bg-emerald-500 transition-all" style={{ height: `${Math.max(4, tr.quality_pct)}%` }} title={`${kt('quality_pct')}: ${tr.quality_pct}%`} />
                          <div className="w-3.5 rounded-t bg-sky-500 transition-all" style={{ height: `${Math.max(4, tr.passing_pct)}%` }} title={`${kt('passing_pct')}: ${tr.passing_pct}%`} />
                          <div className="w-3.5 rounded-t bg-indigo-500 transition-all" style={{ height: `${Math.max(4, tr.sou_pct)}%` }} title={`${kt('sou_pct')}: ${tr.sou_pct}%`} />
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                          <b>{tr.quality_pct}%</b><br />СОУ: <b>{tr.sou_pct}%</b>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    МОиН КР: <b>% качества</b> = (n₅ + n₄)/N; <b>% успев.</b> = (n₅ + n₄ + n₃)/N; <b>% СОУ</b> = (100·n₅ + 64·n₄ + 36·n₃ + 16·n₂ + 7·n_НС)/N.
                  </p>
                </div>
              </div>
            </div>
          )}

          {subTab === 'grading' && gp && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b dark:border-slate-700">
                    <th className="p-3 text-left">{kt('classroom')}</th>
                    <th className="p-3 text-left">{kt('subject')}</th>
                    <th className="p-3 text-left">Учитель</th>
                    <th className="p-3 text-center">Ожидалось</th>
                    <th className="p-3 text-center">Выставлено</th>
                    <th className="p-3 text-left min-w-[180px]">{kt('grading_pct')}</th>
                  </tr>
                </thead>
                <tbody>
                  {gp.rows.map((r: any) => (
                    <tr key={r.classroom_id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="p-3 font-bold dark:text-white">{r.classroom_title}</td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">{r.subject_name}</td>
                      <td className="p-3 text-slate-500 dark:text-slate-400">{r.teacher_name}</td>
                      <td className="p-3 text-center font-semibold dark:text-slate-200">{r.expected}</td>
                      <td className="p-3 text-center font-bold text-indigo-600 dark:text-indigo-400">{r.submitted}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div className={`h-full rounded-full ${r.completion_pct >= 100 ? 'bg-emerald-500' : r.completion_pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${Math.min(100, r.completion_pct)}%` }} />
                          </div>
                          <span className="font-extrabold w-12 text-right dark:text-white">{r.completion_pct}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-extrabold dark:text-white">
                    <td className="p-3" colSpan={3}>{kt('totals')}</td>
                    <td className="p-3 text-center">{gp.totals.expected}</td>
                    <td className="p-3 text-center">{gp.totals.submitted}</td>
                    <td className="p-3">{gp.totals.completion_pct}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {subTab === 'attendance' && att && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b dark:border-slate-700">
                    <th className="p-3 text-left">{kt('classroom')}</th>
                    <th className="p-3 text-center">{kt('students_short')}</th>
                    <th className="p-3 text-center">{kt('lessons_cnt')}</th>
                    <th className="p-3 text-center text-rose-600 dark:text-rose-400">{kt('att_absent')}</th>
                    <th className="p-3 text-center text-amber-600 dark:text-amber-400">{kt('att_late')}</th>
                    <th className="p-3 text-center text-cyan-600 dark:text-cyan-400">{kt('att_sick')} / {kt('att_excused')}</th>
                    <th className="p-3 text-left min-w-[180px]">{kt('attendance_rep')} (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {att.rows.map((r: any) => (
                    <tr key={r.classroom_id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="p-3 font-bold dark:text-white">{r.classroom_title}</td>
                      <td className="p-3 text-center dark:text-slate-200">{r.students_count}</td>
                      <td className="p-3 text-center dark:text-slate-300">{r.lessons_count}</td>
                      <td className="p-3 text-center font-bold text-rose-600 dark:text-rose-400">{r.absent}</td>
                      <td className="p-3 text-center font-bold text-amber-600 dark:text-amber-400">{r.late}</td>
                      <td className="p-3 text-center font-bold text-cyan-600 dark:text-cyan-400">{r.sick_excused}</td>
                      <td className="p-3">
                        {r.attendance_pct != null ? (
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className={`h-full rounded-full ${r.attendance_pct >= 90 ? 'bg-emerald-500' : r.attendance_pct >= 75 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${Math.min(100, r.attendance_pct)}%` }} />
                            </div>
                            <span className="font-extrabold w-12 text-right dark:text-white">{r.attendance_pct}%</span>
                          </div>
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-extrabold dark:text-white">
                    <td className="p-3" colSpan={3}>{kt('totals')}</td>
                    <td className="p-3 text-center text-rose-600 dark:text-rose-400">{att.totals.absent}</td>
                    <td className="p-3 text-center text-amber-600 dark:text-amber-400">{att.totals.late}</td>
                    <td className="p-3 text-center text-cyan-600 dark:text-cyan-400">{att.totals.sick_excused}</td>
                    <td className="p-3">{att.totals.attendance_pct != null ? `${att.totals.attendance_pct}%` : '—'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
