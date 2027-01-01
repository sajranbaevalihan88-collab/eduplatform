import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, LayoutDashboard, PenTool, Presentation, FlaskConical, LogOut, Menu, X, User, ChevronLeft, PanelLeftClose, PanelLeft, Sun, Moon, Languages, Sparkles, Code2, FileText, Gamepad2, Accessibility, GraduationCap, Info, Database, Volume2, VolumeX, Music, FolderLock, BookOpenCheck, UsersRound, ListTree, TrendingUp, MessageSquare, Medal, Download, RefreshCw, ShieldCheck, Globe } from 'lucide-react'
import A11yPanel from './A11yPanel'
import { useState, useEffect, useRef } from 'react'
import client, { mediaSrc } from '../api/client'
import { useTheme, useAccessibility, toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'
import { setDomTranslateLang } from '../context/autoTranslate'
import { isSfxMuted, setSfxMuted, sfx, startBgMusic, stopBgMusic, getBgMusicStyle, type BgMusicStyle } from '../utils/sfx'
import { usePWA, clearPwaApiCache } from '../hooks/usePWA'
import { prefetchByPath } from '../utils/prefetch'
import { clearOfflineStore, flushOfflineQueue, getPendingOfflineSubmits } from '../utils/offlineStore'

export default function Layout({ children }: { children: React.ReactNode }) {
  const loc = useLocation()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [me,setMe]=useState<any>(null)
  const [hideSidebar,setHideSidebar]=useState(false)
  const [showLang,setShowLang]=useState(false)
  const [showA11y,setShowA11y]=useState(false)
  const [sfxOff,setSfxOff]=useState(()=>isSfxMuted())
  const [musicStyle,setMusicStyle]=useState<BgMusicStyle | null>(()=>getBgMusicStyle())
  const [isOffline,setIsOffline]=useState(()=>typeof navigator !== 'undefined' && !navigator.onLine)
  const [pendingOffline,setPendingOffline]=useState(()=>getPendingOfflineSubmits().length)
  const pwa = usePWA()
  const syncOfflineNow = async () => {
    const token = localStorage.getItem('token') || localStorage.getItem('access')
    if (!token) return
    const res = await flushOfflineQueue(client)
    setPendingOffline(res.remaining)
    if (res.synced.length > 0) {
      toast(`Отправлено офлайн-тестов в журнал: ${res.synced.length}`, 'success')
    }
  }
  useEffect(()=>{
    const syncAudio=()=>{ setSfxOff(isSfxMuted()); setMusicStyle(getBgMusicStyle()) }
    window.addEventListener('audio-state-change', syncAudio)
    return ()=>window.removeEventListener('audio-state-change', syncAudio)
  },[])
  useEffect(()=>{
    const onOnline=()=>{ setIsOffline(false); syncOfflineNow() }
    const onOffline=()=>setIsOffline(true)
    const onQueue=()=>setPendingOffline(getPendingOfflineSubmits().length)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('offline-queue-change', onQueue)
    if (typeof navigator !== 'undefined' && navigator.onLine && getPendingOfflineSubmits().length > 0) {
      syncOfflineNow()
    }
    return ()=>{
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('offline-queue-change', onQueue)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[])
  const drawerRef=useRef<HTMLDivElement>(null)
  const langMenuRef=useRef<HTMLDivElement>(null)
  const menuOpenerRef=useRef<HTMLElement | null>(null)
  useEffect(()=>{
    if(!showLang) return
    const onDoc=(e:MouseEvent)=>{
      if(langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) setShowLang(false)
    }
    const onEsc=(e:KeyboardEvent)=>{ if(e.key==='Escape') setShowLang(false) }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('keydown', onEsc)
    return ()=>{ document.removeEventListener('mousedown', onDoc); window.removeEventListener('keydown', onEsc) }
  },[showLang])
  const isGameFull = /^\/games\/.+/.test(loc.pathname)
  const isLab3DFull = /^\/labs-3d\/.+/.test(loc.pathname)
  const isPresEditorFull = /^\/presentations\/(new|\d+\/edit)\/?$/.test(loc.pathname)
  const isSelfContainedFull = isLab3DFull || loc.pathname === '/games/president-sim' || isPresEditorFull
  const isFullViewport = isGameFull || isLab3DFull || isPresEditorFull
  // Подходящая фоновая музыка для каждой игры (SoundMemory — слуховая игра, без фона)
  const gameTrack: BgMusicStyle | null =
    loc.pathname.startsWith('/games/arkan') ? 'arkan'
    : loc.pathname.startsWith('/games/math-battle') ? 'battle'
    : loc.pathname.startsWith('/games/farmer') ? 'farm'
    : loc.pathname.startsWith('/games/sprint') ? 'sprint'
    : loc.pathname.startsWith('/games/colormatch') ? 'arcade'
    : loc.pathname.startsWith('/games/memory') || loc.pathname.startsWith('/games/word-search') || loc.pathname.startsWith('/games/hangman') || loc.pathname.startsWith('/games/bug-feature') ? 'puzzle'
    : loc.pathname.startsWith('/games/connect-four') || loc.pathname.startsWith('/games/blocade') ? 'strategy'
    : null
  // При уходе со страницы игры музыка автоматически останавливается; при переходе в другую игру — плавно меняется трек
  useEffect(()=>{
    const active = getBgMusicStyle()
    if (!loc.pathname.startsWith('/games/') && !loc.pathname.startsWith('/live')) {
      if (active) stopBgMusic()
    } else if (loc.pathname.startsWith('/games/')) {
      if (!gameTrack && active) stopBgMusic()
      else if (gameTrack && active && active !== gameTrack) startBgMusic(gameTrack)
    }
  },[loc.pathname, gameTrack])
  const {theme,toggle:toggleTheme}=useTheme()
  const {lang,t,setLang}=useLang()
  const {poor}=useAccessibility()
  const isActive = (p: string) => loc.pathname === p || loc.pathname.startsWith(p + '/')
  const student = me?.role === 'student'
  // Родитель: видит только «Мои дети» (успеваемость детей) + главную и игры.
  // Учителю-контенту (уроки, доска, word...) у родителя нет доступа — как у ученика.
  const isParent = me?.role === 'parent'
  // Админ-аккаунт: админские фичи + предметы/уроки/тесты/книжки + классы + игры.
  const isAdminUser = !!me && (me.role === 'admin' || me.is_staff || me.is_superuser)
  const adminLimited = me?.role === 'admin'
  const ADMIN_ALLOWED = new Set(['/', '/dashboard', '/admin-panel', '/subjects', '/duo-courses', '/bilimlingua', '/labs-3d', '/tests', '/classes', '/kundoluk', '/my-lessons', '/games', '/about', '/programs', '/messages', '/portfolio', '/ai-assistant'])
  const PARENT_ALLOWED = new Set(['/', '/children', '/kundoluk', '/bilimlingua', '/labs-3d', '/games', '/about', '/messages', '/portfolio'])
  const sectionLabels = lang === 'kg'
    ? {
        study: 'Окуу',
        practice: 'Практика жана ЖИ',
        school: 'Мектеп жана журнал',
        tools: 'Куралдар',
        management: 'Башкаруу',
      }
    : lang === 'en'
      ? {
          study: 'Learning',
          practice: 'Practice & AI',
          school: 'School & Journal',
          tools: 'Tools',
          management: 'Management',
        }
      : {
          study: 'Учёба',
          practice: 'Практика и ИИ',
          school: 'Школа и журнал',
          tools: 'Инструменты',
          management: 'Управление',
        }
  const canSeePath = (p: string) => (adminLimited ? ADMIN_ALLOWED.has(p) : isParent ? PARENT_ALLOWED.has(p) : true)
  const rawSections = [
    {
      id: 'study',
      title: sectionLabels.study,
      items: [
        ...(!me ? [{ to: '/', label: t('home'), icon: Sparkles }] : []),
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/subjects', label: t('subjects'), icon: BookOpen },
        { to: '/duo-courses', label: lang === 'kg' ? 'Курстар (A1–C2)' : lang === 'en' ? 'Courses (A1–C2)' : 'Курсы (A1–C2)', icon: Sparkles },
        { to: '/bilimlingua', label: 'BilimLingua', icon: Globe },
        ...(!student && !isParent ? [{ to: '/my-lessons', label: t('my_lessons'), icon: FolderLock }] : []),
        { to: '/presentations', label: t('presentations'), icon: Presentation },
      ],
    },
    {
      id: 'practice',
      title: sectionLabels.practice,
      items: [
        { to: '/tests', label: t('tests'), icon: FlaskConical },
        { to: '/labs-3d', label: lang === 'kg' ? '3D-лабораториялар' : lang === 'en' ? '3D Labs' : '3D-лаборатории', icon: FlaskConical },
        { to: '/games', label: t('games'), icon: Gamepad2 },
        ...(!student && !isParent ? [{ to: '/ai-assistant', label: t('ai_nav'), icon: Sparkles }] : []),
        ...(student ? [{ to: '/progress', label: t('progress_t'), icon: TrendingUp }] : []),
      ],
    },
    {
      id: 'school',
      title: sectionLabels.school,
      items: [
        { to: '/classes', label: t('classes'), icon: GraduationCap },
        { to: '/kundoluk', label: t('kundoluk_nav'), icon: BookOpenCheck },
        ...(isParent ? [{ to: '/children', label: t('children_nav'), icon: UsersRound }] : []),
        { to: '/messages', label: t('msg_t'), icon: MessageSquare },
        { to: '/portfolio', label: t('pf_title'), icon: Medal },
        ...(!student && !isParent ? [{ to: '/programs', label: t('prog_t'), icon: ListTree }] : []),
      ],
    },
    {
      id: 'tools',
      title: sectionLabels.tools,
      items: [
        ...(!student && !isParent ? [{ to: '/board', label: t('board'), icon: PenTool }] : []),
        { to: '/word', label: 'Word', icon: FileText },
        { to: '/editor', label: t('editor'), icon: Code2 },
        { to: '/sql', label: t('sql_lab'), icon: Database },
      ],
    },
    {
      id: 'management',
      title: sectionLabels.management,
      items: [
        ...(isAdminUser ? [{ to: '/admin-panel', label: lang === 'en' ? 'Admin Panel' : 'Админ-панель', icon: ShieldCheck }] : []),
        { to: '/about', label: t('ab_menu'), icon: Info },
      ],
    },
  ]
  const navSections = rawSections
    .map(sec => ({ ...sec, items: sec.items.filter(it => canSeePath(it.to)) }))
    .filter(sec => sec.items.length > 0)
  const items = navSections.flatMap(sec => sec.items)
  // Нижняя навигация телефона: 5 самых нужных разделов крупным тапом (включая 3D-Лабы и Курсы в 1 клик)
  const bottomItems = isParent
    ? [
        { to: '/children', label: t('children_nav'), icon: UsersRound },
        { to: '/kundoluk', label: t('kundoluk_nav'), icon: BookOpenCheck },
        { to: '/labs-3d', label: '3D-Лабы', icon: FlaskConical },
        { to: '/messages', label: t('msg_t'), icon: MessageSquare },
        { to: '/portfolio', label: t('pf_title'), icon: Medal },
      ]
    : student
    ? [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/duo-courses', label: lang === 'kg' ? 'Курстар' : lang === 'en' ? 'Courses' : 'Курсы', icon: Sparkles },
        { to: '/labs-3d', label: '3D-Лабы', icon: FlaskConical },
        { to: '/kundoluk', label: t('kundoluk_nav'), icon: BookOpenCheck },
        { to: '/games', label: lang === 'kg' ? 'Оюндар' : lang === 'en' ? 'Games' : 'Игры', icon: Gamepad2 },
      ]
    : isAdminUser
    ? [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/admin-panel', label: 'Админ', icon: ShieldCheck },
        { to: '/labs-3d', label: '3D-Лабы', icon: FlaskConical },
        { to: '/kundoluk', label: t('kundoluk_nav'), icon: BookOpenCheck },
        { to: '/classes', label: t('classes'), icon: GraduationCap },
      ]
    : [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/classes', label: t('classes'), icon: GraduationCap },
        { to: '/labs-3d', label: '3D-Лабы', icon: FlaskConical },
        { to: '/kundoluk', label: t('kundoluk_nav'), icon: BookOpenCheck },
        { to: '/games', label: lang === 'kg' ? 'Оюндар' : lang === 'en' ? 'Games' : 'Игры', icon: Gamepad2 },
      ]
  useEffect(()=>{
    const fetchMe = () => {
      const token=localStorage.getItem('token')
      if(token){
        const raw=localStorage.getItem('user')
        if(raw) try{ setMe(JSON.parse(raw)) }catch{}
        client.get('/auth/me/').then(r=>setMe(r.data)).catch(()=>{})
      } else {
        setMe(null)
      }
    }
    fetchMe()
    const onStorage=()=> {
      const t=localStorage.getItem('token')
      if(!t) setMe(null)
      else {
        const raw=localStorage.getItem('user')
        if(raw) try{ setMe(JSON.parse(raw)) }catch{}
      }
    }
    const onToggleSidebar=(e:any)=>{
      if(e.detail?.hide!==undefined) setHideSidebar(e.detail.hide)
      else setHideSidebar(v=>!v)
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('auth-change', onStorage as any)
    window.addEventListener('toggle-sidebar', onToggleSidebar as any)
    return ()=> { window.removeEventListener('storage', onStorage); window.removeEventListener('auth-change', onStorage as any); window.removeEventListener('toggle-sidebar', onToggleSidebar as any) }
  },[])
  useEffect(()=>{
    // При переходе на новый lazy-роут повторно прогоняем автоперевод DOM, чтобы ленивые страницы тоже переводились мгновенно
    if (lang !== 'ru') {
      setDomTranslateLang(lang)
      const t1 = window.setTimeout(() => setDomTranslateLang(lang), 350)
      return () => window.clearTimeout(t1)
    }
  },[loc.pathname, lang])
  useEffect(()=>{
    // авто-скрывать на доске если ранее скрыли
    if(loc.pathname.startsWith('/board') && localStorage.getItem('board-hide-sidebar')==='1'){
      setHideSidebar(true)
    }
  },[loc.pathname])
  // Слепой режим: при смене страницы — фокус в контент + нативное объявление
  // заголовка скринридеру (без нашего голоса — так правильно для NVDA/JAWS).
  const [announce, setAnnounce] = useState('')
  useEffect(()=>{
    // Новый раздел всегда открывается с начала, а не с позиции прокрутки прошлой страницы.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    try{
      // SPA-практика: фокус на первый заголовок страницы, чтобы NVDA/JAWS/VoiceOver
      // прочитали, куда попал пользователь. Если заголовка нет — фокус на main.
      const h = document.querySelector<HTMLElement>('#main-content h1')
      const target = h ?? document.getElementById('main-content')
      if(h) h.setAttribute('tabindex','-1')
      target?.focus({preventScroll:true} as any)
    }catch{}
    const timer = setTimeout(()=>{
      try{
        const h = document.querySelector('#main-content h1')
        const rawTitle = (h?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120)
        const title = rawTitle || loc.pathname
        document.title = rawTitle ? `${rawTitle} — ${t('platform_title')}` : t('platform_title')
        setAnnounce(title ? `${t('page_opened_prefix')}${title}` : t('page_opened'))
      }catch{}
    }, 120)
    return ()=>clearTimeout(timer)
  },[loc.pathname, lang, t])
  const logout = async () => {
    const refresh = localStorage.getItem('refresh')
    if (refresh) {
      try { await client.post('/auth/logout/', {refresh}) } catch {}
    }
    // Выход чистит токены и оффлайн-кэш API (чтобы на общем школьном ПК не оставались чужие данные),
    // но сохраняет локальные документы Word и настройки доступности.
    ['access', 'refresh', 'token', 'user'].forEach(key => localStorage.removeItem(key))
    try {
      Object.keys(localStorage).forEach(k => { if (k.startsWith('offline_cache:')) localStorage.removeItem(k) })
    } catch {}
    clearPwaApiCache()
    clearOfflineStore()
    setMe(null); window.dispatchEvent(new Event('auth-change')); nav('/login')
  }
  const toggleSidebar = () => {
    const newVal = !hideSidebar
    setHideSidebar(newVal)
    localStorage.setItem('board-hide-sidebar', newVal ? '1' : '0')
  }

  // Мобильное меню — модальный диалог для TalkBack/VoiceOver: Esc, Tab-цикл и возврат фокуса.
  useEffect(()=>{
    if(!open) return
    menuOpenerRef.current=document.activeElement as HTMLElement | null
    const previousOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    const id=setTimeout(()=>document.getElementById('mobile-navigation')?.focus(),70)
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){ e.preventDefault(); setOpen(false); return }
      if(e.key!=='Tab'||!drawerRef.current) return
      const focusables=Array.from(drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ))
      if(!focusables.length) return
      const first=focusables[0], last=focusables[focusables.length-1]
      if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus() }
      else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return ()=>{
      window.removeEventListener('keydown', onKey)
      clearTimeout(id)
      document.body.style.overflow=previousOverflow
    }
  },[open])
  useEffect(()=>{
    if(open) return
    menuOpenerRef.current?.focus?.()
    menuOpenerRef.current=null
  },[open])

  // Режим слабовидящих и быстрая клавиатурная навигация:
  // Alt+A — панель доступности, Alt+1..9 — прямое переключение разделов.
  useEffect(()=>{
    const targets = items.map(i=>i.to)
    const onKey=(e:KeyboardEvent)=>{
      if(!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const k=e.key.toLowerCase()
      if(k==='a'){ e.preventDefault(); setShowA11y(v=>!v) }
      const n=Number(e.key)
      if(Number.isInteger(n) && n>=1 && n<=Math.min(9, targets.length)){
        e.preventDefault(); setShowA11y(false); nav(targets[n-1])
      }
    }
    window.addEventListener('keydown', onKey)
    return ()=>window.removeEventListener('keydown', onKey)
  },[items, nav])

  // Флагманский лендинг открывается во весь экран (без боковой панели) на /about и для гостей на /
  const hasSession = Boolean(me || localStorage.getItem('token'))
  if (loc.pathname === '/about' || (loc.pathname === '/' && !hasSession)) {
    return (
      <main id="main-content" className="min-h-screen bg-[#F7F5F0] dark:bg-[#07090F]">
        {children}
      </main>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex overflow-x-clip">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-indigo-600 focus:text-white">{t('skip_content')}</a>
      <a
        href="#main-navigation"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:mt-10 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-indigo-600 focus:text-white"
        onClick={e => {
          if (window.innerWidth >= 1024) return
          e.preventDefault()
          setOpen(true)
          setTimeout(() => document.getElementById('mobile-navigation')?.focus(), 80)
        }}
      >{t('skip_navigation')}</a>
      <div aria-live="assertive" aria-atomic="true" role="status" className="sr-only">{announce}</div>
      {/* Sidebar desktop */}
      {(!isFullViewport && !hideSidebar) ? (
      <aside aria-label={t('main_navigation')} className="hidden lg:flex print:hidden w-[280px] bg-white/95 dark:bg-slate-900/95 border-r border-slate-200/80 dark:border-slate-800 flex-col sticky top-0 h-screen shadow-sm">
        <div className="h-[64px] flex items-center gap-3 px-6 border-b border-slate-100 dark:border-slate-700">
          <img src="/logo.svg" alt="EduPlatform" className="w-10 h-10 shrink-0 drop-shadow-md" />
          <div className="flex-1 min-w-0"><div className="font-display font-bold leading-tight dark:text-white text-[15px]">EduPlatform</div><div className="text-xs text-slate-500 dark:text-slate-400">{t('tagline')}</div></div>
          <button onClick={toggleSidebar} aria-label={t('hide_tabs')} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 btn-hover" title={t('hide_tabs')}><PanelLeftClose size={18}/></button>
        </div>
        <nav id="main-navigation" aria-label={t('main_navigation')} className="flex-1 p-3 space-y-4 overflow-auto scrollbar-thin">
          {navSections.map(sec => (
            <div key={sec.id} className="space-y-1">
              <div className="px-3 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
                {sec.title}
              </div>
              {sec.items.map(it => (
                <Link key={it.to} to={it.to} onMouseEnter={()=>prefetchByPath(it.to)} onFocus={()=>prefetchByPath(it.to)} aria-current={isActive(it.to) ? 'page' : undefined} aria-label={it.label} className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${isActive(it.to) ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700'}`}>
                  <span className={`p-1.5 rounded-lg ${isActive(it.to) ? 'bg-white/15 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}><it.icon size={16} /></span> {it.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 space-y-2">
          {pwa.canInstall && (
            <button
              type="button"
              onClick={() => pwa.install()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Download size={14} className="text-indigo-600 dark:text-indigo-400" />
              Установить приложение
            </button>
          )}
          {me ? (
            <Link to="/profile" className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium card-hover ${isActive('/profile') ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700' : 'bg-white dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-600 dark:text-white'}`}>
              {me.avatar ? (
                <img src={mediaSrc(me.avatar)} alt="" className="w-8 h-8 rounded-full object-cover shrink-0 ring-2 ring-indigo-500/30" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-xs shrink-0">{(me.username||'U')[0].toUpperCase()}</div>
              )}
              <div className="flex-1 min-w-0"><div className="font-semibold line-clamp-1">{me.username}</div><div className="text-xs text-slate-500 dark:text-slate-400 truncate">{me.email||`ID ${me.id}`}</div></div>
            </Link>
          ) : (
            <div className="text-xs text-slate-400 text-center py-2 animate-pulseSoft">{t('login_to_create')}</div>
          )}
          {me ? (
            <button onClick={logout} className="w-full flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 btn-hover"><LogOut size={16}/> {t('logout')}</button>
          ) : (
            <Link to="/login" className="w-full flex items-center justify-center gap-2 text-sm px-3 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition-colors"><User size={16}/> {t('login')}</Link>
          )}
        </div>
      </aside>
      ) : (!isFullViewport ? (
        <button onClick={toggleSidebar} className="hidden lg:flex fixed left-4 top-4 z-30 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 shadow-lg btn-hover" title={t('show_tabs')}><PanelLeft size={18}/></button>
      ) : null)}

      {/* Mobile drawer */}
      {open && (
        <div id="mobile-drawer" ref={drawerRef} className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={t('main_navigation')}>
          <div className="absolute inset-0 bg-black/60 motion-safe:animate-fadeIn" onClick={()=>setOpen(false)} />
          <div className="absolute left-0 top-0 w-[85%] max-w-[320px] h-[100dvh] bg-white dark:bg-slate-900 flex flex-col motion-safe:animate-drawer shadow-2xl overscroll-contain">
            <div className="h-[64px] flex items-center justify-between px-6 border-b dark:border-slate-700 shrink-0">
              <span className="font-bold dark:text-white flex items-center gap-2.5"><img src="/logo.svg" alt="EduPlatform" className="w-10 h-10 drop-shadow-md" />EduPlatform</span>
              <button onClick={()=>setOpen(false)} className="dark:text-white p-2" aria-label={t('close_menu')}><X size={20}/></button>
            </div>
            <nav id="mobile-navigation" tabIndex={-1} aria-label={t('main_navigation')} className="flex-1 p-3 space-y-4 overflow-auto outline-none">
              {navSections.map(sec => (
                <div key={sec.id} className="space-y-1">
                  <div className="px-3 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
                    {sec.title}
                  </div>
                  {sec.items.map(it=>(
                    <Link key={it.to} to={it.to} onClick={()=>setOpen(false)} aria-current={isActive(it.to) ? 'page' : undefined} className={`flex items-center gap-3 px-3 py-3 rounded-xl min-h-[48px] text-sm font-medium ${isActive(it.to)?'bg-indigo-600 text-white':'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}><it.icon size={18}/>{it.label}</Link>
                  ))}
                </div>
              ))}
            </nav>
            <div className="p-3 pb-[calc(12px+env(safe-area-inset-bottom))] border-t dark:border-slate-700 shrink-0 space-y-2">
              {pwa.canInstall && (
                <button
                  type="button"
                  onClick={() => { setOpen(false); pwa.install() }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-sm font-semibold"
                >
                  <Download size={16} /> Установить на телефон
                </button>
              )}
              {me ? (<>
                <Link to="/profile" onClick={()=>setOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 dark:text-white">
                  {me.avatar ? (
                    <img src={mediaSrc(me.avatar)} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-xs shrink-0">{(me.username||'U')[0].toUpperCase()}</div>
                  )}
                  <div className="flex-1 min-w-0"><div className="font-semibold text-sm line-clamp-1">{me.username}</div></div>
                </Link>
                <button onClick={()=>{ setOpen(false); logout() }} className="mt-2 w-full flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 px-3 py-2"><LogOut size={16}/> {t('logout')}</button>
              </>) : (
                <Link to="/login" onClick={()=>setOpen(false)} className="w-full flex items-center justify-center gap-2 text-sm px-3 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold"><User size={16}/> {t('login')}</Link>
              )}
            </div>
          </div>
        </div>
      )}

      <div className={`flex-1 min-w-0 ${loc.pathname.startsWith('/board') || isSelfContainedFull ? 'flex flex-col h-[100dvh] overflow-hidden' : ''}`}>
        {!loc.pathname.startsWith('/board') && !isFullViewport && (
        <header className="print:hidden min-h-[calc(64px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-4 lg:px-8 sticky top-0 z-40 shadow-sm">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button className="lg:hidden shrink-0 w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-white hover:bg-white dark:hover:bg-slate-700 hover:shadow-md transition-all flex items-center justify-center" onClick={()=>setOpen(true)} aria-label={t('open_menu')} aria-expanded={open} aria-controls="mobile-drawer"><Menu size={18}/></button>
            {/* Логотип в мобильной шапке: скрываем текст на узких экранах (< sm), оставляя узнаваемую иконку */}
            <Link to="/" className="md:hidden flex items-center gap-1.5 min-w-0 shrink-0" aria-label="EduPlatform — на главную">
              <img src="/logo.svg" alt="" aria-hidden="true" className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 drop-shadow-md" />
              <span className="font-display font-bold text-[15px] leading-none whitespace-nowrap text-slate-900 dark:text-white hidden sm:inline">EduPlatform</span>
            </Link>
            <p className="font-display font-bold text-lg hidden md:block truncate text-slate-900 dark:text-slate-100" aria-label={t('platform_title')}>{t('platform_title')}</p>
            {hideSidebar && <button onClick={toggleSidebar} className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium btn-hover" aria-label={t('show_tabs')}><PanelLeft size={14}/> {t('menu')}</button>}
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button onClick={()=>{ const next=!sfxOff; setSfxOff(next); setSfxMuted(next); if(!next) sfx('ui.click') }} aria-label={sfxOff?t('sfx_enable_aria'):t('sfx_disable_aria')} title={sfxOff?t('sfx_off'):t('sfx_on')} className="p-2 min-w-[40px] min-h-[40px] sm:p-2.5 sm:min-w-[44px] sm:min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-white hover:bg-white dark:hover:bg-slate-700 border border-transparent hover:border-slate-200 dark:border-slate-600 hover:shadow-md transition-all flex items-center justify-center" data-testid="sfx-toggle">{sfxOff?<VolumeX size={16}/>:<Volume2 size={16}/>}</button>
            <button onClick={toggleTheme} aria-label={theme==='dark' ? t('theme_light') : t('theme_dark')} className="p-2 min-w-[40px] min-h-[40px] sm:p-2.5 sm:min-w-[44px] sm:min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-white hover:bg-white dark:hover:bg-slate-700 border border-transparent hover:border-slate-200 dark:border-slate-600 hover:shadow-md transition-all flex items-center justify-center" title={theme==='dark'?t('light'):t('dark')}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}</button>
            <div className="relative" ref={langMenuRef}>
              <button onClick={()=>setShowLang(v=>!v)} aria-label={t('change_lang')} aria-expanded={showLang} className="px-2 min-w-[40px] min-h-[40px] sm:p-2.5 sm:min-w-[44px] sm:min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-white hover:bg-white dark:hover:bg-slate-700 border border-transparent hover:border-slate-200 dark:border-slate-600 flex items-center justify-center gap-1 text-xs font-bold">{lang.toUpperCase()} <Languages size={12} className="hidden xs:inline sm:inline"/></button>
              {showLang && (
                <div className="absolute right-0 top-full mt-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-xl shadow-xl p-1 z-50 min-w-[160px]">
                  {(['ru','en','kg'] as const).map(l=>(
                    <button key={l} onClick={()=>{setLang(l); setShowLang(false)}} className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg text-sm flex items-center justify-between ${lang===l?'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 font-bold':'hover:bg-slate-50 dark:hover:bg-slate-700 dark:text-white'}`}>{l==='ru'?'🇷🇺 Русский':l==='en'?'🇬🇧 English':'🇰🇬 Кыргызча'} {lang===l && '✓'}</button>
                  ))}
                </div>
              )}
            </div>
            <button onClick={()=>setShowA11y(true)} aria-label={t('a11y_settings')} aria-expanded={showA11y} className={`p-2 min-w-[40px] min-h-[40px] sm:p-2.5 sm:min-w-[44px] sm:min-h-[44px] rounded-xl border flex items-center justify-center gap-1 text-xs font-bold ${poor?'bg-amber-400 border-amber-500 text-slate-900':'bg-slate-100 dark:bg-slate-800 dark:text-white hover:bg-white dark:hover:bg-slate-700 border-transparent hover:border-slate-200 dark:border-slate-600'}`} title={t('a11y_settings')}><Accessibility size={16}/><span className="hidden lg:inline">{t('a11y')}{poor?' •':' '}</span></button>
            <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block"/>
            {!student && !isParent && (
            <Link to="/lessons/new" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors hidden sm:flex items-center gap-1.5">{t('create_lesson')}</Link>
            )}
            {me ? (
              <Link to="/profile" className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-700 dark:text-white text-white text-sm font-semibold shadow-sm btn-hover">
                {me.avatar ? (
                  <img src={mediaSrc(me.avatar)} alt="" className="w-6 h-6 rounded-full object-cover shrink-0 ring-1 ring-white/40" />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-white/20 dark:bg-indigo-600 flex items-center justify-center text-xs font-bold text-white">{(me.username||'U')[0].toUpperCase()}</div>
                )}
                <span className="max-w-[120px] truncate">{me.username}</span>
              </Link>
            ) : (
              <Link to="/login" className="hidden sm:inline px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-sm font-semibold transition-all">{t('login')}</Link>
            )}
          </div>
        </header>
        )}
        {(isOffline || pendingOffline > 0) && (
          <div className={`${isOffline ? 'bg-amber-500 text-slate-900' : 'bg-sky-600 text-white'} text-xs font-semibold px-4 py-1.5 text-center flex flex-wrap items-center justify-center gap-2`}>
            <span>{isOffline ? `📶 ${t('offline_banner')}` : `☁️ Ожидают отправки в журнал: ${pendingOffline}`}</span>
            {isOffline && pendingOffline > 0 && <span className="px-2 py-0.5 rounded-full bg-slate-900/15">В очереди: {pendingOffline}</span>}
            {!isOffline && pendingOffline > 0 && (
              <button type="button" onClick={syncOfflineNow} className="px-2.5 py-0.5 rounded-lg bg-white text-sky-700 font-bold hover:bg-sky-50">
                Отправить сейчас
              </button>
            )}
          </div>
        )}
        {pwa.updateReady && (
          <div className="bg-indigo-600 text-white text-xs font-medium px-4 py-2 flex items-center justify-center gap-3">
            <span>Доступна новая версия EduPlatform</span>
            <button
              type="button"
              onClick={pwa.applyUpdate}
              className="px-2.5 py-1 rounded-lg bg-white text-indigo-700 font-bold flex items-center gap-1 hover:bg-indigo-50"
            >
              <RefreshCw size={12} /> Обновить
            </button>
          </div>
        )}
        <main id="main-content" tabIndex={-1} key={loc.pathname} className={loc.pathname.startsWith('/board') || isSelfContainedFull ? 'flex-1 min-h-0 w-full h-full overflow-hidden' : isGameFull ? 'w-full min-h-screen pb-24 lg:pb-0 page-enter relative' : 'p-4 pb-28 lg:p-8 max-w-[1400px] mx-auto page-enter overflow-x-clip print:p-0 print:pb-0 print:max-w-none print:overflow-visible'}>{children}</main>
        {!loc.pathname.startsWith('/board') && !isFullViewport && (
          <nav id="bottom-navigation" aria-label={t('mobile_navigation')} className="lg:hidden print:hidden fixed bottom-0 inset-x-0 z-30 flex items-stretch justify-around gap-1 px-1.5 pt-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 pb-[calc(4px+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
            {bottomItems.map(it => (
              <Link key={it.to} to={it.to} aria-current={isActive(it.to) ? 'page' : undefined}
                className={`flex-1 min-w-0 min-h-[54px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ${isActive(it.to) ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800'}`}>
                <it.icon size={20} className="shrink-0" />
                <span className="truncate max-w-full leading-tight">{it.label}</span>
              </Link>
            ))}
          </nav>
        )}
        {isGameFull && !isSelfContainedFull && (
          <>
            <button onClick={() => { stopBgMusic(); nav('/games') }} aria-label={t('games')}
              className="fixed left-3 bottom-3 z-30 p-3 rounded-full bg-slate-900/85 dark:bg-white/90 text-white dark:text-slate-900 shadow-xl hover:scale-105 active:scale-95 transition-transform">
              <ChevronLeft size={20} />
            </button>
            <div className="fixed right-3 bottom-3 z-30 flex items-center gap-1.5">
              {gameTrack && (
                <button
                  type="button"
                  onClick={() => {
                    if (musicStyle === gameTrack) { stopBgMusic() }
                    else {
                      if (sfxOff) { setSfxOff(false); setSfxMuted(false) }
                      startBgMusic(gameTrack)
                    }
                  }}
                  aria-label={musicStyle === gameTrack ? 'Выключить музыку игры' : 'Включить музыку игры'}
                  aria-pressed={musicStyle === gameTrack}
                  data-testid="game-music-toggle"
                  className={`px-3.5 py-2.5 min-h-[44px] rounded-full text-xs font-bold shadow-xl flex items-center gap-1.5 transition-all ${
                    musicStyle === gameTrack
                      ? 'bg-indigo-600 text-white ring-2 ring-indigo-300/60'
                      : 'bg-slate-900/85 dark:bg-white/90 text-white dark:text-slate-900 hover:opacity-95'
                  }`}
                >
                  <Music size={15} />
                  <span>{musicStyle === gameTrack ? 'Музыка: Вкл' : 'Музыка'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => { const next = !sfxOff; setSfxOff(next); setSfxMuted(next); if (!next) sfx('ui.click') }}
                aria-label={sfxOff ? t('sfx_enable_aria') : t('sfx_disable_aria')}
                className="p-3 min-w-[44px] min-h-[44px] rounded-full bg-slate-900/85 dark:bg-white/90 text-white dark:text-slate-900 shadow-xl flex items-center justify-center"
              >
                {sfxOff ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>
            </div>
          </>
        )}
      </div>
      {/* Панель доступности — вне шапки: родитель с backdrop-blur создаёт containing block
          для position:fixed и overflow-hidden режет панель до 64px (казалось «не нажимается») */}
      <A11yPanel open={showA11y} onClose={()=>setShowA11y(false)} />
      {/* Подсказка установки PWA для iOS Safari */}
      {pwa.showIosGuide && (
        <div
          className="fixed inset-0 z-[90] bg-black/60 flex items-end sm:items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Установка приложения на iPhone/iPad"
          onClick={() => pwa.setShowIosGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-slate-900 dark:text-white">Установка на iPhone / iPad</h2>
              <button type="button" onClick={() => pwa.setShowIosGuide(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500" aria-label="Закрыть"><X size={16} /></button>
            </div>
            <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside">
              <li>Нажмите кнопку <b>«Поделиться»</b> (квадрат со стрелкой вверх) внизу Safari.</li>
              <li>Выберите <b>«На экран „Домой“»</b> → <b>«Добавить»</b>.</li>
            </ol>
            <p className="text-xs text-slate-400">После установки EduPlatform откроется на весь экран как обычное приложение и будет сохранять уроки в памяти.</p>
            <button type="button" onClick={() => pwa.setShowIosGuide(false)} className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Понятно</button>
          </div>
        </div>
      )}
    </div>
  )
}
