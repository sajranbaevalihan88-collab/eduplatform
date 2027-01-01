import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, Link, useSearchParams } from 'react-router-dom'
import client, { mediaSrc } from '../api/client'
import { useAccessibility, toast } from '../context/UIContext'
import { useLang, type Lang } from '../context/LangContext'
import { enableShotGuard, requestGuardFullscreen, disableShotGuard, supportsFullscreen } from '../utils/shotGuard'
import { enqueueOfflineTestSubmit, getOfflineTest, saveTestOffline } from '../utils/offlineStore'
import { playUiSound } from '../utils/sound'
import MathText from '../components/MathText'
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  ShieldCheck,
  Repeat,
  ZoomIn,
  X,
  Lightbulb,
  Trophy,
  Info,
} from 'lucide-react'

const MAX_TEST_VIOLATIONS = 3
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

interface ReviewOption {
  id: number
  text: string
  is_correct: boolean
}

interface ReviewItem {
  question_id: number
  text: string
  image_url?: string
  selected_option_ids: number[]
  correct_option_ids: number[]
  is_correct: boolean
  explanation?: string
  points_earned: number
  max_points: number
  options: ReviewOption[]
}

const TT_I18N: Record<
  Lang,
  {
    trainingBadge: string
    examBadge: string
    attemptLabel: (n: number, max?: number, allowRetake?: boolean) => string
    bestScoreLabel: (s: number) => string
    retakeBtn: (nextNum: number) => string
    limitReachedNotice: (used: number, max: number) => string
    examOneAttemptNotice: string
    reviewTitle: string
    filterAll: (n: number) => string
    filterWrong: (n: number) => string
    filterRight: (n: number) => string
    statusCorrect: string
    statusWrong: string
    yourAnswer: string
    correctAnswer: string
    notAnswered: string
    teacherExplanation: string
    explanationsHidden: string
    zoomImage: string
    closePreview: string
    questionsCount: string
    perQuestion: string
    attemptsHistoryTitle: string
    attemptShort: (n: number) => string
    noWrongReview: string
    rulesTitle: string
    rulesFs: string
    rulesShot: string
    rulesMax: (n: number) => string
    startFs: string
    startNormal: string
    offlineSavedTitle: string
    offlineSavedBody: string
    offlineSavedToast: string
    notFound: string
    loadFail: string
    limitExceedToast: (n: number) => string
    textLegacyMsg: string
  }
