import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import client from '../api/client'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'
import {
  AlertTriangle, Award, BarChart3, Bell, BookMarked, BookOpen, BookOpenCheck,
  CalendarClock, ChevronDown, ChevronUp, Copy, GraduationCap, HelpCircle,
  Loader2, MessageCircle, Send, Users, X,
} from 'lucide-react'
import { extractApiError, isCanceledErr, useKT } from '../components/kundoluk/i18n'
import JournalTab from '../components/kundoluk/JournalTab'
import QuartersTab from '../components/kundoluk/QuartersTab'
import AnalyticsTab from '../components/kundoluk/AnalyticsTab'
import HomeroomTab from '../components/kundoluk/HomeroomTab'
import BopNoticesTab from '../components/kundoluk/BopNoticesTab'
import StudentDiaryView from '../components/kundoluk/StudentDiaryView'

type MainTab = 'journal' | 'quarters' | 'analytics' | 'homeroom' | 'bop'
type WaLangMode = 'both' | 'ru' | 'kg'
const VALID_TABS: MainTab[] = ['journal', 'quarters', 'analytics', 'homeroom', 'bop']

const WA_DICT = {
  ru: {
    btn: 'Отправить родителю в WhatsApp',
    btn_short: 'WhatsApp родителю',
    modal_title: 'Сводка Э-Күндөлүк для родителя в WhatsApp',
    student_label: 'Ученик',
    phone_label: 'Телефон родителя (необязательно)',
    phone_ph: '+996 555 123 456 (или оставьте пустым, чтобы выбрать чат)',
    lang_label: 'Язык сводки',
    lang_both: 'RU + KG',
    preview_label: 'Текст сообщения (можно отредактировать)',
    open_wa: 'Открыть WhatsApp',
    copy_btn: 'Копировать',
    copied: 'Сводка скопирована в буфер обмена',
    loading: 'Собираем сводку по Э-Күндөлүк…',
    no_students: 'В выбранном классе пока нет учеников',
  },
  kg: {
    btn: 'Ата-энеге WhatsAppка жөнөтүү',
    btn_short: 'WhatsApp ата-энеге',
    modal_title: 'Ата-эне үчүн WhatsAppка Э-Күндөлүк жыйынтыгы',
    student_label: 'Окуучу',
    phone_label: 'Ата-эненин телефону (милдеттүү эмес)',
    phone_ph: '+996 555 123 456 (же бош калтырып чатты тандаңыз)',
    lang_label: 'Жыйынтык тили',
    lang_both: 'RU + KG',
    preview_label: 'Билдирүү тексти (оңдосоңуз болот)',
    open_wa: 'WhatsApp ачуу',
    copy_btn: 'Көчүрүү',
    copied: 'Жыйынтык көчүрүлдү',
    loading: 'Э-Күндөлүк маалыматы чогултулууда…',
    no_students: 'Тандалган класста азырынча окуучулар жок',
  },
  en: {
    btn: 'Send to parent via WhatsApp',
    btn_short: 'WhatsApp Parent',
    modal_title: 'E-Kundoluk Summary for Parent (WhatsApp)',
    student_label: 'Student',
    phone_label: 'Parent phone (optional)',
    phone_ph: '+996 555 123 456 (or leave blank to choose chat)',
    lang_label: 'Summary language',
    lang_both: 'RU + KG',
    preview_label: 'Message preview (editable)',
    open_wa: 'Open WhatsApp',
    copy_btn: 'Copy text',
    copied: 'Summary copied to clipboard',
    loading: 'Building E-Kundoluk summary…',
    no_students: 'No students in the selected class yet',
  },
} as const

type WaStudentDigest = {
  id: number | string
  fullName: string
  classroomTitle: string
  avgGrade: number | null
  gradesCount: number
  twosCount: number
  absencesNb: number
  hwDone: number
  hwTotal: number
  recentMarks: string[]
}

