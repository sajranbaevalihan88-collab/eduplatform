import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../../api/client'
import { toast } from '../../context/UIContext'
import { Bell, BookMarked, ExternalLink, ListTree, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { extractApiError, formatShortDate, isCanceledErr, safeHttpUrl, useKT } from './i18n'

type Props = {
  classrooms: any[]
  subjects: any[]
  canEdit: boolean
  onMutate?: () => void
}

const NOTICE_STYLES: Record<string, string> = {
  info: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800',
  warning: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800',
  exam: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
  meeting: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-200 dark:border-indigo-800',
  holiday: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800',
}

export default function BopNoticesTab({ classrooms, subjects, canEdit, onMutate }: Props) {
  const { kt, lang } = useKT()
  const [subTab, setSubTab] = useState<'bop' | 'notices'>('bop')

  const [bop, setBop] = useState<any>(null)
  const [bopLoading, setBopLoading] = useState(true)
  const [bopErr, setBopErr] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [gradeF, setGradeF] = useState('')
  const [langF, setLangF] = useState('')
  const [only12, setOnly12] = useState(false)
  const [tbOpen, setTbOpen] = useState(false)
  const [tbBusy, setTbBusy] = useState(false)
  const [seedBusy, setSeedBusy] = useState(false)
  const [tbForm, setTbForm] = useState({
    title: '', subject: '', subject_name: '', grade: '8', language: 'ru',
    author: '', publisher: '', year: '2025', url: '', is_12_year: true,
    edu_domain_ru: '', edu_domain_kg: '',
  })

  const [notices, setNotices] = useState<any[]>([])
  const [noticesLoading, setNoticesLoading] = useState(true)
  const [nOpen, setNOpen] = useState(false)
  const [nBusy, setNBusy] = useState(false)
  const [nForm, setNForm] = useState({ title: '', body: '', notice_type: 'info', target_scope: 'all', classroom: '', valid_until: '' })

  // Debounce поиска по учебникам (250 мс)
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(q.trim()), 250)
    return () => window.clearTimeout(t)
  }, [q])

  const loadBop = useCallback((signal?: AbortSignal) => {
    setBopLoading(true)
    setBopErr(null)
    client.get('/kundoluk/bop/', {
      params: { q: debouncedQ || undefined, grade: gradeF || undefined, language: langF || undefined, is_12_year: only12 ? '1' : undefined },
      signal,
    })
      .then(r => { setBop(r.data); setBopErr(null) })
      .catch(e => {
        if (isCanceledErr(e)) return
        setBopErr(extractApiError(e, kt('load_error')))
      })
      .finally(() => { if (!signal?.aborted) setBopLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, gradeF, langF, only12])

  const loadNotices = useCallback((signal?: AbortSignal) => {
    setNoticesLoading(true)
    client.get('/kundoluk/notices/', { signal })
      .then(r => setNotices(Array.isArray(r.data) ? r.data : []))
      .catch(e => { if (!isCanceledErr(e)) toast(extractApiError(e, kt('load_error')), 'error') })
      .finally(() => { if (!signal?.aborted) setNoticesLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    loadBop(ctrl.signal)
    return () => ctrl.abort()
  }, [loadBop])

  useEffect(() => {
    const ctrl = new AbortController()
    loadNotices(ctrl.signal)
    return () => ctrl.abort()
  }, [loadNotices])

  const seedBop = async () => {
    if (seedBusy) return
    setSeedBusy(true)
    try {
      const r = await client.post('/kundoluk/seed_bop/')
      toast(`Учебники КР загружены (+${r.data.created}, всего ${r.data.total})`, 'success')
      loadBop()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка загрузки учебников'), 'error')
    } finally {
      setSeedBusy(false)
    }
  }

  const saveTextbook = async () => {
    if (!tbForm.title.trim() || tbBusy) { if (!tbForm.title.trim()) toast('Введите название учебника', 'error'); return }
    if (tbForm.url.trim() && !safeHttpUrl(tbForm.url)) {
      toast('Ссылка должна начинаться с http:// или https://', 'error')
      return
    }
    setTbBusy(true)
    try {
      await client.post('/kundoluk/textbook_save/', {
        ...tbForm,
        url: tbForm.url.trim() ? safeHttpUrl(tbForm.url) : '',
        subject: tbForm.subject || null,
        year: tbForm.year ? Number(tbForm.year) : null,
      })
      toast('Учебник добавлен', 'success')
      setTbOpen(false)
      setTbForm({ title: '', subject: '', subject_name: '', grade: '8', language: 'ru', author: '', publisher: '', year: '2025', url: '', is_12_year: true, edu_domain_ru: '', edu_domain_kg: '' })
      loadBop()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка сохранения учебника'), 'error')
    } finally {
      setTbBusy(false)
    }
  }

  const delTextbook = async (id: number) => {
    if (!confirm('Удалить учебник?')) return
    try {
      await client.post('/kundoluk/textbook_delete/', { id })
      toast('Учебник удалён', 'info')
      loadBop()
    } catch (e: any) {
      toast(extractApiError(e, 'Не удалось удалить учебник'), 'error')
    }
  }

  const saveNotice = async () => {
    if (!nForm.title.trim() || nBusy) { if (!nForm.title.trim()) toast('Введите заголовок уведомления', 'error'); return }
    if (nForm.target_scope === 'classroom' && !nForm.classroom) {
      toast('Выберите класс для уведомления', 'error')
      return
    }
    setNBusy(true)
    try {
      await client.post('/kundoluk/notice_save/', {
        ...nForm,
        classroom: nForm.target_scope === 'classroom' ? Number(nForm.classroom) : null,
        valid_until: nForm.valid_until || null,
      })
      toast('Уведомление опубликовано', 'success')
      setNOpen(false)
      setNForm({ title: '', body: '', notice_type: 'info', target_scope: 'all', classroom: '', valid_until: '' })
      loadNotices()
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка публикации'), 'error')
    } finally {
      setNBusy(false)
    }
  }

  const delNotice = async (id: number) => {
    if (!confirm('Удалить уведомление?')) return
    try {
      await client.post('/kundoluk/notice_delete/', { id })
      toast('Уведомление удалено', 'info')
      loadNotices()
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Не удалось удалить уведомление'), 'error')
    }
  }

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 gap-1">
          <button type="button" onClick={() => setSubTab('bop')} className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 ${subTab === 'bop' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <BookMarked size={14} /> {kt('bop_catalog')}
          </button>
          <button type="button" onClick={() => setSubTab('notices')} className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 ${subTab === 'notices' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            <Bell size={14} /> {kt('notices')} ({notices.length})
          </button>
        </div>

        <Link to="/programs" className="px-3 py-2 min-h-[38px] rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-100">
          <ListTree size={14} /> Программы и КТП КР →
        </Link>
      </div>

      {subTab === 'bop' && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            {(bop?.decrees || []).map((d: any) => (
              <div key={d.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 shadow-sm">
                <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">{d.order}</div>
                <div className="font-bold text-sm dark:text-white leading-snug">
                  {lang === 'kg' ? d.title_kg : lang === 'en' ? (d.title_en || d.title_ru) : d.title_ru}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{d.scope}</div>
                <div className="text-[11px] text-slate-400 pt-1">{d.hours_note}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input aria-label="Поиск учебника" value={q} onChange={e => setQ(e.target.value)} placeholder="Поиск учебника, автора, предмета…"
                  className="w-full pl-8 pr-3 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white" />
              </div>
              <select aria-label={kt('classroom')} value={gradeF} onChange={e => setGradeF(e.target.value)} className="px-3 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white">
                <option value="">Все классы</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1)).map(g => <option key={g} value={g}>{g} кл.</option>)}
              </select>
              <select aria-label="Язык" value={langF} onChange={e => setLangF(e.target.value)} className="px-3 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white">
                <option value="">Все языки</option>
                <option value="kg">Кыргызча</option>
                <option value="ru">Русский</option>
                <option value="en">English</option>
              </select>
              <label className="text-xs font-semibold dark:text-slate-300 flex items-center gap-1.5 cursor-pointer px-2">
                <input type="checkbox" checked={only12} onChange={e => setOnly12(e.target.checked)} /> 12-летняя
              </label>
              {canEdit && (
                <div className="flex gap-1.5 sm:ml-auto">
                  <button type="button" onClick={seedBop} disabled={seedBusy} className="px-3 py-2 min-h-[38px] rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1 disabled:opacity-50">
                    <Sparkles size={13} /> {seedBusy ? '…' : kt('seed_bop')}
                  </button>
                  <button type="button" onClick={() => setTbOpen(v => !v)} className="px-3 py-2 min-h-[38px] rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1">
                    <Plus size={13} /> Добавить
                  </button>
                </div>
              )}
            </div>

            {canEdit && tbOpen && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs dark:text-white">Новый учебник</span>
                  <button type="button" onClick={() => setTbOpen(false)} aria-label={kt('close')} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"><X size={15} /></button>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <input aria-label="Название учебника" value={tbForm.title} onChange={e => setTbForm(f => ({ ...f, title: e.target.value }))} placeholder="Название учебника" className="px-3 py-2 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white" />
                  <select aria-label={kt('subject')} value={tbForm.subject} onChange={e => setTbForm(f => ({ ...f, subject: e.target.value }))} className="px-3 py-2 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white">
                    <option value="">{kt('subject')}</option>
                    {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input aria-label="Автор" value={tbForm.author} onChange={e => setTbForm(f => ({ ...f, author: e.target.value }))} placeholder="Автор(ы)" className="px-3 py-2 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white" />
                  <input aria-label={kt('classroom')} value={tbForm.grade} onChange={e => setTbForm(f => ({ ...f, grade: e.target.value }))} placeholder="Класс (напр. 8)" className="px-3 py-2 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white" />
                  <input aria-label="Издательство" value={tbForm.publisher} onChange={e => setTbForm(f => ({ ...f, publisher: e.target.value }))} placeholder="Издательство" className="px-3 py-2 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white" />
                  <input aria-label="Ссылка на PDF" type="url" value={tbForm.url} onChange={e => setTbForm(f => ({ ...f, url: e.target.value }))} placeholder="https://… (необяз.)" className="px-3 py-2 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white" />
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-xs dark:text-slate-300 flex items-center gap-1"><input type="checkbox" checked={tbForm.is_12_year} onChange={e => setTbForm(f => ({ ...f, is_12_year: e.target.checked }))} /> 12-летняя программа</label>
                  <button type="button" onClick={saveTextbook} disabled={tbBusy} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">{tbBusy ? '…' : kt('save')}</button>
                </div>
              </div>
            )}

            {bopLoading && !bop ? (
              <div className="skeleton h-32 rounded-xl" />
            ) : bopErr && !bop ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-xs text-rose-600 dark:text-rose-400">{bopErr}</div>
                <button type="button" onClick={() => loadBop()} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[680px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 border-b dark:border-slate-700">
                      <th className="p-2 text-left">{kt('classroom')}</th><th className="p-2 text-left">{kt('subject')}</th><th className="p-2 text-left">Учебник</th><th className="p-2 text-left">Автор</th><th className="p-2 text-center">Язык</th><th className="p-2 text-center">12 лет</th><th className="p-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {(bop?.textbooks || []).map((tb: any) => {
                      const safeUrl = safeHttpUrl(tb.url)
                      return (
                        <tr key={tb.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="p-2 font-bold dark:text-white">{tb.grade || '—'} кл.</td>
                          <td className="p-2">
                            <div className="font-semibold dark:text-slate-200">{tb.subject_display || '—'}</div>
                            {(tb.edu_domain_ru || tb.edu_domain_kg) && <div className="text-[10px] text-slate-400">{lang === 'kg' ? tb.edu_domain_kg : tb.edu_domain_ru}</div>}
                          </td>
                          <td className="p-2 font-semibold dark:text-white">
                            {safeUrl ? (
                              <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1">
                                {tb.title} <ExternalLink size={11} />
                              </a>
                            ) : tb.title}
                            {tb.publisher && <div className="text-[10px] text-slate-400">{tb.publisher}{tb.year ? `, ${tb.year}` : ''}</div>}
                          </td>
                          <td className="p-2 text-slate-600 dark:text-slate-300">{tb.author || '—'}</td>
                          <td className="p-2 text-center uppercase font-bold text-slate-500">{tb.language}</td>
                          <td className="p-2 text-center">{tb.is_12_year ? <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">12 лет</span> : '—'}</td>
                          <td className="p-2 text-right">
                            {canEdit && tb.can_delete && (
                              <button type="button" onClick={() => delTextbook(tb.id)} aria-label={kt('delete')} className="p-2 rounded-lg text-slate-400 hover:text-rose-600"><Trash2 size={13} /></button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                    {!(bop?.textbooks?.length) && (
                      <tr><td colSpan={7} className="p-8 text-center text-slate-400">Учебники ещё не добавлены. Нажмите «{kt('seed_bop')}» для заполнения справочника КР.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'notices' && (
        <div className="space-y-3">
          {canEdit && (
            <div className="flex justify-end">
              <button type="button" onClick={() => setNOpen(v => !v)} className="px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1">
                <Plus size={14} /> Новое уведомление
              </button>
            </div>
          )}

          {canEdit && nOpen && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-800 p-4 space-y-3 shadow-sm">
              <div className="grid sm:grid-cols-3 gap-2.5">
                <input aria-label="Заголовок объявления" value={nForm.title} onChange={e => setNForm(f => ({ ...f, title: e.target.value }))} placeholder="Заголовок объявления…" className="sm:col-span-2 px-3 py-2 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white" />
                <select aria-label="Тип уведомления" value={nForm.notice_type} onChange={e => setNForm(f => ({ ...f, notice_type: e.target.value }))} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white">
                  <option value="info">Информация</option>
                  <option value="warning">Важно</option>
                  <option value="exam">Экзамен / Контрольная</option>
                  <option value="meeting">Родительское собрание</option>
                  <option value="holiday">Каникулы</option>
                </select>
                <select aria-label="Получатели" value={nForm.target_scope} onChange={e => setNForm(f => ({ ...f, target_scope: e.target.value }))} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white">
                  <option value="all">Все мои классы</option>
                  <option value="teachers">Учителя</option>
                  <option value="students">Ученики</option>
                  <option value="parents">Родители</option>
                  <option value="classroom">Конкретный класс</option>
                </select>
                {nForm.target_scope === 'classroom' && (
                  <select aria-label={kt('classroom')} value={nForm.classroom} onChange={e => setNForm(f => ({ ...f, classroom: e.target.value }))} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white">
                    <option value="">Выберите класс…</option>
                    {classrooms.map((c: any) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                )}
                <input type="date" aria-label="Действует до" value={nForm.valid_until} onChange={e => setNForm(f => ({ ...f, valid_until: e.target.value }))} title="Действует до" className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white" />
              </div>
              <textarea rows={2} aria-label="Текст уведомления" value={nForm.body} onChange={e => setNForm(f => ({ ...f, body: e.target.value }))} placeholder="Подробный текст уведомления…" className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white" />
              <div className="flex gap-2">
                <button type="button" onClick={saveNotice} disabled={nBusy} className="px-4 py-2 min-h-[38px] rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">{nBusy ? '…' : 'Опубликовать'}</button>
                <button type="button" onClick={() => setNOpen(false)} className="px-3 py-2 min-h-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs dark:text-slate-200">{kt('cancel')}</button>
              </div>
            </div>
          )}

          {noticesLoading && notices.length === 0 ? (
            <div className="skeleton h-28 rounded-2xl" />
          ) : (
            <div className="space-y-2.5">
              {notices.map((n: any) => (
                <div key={n.id} className={`rounded-2xl border p-4 space-y-1.5 ${NOTICE_STYLES[n.notice_type] || NOTICE_STYLES.info} ${n.is_expired ? 'opacity-65' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm flex items-center gap-2 flex-wrap">
                        <span>{n.title}</span>
                        {n.classroom_title && <span className="px-2 py-0.5 rounded-full bg-white/70 dark:bg-slate-900/60 text-[10px] font-bold">{n.classroom_title}</span>}
                        {n.is_expired && <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold">Истёк срок</span>}
                      </div>
                      <div className="text-[11px] opacity-75">
                        {n.author_name} · {formatShortDate(n.created_at)}{n.valid_until ? ` · до ${formatShortDate(n.valid_until)}` : ''}
                      </div>
                    </div>
                    {canEdit && <button type="button" onClick={() => delNotice(n.id)} aria-label={kt('delete')} className="p-2 rounded-lg opacity-75 hover:opacity-100"><Trash2 size={14} /></button>}
                  </div>
                  {n.body && <p className="text-xs leading-relaxed whitespace-pre-line">{n.body}</p>}
                </div>
              ))}
              {notices.length === 0 && <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-10 text-center text-sm text-slate-400">Активных уведомлений пока нет.</div>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
