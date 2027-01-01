import { useEffect, useMemo, useState } from 'react'
import client from '../api/client'
import { Link } from 'react-router-dom'
import {
  Plus,
  FlaskConical,
  Clock,
  Target,
  Search,
  Zap,
  X,
  Copy,
  Repeat,
  ShieldCheck,
  Trophy,
  Loader2,
} from 'lucide-react'
import { canTeach } from '../utils/role'
import { requestGuardFullscreen } from '../utils/shotGuard'
import { useLang, type Lang } from '../context/LangContext'
import { toast } from '../context/UIContext'

const TESTS_I18N: Record<
  Lang,
  {
    allLabel: (n: number) => string
    trainingBadge: string
    examBadge: string
    attemptsUsed: (used: number, max?: number, allowRetake?: boolean) => string
    bestScore: (s: number) => string
    retakeCta: string
    reviewCta: string
    cloneBtn: string
    cloningBtn: string
    cloneTitle: string
    cloneOk: string
    cloneFail: string
    liveTitle: string
  }
> = {
  ru: {
    allLabel: (n) => `Все (${n})`,
    trainingBadge: 'Тренировочный',
    examBadge: '1 попытка',
    attemptsUsed: (used, max, allow) =>
      allow && max && max > 0 ? `Попыток: ${used}/${max}` : `Попыток: ${used}`,
    bestScore: (s) => `Лучший: ${s}%`,
    retakeCta: 'Пройти ещё раз',
    reviewCta: 'Результат и разбор',
    cloneBtn: 'Копировать себе',
    cloningBtn: 'Копирую…',
    cloneTitle: 'Скопировать тест с вопросами и картинками в свою библиотеку',
    cloneOk: 'Тест скопирован в вашу библиотеку!',
    cloneFail: 'Не удалось скопировать тест',
    liveTitle: 'Запустить Билим-Квиз Live (Kahoot)',
  },
  kg: {
    allLabel: (n) => `Баары (${n})`,
    trainingBadge: 'Машыгуу',
    examBadge: '1 аракет',
    attemptsUsed: (used, max, allow) =>
      allow && max && max > 0 ? `Аракеттер: ${used}/${max}` : `Аракеттер: ${used}`,
    bestScore: (s) => `Эң жакшы: ${s}%`,
    retakeCta: 'Кайра тапшыруу',
    reviewCta: 'Жыйынтык жана талдоо',
    cloneBtn: 'Өзүмө көчүрүү',
    cloningBtn: 'Көчүрүлүүдө…',
    cloneTitle: 'Тестти бардык суроолору жана сүрөттөрү менен өз китепканаңызга көчүрүү',
    cloneOk: 'Тест сиздин китепканаңызга көчүрүлдү!',
    cloneFail: 'Тестти көчүрүү мүмкүн болбоду',
    liveTitle: 'Билим-Квиз Live (Kahoot) баштоо',
  },
  en: {
    allLabel: (n) => `All (${n})`,
    trainingBadge: 'Practice',
    examBadge: '1 attempt',
    attemptsUsed: (used, max, allow) =>
      allow && max && max > 0 ? `Attempts: ${used}/${max}` : `Attempts: ${used}`,
    bestScore: (s) => `Best: ${s}%`,
    retakeCta: 'Try again',
    reviewCta: 'Result & review',
    cloneBtn: 'Copy to library',
    cloningBtn: 'Copying…',
    cloneTitle: 'Copy this test with all questions and images to your library',
    cloneOk: 'Test copied to your library!',
    cloneFail: 'Failed to copy test',
    liveTitle: 'Launch Bilim-Quiz Live (Kahoot)',
  },
}

