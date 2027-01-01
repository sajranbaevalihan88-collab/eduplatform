import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Award, Lock, Play, Star, Trophy, Zap, Compass, RotateCcw } from 'lucide-react'
import client from '../../api/client'
import { useLang, type Lang } from '../../context/LangContext'
import { DuoProfile, TopStatsBar } from '../../components/duolingo/TopStatsBar'

const TR: Record<Lang, {
  loadErr: string
  allCourses: string
  loading: string
  jumpCurrent: (lv: number) => string
  resetConfirm: string
  resetBtn: string
  resetTitle: string
  placementBtn: string
  levelsCompleted: string
  certLabel: (lvl: string, score: number) => string
  unlockAfter: (lv: number) => string
  levelLabel: (id: number, qCount: number) => string
  checkpointSuffix: string
  examSuffix: string
  currentBadge: string
  replayHint: string
  opensAfter: (lv: number) => string
}> = {
  ru: {
    loadErr: 'Не удалось загрузить курс',
    allCourses: 'Все курсы',
    loading: 'Загрузка 1000 уровней…',
    jumpCurrent: (lv) => `К текущему (${lv})`,
    resetConfirm: 'Сбросить прогресс этого курса на A1 · Уровень 1?',
    resetBtn: 'С A1',
    resetTitle: 'Начать курс заново с A1',
    placementBtn: 'Мини-тест уровня (A1 → C2)',
    levelsCompleted: 'уровней пройдено',
    certLabel: (lvl, score) => `Сертификат ${lvl} (${score}%)`,
    unlockAfter: (lv) => `Откроется после уровня ${lv}`,
    levelLabel: (id, qCount) => `Уровень ${id} · ${qCount} вопр.`,
    checkpointSuffix: ' · Чекпоинт',
    examSuffix: ' · Экзамен',
    currentBadge: 'Текущий — нажми',
    replayHint: 'Доступен для повтора',
    opensAfter: (lv) => `Откроется после ${lv}`,
  },
  kg: {
    loadErr: 'Курс жүктөлгөн жок',
    allCourses: 'Бардык курстар',
    loading: '1000 деңгээл жүктөлүүдө…',
    jumpCurrent: (lv) => `Учурдагыга (${lv})`,
    resetConfirm: 'Бул курстун жүрүшүн A1 · 1-деңгээлге кайтарасызбы?',
    resetBtn: 'A1ден баштоо',
    resetTitle: 'Курсту A1 деңгээлинен кайра баштоо',
    placementBtn: 'Деңгээлди аныктоо тести (A1 → C2)',
    levelsCompleted: 'деңгээл өтүлдү',
    certLabel: (lvl, score) => `Сертификат ${lvl} (${score}%)`,
    unlockAfter: (lv) => `${lv}-деңгээлден кийин ачылат`,
    levelLabel: (id, qCount) => `${id}-деңгээл · ${qCount} суроо`,
    checkpointSuffix: ' · Көзөмөл түйүнү',
    examSuffix: ' · Сынак',
    currentBadge: 'Учурдагы — басыңыз',
    replayHint: 'Кайталоого жеткиликтүү',
    opensAfter: (lv) => `${lv}-деңгээлден кийин ачылат`,
  },
  en: {
    loadErr: 'Failed to load course',
    allCourses: 'All courses',
    loading: 'Loading 1000 levels…',
    jumpCurrent: (lv) => `Jump to current (${lv})`,
    resetConfirm: 'Reset progress for this course back to A1 · Level 1?',
    resetBtn: 'From A1',
    resetTitle: 'Restart course from A1',
    placementBtn: 'Placement Test (A1 → C2)',
    levelsCompleted: 'levels completed',
    certLabel: (lvl, score) => `Certificate ${lvl} (${score}%)`,
    unlockAfter: (lv) => `Unlocks after level ${lv}`,
    levelLabel: (id, qCount) => `Level ${id} · ${qCount} Qs`,
    checkpointSuffix: ' · Checkpoint',
    examSuffix: ' · Exam',
    currentBadge: 'Current — tap',
    replayHint: 'Available to replay',
    opensAfter: (lv) => `Unlocks after ${lv}`,
  },
}