> = {
  ru: {
    trainingBadge: 'Тренировочный',
    examBadge: '1 попытка',
    attemptLabel: (n, max, allow) =>
      allow && max && max > 0 ? `Попытка ${n} из ${max}` : `Попытка ${n}`,
    bestScoreLabel: (s) => `Лучший: ${s}%`,
    retakeBtn: (nextNum) => `Пройти ещё раз (попытка ${nextNum})`,
    limitReachedNotice: (used, max) => `Использованы все попытки (${used} из ${max}).`,
    examOneAttemptNotice: 'Экзаменационный режим: тест можно пройти только 1 раз.',
    reviewTitle: 'Разбор ошибок',
    filterAll: (n) => `Все (${n})`,
    filterWrong: (n) => `Ошибки (${n})`,
    filterRight: (n) => `Верные (${n})`,
    statusCorrect: 'Верно',
    statusWrong: 'Ошибка',
    yourAnswer: 'Ваш ответ',
    correctAnswer: 'Правильный ответ',
    notAnswered: 'Ответ не выбран',
    teacherExplanation: 'Пояснение учителя',
    explanationsHidden: 'Учитель отключил показ правильных ответов и пояснений для этого теста.',
    zoomImage: 'Нажмите, чтобы увеличить',
    closePreview: 'Закрыть просмотр',
    questionsCount: 'Вопросов',
    perQuestion: 'На вопрос',
    attemptsHistoryTitle: 'Ваши попытки',
    attemptShort: (n) => `Попытка #${n}`,
    noWrongReview: 'Отлично! В этой категории вопросов нет.',
    rulesTitle: 'Правила защищённого тестирования:',
    rulesFs: 'Тест откроется в полноэкранном режиме — при выходе вопросы скроются.',
    rulesShot: 'Попытка сделать скриншот (Win+Shift+S, PrintScreen, Alt+Tab) или открыть DevTools фиксируется как нарушение.',
    rulesMax: (n) => `После ${n} нарушений тест автоматически завершается и отправляется на проверку.`,
    startFs: '🛡️ Начать тест в полноэкранном режиме',
    startNormal: '🛡️ Начать защищённый тест',
    offlineSavedTitle: 'Ответы сохранены офлайн',
    offlineSavedBody: 'Как только появится интернет, тест автоматически отправится на проверку и балл попадёт в журнал.',
    offlineSavedToast: 'Нет сети — ответы сохранены на устройстве и уйдут в журнал автоматически!',
    notFound: 'Тест не найден или доступ к нему закрыт.',
    loadFail: 'Не удалось загрузить тест.',
    limitExceedToast: (n) => `Превышен лимит нарушений (${n}/${n}) — тест завершён автоматически!`,
    textLegacyMsg: 'Вопрос старого типа (текст) — оценка не требуется, жми «Отправить ответы».',
  },
  kg: {
    trainingBadge: 'Машыгуу',
    examBadge: '1 аракет',
    attemptLabel: (n, max, allow) =>
      allow && max && max > 0 ? `${n}-аракет (${max} ичинен)` : `${n}-аракет`,
    bestScoreLabel: (s) => `Эң жакшы: ${s}%`,
    retakeBtn: (nextNum) => `Кайра тапшыруу (${nextNum}-аракет)`,
    limitReachedNotice: (used, max) => `Бардык аракеттер колдонулду (${used} / ${max}).`,
    examOneAttemptNotice: 'Экзамен режими: тестти 1 жолу гана тапшырууга болот.',
    reviewTitle: 'Каталарды талдоо',
    filterAll: (n) => `Баары (${n})`,
    filterWrong: (n) => `Каталар (${n})`,
    filterRight: (n) => `Туура (${n})`,
    statusCorrect: 'Туура',
    statusWrong: 'Ката',
    yourAnswer: 'Сиздин жооп',
    correctAnswer: 'Туура жооп',
    notAnswered: 'Жооп тандалган жок',
    teacherExplanation: 'Мугалимдин түшүндүрмөсү',
    explanationsHidden: 'Мугалим бул тест үчүн туура жоопторду жана түшүндүрмөлөрдү жашырган.',
    zoomImage: 'Чоңойтуу үчүн басыңыз',
    closePreview: 'Жабуу',
    questionsCount: 'Суроолор',
    perQuestion: 'Ар суроого',
    attemptsHistoryTitle: 'Сиздин аракеттериңиз',
    attemptShort: (n) => `${n}-аракет`,
    noWrongReview: 'Азаматсыз! Бул категорияда суроолор жок.',
    rulesTitle: 'Корголгон тестирлөө эрежелери:',
    rulesFs: 'Тест толук экран режиминде ачылат — чыкканда суроолор жашырылат.',
    rulesShot: 'Скриншот алуу (Win+Shift+S, PrintScreen, Alt+Tab) же DevTools ачуу эреже бузуу катары жазылат.',
    rulesMax: (n) => `${n} эреже бузуудан кийин тест автоматтык түрдө аяктап жөнөтүлөт.`,
    startFs: '🛡️ Тестти толук экранда баштоо',
    startNormal: '🛡️ Корголгон тестти баштоо',
    offlineSavedTitle: 'Жооптор офлайн сакталды',
    offlineSavedBody: 'Интернет пайда болгондо тест автоматтык түрдө жөнөтүлүп, балл журналга түшөт.',
    offlineSavedToast: 'Интернет жок — жооптор түзмөктө сакталды, байланыш болгондо жөнөтүлөт!',
    notFound: 'Тест табылган жок же кирүү жабык.',
    loadFail: 'Тестти жүктөө мүмкүн болбоду.',
    limitExceedToast: (n) => `Эреже бузуу чеги ашты (${n}/${n}) — тест автоматтык аяктады!`,
    textLegacyMsg: 'Эски текст түрүндөгү суроо — «Жоопторду жөнөтүү» баскычын басыңыз.',
  },
  en: {
    trainingBadge: 'Practice',
    examBadge: '1 attempt',
    attemptLabel: (n, max, allow) =>
      allow && max && max > 0 ? `Attempt ${n} of ${max}` : `Attempt ${n}`,
    bestScoreLabel: (s) => `Best: ${s}%`,
    retakeBtn: (nextNum) => `Try again (attempt ${nextNum})`,
    limitReachedNotice: (used, max) => `All attempts used (${used} of ${max}).`,
    examOneAttemptNotice: 'Exam mode: this test can only be submitted once.',
    reviewTitle: 'Mistake Review',
    filterAll: (n) => `All (${n})`,
    filterWrong: (n) => `Mistakes (${n})`,
    filterRight: (n) => `Correct (${n})`,
    statusCorrect: 'Correct',
    statusWrong: 'Incorrect',
    yourAnswer: 'Your answer',
    correctAnswer: 'Correct answer',
    notAnswered: 'No answer selected',
    teacherExplanation: 'Teacher explanation',
    explanationsHidden: 'The teacher disabled showing correct answers and explanations for this test.',
    zoomImage: 'Click to zoom',
    closePreview: 'Close preview',
    questionsCount: 'Questions',
    perQuestion: 'Per question',
    attemptsHistoryTitle: 'Your attempts',
    attemptShort: (n) => `Attempt #${n}`,
    noWrongReview: 'Great job! No items in this filter.',
    rulesTitle: 'Protected testing rules:',
    rulesFs: 'The test opens in fullscreen — exiting fullscreen immediately hides questions.',
    rulesShot: 'Taking screenshots (Win+Shift+S, PrintScreen, Alt+Tab) or opening DevTools is logged as a violation.',
    rulesMax: (n) => `After ${n} violations the test is automatically submitted.`,
    startFs: '🛡️ Start test in fullscreen',
    startNormal: '🛡️ Start protected test',
    offlineSavedTitle: 'Answers saved offline',
    offlineSavedBody: 'Once back online, your answers will automatically sync and appear in the gradebook.',
    offlineSavedToast: 'Offline — answers saved locally and will sync automatically!',
    notFound: 'Test not found or access denied.',
    loadFail: 'Failed to load test.',
    limitExceedToast: (n) => `Violation limit reached (${n}/${n}) — test submitted automatically!`,
    textLegacyMsg: 'Legacy text question — click Submit to finish.',
  },
}

