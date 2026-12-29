import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import client from '../../api/client'
import { toast } from '../../context/UIContext'
import {
  AlertTriangle, BookOpen, Calendar, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  Download, FlaskConical, ListChecks, MoreHorizontal, Paintbrush, Plus, Printer, RefreshCw, Save,
  Sparkles, Trash2, X,
} from 'lucide-react'
import {
  MONTHS_BY_LANG, WEEKDAYS_FULL, WEEKDAYS_SHORT, attendanceBadgeClass,
  downloadKundolukCsv, extractApiError, formatShortDate, gradePillClass, isCanceledErr,
  useKT, workTypeLabel, workTypeShort,
} from './i18n'

type Props = {
  classroomId: number
  academicYear: string
  quarter: number
  workTypes: any[]
  focusLesson?: { id: number; nonce: number } | null
  onOpenLesson?: (classroomId: number, lessonId: number) => void
  onMutate?: () => void
}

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

function buildLessonPayload(form: any) {
  const wNum = Number(String(form.weight ?? '1').replace(',', '.'))
  return {
    id: form.id,
    date: form.date,
    lesson_num: Number(form.lesson_num) || 1,
    work_type: form.work_type || 'regular',
    weight: Number.isFinite(wNum) && wNum >= 0.1 && wNum <= 5 ? wNum : 1.0,
    topic: form.topic || '',
    curriculum_topic: form.curriculum_topic ? Number(form.curriculum_topic) : null,
    homework: form.homework || '',
    homework_due: form.homework_due ? form.homework_due : null,
    linked_lesson: form.linked_lesson ? Number(form.linked_lesson) : null,
    linked_test: form.linked_test ? Number(form.linked_test) : null,
    room: form.room || '',
  }
}

