import { useEffect, useState } from 'react'

/** Живые цифры: 0 → значение за ~0.8с */
export function CountUp({ value }: { value: number }) {
  const safeValue = Math.max(0, Number.isFinite(value) ? value : 0)
  const [n, setN] = useState(0)
  useEffect(() => {
    let raf = 0
    const t0 = performance.now()
    const dur = 800
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / dur))
      setN(Math.max(0, Math.round(safeValue * (1 - Math.pow(1 - p, 3)))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [safeValue])
  return <>{n}</>
}
import client from '../api/client'
import { Link } from 'react-router-dom'
import { BookOpen, Layers, PenTool, Presentation as PresIcon, FlaskConical, ArrowRight, Cuboid, GraduationCap, Clock, BookOpenCheck, ShieldCheck, UsersRound, MessageSquare, Award, Languages } from 'lucide-react'
import { useLang } from '../context/LangContext'

export default function Dashboard() {
  const { lang, t } = useLang()
  const [stats, setStats] = useState({ subjects: 0, lessons: 0, presentations: 0, tests: 0, boards: 0, classes: 0 })
  const [me, setMe] = useState<any>(null)
  const [parentChildren, setParentChildren] = useState<any[]>([])
  const student = me?.role === 'student'
  const isParent = me?.role === 'parent'
  const isAdmin = !!me && (me.role === 'admin' || me.is_staff)
  const [due, setDue] = useState(0)
  useEffect(() => {
    Promise.all([
      client.get('/subjects/').then(r => r.data.length || r.data.count || r.data.results?.length || 0).catch(() => 0),
      client.get('/lessons/').then(r => r.data.length || r.data.count || r.data.results?.length || 0).catch(() => 0),
      client.get('/presentations/').then(r => r.data.length || r.data.count || r.data.results?.length || 0).catch(() => 0),
      client.get('/tests/').then(r => r.data.length || r.data.count || r.data.results?.length || 0).catch(() => 0),
      client.get('/boards/').then(r => r.data.length || r.data.count || r.data.results?.length || 0).catch(() => 0),
      client.get('/classrooms/').then(r => r.data.results || r.data || []).catch(() => []),
    ]).then(async ([s, l, p, t, b, rooms]) => {
      setStats({ subjects: s, lessons: l, presentations: p, tests: t, boards: b, classes: (rooms as any[]).length || 0 })
      // ученику: сколько заданий ждёт сдачи (pending+overdue по всем классам)
      try {
        const raw = localStorage.getItem('user'); const u = raw ? JSON.parse(raw) : null
        if (u && (u.role === 'student' || u.role === 'parent')) setMe(u)
        if (u && u.role === 'student' && Array.isArray(rooms)) {
          const lists = await Promise.all((rooms as any[]).map(rm =>
            client.get(`/classrooms/${rm.id}/my_tasks/`).then(r => r.data.results || r.data || []).catch(() => [])))
          setDue(lists.flat().filter((x: any) => x.status === 'pending' || x.status === 'overdue').length)
        }
      } catch { }
    })
    const token = localStorage.getItem('token')
    if (token) {
      client.get('/auth/me/').then(r => {
        setMe(r.data)
        if (r.data?.role === 'parent') {
          client.get('/auth/children/').then(cr => setParentChildren(Array.isArray(cr.data) ? cr.data : [])).catch(() => { })
        }
      }).catch(() => {
        const raw = localStorage.getItem('user')
        if (raw) try {
          const u = JSON.parse(raw)
          setMe(u)
          if (u?.role === 'parent') {
            client.get('/auth/children/').then(cr => setParentChildren(Array.isArray(cr.data) ? cr.data : [])).catch(() => { })
          }
        } catch { }
      })
    }
  }, [])
  const adminLimited = me?.role === 'admin'
  const cards = [
    { label: t('subjects'), value: stats.subjects, icon: BookOpen, color: 'bg-indigo-600', to: '/subjects' },
    { label: t('lessons'), value: stats.lessons, icon: Layers, color: 'bg-indigo-600', to: '/lessons' },
    { label: t('presentations'), value: stats.presentations, icon: PresIcon, color: 'bg-orange-500', to: '/presentations' },
    { label: t('tests'), value: stats.tests, icon: FlaskConical, color: 'bg-rose-600', to: '/tests' },
    { label: t('classes'), value: stats.classes, icon: GraduationCap, color: 'bg-violet-600', to: '/classes' },
    { label: t('dash_boards'), value: stats.boards, icon: Cuboid, color: 'bg-emerald-600', to: '/board' },
  ].filter(c => !adminLimited || ['/subjects', '/lessons', '/tests', '/classes'].includes(c.to))
  const roleLabel = (role?: string) => {
    const map: Record<string, Record<string, string>> = {
      teacher: { ru: 'учитель', kg: 'мугалим', en: 'teacher' },
      student: { ru: 'ученик', kg: 'окуучу', en: 'student' },
      parent: { ru: 'родитель', kg: 'ата-эне', en: 'parent' },
      admin: { ru: 'администратор', kg: 'администратор', en: 'admin' },
    }
    return map[role || '']?.[lang] || role || ''
  }
  return (
    <div className="space-y-6 page-enter">
      <div className="rounded-2xl sm:rounded-[24px] bg-gradient-to-br from-blue-600 via-blue-700 to-blue-900 p-5 sm:p-8 text-white relative overflow-hidden">
        <div className="relative">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-medium mb-3">{t('dash_new_board')}</div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-display font-extrabold animate-fadeIn dark:text-white break-words" style={{ animationDelay: '0.1s' }}>{me ? `${t('dash_hello')} ${me.username}` : t('welcome')}</h1>
          <p className="text-white/80 text-sm sm:text-base mt-2 max-w-2xl animate-fadeIn" style={{ animationDelay: '0.2s' }}>{me ? `${t('dash_role_prefix')} ${roleLabel(me.role)} ${t('dash_role_suffix')}` : t('dash_guest')}</p>
          <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-5 sm:mt-6 animate-fadeIn" style={{ animationDelay: '0.3s' }}>
            {!student && !isParent ? (
              <>
                {isAdmin && (
                  <Link to="/admin-panel" className="px-6 py-3 rounded-xl bg-emerald-500 text-white font-bold flex items-center gap-2 btn-hover shadow-lg hover:bg-emerald-400">
                    <ShieldCheck size={18} /> Админ-панель <ArrowRight size={16} />
                  </Link>
                )}
                <Link to="/lessons/new" className="px-6 py-3 rounded-xl bg-orange-500 text-white font-semibold flex items-center gap-2 btn-hover shadow-lg hover:bg-orange-400">{t('create_lesson')} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" /></Link>
                {me?.role !== 'admin' && <Link to="/presentations/new" className="px-5 py-3 rounded-xl bg-white/10 border border-white/20 font-semibold backdrop-blur hover:bg-white/20 transition-all btn-hover">{t('dash_new_pres')}</Link>}
                <Link to="/tests/new" className="px-5 py-3 rounded-xl bg-white/10 border border-white/20 font-semibold backdrop-blur hover:bg-white/20 transition-all btn-hover">{t('dash_new_test')}</Link>
              </>
            ) : isParent ? (
              <>
                <Link to="/children" className="px-6 py-3 rounded-xl bg-orange-500 text-white font-semibold flex items-center gap-2 btn-hover shadow-lg hover:bg-orange-400">Мои дети <ArrowRight size={18} /></Link>
                <Link to="/messages" className="px-5 py-3 rounded-xl bg-white/10 border border-white/20 font-semibold backdrop-blur hover:bg-white/20 transition-all btn-hover">{t('nav_messages')}</Link>
                <Link to="/portfolio" className="px-5 py-3 rounded-xl bg-white/10 border border-white/20 font-semibold backdrop-blur hover:bg-white/20 transition-all btn-hover">{t('pf_title')}</Link>
              </>
            ) : (
              <>
                <Link to="/classes" className="px-6 py-3 rounded-xl bg-orange-500 text-white font-semibold flex items-center gap-2 btn-hover shadow-lg hover:bg-orange-400">{t('classes')} <ArrowRight size={18} /></Link>
                <Link to="/progress" className="px-5 py-3 rounded-xl bg-white/10 border border-white/20 font-semibold backdrop-blur hover:bg-white/20 transition-all btn-hover">{t('progress_t')}</Link>
                <Link to="/games" className="px-5 py-3 rounded-xl bg-white/10 border border-white/20 font-semibold backdrop-blur hover:bg-white/20 transition-all btn-hover">{t('games')}</Link>
              </>
            )}
          </div>
        </div>
      </div>

      {isParent ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white flex items-center gap-2">
              <UsersRound size={20} className="text-indigo-600 dark:text-indigo-400" /> Мои дети ({parentChildren.length})
            </h2>
            <Link to="/children" className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1">
              Открыть полный контроль <ArrowRight size={14} />
            </Link>
          </div>
          {parentChildren.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">Пока не привязан ни один ребёнок</div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Попросите ребёнка открыть Профиль и создать 6-значный код привязки, затем введите его в разделе «Мои дети».
                </p>
              </div>
              <Link to="/children" className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm flex items-center gap-2">
                Привязать по коду <ArrowRight size={15} />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {parentChildren.map((ch: any) => (
                <div key={ch.id} className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 card-hover flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-lg text-slate-900 dark:text-white">{ch.first_name || ch.name || ch.username}</div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">@{ch.username}</div>
                    </div>
                    <div className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-sm font-extrabold flex items-center gap-1">
                      <Award size={14} /> {ch.avg != null ? `${ch.avg}%` : '—'}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-slate-500 dark:text-slate-400">Оценено работ</div>
                      <div className="font-bold text-base text-slate-900 dark:text-white mt-0.5">{ch.graded ?? 0}</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-slate-500 dark:text-slate-400">Классов</div>
                      <div className="font-bold text-base text-slate-900 dark:text-white mt-0.5">{Array.isArray(ch.classes) ? ch.classes.length : (ch.classes ?? 0)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link to="/children" className="flex-1 text-center py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition">
                      Дневник и ДЗ
                    </Link>
                    <Link to="/messages" className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1">
                      <MessageSquare size={13} /> Чат
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 stagger">
          {cards.map(c => (
            <Link key={c.label} to={c.to} className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-100 dark:border-slate-800 card-hover group">
              <div className="flex items-center justify-between">
                <div className={`w-12 h-12 rounded-xl ${c.color} flex items-center justify-center text-white`}><c.icon size={22} /></div>
                <span className="text-3xl font-display font-extrabold text-slate-900 dark:text-white"><CountUp value={c.value} /></span>
              </div>
              <div className="mt-3 font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">{c.label}</div>
              <div className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1 group-hover:gap-2 transition-all">{t('dash_go')} <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" /></div>
            </Link>
          ))}
        </div>
      )}
      {due > 0 && (
        <Link to="/classes" className="flex items-center justify-center gap-2 rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 font-semibold card-hover">
          <Clock size={18} /> {t('cls_due')}: {due} → {t('classes')}
        </Link>
      )}
      {student && (
        <Link to="/diary" className="flex items-center justify-center gap-2 rounded-2xl p-4 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-300 font-semibold card-hover">
          <BookOpenCheck size={18} /> {t('diary')} — {t('dash_go')}
        </Link>
      )}

      {/* Выделенная вкладка-переход в BilimLingua / Кыргызтест */}
      <Link
        to="/bilimlingua"
        data-testid="dash-bilimlingua-card"
        className="block rounded-2xl p-5 bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white shadow-md card-hover group"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
              <Languages size={24} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-100">BilimLingua · Кыргызтест & English IELTS</div>
              <div className="text-lg font-display font-extrabold">Фонетика (ө, ү, ң), эссе и экзамены Кыргызтест / IELTS Academic</div>
              <div className="text-xs text-white/80 mt-0.5">Определение уровня A1–C2 · Listening · Reading · Writing · Speaking · Full Mock Exam</div>
            </div>
          </div>
          <span className="px-4 py-2.5 rounded-xl bg-white text-emerald-700 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shrink-0 group-hover:gap-2.5 transition-all">
            Пройти <ArrowRight size={16} />
          </span>
        </div>
      </Link>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 card-hover">
          <h3 className="font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">{t('dash_how')}</h3>
          <ol className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300 stagger">
            <li className="flex gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"><span className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold shrink-0">1</span> {t('dash_step1')}</li>
            <li className="flex gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"><span className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold shrink-0">2</span> {t('dash_step2')}</li>
            <li className="flex gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"><span className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold shrink-0">3</span> {t('dash_step3')}</li>
            <li className="flex gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"><span className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold shrink-0">4</span> {t('dash_step4')}</li>
          </ol>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 card-hover">
          <h3 className="font-bold flex items-center gap-2 text-slate-900 dark:text-white">{t('dash_quick')}</h3>
          <div className="grid grid-cols-2 gap-3 mt-4 stagger">
            {!student && !isParent ? (
              <>
                {isAdmin && (
                  <Link to="/admin-panel" className="p-4 rounded-xl bg-emerald-600 text-white text-center font-medium flex flex-col items-center gap-2 shadow-md btn-hover"><ShieldCheck size={24} />Админ-панель</Link>
                )}
                <Link to="/lessons/new" className="p-4 rounded-xl bg-indigo-600 text-white text-center font-medium flex flex-col items-center gap-2 shadow-md btn-hover"><Layers size={24} />{t('dash_new_lesson')}</Link>
                {me?.role !== 'admin' && <Link to="/board" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-indigo-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><PenTool size={24} />{t('board')}</Link>}
                {me?.role !== 'admin' && <Link to="/presentations/new" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-orange-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><Cuboid size={24} />{t('dash_pres_one')}</Link>}
                <Link to="/tests/new" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-rose-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><FlaskConical size={24} />{t('dash_test_one')}</Link>
                {isAdmin && (
                  <Link to="/classes" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-violet-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><GraduationCap size={24} />{t('classes')}</Link>
                )}
              </>
            ) : isParent ? (
              <>
                <Link to="/children" className="p-4 rounded-xl bg-indigo-600 text-white text-center font-medium flex flex-col items-center gap-2 shadow-md btn-hover"><UsersRound size={24} />Мои дети</Link>
                <Link to="/messages" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-indigo-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><MessageSquare size={24} />{t('nav_messages')}</Link>
                <Link to="/portfolio" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-amber-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><BookOpen size={24} />{t('pf_title')}</Link>
                <Link to="/games" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-emerald-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><BookOpenCheck size={24} />{t('games')}</Link>
              </>
            ) : (
              <>
                <Link to="/classes" className="p-4 rounded-xl bg-indigo-600 text-white text-center font-medium flex flex-col items-center gap-2 shadow-md btn-hover"><GraduationCap size={24} />{t('classes')}</Link>
                <Link to="/progress" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-indigo-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><BookOpenCheck size={24} />{t('progress_t')}</Link>
                <Link to="/portfolio" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-amber-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><BookOpen size={24} />{t('pf_title')}</Link>
                <Link to="/tests" className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-700 hover:border-rose-200 hover:shadow-md text-center font-medium text-slate-800 dark:text-slate-100 flex flex-col items-center gap-2 card-hover"><FlaskConical size={24} />{t('tests')}</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
