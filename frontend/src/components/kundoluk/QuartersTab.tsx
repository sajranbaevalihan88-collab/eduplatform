import { useCallback, useEffect, useRef, useState } from 'react'
import client from '../../api/client'
import { toast } from '../../context/UIContext'
import { AlertTriangle, Award, CheckCircle2, ChevronDown, Download, Printer, SlidersHorizontal, Sparkles } from 'lucide-react'
import { downloadKundolukCsv, extractApiError, gradePillClass, isCanceledErr, useKT, workTypeLabel } from './i18n'

type Props = {
  classroomId: number
  academicYear: string
  defaultQuarter: number
  onQuarterChange?: (q: number) => void
  onMutate?: () => void
}

const PERIODS = [
  { key: 'q1', tKey: 'q1', qNum: 1 },
  { key: 'q2', tKey: 'q2', qNum: 2 },
  { key: 'q3', tKey: 'q3', qNum: 3 },
  { key: 'q4', tKey: 'q4', qNum: 4 },
  { key: 'annual', tKey: 'annual', qNum: null },
  { key: 'transfer_exam', tKey: 'transfer_exam', qNum: null },
  { key: 'state_exam', tKey: 'state_exam', qNum: null },
  { key: 'final', tKey: 'final', qNum: null },
] as const

