import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import client, { mediaUrl } from '../api/client'
import {
  GraduationCap, Megaphone, ClipboardList, Users, BarChart3, Copy, Check, Plus, Clock,
  ExternalLink, MessageSquare, Send, Sparkles, Share2, Video, PenLine, FlaskConical,
  BookOpen, X, Wallet, Lock, CalendarCheck, CalendarDays, TrendingUp, Trash2, Settings,
  Medal, Download, Trophy, Camera, Paperclip, FileText, ZoomIn, ZoomOut, ChevronLeft,
  ChevronRight, Loader2, Box, Languages, Code2, Image as ImageIcon,
} from 'lucide-react'
import { useLang } from '../context/LangContext'
import { toast } from '../context/UIContext'
import AttendancePanel from '../components/AttendancePanel'
import SchedulePanel from '../components/SchedulePanel'
import ProgressTab from '../components/ProgressTab'
import ClassroomLeaderboard from '../components/ClassroomLeaderboard'
import QuizBuilder from '../components/ClassroomQuizBuilder'
import { LAB3D_CATALOG_META } from './labs3d/components/LabLMSBar'
import { TABLE_IMPORT_ACCEPT, parseImportedTableFile } from '../utils/tableImport'
import { playUiSound } from '../utils/sound'
import { AI_FEATURES } from '../utils/features'
import { getRole } from '../utils/role'

type HwAttachment = {
  url: string
  name: string
  mime: string
  size: number
}

const DUO_COURSE_OPTIONS = [
  { slug: 'kyrgyz', emoji: '🇰🇬', ru: 'Кыргызский язык (A1 → C2)', kg: 'Кыргыз тили (A1 → C2)', en: 'Kyrgyz Language (A1 → C2)' },
  { slug: 'english', emoji: '🇬🇧', ru: 'Английский язык (A1 → C2)', kg: 'Англис тили (A1 → C2)', en: 'English Language (A1 → C2)' },
  { slug: 'python', emoji: '🐍', ru: 'Python (интерактивный курс)', kg: 'Python (интерактивдүү курс)', en: 'Python (interactive course)' },
] as const

const CODE_LANG_OPTIONS = [
  { slug: 'python', label: 'Python' },
  { slug: 'javascript', label: 'JavaScript' },
  { slug: 'html', label: 'HTML' },
  { slug: 'css', label: 'CSS' },
  { slug: 'sql', label: 'SQL (PostgreSQL)' },
] as const

const CLS_LOCAL = {
  ru: {
    writeTeacher: 'Написать преподавателю',
    writeShort: 'Написать',
    teacherRole: 'Преподаватель',
    attachTitle: 'Прикрепить фото тетради / файл',
    attachHint: 'JPEG, PNG, WebP или PDF · до 6 файлов (фото сжимаются автоматически для экономии трафика)',
    takePhoto: 'Фото с камеры',
    chooseFile: 'Выбрать фото / PDF',
    uploading: 'Сжимаем и загружаем…',
    maxFilesErr: 'Максимум 6 файлов на одну сдачу',
    needAnswerOrFile: 'Напишите ответ или прикрепите фото тетради / PDF',
    studentPhotos: 'Фото тетради / файлы ученика',
    pageOf: (i: number, n: number) => `Страница ${i} из ${n}`,
    zoomIn: 'Увеличить',
    zoomOut: 'Обычный размер',
    openPdf: 'Открыть PDF',
    kindLab3d: '3D-лаборатория',
    kindDuo: 'Интерактивный курс',
    kindCode: 'Задача по коду',
    pickLab3d: 'Выберите 3D-лабораторию или симулятор',
    pickDuo: 'Выберите интерактивный курс',
    duoLevelPh: 'Номер уровня (необязательно, например 5)',
    codeLangLabel: 'Язык программирования',
    codeTaskOpt: 'Привязать задачу из редактора (необязательно)',
    customTitlePh: 'Название задания (необязательно — заполнится автоматически)',
    openLabBtn: 'Открыть лабораторию',
    openDuoBtn: 'Открыть курс',
    openCodeBtn: 'Открыть редактор кода',
    attachedCount: (n: number) => `📎 ${n} ф.`,
  },
  kg: {
    writeTeacher: 'Мугалимге жазуу',
    writeShort: 'Жазуу',
    teacherRole: 'Мугалим',
    attachTitle: 'Дептердин сүрөтүн / файл тиркөө',
    attachHint: 'JPEG, PNG, WebP же PDF · 6 файлга чейин (трафикти үнөмдөө үчүн сүрөт автоматтык кысылат)',
    takePhoto: 'Камерадан тартуу',
    chooseFile: 'Сүрөт / PDF тандоо',
    uploading: 'Кысып жүктөп жатабыз…',
    maxFilesErr: 'Бир тапшырууга эң көп 6 файл',
    needAnswerOrFile: 'Жооп жазыңыз же дептердин сүрөтүн / PDF тиркеңиз',
    studentPhotos: 'Окуучунун дептер сүрөттөрү / файлдары',
    pageOf: (i: number, n: number) => `${n} ичинен ${i}-бет`,
    zoomIn: 'Чоңойтуу',
    zoomOut: 'Кадимки өлчөм',
    openPdf: 'PDF ачуу',
    kindLab3d: '3D-лаборатория',
    kindDuo: 'Интерактивдүү курс',
    kindCode: 'Код тапшырмасы',
    pickLab3d: '3D-лабораторияны же симуляторду тандаңыз',
    pickDuo: 'Интерактивдүү курсту тандаңыз',
    duoLevelPh: 'Деңгээл номери (милдеттүү эмес, мис. 5)',
    codeLangLabel: 'Программалоо тили',
    codeTaskOpt: 'Редактордон тапшырма байлоо (милдеттүү эмес)',
    customTitlePh: 'Тапшырманын аты (милдеттүү эмес)',
    openLabBtn: 'Лабораторияны ачуу',
    openDuoBtn: 'Курсту ачуу',
    openCodeBtn: 'Код редакторун ачуу',
    attachedCount: (n: number) => `📎 ${n} ф.`,
  },
  en: {
    writeTeacher: 'Message Teacher',
    writeShort: 'Message',
    teacherRole: 'Teacher',
    attachTitle: 'Attach notebook photo / file',
    attachHint: 'JPEG, PNG, WebP or PDF · up to 6 files (photos auto-compressed for mobile networks)',
    takePhoto: 'Take Photo',
    chooseFile: 'Choose Photo / PDF',
    uploading: 'Compressing & uploading…',
    maxFilesErr: 'Maximum 6 files per submission',
    needAnswerOrFile: 'Write an answer or attach a notebook photo / PDF',
    studentPhotos: 'Student notebook photos / files',
    pageOf: (i: number, n: number) => `Page ${i} of ${n}`,
    zoomIn: 'Zoom in',
    zoomOut: 'Reset zoom',
    openPdf: 'Open PDF',
    kindLab3d: '3D Lab',
    kindDuo: 'Interactive Course',
    kindCode: 'Code Task',
    pickLab3d: 'Select a 3D lab or simulator',
    pickDuo: 'Select an interactive course',
    duoLevelPh: 'Level number (optional, e.g. 5)',
    codeLangLabel: 'Programming language',
    codeTaskOpt: 'Link existing code task (optional)',
    customTitlePh: 'Assignment title (optional — auto-filled)',
    openLabBtn: 'Open 3D Lab',
    openDuoBtn: 'Open Course',
    openCodeBtn: 'Open Code Editor',
    attachedCount: (n: number) => `📎 ${n} files`,
  },
} as const

function fmtFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

async function compressNotebookFile(file: File): Promise<File> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (isPdf) return file
  if (!file.type.startsWith('image/')) return file

  // Клиентское сжатие фото тетради через Canvas в WebP ≤ 1280px (<150 КБ на сельском 3G)
  const imgUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = imgUrl
    })
    const maxDim = 1280
    let w = img.naturalWidth || img.width
    let h = img.naturalHeight || img.height
    if (w <= 0 || h <= 0) return file
    if (w > maxDim || h > maxDim) {
      const scale = maxDim / Math.max(w, h)
      w = Math.max(1, Math.round(w * scale))
      h = Math.max(1, Math.round(h * scale))
    }
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)

    const toBlob = (type: string, q: number) =>
      new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), type, q))

    let blob = await toBlob('image/webp', 0.78)
    let outMime = 'image/webp'
    let outExt = '.webp'
    if (!blob || blob.type !== 'image/webp') {
      blob = await toBlob('image/jpeg', 0.8)
      outMime = 'image/jpeg'
      outExt = '.jpg'
    } else if (blob.size > 150 * 1024) {
      const tighter = await toBlob('image/webp', 0.6)
      if (tighter && tighter.size < blob.size) blob = tighter
    }
    if (!blob) return file
    const baseName = (file.name || 'notebook').replace(/\.[^.]+$/, '')
    return new File([blob], `${baseName}${outExt}`, { type: outMime })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(imgUrl)
  }
}

function interactiveTaskHref(a: any): string {
  if (a.kind === 'lab3d') {
    const slug = a.target_slug || 'physics'
    if (slug === 'president-sim') return `/games/president-sim?assignment=${a.id}`
    return `/labs-3d/${slug}?assignment=${a.id}`
  }
  if (a.kind === 'duo') {
    const slug = a.target_slug || 'python'
    const lv = a.target_config?.level
    return lv ? `/duo-courses/${slug}/level/${lv}?assignment=${a.id}` : `/duo-courses/${slug}?assignment=${a.id}`
  }
  if (a.kind === 'code') {
    const slug = a.target_slug || 'python'
    if (slug === 'sql') return `/sql?assignment=${a.id}`
    const taskId = a.target_config?.task_id
    return taskId ? `/code?assignment=${a.id}&task=${taskId}` : `/code?assignment=${a.id}`
  }
  return ''
}

function fmtDl(s?: string) {
  if (!s) return '—'
  try { return new Date(s).toLocaleString() } catch { return s }
}
function fmtCode(c?: string | null) {
  if (!c) return '—'
  return c.length > 3 ? c.slice(0, 3) + '-' + c.slice(3) : c
}
function countdown(s?: string) {
  if (!s) return ''
  const ms = new Date(s).getTime() - Date.now()
  if (ms <= 0) return null
  const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000)
  return d > 0 ? `⏳ ${d}д ${h}ч` : `⏳ ${h}ч ${Math.floor(ms % 3600000 / 60000)}мин`
}

const ST_CLS: any = {
  submitted: 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  late: 'bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  overdue: 'bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
  pending: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
}
const ST_TXT: any = { submitted: '✓', late: '⏰', overdue: '⏰!', pending: '···' }