export default function DuoCoursePathPage() {
  const { lang } = useLang()
  const tr = TR[lang] || TR.ru
  const { slug } = useParams()
  const [profile, setProfile] = useState<DuoProfile | null>(null)
  const [course, setCourse] = useState<any>(null)
  const [stages, setStages] = useState<any[]>([])
  const [activeStage, setActiveStage] = useState<any>(null)
  const [modules, setModules] = useState<any[]>([])
  const [activeModule, setActiveModule] = useState<any>(null)
  const [nodes, setNodes] = useState<any[]>([])
  const [certs, setCerts] = useState<any[]>([])
  const [err, setErr] = useState('')

  const loadPath = (stageCode?: string, modIdx?: number, scrollToCurrent = false) => {
    if (!slug) return
    setErr('')
    const params: any = {}
    if (stageCode) params.stage = stageCode
    if (modIdx) params.module = modIdx
    client
      .get(`/duo/courses/${slug}/path/`, { params })
      .then((r) => {
        setProfile(r.data.profile)
        setCourse(r.data.course)
        setStages(r.data.stages || [])
        setActiveStage(r.data.active_stage)
        setModules(r.data.modules || [])
        setActiveModule(r.data.active_module)
        setNodes(r.data.nodes || [])
        setCerts(r.data.certificates || [])
        if (scrollToCurrent) {
          setTimeout(() => {
            const el = document.querySelector('[data-testid="current-node-badge"]')
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }, 80)
        }
      })
      .catch((e) => {
        setCourse(null)
        setErr(e?.response?.data?.error || tr.loadErr)
      })
  }

  useEffect(() => {
    setCourse(null)
    loadPath()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  if (err) {
    return (
      <div className="max-w-xl mx-auto p-6 space-y-4">
        <div
          data-testid="course-error"
          className="p-5 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-bold"
        >
          {err}
        </div>
        <Link to="/duo-courses" className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600 hover:underline">
          <ArrowLeft size={16} /> {tr.allCourses}
        </Link>
      </div>
    )
  }

  if (!course || !activeStage || !activeModule) {
    return <div className="max-w-4xl mx-auto p-6 text-sm text-slate-500 dark:text-slate-400">{tr.loading}</div>
  }

  return (
    <div className="max-w-4xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-5 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <Link to="/duo-courses" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-600">
          <ArrowLeft size={16} /> {tr.allCourses}
        </Link>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          <button
            type="button"
            data-testid="jump-current-btn"
            onClick={() => loadPath(undefined, undefined, true)}
            className="px-3 py-2.5 sm:py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-[11px] sm:text-xs font-bold dark:text-white flex items-center justify-center gap-1.5"
          >
            <Compass size={14} className="text-emerald-600 shrink-0" /> {tr.jumpCurrent(course.current_unlocked_level)}
          </button>
          <button
            type="button"
            data-testid="reset-course-btn"
            onClick={async () => {
              if (!window.confirm(tr.resetConfirm)) return
              await client.post(`/duo/courses/${course.slug}/reset/`)
              loadPath('A1', 1)
            }}
            className="px-3 py-2.5 sm:py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-rose-400 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1"
            title={tr.resetTitle}
          >
            <RotateCcw size={13} /> {tr.resetBtn}
          </button>
          <Link
            to={`/duo-courses/placement/${course.slug}`}
            data-testid="placement-btn"
            className="col-span-2 sm:col-span-1 px-4 py-2.5 sm:py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Zap size={15} /> {tr.placementBtn}
          </Link>
        </div>
      </div>

      <TopStatsBar profile={profile} />

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold dark:text-white">{course.title}</h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">{course.description}</p>
        </div>
        <div className="px-4 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center">
          <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
            {course.completed_levels} / {course.total_levels}
          </div>
          <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400">{tr.levelsCompleted}</div>
        </div>
      </div>

      {certs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {certs.map((c) => (
            <Link
              key={c.verification_code}
              to={`/duo-verify/${c.verification_code}`}
              className="px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Award size={15} className="text-amber-600" /> {tr.certLabel(c.level_achieved, c.final_score)}
            </Link>
          ))}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {stages.map((st) => {
          const active = st.code === activeStage.code
          const stUnlocked = st.unlocked !== false
          return (
            <button
              key={st.code}
              type="button"
              disabled={!stUnlocked}
              data-testid={`stage-tab-${st.code}`}
              onClick={() => stUnlocked && loadPath(st.code, 1)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold border whitespace-nowrap transition inline-flex items-center gap-1.5 ${
                active
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : stUnlocked
                    ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    : 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-75'
              }`}
              title={stUnlocked ? st.title : tr.unlockAfter(st.start - 1)}
            >
              {!stUnlocked && <Lock size={12} />}
              {st.code} · {st.start}–{st.end}
            </button>
          )
        })}
      </div>

      <div className="flex gap-1.5 overflow-x-auto sm:flex-wrap pb-1">
        {modules.map((m) => (
          <button
            key={m.index}
            type="button"
            onClick={() => loadPath(activeStage.code, m.index)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap transition ${
              m.index === activeModule.index
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-emerald-600 text-white p-3.5 sm:p-4 shadow-sm flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] sm:text-xs font-bold uppercase opacity-85 truncate">{activeStage.title}</div>
          <div className="text-base sm:text-lg font-extrabold truncate">{activeModule.label}</div>
        </div>
        <span className="px-3 py-1 rounded-xl bg-white/20 text-xs font-bold shrink-0">
          {nodes.filter((n) => n.completed).length} / {nodes.length}
        </span>
      </div>

      <div className="flex flex-col items-center gap-5 py-2 overflow-x-hidden">
        {nodes.map((n, idx) => {
          const offset = idx % 2 === 0 ? '-translate-x-4 sm:-translate-x-10' : 'translate-x-4 sm:translate-x-10'
          const isFinal = n.kind === 'final_exam'
          const isCurrent = n.id === course.current_unlocked_level
          return (
            <div key={n.id} className={`flex flex-col items-center ${offset}`}>
              {n.unlocked ? (
                <Link
                  to={`/duo-courses/${course.slug}/level/${n.id}`}
                  data-testid={`level-node-${n.id}`}
                  className={`w-20 h-20 rounded-full flex flex-col items-center justify-center shadow-lg border-4 transition transform hover:scale-105 ${
                    n.completed
                      ? 'bg-emerald-500 border-emerald-200 text-white'
                      : isCurrent
                        ? isFinal
                          ? 'bg-amber-500 border-amber-200 text-white animate-pulse'
                          : 'bg-indigo-600 border-indigo-200 text-white ring-4 ring-indigo-300/50'
                        : 'bg-slate-600 border-slate-300 text-white'
                  }`}
                >
                  {isFinal ? <Trophy size={26} /> : <Play size={24} className="ml-0.5" />}
                  <span className="text-[10px] font-extrabold mt-0.5">+{n.xp_reward} XP</span>
                </Link>
              ) : (
                <div className="w-20 h-20 rounded-full bg-slate-200 dark:bg-slate-800 border-4 border-slate-100 dark:border-slate-700 text-slate-400 flex flex-col items-center justify-center">
                  <Lock size={22} />
                </div>
              )}
              <div className="mt-1.5 text-center max-w-[200px]">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  {tr.levelLabel(n.id, n.question_count)}
                  {n.kind === 'checkpoint' ? tr.checkpointSuffix : isFinal ? tr.examSuffix : ''}
                </div>
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">{n.title}</div>
                {n.completed ? (
                  <div className="flex items-center justify-center gap-0.5 text-amber-500 mt-0.5">
                    {[1, 2, 3].map((s) => (
                      <Star key={s} size={12} className={s <= n.stars ? 'fill-amber-400' : 'text-slate-300'} />
                    ))}
                  </div>
                ) : isCurrent ? (
                  <span
                    data-testid="current-node-badge"
                    className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold"
                  >
                    {tr.currentBadge}
                  </span>
                ) : n.unlocked ? (
                  <span className="inline-block mt-0.5 text-[10px] text-slate-500 font-semibold">
                    {tr.replayHint}
                  </span>
                ) : (
                  <span className="inline-block mt-0.5 text-[10px] text-slate-400">
                    {tr.opensAfter(n.id - 1)}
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
