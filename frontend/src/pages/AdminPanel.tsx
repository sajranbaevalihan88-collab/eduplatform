import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../api/client'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'
import {
  Shield, ShieldCheck, ShieldAlert, Users, UserPlus, GraduationCap, BookOpen,
  FlaskConical, Layers, Search, RefreshCw, Ban, CheckCircle2, KeyRound, Trash2,
  Unlock, Eye, EyeOff, Link2, Unlink, AlertTriangle, Activity, Clock,
  ExternalLink, Lock, Sparkles, X, Filter, MessageSquare, Mail, Pencil, MapPin, School,
} from 'lucide-react'

const AD_DICT = {
  ru: {
    email_ph: 'Email (для входа по коду и сброса)',
    grade_ph: 'Класс (напр. 9А)',
    school_ph: 'Школа',
    region_ph: 'Область / город',
    tg_ph: 'Telegram Chat ID',
    no_email: 'без email',
    edit_user: 'Редактировать данные',
    save_changes: 'Сохранить',
    cancel: 'Отмена',
    email_invalid: 'Введите корректный email',
    updated_ok: 'Данные пользователя обновлены',
  },
  kg: {
    email_ph: 'Email (код менен кирүү жана калыбына келтирүү)',
    grade_ph: 'Класс (мис. 9А)',
    school_ph: 'Мектеп',
    region_ph: 'Облус / шаар',
    tg_ph: 'Telegram Chat ID',
    no_email: 'email жок',
    edit_user: 'Маалыматты оңдоо',
    save_changes: 'Сактоо',
    cancel: 'Жокко чыгаруу',
    email_invalid: 'Туура email жазыңыз',
    updated_ok: 'Колдонуучунун маалыматы жаңыланды',
  },
  en: {
    email_ph: 'Email (for code sign-in & recovery)',
    grade_ph: 'Grade (e.g. 9A)',
    school_ph: 'School name',
    region_ph: 'Region / city',
    tg_ph: 'Telegram Chat ID',
    no_email: 'no email',
    edit_user: 'Edit details',
    save_changes: 'Save',
    cancel: 'Cancel',
    email_invalid: 'Enter a valid email address',
    updated_ok: 'User details updated',
  },
} as const

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type AdminTab = 'overview' | 'users' | 'parents' | 'moderation' | 'security'
type ModKind = 'classrooms' | 'lessons' | 'tests'

const ROLE_LABELS: Record<string, string> = {
  student: 'Ученик',
  teacher: 'Учитель',
  parent: 'Родитель',
  admin: 'Админ',
}

const ROLE_BADGE: Record<string, string> = {
  student: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  teacher: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  parent: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  admin: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
}

const AUDIT_LABELS: Record<string, string> = {
  create_user: 'Создание аккаунта',
  update_user: 'Изменение аккаунта',
  set_password: 'Смена пароля',
  delete_user: 'Удаление аккаунта',
  unlock_login: 'Снятие блокировки входа',
  parent_link: 'Привязка родителя',
  parent_unlink: 'Отвязка родителя',
  delete_classroom: 'Удаление класса',
  delete_lesson: 'Удаление урока',
  toggle_lesson_publish: 'Публикация урока',
  delete_test: 'Удаление теста',
  toggle_test_public: 'Доступность теста',
  delete_attempt: 'Сброс попытки теста',
}

function fmtDate(iso?: string | null) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function genPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#'
  let out = ''
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

