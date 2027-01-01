import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Award, Code2, Languages, ArrowRight, CheckCircle2, Globe, Mic } from 'lucide-react'
import client from '../../api/client'
import { getRole } from '../../utils/role'
import { useLang, type Lang } from '../../context/LangContext'
import { DuoProfile, TopStatsBar } from '../../components/duolingo/TopStatsBar'

const TR: Record<Lang, {
  loadErr: string
  badge: string
  title: string
  subtitle: string
  studioBtn: string
  certBadge: string
  progress: string
  continuePath: string
  startCourse: string
}> = {
  ru: {
    loadErr: 'Не удалось загрузить курсы',
    badge: 'EduPlatform · Игровая траектория (A1 → C2)',
    title: 'Интерактивные курсы',
    subtitle: '1000 уровней шаг за шагом: Python с живым редактором кода, Кыргызский и Английский с озвучкой, микрофоном и именными сертификатами.',
    studioBtn: 'Студия озвучки КР',
    certBadge: 'Сертификат',
    progress: 'Прогресс',
    continuePath: 'Продолжить путь',
    startCourse: 'Начать курс',
  },
  kg: {
    loadErr: 'Курстар жүктөлгөн жок',
    badge: 'EduPlatform · Оюн траекториясы (A1 → C2)',
    title: 'Интерактивдүү курстар',
    subtitle: 'Кадам сайын 1000 деңгээл: жандуу код түзөткүчү бар Python, үн коштоосу, микрофон жана жеке сертификаттары бар Кыргыз жана Англис тилдери.',
    studioBtn: 'Кыргызча үн студиясы',
    certBadge: 'Сертификат',
    progress: 'Жетишкендик',
    continuePath: 'Жолду улантуу',
    startCourse: 'Курсту баштоо',
  },
  en: {
    loadErr: 'Failed to load courses',
    badge: 'EduPlatform · Gamified Learning Path (A1 → C2)',
    title: 'Interactive Courses',
    subtitle: '1000 levels step by step: Python with a live code editor, plus Kyrgyz and English with voice audio, microphone speaking drills, and verified certificates.',
    studioBtn: 'Kyrgyz Voice Studio',
    certBadge: 'Certificate',
    progress: 'Progress',
    continuePath: 'Continue path',
    startCourse: 'Start course',
  },
}

export default function DuoCoursesHome() {
  const { lang } = useLang()
  const tr = TR[lang] || TR.ru
  const [profile, setProfile] = useState<DuoProfile | null>(null)
  const [courses, setCourses] = useState<any[]>([])
  const [err, setErr] = useState('')
  const role = getRole()
  const canStudio = role === 'teacher' || role === 'admin'

  useEffect(() => {
    client
      .get('/duo/courses/')
      .then((r) => {
        setProfile(r.data.profile)
        setCourses(r.data.courses || [])
      })
      .catch((e) => setErr(e?.response?.data?.error || tr.loadErr))
  }, [tr.loadErr])

  return (
    <div className="max-w-5xl mx-auto p-3 sm:p-6 space-y-5 sm:space-y-6">
      <div className="rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-700 p-5 sm:p-8 text-white shadow-lg flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-white/80 mb-1">
            {tr.badge}
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold">{tr.title}</h1>
          <p className="text-sm sm:text-base text-white/85 mt-2 max-w-2xl">
            {tr.subtitle}
          </p>
        </div>
        {canStudio && (
          <Link
            to="/duo-studio"
            className="px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 border border-white/25"
          >
            <Mic size={15} /> {tr.studioBtn}
          </Link>
        )}
      </div>

      <TopStatsBar profile={profile} />

      {err && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-bold">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {courses.map((c) => {
          const pct = c.total_nodes ? Math.round((c.completed_nodes / c.total_nodes) * 100) : 0
          return (
            <div
              key={c.slug}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm flex flex-col justify-between space-y-4 hover:border-emerald-400 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                    {c.icon === 'code' ? <Code2 size={24} /> : c.icon === 'globe' ? <Globe size={24} /> : <Languages size={24} />}
                  </div>
                  {c.certificate_code && (
                    <Link
                      to={`/duo-verify/${c.certificate_code}`}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-bold"
                    >
                      <Award size={14} /> {tr.certBadge}
                    </Link>
                  )}
                </div>
                <h2 className="text-xl font-extrabold dark:text-white">{c.title}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">{c.description}</p>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                    <span>{tr.progress}: {c.completed_nodes} / {c.total_nodes}</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Link
                  to={`/duo-courses/${c.slug}`}
                  data-testid={`open-course-${c.slug}`}
                  className="flex-1 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
                >
                  {pct > 0 ? tr.continuePath : tr.startCourse} <ArrowRight size={16} />
                </Link>
                {c.completed_nodes === c.total_nodes && c.total_nodes > 0 && (
                  <span className="text-emerald-600 flex items-center gap-1 text-xs font-bold">
                    <CheckCircle2 size={16} />
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
