import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import client from '../api/client'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'
import {
  AlertTriangle, Award, BarChart3, Bell, BookMarked, BookOpen, BookOpenCheck,
  CalendarClock, ChevronDown, ChevronUp, GraduationCap, HelpCircle, Users, X,
} from 'lucide-react'
import { extractApiError, isCanceledErr, useKT } from '../components/kundoluk/i18n'
import JournalTab from '../components/kundoluk/JournalTab'
import QuartersTab from '../components/kundoluk/QuartersTab'
import AnalyticsTab from '../components/kundoluk/AnalyticsTab'
import HomeroomTab from '../components/kundoluk/HomeroomTab'
import BopNoticesTab from '../components/kundoluk/BopNoticesTab'
import StudentDiaryView from '../components/kundoluk/StudentDiaryView'

type MainTab = 'journal' | 'quarters' | 'analytics' | 'homeroom' | 'bop'
const VALID_TABS: MainTab[] = ['journal', 'quarters', 'analytics', 'homeroom', 'bop']

function normalizeTab(raw?: string | null): MainTab {
  return VALID_TABS.includes(raw as MainTab) ? (raw as MainTab) : 'journal'
}

export default function Kundoluk() {
  const { kt, lang } = useKT()
  const { t } = useLang()
  const [params, setParams] = useSearchParams()
  const [boot, setBoot] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [bootErr, setBootErr] = useState<string | null>(null)
  const [academicYear, setAcademicYear] = useState('2026-2027')
  const [quarter, setQuarter] = useState<number>(1)
  const [classroomId, setClassroomId] = useState<number>(0)
  const [tab, setTab] = useState<MainTab>(() => normalizeTab(params.get('tab')))
  const [focusLesson, setFocusLesson] = useState<{ id: number; nonce: number } | null>(null)
  const [todayHub, setTodayHub] = useState<any>(null)
  const [hubOpen, setHubOpen] = useState(true)
  const [hubVersion, setHubVersion] = useState(0)
  const [showGuide, setShowGuide] = useState(false)
  const nonceRef = useRef(0)

  useEffect(() => {
    document.title = `${kt('title')} — ${t('platform_title')}`
  }, [lang, loading, kt, t])

  const loadBootstrap = useCallback(() => {
    setLoading(true)
    setBootErr(null)
    client.get('/kundoluk/bootstrap/')
      .then(r => {
        const d = r.data
        setBoot(d)
        setAcademicYear(d.current_year || '2026-2027')
        setQuarter(d.current_quarter || 1)
        const paramCls = Number(params.get('classroom') || 0)
        const rooms = d.classrooms || []
        if (paramCls && rooms.some((c: any) => c.id === paramCls)) {
          setClassroomId(paramCls)
        } else if (rooms.length > 0) {
          setClassroomId(rooms[0].id)
        }
      })
      .catch(e => {
        const msg = extractApiError(e, kt('load_error'))
        setBootErr(msg)
        toast(msg, 'error')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { loadBootstrap() }, [loadBootstrap])

  // Синхронизация с URL query params при внешней навигации (например, клик по кнопке в ClassroomDetail)
  useEffect(() => {
    const tParam = params.get('tab')
    if (tParam && VALID_TABS.includes(tParam as MainTab) && tParam !== tab) {
      setTab(tParam as MainTab)
    }
    const cParam = Number(params.get('classroom') || 0)
    if (cParam && boot?.classrooms?.some((c: any) => c.id === cParam) && cParam !== classroomId) {
      setClassroomId(cParam)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  useEffect(() => {
    if (!boot?.can_edit) return
    const ctrl = new AbortController()
    client.get('/kundoluk/today_hub/', {
      params: { academic_year: academicYear, quarter },
      signal: ctrl.signal,
    })
      .then(r => setTodayHub(r.data))
      .catch(e => { if (!isCanceledErr(e)) setTodayHub(null) })
    return () => ctrl.abort()
  }, [boot?.can_edit, academicYear, quarter, hubVersion])

  const syncUrl = useCallback((nextTab: MainTab, nextRoomId: number) => {
    setParams(prev => {
      const np = new URLSearchParams(prev)
      np.set('tab', nextTab)
      if (nextRoomId) np.set('classroom', String(nextRoomId))
      return np
    }, { replace: true })
  }, [setParams])

  const changeTab = (next: MainTab) => {
    setTab(next)
    syncUrl(next, classroomId)
  }

  const changeClassroom = (id: number) => {
    setClassroomId(id)
    setFocusLesson(null)
    syncUrl(tab, id)
  }

  // Атомарный переход в журнал конкретного класса и урока (устраняет race condition при кликах!)
  const navigateToJournal = useCallback((nextRoomId: number, lessonId?: number | null) => {
    setClassroomId(nextRoomId)
    setTab('journal')
    if (lessonId) {
      nonceRef.current += 1
      setFocusLesson({ id: lessonId, nonce: nonceRef.current })
    } else {
      setFocusLesson(null)
    }
    syncUrl('journal', nextRoomId)
  }, [syncUrl])

  const bumpHub = useCallback(() => setHubVersion(v => v + 1), [])

  const openTodayLesson = async (l: any) => {
    try {
      const r = await client.post('/kundoluk/open_lesson/', {
        classroom: l.classroom_id,
        date: l.date,
        lesson_num: l.lesson_num,
        subject: l.subject_id,
        room: l.room,
        slot_time: l.slot_time,
        academic_year: academicYear,
        quarter,
      })
      navigateToJournal(l.classroom_id, r.data.lesson.id)
      bumpHub()
    } catch (e: any) {
      toast(extractApiError(e, 'Не удалось открыть урок'), 'error')
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-20 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    )
  }

  if (!boot) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-10 text-center space-y-3">
        <div className="text-sm text-rose-600 dark:text-rose-400">{bootErr || kt('load_error')}</div>
        <button type="button" onClick={loadBootstrap} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
      </div>
    )
  }

  const isTeacher = !!boot.can_edit
  const isParent = boot.role === 'parent'
  const classrooms = boot.classrooms || []
  const currentRoomObj = classrooms.find((c: any) => c.id === classroomId)

  return (
    <div className="space-y-5 min-w-0">
      {/* Печатный заголовок (виден только при window.print()) */}
      <div className="hidden print:block pb-2 border-b border-slate-300">
        <div className="text-lg font-bold">{kt('title')} — {currentRoomObj?.title || ''}</div>
        <div className="text-xs">{academicYear} · {['I', 'II', 'III', 'IV'][quarter - 1]} {kt('q_short')}</div>
      </div>

      {/* Шапка модуля */}
      <div className="print:hidden bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 text-white rounded-2xl p-4 sm:p-5 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2 tracking-tight">
            <BookOpenCheck size={24} className="shrink-0" />
            <span>{kt('title')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100">{kt('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={showGuide}
            onClick={() => setShowGuide(v => !v)}
            className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${showGuide ? 'bg-white text-indigo-700 border-white shadow-sm' : 'bg-white/15 hover:bg-white/25 text-white border-white/25'}`}
          >
            <HelpCircle size={14} /> {kt('help_btn')}
          </button>

          <select
            value={academicYear}
            onChange={e => setAcademicYear(e.target.value)}
            aria-label={kt('year')}
            className="px-3 py-2 min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-white/80"
          >
            {(boot.academic_years || []).map((y: any) => (
              <option key={y.id} value={y.name} className="text-slate-900">{y.name}</option>
            ))}
          </select>

          {isTeacher && tab !== 'bop' && (
            <div className="inline-flex p-0.5 rounded-xl bg-white/15 border border-white/20">
              {[1, 2, 3, 4].map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuarter(q)}
                  className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-extrabold transition ${quarter === q ? 'bg-white text-indigo-700 shadow-sm' : 'text-white/85 hover:text-white'}`}
                >
                  {['I', 'II', 'III', 'IV'][q - 1]} {kt('q_short')}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Понятная памятка «Как пользоваться дневником» */}
      {showGuide && (
        <div className="print:hidden bg-indigo-50/75 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/80 rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-sm text-indigo-950 dark:text-indigo-100 flex items-center gap-2">
              <HelpCircle size={16} className="text-indigo-600 dark:text-indigo-400" />
              <span>{isTeacher ? 'Коротко: как работать с журналом' : 'Коротко: как устроен ваш дневник'}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label={kt('close')}
              className="p-1.5 rounded-lg text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
            >
              <X size={15} />
            </button>
          </div>

          {isTeacher ? (
            <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 p-3 space-y-1">
                <div className="font-bold text-indigo-700 dark:text-indigo-300">1. Выставление оценок</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Нажмите на любую клетку, чтобы поставить оценку, пропуск или комментарий. А кнопка <b>«Быстрые оценки»</b> ставит выбранную оценку в 1 клик.
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 p-3 space-y-1">
                <div className="font-bold text-indigo-700 dark:text-indigo-300">2. Обозначения и вес</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  <b>НБ</b> — не был · <b>Опоз</b> — опоздал · <b>Бол</b> — болел · <b>Уваж</b> — уважительная. Контрольная (<b>2×</b>) весит вдвое больше обычного урока.
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 p-3 space-y-1">
                <div className="font-bold text-indigo-700 dark:text-indigo-300">3. Темы, ДЗ и четверть</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Нажмите на <b>дату урока</b> в шапке таблицы, чтобы заполнить тему и ДЗ. Для четвертной оценки нужно от 3 оценок — итог ставится в 1 клик во вкладке <b>«Четверти»</b>.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 p-3 space-y-1">
                <div className="font-bold text-indigo-700 dark:text-indigo-300">1. Расписание и ДЗ</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Сегодняшний день выделен синей рамкой. Нажмите на кружок рядом с домашним заданием, чтобы отметить его выполненным.
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 p-3 space-y-1">
                <div className="font-bold text-indigo-700 dark:text-indigo-300">2. Средний балл и вес</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Средний балл считается с учётом веса: обычный ответ — <b>1×</b>, контрольная или тест — <b>2×</b>.
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 p-3 space-y-1">
                <div className="font-bold text-indigo-700 dark:text-indigo-300">3. Допуск к четверти</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Чтобы получить четвертную оценку по предмету, нужно минимум <b>3 оценки</b>. В «Табеле» сразу видно, по каким предметам ещё не хватает оценок.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================== РЕЖИМ УЧЕНИКА / РОДИТЕЛЯ ================== */}
      {!isTeacher ? (
        <StudentDiaryView
          academicYear={academicYear}
          quarter={quarter}
          onQuarterChange={setQuarter}
          childrenList={boot.children || []}
          isParent={isParent}
        />
      ) : (
        /* ================== РЕЖИМ УЧИТЕЛЯ / АДМИНА ================== */
        <div className="space-y-4 min-w-0">
          {/* Сводка на сегодня */}
          {todayHub && (
            <div className="print:hidden bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <button
                type="button"
                aria-expanded={hubOpen}
                onClick={() => setHubOpen(v => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-bold dark:text-white min-w-0">
                  <CalendarClock size={16} className="text-indigo-600 shrink-0" />
                  <span>{kt('today_hub')}</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                    {kt('lessons_cnt')}: {todayHub.today_lessons?.length || 0}
                  </span>
                  {todayHub.stats?.low_grades_count > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                      <AlertTriangle size={11} /> {kt('alerts_low_grades')}: {todayHub.stats.low_grades_count}
                    </span>
                  )}
                  {todayHub.stats?.unfilled_topics > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {kt('unfilled_topics')}: {todayHub.stats.unfilled_topics}
                    </span>
                  )}
                  {todayHub.stats?.recent_absences_7d > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">
                      {kt('absences_7d')}: {todayHub.stats.recent_absences_7d}
                    </span>
                  )}
                </div>
                <span className="text-slate-400 shrink-0">{hubOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</span>
              </button>

              {hubOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 grid lg:grid-cols-3 gap-3 min-w-0">
                  {/* Уроки сегодня */}
                  <div className="lg:col-span-2 space-y-2 min-w-0">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{kt('today_lessons')}</div>
                    {todayHub.today_lessons?.length > 0 ? (
                      <div className="grid sm:grid-cols-2 gap-2 min-w-0">
                        {todayHub.today_lessons.map((l: any, idx: number) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => openTodayLesson(l)}
                            className="w-full min-w-0 overflow-hidden p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-indigo-400 text-left flex items-center justify-between gap-2 transition"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-xs dark:text-white truncate">
                                {l.lesson_num}. {l.subject_name} · {l.classroom_title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {l.slot_time}{l.room ? ` · ${kt('room_short')} ${l.room}` : ''}{l.topic ? ` · ${l.topic}` : ''}
                              </div>
                            </div>
                            <span className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[10px] font-bold shrink-0">{kt('open_btn')}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 py-2">{kt('no_today_lessons')}</div>
                    )}
                  </div>

                  {/* Предупреждения <3 оценок */}
                  <div className="space-y-2 min-w-0">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{kt('alerts_low_grades')}</div>
                    {todayHub.low_grades_alerts?.length > 0 ? (
                      <div className="space-y-1 max-h-28 overflow-auto">
                        {todayHub.low_grades_alerts.slice(0, 6).map((a: any, i: number) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => navigateToJournal(a.classroom_id)}
                            className="w-full min-w-0 overflow-hidden text-left px-2.5 py-1.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-[11px] flex items-center justify-between gap-2 hover:border-amber-400"
                          >
                            <span className="truncate flex-1 min-w-0 font-semibold text-amber-900 dark:text-amber-200">{a.student_name} <span className="opacity-70">({a.classroom_title})</span></span>
                            <span className="font-extrabold text-amber-700 dark:text-amber-300 shrink-0">{a.grades_count}/{a.min_required}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">✓ {kt('need_min_3')}</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Панель навигации по 5 разделам + адаптивный выбор класса */}
          <div className="print:hidden flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 min-w-0">
            <div className="flex flex-wrap gap-1.5">
              {[
                { k: 'journal', l: kt('tab_journal'), icon: BookOpen },
                { k: 'quarters', l: kt('tab_quarters'), icon: Award },
                { k: 'analytics', l: kt('tab_analytics'), icon: BarChart3 },
                { k: 'homeroom', l: kt('tab_homeroom'), icon: Users },
                { k: 'bop', l: kt('tab_bop'), icon: BookMarked },
              ].map(t => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => changeTab(t.k as MainTab)}
                  className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${tab === t.k ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'}`}
                >
                  <t.icon size={14} /> {t.l}
                </button>
              ))}
            </div>

            {classrooms.length > 0 && ['journal', 'quarters', 'homeroom'].includes(tab) && (
              <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
                <label htmlFor="kundoluk-class-select" className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">{kt('classroom')}:</label>
                <select
                  id="kundoluk-class-select"
                  value={classroomId}
                  onChange={e => changeClassroom(Number(e.target.value))}
                  className="flex-1 sm:flex-initial min-w-0 max-w-full px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold dark:text-white shadow-sm truncate"
                >
                  {classrooms.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.title}{c.subject_name ? ` — ${c.subject_name}` : ''} ({c.students_count} {kt('students_short')})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Короткая 1-строчная подсказка о текущем разделе */}
          <div className="print:hidden text-xs text-slate-500 dark:text-slate-400 -mt-1.5">
            {tab === 'journal' && 'Кликайте по клеткам для оценок и пропусков, а по дате вверху столбца — чтобы заполнить тему и ДЗ урока.'}
            {tab === 'quarters' && 'Проверьте средний балл класса и выставьте четвертные или итоговые оценки вручную либо по формуле в 1 клик.'}
            {tab === 'analytics' && 'Автоматический отчёт по качеству знаний, успеваемости и посещаемости за выбранную четверть.'}
            {tab === 'homeroom' && 'Сводный табель по всем предметам, деление класса на подгруппы и характеристики учеников.'}
            {tab === 'bop' && 'Учебники по программе КР и школьные объявления для учеников и родителей.'}
          </div>

          {/* Содержимое активного раздела */}
          {classrooms.length === 0 && ['journal', 'quarters', 'homeroom'].includes(tab) ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-10 text-center space-y-3">
              <GraduationCap size={42} className="mx-auto text-slate-300" />
              <div className="text-sm text-slate-500 dark:text-slate-400">{kt('no_classes')}</div>
              <Link to="/classes" className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                {kt('classroom')} →
              </Link>
            </div>
          ) : (
            <>
              {tab === 'journal' && classroomId > 0 && (
                <JournalTab
                  classroomId={classroomId}
                  academicYear={academicYear}
                  quarter={quarter}
                  workTypes={boot.work_types || []}
                  focusLesson={focusLesson}
                  onOpenLesson={navigateToJournal}
                  onMutate={bumpHub}
                />
              )}
              {tab === 'quarters' && classroomId > 0 && (
                <QuartersTab
                  classroomId={classroomId}
                  academicYear={academicYear}
                  defaultQuarter={quarter}
                  onQuarterChange={setQuarter}
                  onMutate={bumpHub}
                />
              )}
              {tab === 'analytics' && (
                <AnalyticsTab
                  academicYear={academicYear}
                  quarter={quarter}
                  subjects={boot.subjects || []}
                />
              )}
              {tab === 'homeroom' && classroomId > 0 && (
                <HomeroomTab
                  classroomId={classroomId}
                  academicYear={academicYear}
                  quarter={quarter}
                  subjects={boot.subjects || []}
                />
              )}
              {tab === 'bop' && (
                <BopNoticesTab
                  classrooms={classrooms}
                  subjects={boot.subjects || []}
                  canEdit={isTeacher}
                  onMutate={bumpHub}
                />
              )}
            </>
          )}

          {/* Уведомления школы */}
          {(todayHub?.notices?.length > 0 && tab !== 'bop') && (
            <div className="print:hidden bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200 font-semibold min-w-0">
                <Bell size={14} className="text-sky-600 shrink-0" />
                <span className="truncate">{todayHub.notices[0].title}</span>
              </div>
              <button type="button" onClick={() => changeTab('bop')} className="text-sky-700 dark:text-sky-300 font-bold hover:underline shrink-0">
                {kt('notices')} ({todayHub.notices.length}) →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