export default function ClassroomDetail() {
  const { t, lang } = useLang()
  const cl = CLS_LOCAL[lang] || CLS_LOCAL.ru
  const { id } = useParams()
  const nav = useNavigate()
  const [room, setRoom] = useState<any>(null)
  const [tab, setTab] = useState<'stream' | 'tasks' | 'people' | 'grades' | 'attendance' | 'schedule' | 'progress' | 'leaderboard'>('stream')
  const [members, setMembers] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])
  const [myTasks, setMyTasks] = useState<any>({})
  const [notes, setNotes] = useState<any[]>([])
  const [gb, setGb] = useState<any>(null)
  const [meId, setMeId] = useState<any>(null)
  const [text, setText] = useState('')
  const [addUser, setAddUser] = useState('')
  const [copied, setCopied] = useState(false)
  // assignment form
  const [akind, setAkind] = useState<'lesson' | 'test' | 'link' | 'write' | 'lab3d' | 'duo' | 'code'>('test')
  const [objs, setObjs] = useState<any[]>([])
  const [aobj, setAobj] = useState('')
  const [atargetSlug, setAtargetSlug] = useState('physics')
  const [aduoLevel, setAduoLevel] = useState('')
  const [acodeTasks, setAcodeTasks] = useState<any[]>([])
  const [acodeTaskId, setAcodeTaskId] = useState('')
  const [adlDate, setAdlDate] = useState('')
  const [adlTime, setAdlTime] = useState('')
  const [ainstr, setAinstr] = useState('')
  const [atitle, setAtitle] = useState('')
  const [aurl, setAurl] = useState('')
  const [atopic, setAtopic] = useState('')
  const [topics, setTopics] = useState<any[]>([])
  const [apersonal, setApersonal] = useState('')
  const [amax, setAmax] = useState('100')
  const [taskFilter, setTaskFilter] = useState<'all' | 'todo' | 'done'>('all')
  const [creating, setCreating] = useState(false)
  // Редактирование класса (название, описание, предмет, цвет)
  const [editClassOpen, setEditClassOpen] = useState(false)
  const [ecTitle, setEcTitle] = useState('')
  const [ecDesc, setEcDesc] = useState('')
  const [ecSubject, setEcSubject] = useState('')
  const [ecColor, setEcColor] = useState('#3B82F6')
  const [subjectsList, setSubjectsList] = useState<any[]>([])
  // письменный ответ ученика + фото тетради / PDF (kind=write)
  const [wOpen, setWOpen] = useState<number | null>(null)
  const [wText, setWText] = useState('')
  const [wFiles, setWFiles] = useState<HwAttachment[]>([])
  const [wUploading, setWUploading] = useState(false)
  // Полноэкранный лайтбокс для просмотра страниц тетради
  const [lightbox, setLightbox] = useState<{ items: HwAttachment[]; index: number; zoom: boolean } | null>(null)
  // комментарии к объявлениям (как в Google Classroom)
  const [cmOpen, setCmOpen] = useState<Record<number, boolean>>({})
  const [cmList, setCmList] = useState<Record<number, any[]>>({})
  const [cmText, setCmText] = useState<Record<number, string>>({})
  const [cmBusy, setCmBusy] = useState(false)
  // ✨ Отчёт по классу (автогенерация)
  const [rep, setRep] = useState<string | null>(null)
  const [repSrc, setRepSrc] = useState<string | null>(null)
  const [repBusy, setRepBusy] = useState(false)
  // 📒 Журнал: ручные колонки и инлайн-оценки
  const [colOpen, setColOpen] = useState(false)
  const [colTitle, setColTitle] = useState('')
  const [colMax, setColMax] = useState('5')
  const [colBusy, setColBusy] = useState(false)
  const [editCell, setEditCell] = useState<{ a: number, s: number } | null>(null)
  const [editVal, setEditVal] = useState('')
  const [editOrig, setEditOrig] = useState('')
  // Журнал: быстрый поиск по ученикам + сортировка (по имени или по успеваемости)
  const [gbq, setGbq] = useState('')
  const [gbSort, setGbSort] = useState<'name' | 'avg'>('name')
  // список «кто сдал» по заданию (как в Google Classroom): панель справа + быстрая оценка
  const [subListFor, setSubListFor] = useState<any>(null)
  const [drawerScores, setDrawerScores] = useState<Record<number, string>>({})
  // конструктор теста «как Google Forms» прямо в классруме
  const [qbOpen, setQbOpen] = useState(false)

  // ── Платный курс: инфо об оплате, очередь «Я оплатил», форма владельца ──
  const [payInfo, setPayInfo] = useState<any>(null)
  const [pendingPays, setPendingPays] = useState<any[]>([])
  const [paidOpen, setPaidOpen] = useState(false)
  const [pIsPaid, setPIsPaid] = useState(false)
  const [pPrice, setPPrice] = useState('')
  const [pDetails, setPDetails] = useState('')
  const [pBusy, setPBusy] = useState(false)
  // скрин чека от студента
  const [rcptFile, setRcptFile] = useState<File | null>(null)
  const [rcptPreview, setRcptPreview] = useState<string | null>(null)
  // Массовый перенос учеников (списком / CSV) + показ выданных паролей
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkResult, setBulkResult] = useState<{ created_accounts: any[]; skipped: any[]; added_to_class: number } | null>(null)

  const importStudents = async () => {
    if (!bulkText.trim()) { toast('Вставь список учеников', 'error'); return }
    setBulkBusy(true)
    try {
      const r = await client.post(`/classrooms/${id}/import_students/`, { text: bulkText })
      const createdAccs = r.data.created_accounts || []
      const skipped = r.data.skipped || []
      toast(`Перенесено в класс: +${r.data.added_to_class} (новых аккаунтов: ${r.data.created_users})`, 'success')
      setBulkResult({ created_accounts: createdAccs, skipped, added_to_class: r.data.added_to_class || 0 })
      setBulkText(''); load()
      if (!createdAccs.length && !skipped.length) setBulkOpen(false)
    } catch (e: any) { toast(e?.response?.data?.detail || 'Ошибка импорта', 'error') }
    setBulkBusy(false)
  }

  const downloadCreatedAccounts = () => {
    if (!bulkResult?.created_accounts?.length) return
    const lines = ['Логин;Пароль;Имя', ...bulkResult.created_accounts.map((a: any) => `${a.username};${a.password};${a.first_name || ''}`)]
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = `students-passwords-${id}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  const isParent = getRole() === 'parent'
  const isAdmin = getRole() === 'admin'

  const load = () => {
    client.get(`/classrooms/${id}/`).then(r => setRoom(r.data)).catch(() => nav(isParent ? '/children' : '/classes'))
    client.get(`/classrooms/${id}/members/`).then(r => setMembers(r.data.results || r.data || [])).catch(() => { })
    client.get(`/assignments/?classroom=${id}&page_size=200`).then(r => setTasks(r.data.results || r.data || [])).catch(() => { })
    client.get(`/classrooms/${id}/my_tasks/`).then(r => {
      const m: any = {}; (r.data.results || r.data || []).forEach((x: any) => m[x.id] = x); setMyTasks(m)
    }).catch(() => { })
    client.get(`/announcements/?classroom=${id}&page_size=200`).then(r => setNotes(r.data.results || r.data || [])).catch(() => { })
    client.get(`/classrooms/${id}/gradebook/`).then(r => setGb(r.data)).catch(() => setGb(null))
    client.get(`/classrooms/${id}/pay_info/`).then(r => setPayInfo(r.data)).catch(() => setPayInfo(null))
    // очередь «Я оплатил»: сервер отдаёт только владельцу, остальным 403 — не страшно
    client.get(`/classrooms/${id}/pending_payments/`).then(r => setPendingPays(r.data.results || r.data || [])).catch(() => setPendingPays([]))
    // id владельца — из СВЕЖЕГО /auth/me, а не только из localStorage:
    // если локальные данные устарели, инструменты учителя (Журнал, задания) пропадали
    try { setMeId(JSON.parse(localStorage.getItem('user') || '{}').id) } catch { }
    client.get('/auth/me/').then(r => {
      setMeId(r.data.id)
      try { localStorage.setItem('user', JSON.stringify(r.data)) } catch { }
    }).catch(() => { })
  }
  useEffect(() => { load() }, [id])
  useEffect(() => {
    // темы учебной программы (по предмету класса, если задан) для привязки задания к теме
    const params: any = {}
    if (room?.subject) params.subject = room.subject
    client.get('/topics/', { params })
      .then(r => setTopics(Array.isArray(r.data) ? r.data : r.data.results || []))
      .catch(() => setTopics([]))
  }, [room?.subject])
  useEffect(() => {
    setAobj('')
    if (akind === 'lesson') client.get('/lessons/?owner=me&page_size=200').then(r => setObjs(r.data.results || r.data || [])).catch(() => { })
    else if (akind === 'test') client.get('/tests/?owner=me&page_size=200').then(r => setObjs(r.data.results || r.data || [])).catch(() => { })
    else if (akind === 'lab3d') setAtargetSlug('physics')
    else if (akind === 'duo') { setAtargetSlug('kyrgyz'); setAduoLevel('') }
    else if (akind === 'code') {
      setAtargetSlug('python')
      setAcodeTaskId('')
      client.get('/code-tasks/?page_size=200').then(r => setAcodeTasks(r.data.results || r.data || [])).catch(() => setAcodeTasks([]))
    }
    setAmax(akind === 'test' || akind === 'lab3d' || akind === 'duo' ? '100' : '5')
  }, [akind])
  useEffect(() => {
    if (!lightbox) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null)
      else if (e.key === 'ArrowRight') {
        setLightbox(lb => lb && lb.items.length > 1 ? { ...lb, index: (lb.index + 1) % lb.items.length, zoom: false } : lb)
      } else if (e.key === 'ArrowLeft') {
        setLightbox(lb => lb && lb.items.length > 1 ? { ...lb, index: (lb.index - 1 + lb.items.length) % lb.items.length, zoom: false } : lb)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox])
  useEffect(() => {
    client.get('/subjects/', { params: { page_size: 100 } })
      .then(r => setSubjectsList(Array.isArray(r.data) ? r.data : r.data.results || [])).catch(() => { })
  }, [])

  if (!room) return <div className="p-8 text-center"><div className="skeleton h-32 rounded-2xl max-w-2xl mx-auto" /></div>
  const isOwner = room.my_status === 'owner' || String(room.owner) === String(meId) || isAdmin
  // платный класс и текущий ученик ещё не подтверждён владельцем
  const needsPay = !isOwner && !isParent && room.is_paid && room.my_status === 'pending'

  const openPaidSettings = () => {
    setPaidOpen(v => {
      const next = !v
      if (next) {
        setPIsPaid(!!room.is_paid)
        setPPrice(room.price != null ? String(parseFloat(String(room.price))) : '')
        setPDetails(room.payment_details || '')
      }
      return next
    })
  }

  const openEditClass = () => {
    setEcTitle(room.title || '')
    setEcDesc(room.description || '')
    setEcSubject(room.subject ? String(room.subject) : '')
    setEcColor(room.color || '#3B82F6')
    setEditClassOpen(v => !v)
  }
  const saveEditClass = async () => {
    if (!ecTitle.trim()) { toast('Введите название класса', 'error'); return }
    try {
      await client.patch(`/classrooms/${id}/`, {
        title: ecTitle.trim(),
        description: ecDesc.trim(),
        subject: ecSubject ? Number(ecSubject) : null,
        color: ecColor,
      })
      toast('Класс обновлён', 'success')
      setEditClassOpen(false)
      load()
    } catch (e: any) { toast(e?.response?.data?.detail || 'Ошибка сохранения', 'error') }
  }

  const markPaid = async () => {
    setPBusy(true)
    try {
      if (rcptFile) {
        const fd = new FormData(); fd.append('file', rcptFile)
        await client.post(`/classrooms/${id}/payment_receipt/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        toast('Чек отправлен учителю', 'success')
      } else {
        await client.post(`/classrooms/${id}/request_paid_access/`)
        toast('Заявка отправлена учителю', 'success')
      }
      setRcptFile(null); setRcptPreview(null); load()
    }
    catch (e: any) { toast(e?.response?.data?.file || e?.response?.data?.detail || 'err', 'error') } finally { setPBusy(false) }
  }
  // 5000.00 -> «5000» для красивого бейджа
  const fmtSom = (v: any) => (v === null || v === undefined || v === '') ? '' : String(parseFloat(String(v)))
  const copyDetails = async () => {
    try { await navigator.clipboard.writeText(payInfo?.payment_details || room.payment_details || ''); toast('Реквизиты скопированы', 'success') } catch { }
  }
  const uploadQr = async (f: File | undefined) => {
    if (!f) return
    setPBusy(true)
    try {
      const fd = new FormData(); fd.append('file', f)
      await client.post(`/classrooms/${id}/payment_qr_upload/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast('QR банка загружен', 'success'); load()
    } catch (e: any) { toast(e?.response?.data?.file || e?.response?.data?.detail || 'err', 'error') } finally { setPBusy(false) }
  }
  const removeQr = async () => {
    try { await client.delete(`/classrooms/${id}/payment_qr_upload/`); toast('QR удалён', 'success'); load() } catch { }
  }
  const savePaid = async (fields: Record<string, any>, keepOpen = false) => {
    setPBusy(true)
    try {
      const body: Record<string, any> = { ...fields }
      if (body.price !== undefined) {
        const raw = String(body.price).trim().replace(',', '.')
        if (raw === '') body.price = null
        else {
          const num = Number(raw)
          if (isNaN(num) || num < 0) { toast('Цена — число больше 0', 'error'); setPBusy(false); return }
          body.price = num
        }
      }
      await client.patch(`/classrooms/${id}/`, body)
      toast('Настройки курса сохранены', 'success'); if (!keepOpen) setPaidOpen(false); load()
    } catch (e: any) { toast(e?.response?.data?.detail || 'err', 'error') } finally { setPBusy(false) }
  }
  const approvePay = async (sid: any) => {
    try { await client.post(`/classrooms/${id}/approve_payment/`, { student: sid }); toast('Доступ открыт', 'success'); load() }
    catch (e: any) { toast(e?.response?.data?.detail || 'err', 'error') }
  }
  const declinePay = async (sid: any) => {
    try { await client.post(`/classrooms/${id}/decline_payment/`, { student: sid }); load() } catch { }
  }

  const post = async () => {
    if (!text.trim()) return
    try { await client.post('/announcements/', { classroom: id, text: text.trim() }); setText(''); load(); playUiSound('ui-notify') }
    catch (e: any) { toast(e?.response?.data?.detail || 'err', 'error') }
  }
  const delNote = async (nid: number) => {
    if (!confirm('Удалить это объявление?')) return
    try { await client.delete(`/announcements/${nid}/`); toast('Объявление удалено', 'success'); load() }
    catch (e: any) { toast(e?.response?.data?.detail || 'Ошибка удаления', 'error') }
  }
  const delTask = async (aid: number, title: string) => {
    if (!confirm(`Удалить задание «${title}»? Все сдачи по нему тоже будут удалены.`)) return
    try { await client.delete(`/assignments/${aid}/`); toast('Задание удалено', 'success'); load() }
    catch (e: any) { toast(e?.response?.data?.detail || 'Ошибка удаления', 'error') }
  }
  const mkTask = async () => {
    const dl = adlDate ? new Date(`${adlDate}T${adlTime || '23:59'}`).toISOString() : null
    const maxScore = Math.max(1, Number(amax) || (akind === 'test' || akind === 'lab3d' || akind === 'duo' ? 100 : 5))
    try {
      if (akind === 'link') {
        if (!aurl.trim()) { toast(t('cls_need_url'), 'error'); return }
        await client.post('/assignments/', { classroom: id, kind: 'link', manual_title: atitle.trim() || t('cls_k_link'), url: aurl.trim(), instructions: ainstr, deadline: dl, max_score: maxScore, topic: atopic || null, assigned_to: apersonal || null })
      } else if (akind === 'write') {
        if (!atitle.trim()) { toast(t('cls_need_task_title'), 'error'); return }
        await client.post('/assignments/', { classroom: id, kind: 'write', manual_title: atitle.trim(), instructions: ainstr, deadline: dl, max_score: maxScore, topic: atopic || null, assigned_to: apersonal || null })
      } else if (akind === 'lab3d') {
        if (!atargetSlug) { toast(cl.pickLab3d, 'error'); return }
        await client.post('/assignments/', {
          classroom: id, kind: 'lab3d', target_slug: atargetSlug, manual_title: atitle.trim(),
          instructions: ainstr, deadline: dl, max_score: maxScore, topic: atopic || null, assigned_to: apersonal || null,
        })
      } else if (akind === 'duo') {
        if (!atargetSlug) { toast(cl.pickDuo, 'error'); return }
        const lvl = aduoLevel.trim() ? Number(aduoLevel.trim()) : null
        await client.post('/assignments/', {
          classroom: id, kind: 'duo', target_slug: atargetSlug,
          target_config: lvl && lvl > 0 ? { level: lvl } : {},
          manual_title: atitle.trim(), instructions: ainstr, deadline: dl, max_score: maxScore,
          topic: atopic || null, assigned_to: apersonal || null,
        })
      } else if (akind === 'code') {
        const pickedTask = acodeTasks.find((ct: any) => String(ct.id) === String(acodeTaskId))
        const titleVal = atitle.trim() || pickedTask?.title || ''
        await client.post('/assignments/', {
          classroom: id, kind: 'code', target_slug: atargetSlug || 'python',
          target_config: pickedTask ? { task_id: pickedTask.id, language: pickedTask.language || atargetSlug } : { language: atargetSlug || 'python' },
          manual_title: titleVal, instructions: ainstr, deadline: dl, max_score: maxScore,
          topic: atopic || null, assigned_to: apersonal || null,
        })
      } else {
        if (!aobj) { toast(t('cls_pick_obj'), 'error'); return }
        await client.post('/assignments/', { classroom: id, kind: akind, [akind]: Number(aobj), deadline: dl, instructions: ainstr, max_score: maxScore, topic: atopic || null, assigned_to: apersonal || null })
      }
      setAobj(''); setAdlDate(''); setAdlTime(''); setAinstr(''); setAtitle(''); setAurl(''); setAtopic(''); setApersonal(''); setAduoLevel(''); setAcodeTaskId(''); setCreating(false); load()
      toast(t('cls_added'), 'success')
    } catch (e: any) { toast(e?.response?.data?.detail || e?.response?.data?.target_slug || e?.response?.data?.url || e?.response?.data?.manual_title || JSON.stringify(e?.response?.data) || 'err', 'error') }
  }
  // тест создан в конструкторе — сразу превращаем его в задание класса (как Google Classroom + Forms)
  const onQuizCreated = async (testId: number) => {
    const dl = adlDate ? new Date(`${adlDate}T${adlTime || '23:59'}`).toISOString() : null
    await client.post('/assignments/', { classroom: id, kind: 'test', test: testId, deadline: dl, instructions: ainstr, max_score: Math.max(1, Number(amax) || 100), topic: atopic || null, assigned_to: apersonal || null })
    setAobj(''); setAdlDate(''); setAdlTime(''); setAinstr(''); setAtopic(''); setApersonal(''); setCreating(false); load()
  }
  // письменная сдача задания + фото тетради (повторно — подставляем прежний ответ и вложения)
  const startWrite = async (aid: number) => {
    setWOpen(aid); setWText(''); setWFiles([])
    try {
      const r = await client.get(`/submissions/?assignment=${aid}`)
      const list = r.data.results || r.data || []
      const mine = list.find((x: any) => String(x.student) === String(meId)) || list[0]
      if (mine) {
        if (mine.answer) setWText(mine.answer)
        if (Array.isArray(mine.attachments)) setWFiles(mine.attachments)
      }
    } catch { }
  }
  const uploadHwFiles = async (aid: number, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const filesArr = Array.from(fileList)
    if (wFiles.length + filesArr.length > 6) {
      toast(cl.maxFilesErr, 'error')
      return
    }
    setWUploading(true)
    let current = wFiles.length
    const added: HwAttachment[] = []
    for (const rawFile of filesArr) {
      if (current >= 6) break
      try {
        const prepared = await compressNotebookFile(rawFile)
        if (prepared.size > 8 * 1024 * 1024) {
          toast(`${rawFile.name}: > 8 МБ`, 'error')
          continue
        }
        const fd = new FormData()
        fd.append('file', prepared)
        fd.append('current_count', String(current))
        const r = await client.post(`/assignments/${aid}/upload-attachment/`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        if (r.data?.url) {
          added.push(r.data)
          current += 1
        }
      } catch (e: any) {
        toast(e?.response?.data?.file || e?.response?.data?.detail || `${rawFile.name}: ошибка загрузки`, 'error')
      }
    }
    if (added.length > 0) {
      setWFiles(prev => [...prev, ...added].slice(0, 6))
    }
    setWUploading(false)
  }
  const sendAnswer = async (aid: number) => {
    const v = wText.trim()
    if (!v && wFiles.length === 0) { toast(cl.needAnswerOrFile, 'error'); return }
    try {
      await client.post(`/assignments/${aid}/submit/`, { answer: v, attachments: wFiles })
      setWOpen(null); setWText(''); setWFiles([]); load()
      toast(t('cls_submitted'), 'success')
    } catch (e: any) {
      toast(e?.response?.data?.answer || e?.response?.data?.attachments || e?.response?.data?.detail || 'err', 'error')
    }
  }
  const dlPreset = (kind: 'none' | 'today' | 'tomorrow' | 'week') => {
    const d = new Date()
    if (kind === 'none') { setAdlDate(''); setAdlTime(''); return }
    let target = new Date()
    if (kind === 'today') target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 21, 0)
    if (kind === 'tomorrow') target = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 21, 0)
    if (kind === 'week') { const add = (7 - d.getDay()) % 7 || 7; target = new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, 21, 0) }
    const pad = (n: number) => String(n).padStart(2, '0')
    setAdlDate(`${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`)
    setAdlTime(`${pad(target.getHours())}:${pad(target.getMinutes())}`)
  }
  const submit = async (aid: number) => {
    try { await client.post(`/assignments/${aid}/submit/`, {}); load(); toast(t('cls_submitted'), 'success') }
    catch (e: any) { toast(e?.response?.data?.detail || 'err', 'error') }
  }
  const addMember = async () => {
    if (!addUser.trim()) return
    try { await client.post(`/classrooms/${id}/add_member/`, { username: addUser.trim() }); setAddUser(''); load(); toast(t('cls_added'), 'success') }
    catch (e: any) { toast(e?.response?.data?.detail || e?.response?.data?.username || 'err', 'error') }
  }
  const copy = () => { try { navigator.clipboard.writeText(room.invite_code); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { } }
  const shareCode = async () => {
    const text = `${room.title} — код ${fmtCode(room.invite_code)}`
    try {
      if (navigator.share) { await navigator.share({ title: 'EduPlatform', text }); return }
    } catch (e: any) { if (e?.name === 'AbortError') return }
    try { navigator.clipboard.writeText(room.invite_code); setCopied(true); setTimeout(() => setCopied(false), 1500); toast(t('cls_copy_code'), 'success') } catch { }
  }

  // 📒 Журнал
  const addCol = async () => {
    const nm = colTitle.trim(); if (!nm || colBusy) return
    setColBusy(true)
    try {
      await client.post('/assignments/', { classroom: id, kind: 'manual', manual_title: nm, max_score: Number(colMax) || 5, instructions: '' })
      setColTitle(''); setColMax('5'); setColOpen(false); load()
      toast(t('cls_g_created'), 'success')
    } catch (e: any) { toast(e?.response?.data?.manual_title || e?.response?.data?.detail || 'err', 'error') }
    setColBusy(false)
  }
  const saveCell = async (aid: number, sid: number, val: string, skipIfSame?: string) => {
    if (editCell && editCell.a === aid && editCell.s === sid) setEditCell(null)
    const v = val.trim()
    if (skipIfSame !== undefined && v === skipIfSame.trim()) return
    const blank = v === ''
    // число (запятая = десятичный разделитель) или текстовая пометка «нб» и т.п.
    const isNum = v !== '' && !isNaN(Number(v.replace(',', '.')))
    const numVal = isNum ? Number(v.replace(',', '.')) : null
    const mark = (!blank && !isNum) ? v.slice(0, 8) : ''
    try {
      await client.post(`/classrooms/${id}/gradebook_score/`, { assignment: aid, student: sid, score: numVal, mark })
      setGb((g: any) => {
        if (!g) return g
        const cells = g.cells.map((c: any) => c.assignment === aid && c.student === sid
          ? (blank ? { ...c, score: null, mark: '', status: 'pending' }
            : mark ? { ...c, score: null, mark, status: 'submitted' }
              : { ...c, score: numVal, mark: '', status: 'submitted' }) : c)
        const maxMap: Record<number, number> = {}
          ; (g.assignments || []).forEach((x: any) => { maxMap[x.id] = x.max_score || 100 })
        const sv = cells.filter((x: any) => x.student === sid && x.score != null).map((x: any) => x.score)
        const sp = cells.filter((x: any) => x.student === sid && x.score != null).map((x: any) => Math.round((x.score / (maxMap[x.assignment] || 100)) * 1000) / 10)
        const av = cells.filter((x: any) => x.assignment === aid && x.score != null).map((x: any) => x.score)
        return {
          ...g, cells,
          avg_student: { ...g.avg_student, [String(sid)]: sv.length ? Math.round(sv.reduce((p: number, c: number) => p + c, 0) / sv.length * 10) / 10 : null },
          avg_student_pct: { ...(g.avg_student_pct || {}), [String(sid)]: sp.length ? Math.round(sp.reduce((p: number, c: number) => p + c, 0) / sp.length * 10) / 10 : null },
          avg_assignment: { ...g.avg_assignment, [String(aid)]: av.length ? Math.round(av.reduce((p: number, c: number) => p + c, 0) / av.length * 10) / 10 : null }
        }
      })
      toast(t('cls_g_saved'), 'success')
    } catch (e: any) {
      toast(e?.response?.data?.mark || e?.response?.data?.score || e?.response?.data?.detail || 'err', 'error'); load()
    }
  }
  const delCol = async (aid: number, title: string) => {
    if (!confirm(`${t('cls_g_del')} «${title}»? ${t('cls_g_del_hint')}`)) return
    try { await client.delete(`/assignments/${aid}/?kind=manual`); load(); toast(t('cls_g_del'), 'success') }
    catch (e: any) { toast(e?.response?.data?.detail || 'err', 'error') }
  }
  const exportCSV = async () => {
    try {
      const r = await client.get(`/classrooms/${id}/export_csv/`, { params: { type: 'gradebook' }, responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([r.data], { type: 'text/csv;charset=utf-8' }))
      const aEl = document.createElement('a')
      aEl.href = url
      aEl.download = ((room?.title || 'gradebook').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 40) || 'gradebook') + '.csv'
      aEl.click(); URL.revokeObjectURL(url)
    } catch (e: any) { toast(e?.response?.data?.detail || 'Ошибка экспорта CSV', 'error') }
  }

  const toggleComments = async (nid: number) => {
    const next = !cmOpen[nid]
    setCmOpen(m => ({ ...m, [nid]: next }))
    if (next && !cmList[nid]) {
      try { const r = await client.get(`/announcement-comments/?announcement=${nid}`); setCmList(m => ({ ...m, [nid]: (r.data.results || r.data || []) })) } catch { }
    }
  }
  const postComment = async (nid: number) => {
    const v = (cmText[nid] || '').trim(); if (!v || cmBusy) return
    setCmBusy(true)
    try {
      const r = await client.post('/announcement-comments/', { announcement: nid, text: v })
      setCmList(m => ({ ...m, [nid]: [...(m[nid] || []), r.data] })); setCmText(m => ({ ...m, [nid]: '' }))
      toast(t('cls_comm_added'), 'success')
    } catch (e: any) { toast(e?.response?.data?.text || e?.response?.data?.detail || 'err', 'error') }
    setCmBusy(false)
  }
  const delComment = async (nid: number, cid: number) => {
    try { await client.delete(`/announcement-comments/${cid}/`); setCmList(m => ({ ...m, [nid]: (m[nid] || []).filter((c: any) => c.id !== cid) })) } catch { }
  }
  const genReport = async () => {
    if (repBusy) return
    setRepBusy(true)
    try {
      const r = await client.post(`/classrooms/${id}/ai_report/`, {})
      setRep(String(r.data.report || '')); setRepSrc(typeof r.data.source === 'string' ? r.data.source : null)
      toast(t('cls_report_ready'), 'success')
    } catch (e: any) { toast(e?.response?.data?.detail || e?.response?.data?.error || 'err', 'error') }
    setRepBusy(false)
  }

  // Журнал: видимый список учеников — поиск + сортировка (по имени / по успеваемости)
  const gbList = (gb?.students || [])
    .filter((s: any) => !gbq.trim() || String(s.username || '').toLowerCase().includes(gbq.trim().toLowerCase()))
    .slice()
    .sort((x: any, y: any) => gbSort === 'name'
      ? String(x.username || '').localeCompare(String(y.username || ''))
      : (gb.avg_student?.[String(y.id)] ?? -1) - (gb.avg_student?.[String(x.id)] ?? -1))

  // Журнал: общая средняя класса — среднее всех avg_student (считается один раз на рендер)
  const gbAvgAll = (() => {
    if (!gb) return null
    const av = (gb.students || []).map((s: any) => gb.avg_student?.[String(s.id)]).filter((v: any) => v != null)
    return av.length ? Math.round(av.reduce((p: number, c: number) => p + c, 0) / av.length * 10) / 10 : null
  })()

  const avgColor = (v: number | null | undefined) => v == null ? 'text-slate-400'
    : v >= 85 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
      : v >= 70 ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
        : v >= 50 ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
          : 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300'

  const tabs: any[] = [
    { k: 'stream', label: t('cls_tab_stream'), icon: Megaphone },
    { k: 'tasks', label: t('cls_tab_tasks'), icon: ClipboardList },
    { k: 'people', label: t('cls_tab_people'), icon: Users },
    { k: 'attendance', label: t('cls_tab_attendance') || 'Посещаемость', icon: CalendarCheck },
    { k: 'schedule', label: t('cls_tab_schedule') || 'Расписание', icon: CalendarDays },
  ]
  if (isOwner) tabs.push({ k: 'grades', label: t('cls_tab_grades'), icon: BarChart3 })
  tabs.push({ k: 'leaderboard', label: 'Рейтинг', icon: Trophy })
  tabs.push({ k: 'progress', label: 'Прогресс', icon: TrendingUp })

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="rounded-2xl p-4 sm:p-6 text-white flex flex-wrap items-end justify-between gap-3" style={{ backgroundColor: room.color }}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-white/90 text-xs sm:text-sm">
            <GraduationCap size={16} className="shrink-0" />
            <span className="font-semibold">
              {cl.teacherRole}: {room.owner_first_name || room.owner_name}
              {room.owner_first_name && room.owner_name ? ` (@${room.owner_name})` : ''}
            </span>
            <span>•</span>
            <span>{room.subject_name || t('cls_no_subject')}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold mt-1 break-words">{room.title}</h1>
          {room.description && <p className="text-white/85 text-xs sm:text-sm mt-1">{room.description}</p>}
          {room.is_paid && (
            <span className="inline-flex items-center gap-1 text-xs font-bold bg-white/20 border border-white/30 rounded-full px-2.5 py-1 mt-2" data-testid="paid-badge">
              💰 Платный курс — {fmtSom(room.price)} сом
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isOwner && !isParent && !needsPay && room.owner && (
            <Link
              to={`/messages?to=${room.owner}`}
              data-testid="cls-message-teacher"
              className="flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-white text-slate-900 hover:bg-indigo-50 text-xs sm:text-sm font-extrabold shadow-sm transition"
            >
              <MessageSquare size={15} className="text-indigo-600" />
              <span>{cl.writeTeacher}</span>
            </Link>
          )}
          <Link
            to={`/kundoluk?classroom=${id}`}
            className="flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white/15 border border-white/30 text-white hover:bg-white/25 text-xs sm:text-sm font-bold transition"
            title={t('kundoluk_nav')}
          >
            <BookOpen size={15} />
            <span>{t('kundoluk_nav')}</span>
          </Link>
          {isOwner && (
            <>
              <button
                type="button"
                onClick={openPaidSettings}
                data-testid="paid-header-btn"
                className={`flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border text-xs sm:text-sm font-bold transition ${room.is_paid || paidOpen
                  ? 'bg-amber-400 border-amber-300 text-slate-950 hover:bg-amber-300 shadow-sm'
                  : 'bg-white/15 border-white/30 text-white hover:bg-white/25'
                  }`}
                title="Платный курс и оплата по QR"
              >
                <Wallet size={15} />
                <span>{room.is_paid ? 'Платный курс' : 'Сделать платным'}</span>
                {pendingPays.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold leading-none">
                    {pendingPays.length}
                  </span>
                )}
              </button>
              <button onClick={openEditClass} className="p-2.5 min-h-[44px] min-w-[44px] rounded-xl bg-white/15 border border-white/30 flex items-center justify-center hover:bg-white/25" title="Настройки класса" aria-label="Настройки класса">
                <Settings size={16} />
              </button>
              <button onClick={shareCode} className="p-2.5 min-h-[44px] min-w-[44px] rounded-xl bg-white/15 border border-white/30 flex items-center justify-center hover:bg-white/25" title={t('cls_share')} aria-label={t('cls_share')}>
                <Share2 size={16} />
              </button>
              <button onClick={copy} className="flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white/15 border border-white/30 font-mono font-bold text-sm hover:bg-white/25" title={t('cls_copy_code')} aria-label={t('cls_copy_code')}>
                {fmtCode(room.invite_code)} {copied ? <Check size={16} /> : <Copy size={16} />}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Панель настроек платного курса — доступна сразу с любой вкладки по кнопке в шапке */}
      {isOwner && paidOpen && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-300/80 dark:border-amber-800/70 p-4 sm:p-5 space-y-3.5 shadow-sm" data-testid="paid-panel-top">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet size={18} className="text-amber-500" /> Платный курс и оплата по QR
            </div>
            <button type="button" onClick={() => setPaidOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white">
              <X size={16} />
            </button>
          </div>
          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 dark:text-white cursor-pointer">
            <input
              type="checkbox"
              checked={pIsPaid}
              onChange={e => {
                const next = e.target.checked
                setPIsPaid(next)
                savePaid({ is_paid: next }, true)
              }}
              className="w-4 h-4 accent-amber-600"
            />
            <span>Включить платный доступ</span>
          </label>
          <div className="text-xs text-slate-500 dark:text-slate-400 -mt-1.5">
            При включении <b>все текущие ученики</b> без подтверждения перейдут в статус «ждёт оплаты» — кто уже заплатил, подтверди кнопкой «Принять» ниже или во вкладке «Люди».
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <input
              value={pPrice}
              onChange={e => setPPrice(e.target.value)}
              placeholder="Цена, сом (например 500)"
              inputMode="decimal"
              data-testid="paid-price"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-sm focus-ring"
            />
            <input
              value={pDetails}
              onChange={e => setPDetails(e.target.value)}
              placeholder="Реквизиты: Мбанк 0500123456 / карта"
              data-testid="paid-details"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-sm focus-ring"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const shouldEnable = pIsPaid || pPrice.trim() !== '' || pDetails.trim() !== ''
                setPIsPaid(shouldEnable)
                savePaid({ is_paid: shouldEnable, price: pPrice, payment_details: pDetails }, true)
              }}
              disabled={pBusy}
              data-testid="paid-save"
              className="px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 transition"
            >
              {pBusy ? '…' : 'Сохранить'}
            </button>
            {room.is_paid && (
              <button
                type="button"
                onClick={() => {
                  setPIsPaid(false)
                  savePaid({ is_paid: false }, false)
                }}
                disabled={pBusy}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold transition"
              >
                Сделать бесплатным
              </button>
            )}
          </div>
          {(room.is_paid || pIsPaid) && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">QR твоего банка — ученики сканируют и платят напрямую</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Открой приложение банка → «Мой QR-код» / «Получить перевод» → сделай скриншот → загрузи сюда. Плюс продублируй номер в реквизитах выше.</div>
                <div className="flex items-start gap-3 mt-2.5">
                  {room.payment_qr ? (
                    <>
                      <img src={mediaUrl(room.payment_qr)} alt="QR банка" className="w-36 h-36 object-contain rounded-xl border border-slate-200 dark:border-slate-600 bg-white" data-testid="paid-qr-bank" />
                      <div className="space-y-2">
                        <label className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white text-sm font-semibold cursor-pointer inline-block hover:bg-slate-200 dark:hover:bg-slate-700">
                          Заменить
                          <input type="file" accept="image/*" className="hidden" onChange={e => uploadQr(e.target.files?.[0])} />
                        </label>
                        <button type="button" onClick={removeQr} className="px-4 py-2 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-300 text-sm font-semibold block">Удалить</button>
                      </div>
                    </>
                  ) : (
                    <label className="px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5 transition" data-testid="paid-qr-upload">
                      📷 Загрузить QR из банка
                      <input type="file" accept="image/*" className="hidden" onChange={e => uploadQr(e.target.files?.[0])} />
                    </label>
                  )}
                </div>
              </div>
              {payInfo?.qr && (
                <div className="flex items-start gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <img src={payInfo.qr} alt="Запасной QR с реквизитами" className="w-24 h-24 rounded-lg border dark:border-slate-600 bg-white" />
                  <div className="text-xs text-slate-500 dark:text-slate-400">Запасной QR с текстом реквизитов — покажется ученику, если свой QR банка не загружен.</div>
                </div>
              )}
            </div>
          )}
          {pendingPays.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">«Я оплатил» — ждут подтверждения ({pendingPays.length}):</div>
              {pendingPays.map((p: any) => (
                <div key={p.id} className="flex items-center gap-2.5 py-1.5">
                  {p.receipt ? (
                    <a href={mediaUrl(p.receipt)} target="_blank" rel="noopener noreferrer" title="Открыть чек полностью">
                      <img src={mediaUrl(p.receipt)} alt={`Чек: ${p.student_name}`} className="w-12 h-12 object-cover rounded-lg border dark:border-slate-600" data-testid={`receipt-${p.student}`} />
                    </a>
                  ) : (
                    <div className="w-12 h-12 rounded-lg border border-dashed dark:border-slate-600 flex items-center justify-center text-slate-400 text-xs">нет чека</div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.student_name}</div>
                    <div className="text-xs text-slate-400">{p.paid_requested_at ? new Date(p.paid_requested_at).toLocaleString() : ''}</div>
                  </div>
                  <button type="button" onClick={() => approvePay(p.student)} data-testid={`pay-approve-${p.student}`} className="ml-auto px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Принять</button>
                  <button type="button" onClick={() => declinePay(p.student)} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">Отклонить</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isOwner && editClassOpen && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 space-y-3 shadow-sm" data-testid="edit-class-form">
          <div className="font-bold text-sm dark:text-white flex items-center justify-between">
            <span>⚙️ Редактировать класс</span>
            <button onClick={() => setEditClassOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <input value={ecTitle} onChange={e => setEcTitle(e.target.value)} placeholder="Название класса" className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent dark:text-white text-sm" />
            <select value={ecSubject} onChange={e => setEcSubject(e.target.value)} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white text-sm">
              <option value="">Без привязки к предмету</option>
              {subjectsList.map((s: any) => <option key={s.id} value={s.id}>{s.icon || ''} {s.name}</option>)}
            </select>
          </div>
          <textarea value={ecDesc} onChange={e => setEcDesc(e.target.value)} rows={2} placeholder="Описание класса" className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent dark:text-white text-sm" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#EC4899'].map(c => (
                <button key={c} type="button" onClick={() => setEcColor(c)} className={`w-8 h-8 rounded-full ${ecColor === c ? 'ring-2 ring-offset-2 ring-indigo-500' : ''}`} style={{ background: c }} aria-label={c} />
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={saveEditClass} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Сохранить</button>
              <button onClick={() => setEditClassOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-white text-sm font-semibold">Отмена</button>
            </div>
          </div>
        </div>
      )}

      {needsPay && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 p-4 sm:p-5" data-testid="pay-banner">
          <div className="flex flex-wrap items-start gap-4">
            {payInfo?.payment_qr ? (
              <a href={mediaUrl(payInfo.payment_qr)} target="_blank" rel="noopener noreferrer" title="Открыть QR в полном размере">
                <img src={mediaUrl(payInfo.payment_qr)} alt="QR банка для оплаты" className="w-44 h-44 object-contain rounded-xl border border-amber-300 bg-white" data-testid="pay-qr" />
              </a>
            ) : payInfo?.qr && (
              <img src={payInfo.qr} alt="QR-код с реквизитами" className="w-28 h-28 rounded-lg border border-amber-300 bg-white" data-testid="pay-qr" />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2"><Lock size={16} /> Платный курс — доступ ожидает оплаты</div>

              {payInfo?.my_receipt ? (
                <div className="mt-2 space-y-2">
                  <div className="flex items-center gap-3">
                    <a href={mediaUrl(payInfo.my_receipt)} target="_blank" rel="noopener noreferrer">
                      <img src={mediaUrl(payInfo.my_receipt)} alt="Твой чек" className="w-16 h-16 object-cover rounded-lg border border-amber-300" data-testid="pay-receipt-thumb" />
                    </a>
                    <div className="text-sm text-amber-800 dark:text-amber-300">
                      <b>Чек отправлен</b> — учитель проверит перевод и откроет доступ. Обычно это занимает немного времени.
                    </div>
                  </div>
                  <label className="inline-block px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer">
                    📎 Отправить другой чек
                    <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0] || null; setRcptFile(f); setRcptPreview(f ? URL.createObjectURL(f) : null) }} />
                  </label>
                  <div>
                    <button onClick={markPaid} disabled={pBusy} data-testid="pay-mark-paid" className="px-5 py-2.5 min-h-[44px] rounded-xl bg-amber-600 text-white font-semibold disabled:opacity-50">
                      {pBusy ? '…' : '✅ Я оплатил — отправить'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 space-y-2">
                  <div className="text-sm text-amber-800 dark:text-amber-300">
                    {payInfo?.payment_qr
                      ? <>1️⃣ Отсканируй QR камерой или приложением банка (<b>Мбанк / О!Деньги / Элсом</b>) → 2️⃣ переведи <b>{fmtSom(payInfo?.price ?? room.price)} сом</b> → 3️⃣ сфотографируй чек и отправь учителю.</>
                      : <>Цена: <b>{fmtSom(payInfo?.price ?? room.price)} сом</b>. Переведи по реквизитам ниже → приложи скрин чека → отправь.</>}
                  </div>
                  {(payInfo?.payment_details || room.payment_details) && (
                    <button onClick={copyDetails} className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-800 dark:text-amber-300" data-testid="pay-copy-details">
                      📋 {payInfo?.payment_details || room.payment_details} — копировать
                    </button>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {rcptPreview && (
                      <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700">
                        <img src={rcptPreview} alt="Превью чека" className="w-10 h-10 object-cover rounded" />
                        <button onClick={() => { setRcptFile(null); setRcptPreview(null) }} className="text-xs text-slate-400 hover:text-red-500" title="Убрать чек">✕</button>
                      </div>
                    )}
                    <label className="px-4 py-2.5 min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-sm font-semibold cursor-pointer inline-flex items-center gap-1" data-testid="pay-attach">
                      📎 Прикрепить скрин чека
                      <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0] || null; setRcptFile(f); setRcptPreview(f ? URL.createObjectURL(f) : null) }} />
                    </label>
                    <button onClick={markPaid} disabled={pBusy} data-testid="pay-mark-paid" className="px-5 py-2.5 min-h-[44px] rounded-xl bg-amber-600 text-white font-semibold disabled:opacity-50">
                      {pBusy ? '…' : '✅ Я оплатил — отправить учителю'}
                    </button>
                  </div>
                  <div className="text-xs text-amber-700 dark:text-amber-400">Чек ускоряет подтверждение: учитель увидит перевод и откроет доступ. Пока материалы класса закрыты.</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 overflow-hidden">
        <div className="flex overflow-x-auto tab-scroll lg:grid lg:grid-flow-col lg:auto-cols-fr border-b dark:border-slate-700">
          {tabs.map(tb => (
            <button key={tb.k} onClick={() => setTab(tb.k)} className={`py-3 min-h-[46px] px-3.5 text-[13px] sm:text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap ${tab === tb.k ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border-b-2 border-indigo-600' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
              <tb.icon size={15} className="shrink-0" /> <span>{tb.label}</span>
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5">
          {tab === 'stream' && (
            <div className="space-y-4">
              {isOwner && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && post()} placeholder={t('cls_announce_ph')} className="w-full sm:flex-1 min-w-0 px-4 py-2.5 rounded-xl border dark:border-slate-700 bg-transparent dark:text-white dark:placeholder-slate-500 outline-none focus:border-indigo-400" />
                  <button onClick={post} className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 text-white font-semibold shrink-0">{t('cls_publish')}</button>
                </div>
              )}
              {notes.map(n => (
                <div key={n.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
                  <div className="text-sm whitespace-pre-wrap dark:text-slate-100">{n.text}</div>
                  <div className="text-xs text-slate-400 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>{n.author_name} • {new Date(n.created_at).toLocaleString()}</span>
                    <button onClick={() => toggleComments(n.id)} className="ml-auto font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1" data-testid={`comm-btn-${n.id}`}>
                      <MessageSquare size={13} /> {t('cls_comments')} {(cmList[n.id]?.length || n.comments_count || 0) ? `(${cmList[n.id]?.length ?? n.comments_count ?? 0})` : ''}
                    </button>
                    {isOwner && (
                      <button onClick={() => delNote(n.id)} className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg" title="Удалить объявление" aria-label="Удалить объявление">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  {cmOpen[n.id] && (
                    <div className="mt-2 space-y-2 border-t dark:border-slate-700 pt-2" data-testid={`comm-list-${n.id}`}>
                      {(cmList[n.id] || []).map((c: any) => (
                        <div key={c.id} className="flex items-start gap-2">
                          <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-blue-900 text-indigo-700 dark:text-blue-200 flex items-center justify-center text-[10px] font-bold shrink-0">{c.author_name?.[0]?.toUpperCase()}</div>
                          <div className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700">
                            <span className="text-xs font-bold dark:text-white">{c.author_name}</span>
                            <div className="text-xs break-words dark:text-slate-200">{c.text}</div>
                          </div>
                          {(String(c.author) === String(meId) || isOwner) && (
                            <button onClick={() => delComment(n.id, c.id)} className="text-xs text-slate-400 hover:text-red-500 p-2 min-w-[32px] min-h-[32px]" aria-label={t('delete')}>✕</button>
                          )}
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input value={cmText[n.id] || ''} onChange={e => setCmText(m => ({ ...m, [n.id]: e.target.value }))}
                          onKeyDown={e => e.key === 'Enter' && postComment(n.id)} placeholder={t('cls_comm_ph')}
                          className="flex-1 px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white text-sm outline-none" />
                        <button onClick={() => postComment(n.id)} disabled={cmBusy} className="px-3 py-2 rounded-xl bg-indigo-600 text-white"><Send size={15} /></button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {notes.length === 0 && <div className="text-center text-slate-400 py-8">{t('cls_no_news')}</div>}
            </div>
          )}

          {tab === 'tasks' && needsPay && (
            <div className="py-14 text-center">
              <Lock size={36} className="mx-auto mb-3 text-amber-500" />
              <div className="font-bold dark:text-white">{t('cls_paid_locked_t')}</div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">{t('cls_paid_locked_x')}</p>
            </div>
          )}

          {tab === 'tasks' && !needsPay && (
            <div className="space-y-3">
              {!isOwner && tasks.length > 0 && (() => {
                const done = tasks.filter((a: any) => ['submitted', 'late'].includes(myTasks[a.id]?.status)).length
                const pct = Math.round(done / tasks.length * 100)
                return (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-indigo-50/70 dark:bg-blue-900/20 border border-indigo-100 dark:border-indigo-800/50" data-testid="stu-progress">
                    <span className="text-sm font-bold text-indigo-800 dark:text-blue-200 whitespace-nowrap">{t('cls_submitted_of').replace('{x}', String(done)).replace('{y}', String(tasks.length))}</span>
                    <div className="flex-1 h-2.5 rounded-full bg-indigo-100 dark:bg-blue-900/50 overflow-hidden">
                      <div className="h-full rounded-full bg-indigo-600 transition-all duration-500" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">{pct}%</span>
                  </div>
                )
              })()}
              {isOwner && !creating && <button onClick={() => setCreating(true)} className="px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-semibold flex items-center gap-1"><Plus size={15} />{t('cls_new_task')}</button>}
              {isOwner && creating && (
                <div className="p-4 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {([
                      { k: 'test', l: t('tests'), i: FlaskConical },
                      { k: 'lesson', l: t('lessons'), i: BookOpen },
                      { k: 'link', l: t('cls_k_link'), i: Video },
                      { k: 'write', l: t('cls_k_write'), i: PenLine },
                      { k: 'lab3d', l: cl.kindLab3d, i: Box },
                      { k: 'duo', l: cl.kindDuo, i: Languages },
                      { k: 'code', l: cl.kindCode, i: Code2 },
                    ] as any).map((kt: any) => {
                      const Ic = kt.i
                      return (
                        <button key={kt.k} type="button" onClick={() => setAkind(kt.k)} data-testid={`task-kind-${kt.k}`} className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition ${akind === kt.k ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs' : 'bg-white dark:bg-slate-900 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'}`}><Ic size={15} className="shrink-0" /><span className="truncate">{kt.l}</span></button>
                      )
                    })}
                  </div>
                  {akind === 'link' ? (
                    <>
                      <input value={atitle} onChange={e => setAtitle(e.target.value)} placeholder={t('cls_title_ph')} className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none" />
                      <input value={aurl} onChange={e => setAurl(e.target.value)} onKeyDown={e => e.key === 'Enter' && mkTask()} placeholder={t('cls_url_ph')} inputMode="url" className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none" />
                      <p className="text-[11px] text-slate-400">{t('cls_link_hint')}</p>
                    </>
                  ) : akind === 'write' ? (
                    <input value={atitle} onChange={e => setAtitle(e.target.value)} placeholder={t('cls_write_title_ph')} className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none" />
                  ) : akind === 'lab3d' ? (
                    <div className="space-y-2">
                      <select
                        value={atargetSlug}
                        onChange={e => setAtargetSlug(e.target.value)}
                        data-testid="task-lab3d-select"
                        className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none text-sm"
                      >
                        {LAB3D_CATALOG_META.map(lab => (
                          <option key={lab.slug} value={lab.slug}>
                            {lab.emoji} {lab.titles[lang] || lab.titles.ru} ({lab.subject})
                          </option>
                        ))}
                      </select>
                      <input
                        value={atitle}
                        onChange={e => setAtitle(e.target.value)}
                        placeholder={cl.customTitlePh}
                        className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none text-sm"
                      />
                    </div>
                  ) : akind === 'duo' ? (
                    <div className="space-y-2">
                      <div className="grid sm:grid-cols-2 gap-2">
                        <select
                          value={atargetSlug}
                          onChange={e => setAtargetSlug(e.target.value)}
                          data-testid="task-duo-select"
                          className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none text-sm"
                        >
                          {DUO_COURSE_OPTIONS.map(opt => (
                            <option key={opt.slug} value={opt.slug}>
                              {opt.emoji} {opt[lang] || opt.ru}
                            </option>
                          ))}
                        </select>
                        <input
                          value={aduoLevel}
                          onChange={e => setAduoLevel(e.target.value.replace(/\D/g, ''))}
                          placeholder={cl.duoLevelPh}
                          className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none text-sm"
                        />
                      </div>
                      <input
                        value={atitle}
                        onChange={e => setAtitle(e.target.value)}
                        placeholder={cl.customTitlePh}
                        className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none text-sm"
                      />
                    </div>
                  ) : akind === 'code' ? (
                    <div className="space-y-2">
                      <div className="grid sm:grid-cols-2 gap-2">
                        <select
                          value={atargetSlug}
                          onChange={e => setAtargetSlug(e.target.value)}
                          data-testid="task-code-lang"
                          aria-label={cl.codeLangLabel}
                          className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none text-sm"
                        >
                          {CODE_LANG_OPTIONS.map(opt => (
                            <option key={opt.slug} value={opt.slug}>{opt.label}</option>
                          ))}
                        </select>
                        <select
                          value={acodeTaskId}
                          onChange={e => setAcodeTaskId(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none text-sm"
                        >
                          <option value="">{cl.codeTaskOpt}</option>
                          {acodeTasks.map((ct: any) => (
                            <option key={ct.id} value={ct.id}>{ct.title} ({ct.language})</option>
                          ))}
                        </select>
                      </div>
                      <input
                        value={atitle}
                        onChange={e => setAtitle(e.target.value)}
                        placeholder={cl.customTitlePh}
                        className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none text-sm"
                      />
                    </div>
                  ) : (
                    <select value={aobj} onChange={e => setAobj(e.target.value)} className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none">
                      <option value="">{t('cls_pick_obj')}</option>
                      {objs.map((o: any) => <option key={o.id} value={o.id}>{o.title}</option>)}
                    </select>
                  )}
                  {akind === 'test' && (
                    <button type="button" onClick={() => setQbOpen(true)} data-testid="open-quiz-builder"
                      className="w-full px-4 py-3 min-h-[48px] rounded-xl bg-rose-600 text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-95 shadow-md">
                      <FlaskConical size={17} />{t('cls_new_quiz')}
                    </button>
                  )}
                  <div className="grid sm:grid-cols-2 gap-2">
                    {topics.length > 0 && (
                      <select value={atopic} onChange={e => setAtopic(e.target.value)}
                        data-testid="task-topic" aria-label="Тема из учебной программы"
                        className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none text-sm">
                        <option value="">Тема учебной программы (необязательно)</option>
                        {topics.map((tp: any) => <option key={tp.id} value={tp.id}>{tp.num}. {tp.title}</option>)}
                      </select>
                    )}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">Макс. балл:</span>
                      {['5', '10', '100'].map(v => (
                        <button key={v} type="button" onClick={() => setAmax(v)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border ${amax === v ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700'}`}>
                          {v}
                        </button>
                      ))}
                      <input value={amax} onChange={e => setAmax(e.target.value.replace(/\D/g, ''))} aria-label="Максимум баллов"
                        className="w-16 px-2 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white text-center text-xs font-bold" />
                    </div>
                  </div>
                  {members.length > 0 && (
                    <select value={apersonal} onChange={e => setApersonal(e.target.value)}
                      data-testid="task-personal" aria-label="Персонально ученику"
                      className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none">
                      <option value="">Весь класс (общее задание)</option>
                      {members.map((m: any) => <option key={m.id} value={m.student}>{m.student_name} — персонально</option>)}
                    </select>
                  )}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"><Clock size={14} />{t('cls_deadline')}</div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => dlPreset('none')} className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border ${!adlDate ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900 border-slate-800 dark:border-white' : 'bg-white dark:bg-slate-900 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}>{t('cls_dl_none')}</button>
                      {[{ k: 'today', l: t('cls_dl_today') }, { k: 'tomorrow', l: t('cls_dl_tomorrow') }, { k: 'week', l: t('cls_dl_week') }].map(p => (
                        <button key={(p as any).k} type="button" onClick={() => dlPreset((p as any).k)} className="px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-300">{(p as any).l}</button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input type="date" value={adlDate} onChange={e => setAdlDate(e.target.value)} aria-label={t('cls_dl_date')} className="flex-1 min-w-0 px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none" />
                      <input type="time" value={adlTime} onChange={e => setAdlTime(e.target.value)} aria-label={t('cls_dl_time')} className={`px-3 py-2.5 min-h-[44px] rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white outline-none ${adlDate ? '' : 'opacity-60'}`} />
                    </div>
                    <p className="text-[11px] text-slate-400">{t('cls_dl_hint')}</p>
                  </div>
                  <textarea value={ainstr} onChange={e => setAinstr(e.target.value)} placeholder={t('cls_instr_ph')} rows={2} className="w-full px-3 py-2.5 rounded-xl border dark:border-slate-700 bg-transparent dark:text-white dark:placeholder-slate-500 outline-none" />
                  <div className="flex gap-2">
                    <button onClick={mkTask} className="px-5 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 text-white font-semibold">{t('cls_assign')}</button>
                    <button onClick={() => setCreating(false)} className="px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-200 font-semibold dark:bg-slate-700 dark:text-white">{t('cancel')}</button>
                  </div>
                </div>
              )}
              {!isOwner && tasks.length > 0 && (
                <div className="flex gap-1.5 flex-wrap">
                  {([['all', 'Все'], ['todo', 'К выполнению'], ['done', 'Сдано']] as const).map(([k, lbl]) => (
                    <button key={k} onClick={() => setTaskFilter(k)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${taskFilter === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'}`}>
                      {lbl}
                    </button>
                  ))}
                </div>
              )}
              {tasks.filter((a: any) => {
                if (isOwner || taskFilter === 'all') return true
                const st = myTasks[a.id]?.status || 'pending'
                const isDone = st === 'submitted' || st === 'late'
                return taskFilter === 'done' ? isDone : !isDone
              }).map(a => {
                const my = myTasks[a.id]
                const st = my?.status || 'pending'
                const gone = (a.kind === 'lesson' && !a.lesson) || (a.kind === 'test' && !a.test)
                const openTo = a.kind === 'lesson' ? `/lessons/${a.lesson}` : `/tests/${a.test}/take`
                const interHref = interactiveTaskHref(a)
                const cd = countdown(a.deadline)
                const kindCls =
                  a.kind === 'test' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : a.kind === 'link' ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                  : a.kind === 'write' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : a.kind === 'lab3d' ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300'
                  : a.kind === 'duo' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : a.kind === 'code' ? 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300'
                  : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                const kindLbl =
                  a.kind === 'test' ? t('tests')
                  : a.kind === 'lesson' ? t('lessons')
                  : a.kind === 'link' ? t('cls_k_link')
                  : a.kind === 'write' ? t('cls_k_write')
                  : a.kind === 'lab3d' ? cl.kindLab3d
                  : a.kind === 'duo' ? cl.kindDuo
                  : a.kind === 'code' ? cl.kindCode
                  : t('lessons')
                const sm = a.submitted_count ?? 0
                const totalTarget = a.assigned_to ? 1 : (room.members_count ?? 0)
                return (
                  <div key={a.id} className="p-4 rounded-xl border dark:border-slate-700 flex flex-wrap items-center gap-3">
                    <div className="flex-1 min-w-[200px]">
                      <div className="font-bold flex items-center gap-2 dark:text-white flex-wrap">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${kindCls}`}>{kindLbl}</span>
                        <span>{a.title}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold">max {a.max_score || 100}</span>
                        {a.topic_title && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 font-semibold">📚 {a.topic_title}</span>
                        )}
                        {a.assigned_to_name && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-fuchsia-100 dark:bg-fuchsia-900/40 text-fuchsia-700 dark:text-fuchsia-300 font-semibold">🎯 Персонально: @{a.assigned_to_name}</span>
                        )}
                        {isOwner && room && (
                          <button onClick={() => setSubListFor(a)} title={t('cls_who_title')}
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold cursor-pointer hover:ring-2 hover:ring-emerald-400/60 transition ${sm > 0 ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}
                            data-testid={`subm-count-${a.id}`}>
                            {t('cls_submitted_of').replace('{x}', String(sm)).replace('{y}', String(totalTarget))}
                          </button>
                        )}
                      </div>
                      {a.topic_criteria && <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">✓ Критерий КР: {a.topic_criteria}</div>}
                      {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-600 underline break-all mt-1 inline-block max-w-full">{a.url}</a>}
                      {a.instructions && <div className="text-sm text-slate-500 dark:text-slate-400 mt-1 whitespace-pre-wrap">{a.instructions}</div>}
                      <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                        <span className="flex items-center gap-1"><Clock size={12} />{fmtDl(a.deadline)}</span>
                        {cd && <span className="font-semibold text-indigo-600">{cd}</span>}
                        {!isOwner && st === 'overdue' && <span className="font-semibold text-red-600">{t('cls_overdue')}</span>}
                      </div>
                      {!isOwner && wOpen === a.id && (
                        <div className="mt-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3" data-testid={`hw-write-form-${a.id}`}>
                          <textarea
                            autoFocus
                            value={wText}
                            onChange={e => setWText(e.target.value)}
                            rows={3}
                            placeholder={t('cls_ans_ph')}
                            className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 outline-none text-sm"
                          />

                          {/* Блок «Прикрепить фото тетради / файл» */}
                          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-indigo-300 dark:border-indigo-700/80 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                  <Camera size={14} className="text-indigo-600 dark:text-indigo-400" />
                                  <span>{cl.attachTitle}</span>
                                  <span className="text-[11px] font-normal text-slate-400">({wFiles.length}/6)</span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{cl.attachHint}</div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <label
                                  className={`px-3 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${wUploading || wFiles.length >= 6 ? 'opacity-50 pointer-events-none' : ''}`}
                                  data-testid={`hw-camera-${a.id}`}
                                >
                                  <Camera size={14} />
                                  <span>{cl.takePhoto}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    className="hidden"
                                    disabled={wUploading || wFiles.length >= 6}
                                    onChange={e => { void uploadHwFiles(a.id, e.target.files); e.target.value = '' }}
                                  />
                                </label>
                                <label
                                  className={`px-3 py-2 min-h-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border dark:border-slate-700 transition ${wUploading || wFiles.length >= 6 ? 'opacity-50 pointer-events-none' : ''}`}
                                  data-testid={`hw-upload-${a.id}`}
                                >
                                  <Paperclip size={14} />
                                  <span>{cl.chooseFile}</span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
                                    multiple
                                    className="hidden"
                                    disabled={wUploading || wFiles.length >= 6}
                                    onChange={e => { void uploadHwFiles(a.id, e.target.files); e.target.value = '' }}
                                  />
                                </label>
                              </div>
                            </div>

                            {wUploading && (
                              <div className="flex items-center gap-2 text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
                                <Loader2 size={14} className="animate-spin" />
                                <span>{cl.uploading}</span>
                              </div>
                            )}

                            {wFiles.length > 0 && (
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1" data-testid={`hw-previews-${a.id}`}>
                                {wFiles.map((att, idx) => {
                                  const isPdf = att.mime === 'application/pdf' || /\.pdf$/i.test(att.url)
                                  return (
                                    <div key={`${att.url}-${idx}`} className="relative group rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden">
                                      <button
                                        type="button"
                                        onClick={() => setLightbox({ items: wFiles, index: idx, zoom: false })}
                                        className="w-full text-left block"
                                      >
                                        {isPdf ? (
                                          <div className="h-24 flex flex-col items-center justify-center gap-1 text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/30 p-2">
                                            <FileText size={26} />
                                            <span className="text-[10px] font-bold uppercase">PDF</span>
                                          </div>
                                        ) : (
                                          <img
                                            src={mediaUrl(att.url)}
                                            alt={att.name}
                                            className="w-full h-24 object-cover bg-white"
                                          />
                                        )}
                                        <div className="px-2 py-1 text-[10px] text-slate-600 dark:text-slate-300 truncate flex items-center justify-between gap-1">
                                          <span className="truncate">{att.name}</span>
                                          {att.size > 0 && <span className="text-slate-400 shrink-0">{fmtFileSize(att.size)}</span>}
                                        </div>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setWFiles(prev => prev.filter((_, i) => i !== idx))}
                                        aria-label="Удалить файл"
                                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 hover:bg-red-600 text-white flex items-center justify-center shadow"
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={wUploading}
                              onClick={() => sendAnswer(a.id)}
                              data-testid={`hw-submit-${a.id}`}
                              className="px-5 py-2.5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-1.5"
                            >
                              <Send size={14} /> {t('cls_submit')}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setWOpen(null); setWFiles([]) }}
                              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold"
                            >
                              {t('cancel')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    {!isOwner && (
                      <div className="flex items-center gap-1.5">
                        {my?.attachments_count > 0 && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                            {cl.attachedCount(my.attachments_count)}
                          </span>
                        )}
                        <span className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${ST_CLS[st]}`}>
                          {ST_TXT[st]} {my?.score != null ? `${my.score}/${a.max_score || 100}` : ''}
                        </span>
                      </div>
                    )}
                    {isOwner && (
                      <button onClick={() => delTask(a.id, a.title)} className="p-2 text-slate-400 hover:text-red-500 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20" title="Удалить задание" aria-label="Удалить задание">
                        <Trash2 size={16} />
                      </button>
                    )}
                    {!isOwner && a.kind === 'link' && a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" className="px-4 py-2.5 min-h-[44px] rounded-xl bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 text-sm font-semibold flex items-center gap-1">{t('open')} <ExternalLink size={14} /></a>}
                    {!isOwner && (a.kind === 'lesson' || a.kind === 'test') && (gone
                      ? <span className="px-3 py-2.5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-sm font-semibold flex items-center gap-1" title={t('cls_material_gone')}>{t('cls_material_gone')}</span>
                      : <Link to={openTo} className="px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-sm font-semibold flex items-center gap-1">{t('open')} <ExternalLink size={14} /></Link>)}
                    {(a.kind === 'lab3d' || a.kind === 'duo' || a.kind === 'code') && interHref && (
                      <Link
                        to={interHref}
                        data-testid={`open-interactive-${a.id}`}
                        className="px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-1.5 shadow-xs transition"
                      >
                        {a.kind === 'lab3d' ? <Box size={15} /> : a.kind === 'duo' ? <Languages size={15} /> : <Code2 size={15} />}
                        <span>{a.kind === 'lab3d' ? cl.openLabBtn : a.kind === 'duo' ? cl.openDuoBtn : cl.openCodeBtn}</span>
                        <ExternalLink size={13} />
                      </Link>
                    )}
                    {!isOwner && !isParent && a.kind === 'write' && wOpen !== a.id && (
                      st !== 'submitted' && st !== 'late'
                        ? <button onClick={() => startWrite(a.id)} className="px-4 py-2.5 min-h-[44px] rounded-xl bg-amber-500 text-white text-sm font-semibold">{t('cls_write_do')}</button>
                        : my?.score == null && <button onClick={() => startWrite(a.id)} className="px-3 py-2 min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold">Изменить ответ</button>
                    )}
                    {!isOwner && !isParent && st !== 'submitted' && st !== 'late' && a.kind !== 'write' && a.kind !== 'lab3d' && <button onClick={() => submit(a.id)} className="px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-600 text-white text-sm font-semibold">{t('cls_submit')}</button>}
                  </div>
                )
              })}
              {tasks.length === 0 && <div className="text-center text-slate-400 py-8">{t('cls_no_tasks')}</div>}
            </div>
          )}

          {tab === 'people' && (
            <div className="space-y-4">
              {isOwner && !paidOpen && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4" data-testid="paid-panel">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2"><Wallet size={16} className="text-amber-500" /> Платный курс</div>
                    <button
                      type="button"
                      onClick={() => { openPaidSettings(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                      className="text-sm font-semibold text-indigo-700 dark:text-indigo-400 hover:underline"
                      data-testid="paid-toggle"
                    >
                      {room.is_paid ? 'Настройки' : 'Сделать платным'}
                    </button>
                  </div>
                  {room.is_paid && (
                    <div className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      Цена: <b>{fmtSom(room.price)} сом</b> • реквизиты: {room.payment_details || '—'} • ждут подтверждения: {pendingPays.length}
                    </div>
                  )}
                  {pendingPays.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                      <div className="text-sm font-semibold dark:text-white mb-1">«Я оплатил» — ждут подтверждения:</div>
                      {pendingPays.map((p: any) => (
                        <div key={p.id} className="flex items-center gap-2.5 py-1.5">
                          {p.receipt ? (
                            <a href={mediaUrl(p.receipt)} target="_blank" rel="noopener noreferrer" title="Открыть чек полностью">
                              <img src={mediaUrl(p.receipt)} alt={`Чек: ${p.student_name}`} className="w-12 h-12 object-cover rounded-lg border dark:border-slate-600" data-testid={`receipt-${p.student}`} />
                            </a>
                          ) : (
                            <div className="w-12 h-12 rounded-lg border border-dashed dark:border-slate-600 flex items-center justify-center text-slate-400 text-xs">нет чека</div>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-semibold dark:text-slate-200">{p.student_name}</div>
                            <div className="text-xs text-slate-400">{p.paid_requested_at ? new Date(p.paid_requested_at).toLocaleString() : ''}</div>
                          </div>
                          <button type="button" onClick={() => approvePay(p.student)} data-testid={`pay-approve-${p.student}`} className="ml-auto px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Принять</button>
                          <button type="button" onClick={() => declinePay(p.student)} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">Отклонить</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {isOwner && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <input value={addUser} onChange={e => setAddUser(e.target.value)} onKeyDown={e => e.key === 'Enter' && addMember()} placeholder={t('cls_add_ph')} className="flex-1 min-w-[180px] px-4 py-2.5 rounded-xl border dark:border-slate-700 bg-transparent dark:text-white dark:placeholder-slate-500 outline-none focus:border-indigo-400" />
                    <button onClick={addMember} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold flex items-center gap-1"><Plus size={15} />{t('add')}</button>
                    <button onClick={() => setBulkOpen(v => !v)} className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200">
                      📋 Перенос списка учеников (Excel / Word / CSV)
                    </button>
                  </div>
                  {bulkOpen && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border dark:border-slate-700 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-500 dark:text-slate-400">Формат строк: <code className="font-mono">логин;Имя Фамилия;пароль (≥8 символов)</code>. Поддерживаются <b>.xlsx, .docx, .csv, .txt</b>.</div>
                        <label className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border dark:border-slate-600 text-xs font-semibold cursor-pointer hover:border-indigo-400 dark:text-slate-200">
                          📎 Загрузить файл (.xlsx, .docx, .csv, .txt)
                          <input type="file" accept={TABLE_IMPORT_ACCEPT} className="hidden" onChange={async e => {
                            const f = e.target.files?.[0]; e.target.value = ''
                            if (!f) return
                            try {
                              setBulkText(await parseImportedTableFile(f))
                            } catch {
                              toast('Не удалось прочитать файл', 'error')
                            }
                          }} />
                        </label>
                      </div>
                      <textarea value={bulkText} onChange={e => setBulkText(e.target.value)} rows={4} placeholder={"asanov_a;Асанов Адилет;School2026!\nbekova_a;Бекова Айдана;School2026!"}
                        className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white text-xs font-mono" />
                      <div className="flex gap-2">
                        <button onClick={importStudents} disabled={bulkBusy} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">{bulkBusy ? 'Импорт…' : 'Перенести учеников'}</button>
                        <button onClick={() => { setBulkOpen(false); setBulkResult(null) }} className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-semibold dark:text-white">Закрыть</button>
                      </div>
                      {bulkResult && (bulkResult.created_accounts.length > 0 || bulkResult.skipped.length > 0) && (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 space-y-2" data-testid="bulk-created-passwords">
                          {bulkResult.created_accounts.length > 0 && (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-200">🔑 Сохрани выданные пароли (показываются один раз):</span>
                                <div className="flex gap-1.5">
                                  <button type="button" onClick={() => {
                                    const txt = bulkResult.created_accounts.map((a: any) => `${a.username} / ${a.password}`).join('\n')
                                    navigator.clipboard?.writeText(txt); toast('Логины и пароли скопированы', 'success')
                                  }} className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border text-[11px] font-semibold dark:text-white flex items-center gap-1"><Copy size={12} /> Копировать</button>
                                  <button type="button" onClick={downloadCreatedAccounts} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold flex items-center gap-1"><Download size={12} /> Скачать CSV</button>
                                </div>
                              </div>
                              <div className="max-h-36 overflow-auto text-xs font-mono bg-white dark:bg-slate-900 rounded-lg p-2 border dark:border-slate-700 space-y-0.5">
                                {bulkResult.created_accounts.map((a: any, idx: number) => (
                                  <div key={idx} className="flex justify-between gap-2 dark:text-slate-200">
                                    <span><b>{a.username}</b> {a.first_name ? `(${a.first_name})` : ''}</span>
                                    <span className="text-indigo-600 dark:text-indigo-400 select-all">{a.password}</span>
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                          {bulkResult.skipped.length > 0 && (
                            <div className="text-xs text-amber-700 dark:text-amber-300">
                              Пропущено строк: {bulkResult.skipped.length} ({bulkResult.skipped.slice(0, 3).map((x: any) => typeof x === 'string' ? x : `${x.line || ''}: ${x.reason || ''}`).join('; ')})
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="divide-y dark:divide-slate-700">
                <div className="py-2.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold">{(room.owner_first_name || room.owner_name)?.[0]?.toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold dark:text-white truncate">{room.owner_first_name || room.owner_name}</div>
                    <div className="text-xs text-slate-400">{t('cls_owner')}{room.owner_first_name ? ` · @${room.owner_name}` : ''}</div>
                  </div>
                  {!isOwner && !isParent && !needsPay && room.owner && (
                    <Link
                      to={`/messages?to=${room.owner}`}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <MessageSquare size={13} /> {cl.writeTeacher}
                    </Link>
                  )}
                </div>
                {members.map((m: any) => (
                  <div key={m.id} className="py-2.5 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 dark:text-white flex items-center justify-center font-bold">{m.student_name?.[0]?.toUpperCase()}</div>
                    <div className="min-w-0">
                      <div className="font-semibold dark:text-white truncate">{m.student_first_name || m.student_name}</div>
                      {m.student_first_name && <div className="text-[11px] text-slate-400">@{m.student_name}</div>}
                    </div>
                    {m.status === 'pending' && (m.receipt
                      ? <a href={mediaUrl(m.receipt)} target="_blank" rel="noopener noreferrer" title="Открыть чек"><span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">чек отправлен 📎</span></a>
                      : <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">не оплатил</span>)}
                    {isOwner && (
                      <div className="ml-auto flex items-center gap-2">
                        {m.status !== 'pending' && (
                          <Link
                            to={`/messages?to=${m.student}`}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1 hover:bg-indigo-100"
                          >
                            <MessageSquare size={13} /> {cl.writeShort}
                          </Link>
                        )}
                        <Link to={`/portfolio?user=${encodeURIComponent(m.student_name)}`} className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-1 hover:bg-amber-100">
                          <Medal size={13} /> Портфолио
                        </Link>
                        {m.status === 'pending' && (
                          <button onClick={() => approvePay(m.student)} data-testid={`approve-${m.student_name}`} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Оплату принял</button>
                        )}
                        <button onClick={async () => {
                          if (!confirm(`Убрать ученика @${m.student_name} из класса?`)) return
                          try { await client.post(`/classrooms/${id}/remove_member/`, { username: m.student_name }); toast('Ученик убран из класса', 'success'); load() }
                          catch (e: any) { toast(e?.response?.data?.detail || 'Ошибка удаления', 'error') }
                        }} className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg" title="Убрать из класса">✕</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'attendance' && (
            <AttendancePanel classId={id} members={members} isOwner={isOwner} />
          )}

          {tab === 'schedule' && (
            <SchedulePanel classId={id} isOwner={isOwner} />
          )}

          {tab === 'leaderboard' && !needsPay && (
            <ClassroomLeaderboard classId={id} myId={meId} />
          )}

          {tab === 'leaderboard' && needsPay && (
            <div className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
              Рейтинг откроется сразу после подтверждения оплаты курса.
            </div>
          )}

          {tab === 'progress' && isOwner && (
            <ProgressTab classId={id} />
          )}

          {tab === 'progress' && !isOwner && (
            <div className="text-center py-8 space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isParent ? 'Прогресс, пробелы и диагностика ребёнка доступны в разделе «Дети»' : 'Подробная карта знаний, пробелы и персональные рекомендации — в разделе «Мой прогресс»'}
              </p>
              <Link to={isParent ? '/children' : '/progress'} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
                <TrendingUp size={15} /> {isParent ? 'Открыть дневник ребёнка' : 'Открыть мой прогресс'}
              </Link>
            </div>
          )}

          {tab === 'grades' && isOwner && (
            <div className="space-y-4">
              {AI_FEATURES && (
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={genReport} disabled={repBusy}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-2 disabled:opacity-50" data-testid="cls-report">
                    <Sparkles size={17} /> {repBusy ? t('cls_report_busy') : t('cls_report')}
                  </button>
                  <Link to="/ai-assistant" className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-1.5">
                    <Sparkles size={15} /> ИИ-помощник: оценки учеников, кого подтянуть и черновики
                  </Link>
                  <span className="text-xs text-slate-400 self-center">{t('cls_report_hint')}</span>
                </div>
              )}
              {AI_FEATURES && rep && (
                <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-900/20" data-testid="cls-report-card">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="font-bold text-sm dark:text-white">{t('cls_report')}</span>
                    {repSrc && <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${repSrc.startsWith('gemini') ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{repSrc.startsWith('gemini') ? 'авто' : t('cls_report_off')}</span>}
                    <button onClick={() => { try { navigator.clipboard.writeText(rep); toast(t('cls_report_copied'), 'success') } catch { } }} className="ml-auto text-xs underline text-slate-500">{t('shared_copy')}</button>
                  </div>
                  <div className="text-sm whitespace-pre-wrap leading-relaxed dark:text-slate-100" data-testid="cls-report-text">{rep}</div>
                </div>
              )}
              <div className="flex flex-wrap gap-2 items-center">
                {isOwner && gb && (gb.students || []).length > 1 && (
                  <input data-testid="gb-search" value={gbq} onChange={e => setGbq(e.target.value)}
                    placeholder={t('cls_g_search') || 'Поиск ученика…'} aria-label={t('cls_g_search') || 'Поиск ученика…'}
                    className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 dark:text-white dark:border-slate-700 text-sm w-[180px]" />
                )}
                {isOwner && gb && (gb.students || []).length > 1 && (
                  <button onClick={() => setGbSort(o => o === 'name' ? 'avg' : 'name')} data-testid="gb-sort"
                    title={gbSort === 'name' ? (t('cls_g_sort_avg') || 'Сортировать по успеваемости') : (t('cls_g_sort_name') || 'Сортировать по имени')}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border dark:border-slate-700 text-sm font-semibold dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700">
                    {gbSort === 'name' ? 'А→Я' : '🎯 По успеваемости'}
                  </button>
                )}
                {isOwner && gb && gbAvgAll != null && (
                  <span data-testid="gb-avg-all" title={t('cls_g_avg_class')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-sm font-bold ${avgColor(gbAvgAll)}`}>
                    <BarChart3 size={14} /> {t('cls_g_avg_class')}: {gbAvgAll}
                  </span>
                )}
                {isOwner && (
                  <button onClick={() => setColOpen(o => !o)} data-testid="cls-addcol"
                    className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-semibold text-sm hover:bg-indigo-50 dark:hover:bg-slate-700 flex items-center gap-1">
                    <Plus size={16} />{t('cls_g_addcol')}
                  </button>
                )}
                {isOwner && gb && (
                  <button onClick={exportCSV} data-testid="cls-csv"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700">
                    {t('cls_g_csv')}
                  </button>
                )}
                {isOwner && gb && <span className="text-xs text-slate-400">{t('cls_g_mark_hint')}</span>}
                {isOwner && gb && gb.assignments.some((a: any) => a.kind === 'manual') && (
                  <span className="text-xs text-slate-400">{t('cls_g_del_hint')}</span>
                )}
              </div>
              {colOpen && isOwner && (
                <div className="flex flex-wrap gap-2 p-3 rounded-2xl border border-indigo-100 dark:border-slate-700 bg-indigo-50/50 dark:bg-slate-800" data-testid="cls-colform">
                  <input data-testid="cls-colname" value={colTitle} onChange={e => setColTitle(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') addCol() }}
                    placeholder={t('cls_g_col_name')} className="px-3 py-2 rounded-xl border flex-1 min-w-[220px]" />
                  <input value={colMax} onChange={e => setColMax(e.target.value.replace(/\D/g, ''))}
                    placeholder={t('cls_g_col_max')} aria-label={t('cls_g_col_max')} className="px-3 py-2 rounded-xl border w-24 text-center" />
                  <button data-testid="cls-colcreate" onClick={addCol} disabled={colBusy}
                    className="px-4 py-2 rounded-xl bg-indigo-600 dark:bg-indigo-600 text-white font-bold text-sm disabled:opacity-50">{t('cls_g_create')}</button>
                  <button onClick={() => setColOpen(false)} className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm">{t('cls_g_cancel')}</button>
                </div>
              )}
              {(!gb || !(gb.assignments || []).length) && (
                <div className="text-center text-slate-400 py-8" data-testid="cls-journal-empty">{t('cls_no_tasks')}</div>
              )}
              {gb && gb.assignments.length > 0 && (
                <div className="overflow-auto">
                  <table className="w-full text-sm min-w-[560px] dark:text-slate-100">
                    <thead>
                      <tr>
                        <th className="text-left p-2 border-b dark:border-slate-700 sticky left-0 z-10 min-w-[132px] bg-white dark:bg-slate-900">{t('cls_student')}</th>
                        {gb.assignments.map((a: any) => (
                          <th key={a.id} className="p-2 border-b dark:border-slate-700 text-center" title={a.title}>
                            <div className="flex items-center justify-center gap-1">
                              <span>{a.title.slice(0, 14)}{a.title.length > 14 ? '…' : ''}</span>
                              {a.kind === 'manual' && (
                                <button onClick={() => delCol(a.id, a.title)} data-testid={`gb-delcol-${a.id}`}
                                  title={t('cls_g_del')} aria-label={`${t('cls_g_del')}: ${a.title}`} className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-300 leading-none text-base">✕</button>
                              )}
                            </div>
                            <div className="font-normal text-xs text-slate-400">max {a.max_score}</div>
                          </th>
                        ))}
                        <th className="p-2 border-b dark:border-slate-700 text-center text-indigo-700 dark:text-indigo-300">{t('cls_g_avg')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gbList.map((s: any, si: number) => (
                        <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800">
                          <td className="p-2 border-b dark:border-slate-700 font-semibold sticky left-0 z-10 bg-white dark:bg-slate-900 shadow-[4px_0_6px_-4px_rgba(0,0,0,0.15)]">{s.username}</td>
                          {gb.assignments.map((a: any) => {
                            const c = gb.cells.find((x: any) => x.assignment === a.id && x.student === s.id)
                            const isEdit = !!(editCell && editCell.a === a.id && editCell.s === s.id)
                            if (isEdit) {
                              const quickVals = (a.max_score || 100) <= 5 ? [2, 3, 4, 5]
                                : (a.max_score || 100) <= 10 ? [4, 6, 8, 10]
                                  : [50, 70, 85, 100]
                              return (
                                <td key={a.id} className="p-2 border-b dark:border-slate-700 text-center">
                                  <input autoFocus maxLength={8} value={editVal} onChange={e => setEditVal(e.target.value)}
                                    onBlur={() => saveCell(a.id, s.id, editVal, editOrig)}
                                    onKeyDown={e => {
                                      // Enter: сохранить и перейти к следующему ученику, ПОДСТАВИВ его реальную текущую оценку (без затирания!)
                                      if (e.key === 'Enter') {
                                        saveCell(a.id, s.id, editVal, editOrig)
                                        const nx = gbList[si + 1]
                                        if (nx) {
                                          const nc = gb.cells.find((x: any) => x.assignment === a.id && x.student === nx.id)
                                          const nv = nc?.mark || (nc?.score != null ? String(Math.round(nc.score * 10) / 10) : '')
                                          setEditCell({ a: a.id, s: nx.id }); setEditVal(nv); setEditOrig(nv)
                                        }
                                      }
                                      else if (e.key === 'Escape') setEditCell(null)
                                    }}
                                    className="w-16 px-1 py-1 rounded-lg border-2 border-blue-500 text-center text-xs bg-white dark:bg-slate-800 dark:text-white" />
                                  {/* Быстрые оценки адаптируются под max_score колонки */}
                                  <div className="mt-1 flex justify-center gap-1" data-testid={`gb-quick-${s.id}-${a.id}`}>
                                    {quickVals.map(n => (
                                      <button key={n} type="button" onMouseDown={e => e.preventDefault()}
                                        onClick={() => saveCell(a.id, s.id, String(n))}
                                        className="px-1.5 py-0.5 rounded-md border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 dark:text-white text-[11px] font-bold hover:bg-indigo-600 hover:text-white hover:border-indigo-600 transition"
                                        aria-label={`${t('cls_g_saved')}: ${n}`}>{n}</button>
                                    ))}
                                  </div>
                                  {c?.answer && (
                                    <div className="mt-1 max-w-[230px] text-left text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-lg p-1.5 whitespace-pre-wrap" title={t('cls_g_answer')}>
                                      <span className="font-semibold">{t('cls_g_answer')}: </span>{c.answer}
                                    </div>
                                  )}
                                  {Array.isArray(c?.attachments) && c.attachments.length > 0 && (
                                    <div className="mt-1 flex flex-wrap justify-center gap-1">
                                      {c.attachments.map((att: HwAttachment, ai: number) => (
                                        <button
                                          key={ai}
                                          type="button"
                                          onMouseDown={e => e.preventDefault()}
                                          onClick={() => setLightbox({ items: c.attachments, index: ai, zoom: false })}
                                          className="w-10 h-10 rounded-lg overflow-hidden border border-indigo-300 dark:border-indigo-700 bg-white flex items-center justify-center"
                                          title={att.name}
                                        >
                                          {att.mime === 'application/pdf'
                                            ? <FileText size={16} className="text-rose-600" />
                                            : <img src={mediaUrl(att.url)} alt={att.name} className="w-full h-full object-cover" />}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              )
                            }
                            return (
                              <td key={a.id} className="p-2 border-b dark:border-slate-700 text-center">
                                <button data-testid={`gb-cell-${s.id}-${a.id}`} title={a.title}
                                  onClick={() => {
                                    const initV = c?.mark || (c?.score != null ? String(Math.round(c.score * 10) / 10) : '')
                                    setEditCell({ a: a.id, s: s.id }); setEditVal(initV); setEditOrig(initV)
                                  }}
                                  className={`inline-flex items-center justify-center gap-1 min-w-[64px] px-2 py-1 rounded-lg border text-xs font-bold ${c?.mark ? 'bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' : ST_CLS[c?.status || 'pending']} hover:ring-2 hover:ring-blue-200 dark:hover:ring-blue-700 transition cursor-pointer`}>
                                  <span>{c?.mark || (c?.score != null ? Math.round(c.score * 10) / 10 : ST_TXT[c?.status || 'pending'])}</span>
                                  {Array.isArray(c?.attachments) && c.attachments.length > 0 && <span title={cl.studentPhotos}>📎</span>}
                                </button>
                              </td>
                            )
                          })}
                          <td className="p-2 border-b dark:border-slate-700 text-center" data-testid={`gb-avg-${s.id}`}>
                            {gb.avg_student?.[String(s.id)] != null
                              ? <span className={`inline-block px-2 py-0.5 rounded-lg font-bold ${avgColor(gb.avg_student_pct?.[String(s.id)] ?? gb.avg_student[String(s.id)])}`}>
                                {gb.avg_student[String(s.id)]}
                                {gb.avg_student_pct?.[String(s.id)] != null && <span className="text-[10px] opacity-75 ml-1">({Math.round(gb.avg_student_pct[String(s.id)])}%)</span>}
                              </span>
                              : <span className="text-slate-400">—</span>}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50/70 dark:bg-slate-800/60">
                        <td className="p-2 font-semibold text-slate-500 dark:text-slate-300 sticky left-0 z-10 bg-slate-50 dark:bg-slate-900">{t('cls_g_avg_class')}</td>
                        {gb.assignments.map((a: any) => (
                          <td key={'avg' + a.id} data-testid={`gb-avgcol-${a.id}`} className="p-2 text-center text-xs font-bold text-slate-600 dark:text-slate-300">
                            {gb.avg_assignment?.[String(a.id)] != null ? gb.avg_assignment[String(a.id)] : '—'}
                          </td>
                        ))}
                        <td className="p-2" />
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
              {gb && gb.assignments.length > 0 && gbList.length === 0 && (
                <div className="text-center text-slate-400 py-6" data-testid="gb-search-empty">{t('cls_g_no_match')}</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* «Кто сдал» — как в Google Classroom: список учеников по одному заданию */}
      {qbOpen && <QuizBuilder onClose={() => setQbOpen(false)} onCreated={onQuizCreated} />}
      {isOwner && subListFor && (
        <div className="fixed inset-0 z-50" data-testid="who-list">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSubListFor(null)} />
          <div className="absolute right-0 top-0 h-full w-full max-w-md bg-white dark:bg-slate-900 border-l dark:border-slate-700 shadow-2xl p-4 overflow-y-auto">
            <div className="flex items-start gap-2 mb-4">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{t('cls_who_title')} · max {subListFor.max_score || 100}</div>
                <div className="font-bold dark:text-white break-words">{subListFor.title}</div>
                <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1"><Clock size={12} />{fmtDl(subListFor.deadline)}</div>
              </div>
              <button onClick={() => setSubListFor(null)} aria-label={t('close')} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 dark:text-white shrink-0"><X size={18} /></button>
            </div>
            <div className="space-y-2.5">
              {(gb?.students || []).filter((s: any) => !subListFor.assigned_to || String(s.id) === String(subListFor.assigned_to)).map((s: any) => {
                const c = (gb?.cells || []).find((x: any) => x.assignment === subListFor.id && x.student === s.id)
                const st = c?.status || 'pending'
                const lbl = st === 'submitted' ? t('cls_w_sub') : st === 'late' ? t('cls_w_late') : st === 'overdue' ? t('cls_w_ov') : t('cls_w_no')
                const mx = subListFor.max_score || 100
                const quickBtns = mx <= 5 ? [2, 3, 4, 5] : mx <= 10 ? [4, 6, 8, 10] : [50, 70, 85, 100]
                return (
                  <div key={s.id} className="p-3 rounded-xl border dark:border-slate-700 space-y-2" data-testid={`who-st-${s.id}`}>
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0">{s.username?.[0]?.toUpperCase()}</div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm dark:text-white truncate">{s.first_name || s.username}</div>
                        <div className="text-[11px] text-slate-400">@{s.username}{c?.mark ? ` · ${c.mark}` : ''}</div>
                      </div>
                      <span className={`text-[11px] px-2 py-1 rounded-full border whitespace-nowrap font-semibold ${ST_CLS[st]}`}>
                        {ST_TXT[st]} {lbl}{c?.score != null ? ` • ${c.score}/${mx}` : ''}
                      </span>
                    </div>
                    {c?.answer && (
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap max-h-48 overflow-auto">
                        <span className="text-[10px] uppercase font-bold text-indigo-600 dark:text-indigo-400 block mb-0.5">Ответ ученика:</span>
                        {c.answer}
                      </div>
                    )}
                    {Array.isArray(c?.attachments) && c.attachments.length > 0 && (
                      <div className="space-y-1.5" data-testid={`who-attachments-${s.id}`}>
                        <div className="text-[10px] uppercase font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                          <ImageIcon size={12} /> {cl.studentPhotos} ({c.attachments.length})
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {c.attachments.map((att: HwAttachment, idx: number) => {
                            const isPdf = att.mime === 'application/pdf' || /\.pdf$/i.test(att.url)
                            return (
                              <button
                                key={`${att.url}-${idx}`}
                                type="button"
                                onClick={() => setLightbox({ items: c.attachments, index: idx, zoom: false })}
                                className="group relative rounded-xl overflow-hidden border dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:ring-2 hover:ring-indigo-500 transition text-left"
                                title={att.name}
                              >
                                {isPdf ? (
                                  <div className="h-20 flex flex-col items-center justify-center gap-1 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-300">
                                    <FileText size={22} />
                                    <span className="text-[10px] font-bold">PDF</span>
                                  </div>
                                ) : (
                                  <img src={mediaUrl(att.url)} alt={att.name} className="w-full h-20 object-cover bg-white" />
                                )}
                                <div className="px-1.5 py-0.5 text-[10px] truncate text-slate-600 dark:text-slate-300 bg-white/90 dark:bg-slate-900/90">
                                  {idx + 1}. {att.name}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                    {/* Быстрая оценка прямо из панели «Кто сдал» */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] text-slate-400">Оценить:</span>
                      {quickBtns.map(n => (
                        <button key={n} type="button" onClick={() => saveCell(subListFor.id, s.id, String(n))}
                          className={`px-2 py-1 rounded-lg border text-xs font-bold transition ${c?.score === n ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-800 dark:text-white dark:border-slate-600 hover:bg-indigo-50 dark:hover:bg-slate-700'}`}>
                          {n}
                        </button>
                      ))}
                      <input
                        value={drawerScores[s.id] ?? ''}
                        onChange={e => setDrawerScores(m => ({ ...m, [s.id]: e.target.value }))}
                        onKeyDown={e => { if (e.key === 'Enter' && drawerScores[s.id]) { saveCell(subListFor.id, s.id, drawerScores[s.id]); setDrawerScores(m => ({ ...m, [s.id]: '' })) } }}
                        placeholder={`0–${mx}`}
                        className="w-16 px-2 py-1 rounded-lg border dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white text-xs text-center ml-auto"
                      />
                      <button type="button" onClick={() => { if (drawerScores[s.id] != null && drawerScores[s.id] !== '') { saveCell(subListFor.id, s.id, drawerScores[s.id]); setDrawerScores(m => ({ ...m, [s.id]: '' })) } }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold">OK</button>
                    </div>
                  </div>
                )
              })}
              {gb && !gb.students?.length && <div className="text-center text-slate-400 py-8 text-sm">{t('cls_no_members')}</div>}
            </div>
          </div>
        </div>
      )}

      {/* Полноэкранный лайтбокс для просмотра фото тетради / PDF */}
      {lightbox && lightbox.items[lightbox.index] && (() => {
        const cur = lightbox.items[lightbox.index]
        const isPdf = cur.mime === 'application/pdf' || /\.pdf$/i.test(cur.url)
        const total = lightbox.items.length
        const src = mediaUrl(cur.url)
        return (
          <div
            className="fixed inset-0 z-[60] bg-slate-950/92 backdrop-blur-sm flex flex-col"
            onClick={() => setLightbox(null)}
            data-testid="hw-lightbox"
          >
            <div
              className="shrink-0 px-3 sm:px-5 py-3 bg-slate-900/90 border-b border-slate-800 text-white flex flex-wrap items-center justify-between gap-2"
              onClick={e => e.stopPropagation()}
            >
              <div className="min-w-0 flex items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-xs font-extrabold shrink-0">
                  {cl.pageOf(lightbox.index + 1, total)}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{cur.name}</div>
                  {cur.size > 0 && <div className="text-[11px] text-slate-400">{fmtFileSize(cur.size)}</div>}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {!isPdf && (
                  <button
                    type="button"
                    onClick={() => setLightbox(lb => lb ? { ...lb, zoom: !lb.zoom } : lb)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1"
                  >
                    {lightbox.zoom ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
                    <span className="hidden sm:inline">{lightbox.zoom ? cl.zoomOut : cl.zoomIn}</span>
                  </button>
                )}
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1"
                >
                  <ExternalLink size={14} /> <span className="hidden sm:inline">{cl.openPdf}</span>
                </a>
                <a
                  href={src}
                  download={cur.name}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Download size={14} />
                </a>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label={t('close')}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-white"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 relative flex items-center justify-center p-3 sm:p-6 overflow-auto" onClick={e => e.stopPropagation()}>
              {total > 1 && (
                <button
                  type="button"
                  onClick={() => setLightbox(lb => lb ? { ...lb, index: (lb.index - 1 + total) % total, zoom: false } : lb)}
                  className="fixed left-3 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-slate-900/80 hover:bg-indigo-600 text-white border border-slate-700 flex items-center justify-center shadow-lg"
                  aria-label="Предыдущая страница"
                >
                  <ChevronLeft size={22} />
                </button>
              )}

              {isPdf ? (
                <iframe
                  src={src}
                  title={cur.name}
                  className="w-full max-w-4xl h-full rounded-xl bg-white shadow-2xl"
                />
              ) : (
                <img
                  src={src}
                  alt={cur.name}
                  onClick={() => setLightbox(lb => lb ? { ...lb, zoom: !lb.zoom } : lb)}
                  className={
                    lightbox.zoom
                      ? 'max-w-none cursor-zoom-out rounded-xl shadow-2xl bg-white'
                      : 'max-w-full max-h-[78vh] object-contain cursor-zoom-in rounded-xl shadow-2xl bg-white'
                  }
                />
              )}

              {total > 1 && (
                <button
                  type="button"
                  onClick={() => setLightbox(lb => lb ? { ...lb, index: (lb.index + 1) % total, zoom: false } : lb)}
                  className="fixed right-3 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-slate-900/80 hover:bg-indigo-600 text-white border border-slate-700 flex items-center justify-center shadow-lg"
                  aria-label="Следующая страница"
                >
                  <ChevronRight size={22} />
                </button>
              )}
            </div>

            {total > 1 && (
              <div
                className="shrink-0 px-4 py-2.5 bg-slate-900/90 border-t border-slate-800 flex items-center justify-center gap-2 overflow-x-auto"
                onClick={e => e.stopPropagation()}
              >
                {lightbox.items.map((item, idx) => {
                  const thumbPdf = item.mime === 'application/pdf' || /\.pdf$/i.test(item.url)
                  const active = idx === lightbox.index
                  return (
                    <button
                      key={`${item.url}-${idx}`}
                      type="button"
                      onClick={() => setLightbox(lb => lb ? { ...lb, index: idx, zoom: false } : lb)}
                      className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 flex items-center justify-center transition ${
                        active ? 'border-indigo-400 scale-105' : 'border-slate-700 opacity-65 hover:opacity-100'
                      }`}
                    >
                      {thumbPdf
                        ? <FileText size={18} className="text-rose-400" />
                        : <img src={mediaUrl(item.url)} alt={item.name} className="w-full h-full object-cover bg-white" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })()}
    </div>
  )
}