function formatQCount(n: number, lang: Lang): string {
  const num = Number(n) || 0
  if (lang === 'en') return `${num} ${num === 1 ? 'question' : 'questions'}`
  if (lang === 'kg') return `${num} суроо`
  const mod10 = num % 10
  const mod100 = num % 100
  if (mod10 === 1 && mod100 !== 11) return `${num} вопрос`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${num} вопроса`
  return `${num} вопросов`
}

export default function Tests() {
  const { t, lang } = useLang()
  const ui = TESTS_I18N[lang] || TESTS_I18N.ru
  const [list, setList] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [subjFilter, setSubjFilter] = useState<string>('all')
  const [me, setMe] = useState<any>(null)
  const [cloningId, setCloningId] = useState<number | null>(null)

  useEffect(() => {
    client.get('/tests/').then((r) => setList(Array.isArray(r.data) ? r.data : r.data.results || []))
    const raw = localStorage.getItem('user')
    if (raw) {
      try {
        setMe(JSON.parse(raw))
      } catch {}
    }
    const h = () => {
      const r = localStorage.getItem('user')
      if (r) {
        try {
          setMe(JSON.parse(r))
        } catch {}
      } else setMe(null)
    }
    window.addEventListener('auth-change', h as any)
    window.addEventListener('storage', h)
    return () => {
      window.removeEventListener('auth-change', h as any)
      window.removeEventListener('storage', h)
    }
  }, [])

  const canEdit = (item: any) =>
    me && (String(item.owner) === String(me.id) || String(item.owner_id) === String(me.id) || me.role === 'admin' || me.is_staff)

  const handleClone = async (item: any) => {
    if (cloningId !== null) return
    setCloningId(item.id)
    try {
      const r = await client.post(`/tests/${item.id}/clone/`)
      if (r.data?.id) {
        setList((prev) => [r.data, ...prev])
        toast(ui.cloneOk, 'success')
      }
    } catch (e: any) {
      toast(e?.response?.data?.error || e?.response?.data?.detail || ui.cloneFail, 'error')
    } finally {
      setCloningId(null)
    }
  }

  const subjectNames = useMemo(() => {
    const set = new Set<string>()
    list.forEach((item) => {
      if (item.subject_name) set.add(String(item.subject_name))
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [list])

  const filtered = list.filter((item) => {
    if (subjFilter !== 'all' && String(item.subject_name || '') !== subjFilter) return false
    if (!q.trim()) return true
    const needle = q.trim().toLowerCase()
    return (
      (item.title || '').toLowerCase().includes(needle) ||
      (item.description || '').toLowerCase().includes(needle) ||
      (item.subject_name || '').toLowerCase().includes(needle)
    )
  })

  return (
    <div className="space-y-5 page-enter">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <span className="p-2 rounded-xl bg-rose-600 text-white shadow-sm">
              <FlaskConical size={20} />
            </span>
            {t('tests')}
            <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
              {filtered.length}
            </span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative group flex-1 sm:w-[260px] md:w-[300px]">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('tests_search_ph')}
              className="pl-9 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 w-full text-sm focus-ring"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                aria-label={t('close')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {canTeach() && (
            <Link
              to="/tests/new"
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center gap-1.5 shadow-sm btn-hover shrink-0"
            >
              <Plus size={18} />
              {t('tests_create')}
            </Link>
          )}
        </div>
      </div>

      {subjectNames.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto tab-scroll pb-1">
          <button
            type="button"
            onClick={() => setSubjFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition ${
              subjFilter === 'all'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {ui.allLabel(list.length)}
          </button>
          {subjectNames.map((sn) => (
            <button
              key={sn}
              type="button"
              onClick={() => setSubjFilter(sn)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition ${
                subjFilter === sn
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {sn}
            </button>
          ))}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {filtered.map((item) => {
          const qCount = item.questions_count ?? item.questions?.length ?? 0
          const timeText =
            item.time_limit > 0
              ? `${item.time_limit} ${t('tests_min')}`
              : item.time_per_question > 0
                ? `${item.time_per_question}${t('tt_per_q')}`
                : t('tests_no_limit')
          const myAttempts = Number(item.my_attempts_count || 0)
          const allowRetake = !!item.allow_retake
          const maxAttempts = typeof item.max_attempts === 'number' ? item.max_attempts : allowRetake ? 0 : 1
          const canRetake = !!item.can_retake
          const bestScore = typeof item.best_score === 'number' ? item.best_score : null
          const isFinishedNoRetake = myAttempts > 0 && !canRetake
          const isEditable = canEdit(item)
          const canCloneThis = canTeach() && !!item.is_public && !isEditable
          const isCloning = cloningId === item.id

          return (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 card-hover flex flex-col"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900/50 flex items-center justify-center shrink-0">
                  <FlaskConical size={20} />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {allowRetake ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60">
                      <Repeat size={12} /> {ui.trainingBadge}
                      {maxAttempts > 0 ? ` (${maxAttempts})` : ' (∞)'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700">
                      <ShieldCheck size={12} /> {ui.examBadge}
                    </span>
                  )}
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {formatQCount(qCount, lang)}
                  </span>
                </div>
              </div>
              <h3 className="font-bold text-base mt-3 text-slate-900 dark:text-white line-clamp-2">{item.title}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                {item.description || t('tests_no_desc')}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-xs mt-3">
                {item.is_public ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 font-semibold">
                    {t('tests_public')}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 font-semibold">
                    {t('tests_private')}
                  </span>
                )}
                {item.subject_name && (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 font-semibold">
                    {item.subject_name}
                  </span>
                )}
                {me && myAttempts > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/60 font-semibold">
                    {ui.attemptsUsed(myAttempts, maxAttempts, allowRetake)}
                  </span>
                )}
                {me && bestScore !== null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 font-semibold">
                    <Trophy size={11} /> {ui.bestScore(bestScore)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs mt-3 text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <Target size={13} /> {t('tests_pass')} {item.pass_score}%
                </span>
                <span className="flex items-center gap-1">
                  <Clock size={13} /> {timeText}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 mt-auto pt-4">
                <Link
                  to={`/tests/${item.id}/take`}
                  onClick={() => {
                    if (!isFinishedNoRetake) requestGuardFullscreen()
                  }}
                  className={`flex-1 min-w-[120px] px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-center flex items-center justify-center transition ${
                    isFinishedNoRetake
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {isFinishedNoRetake
                    ? ui.reviewCta
                    : myAttempts > 0 && canRetake
                      ? ui.retakeCta
                      : t('tests_take')}
                </Link>
                {canTeach() && (
                  <Link
                    to={`/live/host?test=${item.id}`}
                    title={ui.liveTitle}
                    className="px-3.5 py-2.5 min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold flex items-center justify-center gap-1 transition"
                  >
                    <Zap size={15} /> Live
                  </Link>
                )}
                {isEditable ? (
                  <Link
                    to={`/tests/${item.id}`}
                    className="px-3.5 py-2.5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-semibold flex items-center justify-center transition"
                  >
                    {t('edit')}
                  </Link>
                ) : canCloneThis ? (
                  <button
                    type="button"
                    onClick={() => handleClone(item)}
                    disabled={isCloning}
                    title={ui.cloneTitle}
                    data-testid={`test-clone-${item.id}`}
                    className="px-3 py-2.5 min-h-[44px] rounded-xl bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-200 dark:hover:text-indigo-300 border border-slate-200/70 dark:border-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
                  >
                    {isCloning ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />}
                    <span>{isCloning ? ui.cloningBtn : ui.cloneBtn}</span>
                  </button>
                ) : (
                  <span
                    className="px-3 py-2.5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-sm flex items-center justify-center"
                    title={t('tests_lock')}
                  >
                    🔒
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {filtered.length === 0 && (
        <div
          className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 px-6"
          data-testid="tests-empty"
        >
          <div className="text-4xl mb-3">🧪</div>
          <div className="text-slate-500 dark:text-slate-400 mb-5">
            {q || subjFilter !== 'all' ? t('tests_empty_search') : t('tests_empty')}
          </div>
          {q || subjFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => {
                setQ('')
                setSubjFilter('all')
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              {t('lessons_reset_short')}
            </button>
          ) : (
            canTeach() && (
              <Link
                to="/tests/new"
                data-testid="tests-cta"
                className="inline-flex px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold btn-hover shadow-md"
              >
                <Plus size={18} className="inline mr-1" />
                {t('dash_new_test')}
              </Link>
            )
          )}
        </div>
      )}
    </div>
  )
}
