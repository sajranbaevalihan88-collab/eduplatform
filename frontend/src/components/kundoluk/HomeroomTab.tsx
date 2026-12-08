import { useCallback, useEffect, useRef, useState } from 'react'
import client from '../../api/client'
import { toast } from '../../context/UIContext'
import {
  Award, BookOpenCheck, Download, Eye, FileText, Plus, Printer, Save, Trash2, Users, X,
} from 'lucide-react'
import {
  attendanceBadgeClass, attendanceLabel, downloadKundolukCsv, extractApiError,
  formatShortDate, gradePillClass, isCanceledErr, useKT, workTypeLabel,
} from './i18n'

type Props = {
  classroomId: number
  academicYear: string
  quarter: number
  subjects: any[]
}

export default function HomeroomTab({ classroomId, academicYear, quarter, subjects }: Props) {
  const { kt, lang } = useKT()
  const [subTab, setSubTab] = useState<'tabel' | 'subgroups' | 'chars'>('tabel')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [sgOpen, setSgOpen] = useState(false)
  const [sgBusy, setSgBusy] = useState(false)
  const [sgEditId, setSgEditId] = useState<number | null>(null)
  const [sgName, setSgName] = useState('Подгруппа 1')
  const [sgSubject, setSgSubject] = useState('')
  const [sgStudents, setSgStudents] = useState<number[]>([])

  const [charDrafts, setCharDrafts] = useState<Record<number, string>>({})
  const [savingChar, setSavingChar] = useState<number | null>(null)

  const [stuModal, setStuModal] = useState<any>(null)
  const [stuModalTab, setStuModalTab] = useState<'marks' | 'attendance' | 'tabel'>('marks')
  const [stuLoading, setStuLoading] = useState(false)
  const stuAbortRef = useRef<AbortController | null>(null)
  const reqIdRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    if (!classroomId) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const myReq = ++reqIdRef.current
    setLoading(true)
    setError(null)
    try {
      const r = await client.get('/kundoluk/homeroom/', {
        params: { classroom: classroomId, academic_year: academicYear },
        signal: ctrl.signal,
      })
      if (myReq !== reqIdRef.current) return
      setData(r.data)
      setError(null)
      const drafts: Record<number, string> = {}
      ;(r.data?.students || []).forEach((s: any) => {
        drafts[s.student_id] = s.characterization?.text || ''
      })
      setCharDrafts(drafts)
    } catch (e: any) {
      if (isCanceledErr(e) || myReq !== reqIdRef.current) return
      const msg = extractApiError(e, kt('load_error'))
      setError(msg)
      toast(msg, 'error')
    } finally {
      if (myReq === reqIdRef.current) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, academicYear])

  useEffect(() => {
    setData(null)
    load()
    return () => {
      abortRef.current?.abort()
      stuAbortRef.current?.abort()
    }
  }, [load])

  const closeStudentModal = useCallback(() => {
    stuAbortRef.current?.abort()
    setStuLoading(false)
    setStuModal(null)
  }, [])

  useEffect(() => {
    if (!stuModal && !stuLoading) return
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') closeStudentModal() }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [stuModal, stuLoading, closeStudentModal])

  const openStudentModal = async (studentId: number) => {
    stuAbortRef.current?.abort()
    const ctrl = new AbortController()
    stuAbortRef.current = ctrl
    setStuLoading(true)
    setStuModal(null)
    setStuModalTab('marks')
    try {
      const r = await client.get('/kundoluk/student_diary/', {
        params: { student: studentId, academic_year: academicYear, quarter },
        signal: ctrl.signal,
      })
      if (!ctrl.signal.aborted) setStuModal(r.data)
    } catch (e: any) {
      if (!isCanceledErr(e)) toast(extractApiError(e, 'Не удалось открыть отчёт ученика'), 'error')
    } finally {
      if (!ctrl.signal.aborted) setStuLoading(false)
    }
  }

  const openSubgroupForm = (sg?: any) => {
    if (sg) {
      setSgEditId(sg.id)
      setSgName(sg.name)
      setSgSubject(sg.subject ? String(sg.subject) : '')
      setSgStudents(sg.student_ids || [])
    } else {
      setSgEditId(null)
      setSgName(`Подгруппа ${(data?.subgroups?.length || 0) + 1}`)
      setSgSubject('')
      setSgStudents([])
    }
    setSgOpen(true)
  }

  const saveSubgroup = async () => {
    if (!sgName.trim() || sgBusy) { if (!sgName.trim()) toast('Введите название подгруппы', 'error'); return }
    setSgBusy(true)
    try {
      await client.post('/kundoluk/subgroup_save/', {
        id: sgEditId || undefined,
        classroom: classroomId,
        name: sgName.trim(),
        subject: sgSubject || null,
        student_ids: sgStudents,
      })
      toast('Подгруппа сохранена', 'success')
      setSgOpen(false)
      await load()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка сохранения подгруппы'), 'error')
    } finally {
      setSgBusy(false)
    }
  }

  const deleteSubgroup = async (id: number) => {
    if (!confirm('Удалить подгруппу?')) return
    try {
      await client.post('/kundoluk/subgroup_delete/', { id })
      toast('Подгруппа удалена', 'info')
      await load()
    } catch (e: any) {
      toast(extractApiError(e, 'Не удалось удалить подгруппу'), 'error')
    }
  }

  const saveChar = async (studentId: number) => {
    const txt = (charDrafts[studentId] || '').trim()
    if (!txt) { toast('Введите текст характеристики', 'error'); return }
    setSavingChar(studentId)
    try {
      await client.post('/kundoluk/characterization_save/', {
        classroom: classroomId,
        academic_year: academicYear,
        student: studentId,
        text: txt,
      })
      toast('Характеристика сохранена', 'success')
      await load()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка сохранения'), 'error')
    } finally {
      setSavingChar(null)
    }
  }

  const students = data?.students || []
  const subjList = data?.subjects || []

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 gap-1">
          <button type="button" onClick={() => setSubTab('tabel')} className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 ${subTab === 'tabel' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <BookOpenCheck size={14} /> {kt('tabel')}
          </button>
          <button type="button" onClick={() => setSubTab('subgroups')} className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 ${subTab === 'subgroups' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <Users size={14} /> {kt('subgroups')} ({data?.subgroups?.length || 0})
          </button>
          <button type="button" onClick={() => setSubTab('chars')} className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 ${subTab === 'chars' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <FileText size={14} /> {kt('characterizations')}
          </button>
        </div>

        {subTab === 'tabel' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadKundolukCsv({ type: 'tabel', classroom: classroomId, academic_year: academicYear, quarter }, `tabel-${classroomId}-${academicYear}.csv`, kt('export_error'))}
              className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1 hover:border-emerald-400"
            >
              <Download size={13} /> {kt('export_excel')}
            </button>
            <button type="button" onClick={() => window.print()} className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1">
              <Printer size={13} /> {kt('print')}
            </button>
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="skeleton h-44 rounded-2xl" />
      ) : error && !data ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-10 text-center space-y-3">
          <div className="text-sm text-rose-600 dark:text-rose-400">{error}</div>
          <button type="button" onClick={load} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
        </div>
      ) : (
        <>
          {subTab === 'tabel' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
              {students.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">В классе пока нет учеников.</div>
              ) : (
                <table className="w-full text-xs border-collapse min-w-[660px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b dark:border-slate-700">
                      <th className="p-2.5 text-center w-9">№</th>
                      <th className="p-2.5 text-left min-w-[185px]">{kt('col_student')}</th>
                      {subjList.map((su: any) => (
                        <th key={su.key} className="p-2.5 text-center max-w-[120px] truncate" title={su.name}>{su.name}</th>
                      ))}
                      <th className="p-2.5 text-center">{kt('col_avg')}</th>
                      <th className="p-2.5 text-center">Статус</th>
                      <th className="print:hidden p-2.5 text-center">{kt('open_btn')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s: any, idx: number) => (
                      <tr key={s.student_id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 text-center text-slate-500 dark:text-slate-400">{idx + 1}</td>
                        <td className="p-2.5 font-bold text-slate-800 dark:text-white">{s.full_name}</td>
                        {subjList.map((su: any) => {
                          const pm = s.grades?.[su.key] || {}
                          // Показываем выбранную четверть в приоритете, иначе итоговую/годовую
                          const val = pm[`q${quarter}`] || pm.final || pm.annual || pm.q4 || pm.q3 || pm.q2 || pm.q1 || ''
                          return (
                            <td key={su.key} className="p-2 text-center">
                              {val ? <span className={`inline-block px-2 py-0.5 rounded-lg border font-extrabold ${gradePillClass(val)}`}>{String(val).toUpperCase()}</span> : <span className="text-slate-400">—</span>}
                            </td>
                          )
                        })}
                        <td className="p-2.5 text-center font-extrabold dark:text-white">{s.avg != null ? s.avg.toFixed(2) : '—'}</td>
                        <td className="p-2.5 text-center">
                          {s.honors === 'gold' && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-bold"><Award size={11} /> Отличник</span>}
                          {s.honors === 'good' && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300 text-[10px] font-bold">Ударник</span>}
                          {s.honors === 'risk' && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 text-[10px] font-bold">Риск «2»</span>}
                          {!s.honors && <span className="text-slate-400">—</span>}
                        </td>
                        <td className="print:hidden p-2 text-center">
                          <button
                            type="button"
                            onClick={() => openStudentModal(s.student_id)}
                            className="px-3 py-1.5 min-h-[36px] rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 font-bold text-[11px] inline-flex items-center gap-1"
                          >
                            <Eye size={12} /> {kt('open_btn')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {subTab === 'subgroups' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">Деление класса на подгруппы (информатика, иностранный, русский/кыргызский) — выбор подгруппы доступен прямо в журнале.</p>
                <button type="button" onClick={() => openSubgroupForm()} className="px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 shrink-0">
                  <Plus size={14} /> Создать подгруппу
                </button>
              </div>

              {sgOpen && (
                <div className="bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-sm dark:text-white">{sgEditId ? 'Редактировать подгруппу' : 'Новая подгруппа'}</div>
                    <button type="button" onClick={() => setSgOpen(false)} aria-label={kt('close')} className="p-1.5 rounded-lg text-slate-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/40"><X size={16} /></button>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <input aria-label="Название подгруппы" value={sgName} onChange={e => setSgName(e.target.value)} placeholder="Название (например, Подгруппа 1)"
                      className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white" />
                    <select aria-label={kt('subject')} value={sgSubject} onChange={e => setSgSubject(e.target.value)}
                      className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white">
                      <option value="">{kt('none_opt')}</option>
                      {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.icon} {s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">{kt('col_student')} ({sgStudents.length}):</div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-52 overflow-auto p-1">
                      {students.map((s: any) => {
                        const checked = sgStudents.includes(s.student_id)
                        return (
                          <label key={s.student_id} className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${checked ? 'bg-indigo-100/70 dark:bg-indigo-900/40 border-indigo-400 font-bold dark:text-white' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 dark:text-slate-300'}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => setSgStudents(prev => checked ? prev.filter(x => x !== s.student_id) : [...prev, s.student_id])}
                            />
                            <span className="truncate">{s.full_name}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={saveSubgroup} disabled={sgBusy} className="px-4 py-2 min-h-[38px] rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">{sgBusy ? '…' : kt('save')}</button>
                    <button type="button" onClick={() => setSgOpen(false)} className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-800 border dark:border-slate-700 text-xs dark:text-slate-200">{kt('cancel')}</button>
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                {(data?.subgroups || []).map((sg: any) => (
                  <div key={sg.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm dark:text-white">{sg.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{sg.subject_name || kt('subject')} · {sg.students_info?.length || 0} {kt('students_short')}</div>
                      </div>
                      <div className="flex gap-1">
                        <button type="button" onClick={() => openSubgroupForm(sg)} className="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold dark:text-slate-200">Изменить</button>
                        <button type="button" onClick={() => deleteSubgroup(sg.id)} aria-label={kt('delete')} className="p-2 min-w-[36px] min-h-[36px] rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center"><Trash2 size={14} /></button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(sg.students_info || []).map((st: any) => (
                        <span key={st.id} className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                          {st.full_name}
                        </span>
                      ))}
                      {!(sg.students_info?.length) && <span className="text-xs text-slate-400">Ученики не выбраны</span>}
                    </div>
                  </div>
                ))}
                {!(data?.subgroups?.length) && !sgOpen && (
                  <div className="sm:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-400">
                    Подгрупп пока нет.
                  </div>
                )}
              </div>
            </div>
          )}

          {subTab === 'chars' && (
            <div className="space-y-3">
              {students.map((s: any) => (
                <div key={s.student_id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm dark:text-white">{s.full_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {academicYear}{s.characterization?.updated_at ? ` · ${formatShortDate(s.characterization.updated_at)}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveChar(s.student_id)}
                      disabled={savingChar === s.student_id}
                      className="px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                    >
                      <Save size={13} /> {savingChar === s.student_id ? '…' : kt('save')}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    aria-label={`${kt('characterizations')}: ${s.full_name}`}
                    value={charDrafts[s.student_id] ?? ''}
                    onChange={e => setCharDrafts(d => ({ ...d, [s.student_id]: e.target.value }))}
                    placeholder="Учебная характеристика (Мүнөздөмө): сильные стороны, активность, рекомендации…"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                  />
                </div>
              ))}
              {students.length === 0 && <div className="text-center text-sm text-slate-400 py-8">В классе пока нет учеников.</div>}
            </div>
          )}
        </>
      )}

      {/* Модалка детального отчёта ученика (закрывается по Escape и даже во время загрузки) */}
      {(stuModal || stuLoading) && (
        <div role="dialog" aria-modal="true" aria-label={stuModal?.student?.full_name || kt('col_student')} className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4" onClick={closeStudentModal}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base dark:text-white">{stuModal?.student?.full_name || 'Загрузка…'}</h3>
                <div className="text-xs text-slate-400">{academicYear} · {quarter} {kt('q_short')}</div>
              </div>
              <button type="button" onClick={closeStudentModal} aria-label={kt('close')} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"><X size={18} /></button>
            </div>
            {stuLoading ? (
              <div className="p-8"><div className="skeleton h-40 rounded-xl" /></div>
            ) : stuModal && (
              <div className="p-4 overflow-auto space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setStuModalTab('marks')} className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold ${stuModalTab === 'marks' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 dark:text-slate-300'}`}>{kt('diary_marks')} ({stuModal.daily_marks?.kpi?.total_marks ?? 0})</button>
                  <button type="button" onClick={() => setStuModalTab('attendance')} className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold ${stuModalTab === 'attendance' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 dark:text-slate-300'}`}>{kt('diary_attendance')} ({stuModal.attendance?.kpi?.total_missed ?? 0})</button>
                  <button type="button" onClick={() => setStuModalTab('tabel')} className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold ${stuModalTab === 'tabel' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 dark:text-slate-300'}`}>{kt('diary_tabel')}</button>
                </div>

                {stuModalTab === 'marks' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 text-center">
                        <div className="text-xl font-extrabold text-indigo-700 dark:text-indigo-300">{stuModal.daily_marks?.kpi?.total_marks ?? 0}</div>
                        <div className="text-[11px] text-slate-500">Всего оценок</div>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 text-center">
                        <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{stuModal.daily_marks?.kpi?.avg_grade ?? '—'}</div>
                        <div className="text-[11px] text-slate-500">{kt('col_avg')}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-center">
                        <div className="text-xl font-extrabold dark:text-white">{stuModal.daily_marks?.kpi?.graded_days ?? 0}</div>
                        <div className="text-[11px] text-slate-500">Дней</div>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {(stuModal.daily_marks?.rows || []).map((m: any) => (
                        <div key={m.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border dark:border-slate-800 text-xs">
                          <div>
                            <div className="font-bold dark:text-white">{m.subject_name} <span className="font-normal text-slate-400">· {formatShortDate(m.date)} · {workTypeLabel(m.work_type, lang)}</span></div>
                            {(m.topic || m.comment) && <div className="text-[11px] text-slate-500">{m.topic}{m.comment ? ` — ${m.comment}` : ''}</div>}
                          </div>
                          <span className={`px-2.5 py-1 rounded-lg border font-extrabold ${gradePillClass(m.grade)}`}>
                            {m.grade2 ? `${m.grade}/${m.grade2}` : m.grade}
                          </span>
                        </div>
                      ))}
                      {!(stuModal.daily_marks?.rows?.length) && <div className="text-center text-slate-400 py-6 text-xs">Оценок пока нет</div>}
                    </div>
                  </div>
                )}

                {stuModalTab === 'attendance' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-center">
                        <div className="text-xl font-extrabold text-rose-700 dark:text-rose-300">{stuModal.attendance?.kpi?.total_missed ?? 0}</div>
                        <div className="text-[11px] text-slate-500">Пропущено</div>
                      </div>
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-center">
                        <div className="text-xl font-extrabold text-amber-700 dark:text-amber-300">{stuModal.attendance?.kpi?.late ?? 0}</div>
                        <div className="text-[11px] text-slate-500">{kt('att_late_full')}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-center">
                        <div className="text-xl font-extrabold dark:text-white">{stuModal.attendance?.kpi?.days_absent ?? 0}</div>
                        <div className="text-[11px] text-slate-500">Дней</div>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {(stuModal.attendance?.rows || []).map((a: any) => (
                        <div key={a.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border dark:border-slate-800 text-xs">
                          <div>
                            <div className="font-bold dark:text-white">{a.subject_name} <span className="font-normal text-slate-400">· {formatShortDate(a.date)} ({kt('lesson_short')}{a.lesson_num})</span></div>
                            {a.comment && <div className="text-[11px] text-slate-500">{a.comment}</div>}
                          </div>
                          <span className={`px-2 py-0.5 rounded-lg border font-bold ${attendanceBadgeClass(a.attendance)}`}>{attendanceLabel(a.attendance, lang)}</span>
                        </div>
                      ))}
                      {!(stuModal.attendance?.rows?.length) && <div className="text-center text-slate-400 py-6 text-xs">Пропусков и опозданий нет</div>}
                    </div>
                  </div>
                )}

                {stuModalTab === 'tabel' && (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                        <th className="p-2 text-left">{kt('subject')}</th><th className="p-2">{kt('col_avg')}</th><th className="p-2">I</th><th className="p-2">II</th><th className="p-2">III</th><th className="p-2">IV</th><th className="p-2">Год</th><th className="p-2">Итог</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(stuModal.tabel || []).map((t: any) => (
                        <tr key={t.classroom_id} className="border-t dark:border-slate-800">
                          <td className="p-2 font-bold dark:text-white">{t.subject_name}</td>
                          <td className="p-2 text-center font-semibold dark:text-slate-300">{t.current_avg ?? '—'}</td>
                          {(['q1', 'q2', 'q3', 'q4', 'annual', 'final'] as const).map(k => (
                            <td key={k} className="p-2 text-center">
                              {t[k] ? <span className={`px-1.5 py-0.5 rounded border font-bold ${gradePillClass(t[k])}`}>{String(t[k]).toUpperCase()}</span> : '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