function buildWhatsAppText(d: WaStudentDigest, year: string, quarter: number, mode: WaLangMode): string {
  const qRoman = ['I', 'II', 'III', 'IV'][Math.max(0, Math.min(3, quarter - 1))]
  const avgRu = d.avgGrade !== null ? `${d.avgGrade.toFixed(2)} (оценок: ${d.gradesCount})` : 'нет оценок'
  const avgKg = d.avgGrade !== null ? `${d.avgGrade.toFixed(2)} (баа саны: ${d.gradesCount})` : 'баа жок'
  const marksLine = d.recentMarks.length > 0 ? d.recentMarks.slice(-8).join(', ') : ''

  if (mode === 'ru') {
    const lines = [
      `📚 Э-Күндөлүк — Сводка успеваемости (${qRoman} четв., ${year})`,
      `👤 Ученик: ${d.fullName}${d.classroomTitle ? ` (${d.classroomTitle})` : ''}`,
      `• Средний балл: ${avgRu}`,
      `• Двойки (2): ${d.twosCount}${d.twosCount > 0 ? ' ⚠️' : ''}`,
      `• Пропуски (НБ): ${d.absencesNb}`,
    ]
    if (d.hwTotal > 0) lines.push(`• Домашние задания: выполнено ${d.hwDone} из ${d.hwTotal}`)
    if (marksLine) lines.push(`• Последние оценки: ${marksLine}`)
    lines.push('— Отправлено через EduPlatform · Э-Күндөлүк')
    return lines.join('\n')
  }

  if (mode === 'kg') {
    const lines = [
      `📚 Э-Күндөлүк — Жетишкендик жыйынтыгы (${qRoman} чейрек, ${year})`,
      `👤 Окуучу: ${d.fullName}${d.classroomTitle ? ` (${d.classroomTitle})` : ''}`,
      `• Орточо баа: ${avgKg}`,
      `• Экилер (2): ${d.twosCount}${d.twosCount > 0 ? ' ⚠️' : ''}`,
      `• Катышпоо (Кж / НБ): ${d.absencesNb}`,
    ]
    if (d.hwTotal > 0) lines.push(`• Үй тапшырмалары: ${d.hwTotal} ичинен ${d.hwDone} аткарылды`)
    if (marksLine) lines.push(`• Акыркы баалар: ${marksLine}`)
    lines.push('— EduPlatform · Э-Күндөлүк аркылуу жөнөтүлдү')
    return lines.join('\n')
  }

  const lines = [
    `📚 Э-Күндөлүк — Сводка / Жыйынтык (${qRoman} четв. / чейрек, ${year})`,
    `👤 ${d.fullName}${d.classroomTitle ? ` (${d.classroomTitle})` : ''}`,
    `• Средний балл / Орточо баа: ${d.avgGrade !== null ? `${d.avgGrade.toFixed(2)} (${d.gradesCount})` : '—'}`,
    `• Двойки (2) / Экилер: ${d.twosCount}${d.twosCount > 0 ? ' ⚠️' : ''}`,
    `• Пропуски (НБ / Кж): ${d.absencesNb}`,
  ]
  if (d.hwTotal > 0) lines.push(`• ДЗ / Үй тапшырмасы: ${d.hwDone} / ${d.hwTotal}`)
  if (marksLine) lines.push(`• Оценки / Баалар: ${marksLine}`)
  lines.push('— EduPlatform · Э-Күндөлүк')
  return lines.join('\n')
}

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

  // WhatsApp Parent Digest modal state
  const wt = WA_DICT[lang] || WA_DICT.ru
  const [waOpen, setWaOpen] = useState(false)
  const [waLoading, setWaLoading] = useState(false)
  const [waDigests, setWaDigests] = useState<WaStudentDigest[]>([])
  const [waSelectedId, setWaSelectedId] = useState<string>('')
  const [waPhone, setWaPhone] = useState('')
  const [waLang, setWaLang] = useState<WaLangMode>('both')
  const [waText, setWaText] = useState('')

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

  const openWhatsAppModal = async () => {
    setWaOpen(true)
    setWaLoading(true)
    setWaDigests([])
    try {
      if (boot?.can_edit && classroomId > 0) {
        const r = await client.get('/kundoluk/journal/', {
          params: { classroom: classroomId, academic_year: academicYear, quarter },
        })
        const jd = r.data || {}
        const roomTitle = jd.classroom?.title || (boot.classrooms || []).find((c: any) => c.id === classroomId)?.title || ''
        const lessons = Array.isArray(jd.lessons) ? jd.lessons : []
        const entries = jd.entries || {}
        const statsMap = jd.student_stats || {}
        const hwTotal = lessons.filter((l: any) => l.homework && String(l.homework).trim()).length
        const built: WaStudentDigest[] = (jd.students || []).map((st: any) => {
          let twos = 0
          let nb = 0
          const marks: string[] = []
          for (const les of lessons) {
            const e = entries[`${les.id}:${st.id}`]
            if (!e) continue
            if (e.grade != null) {
              marks.push(e.grade2 != null ? `${e.grade}/${e.grade2}` : String(e.grade))
              if (Number(e.grade) === 2) twos += 1
              if (e.grade2 != null && Number(e.grade2) === 2) twos += 1
            }
            if (e.attendance === 'absent') nb += 1
          }
          const stStat = statsMap[String(st.id)] || {}
          return {
            id: st.id,
            fullName: st.full_name || st.username,
            classroomTitle: roomTitle,
            avgGrade: stStat.weighted_avg != null ? Number(stStat.weighted_avg) : null,
            gradesCount: Number(stStat.grades_count || marks.length),
            twosCount: twos,
            absencesNb: nb,
            hwDone: 0,
            hwTotal,
            recentMarks: marks,
          }
        })
        setWaDigests(built)
        if (built.length > 0) {
          setWaSelectedId(String(built[0].id))
          setWaText(buildWhatsAppText(built[0], academicYear, quarter, waLang))
        } else {
          setWaSelectedId('')
          setWaText('')
        }
      } else {
        const targets = boot?.role === 'parent' && (boot.children || []).length > 0
          ? boot.children
          : [{ id: boot?.user?.id || 0, username: boot?.user?.username || '', full_name: boot?.user?.full_name || boot?.user?.username || '' }]
        const results: WaStudentDigest[] = []
        for (const ch of targets) {
          try {
            const r = await client.get('/kundoluk/student_diary/', {
              params: {
                student: boot?.role === 'parent' ? ch.username : undefined,
                academic_year: academicYear,
                quarter,
              },
            })
            const d = r.data || {}
            const markRows = d.daily_marks?.rows || []
            let twos = 0
            const marks: string[] = []
            for (const m of markRows) {
              if (m.grade != null) {
                marks.push(m.grade2 != null ? `${m.grade}/${m.grade2}` : String(m.grade))
                if (Number(m.grade) === 2) twos += 1
                if (m.grade2 != null && Number(m.grade2) === 2) twos += 1
              }
            }
            const hws = d.homeworks || []
            const hwDone = hws.filter((h: any) => !!h.hw_done).length
            results.push({
              id: ch.id || ch.username,
              fullName: d.student?.full_name || ch.full_name || ch.username,
              classroomTitle: '',
              avgGrade: d.daily_marks?.kpi?.avg_grade != null ? Number(d.daily_marks.kpi.avg_grade) : null,
              gradesCount: Number(d.daily_marks?.kpi?.total_marks || marks.length),
              twosCount: twos,
              absencesNb: Number(d.attendance?.kpi?.absent ?? d.attendance?.kpi?.total_missed ?? 0),
              hwDone,
              hwTotal: hws.length,
              recentMarks: marks,
            })
          } catch {
            // пропускаем ребёнка при ошибке загрузки
          }
        }
        setWaDigests(results)
        if (results.length > 0) {
          setWaSelectedId(String(results[0].id))
          setWaText(buildWhatsAppText(results[0], academicYear, quarter, waLang))
        } else {
          setWaSelectedId('')
          setWaText('')
        }
      }
    } catch (e: any) {
      toast(extractApiError(e, kt('load_error')), 'error')
    } finally {
      setWaLoading(false)
    }
  }

  const updateWaPreview = (nextId: string, nextLang: WaLangMode) => {
    const found = waDigests.find(x => String(x.id) === nextId)
    if (found) setWaText(buildWhatsAppText(found, academicYear, quarter, nextLang))
  }

  const openWhatsAppLink = () => {
    if (!waText.trim()) return
    const phoneDigits = waPhone.replace(/\D/g, '')
    const base = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/'
    const url = `${base}?text=${encodeURIComponent(waText)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const copyWhatsAppText = () => {
    if (!waText.trim()) return
    try {
      navigator.clipboard.writeText(waText)
      toast(wt.copied, 'success')
    } catch {
      toast(wt.copied, 'info')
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
            onClick={openWhatsAppModal}
            data-testid="kundoluk-whatsapp-btn"
            className="px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 border border-emerald-300/60 shadow-sm flex items-center gap-1.5 transition"
            title={wt.btn}
          >
            <MessageCircle size={14} />
            <span className="hidden sm:inline">{wt.btn}</span>
            <span className="sm:hidden">{wt.btn_short}</span>
          </button>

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

      {/* Модалка «Отправить родителю в WhatsApp» */}
      {waOpen && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={wt.modal_title}
          onMouseDown={e => { if (e.target === e.currentTarget) setWaOpen(false) }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <MessageCircle size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{wt.modal_title}</span>
              </div>
              <button
                type="button"
                onClick={() => setWaOpen(false)}
                aria-label={kt('close')}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {waLoading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Loader2 size={16} className="animate-spin text-emerald-500" />
                  <span>{wt.loading}</span>
                </div>
              ) : waDigests.length === 0 ? (
                <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  {wt.no_students}
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {waDigests.length > 1 && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          {wt.student_label}
                        </label>
                        <select
                          value={waSelectedId}
                          onChange={e => {
                            setWaSelectedId(e.target.value)
                            updateWaPreview(e.target.value, waLang)
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                        >
                          {waDigests.map(d => (
                            <option key={String(d.id)} value={String(d.id)}>
                              {d.fullName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className={waDigests.length <= 1 ? 'sm:col-span-2' : ''}>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {wt.lang_label}
                      </label>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                        {([
                          { k: 'both' as WaLangMode, l: wt.lang_both },
                          { k: 'ru' as WaLangMode, l: 'RU' },
                          { k: 'kg' as WaLangMode, l: 'KG' },
                        ]).map(opt => (
                          <button
                            key={opt.k}
                            type="button"
                            onClick={() => {
                              setWaLang(opt.k)
                              updateWaPreview(waSelectedId, opt.k)
                            }}
                            className={`py-1.5 rounded-lg text-xs font-bold transition ${
                              waLang === opt.k
                                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-sm'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {opt.l}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {wt.phone_label}
                    </label>
                    <input
                      type="tel"
                      value={waPhone}
                      onChange={e => setWaPhone(e.target.value)}
                      placeholder={wt.phone_ph}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {wt.preview_label}
                    </label>
                    <textarea
                      rows={8}
                      value={waText}
                      onChange={e => setWaText(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-sans text-slate-900 dark:text-white leading-relaxed"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={copyWhatsAppText}
                disabled={!waText.trim()}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                <Copy size={14} /> {wt.copy_btn}
              </button>
              <button
                type="button"
                onClick={openWhatsAppLink}
                disabled={!waText.trim()}
                className="px-5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-40"
              >
                <Send size={14} /> {wt.open_wa}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