export default function AdminPanel() {
  const { lang } = useLang()
  const at = AD_DICT[lang] || AD_DICT.ru
  const [me, setMe] = useState<any>(() => {
    try { const raw = localStorage.getItem('user'); return raw ? JSON.parse(raw) : null } catch { return null }
  })
  const [authChecked, setAuthChecked] = useState(false)
  const [tab, setTab] = useState<AdminTab>('overview')

  // Overview
  const [overview, setOverview] = useState<any>(null)
  const [overviewLoading, setOverviewLoading] = useState(false)

  // Users
  const [users, setUsers] = useState<any[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [userQ, setUserQ] = useState('')
  const [userRole, setUserRole] = useState<string>('')
  const [userActive, setUserActive] = useState<string>('')
  const [busyUserId, setBusyUserId] = useState<number | null>(null)

  // Inline password reset
  const [pwTarget, setPwTarget] = useState<string | null>(null)
  const [pwValue, setPwValue] = useState('')
  const [pwVisible, setPwVisible] = useState(true)
  const [pwBusy, setPwBusy] = useState(false)

  // Inline user edit (email, name, grade, school, region, telegram)
  const [editUserId, setEditUserId] = useState<number | null>(null)
  const [editForm, setEditForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    grade: '',
    school_name: '',
    region: '',
    telegram_chat_id: '',
  })

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    username: '',
    first_name: '',
    last_name: '',
    email: '',
    grade: '',
    school_name: '',
    region: '',
    role: 'student',
    password: '',
  })
  const [createBusy, setCreateBusy] = useState(false)

  // Parents tab
  const [parents, setParents] = useState<any[]>([])
  const [parentsLoading, setParentsLoading] = useState(false)
  const [linkParent, setLinkParent] = useState('')
  const [linkStudent, setLinkStudent] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [newParent, setNewParent] = useState({ username: '', first_name: '', email: '', password: '' })
  const [newParentBusy, setNewParentBusy] = useState(false)

  // Moderation tab
  const [modKind, setModKind] = useState<ModKind>('classrooms')
  const [modQ, setModQ] = useState('')
  const [modItems, setModItems] = useState<any[]>([])
  const [modLoading, setModLoading] = useState(false)
  const [modBusyId, setModBusyId] = useState<number | null>(null)

  // Security & Audit tab
  const [flagged, setFlagged] = useState<any[]>([])
  const [auditLog, setAuditLog] = useState<any[]>([])
  const [secLoading, setSecLoading] = useState(false)

  useEffect(() => {
    client.get('/auth/me/')
      .then(r => { setMe(r.data); setAuthChecked(true) })
      .catch(() => setAuthChecked(true))
  }, [])

  const isAdmin = !!me && (me.role === 'admin' || me.is_staff || me.is_superuser)
  const isSuper = !!me?.is_superuser

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true)
    try {
      const r = await client.get('/admin/overview/')
      setOverview(r.data)
    } catch (e: any) {
      toast(e?.response?.data?.error || e?.response?.data?.detail || 'Не удалось загрузить обзор', 'error')
    }
    setOverviewLoading(false)
  }, [])

  const loadUsers = useCallback(async (q = userQ, role = userRole, active = userActive) => {
    setUsersLoading(true)
    try {
      const params: Record<string, string> = {}
      if (q.trim()) params.q = q.trim()
      if (role) params.role = role
      if (active) params.active = active
      const r = await client.get('/admin/users/', { params })
      setUsers(Array.isArray(r.data) ? r.data : [])
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Не удалось загрузить пользователей', 'error')
    }
    setUsersLoading(false)
  }, [userQ, userRole, userActive])

  const loadParents = useCallback(async () => {
    setParentsLoading(true)
    try {
      const r = await client.get('/auth/parents/')
      setParents(Array.isArray(r.data) ? r.data : [])
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Не удалось загрузить родителей', 'error')
    }
    setParentsLoading(false)
  }, [])

  const loadModeration = useCallback(async (kind = modKind, q = modQ) => {
    setModLoading(true)
    try {
      const params: Record<string, string> = { kind }
      if (q.trim()) params.q = q.trim()
      const r = await client.get('/admin/moderation/', { params })
      setModItems(Array.isArray(r.data) ? r.data : [])
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Не удалось загрузить список модерации', 'error')
    }
    setModLoading(false)
  }, [modKind, modQ])

  const loadSecurity = useCallback(async () => {
    setSecLoading(true)
    try {
      const [ac, au] = await Promise.all([
        client.get('/admin/moderation/', { params: { kind: 'anticheat' } }),
        client.get('/admin/audit/'),
      ])
      setFlagged(Array.isArray(ac.data) ? ac.data : [])
      setAuditLog(Array.isArray(au.data) ? au.data : [])
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Не удалось загрузить журнал безопасности', 'error')
    }
    setSecLoading(false)
  }, [])

  useEffect(() => {
    if (!isAdmin) return
    if (tab === 'overview') loadOverview()
    if (tab === 'users') loadUsers()
    if (tab === 'parents') {
      loadParents()
      if (users.length === 0) loadUsers('', '', '')
    }
    if (tab === 'moderation') loadModeration()
    if (tab === 'security') loadSecurity()
  }, [isAdmin, tab]) // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch users on filter change when on users tab
  useEffect(() => {
    if (!isAdmin || tab !== 'users') return
    const timer = setTimeout(() => loadUsers(userQ, userRole, userActive), 220)
    return () => clearTimeout(timer)
  }, [userQ, userRole, userActive]) // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch moderation on kind/search change
  useEffect(() => {
    if (!isAdmin || tab !== 'moderation') return
    const timer = setTimeout(() => loadModeration(modKind, modQ), 200)
    return () => clearTimeout(timer)
  }, [modKind, modQ]) // eslint-disable-line react-hooks/exhaustive-deps

  const studentUsernames = useMemo(
    () => users.filter(u => u.role === 'student').map(u => ({ username: u.username, name: u.first_name || u.username })),
    [users]
  )

  const refreshActiveTab = () => {
    if (tab === 'overview') loadOverview()
    else if (tab === 'users') loadUsers()
    else if (tab === 'parents') loadParents()
    else if (tab === 'moderation') loadModeration()
    else if (tab === 'security') loadSecurity()
  }

  // --- User actions ---
  const canManageRow = (u: any) => {
    if (u.id === me?.id) return false
    const targetAdmin = u.is_superuser || u.is_staff || u.role === 'admin'
    if (targetAdmin && !isSuper) return false
    if (u.is_superuser) return false
    return true
  }

  const updateUser = async (u: any, patch: Record<string, any>, successMsg: string) => {
    setBusyUserId(u.id)
    try {
      await client.patch(`/admin/users/${u.id}/`, patch)
      toast(successMsg, 'success')
      await loadUsers()
    } catch (e: any) {
      toast(e?.response?.data?.error || e?.response?.data?.detail || 'Ошибка обновления', 'error')
    }
    setBusyUserId(null)
  }

  const handleSetPassword = async (username: string) => {
    if (pwBusy || pwValue.length < 8) return
    setPwBusy(true)
    try {
      await client.post('/auth/set-user-password/', { username, new_password: pwValue })
      toast(`Пароль для @${username} обновлён; старые сессии сброшены`, 'success')
      setPwTarget(null)
      setPwValue('')
    } catch (e: any) {
      toast(e?.response?.data?.error || e?.response?.data?.detail || 'Не удалось сменить пароль', 'error')
    }
    setPwBusy(false)
  }

  const handleDeleteUser = async (u: any) => {
    if (!window.confirm(`Удалить аккаунт @${u.username} безвозвратно? Все его данные будут удалены.`)) return
    setBusyUserId(u.id)
    try {
      await client.post('/auth/delete-user/', { username: u.username })
      toast(`Аккаунт @${u.username} удалён`, 'success')
      await loadUsers()
    } catch (e: any) {
      toast(e?.response?.data?.error || e?.response?.data?.detail || 'Не удалось удалить пользователя', 'error')
    }
    setBusyUserId(null)
  }

  const handleCreateUser = async () => {
    if (createBusy) return
    if (createForm.username.trim().length < 3) { toast('Логин должен быть не короче 3 символов', 'error'); return }
    if (createForm.password.length < 8) { toast('Пароль должен быть не короче 8 символов', 'error'); return }
    if (createForm.email.trim() && !EMAIL_RE.test(createForm.email.trim())) { toast(at.email_invalid, 'error'); return }
    setCreateBusy(true)
    try {
      await client.post('/admin/users/create/', {
        username: createForm.username.trim(),
        first_name: createForm.first_name.trim(),
        last_name: createForm.last_name.trim(),
        email: createForm.email.trim().toLowerCase(),
        grade: createForm.grade.trim(),
        school_name: createForm.school_name.trim(),
        region: createForm.region.trim(),
        role: createForm.role,
        password: createForm.password,
      })
      toast(`Пользователь @${createForm.username.trim()} создан`, 'success')
      setCreateForm({ username: '', first_name: '', last_name: '', email: '', grade: '', school_name: '', region: '', role: 'student', password: '' })
      setCreateOpen(false)
      loadUsers()
      loadOverview()
    } catch (e: any) {
      toast(e?.response?.data?.error || e?.response?.data?.detail || 'Ошибка создания аккаунта', 'error')
    }
    setCreateBusy(false)
  }

  const openEditUser = (u: any) => {
    if (editUserId === u.id) {
      setEditUserId(null)
      return
    }
    setPwTarget(null)
    setEditUserId(u.id)
    setEditForm({
      first_name: u.first_name || '',
      last_name: u.last_name || '',
      email: u.email || '',
      grade: u.grade || '',
      school_name: u.school_name || '',
      region: u.region || '',
      telegram_chat_id: u.telegram_chat_id || '',
    })
  }

  const handleSaveEditUser = async (u: any) => {
    if (editForm.email.trim() && !EMAIL_RE.test(editForm.email.trim())) {
      toast(at.email_invalid, 'error')
      return
    }
    setBusyUserId(u.id)
    try {
      await client.patch(`/admin/users/${u.id}/`, {
        first_name: editForm.first_name.trim(),
        last_name: editForm.last_name.trim(),
        email: editForm.email.trim().toLowerCase(),
        grade: editForm.grade.trim(),
        school_name: editForm.school_name.trim(),
        region: editForm.region.trim(),
        telegram_chat_id: editForm.telegram_chat_id.trim(),
      })
      toast(`${at.updated_ok} (@${u.username})`, 'success')
      setEditUserId(null)
      await loadUsers()
    } catch (e: any) {
      toast(e?.response?.data?.error || e?.response?.data?.detail || 'Ошибка обновления', 'error')
    }
    setBusyUserId(null)
  }

  // --- Parent actions ---
  const handleCreateParent = async () => {
    if (newParentBusy) return
    if (newParent.username.trim().length < 3 || newParent.password.length < 8) {
      toast('Укажите логин (от 3 символов) и пароль (от 8 символов)', 'error')
      return
    }
    if (newParent.email.trim() && !EMAIL_RE.test(newParent.email.trim())) {
      toast(at.email_invalid, 'error')
      return
    }
    setNewParentBusy(true)
    try {
      await client.post('/auth/parents/create/', {
        username: newParent.username.trim(),
        first_name: newParent.first_name.trim(),
        email: newParent.email.trim().toLowerCase(),
        password: newParent.password,
      })
      toast(`Родитель @${newParent.username.trim()} создан`, 'success')
      setNewParent({ username: '', first_name: '', email: '', password: '' })
      loadParents()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Не удалось создать родителя', 'error')
    }
    setNewParentBusy(false)
  }

  const handleParentLink = async (parentUsername: string, studentUsername: string, action: 'link' | 'unlink') => {
    if (linkBusy || !parentUsername.trim() || !studentUsername.trim()) return
    setLinkBusy(true)
    try {
      await client.post('/auth/parents/link/', {
        parent_username: parentUsername.trim(),
        student_username: studentUsername.trim(),
        action,
      })
      toast(action === 'link' ? `Ребёнок @${studentUsername} привязан к @${parentUsername}` : `Связь @${parentUsername} ↔ @${studentUsername} удалена`, 'success')
      if (action === 'link') setLinkStudent('')
      loadParents()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка операции', 'error')
    }
    setLinkBusy(false)
  }

  // --- Moderation actions ---
  const handleModAction = async (action: string, id: number, confirmMsg?: string) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return
    setModBusyId(id)
    try {
      await client.post('/admin/moderation/action/', { action, id })
      toast('Действие выполнено', 'success')
      if (action === 'delete_attempt') {
        loadSecurity()
        loadOverview()
      } else {
        loadModeration()
      }
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка модерации', 'error')
    }
    setModBusyId(null)
  }

  if (!authChecked) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <div className="skeleton h-40 rounded-2xl" />
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <Lock size={28} />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Только для администраторов</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Центр управления платформой доступен только аккаунтам с правами администратора или суперпользователя.
        </p>
        <Link to="/dashboard" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm">
          Вернуться на главную
        </Link>
      </div>
    )
  }

  const tabs: { id: AdminTab; label: string; icon: any; badge?: number }[] = [
    { id: 'overview', label: 'Обзор', icon: Activity },
    { id: 'users', label: 'Пользователи', icon: Users, badge: overview?.users?.total },
    { id: 'parents', label: 'Родители и дети', icon: Link2, badge: overview?.content?.parent_links },
    { id: 'moderation', label: 'Модерация', icon: Layers },
    { id: 'security', label: 'Античит и Журнал', icon: ShieldAlert, badge: overview?.anticheat_flagged?.length || undefined },
  ]

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10 page-enter">
      {/* HERO HEADER */}
      <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/20 p-5 sm:p-6 text-white relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
              <ShieldCheck size={13} />
              {isSuper ? 'Суперадминистратор' : 'Администратор платформы'} · @{me.username}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight">
              Центр управления EduPlatform
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Управление ролями и блокировками с мгновенным отзывом сессий, привязка родителей, модерация классов/уроков/тестов и контроль античита ShotGuard.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshActiveTab}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition"
            >
              <RefreshCw size={15} /> Обновить
            </button>
            <button
              type="button"
              onClick={() => { setTab('users'); setCreateOpen(true) }}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-lg transition"
            >
              <UserPlus size={16} /> Новый аккаунт
            </button>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="flex gap-2 mt-5 overflow-x-auto pb-1">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition border ${tab === t.id
                  ? 'bg-white text-slate-900 border-white shadow-sm'
                  : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                }`}
            >
              <t.icon size={15} />
              {t.label}
              {t.badge !== undefined && t.badge > 0 && (
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${tab === t.id ? 'bg-indigo-100 text-indigo-700' : 'bg-white/15 text-white'
                  }`}>
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {overviewLoading && !overview ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-28 rounded-2xl" />)}
            </div>
          ) : overview && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>Пользователи</span>
                    <Users size={16} className="text-indigo-500" />
                  </div>
                  <div className="text-3xl font-black text-slate-900 dark:text-white mt-1">{overview.users.total}</div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                    {`+${overview.users.new_7d} за 7 дн. · активных ${overview.users.active_7d}`}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>Роли в системе</span>
                    <GraduationCap size={16} className="text-violet-500" />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                    <span className="text-slate-600 dark:text-slate-300">Ученики: <b>{overview.users.students}</b></span>
                    <span className="text-slate-600 dark:text-slate-300">Учителя: <b>{overview.users.teachers}</b></span>
                    <span className="text-slate-600 dark:text-slate-300">Родители: <b>{overview.users.parents}</b></span>
                    <span className="text-slate-600 dark:text-slate-300">Админы: <b>{overview.users.admins}</b></span>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>Учебный контент</span>
                    <BookOpen size={16} className="text-blue-500" />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                    <span className="text-slate-600 dark:text-slate-300">Классы: <b>{overview.content.classrooms}</b></span>
                    <span className="text-slate-600 dark:text-slate-300">Уроки: <b>{overview.content.lessons_published}/{overview.content.lessons_total}</b></span>
                    <span className="text-slate-600 dark:text-slate-300">Тесты: <b>{overview.content.tests_total}</b></span>
                    <span className="text-slate-600 dark:text-slate-300">Работ: <b>{overview.content.submissions_total}</b></span>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>Безопасность и связь</span>
                    <ShieldAlert size={16} className={overview.users.banned > 0 || overview.anticheat_flagged.length > 0 ? 'text-rose-500' : 'text-emerald-500'} />
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    <div className="text-slate-600 dark:text-slate-300">Забанено: <b className={overview.users.banned > 0 ? 'text-rose-600 dark:text-rose-400' : ''}>{overview.users.banned}</b></div>
                    <div className="text-slate-600 dark:text-slate-300">Флагов ShotGuard: <b className={overview.anticheat_flagged.length > 0 ? 'text-amber-600 dark:text-amber-400' : ''}>{overview.anticheat_flagged.length}</b></div>
                    <div className="text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap"><MessageSquare size={11} /> Сообщений: <b>{overview.content.messages_total}</b></span>
                      <span className="whitespace-nowrap">· Связей: <b>{overview.content.parent_links}</b></span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                {/* Recent Anti-cheat flags */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm sm:text-base">
                      <AlertTriangle size={17} className="text-amber-500" /> Последние сигналы ShotGuard
                    </h2>
                    <button onClick={() => setTab('security')} className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                      {`Все (${overview.anticheat_flagged.length})`}
                    </button>
                  </div>
                  {overview.anticheat_flagged.length === 0 ? (
                    <div className="py-8 text-center text-sm text-slate-400">
                      Нарушений в тестах не зафиксировано
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.anticheat_flagged.slice(0, 6).map((a: any) => (
                        <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {a.student_name} <span className="text-xs font-mono text-slate-400">@{a.student_username}</span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {a.test_title} · {a.score}% · {fmtDate(a.created_at)}
                            </div>
                          </div>
                          <span className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold shrink-0">
                            {`${a.violation_count} наруш.`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Audit Log */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm sm:text-base">
                      <Clock size={17} className="text-indigo-500" /> Последние действия админов
                    </h2>
                    <button onClick={() => setTab('security')} className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                      Весь журнал
                    </button>
                  </div>
                  {(!overview.audit_log || overview.audit_log.length === 0) ? (
                    <div className="py-8 text-center text-sm text-slate-400">
                      Журнал пока пуст — действия появятся здесь автоматически
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[280px] overflow-y-auto">
                      {overview.audit_log.slice(0, 8).map((ev: any, idx: number) => (
                        <div key={idx} className="py-2 text-xs flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800 dark:text-slate-100">@{ev.actor}</span>{' '}
                            <span className="text-indigo-600 dark:text-indigo-400 font-semibold">{AUDIT_LABELS[ev.action] || ev.action}</span>{' '}
                            <span className="font-mono text-slate-600 dark:text-slate-300">{ev.target}</span>
                            {ev.detail && <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{ev.detail}</div>}
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">{fmtDate(ev.at || ev.ts)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 2: USERS ==================== */}
      {tab === 'users' && (
        <div className="space-y-4">
          {/* Create User Panel */}
          {createOpen && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-emerald-500/40 p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus size={17} className="text-emerald-500" /> Создать нового пользователя
                </h2>
                <button onClick={() => setCreateOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600"><X size={16} /></button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  value={createForm.username}
                  onChange={e => setCreateForm({ ...createForm, username: e.target.value })}
                  placeholder="Логин (обязательно)"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <input
                  type="email"
                  value={createForm.email}
                  onChange={e => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder={at.email_ph}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <input
                  value={createForm.first_name}
                  onChange={e => setCreateForm({ ...createForm, first_name: e.target.value })}
                  placeholder="Имя"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <input
                  value={createForm.last_name}
                  onChange={e => setCreateForm({ ...createForm, last_name: e.target.value })}
                  placeholder="Фамилия"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <select
                  value={createForm.role}
                  onChange={e => setCreateForm({ ...createForm, role: e.target.value })}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold dark:text-white"
                >
                  <option value="student">Ученик</option>
                  <option value="teacher">Учитель</option>
                  <option value="parent">Родитель</option>
                  {isSuper && <option value="admin">Администратор</option>}
                </select>
                <input
                  value={createForm.grade}
                  onChange={e => setCreateForm({ ...createForm, grade: e.target.value })}
                  placeholder={at.grade_ph}
                  maxLength={16}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <input
                  value={createForm.school_name}
                  onChange={e => setCreateForm({ ...createForm, school_name: e.target.value })}
                  placeholder={at.school_ph}
                  maxLength={160}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <div className="flex gap-1.5">
                  <input
                    value={createForm.password}
                    onChange={e => setCreateForm({ ...createForm, password: e.target.value })}
                    placeholder="Пароль (8+)"
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setCreateForm({ ...createForm, password: genPassword() })}
                    title="Сгенерировать пароль"
                    className="px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                  >
                    <Sparkles size={15} />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isSuper ? 'Суперадмин может создавать аккаунты любых ролей, включая администраторов.' : 'Создавать других администраторов может только суперпользователь.'}
                </span>
                <button
                  type="button"
                  onClick={handleCreateUser}
                  disabled={createBusy}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold disabled:opacity-50"
                >
                  {createBusy ? 'Создаём…' : 'Создать аккаунт'}
                </button>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={userQ}
                onChange={e => setUserQ(e.target.value)}
                placeholder="Поиск по логину, имени, фамилии или email…"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { v: '', l: 'Все роли' },
                { v: 'student', l: 'Ученики' },
                { v: 'teacher', l: 'Учителя' },
                { v: 'parent', l: 'Родители' },
                { v: 'admin', l: 'Админы' },
              ].map(f => (
                <button
                  key={f.v}
                  type="button"
                  onClick={() => setUserRole(f.v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${userRole === f.v
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                >
                  {f.l}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Filter size={14} className="text-slate-400" />
              <select
                value={userActive}
                onChange={e => setUserActive(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold dark:text-white"
              >
                <option value="">Любой статус</option>
                <option value="1">Активные</option>
                <option value="0">Забаненные</option>
              </select>
            </div>
          </div>

          {/* Users list */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Найдено пользователей: <b className="text-slate-900 dark:text-white">{users.length}</b></span>
              {usersLoading && <span className="text-indigo-500 font-semibold">Загрузка…</span>}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map(u => {
                const manageable = canManageRow(u)
                const busy = busyUserId === u.id
                return (
                  <div key={u.id} className={`p-3.5 sm:px-4 transition ${!u.is_active ? 'bg-rose-50/50 dark:bg-rose-950/15' : ''}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {[u.first_name, u.last_name].filter(Boolean).join(' ') || u.username}
                          </span>
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">@{u.username}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ROLE_BADGE[u.role] || ROLE_BADGE.student}`}>
                            {ROLE_LABELS[u.role] || u.role}
                          </span>
                          {u.is_superuser && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                              SUPER
                            </span>
                          )}
                          {!u.is_active && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                              ЗАБАНЕН
                            </span>
                          )}
                          {u.is_locked && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                              ЛОК ВХОДА
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>ID {u.id}</span>
                          {u.email ? (
                            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-medium break-all">
                              <Mail size={11} className="text-indigo-500 shrink-0" /> {u.email}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400 italic">
                              <Mail size={11} className="shrink-0" /> {at.no_email}
                            </span>
                          )}
                          {u.grade && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold">
                              {u.grade}
                            </span>
                          )}
                          {u.school_name && (
                            <span className="inline-flex items-center gap-1">
                              <School size={11} className="shrink-0" /> {u.school_name}
                            </span>
                          )}
                          {u.region && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={11} className="shrink-0" /> {u.region}
                            </span>
                          )}
                          <span>Классов: {u.classes_count}</span>
                          {u.role === 'parent' && <span>Детей: {u.children_count}</span>}
                          {u.role === 'student' && u.parents_count > 0 && <span>Родителей: {u.parents_count}</span>}
                          <span>Вход: {fmtDate(u.last_login)}</span>
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {u.id === me.id ? (
                          <span className="text-xs font-semibold text-slate-400 px-2">Это вы</span>
                        ) : manageable ? (
                          <>
                            <select
                              value={u.role}
                              disabled={busy}
                              aria-label={`Роль ${u.username}`}
                              onChange={e => updateUser(u, { role: e.target.value }, `Роль @${u.username} изменена на ${ROLE_LABELS[e.target.value]}`)}
                              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold dark:text-white"
                            >
                              <option value="student">Ученик</option>
                              <option value="teacher">Учитель</option>
                              <option value="parent">Родитель</option>
                              {isSuper && <option value="admin">Админ</option>}
                            </select>

                            {u.is_locked && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => updateUser(u, { unlock_login: true }, `Блокировка входа снята с @${u.username}`)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100 text-xs font-semibold flex items-center gap-1"
                                title="Снять блокировку после неудачных попыток входа"
                              >
                                <Unlock size={13} /> Разлок
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => updateUser(
                                u,
                                { is_active: !u.is_active },
                                u.is_active ? `Аккаунт @${u.username} заблокирован, сессии разорваны` : `Аккаунт @${u.username} разблокирован`
                              )}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${u.is_active
                                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                                }`}
                              title={u.is_active ? 'Забанить пользователя' : 'Разбанить пользователя'}
                            >
                              {u.is_active ? <><Ban size={13} /> Бан</> : <><CheckCircle2 size={13} /> Разбан</>}
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openEditUser(u)}
                              className={`p-2 rounded-lg transition ${editUserId === u.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}
                              title={at.edit_user}
                            >
                              <Pencil size={14} />
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => { setEditUserId(null); setPwTarget(pwTarget === u.username ? null : u.username); setPwValue('') }}
                              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                              title="Сменить пароль"
                            >
                              <KeyRound size={14} />
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteUser(u)}
                              className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400"
                              title="Удалить аккаунт"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400 px-2" title="Защищено: требуется суперадмин">
                            <Shield size={13} /> Защищён
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Inline user edit bar */}
                    {editUserId === u.id && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <input
                            type="email"
                            value={editForm.email}
                            onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                            placeholder={at.email_ph}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                          />
                          <input
                            value={editForm.first_name}
                            onChange={e => setEditForm({ ...editForm, first_name: e.target.value })}
                            placeholder="Имя"
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                          />
                          <input
                            value={editForm.last_name}
                            onChange={e => setEditForm({ ...editForm, last_name: e.target.value })}
                            placeholder="Фамилия"
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                          />
                          <input
                            value={editForm.grade}
                            onChange={e => setEditForm({ ...editForm, grade: e.target.value })}
                            placeholder={at.grade_ph}
                            maxLength={16}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                          />
                          <input
                            value={editForm.school_name}
                            onChange={e => setEditForm({ ...editForm, school_name: e.target.value })}
                            placeholder={at.school_ph}
                            maxLength={160}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                          />
                          <input
                            value={editForm.region}
                            onChange={e => setEditForm({ ...editForm, region: e.target.value })}
                            placeholder={at.region_ph}
                            maxLength={80}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                          />
                          <input
                            value={editForm.telegram_chat_id}
                            onChange={e => setEditForm({ ...editForm, telegram_chat_id: e.target.value })}
                            placeholder={at.tg_ph}
                            maxLength={64}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono dark:text-white"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSaveEditUser(u)}
                              className="flex-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-40"
                            >
                              {busy ? '…' : at.save_changes}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditUserId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold"
                            >
                              {at.cancel}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Inline password reset bar */}
                    {pwTarget === u.username && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        <input
                          autoFocus
                          type={pwVisible ? 'text' : 'password'}
                          value={pwValue}
                          onChange={e => setPwValue(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && handleSetPassword(u.username)}
                          placeholder="Новый пароль (от 8 символов)"
                          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono dark:text-white"
                        />
                        <button type="button" onClick={() => setPwValue(genPassword())} className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Сгенерировать
                        </button>
                        <button type="button" onClick={() => setPwVisible(v => !v)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {pwVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <button
                          type="button"
                          disabled={pwBusy || pwValue.length < 8}
                          onClick={() => handleSetPassword(u.username)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40"
                        >
                          {pwBusy ? '…' : 'Сохранить пароль'}
                        </button>
                        <button type="button" onClick={() => setPwTarget(null)} className="p-1.5 text-slate-400 hover:text-slate-600">
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
              {!usersLoading && users.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-400">Пользователи не найдены</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: PARENTS & CHILDREN ==================== */}
      {tab === 'parents' && (
        <div className="space-y-4">
          <div className="grid lg:grid-cols-2 gap-4">
            {/* Quick Link */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm sm:text-base">
                <Link2 size={17} className="text-indigo-500" /> Привязать родителя к ребёнку
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Родитель также может привязать ребёнка самостоятельно в разделе «Мои дети» по 6-значному коду из профиля ученика.
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                <div>
                  <input
                    list="adm-parents-list"
                    value={linkParent}
                    onChange={e => setLinkParent(e.target.value)}
                    placeholder="Логин родителя"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                  />
                  <datalist id="adm-parents-list">
                    {parents.map(p => <option key={p.id} value={p.username}>{p.first_name || p.username}</option>)}
                  </datalist>
                </div>
                <div>
                  <input
                    list="adm-students-list"
                    value={linkStudent}
                    onChange={e => setLinkStudent(e.target.value)}
                    placeholder="Логин ученика"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                  />
                  <datalist id="adm-students-list">
                    {studentUsernames.map(s => <option key={s.username} value={s.username}>{s.name}</option>)}
                  </datalist>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={linkBusy || !linkParent.trim() || !linkStudent.trim()}
                  onClick={() => handleParentLink(linkParent, linkStudent, 'link')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Link2 size={14} /> Привязать
                </button>
                <button
                  type="button"
                  disabled={linkBusy || !linkParent.trim() || !linkStudent.trim()}
                  onClick={() => handleParentLink(linkParent, linkStudent, 'unlink')}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 hover:text-rose-600 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Unlink size={14} /> Отвязать
                </button>
              </div>
            </div>

            {/* Quick Create Parent */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm sm:text-base">
                <UserPlus size={17} className="text-violet-500" /> Быстро создать родителя
              </h2>
              <div className="grid sm:grid-cols-2 gap-2">
                <input
                  value={newParent.username}
                  onChange={e => setNewParent({ ...newParent, username: e.target.value })}
                  placeholder="Логин"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <input
                  value={newParent.first_name}
                  onChange={e => setNewParent({ ...newParent, first_name: e.target.value })}
                  placeholder="Имя"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <input
                  type="email"
                  value={newParent.email}
                  onChange={e => setNewParent({ ...newParent, email: e.target.value })}
                  placeholder={at.email_ph}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
                <input
                  value={newParent.password}
                  onChange={e => setNewParent({ ...newParent, password: e.target.value })}
                  placeholder="Пароль (8+)"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={newParentBusy}
                onClick={handleCreateParent}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold disabled:opacity-40"
              >
                {newParentBusy ? 'Создаём…' : 'Создать родительский аккаунт'}
              </button>
            </div>
          </div>

          {/* Parents directory */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Всего родителей: <b className="text-slate-900 dark:text-white">{parents.length}</b></span>
              {parentsLoading && <span className="text-indigo-500 font-semibold">Загрузка…</span>}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {parents.map(p => (
                <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                      <span>{p.first_name || p.username}</span>
                      <span className="text-xs font-mono text-slate-400">@{p.username}</span>
                      {p.email && (
                        <span className="inline-flex items-center gap-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                          <Mail size={11} className="text-indigo-500" /> {p.email}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {(p.children || []).length === 0 ? (
                        <span className="text-xs text-slate-400">Дети ещё не привязаны</span>
                      ) : (
                        p.children.map((ch: any) => (
                          <span key={ch.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                            {ch.first_name || ch.username} (@{ch.username})
                            <button
                              type="button"
                              onClick={() => handleParentLink(p.username, ch.username, 'unlink')}
                              className="hover:text-rose-600 transition"
                              title="Отвязать ребёнка"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLinkParent(p.username)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    + Выбрать для привязки
                  </button>
                </div>
              ))}
              {!parentsLoading && parents.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-400">Родительских аккаунтов пока нет</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: MODERATION ==================== */}
      {tab === 'moderation' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-3">
            <div className="flex gap-1.5">
              {[
                { id: 'classrooms' as ModKind, label: 'Классы', icon: GraduationCap },
                { id: 'lessons' as ModKind, label: 'Уроки', icon: Layers },
                { id: 'tests' as ModKind, label: 'Тесты', icon: FlaskConical },
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModKind(m.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${modKind === m.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                >
                  <m.icon size={14} /> {m.label}
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[200px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={modQ}
                onChange={e => setModQ(e.target.value)}
                placeholder="Поиск по названию, автору или коду…"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Объектов: <b className="text-slate-900 dark:text-white">{modItems.length}</b></span>
              {modLoading && <span className="text-indigo-500 font-semibold">Загрузка…</span>}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {modItems.map(item => {
                const busy = modBusyId === item.id
                return (
                  <div key={item.id} className="p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{item.title}</span>
                        {modKind === 'classrooms' && item.code && (
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {item.code}
                          </span>
                        )}
                        {modKind === 'classrooms' && item.is_paid && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            Платный
                          </span>
                        )}
                        {modKind === 'lessons' && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${item.is_published ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
                            {item.is_published ? 'Опубликован' : 'Черновик'}
                          </span>
                        )}
                        {modKind === 'tests' && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${item.is_public ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
                            {item.is_public ? 'Публичный' : 'Приватный'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-x-3">
                        <span>{`Автор: @${item.owner}`}</span>
                        {item.subject && <span>{`Предмет: ${item.subject}`}</span>}
                        {modKind === 'classrooms' && <span>{`Учеников: ${item.students_count} · Заданий: ${item.assignments_count}`}</span>}
                        {modKind === 'tests' && <span>{`Вопросов: ${item.questions_count} · Попыток: ${item.attempts_count}`}</span>}
                        <span>{fmtDate(item.created_at)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {modKind === 'classrooms' && (
                        <Link to={`/classes/${item.id}`} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200" title="Открыть класс">
                          <ExternalLink size={14} />
                        </Link>
                      )}
                      {modKind === 'lessons' && (
                        <>
                          <Link to={`/lessons/${item.id}`} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200" title="Открыть урок">
                            <ExternalLink size={14} />
                          </Link>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleModAction('toggle_lesson_publish', item.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-semibold"
                          >
                            {item.is_published ? 'Снять с публ.' : 'Опубликовать'}
                          </button>
                        </>
                      )}
                      {modKind === 'tests' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleModAction('toggle_test_public', item.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-semibold"
                        >
                          {item.is_public ? 'Скрыть' : 'Открыть'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleModAction(
                          modKind === 'classrooms' ? 'delete_classroom' : modKind === 'lessons' ? 'delete_lesson' : 'delete_test',
                          item.id,
                          `Удалить «${item.title}»?`
                        )}
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                        title="Удалить"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )
              })}
              {!modLoading && modItems.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-400">Ничего не найдено</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: SECURITY & AUDIT ==================== */}
      {tab === 'security' && (
        <div className="space-y-5">
          {/* ShotGuard Anti-cheat */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert size={18} className="text-rose-500" /> ShotGuard — нарушения на тестах
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Попытки с переключением вкладок, выходом из полноэкранного режима или попыткой скриншота. Можно сбросить попытку для пересдачи.
                </p>
              </div>
              {secLoading && <span className="text-xs text-indigo-500 font-semibold">Обновляем…</span>}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {flagged.map(a => (
                <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{a.student_name}</span>
                      <span className="text-xs font-mono text-slate-400">@{a.student_username}</span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs font-bold">
                        {`${a.violation_count} наруш.`}
                      </span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{`Результат: ${a.score}%`}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Тест: <b className="text-slate-700 dark:text-slate-200">{a.test_title}</b> · {fmtDate(a.created_at)}
                    </div>
                    {Array.isArray(a.violations) && a.violations.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {a.violations.map((v: any, idx: number) => (
                          <span key={idx} className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                            {typeof v === 'string' ? v : (v.type || v.reason || JSON.stringify(v))}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={modBusyId === a.id}
                    onClick={() => handleModAction('delete_attempt', a.id, `Сбросить попытку @${a.student_username} в тесте «${a.test_title}»?`)}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Trash2 size={13} /> Сбросить попытку
                  </button>
                </div>
              ))}
              {!secLoading && flagged.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-400">Нарушений античита нет</div>
              )}
            </div>
          </div>

          {/* Audit Log */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock size={18} className="text-indigo-500" /> Журнал действий администраторов
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Последние 150 событий смены ролей, блокировок, паролей, привязок и модерации контента.
              </p>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
              {auditLog.map((ev, idx) => (
                <div key={idx} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-900 dark:text-white">@{ev.actor}</span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                      {AUDIT_LABELS[ev.action] || ev.action}
                    </span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">{ev.target}</span>
                    {ev.detail && <span className="text-slate-500 dark:text-slate-400">— {ev.detail}</span>}
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{fmtDate(ev.at || ev.ts)}</span>
                </div>
              ))}
              {!secLoading && auditLog.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-400">Пока нет записей в журнале аудита</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