export default function JournalTab({
  classroomId, academicYear, quarter, workTypes, focusLesson, onOpenLesson, onMutate,
}: Props) {
  const { kt, lang } = useKT()
  const [subTab, setSubTab] = useState<'grid' | 'schedule'>('grid')
  const [journal, setJournal] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [subgroupId, setSubgroupId] = useState<string>('')
  const [selectedLessonId, setSelectedLessonId] = useState<number | null>(focusLesson?.id || null)
  const [savingCells, setSavingCells] = useState<Record<string, boolean>>({})

  // Режим «Быстрые оценки»
  const [stampMode, setStampMode] = useState(false)
  const [stampVal, setStampVal] = useState<string>('5')
  const [stampType, setStampType] = useState<string>('regular')
  const [studentQuery, setStudentQuery] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!moreOpen) return
    const onDoc = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false)
    }
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false) }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      window.removeEventListener('keydown', onEsc)
    }
  }, [moreOpen])

  // Инлайн-редактор выбранной клетки
  const [activeCell, setActiveCell] = useState<{ lessonId: number; studentId: number } | null>(null)
  const [cellForm, setCellForm] = useState<{
    grade: number | null; grade2: number | null; showSecond: boolean
    attendance: string; work_type: string; comment: string
  }>({ grade: null, grade2: null, showSecond: false, attendance: '', work_type: 'regular', comment: '' })

  // Форма урока (сбрасывается ТОЛЬКО при смене selectedLesson.id, а не при перезагрузке оценок!)
  const [lessonForm, setLessonForm] = useState<any>(null)
  const [savingLesson, setSavingLesson] = useState(false)
  const [deletingLesson, setDeletingLesson] = useState(false)
  const [syncingTest, setSyncingTest] = useState(false)

  // Модалки и быстрые формы
  const [newOpen, setNewOpen] = useState(false)
  const [newBusy, setNewBusy] = useState(false)
  const [newForm, setNewForm] = useState({ date: todayIso(), lesson_num: 1, work_type: 'regular', topic: '', homework: '' })
  const [genOpen, setGenOpen] = useState(false)
  const [genBusy, setGenBusy] = useState(false)
  const [genForm, setGenForm] = useState({ start_date: todayIso(), end_date: addDays(todayIso(), 13), weekdays: [1, 3, 5] as number[], useSchedule: true })
  const [topicsOpen, setTopicsOpen] = useState(false)

  // Недельное расписание
  const [weekStart, setWeekStart] = useState(todayIso())
  const [sched, setSched] = useState<any>(null)
  const [schedLoading, setSchedLoading] = useState(false)
  const [schedErr, setSchedErr] = useState<string | null>(null)
  const [schedRetry, setSchedRetry] = useState(0)

  const reqIdRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const lastRoomRef = useRef<number>(classroomId)
  const refreshTimerRef = useRef<number | null>(null)
  useEffect(() => () => { if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current) }, [])
  const pendingFocusRef = useRef<number | null>(focusLesson?.id || null)

  // Если родитель прислал новый focusLesson (из Today Hub или расписания) — переходим в сетку и фокусируем урок
  useEffect(() => {
    if (focusLesson?.id) {
      pendingFocusRef.current = focusLesson.id
      setSubTab('grid')
      setSelectedLessonId(focusLesson.id)
    }
  }, [focusLesson?.id, focusLesson?.nonce])

  const loadJournal = useCallback(async (opts?: { focusId?: number | null; silent?: boolean; forceNoSubgroup?: boolean }) => {
    if (!classroomId) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const myReq = ++reqIdRef.current

    const effectiveSubgroup = opts?.forceNoSubgroup ? undefined : (subgroupId || undefined)
    if (!opts?.silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const r = await client.get('/kundoluk/journal/', {
        params: {
          classroom: classroomId,
          academic_year: academicYear,
          quarter,
          subgroup: effectiveSubgroup,
        },
        signal: ctrl.signal,
      })
      if (myReq !== reqIdRef.current) return
      setJournal(r.data)
      setError(null)
      const list = r.data?.lessons || []
      const wanted = opts?.focusId ?? pendingFocusRef.current ?? selectedLessonId
      pendingFocusRef.current = null
      if (wanted && list.some((l: any) => l.id === wanted)) {
        setSelectedLessonId(wanted)
      } else if (list.length > 0) {
        setSelectedLessonId(list[list.length - 1].id)
      } else {
        setSelectedLessonId(null)
      }
    } catch (e: any) {
      if (isCanceledErr(e) || myReq !== reqIdRef.current) return
      const msg = extractApiError(e, kt('load_error'))
      setError(msg)
      if (!opts?.silent) toast(msg, 'error')
    } finally {
      if (myReq === reqIdRef.current && !opts?.silent) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, academicYear, quarter, subgroupId])

  // Смена контекста: очищаем активную клетку; при смене класса сбрасываем подгруппу синхронно без лишнего запроса
  useEffect(() => {
    setActiveCell(null)
    const roomChanged = lastRoomRef.current !== classroomId
    if (roomChanged) {
      lastRoomRef.current = classroomId
      setJournal(null)
      setLessonForm(null)
      if (subgroupId !== '') {
        setSubgroupId('')
        return // следующий рендер с subgroupId === '' выполнит единственный корректный запрос
      }
    }
    loadJournal({ focusId: pendingFocusRef.current, forceNoSubgroup: roomChanged })
    return () => { abortRef.current?.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, academicYear, quarter, subgroupId, focusLesson?.nonce])

  // Загрузка недельного расписания с AbortController
  useEffect(() => {
    if (subTab !== 'schedule') return
    const ctrl = new AbortController()
    setSchedLoading(true)
    setSchedErr(null)
    client.get('/kundoluk/schedule/', { params: { week_start: weekStart }, signal: ctrl.signal })
      .then(r => { setSched(r.data); setSchedErr(null) })
      .catch(e => {
        if (isCanceledErr(e)) return
        setSched(null)
        setSchedErr(extractApiError(e, kt('load_error')))
      })
      .finally(() => { if (!ctrl.signal.aborted) setSchedLoading(false) })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, weekStart, classroomId, schedRetry])

  const selectedLesson = useMemo(() => {
    if (!journal?.lessons?.length) return null
    return journal.lessons.find((l: any) => l.id === selectedLessonId) || journal.lessons[journal.lessons.length - 1]
  }, [journal, selectedLessonId])

  const syncLessonFormFromObj = useCallback((les: any) => {
    if (!les) { setLessonForm(null); return }
    setLessonForm({
      id: les.id,
      date: les.date,
      lesson_num: les.lesson_num,
      work_type: les.work_type || 'regular',
      weight: les.weight ?? 1.0,
      topic: les.topic || '',
      curriculum_topic: les.curriculum_topic || '',
      homework: les.homework || '',
      homework_due: les.homework_due || '',
      linked_lesson: les.linked_lesson || '',
      linked_test: les.linked_test || '',
      room: les.room || '',
    })
  }, [])

  // Сбрасываем lessonForm ТОЛЬКО при смене selectedLesson.id (сохраняет несохранённый ввод темы/ДЗ во время выставления оценок!)
  const selectedLessonKey = selectedLesson?.id ?? null
  useEffect(() => {
    syncLessonFormFromObj(selectedLesson)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLessonKey, classroomId])

  // Escape закрывает модалку "Темы и ДЗ"
  useEffect(() => {
    if (!topicsOpen) return
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setTopicsOpen(false) }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [topicsOpen])

  const monthGroups = useMemo(() => {
    const groups: Array<{ label: string; lessons: any[] }> = []
    const months = MONTHS_BY_LANG[lang] || MONTHS_BY_LANG.ru
    for (const l of journal?.lessons || []) {
      const mIdx = Math.max(0, Math.min(11, Number(String(l.date).slice(5, 7)) - 1))
      const label = months[mIdx] || String(l.date).slice(0, 7)
      const last = groups[groups.length - 1]
      if (last && last.label === label) last.lessons.push(l)
      else groups.push({ label, lessons: [l] })
    }
    return groups
  }, [journal, lang])

  const isOwner = !!journal?.classroom?.is_owner
  const minReq = journal?.quarter_info?.min_grades_required || 3

  const attShort = (code: string) => {
    if (code === 'absent') return kt('att_absent')
    if (code === 'late') return kt('att_late')
    if (code === 'sick') return kt('att_sick')
    if (code === 'excused') return kt('att_excused')
    return ''
  }

  // Оптимистичное сохранение клетки + тихое обновление итогов без сброса lessonForm и гонок
  const commitCell = useCallback(async (lessonId: number, studentId: number, payload: {
    grade: number | null; grade2?: number | null; attendance: string; work_type: string; comment: string
  }) => {
    const key = `${lessonId}:${studentId}`
    let g1 = payload.grade
    let g2 = payload.grade2 ?? null
    if (g1 == null && g2 != null) { g1 = g2; g2 = null }
    const att = payload.attendance || ''
    if (att === 'absent' || att === 'sick') { g1 = null; g2 = null }

    setSavingCells(prev => ({ ...prev, [key]: true }))
    // Оптимистично патчим entries, чтобы быстрые клики в режиме штампа не терялись
    setJournal((prev: any) => {
      if (!prev) return prev
      const nextEntries = { ...(prev.entries || {}) }
      if (g1 == null && g2 == null && !att && !payload.comment) {
        delete nextEntries[key]
      } else {
        nextEntries[key] = {
          ...(nextEntries[key] || {}),
          lesson: lessonId,
          student: studentId,
          grade: g1,
          grade2: g2,
          attendance: att,
          work_type: payload.work_type,
          comment: payload.comment,
        }
      }
      return { ...prev, entries: nextEntries }
    })

    try {
      await client.post('/kundoluk/entry_save/', {
        lesson: lessonId,
        student: studentId,
        grade: g1,
        grade2: g2,
        attendance: att,
        work_type: payload.work_type,
        comment: payload.comment,
      })
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null
        loadJournal({ focusId: lessonId, silent: true })
        onMutate?.()
      }, 600)
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка сохранения оценки'), 'error')
      await loadJournal({ focusId: lessonId, silent: true })
    } finally {
      setSavingCells(prev => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }, [loadJournal, onMutate])

  const commitCellRef = useRef(commitCell)
  commitCellRef.current = commitCell

  const onCellClick = (lesson: any, student: any) => {
    setSelectedLessonId(lesson.id)
    if (!isOwner) return
    const key = `${lesson.id}:${student.id}`
    const existing = journal?.entries?.[key]

    if (stampMode) {
      if (stampVal === 'clear') {
        commitCell(lesson.id, student.id, { grade: null, grade2: null, attendance: '', work_type: lesson.work_type || 'regular', comment: '' })
      } else if (['5', '4', '3', '2', '1'].includes(stampVal)) {
        const g = Number(stampVal)
        const clearedAtt = ['absent', 'sick'].includes(existing?.attendance) ? '' : (existing?.attendance || '')
        commitCell(lesson.id, student.id, {
          grade: g,
          grade2: existing?.grade2 ?? null,
          attendance: clearedAtt,
          work_type: stampType || lesson.work_type || 'regular',
          comment: existing?.comment || '',
        })
      } else {
        commitCell(lesson.id, student.id, {
          grade: (stampVal === 'absent' || stampVal === 'sick') ? null : (existing?.grade ?? null),
          grade2: (stampVal === 'absent' || stampVal === 'sick') ? null : (existing?.grade2 ?? null),
          attendance: stampVal,
          work_type: existing?.work_type || lesson.work_type || 'regular',
          comment: existing?.comment || '',
        })
      }
      return
    }

    setActiveCell({ lessonId: lesson.id, studentId: student.id })
    setCellForm({
      grade: existing?.grade ?? null,
      grade2: existing?.grade2 ?? null,
      showSecond: existing?.grade2 != null,
      attendance: existing?.attendance || '',
      work_type: existing?.work_type || lesson.work_type || 'regular',
      comment: existing?.comment || '',
    })
  }

  // Открыть конкретную клетку и синхронизировать cellForm
  const focusCellAt = useCallback((lessonId: number, studentId: number) => {
    const les = (journal?.lessons || []).find((l: any) => l.id === lessonId)
    if (!les) return
    const key = `${lessonId}:${studentId}`
    const existing = journal?.entries?.[key]
    setSelectedLessonId(lessonId)
    setActiveCell({ lessonId, studentId })
    setCellForm({
      grade: existing?.grade ?? null,
      grade2: existing?.grade2 ?? null,
      showSecond: existing?.grade2 != null,
      attendance: existing?.attendance || '',
      work_type: existing?.work_type || les.work_type || 'regular',
      comment: existing?.comment || '',
    })
  }, [journal])

  // Безопасные клавиатурные шорткаты + автопереход вниз по списку учеников + стрелки
  useEffect(() => {
    if (!activeCell || !isOwner) return
    const students: any[] = journal?.students || []
    const lessons: any[] = journal?.lessons || []
    const moveCell = (dRow: number, dCol: number) => {
      const rIdx = students.findIndex(s => s.id === activeCell.studentId)
      const cIdx = lessons.findIndex(l => l.id === activeCell.lessonId)
      if (rIdx < 0 || cIdx < 0) return
      const nextR = Math.max(0, Math.min(students.length - 1, rIdx + dRow))
      const nextC = Math.max(0, Math.min(lessons.length - 1, cIdx + dCol))
      if (nextR !== rIdx || nextC !== cIdx) {
        focusCellAt(lessons[nextC].id, students[nextR].id)
      }
    }
    const advanceRowOrClose = () => {
      const rIdx = students.findIndex(s => s.id === activeCell.studentId)
      if (rIdx >= 0 && rIdx + 1 < students.length) {
        focusCellAt(activeCell.lessonId, students[rIdx + 1].id)
      } else {
        setActiveCell(null)
      }
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape') { setActiveCell(null); return }
      if (e.key === 'ArrowDown') { e.preventDefault(); moveCell(1, 0); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); moveCell(-1, 0); return }
      if (e.key === 'ArrowRight') { e.preventDefault(); moveCell(0, 1); return }
      if (e.key === 'ArrowLeft') { e.preventDefault(); moveCell(0, -1); return }

      const digitMap: Record<string, number> = {
        Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5,
        Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4, Numpad5: 5,
      }
      if (e.code in digitMap) {
        e.preventDefault()
        const g = digitMap[e.code]
        const nextAtt = ['absent', 'sick'].includes(cellForm.attendance) ? '' : cellForm.attendance
        commitCellRef.current(activeCell.lessonId, activeCell.studentId, {
          grade: g,
          grade2: cellForm.showSecond ? cellForm.grade2 : null,
          attendance: nextAtt,
          work_type: cellForm.work_type,
          comment: cellForm.comment,
        })
        advanceRowOrClose()
      } else if (e.code === 'KeyN') {
        e.preventDefault()
        commitCellRef.current(activeCell.lessonId, activeCell.studentId, { grade: null, grade2: null, attendance: 'absent', work_type: cellForm.work_type, comment: cellForm.comment })
        advanceRowOrClose()
      } else if (e.code === 'KeyL') {
        e.preventDefault()
        commitCellRef.current(activeCell.lessonId, activeCell.studentId, { grade: cellForm.grade, grade2: cellForm.grade2, attendance: 'late', work_type: cellForm.work_type, comment: cellForm.comment })
        advanceRowOrClose()
      } else if (e.code === 'KeyS') {
        e.preventDefault()
        commitCellRef.current(activeCell.lessonId, activeCell.studentId, { grade: null, grade2: null, attendance: 'sick', work_type: cellForm.work_type, comment: cellForm.comment })
        advanceRowOrClose()
      } else if (e.code === 'KeyU') {
        e.preventDefault()
        commitCellRef.current(activeCell.lessonId, activeCell.studentId, { grade: cellForm.grade, grade2: cellForm.grade2, attendance: 'excused', work_type: cellForm.work_type, comment: cellForm.comment })
        advanceRowOrClose()
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        commitCellRef.current(activeCell.lessonId, activeCell.studentId, { grade: null, grade2: null, attendance: '', work_type: cellForm.work_type, comment: '' })
        advanceRowOrClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeCell, cellForm, isOwner, journal, focusCellAt])

  const createLesson = async () => {
    if (newBusy) return
    setNewBusy(true)
    try {
      const r = await client.post('/kundoluk/lesson_save/', {
        classroom: classroomId,
        academic_year: academicYear,
        quarter,
        date: newForm.date,
        lesson_num: newForm.lesson_num,
        work_type: newForm.work_type,
        topic: newForm.topic,
        homework: newForm.homework,
      })
      toast('Урок добавлен в журнал', 'success')
      setNewOpen(false)
      setNewForm({ date: todayIso(), lesson_num: 1, work_type: 'regular', topic: '', homework: '' })
      await loadJournal({ focusId: r.data.id })
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка создания урока'), 'error')
    } finally {
      setNewBusy(false)
    }
  }

  const generateLessons = async () => {
    if (genBusy) return
    setGenBusy(true)
    try {
      const r = await client.post('/kundoluk/generate_lessons/', {
        classroom: classroomId,
        academic_year: academicYear,
        quarter,
        start_date: genForm.start_date,
        end_date: genForm.end_date,
        weekdays: genForm.useSchedule ? undefined : genForm.weekdays,
      })
      toast(`Добавлено уроков: ${r.data.created}`, 'success')
      setGenOpen(false)
      await loadJournal()
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка генерации дат'), 'error')
    } finally {
      setGenBusy(false)
    }
  }

  const saveLessonDetails = async () => {
    if (!lessonForm || savingLesson) return
    setSavingLesson(true)
    try {
      const r = await client.post('/kundoluk/lesson_save/', buildLessonPayload(lessonForm))
      syncLessonFormFromObj(r.data)
      toast('Урок, тема и ДЗ сохранены', 'success')
      await loadJournal({ focusId: lessonForm.id, silent: true })
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка сохранения урока'), 'error')
    } finally {
      setSavingLesson(false)
    }
  }

  const deleteLesson = async () => {
    if (!lessonForm?.id || deletingLesson) return
    if (!confirm('Удалить этот урок и все оценки в его колонке?')) return
    setDeletingLesson(true)
    try {
      await client.post('/kundoluk/lesson_delete/', { id: lessonForm.id })
      toast('Урок удалён', 'info')
      setSelectedLessonId(null)
      await loadJournal({ focusId: null })
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка удаления'), 'error')
    } finally {
      setDeletingLesson(false)
    }
  }

  const syncFromTest = async () => {
    if (!lessonForm?.id || syncingTest) return
    setSyncingTest(true)
    try {
      // Используем общий buildLessonPayload, чтобы nullable FK/даты уходили как null, а не ""
      await client.post('/kundoluk/lesson_save/', buildLessonPayload(lessonForm))
      const r = await client.post('/kundoluk/sync_test_grades/', { lesson_id: lessonForm.id })
      toast(`Импортировано оценок из теста: ${r.data.synced} из ${r.data.total_students}`, 'success')
      await loadJournal({ focusId: lessonForm.id, silent: true })
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Ошибка импорта'), 'error')
    } finally {
      setSyncingTest(false)
    }
  }

  const openScheduleCell = async (cell: any) => {
    if (cell.is_cancelled) return
    try {
      const r = await client.post('/kundoluk/open_lesson/', {
        classroom: cell.classroom_id,
        date: cell.date,
        lesson_num: cell.lesson_num,
        subject: cell.subject_id,
        room: cell.room,
        slot_time: cell.slot_time,
        academic_year: academicYear,
        quarter,
      })
      const newLessonId = r.data.lesson.id
      if (cell.classroom_id !== classroomId && onOpenLesson) {
        // Атомарный переход в другой класс через родителя (без вызова устаревшего loadJournal!)
        onOpenLesson(cell.classroom_id, newLessonId)
      } else {
        setSubTab('grid')
        setSelectedLessonId(newLessonId)
        await loadJournal({ focusId: newLessonId })
      }
      onMutate?.()
    } catch (e: any) {
      toast(extractApiError(e, 'Не удалось открыть урок'), 'error')
    }
  }

  return (
    <div className="space-y-4">
      {/* Переключатель: Электронный журнал / Недельное расписание + действия */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setSubTab('grid')}
            className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${subTab === 'grid' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}
          >
            <BookOpen size={14} /> {kt('sub_grid')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${subTab === 'schedule' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}
          >
            <CalendarDays size={14} /> {kt('sub_schedule')}
          </button>
        </div>

        {subTab === 'grid' && (
          <div className="flex flex-wrap items-center gap-2">
            {(journal?.subgroups?.length > 0) && (
              <select
                value={subgroupId}
                aria-label={kt('subgroups')}
                onChange={e => setSubgroupId(e.target.value)}
                className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold dark:text-white"
              >
                <option value="">{kt('all_students')}</option>
                {journal.subgroups.map((sg: any) => (
                  <option key={sg.id} value={sg.id}>{sg.name} ({sg.student_ids?.length || 0})</option>
                ))}
              </select>
            )}
            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={() => { setNewOpen(v => !v); setGenOpen(false) }}
                  className="px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm"
                >
                  <Plus size={14} /> {kt('new_lesson')}
                </button>
                <button
                  type="button"
                  aria-pressed={stampMode}
                  onClick={() => setStampMode(v => !v)}
                  className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${stampMode ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'}`}
                >
                  <Paintbrush size={13} /> {kt('stamp_mode')}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setTopicsOpen(true)}
              className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1 hover:border-indigo-400"
            >
              <ListChecks size={13} /> {kt('topics_list')}
            </button>
            <div ref={moreRef} className="relative">
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen(v => !v)}
                className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold dark:text-slate-200 flex items-center gap-1 hover:border-indigo-400"
              >
                <MoreHorizontal size={14} /> {kt('more_tools')} <ChevronDown size={12} />
              </button>
              {moreOpen && (
                <div className="absolute right-0 mt-1.5 w-52 z-40 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 space-y-1">
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => { setGenOpen(v => !v); setNewOpen(false); setMoreOpen(false) }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <Calendar size={14} className="text-indigo-500" /> {kt('gen_lessons')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false)
                      downloadKundolukCsv({
                        type: 'journal', classroom: classroomId, academic_year: academicYear, quarter,
                        subgroup: subgroupId || undefined,
                      }, `journal-${classroomId}-q${quarter}.csv`, kt('export_error'))
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <Download size={14} className="text-emerald-600" /> Скачать {kt('export_excel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMoreOpen(false); window.print() }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <Printer size={14} className="text-slate-500" /> {kt('print')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ================== НЕДЕЛЬНОЕ РАСПИСАНИЕ ================== */}
      {subTab === 'schedule' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-sm">
          <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => setWeekStart(addDays(weekStart, -7))} className="px-2.5 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 dark:text-white">
                <ChevronLeft size={14} /> {kt('prev_week')}
              </button>
              <button type="button" onClick={() => setWeekStart(todayIso())} className="px-3 py-2 min-h-[38px] rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                {kt('today')}
              </button>
              <button type="button" onClick={() => setWeekStart(addDays(weekStart, 7))} className="px-2.5 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 dark:text-white">
                {kt('next_week')} <ChevronRight size={14} />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label={kt('sub_schedule')}
                value={weekStart}
                onChange={e => { if (e.target.value) setWeekStart(e.target.value) }}
                className="px-3 py-1.5 min-h-[38px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white"
              />
              {sched && <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{formatShortDate(sched.week_start)} — {formatShortDate(sched.week_end)}</span>}
            </div>
          </div>

          {schedLoading ? (
            <div className="skeleton h-48 rounded-xl" />
          ) : schedErr ? (
            <div className="p-8 text-center space-y-2">
              <div className="text-sm text-rose-600 dark:text-rose-400">{schedErr}</div>
              <button type="button" onClick={() => setSchedRetry(n => n + 1)} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                    <th className="p-2.5 text-left border dark:border-slate-700 w-24">Время</th>
                    {(sched?.days || []).map((d: any) => (
                      <th key={d.date} className={`p-2.5 text-left border dark:border-slate-700 ${d.is_today ? 'bg-indigo-50/90 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300' : ''}`}>
                        <div className="font-bold">{WEEKDAYS_FULL[lang][d.weekday]}</div>
                        <div className="text-[11px] opacity-75">{formatShortDate(d.date)}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(sched?.bell_slots || []).map((slot: any) => (
                    <tr key={slot.num} className="align-top">
                      <td className="p-2 border dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 font-semibold text-slate-500 dark:text-slate-400">
                        <div className="text-slate-800 dark:text-slate-200 font-bold">{kt('lesson_short')}{slot.num}</div>
                        <div className="text-[10px]">{slot.time}</div>
                      </td>
                      {(sched?.days || []).map((d: any) => {
                        const items = (sched?.cells || []).filter((c: any) => c.date === d.date && c.lesson_num === slot.num)
                        return (
                          <td key={d.date} className={`p-1.5 border dark:border-slate-700 min-w-[120px] ${d.is_today ? 'bg-indigo-50/20 dark:bg-indigo-950/15' : ''}`}>
                            <div className="space-y-1.5">
                              {items.map((c: any, idx: number) => (
                                <button
                                  key={`${c.classroom_id}-${idx}`}
                                  type="button"
                                  disabled={!!c.is_cancelled}
                                  onClick={() => openScheduleCell(c)}
                                  className={`w-full text-left p-2 rounded-xl border transition group ${c.is_cancelled ? 'border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/40 opacity-60 cursor-not-allowed' : 'border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-indigo-400 hover:shadow-sm'}`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className={`font-bold truncate ${c.is_cancelled ? 'line-through text-slate-500' : 'text-indigo-700 dark:text-indigo-300 group-hover:underline'}`}>{c.subject_name || '—'}</span>
                                    {c.graded_count > 0 && <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">{c.graded_count}</span>}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.classroom_color || '#3B82F6' }} />
                                    <span className="truncate font-semibold">{c.classroom_title}</span>
                                    {c.room && <span className="ml-auto text-[10px] text-amber-600 dark:text-amber-400">{kt('room_short')}{c.room}</span>}
                                  </div>
                                  {c.topic && <div className="text-[10px] text-slate-400 truncate mt-0.5">{c.topic}</div>}
                                  {c.is_substitution && !c.is_cancelled && <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">Замена</span>}
                                </button>
                              ))}
                            </div>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================== ЭЛЕКТРОННЫЙ ЖУРНАЛ ================== */}
      {subTab === 'grid' && (
        <>
          {/* Быстрая форма добавления урока */}
          {isOwner && newOpen && (
            <div className="print:hidden bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5"><Plus size={15} /> {kt('new_lesson')}</div>
                <button type="button" onClick={() => setNewOpen(false)} aria-label={kt('close')} className="p-1.5 rounded-lg text-slate-500 hover:bg-indigo-100 dark:hover:bg-indigo-900/40"><X size={16} /></button>
              </div>
              <div className="grid sm:grid-cols-4 gap-2.5">
                <input type="date" aria-label="Дата" value={newForm.date} onChange={e => setNewForm(f => ({ ...f, date: e.target.value }))}
                  className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white" />
                <select aria-label="Номер урока" value={newForm.lesson_num} onChange={e => setNewForm(f => ({ ...f, lesson_num: Number(e.target.value) }))}
                  className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{kt('lesson_short')}{n}</option>)}
                </select>
                <select aria-label={kt('work_type_label')} value={newForm.work_type} onChange={e => setNewForm(f => ({ ...f, work_type: e.target.value }))}
                  className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white">
                  {(workTypes || []).map((w: any) => (
                    <option key={w.key} value={w.key}>{workTypeLabel(w.key, lang)} ({w.weight}×)</option>
                  ))}
                </select>
                <input aria-label={kt('topic_label')} value={newForm.topic} onChange={e => setNewForm(f => ({ ...f, topic: e.target.value }))} placeholder={kt('topic_ph')}
                  className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white" />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={createLesson} disabled={newBusy} className="px-4 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50">{newBusy ? '…' : kt('save')}</button>
                <button type="button" onClick={() => setNewOpen(false)} className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-800 border dark:border-slate-700 text-xs font-semibold dark:text-slate-200">{kt('cancel')}</button>
              </div>
            </div>
          )}

          {/* Быстрая генерация дат уроков */}
          {isOwner && genOpen && (
            <div className="print:hidden bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm dark:text-white flex items-center gap-1.5"><Calendar size={15} className="text-indigo-600" /> {kt('gen_lessons')}</div>
                <button type="button" onClick={() => setGenOpen(false)} aria-label={kt('close')} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"><X size={16} /></button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs font-semibold dark:text-slate-300 flex items-center gap-1.5">
                  С <input type="date" value={genForm.start_date} onChange={e => setGenForm(f => ({ ...f, start_date: e.target.value }))} className="px-2.5 py-1.5 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="text-xs font-semibold dark:text-slate-300 flex items-center gap-1.5">
                  По <input type="date" value={genForm.end_date} onChange={e => setGenForm(f => ({ ...f, end_date: e.target.value }))} className="px-2.5 py-1.5 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="text-xs font-semibold dark:text-slate-300 flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={genForm.useSchedule} onChange={e => setGenForm(f => ({ ...f, useSchedule: e.target.checked }))} />
                  Брать дни из расписания класса
                </label>
              </div>
              {!genForm.useSchedule && (
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6].map(wd => {
                    const on = genForm.weekdays.includes(wd)
                    return (
                      <button
                        key={wd}
                        type="button"
                        onClick={() => setGenForm(f => ({ ...f, weekdays: on ? f.weekdays.filter(x => x !== wd) : [...f.weekdays, wd] }))}
                        className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
                      >
                        {WEEKDAYS_SHORT[lang][wd]}
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={generateLessons} disabled={genBusy} className="px-4 py-2 min-h-[38px] rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">{genBusy ? '…' : kt('gen_lessons')}</button>
                <button type="button" onClick={() => setGenOpen(false)} className="px-3 py-2 min-h-[38px] rounded-xl bg-white dark:bg-slate-800 border dark:border-slate-700 text-xs dark:text-slate-200">{kt('cancel')}</button>
              </div>
            </div>
          )}

          {/* Панель быстрого штампа (Кисть-штамп) */}
          {isOwner && stampMode && (
            <div className="print:hidden bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1"><Paintbrush size={13} /> {kt('stamp_mode')}:</span>
              {['5', '4', '3', '2', '1'].map(v => (
                <button key={v} type="button" onClick={() => setStampVal(v)}
                  className={`w-10 h-10 sm:w-9 sm:h-9 rounded-lg text-sm font-extrabold border transition ${gradePillClass(v)} ${stampVal === v ? 'ring-2 ring-emerald-600 scale-105' : 'opacity-75 hover:opacity-100'}`}>
                  {v}
                </button>
              ))}
              <div className="w-px h-6 bg-emerald-200 dark:bg-emerald-800 mx-0.5" />
              {[
                { k: 'absent', l: kt('att_absent') },
                { k: 'late', l: kt('att_late') },
                { k: 'sick', l: kt('att_sick') },
                { k: 'excused', l: kt('att_excused') },
              ].map(a => (
                <button key={a.k} type="button" onClick={() => setStampVal(a.k)}
                  className={`px-3 h-10 sm:h-9 rounded-lg text-xs font-bold border transition ${attendanceBadgeClass(a.k)} ${stampVal === a.k ? 'ring-2 ring-emerald-600 scale-105' : 'opacity-75 hover:opacity-100'}`}>
                  {a.l}
                </button>
              ))}
              <button type="button" onClick={() => setStampVal('clear')}
                className={`px-3 h-10 sm:h-9 rounded-lg text-xs font-bold border bg-white dark:bg-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600 ${stampVal === 'clear' ? 'ring-2 ring-rose-500' : ''}`}>
                ✕ {kt('clear')}
              </button>
              <select aria-label={kt('work_type_label')} value={stampType} onChange={e => setStampType(e.target.value)}
                className="sm:ml-auto px-2.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs font-semibold dark:text-white">
                {(workTypes || []).map((w: any) => (
                  <option key={w.key} value={w.key}>{workTypeLabel(w.key, lang)} ({w.weight}×)</option>
                ))}
              </select>
            </div>
          )}

          {/* Быстрый поиск ученика в журнале */}
          {(journal?.students?.length || 0) > 6 && (
            <div className="print:hidden flex items-center gap-2">
              <input
                value={studentQuery}
                onChange={e => setStudentQuery(e.target.value)}
                placeholder="Поиск ученика по ФИО..."
                className="w-full sm:w-64 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white"
              />
              {studentQuery && (
                <button type="button" onClick={() => setStudentQuery('')} className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white font-semibold">Сбросить</button>
              )}
            </div>
          )}

          {/* Главная сетка электронного журнала */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            {loading && !journal ? (
              <div className="p-8"><div className="skeleton h-40 rounded-xl" /></div>
            ) : error && !journal ? (
              <div className="p-10 text-center space-y-3">
                <div className="text-sm text-rose-600 dark:text-rose-400">{error}</div>
                <button type="button" onClick={() => loadJournal()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">{kt('retry')}</button>
              </div>
            ) : !journal?.students?.length ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                В этом классе пока нет учеников. Добавьте их в разделе «Классы → Участники».
              </div>
            ) : !journal?.lessons?.length ? (
              <div className="p-8 sm:p-10 text-center space-y-3">
                <div className="font-bold text-sm text-slate-800 dark:text-white">В этой четверти пока нет уроков в журнале</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Добавьте один урок вручную или заполните даты автоматически — после этого появятся колонки, и можно будет выставлять оценки в 1 клик.
                </p>
                {isOwner && (
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button type="button" onClick={() => setNewOpen(true)} className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"><Plus size={14} /> {kt('new_lesson')}</button>
                    <button type="button" onClick={() => setGenOpen(true)} className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5"><Calendar size={14} /> {kt('gen_lessons')}</button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto relative">
                {/* w-max min-w-full предотвращает растягивание закреплённых колонок при малом числе уроков;
                    правые итоги закреплены ТОЛЬКО на md+ (на мобильном 390px все колонки уроков видны и листаются свободно!) */}
                <table className="w-max min-w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-indigo-600 text-white">
                      <th rowSpan={2} className="sticky left-0 z-20 bg-indigo-600 p-2 text-center border-r border-indigo-500 w-[34px] min-w-[34px] max-w-[34px]">№</th>
                      <th rowSpan={2} className="sticky left-[34px] z-20 bg-indigo-600 p-2 text-left border-r border-indigo-500 w-[132px] min-w-[132px] max-w-[132px] sm:w-[180px] sm:min-w-[180px] sm:max-w-[180px]">{kt('col_student')}</th>
                      {monthGroups.map((mg, i) => (
                        <th key={i} colSpan={mg.lessons.length} className="py-1.5 px-2 text-center font-bold border-r border-indigo-500 tracking-wide whitespace-nowrap">
                          {mg.label}
                        </th>
                      ))}
                      <th rowSpan={2} className="md:sticky md:right-[210px] z-20 bg-indigo-700 p-1.5 text-center border-l border-indigo-500 w-[56px] min-w-[56px] max-w-[56px] whitespace-nowrap" title={kt('need_min_3')}>{kt('col_count')}</th>
                      <th rowSpan={2} className="md:sticky md:right-[138px] z-20 bg-indigo-700 p-1.5 text-center border-l border-indigo-500 w-[72px] min-w-[72px] max-w-[72px] whitespace-nowrap">{kt('col_avg')}</th>
                      <th rowSpan={2} className="md:sticky md:right-[64px] z-20 bg-indigo-700 p-1.5 text-center border-l border-indigo-500 w-[74px] min-w-[74px] max-w-[74px] whitespace-nowrap">{kt('col_forecast')}</th>
                      <th rowSpan={2} className="md:sticky md:right-0 z-20 bg-indigo-800 p-1.5 text-center border-l border-indigo-500 w-[64px] min-w-[64px] max-w-[64px] whitespace-nowrap">{kt('col_quarter')}</th>
                    </tr>
                    <tr className="bg-indigo-500 text-white">
                      {journal.lessons.map((l: any) => {
                        const isSel = selectedLesson?.id === l.id
                        const wtBadge = workTypeShort(l.work_type, lang)
                        return (
                          <th
                            key={l.id}
                            className={`p-0 text-center border-r border-indigo-400/50 w-[54px] min-w-[54px] transition ${isSel ? 'bg-emerald-500 text-white shadow-inner' : 'hover:bg-indigo-400/60'}`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedLessonId(l.id)}
                              title={`${l.date} · ${kt('lesson_short')}${l.lesson_num}${l.topic ? '\n' + l.topic : ''}`}
                              className="w-full h-full px-1 py-1.5 flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                              <span className="font-extrabold text-[13px] leading-tight">{String(l.date).slice(8, 10)}</span>
                              <span className="text-[9px] leading-none opacity-90 mt-0.5">
                                {wtBadge ? <span className="px-1 rounded bg-white/25 font-bold">{wtBadge}</span> : <span>{kt('lesson_short')}{l.lesson_num}</span>}
                              </span>
                            </button>
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {journal.students.filter((stu: any) => !studentQuery.trim() || String(stu.full_name || '').toLowerCase().includes(studentQuery.trim().toLowerCase())).map((stu: any, idx: number) => {
                      const st = journal.student_stats?.[String(stu.id)] || {}
                      const qg = st.quarter_grade || {}
                      const qgVal = qg.grade ?? (qg.special_code ? qg.special_code.toUpperCase() : '')
                      const lowGrades = (st.grades_count || 0) < minReq
                      return (
                        <tr key={stu.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                          <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 p-2 text-center text-slate-500 dark:text-slate-400 border-r dark:border-slate-800 font-semibold w-[34px] min-w-[34px] max-w-[34px]">
                            {idx + 1}
                          </td>
                          <td className="sticky left-[34px] z-10 bg-white dark:bg-slate-900 p-2 border-r dark:border-slate-800 font-semibold text-slate-800 dark:text-slate-100 truncate w-[132px] min-w-[132px] max-w-[132px] sm:w-[180px] sm:min-w-[180px] sm:max-w-[180px]" title={stu.full_name}>
                            {stu.full_name}
                          </td>
                          {journal.lessons.map((l: any) => {
                            const key = `${l.id}:${stu.id}`
                            const e = journal.entries?.[key]
                            const isSelCol = selectedLesson?.id === l.id
                            const isActive = activeCell?.lessonId === l.id && activeCell?.studentId === stu.id
                            const isBusy = !!savingCells[key]
                            const hasDual = e?.grade != null && e?.grade2 != null
                            const cellLabel = `${stu.full_name}, ${formatShortDate(l.date)}${e?.grade != null ? `: ${hasDual ? `${e.grade}/${e.grade2}` : e.grade}` : ''}${e?.attendance ? ` (${attShort(e.attendance)})` : ''}`
                            return (
                              <td
                                key={l.id}
                                className={`p-0.5 text-center border-r border-slate-100 dark:border-slate-800 relative w-[54px] min-w-[54px] ${isSelCol ? 'bg-emerald-50/55 dark:bg-emerald-950/25' : ''} ${isActive ? 'ring-2 ring-inset ring-indigo-500 z-[5]' : ''}`}
                              >
                                <button
                                  type="button"
                                  disabled={!isOwner}
                                  aria-label={cellLabel}
                                  onClick={() => onCellClick(l, stu)}
                                  className={`w-full min-h-[38px] flex items-center justify-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${isOwner ? 'cursor-pointer hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30' : 'cursor-default'} ${isBusy ? 'opacity-60' : ''}`}
                                >
                                  {e?.grade != null ? (
                                    <span className="inline-flex flex-col items-center gap-0.5">
                                      <span className={`px-1.5 py-0.5 rounded-lg border font-extrabold text-[12px] leading-tight min-w-[26px] ${gradePillClass(e.grade)}`}>
                                        {hasDual ? `${e.grade}/${e.grade2}` : e.grade}
                                      </span>
                                      {e.attendance && (
                                        <span className={`px-1 rounded text-[9px] font-bold border ${attendanceBadgeClass(e.attendance)}`}>
                                          {attShort(e.attendance)}
                                        </span>
                                      )}
                                    </span>
                                  ) : e?.attendance ? (
                                    <span className={`inline-block px-1.5 py-0.5 rounded-lg border font-bold text-[11px] ${attendanceBadgeClass(e.attendance)}`}>
                                      {attShort(e.attendance)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 dark:text-slate-600 select-none">·</span>
                                  )}
                                </button>
                                {e?.comment && (
                                  <span className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-indigo-500" title={e.comment} />
                                )}
                              </td>
                            )
                          })}
                          {/* Правые итоговые колонки: 100% непрозрачный фон + точные пиксельные ширины */}
                          <td className="md:sticky md:right-[210px] z-10 bg-slate-50 dark:bg-slate-900 p-1.5 text-center border-l dark:border-slate-800 w-[56px] min-w-[56px] max-w-[56px]">
                            <span
                              title={lowGrades ? `${kt('need_min_3')} (${st.grades_count || 0}/${minReq})` : ''}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-bold text-[11px] ${lowGrades ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300' : 'text-slate-600 dark:text-slate-300'}`}
                            >
                              {st.grades_count || 0}
                              {lowGrades && <AlertTriangle size={10} />}
                            </span>
                          </td>
                          <td className="md:sticky md:right-[138px] z-10 bg-slate-50 dark:bg-slate-900 p-1.5 text-center border-l dark:border-slate-800 font-bold text-slate-800 dark:text-slate-100 w-[72px] min-w-[72px] max-w-[72px] tabular-nums">
                            {st.weighted_avg != null ? st.weighted_avg.toFixed(2) : '—'}
                          </td>
                          <td className="md:sticky md:right-[64px] z-10 bg-slate-50 dark:bg-slate-900 p-1.5 text-center border-l dark:border-slate-800 w-[74px] min-w-[74px] max-w-[74px]">
                            {st.suggested_grade ? (
                              <span className={`inline-block px-2 py-0.5 rounded-lg border font-extrabold text-xs ${gradePillClass(st.suggested_grade)}`}>{st.suggested_grade}</span>
                            ) : <span className="text-slate-400">—</span>}
                          </td>
                          <td className="md:sticky md:right-0 z-10 bg-indigo-50 dark:bg-indigo-950 p-1.5 text-center border-l dark:border-slate-800 w-[64px] min-w-[64px] max-w-[64px]">
                            {qgVal ? (
                              <span className={`inline-block px-2 py-0.5 rounded-lg border font-extrabold text-xs ${gradePillClass(qgVal)}`}>{qgVal}</span>
                            ) : <span className="text-slate-400">—</span>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="print:hidden px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-t dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-600 dark:text-slate-300">{stampMode ? kt('stamp_hint') : kt('inline_hint')}</span>
                <span className="flex items-center gap-1"><AlertTriangle size={12} className="text-amber-500 shrink-0" /> {kt('need_min_3')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px]">
                <span className="font-bold text-slate-600 dark:text-slate-300">Обозначения:</span>
                <span><b className="text-rose-600 dark:text-rose-400">{kt('att_absent')}</b> — не был</span>
                <span><b className="text-amber-600 dark:text-amber-400">{kt('att_late')}</b> — опоздал</span>
                <span><b className="text-sky-600 dark:text-sky-400">{kt('att_sick')}</b> — болел</span>
                <span><b className="text-emerald-600 dark:text-emerald-400">{kt('att_excused')}</b> — уважительная</span>
              </div>
            </div>
          </div>

          {/* Инлайн-панель редактирования выбранной клетки */}
          {isOwner && activeCell && (() => {
            const stu = journal?.students?.find((s: any) => s.id === activeCell.studentId)
            const les = journal?.lessons?.find((l: any) => l.id === activeCell.lessonId)
            if (!stu || !les) return null
            return (
              <div className="print:hidden sticky bottom-2 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur rounded-2xl border-2 border-indigo-500 p-3.5 sm:p-4 shadow-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm dark:text-white truncate">{stu.full_name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {formatShortDate(les.date)} · {kt('lesson_short')}{les.lesson_num}{les.topic ? ` · ${les.topic}` : ''}
                      <span className="hidden sm:inline text-slate-400"> · Клавиши: 1–5 оценка, N пропуск, ↑↓ переход</span>
                    </div>
                  </div>
                  <button type="button" onClick={() => setActiveCell(null)} aria-label={kt('close')} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"><X size={16} /></button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{kt('grade_label')}:</span>
                  {[5, 4, 3, 2, 1].map(g => (
                    <button key={g} type="button"
                      onClick={() => setCellForm(f => ({
                        ...f,
                        grade: f.grade === g ? null : g,
                        attendance: ['absent', 'sick'].includes(f.attendance) ? '' : f.attendance,
                      }))}
                      className={`w-10 h-10 rounded-xl font-extrabold text-sm border transition ${gradePillClass(g)} ${cellForm.grade === g ? 'ring-2 ring-indigo-600 scale-105' : 'opacity-70 hover:opacity-100'}`}>
                      {g}
                    </button>
                  ))}
                  <button type="button"
                    onClick={() => setCellForm(f => ({ ...f, showSecond: !f.showSecond, grade2: !f.showSecond ? f.grade2 : null }))}
                    className={`px-3 h-10 rounded-xl text-xs font-bold border ${cellForm.showSecond ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}>
                    {kt('second_grade')}
                  </button>
                  {cellForm.showSecond && (
                    <div className="flex items-center gap-1 pl-1">
                      <span className="text-xs font-bold text-slate-400">/</span>
                      {[5, 4, 3, 2, 1].map(g => (
                        <button key={g} type="button"
                          onClick={() => setCellForm(f => ({
                            ...f,
                            grade: f.grade ?? g,
                            grade2: f.grade != null ? (f.grade2 === g ? null : g) : null,
                            attendance: ['absent', 'sick'].includes(f.attendance) ? '' : f.attendance,
                          }))}
                          className={`w-9 h-9 rounded-lg font-bold text-xs border ${gradePillClass(g)} ${cellForm.grade2 === g ? 'ring-2 ring-indigo-600' : 'opacity-70'}`}>
                          {g}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{kt('attendance_rep')}:</span>
                  {[
                    { k: 'absent', l: kt('att_absent_full') },
                    { k: 'late', l: kt('att_late_full') },
                    { k: 'sick', l: kt('att_sick_full') },
                    { k: 'excused', l: kt('att_excused_full') },
                  ].map(a => (
                    <button key={a.k} type="button"
                      onClick={() => setCellForm(f => {
                        const nextAtt = f.attendance === a.k ? '' : a.k
                        const clearG = nextAtt === 'absent' || nextAtt === 'sick'
                        return { ...f, attendance: nextAtt, grade: clearG ? null : f.grade, grade2: clearG ? null : f.grade2 }
                      })}
                      className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border ${attendanceBadgeClass(a.k)} ${cellForm.attendance === a.k ? 'ring-2 ring-indigo-600' : 'opacity-75 hover:opacity-100'}`}>
                      {a.l}
                    </button>
                  ))}
                  <select aria-label={kt('work_type_label')} value={cellForm.work_type} onChange={e => setCellForm(f => ({ ...f, work_type: e.target.value }))}
                    className="sm:ml-auto px-3 py-2 min-h-[38px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold dark:text-white">
                    {(workTypes || []).map((w: any) => (
                      <option key={w.key} value={w.key}>{workTypeLabel(w.key, lang)} ({w.weight}×)</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    aria-label={kt('comment_ph')}
                    value={cellForm.comment}
                    onChange={e => setCellForm(f => ({ ...f, comment: e.target.value }))}
                    placeholder={kt('comment_ph')}
                    className="flex-1 min-w-[200px] px-3 py-2 min-h-[40px] rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      commitCell(activeCell.lessonId, activeCell.studentId, {
                        grade: cellForm.grade,
                        grade2: cellForm.showSecond ? cellForm.grade2 : null,
                        attendance: cellForm.attendance,
                        work_type: cellForm.work_type,
                        comment: cellForm.comment,
                      })
                      setActiveCell(null)
                    }}
                    className="px-4 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Check size={14} /> {kt('save')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitCell(activeCell.lessonId, activeCell.studentId, { grade: null, grade2: null, attendance: '', work_type: cellForm.work_type, comment: '' })
                      setActiveCell(null)
                    }}
                    className="px-3 py-2 min-h-[40px] rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold"
                  >
                    {kt('clear')}
                  </button>
                </div>
              </div>
            )
          })()}

          {/* Панель выбранного урока: Тема / КТП / ДЗ / Интеграция с уроками и тестами EduPlatform */}
          {lessonForm && (
            <div className="print:hidden bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold shrink-0">
                    {formatShortDate(lessonForm.date)} · {kt('lesson_short')}{lessonForm.lesson_num}
                  </span>
                  <h3 className="font-bold text-sm dark:text-white truncate">{kt('lesson_details')}</h3>
                </div>
                {isOwner && (() => {
                  const lessonDirty = !!selectedLesson && (
                    (lessonForm.topic || '') !== (selectedLesson.topic || '') ||
                    (lessonForm.homework || '') !== (selectedLesson.homework || '') ||
                    (lessonForm.homework_due || '') !== (selectedLesson.homework_due || '') ||
                    (lessonForm.work_type || 'regular') !== (selectedLesson.work_type || 'regular')
                  )
                  return (
                  <div className="flex items-center gap-2">
                    {lessonDirty && (
                      <span className="px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
                        Не сохранено
                      </span>
                    )}
                    <button type="button" onClick={saveLessonDetails} disabled={savingLesson}
                      className="px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50">
                      <Save size={13} /> {savingLesson ? '…' : kt('save')}
                    </button>
                    <button type="button" onClick={deleteLesson} disabled={deletingLesson} aria-label={kt('delete')}
                      className="p-2 min-w-[38px] min-h-[38px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center" title={kt('delete')}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                  )
                })()}
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                <div className="space-y-2.5">
                  {isOwner && (journal?.curriculum_topics?.length > 0) && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                        <Sparkles size={12} className="text-indigo-500" /> {kt('ktp_pick')}
                      </label>
                      <select
                        aria-label={kt('ktp_pick')}
                        value={lessonForm.curriculum_topic}
                        onChange={e => {
                          const tid = e.target.value
                          const tp = journal.curriculum_topics.find((x: any) => String(x.id) === tid)
                          setLessonForm((f: any) => ({ ...f, curriculum_topic: tid, topic: tp ? tp.title : f.topic }))
                        }}
                        className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                      >
                        <option value="">{kt('ktp_none')}</option>
                        {journal.curriculum_topics.map((t: any) => (
                          <option key={t.id} value={t.id}>{t.grade ? `${t.grade} кл. ` : ''}№{t.num}. {t.title}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">{kt('topic_label')}</label>
                    <input
                      value={lessonForm.topic}
                      disabled={!isOwner}
                      onChange={e => setLessonForm((f: any) => ({ ...f, topic: e.target.value }))}
                      placeholder={kt('topic_ph')}
                      className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white disabled:opacity-70"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">{kt('work_type_label')}</label>
                      <select
                        aria-label={kt('work_type_label')}
                        value={lessonForm.work_type}
                        disabled={!isOwner}
                        onChange={e => {
                          const wt = e.target.value
                          const meta = (workTypes || []).find((x: any) => x.key === wt)
                          setLessonForm((f: any) => ({ ...f, work_type: wt, weight: meta?.weight ?? 1.0 }))
                        }}
                        className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white"
                      >
                        {(workTypes || []).map((w: any) => (
                          <option key={w.key} value={w.key}>{workTypeLabel(w.key, lang)} ({w.weight}×)</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">{kt('weight_label')}</label>
                      <input
                        type="number" step="0.5" min="0.5" max="5"
                        aria-label={kt('weight_label')}
                        disabled={!isOwner}
                        value={lessonForm.weight}
                        onChange={e => setLessonForm((f: any) => ({ ...f, weight: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-xs dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{kt('hw_label')}</label>
                      <label className="text-[11px] text-slate-400 flex items-center gap-1">
                        {kt('hw_due')}:
                        <input type="date" disabled={!isOwner} value={lessonForm.homework_due} onChange={e => setLessonForm((f: any) => ({ ...f, homework_due: e.target.value }))}
                          className="px-1.5 py-0.5 rounded border dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] dark:text-white" />
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={!isOwner}
                      value={lessonForm.homework}
                      onChange={e => setLessonForm((f: any) => ({ ...f, homework: e.target.value }))}
                      placeholder={kt('hw_ph')}
                      className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:text-white disabled:opacity-70"
                    />
                  </div>
                  {isOwner && (
                    <div className="grid sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">{kt('attach_lesson')}</label>
                        <select aria-label={kt('attach_lesson')} value={lessonForm.linked_lesson} onChange={e => setLessonForm((f: any) => ({ ...f, linked_lesson: e.target.value }))}
                          className="w-full px-2.5 py-2 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white">
                          <option value="">{kt('none_opt')}</option>
                          {(journal?.teacher_lessons || []).map((l: any) => <option key={l.id} value={l.id}>{l.title}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">{kt('attach_test')}</label>
                        <div className="flex gap-1">
                          <select aria-label={kt('attach_test')} value={lessonForm.linked_test} onChange={e => setLessonForm((f: any) => ({ ...f, linked_test: e.target.value }))}
                            className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white">
                            <option value="">{kt('none_opt')}</option>
                            {(journal?.teacher_tests || []).map((t: any) => <option key={t.id} value={t.id}>{t.title}</option>)}
                          </select>
                          {lessonForm.linked_test && (
                            <button
                              type="button"
                              onClick={syncFromTest}
                              disabled={syncingTest}
                              title={kt('sync_test')}
                              className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
                            >
                              {syncingTest ? <RefreshCw size={12} className="animate-spin" /> : <FlaskConical size={12} />}
                              {kt('import_btn')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Модалка: Хронологический список тем и ДЗ */}
      {topicsOpen && (
        <div role="dialog" aria-modal="true" aria-label={kt('topics_list')} className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setTopicsOpen(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 w-full max-w-3xl max-h-[82vh] flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="font-bold text-base dark:text-white flex items-center gap-2"><ListChecks size={18} className="text-indigo-600" /> {kt('topics_list')}</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadKundolukCsv({ type: 'topics', classroom: classroomId, academic_year: academicYear, quarter }, `topics-${classroomId}-q${quarter}.csv`, kt('export_error'))}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1"
                >
                  <Download size={13} /> {kt('export_excel')}
                </button>
                <button type="button" onClick={() => setTopicsOpen(false)} aria-label={kt('close')} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"><X size={18} /></button>
              </div>
            </div>
            <div className="overflow-auto p-4">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-400 border-b dark:border-slate-800">
                    <th className="p-2">№</th><th className="p-2">Дата</th><th className="p-2">{kt('work_type_label')}</th><th className="p-2">{kt('topic_label')}</th><th className="p-2">{kt('hw_label')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(journal?.lessons || []).map((l: any, idx: number) => (
                    <tr key={l.id} className="border-b dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="p-2 text-slate-400">{idx + 1}</td>
                      <td className="p-2 font-semibold whitespace-nowrap dark:text-white">{formatShortDate(l.date)} <span className="text-slate-400">{kt('lesson_short')}{l.lesson_num}</span></td>
                      <td className="p-2 whitespace-nowrap text-slate-600 dark:text-slate-300">{workTypeLabel(l.work_type, lang)} ({l.weight}×)</td>
                      <td className="p-2 dark:text-slate-200">{l.topic || <span className="text-slate-400">—</span>}</td>
                      <td className="p-2 dark:text-slate-300">{l.homework || <span className="text-slate-400">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