export default function QuartersTab({ classroomId, academicYear, defaultQuarter, onQuarterChange, onMutate }: Props) {
  const { kt, lang } = useKT()
  const [period, setPeriod] = useState<string>(`q${defaultQuarter}`)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyAuto, setBusyAuto] = useState(false)
  const [savingStu, setSavingStu] = useState<Record<number, boolean>>({})
  const [vacantMode, setVacantMode] = useState(false)
  const [forceLow, setForceLow] = useState(false)
  const [advOpen, setAdvOpen] = useState(false)

  const reqIdRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const prevDefaultQ = useRef(defaultQuarter)

  // Синхронизируем period при явном переключении четверти в шапке
  useEffect(() => {
    if (prevDefaultQ.current !== defaultQuarter) {
      prevDefaultQ.current = defaultQuarter
      setPeriod(`q${defaultQuarter}`)
    }
  }, [defaultQuarter])

  const load = useCallback(async (silent = false) => {
    if (!classroomId) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const myReq = ++reqIdRef.current
    if (!silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const r = await client.get('/kundoluk/quarter_grades/', {
        params: { classroom: classroomId, academic_year: academicYear, period },
        signal: ctrl.signal,
      })
      if (myReq !== reqIdRef.current) return
      setData(r.data)
      setError(null)
    } catch (e: any) {
      if (isCanceledErr(e) || myReq !== reqIdRef.current) return
      const msg = extractApiError(e, kt('load_error'))
      setError(msg)
      if (!silent) toast(msg, 'error')
    } finally {
      if (myReq === reqIdRef.current && !silent) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, academicYear, period])

  useEffect(() => {
    setData(null)
    load()
    return () => { abortRef.current?.abort() }
  }, [load])

  const selectPeriod = (p: typeof PERIODS[number]) => {
    setPeriod(p.key)
    if (p.qNum && onQuarterChange) {
      prevDefaultQ.current = p.qNum
      onQuarterChange(p.qNum)
    }
  }

  const saveGrade = async (row: any, rawVal: string) => {
    if (savingStu[row.student_id]) return
    const isSpecial = ['osv', 'ns', 'no'].includes(rawVal)
    const grade = !isSpecial && rawVal ? Number(rawVal) : null
    const special_code = isSpecial ? rawVal : ''
    setSavingStu(prev => ({ ...prev, [row.student_id]: true }))
    try {
      await client.post('/kundoluk/quarter_grade_save/', {
        classroom: classroomId,
        academic_year: academicYear,
        period,
        student: row.student_id,
        grade,
        special_code,
        weighted_avg: row.stats?.weighted_avg ?? null,
        grades_count: row.stats?.grades_count ?? 0,
        is_vacant_override: vacantMode,
      })
      await load(true)
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка сохранения оценки'), 'error')
    } finally {
      setSavingStu(prev => {
        const next = { ...prev }
        delete next[row.student_id]
        return next
      })
    }
  }

  const autoFillAll = async () => {
    if (busyAuto) return
    setBusyAuto(true)
    try {
      const r = await client.post('/kundoluk/quarter_auto_fill/', {
        classroom: classroomId,
        academic_year: academicYear,
        period,
        force: forceLow,
        is_vacant_override: vacantMode,
      })
      toast(
        `Выставлено по формуле: ${r.data.applied}${r.data.skipped_low_grades ? ` (пропущено с <${r.data.min_grades_required} оц.: ${r.data.skipped_low_grades})` : ''}`,
        'success',
      )
      await load(true)
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка автовыставления'), 'error')
    } finally {
      setBusyAuto(false)
    }
  }

  const isQuarter = ['q1', 'q2', 'q3', 'q4'].includes(period)
  const isOwner = !!data?.is_owner
  const minReq = data?.min_grades_required || 3

  return (
    <div className="space-y-4">
      {/* Переключатель периодов */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {PERIODS.map(p => (
            <button
              key={p.key}
              type="button"
              onClick={() => selectPeriod(p)}
              className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border transition ${period === p.key ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'}`}
            >
              {kt(p.tKey)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadKundolukCsv({ type: 'quarter', classroom: classroomId, academic_year: academicYear, period }, `quarter-${classroomId}-${period}.csv`, kt('export_error'))}
            className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1 hover:border-emerald-400"
          >
            <Download size={13} /> {kt('export_excel')}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1"
          >
            <Printer size={13} /> {kt('print')}
          </button>
        </div>
      </div>

      {/* Информационный баннер правила МОиН КР + кнопки автовыставления */}
      <div className="print:hidden bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs">
          <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold text-amber-900 dark:text-amber-200">
              {isQuarter
                ? `${kt('need_min_3')} (≥4.50 → 5, ≥3.50 → 4, ≥2.50 → 3).`
                : 'Годовая и итоговая (аттестат) оценки рассчитываются по четвертным и экзаменационным оценкам.'}
            </div>
            {data?.quarter_info?.grading_open_from && (
              <div className="text-amber-800 dark:text-amber-300/90">
                Окно выставления: <b>{data.quarter_info.grading_open_from}</b> — <b>{data.quarter_info.grading_open_until}</b>
                {data.class_avg != null && <span className="ml-3">Ср. балл класса: <b>{data.class_avg.toFixed(2)}</b></span>}
              </div>
            )}
          </div>
        </div>

        {isOwner && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={advOpen}
              onClick={() => setAdvOpen(v => !v)}
              className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition ${(advOpen || vacantMode || forceLow) ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'}`}
            >
              <SlidersHorizontal size={13} /> Доп. настройки {(vacantMode || forceLow) ? '•' : ''} <ChevronDown size={12} />
            </button>
            <button
              type="button"
              onClick={autoFillAll}
              disabled={busyAuto}
              className="px-4 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Sparkles size={14} /> {busyAuto ? '…' : kt('auto_fill_q')}
            </button>
          </div>
        )}
      </div>

      {/* Дополнительные параметры автовыставления (понятно и без перегрузки) */}
      {isOwner && advOpen && (
        <div className="print:hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 grid sm:grid-cols-2 gap-3 text-xs shadow-sm">
          {isQuarter && (
            <label className="flex items-start gap-2.5 cursor-pointer p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60">
              <input type="checkbox" className="mt-0.5" checked={forceLow} onChange={e => setForceLow(e.target.checked)} />
              <span>
                <b className="block text-slate-800 dark:text-white">{kt('force_low')}</b>
                <span className="text-slate-500 dark:text-slate-400">Разрешить автовыставление даже тем, у кого пока меньше {minReq} оценок.</span>
              </span>
            </label>
          )}
          <label className="flex items-start gap-2.5 cursor-pointer p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60">
            <input type="checkbox" className="mt-0.5" checked={vacantMode} onChange={e => setVacantMode(e.target.checked)} />
            <span>
              <b className="block text-slate-800 dark:text-white">{kt('vacant_mode')}</b>
              <span className="text-slate-500 dark:text-slate-400">Помечает оценки как выставленные при замещении отсутствующего учителя.</span>
            </span>
          </label>
        </div>
      )}

      {/* Таблица весового расчёта и выставления оценок */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading && !data ? (
          <div className="p-8"><div className="skeleton h-40 rounded-xl" /></div>
        ) : error && !data ? (
          <div className="p-10 text-center space-y-3">
            <div className="text-sm text-rose-600 dark:text-rose-400">{error}</div>
            <button type="button" onClick={() => load()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
          </div>
        ) : !(data?.rows?.length) ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">В классе пока нет учеников.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b dark:border-slate-700">
                  <th className="p-2.5 text-center w-9">№</th>
                  <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 p-2.5 text-left min-w-[155px] sm:min-w-[180px] border-r border-slate-200/80 dark:border-slate-700">{kt('col_student')}</th>
                  {isQuarter ? (
                    <>
                      <th className="p-2.5 text-left min-w-[220px]">{kt('work_type_label')}</th>
                      <th className="p-2.5 text-center">{kt('col_count')}</th>
                      <th className="p-2.5 text-center" title="Сумма (оценка × вес) и общий вес работ">{kt('weighted_sum_col')}</th>
                    </>
                  ) : (
                    <>
                      <th className="p-2.5 text-center">I {kt('q_short')}</th>
                      <th className="p-2.5 text-center">II {kt('q_short')}</th>
                      <th className="p-2.5 text-center">III {kt('q_short')}</th>
                      <th className="p-2.5 text-center">IV {kt('q_short')}</th>
                      <th className="p-2.5 text-center">{kt('annual')}</th>
                      <th className="p-2.5 text-center">{kt('state_exam')}</th>
                    </>
                  )}
                  <th className="p-2.5 text-center" title="Средний балл с учётом веса работ (контрольная = 2×, урок = 1×)">{kt('col_avg')}</th>
                  <th className="p-2.5 text-center" title="Рекомендуемая оценка — кликните по цифре, чтобы выставить её">{kt('col_forecast')}</th>
                  <th className="p-2.5 text-center min-w-[195px] bg-indigo-50/70 dark:bg-indigo-950/40">{kt('col_quarter')}</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row: any, idx: number) => {
                  const st = row.stats || {}
                  const sv = row.saved || {}
                  const curVal = sv.grade != null ? String(sv.grade) : (sv.special_code || '')
                  const low = isQuarter && !st.meets_min_grades
                  const typeEntries = Object.entries(st.by_type || {}) as Array<[string, any]>
                  const rowBusy = !!savingStu[row.student_id]
                  return (
                    <tr key={row.student_id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="p-2.5 text-center text-slate-500 dark:text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 p-2.5 font-semibold text-slate-800 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                        <div>{row.full_name}</div>
                        {sv.is_vacant_override && <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 font-bold">Вакант</span>}
                      </td>
                      {isQuarter ? (
                        <>
                          <td className="p-2.5">
                            {typeEntries.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {typeEntries.map(([wt, rec]) => (
                                  <span key={wt} className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                                    {workTypeLabel(wt, lang)}: <b>{rec.count}</b> ({rec.avg})
                                  </span>
                                ))}
                              </div>
                            ) : <span className="text-slate-500 dark:text-slate-400">—</span>}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold ${low ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'}`}>
                              {st.grades_count || 0}
                              {low ? <AlertTriangle size={11} /> : <CheckCircle2 size={11} />}
                            </span>
                          </td>
                          <td className="p-2.5 text-center text-slate-600 dark:text-slate-300 font-mono">
                            {st.weight_total > 0 ? `${st.weighted_sum} / ${st.weight_total}` : '—'}
                          </td>
                        </>
                      ) : (
                        <>
                          {(['q1', 'q2', 'q3', 'q4', 'annual'] as const).map(pk => {
                            const v = row.periods?.[pk]
                            return (
                              <td key={pk} className="p-2 text-center">
                                {v ? <span className={`inline-block px-2 py-0.5 rounded-lg border font-bold ${gradePillClass(v)}`}>{String(v).toUpperCase()}</span> : <span className="text-slate-400">—</span>}
                              </td>
                            )
                          })}
                          <td className="p-2 text-center">
                            {(() => {
                              const ev = row.periods?.state_exam || row.periods?.transfer_exam
                              return ev ? <span className={`inline-block px-2 py-0.5 rounded-lg border font-bold ${gradePillClass(ev)}`}>{String(ev).toUpperCase()}</span> : <span className="text-slate-400">—</span>
                            })()}
                          </td>
                        </>
                      )}
                      <td className="p-2.5 text-center font-extrabold text-slate-800 dark:text-white tabular-nums">
                        {st.weighted_avg != null ? st.weighted_avg.toFixed(2) : '—'}
                      </td>
                      <td className="p-2.5 text-center">
                        {st.suggested_grade ? (
                          isOwner ? (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => saveGrade(row, String(st.suggested_grade))}
                              title="Нажмите, чтобы выставить прогнозную оценку"
                              className={`inline-block px-2.5 py-0.5 rounded-lg border font-extrabold transition hover:scale-105 hover:ring-2 hover:ring-indigo-400 cursor-pointer ${gradePillClass(st.suggested_grade)}`}
                            >
                              {st.suggested_grade}
                            </button>
                          ) : (
                            <span className={`inline-block px-2.5 py-0.5 rounded-lg border font-extrabold ${gradePillClass(st.suggested_grade)}`}>{st.suggested_grade}</span>
                          )
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="p-2 text-center bg-indigo-50/40 dark:bg-indigo-950/20">
                        {isOwner ? (
                          <div className={`flex items-center justify-center gap-1 flex-wrap ${rowBusy ? 'opacity-60' : ''}`}>
                            {['5', '4', '3', '2'].map(v => (
                              <button
                                key={v}
                                type="button"
                                disabled={rowBusy}
                                aria-label={`${row.full_name}: ${v}`}
                                aria-pressed={curVal === v}
                                onClick={() => saveGrade(row, curVal === v ? '' : v)}
                                className={`w-9 h-9 sm:w-8 sm:h-8 rounded-lg font-extrabold text-xs border transition ${curVal === v ? `${gradePillClass(v)} ring-2 ring-indigo-600 scale-105` : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:border-indigo-400'}`}
                              >
                                {v}
                              </button>
                            ))}
                            <select
                              aria-label={`${row.full_name}: спецстатус`}
                              disabled={rowBusy}
                              value={['osv', 'ns', 'no'].includes(curVal) ? curVal : ''}
                              onChange={e => saveGrade(row, e.target.value)}
                              className="px-2 h-9 sm:h-8 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold dark:text-slate-200"
                            >
                              <option value="">Статус…</option>
                              <option value="osv">Осв (освобождён)</option>
                              <option value="ns">Н/А (не аттестован)</option>
                              <option value="no">Н/О (не обучался)</option>
                            </select>
                          </div>
                        ) : (
                          curVal ? <span className={`inline-block px-2.5 py-1 rounded-lg border font-extrabold ${gradePillClass(curVal)}`}>{curVal.toUpperCase()}</span> : <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {period === 'final' && (
        <div className="print:hidden bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-3.5 text-xs text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
          <Award size={16} className="text-indigo-600 shrink-0" />
          <span>Итоговые аттестационные оценки автоматически попадают в <b>{kt('tabel')}</b> (раздел «{kt('tab_homeroom')}»).</span>
        </div>
      )}
    </div>
  )
}