function formatPoints(n: number, lang: Lang): string {
  const num = Number(n) || 1
  if (lang === 'en') return `${num} ${num === 1 ? 'pt' : 'pts'}`
  if (lang === 'kg') return `${num} упай`
  const mod10 = num % 10
  const mod100 = num % 100
  if (mod10 === 1 && mod100 !== 11) return `${num} балл`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${num} балла`
  return `${num} баллов`
}

export default function TestTake({ embeddedId }: { embeddedId?: string | number } = {}) {
  const params = useParams()
  const id = embeddedId != null ? String(embeddedId) : params.id
  const { t, lang } = useLang()
  const ui = TT_I18N[lang] || TT_I18N.ru

  const [test, setTest] = useState<any>(null)
  const [answers, setAnswers] = useState<Record<string, any>>({})
  const answersRef = useRef<Record<string, any>>({})
  answersRef.current = answers
  const [result, setResult] = useState<any>(null)
  const [alreadyAttempted, setAlreadyAttempted] = useState(false)
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null)
  const [attemptsUsed, setAttemptsUsed] = useState(0)
  const [bestScore, setBestScore] = useState<number | null>(null)
  const [attemptsHistory, setAttemptsHistory] = useState<any[]>([])
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'right'>('all')
  const [zoomSrc, setZoomSrc] = useState<string | null>(null)

  const [qi, setQi] = useState(0)
  const [leftMap, setLeftMap] = useState<Record<string, number>>({})
  const [searchParams] = useSearchParams()
  const rawFrom = searchParams.get('from') || ''
  const fromPath = rawFrom.startsWith('/') && !rawFrom.startsWith('//') && !rawFrom.startsWith('/\\') ? rawFrom : null
  const { speech, autoRead, toggleAutoRead, speak } = useAccessibility()
  const [violations, setViolations] = useState(0)
  const violationLogRef = useRef<{ kind: string; at: string }[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [started, setStarted] = useState(false)
  const autoSubmittedRef = useRef(false)
  const submittingRef = useRef(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!zoomSrc) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomSrc(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomSrc])

  useEffect(() => {
    setViolations(0)
    violationLogRef.current = []
    setLoadError(null)
    setStarted(false)
    setAttemptsUsed(0)
    setBestScore(null)
    setAttemptsHistory([])
    setReviewFilter('all')
    setZoomSrc(null)
    autoSubmittedRef.current = false
    submittingRef.current = false
    disableShotGuard()
  }, [id])

  useEffect(() => {
    if (!test || !started || result || alreadyAttempted) return
    const off = enableShotGuard(
      (reason: string) => {
        violationLogRef.current = [
          ...violationLogRef.current.slice(-49),
          { kind: reason || 'violation', at: new Date().toISOString() },
        ]
        setViolations((v) => {
          const next = v + 1
          if (next >= MAX_TEST_VIOLATIONS && !autoSubmittedRef.current) {
            autoSubmittedRef.current = true
            toast(ui.limitExceedToast(MAX_TEST_VIOLATIONS), 'error')
            setTimeout(() => doSubmit(answersRef.current), 150)
          }
          return next
        })
      },
      {
        warnTitle: t('tt_shot_warn_title'),
        warnMsg: t('tt_shot_warn_msg'),
        blurTitle: t('tt_shot_blur_title'),
        blurMsg: t('tt_shot_blur_msg'),
        requireFullscreen: !embeddedId && supportsFullscreen(),
        maxViolations: MAX_TEST_VIOLATIONS,
      },
    )
    return () => {
      off()
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test?.id, started, result, alreadyAttempted])

  useEffect(() => {
    if (speech && autoRead && test?.questions?.length) {
      speak(`${t('tt_speak_test')} ${test.title}. ${t('tt_speak_qs')}: ${test.questions.length}. ${t('tt_speak_hint')}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech, autoRead, test?.id])

  const initTimerMap = (tObj: any) => {
    const perQ = tObj?.time_per_question || 0
    if (perQ > 0) {
      const m: Record<string, number> = {}
      ;(tObj.questions || []).forEach((q: any) => {
        m[String(q.id)] = perQ
      })
      setLeftMap(m)
    } else {
      setLeftMap({})
    }
  }

  useEffect(() => {
    setAnswers({})
    setResult(null)
    setAlreadyAttempted(false)
    setBlockedMsg(null)
    setQi(0)
    setLeftMap({})
    client
      .get(`/tests/${id}/`)
      .then((r) => {
        setLoadError(null)
        setTest(r.data)
        saveTestOffline(r.data)
        initTimerMap(r.data)
        if (typeof r.data.my_attempts_count === 'number') {
          setAttemptsUsed(r.data.my_attempts_count)
        }
        if (typeof r.data.best_score === 'number') {
          setBestScore(r.data.best_score)
        }
      })
      .catch((err: any) => {
        const cached = id ? getOfflineTest(id) : null
        if (cached) {
          setTest(cached)
          initTimerMap(cached)
        } else {
          const st = err?.response?.status
          setLoadError(st === 404 ? ui.notFound : err?.response?.data?.detail || ui.loadFail)
        }
      })

    const token = localStorage.getItem('access') || localStorage.getItem('token')
    if (token) {
      client
        .get(`/tests/${id}/my-attempts/`)
        .then((r) => {
          const d = r.data || {}
          const used = Number(d.attempts_used || 0)
          setAttemptsUsed(used)
          setBestScore(typeof d.best_score === 'number' ? d.best_score : null)
          setAttemptsHistory(Array.isArray(d.attempts) ? d.attempts : [])
          if (used > 0 && d.last_attempt) {
            setAlreadyAttempted(true)
            setResult({
              attempt_id: d.last_attempt.id,
              attempt_number: d.last_attempt.attempt_number || used,
              attempts_used: used,
              max_attempts: d.max_attempts ?? 1,
              allow_retake: !!d.allow_retake,
              can_retake: !!d.can_retake,
              show_explanations: d.show_explanations !== false,
              score: d.last_attempt.score,
              earned: d.last_attempt.earned ?? Math.round((d.last_attempt.score * (d.last_attempt.max_score || 0)) / 100),
              total: d.last_attempt.total ?? d.last_attempt.max_score ?? 0,
              passed: !!d.last_attempt.passed,
              violation_count: d.last_attempt.violation_count || 0,
              review: Array.isArray(d.review) ? d.review : undefined,
              details: [],
              already: true,
            })
          }
        })
        .catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const doSubmit = async (ans: Record<string, any>) => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    const viols = violationLogRef.current
    try {
      const r = await client.post(`/tests/${id}/submit/`, {
        answers: ans,
        violations: viols,
        violation_count: Math.max(violations, viols.length),
      })
      const data = r.data
      setResult(data)
      setReviewFilter('all')
      const usedNow = Number(data.attempts_used ?? data.attempt_number ?? attemptsUsed + 1)
      setAttemptsUsed(usedNow)
      setBestScore((prev) => (prev == null ? data.score : Math.max(prev, data.score)))
      setAttemptsHistory((prev) => [
        {
          id: data.attempt_id,
          attempt_number: data.attempt_number ?? usedNow,
          score: data.score,
          max_score: data.total,
          passed: data.passed,
          violation_count: data.violation_count || 0,
        },
        ...prev,
      ])
      if (data.passed) playUiSound('ui-win')
      else playUiSound('ui-notify')
      setAlreadyAttempted(true)
      localStorage.setItem(`test_done_${id}`, '1')
      if (data.assignments_done) toast(t('cls_submitted'), 'success')
    } catch (e: any) {
      const st = e?.response?.status
      const errData = e?.response?.data
      const msg = errData?.error || errData?.detail
      if ((st === 403 || st === 400) && (errData?.already_attempted || msg?.includes('1 раз') || msg?.includes('лимит попыток') || msg?.includes('уже проходили'))) {
        setBlockedMsg(msg)
        setAlreadyAttempted(true)
        setResult((prev: any) =>
          prev || {
            score: 0,
            earned: 0,
            total: 0,
            passed: false,
            blocked: true,
            can_retake: false,
            allow_retake: !!test?.allow_retake,
            max_attempts: errData?.max_attempts ?? test?.max_attempts ?? 1,
            attempts_used: errData?.attempts_used ?? attemptsUsed,
            details: [],
          },
        )
      } else if (!e?.response || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        enqueueOfflineTestSubmit({
          testId: String(id),
          testTitle: test?.title || 'Тест',
          answers: ans,
          violations: viols,
          violationCount: Math.max(violations, viols.length),
        })
        toast(ui.offlineSavedToast, 'info')
        setAlreadyAttempted(true)
        setResult({
          score: 0,
          earned: 0,
          total: test?.questions?.length || 0,
          passed: false,
          offlineQueued: true,
          can_retake: false,
          details: [],
        })
      } else {
        setBlockedMsg(msg || t('tt_send_err'))
        toast(msg || t('tt_send_err'), 'error')
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const submit = () => doSubmit(answers)

  const startRetake = async () => {
    setAnswers({})
    answersRef.current = {}
    setResult(null)
    setAlreadyAttempted(false)
    setBlockedMsg(null)
    setQi(0)
    setViolations(0)
    violationLogRef.current = []
    autoSubmittedRef.current = false
    submittingRef.current = false
    setReviewFilter('all')
    initTimerMap(test)
    if (!embeddedId && supportsFullscreen()) {
      await requestGuardFullscreen()
    }
    setStarted(true)
  }

  const perQ = test?.time_per_question || 0
  useEffect(() => {
    if (!test || !started || result || alreadyAttempted || !perQ) return
    const q = test.questions?.[qi]
    if (!q) return
    const key = String(q.id)
    if ((leftMap[key] ?? perQ) <= 0) return
    const iv = setInterval(() => {
      setLeftMap((m) => {
        const left = (m[key] ?? perQ) - 1
        return { ...m, [key]: Math.max(0, left) }
      })
    }, 1000)
    return () => clearInterval(iv)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test?.id, started, qi, result, alreadyAttempted])

  useEffect(() => {
    if (!test || !started || result || alreadyAttempted || !perQ) return
    const q = test.questions?.[qi]
    if (!q) return
    if ((leftMap[String(q.id)] ?? perQ) <= 0) {
      if (qi + 1 < test.questions.length) setQi(qi + 1)
      else submit()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftMap, qi, started])

  useEffect(() => {
    if (!test || !started || result || alreadyAttempted || !speech || !autoRead) return
    const q = test.questions?.[qi]
    if (!q) return
    speak(`${t('tt_q')} ${qi + 1}. ${q.text}. ${t('tt_variants')}: ${(q.options || []).map((o: any) => o.text).join(', ')}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test?.id, started, qi, autoRead, speech])

  const reviewList: ReviewItem[] = useMemo(
    () => (Array.isArray(result?.review) ? result.review : []),
    [result],
  )
  const wrongCount = useMemo(() => reviewList.filter((r) => !r.is_correct).length, [reviewList])
  const rightCount = useMemo(() => reviewList.filter((r) => r.is_correct).length, [reviewList])
  const filteredReview = useMemo(() => {
    if (reviewFilter === 'wrong') return reviewList.filter((r) => !r.is_correct)
    if (reviewFilter === 'right') return reviewList.filter((r) => r.is_correct)
    return reviewList
  }, [reviewList, reviewFilter])

  const lightboxModal = zoomSrc ? (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setZoomSrc(null)}
      role="dialog"
      aria-modal="true"
      aria-label={ui.closePreview}
    >
      <button
        type="button"
        onClick={() => setZoomSrc(null)}
        aria-label={ui.closePreview}
        className="absolute top-4 right-4 w-11 h-11 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
      >
        <X size={22} />
      </button>
      <img
        src={zoomSrc}
        alt=""
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] max-w-[92vw] object-contain rounded-2xl shadow-2xl bg-white dark:bg-slate-900"
      />
    </div>
  ) : null

  if (loadError)
    return (
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
        <div className="text-4xl">🔒</div>
        <div className="text-lg font-bold text-slate-900 dark:text-white">{loadError}</div>
        <Link
          to={fromPath || '/tests'}
          className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 transition"
        >
          ← {t('back')}
        </Link>
      </div>
    )

  if (!test)
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="skeleton h-36 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    )

  const allowRetake = !!test.allow_retake
  const maxAttempts = typeof test.max_attempts === 'number' ? test.max_attempts : allowRetake ? 0 : 1
  const currentAttemptNum = attemptsUsed + 1

  const modeBadge = allowRetake ? (
    <span
      data-testid="tt-mode-badge"
      className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
    >
      <Repeat size={13} /> {ui.trainingBadge}
      {maxAttempts > 0 ? ` (${maxAttempts})` : ' (∞)'}
    </span>
  ) : (
    <span
      data-testid="tt-mode-badge"
      className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
    >
      <ShieldCheck size={13} /> {ui.examBadge}
    </span>
  )

  if (!started && !alreadyAttempted && !result) {
    const needsFs = !embeddedId && supportsFullscreen()
    return (
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
        {fromPath && (
          <Link to={fromPath} className="inline-block text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            ← {t('tt_back_lesson')}
          </Link>
        )}
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl shrink-0">
            🛡️
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white break-words">
              {test.title}
            </h1>
            {test.description && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{test.description}</p>}
            <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
              {modeBadge}
              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                {ui.attemptLabel(currentAttemptNum, maxAttempts, allowRetake)}
              </span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">{test.questions?.length || 0}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{ui.questionsCount}</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">{test.pass_score}%</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t('tt_pass_score')}</div>
          </div>
          <div className="col-span-2 sm:col-span-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">{perQ > 0 ? `${perQ}с` : '∞'}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{ui.perQuestion}</div>
          </div>
        </div>
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-1.5">
          <div className="font-bold">{ui.rulesTitle}</div>
          <ul className="list-disc pl-5 space-y-1">
            {needsFs && <li>{ui.rulesFs}</li>}
            <li>{ui.rulesShot}</li>
            <li>{ui.rulesMax(MAX_TEST_VIOLATIONS)}</li>
          </ul>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <Link
            to={fromPath || '/tests'}
            className="sm:w-auto px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm text-center transition"
          >
            ← {t('back')}
          </Link>
          <button
            type="button"
            onClick={async () => {
              if (needsFs) await requestGuardFullscreen()
              setStarted(true)
            }}
            className="flex-1 py-3.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-display font-bold text-base shadow-md transition"
          >
            {needsFs ? ui.startFs : ui.startNormal}
          </button>
        </div>
      </div>
    )
  }

  if (alreadyAttempted || result) {
    const show = result
    if (show) {
      const perfect = !show.blocked && !show.offlineQueued && !!show.passed && (show.score ?? 0) >= 100
      const canRetakeNow = Boolean(show.can_retake) && !show.offlineQueued && !show.blocked
      const usedCount = Number(show.attempts_used ?? show.attempt_number ?? attemptsUsed ?? 1)
      const shownAttemptNum = Number(show.attempt_number ?? usedCount)
      const shownMaxAttempts = Number(show.max_attempts ?? maxAttempts)
      const shownAllowRetake = show.allow_retake !== undefined ? !!show.allow_retake : allowRetake
      const confetti = perfect
        ? Array.from({ length: 80 }, (_, i) => {
            const colors = ['#dc2626', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#fde047']
            return {
              left: (i * 97) % 100,
              delay: ((i * 37) % 20) / 10,
              dur: 2.6 + ((i * 53) % 20) / 10,
              size: 6 + ((i * 29) % 8),
              color: colors[i % colors.length],
              round: i % 3 === 0,
            }
          })
        : []

      return (
        <div className="relative motion-safe:animate-scaleIn space-y-5 max-w-3xl mx-auto">
          {lightboxModal}
          {perfect && (
            <div className="pointer-events-none fixed inset-0 overflow-hidden z-50" aria-hidden="true" data-testid="tt-confetti">
              {confetti.map((c: any, i: number) => (
                <span
                  key={i}
                  className="confetti-piece"
                  style={{
                    left: `${c.left}%`,
                    width: c.size,
                    height: c.round ? c.size : c.size * 0.55,
                    background: c.color,
                    borderRadius: c.round ? '50%' : '2px',
                    animationDelay: `${c.delay}s`,
                    animationDuration: `${c.dur}s`,
                  }}
                />
              ))}
            </div>
          )}

          {/* Карточка итога попытки */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 sm:p-8 text-center shadow-sm">
            <div className="flex flex-wrap items-center justify-center gap-1.5 mb-4">
              {modeBadge}
              {!show.offlineQueued && (
                <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                  {ui.attemptLabel(shownAttemptNum, shownMaxAttempts, shownAllowRetake)}
                </span>
              )}
              {bestScore != null && usedCount > 1 && (
                <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                  <Trophy size={13} /> {ui.bestScoreLabel(bestScore)}
                </span>
              )}
            </div>

            <div
              className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold border-4 ${
                show.offlineQueued
                  ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
                  : show.passed
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
              }`}
            >
              {show.offlineQueued ? '📶' : `${show.score ?? 0}%`}
            </div>
            <h2 className="text-2xl font-display font-bold mt-4 text-slate-900 dark:text-white">
              {show.offlineQueued
                ? ui.offlineSavedTitle
                : show.blocked
                  ? t('tt_limited')
                  : show.passed
                    ? t('tt_passed')
                    : t('tt_done_title')}
            </h2>
            <p className="text-slate-600 dark:text-slate-300 mt-2">
              {show.offlineQueued
                ? ui.offlineSavedBody
                : show.blocked
                  ? blockedMsg || t('tt_already_msg')
                  : `${t('tt_earned_pre')} ${show.earned ?? 0} ${t('tt_earned_mid')} ${show.total ?? 0} ${t('tt_earned_post')}`}
            </p>
            {(violations > 0 || (show.violation_count || 0) > 0) && (
              <p data-testid="tt-sshot-count" className="mt-2 text-sm font-semibold text-red-600 dark:text-red-400">
                🚫 {t('tt_shot_violations')}: {Math.max(violations, show.violation_count || 0)}
              </p>
            )}

            {/* Кнопка пересдачи или уведомление об исчерпании попыток */}
            {canRetakeNow ? (
              <div className="mt-5">
                <button
                  type="button"
                  data-testid="tt-retake"
                  onClick={startRetake}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-base shadow-md transition active:scale-[0.99]"
                >
                  <RotateCcw size={18} /> {ui.retakeBtn(usedCount + 1)}
                </button>
              </div>
            ) : !show.offlineQueued ? (
              <div className="mt-5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-sm text-amber-800 dark:text-amber-200">
                {shownAllowRetake && shownMaxAttempts > 0
                  ? ui.limitReachedNotice(usedCount, shownMaxAttempts)
                  : ui.examOneAttemptNotice}
              </div>
            ) : null}

            {/* История попыток, если их больше 1 */}
            {attemptsHistory.length > 1 && (
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-2">
                  {ui.attemptsHistoryTitle}
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {attemptsHistory.slice(0, 8).map((att: any, idx: number) => (
                    <span
                      key={att.id ?? idx}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                        att.passed
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                          : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {ui.attemptShort(att.attempt_number || attemptsHistory.length - idx)}: {att.score}%
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {fromPath && (
                <Link
                  to={fromPath}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold transition"
                >
                  ← {t('tt_back_lesson')}
                </Link>
              )}
              <Link
                to="/tests"
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm transition"
              >
                {t('tt_to_tests')}
              </Link>
            </div>
          </div>

          {/* Блок «Разбор ошибок» */}
          {reviewList.length > 0 ? (
            <div className="space-y-3" data-testid="tt-review-section">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm">
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  📋 {ui.reviewTitle}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReviewFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                      reviewFilter === 'all'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {ui.filterAll(reviewList.length)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewFilter('wrong')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                      reviewFilter === 'wrong'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {ui.filterWrong(wrongCount)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewFilter('right')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                      reviewFilter === 'right'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {ui.filterRight(rightCount)}
                  </button>
                </div>
              </div>

              {filteredReview.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  {ui.noWrongReview}
                </div>
              ) : (
                filteredReview.map((item) => {
                  const origIndex = reviewList.findIndex((x) => x.question_id === item.question_id)
                  const selectedSet = new Set((item.selected_option_ids || []).map((x) => Number(x)))
                  const correctSet = new Set((item.correct_option_ids || []).map((x) => Number(x)))
                  return (
                    <div
                      key={item.question_id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl border p-4 sm:p-5 shadow-sm space-y-3 border-l-4 ${
                        item.is_correct
                          ? 'border-slate-200/80 dark:border-slate-800 border-l-emerald-500'
                          : 'border-slate-200/80 dark:border-slate-800 border-l-rose-500'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex-1 min-w-0 font-semibold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                          <span className="text-indigo-600 dark:text-indigo-400 mr-1.5">#{origIndex + 1}</span>
                          <MathText text={item.text} />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full border ${
                              item.is_correct
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                            }`}
                          >
                            {item.is_correct ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                            {item.is_correct ? ui.statusCorrect : ui.statusWrong}
                          </span>
                          <span className="text-xs font-bold px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {item.points_earned}/{item.max_points}
                          </span>
                        </div>
                      </div>

                      {item.image_url && (
                        <button
                          type="button"
                          onClick={() => setZoomSrc(mediaSrc(item.image_url))}
                          className="group relative inline-block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70"
                          title={ui.zoomImage}
                        >
                          <img
                            src={mediaSrc(item.image_url)}
                            alt=""
                            className="max-h-52 max-w-full object-contain"
                          />
                          <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/60 text-white text-[11px] font-semibold inline-flex items-center gap-1 opacity-85 group-hover:opacity-100">
                            <ZoomIn size={12} /> {ui.zoomImage}
                          </span>
                        </button>
                      )}

                      {selectedSet.size === 0 && (
                        <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                          ⚠️ {ui.notAnswered}
                        </div>
                      )}

                      <div className="space-y-2">
                        {(item.options || []).map((opt, oi) => {
                          const isSelected = selectedSet.has(Number(opt.id))
                          const isRight = Boolean(opt.is_correct) || correctSet.has(Number(opt.id))

                          let boxStyle =
                            'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                          if (isSelected && isRight) {
                            boxStyle =
                              'border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                          } else if (isSelected && !isRight) {
                            boxStyle =
                              'border-rose-400 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/50 text-rose-950 dark:text-rose-100'
                          } else if (!isSelected && isRight) {
                            boxStyle =
                              'border-emerald-300 dark:border-emerald-700 border-dashed bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                          }

                          return (
                            <div
                              key={opt.id}
                              className={`flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm ${boxStyle}`}
                            >
                              <span
                                className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 ${
                                  isRight
                                    ? 'bg-emerald-600 text-white'
                                    : isSelected
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {LETTERS[oi] || oi + 1}
                              </span>
                              <span className="flex-1 min-w-0 font-medium">
                                <MathText text={opt.text} />
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isSelected && (
                                  <span
                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                      isRight
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-rose-600 text-white'
                                    }`}
                                  >
                                    {isRight ? '✓' : '✗'} {ui.yourAnswer}
                                  </span>
                                )}
                                {!isSelected && isRight && (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200">
                                    ✓ {ui.correctAnswer}
                                  </span>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {item.explanation && item.explanation.trim() !== '' && (
                        <div className="p-3.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 text-sm text-indigo-950 dark:text-indigo-100 space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                            <Lightbulb size={14} /> {ui.teacherExplanation}
                          </div>
                          <div className="leading-relaxed">
                            <MathText text={item.explanation} />
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          ) : !show.offlineQueued && !show.blocked && show.show_explanations === false ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
              <Info size={18} className="text-slate-400 shrink-0" />
              <span>{ui.explanationsHidden}</span>
            </div>
          ) : null}
        </div>
      )
    }

    if (alreadyAttempted && blockedMsg) {
      return (
        <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-8 text-center shadow-sm">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t('tt_already_done')}</h2>
          <p className="text-slate-600 dark:text-slate-400 mt-2">{blockedMsg}</p>
          <Link
            to="/tests"
            className="mt-5 inline-block px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition"
          >
            {t('tt_to_tests')}
          </Link>
        </div>
      )
    }
  }

  const q = test.questions[qi]
  const left = q ? leftMap[String(q.id)] ?? perQ : 0
  const answeredCount = test.questions.filter(
    (x: any) => answers[x.id] !== undefined && answers[x.id] !== '' && (!Array.isArray(answers[x.id]) || answers[x.id].length > 0),
  ).length
  const totalQ = test.questions.length || 1

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {lightboxModal}
      {fromPath && (
        <Link
          to={fromPath}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
        >
          ← {t('tt_back_lesson')}
        </Link>
      )}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white break-words">
              {test.title}
            </h1>
            {test.description && (
              <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base mt-0.5">{test.description}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {modeBadge}
            <span
              data-testid="tt-attempt-chip"
              className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800"
            >
              {ui.attemptLabel(currentAttemptNum, maxAttempts, allowRetake)}
            </span>
            <span
              data-testid="tt-shield-chip"
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
            >
              🛡 {t('tt_shield_on')}
            </span>
            {violations > 0 && (
              <span
                data-testid="tt-violations-chip"
                className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800"
              >
                🚫 {t('tt_shot_violations')}: {violations} / {MAX_TEST_VIOLATIONS}
              </span>
            )}
          </div>
        </div>
        <div className="text-xs sm:text-sm mt-2.5 text-slate-600 dark:text-slate-300">
          {t('tt_pass_score')}: <b>{test.pass_score}%</b> • {t('tt_q')} <b>{qi + 1}</b> {t('tt_of')}{' '}
          <b>{test.questions.length}</b> • {t('tt_answered')}: <b>{answeredCount}</b>
          {perQ > 0 && ` • ⏱ ${perQ}${t('tt_per_q')}`}
        </div>
        <div className="mt-3 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
            style={{ width: `${((qi + 1) / totalQ) * 100}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
          {test.questions.map((x: any, i: number) => {
            const isCur = i === qi
            const isAns =
              answers[x.id] !== undefined &&
              answers[x.id] !== '' &&
              (!Array.isArray(answers[x.id]) || answers[x.id].length > 0)
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => setQi(i)}
                aria-label={`${t('tt_q')} ${i + 1}`}
                aria-current={isCur ? 'step' : undefined}
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl text-sm font-bold shrink-0 border transition ${
                  isCur
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-300 dark:ring-indigo-500/40'
                    : isAns
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 dark:hover:bg-emerald-900/60'
                      : 'bg-slate-100 text-slate-600 border-transparent hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
      </div>

      {q && (
        <div
          key={q.id}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm motion-safe:animate-slide"
        >
          <div className="flex items-start gap-2.5">
            <div className="font-semibold flex-1 text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
              <span className="text-indigo-600 dark:text-indigo-400 mr-1.5">#{qi + 1}</span>
              <MathText text={q.text} />
              <span className="inline-block align-middle text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 ml-2">
                {formatPoints(q.points, lang)}
              </span>
              <button
                type="button"
                onClick={() =>
                  speak(
                    `${t('tt_q')} ${qi + 1}. ${q.text}. ${t('tt_variants')}: ${(q.options || [])
                      .map((o: any) => o.text)
                      .join(', ')}`,
                  )
                }
                className="ml-1.5 inline-flex items-center justify-center align-middle min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700 text-base transition"
                title={t('tt_read_aloud')}
              >
                🔊
              </button>
              <button
                type="button"
                onClick={toggleAutoRead}
                aria-pressed={autoRead}
                title={t('tt_autoread_title')}
                className={`ml-1 inline-flex items-center justify-center align-middle px-2.5 min-h-[40px] rounded-xl text-xs font-bold border transition ${
                  autoRead
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700'
                }`}
              >
                {autoRead ? '🔊 Авто' : '🔇 Авто'}
              </button>
            </div>
            {perQ > 0 && (
              <span
                className={`shrink-0 font-mono font-bold text-lg sm:text-xl px-3 py-1 rounded-xl border ${
                  left <= 5
                    ? 'bg-red-50 text-red-600 border-red-200 motion-safe:animate-pulse dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
                    : 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-white dark:border-slate-700'
                }`}
                role="timer"
                title={t('tt_left_title')}
              >
                0:{String(Math.max(0, left)).padStart(2, '0')}
              </span>
            )}
          </div>
          {perQ > 0 && (
            <div className="mt-3 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-1000 ${left <= 5 ? 'bg-red-500' : 'bg-emerald-500'}`}
                style={{ width: `${(Math.max(0, left) / perQ) * 100}%` }}
              />
            </div>
          )}

          {/* Картинка вопроса с увеличением по клику */}
          {q.image_url && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setZoomSrc(mediaSrc(q.image_url))}
                title={ui.zoomImage}
                className="group relative inline-block rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 max-w-full"
              >
                <img
                  src={mediaSrc(q.image_url)}
                  alt={`Question ${qi + 1}`}
                  className="max-h-72 max-w-full object-contain cursor-zoom-in"
                />
                <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/65 text-white text-xs font-semibold inline-flex items-center gap-1 opacity-85 group-hover:opacity-100 transition">
                  <ZoomIn size={13} /> {ui.zoomImage}
                </span>
              </button>
            </div>
          )}

          <div className="mt-4 space-y-2.5">
            {(q.type === 'single' || q.type === 'true_false') &&
              q.options.map((o: any, oi: number) => {
                const checked = answers[q.id] !== undefined && String(answers[q.id]) === String(o.id)
                return (
                  <label
                    key={o.id}
                    className={`flex items-center gap-3 p-3.5 max-lg:min-h-[56px] rounded-xl border cursor-pointer text-sm sm:text-base transition ${
                      checked
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-500/30 dark:bg-indigo-950/60 dark:border-indigo-400 dark:text-white'
                        : 'border-slate-200 bg-slate-50/90 text-slate-800 hover:bg-white hover:border-indigo-300 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800 dark:hover:border-slate-500'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q${q.id}`}
                      value={o.id}
                      checked={checked}
                      className="w-4 h-4 accent-indigo-600 shrink-0"
                      onChange={() => {
                        const next = { ...answers, [q.id]: o.id }
                        setAnswers(next)
                        const fromQi = qi
                        const isLast = fromQi + 1 >= test.questions.length
                        setTimeout(() => {
                          if (result || alreadyAttempted) return
                          if (isLast) doSubmit(next)
                          else setQi((cur) => (cur === fromQi ? cur + 1 : cur))
                        }, 650)
                      }}
                      autoComplete="off"
                    />
                    <span
                      className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {LETTERS[oi] || oi + 1}
                    </span>
                    <span className="min-w-0 flex-1 break-words font-medium">
                      <MathText text={o.text} />
                    </span>
                  </label>
                )
              })}
            {q.type === 'multiple' &&
              q.options.map((o: any, oi: number) => {
                const checked = (answers[q.id] || []).includes(o.id)
                return (
                  <label
                    key={o.id}
                    className={`flex items-center gap-3 p-3.5 max-lg:min-h-[56px] rounded-xl border cursor-pointer text-sm sm:text-base transition ${
                      checked
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-500/30 dark:bg-indigo-950/60 dark:border-indigo-400 dark:text-white'
                        : 'border-slate-200 bg-slate-50/90 text-slate-800 hover:bg-white hover:border-indigo-300 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800 dark:hover:border-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      className="w-4 h-4 accent-indigo-600 shrink-0"
                      onChange={(e) => {
                        const cur = new Set(answers[q.id] || [])
                        if (e.target.checked) cur.add(o.id)
                        else cur.delete(o.id)
                        setAnswers((a) => ({ ...a, [q.id]: Array.from(cur) }))
                      }}
                    />
                    <span
                      className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {LETTERS[oi] || oi + 1}
                    </span>
                    <span className="min-w-0 flex-1 break-words font-medium">
                      <MathText text={o.text} />
                    </span>
                  </label>
                )
              })}
            {q.type === 'multiple' && (
              <button
                type="button"
                data-testid="tt_nextbtn"
                onClick={() => {
                  if (result || alreadyAttempted) return
                  if (qi + 1 >= test.questions.length) doSubmit(answers)
                  else setQi(qi + 1)
                }}
                disabled={!(answers[q.id] || []).length}
                title={t('tt_next_title')}
                className={`w-full py-3 rounded-xl font-bold text-sm sm:text-base transition ${
                  (answers[q.id] || []).length
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
                    : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                {t('tt_next')}
              </button>
            )}
            {q.type === 'text' && (
              <div className="text-sm px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60">
                {ui.textLegacyMsg}
              </div>
            )}
          </div>

          {/* Удобная навигация Назад / Далее для ПК */}
          <div className="hidden lg:flex items-center justify-between gap-3 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setQi((cur) => Math.max(0, cur - 1))}
              disabled={qi === 0}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {t('tt_prev')}
            </button>
            <span className="text-xs text-slate-400 dark:text-slate-500">{t('tt_hint')}</span>
            {qi + 1 < test.questions.length ? (
              <button
                type="button"
                onClick={() => setQi((cur) => Math.min(test.questions.length - 1, cur + 1))}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition"
              >
                {t('tt_next')}
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={answeredCount === 0 || submitting}
                className={`px-5 py-2.5 rounded-xl font-bold text-sm transition ${
                  answeredCount === 0
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                }`}
              >
                {t('tt_submit')}
              </button>
            )}
          </div>
        </div>
      )}

      {q && (
        <div className="lg:hidden sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 mt-4">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQi((cur) => Math.max(0, cur - 1))}
              disabled={qi === 0}
              aria-label={t('tt_prev')}
              className="min-h-[52px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-sm disabled:opacity-40 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white"
            >
              ←
            </button>
            <div className="flex-1 min-w-0 text-center">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {t('tt_q')} {qi + 1} {t('tt_of')} {test.questions.length}
              </div>
              <div
                className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={test.questions.length}
                aria-valuenow={qi + 1}
              >
                <div className="h-full bg-indigo-600 transition-all" style={{ width: `${((qi + 1) / totalQ) * 100}%` }} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQi((cur) => Math.min(test.questions.length - 1, cur + 1))}
              disabled={qi + 1 >= test.questions.length}
              aria-label={t('tt_next_title')}
              className="min-h-[52px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm disabled:opacity-40"
            >
              →
            </button>
          </div>
        </div>
      )}

      <div className="lg:hidden text-center text-xs text-slate-400 dark:text-slate-500">{t('tt_hint')}</div>
      {(qi + 1 >= test.questions.length || answeredCount === test.questions.length) && (
        <button
          type="button"
          data-testid="tt-submit"
          onClick={submit}
          disabled={answeredCount === 0 || submitting}
          title={answeredCount === 0 ? t('tt_need_answer') : undefined}
          className={`w-full py-3.5 rounded-xl font-bold text-base sm:text-lg transition ${
            answeredCount === 0
              ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md'
          }`}
        >
          {t('tt_submit')}
        </button>
      )}
    </div>
  )
}
