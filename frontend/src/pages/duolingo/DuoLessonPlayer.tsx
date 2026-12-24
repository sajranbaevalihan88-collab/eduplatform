import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Award, BookOpen, CheckCircle2, Flame, Heart,
  Lightbulb, Play, RotateCcw, Sparkles, Volume2, XCircle,
} from 'lucide-react'
import client, { API_BASE } from '../../api/client'
import { CodeChallengePanel } from '../../components/duolingo/CodeChallengePanel'
import { SpeakingChallenge } from '../../components/duolingo/SpeakingChallenge'
import { runSimplePython } from '../../utils/pyodideRunner'

interface TopicGuide {
  topic: string
  stage?: string
  summary: string
  step_by_step?: Array<{ code: string; explain: string }>
  examples: Array<{ phrase: string; translation: string; tts?: string }>
  try_code?: string
  mistake_bad?: string
  mistake_good?: string
  tip?: string
}

export default function DuoLessonPlayer({ isPlacement = false }: { isPlacement?: boolean }) {
  const { nodeId, slug, levelNum } = useParams()
  const nav = useNavigate()
  const [title, setTitle] = useState('')
  const [courseSlug, setCourseSlug] = useState(slug || '')
  const [guide, setGuide] = useState<TopicGuide | null>(null)
  const [showGuide, setShowGuide] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [queue, setQueue] = useState<any[]>([])
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, any>>({})
  const [firstPassAnswers, setFirstPassAnswers] = useState<Record<string, any>>({})
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null)
  const [hearts, setHearts] = useState(5)
  const [combo, setCombo] = useState(0)
  const [speakingText, setSpeakingText] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const playSeqRef = useRef(0)
  const [checkState, setCheckState] = useState<{
    checked: boolean
    isCorrect: boolean
    correctAnswer: string
    explanation: string
  } | null>(null)
  const [result, setResult] = useState<any>(null)
  const [err, setErr] = useState('')
  const [tryOutput, setTryOutput] = useState<string | null>(null)
  const [tryRunning, setTryRunning] = useState(false)

  const speak = async (text: string, rate = 1) => {
    if (!text) return
    const lang = courseSlug === 'kyrgyz' ? 'ky' : 'en'
    const seq = ++playSeqRef.current
    try {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
        audioRef.current = null
      }
      setSpeakingText(text)
      const url = `${API_BASE}/api/duo/tts/?v=3&lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(text)}`
      const audio = new Audio(url)
      audio.playbackRate = rate
      audioRef.current = audio
      audio.onended = () => {
        if (playSeqRef.current === seq) setSpeakingText(null)
      }
      audio.onerror = () => {
        if (playSeqRef.current === seq) setSpeakingText(null)
      }
      await audio.play()
      if (playSeqRef.current !== seq) {
        audio.pause()
      }
    } catch {
      if (playSeqRef.current === seq) setSpeakingText(null)
    }
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    setErr('')
    setResult(null)
    setIdx(0)
    setAnswers({})
    setFirstPassAnswers({})
    setCheckState(null)
    setShowHint(false)
    setTryOutput(null)
    const url = isPlacement
      ? `/duo/courses/${slug}/placement/`
      : levelNum
        ? `/duo/courses/${slug}/levels/${levelNum}/`
        : `/duo/nodes/${nodeId}/`
    client
      .get(url)
      .then((r) => {
        if (isPlacement) {
          setTitle(`Мини-тест уровня: ${r.data.course_title}`)
          setCourseSlug(r.data.course_slug)
          setGuide(null)
          setShowGuide(false)
        } else {
          setTitle(r.data.node.title)
          setCourseSlug(r.data.node.course_slug)
          if (r.data.guide) {
            setGuide(r.data.guide)
            setShowGuide(true)
          } else {
            setGuide(null)
            setShowGuide(false)
          }
        }
        if (typeof r.data.profile?.hearts === 'number') {
          setHearts(r.data.profile.hearts)
        }
        setQueue((r.data.questions || []).map((q: any) => ({ ...q, isRetry: false })))
      })
      .catch((e) => setErr(e?.response?.data?.error || 'Не удалось загрузить задания'))
  }, [isPlacement, nodeId, slug, levelNum])

  if (err) {
    return (
      <div className="max-w-xl mx-auto p-6 space-y-4">
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold">{err}</div>
        <Link to="/duo-courses" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-600">
          <ArrowLeft size={16} /> Назад
        </Link>
      </div>
    )
  }

  if (result) {
    return (
      <div className="max-w-xl mx-auto p-6 space-y-5">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-4 shadow-sm">
          <div className="text-4xl">{result.passed || isPlacement ? '🎉' : '💪'}</div>
          <h1 className="text-2xl font-extrabold">
            {isPlacement
              ? `Открыто до модуля ${result.unlocked_up_to_unit}!`
              : result.passed
                ? 'Уровень пройден!'
                : 'Попробуйте ещё раз'}
          </h1>
          <div className="flex justify-center gap-4 text-sm font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800">
              Верно: {result.correct_count} / {result.total}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 flex items-center gap-1">
              <Sparkles size={15} /> +{result.xp?.gained_xp ?? 0} XP
            </span>
          </div>
          {result.xp?.leveled_up && (
            <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-extrabold text-sm">
              🚀 Новый уровень! Теперь вы на Уровне {result.xp.new_level}!
            </div>
          )}
          {result.certificate && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-2">
              <div className="font-extrabold text-amber-900 flex items-center justify-center gap-1.5">
                <Award size={18} /> Выдан сертификат: {result.certificate.verification_code}
              </div>
              <Link
                to={`/duo-verify/${result.certificate.verification_code}`}
                className="inline-block px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold"
              >
                Открыть сертификат
              </Link>
            </div>
          )}
          {Array.isArray(result.details) && (
            <div className="text-left space-y-2 pt-2">
              {result.details.map((d: any, i: number) => (
                <div
                  key={i}
                  className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
                    d.is_correct ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {d.is_correct ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> : <XCircle size={16} className="shrink-0 mt-0.5" />}
                  <span>{d.explanation}</span>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => nav(`/duo-courses/${courseSlug}`)}
            className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
          >
            Вернуться к карте курса
          </button>
        </div>
      </div>
    )
  }

  // ЭТАП 1: МИНИ-УРОК (ТЕОРИЯ ПЕРЕД ПРАКТИКОЙ)
  if (showGuide && guide) {
    return (
      <div className="max-w-2xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-5 overflow-x-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to={`/duo-courses/${courseSlug}`} className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-emerald-600">
            <ArrowLeft size={16} /> К карте курса
          </Link>
          <button
            type="button"
            data-testid="skip-guide-btn"
            onClick={() => setShowGuide(false)}
            className="text-xs font-bold text-slate-500 hover:text-indigo-600"
          >
            Сразу к практике →
          </button>
        </div>

        <div data-testid="lesson-guide-card" className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
          <div className="flex items-center gap-2 text-emerald-600 text-[11px] sm:text-xs font-extrabold uppercase tracking-wide break-words">
            <BookOpen size={15} className="shrink-0" /> Мини-урок · {title}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 break-words">{guide.topic}</h1>
          <p className="text-sm leading-relaxed text-slate-700 bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 sm:p-4">
            {guide.summary}
          </p>

          {guide.step_by_step && guide.step_by_step.length > 0 ? (
            <div data-testid="guide-step-by-step" className="space-y-2">
              <div className="text-xs font-bold uppercase text-slate-400">Разбор строчка за строчкой</div>
              <div className="grid gap-2">
                {guide.step_by_step.map((st, i) => (
                  <div key={i} className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 overflow-hidden">
                    <code className="px-2.5 py-1 rounded-xl bg-slate-900 text-emerald-300 font-mono text-xs font-bold shrink-0 overflow-x-auto max-w-full">
                      {st.code}
                    </code>
                    <span className="text-xs sm:text-sm text-slate-700 leading-snug break-words">{st.explain}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            guide.examples && guide.examples.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-slate-400">Примеры</div>
                <div className="grid gap-2">
                  {guide.examples.map((ex, i) => (
                    <div key={i} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-extrabold text-sm text-slate-900">{ex.phrase}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{ex.translation}</div>
                      </div>
                      {ex.tts && (
                        <button
                          type="button"
                          onClick={() => speak(ex.tts!)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Volume2 size={14} /> {speakingText === ex.tts ? '…' : 'Слушать'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          )}

          {guide.try_code && (
            <div data-testid="guide-try-box" className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950">
              <div className="px-3.5 sm:px-4 py-2 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-extrabold text-emerald-400">▶ Живой пример кода</span>
                <button
                  type="button"
                  data-testid="guide-run-example-btn"
                  disabled={tryRunning}
                  onClick={async () => {
                    setTryRunning(true)
                    try {
                      const r = await runSimplePython(guide.try_code!)
                      setTryOutput(r.error ? `Ошибка: ${r.error}` : r.stdout || '(пусто)')
                    } catch (e: any) {
                      setTryOutput(e?.message || 'Ошибка запуска')
                    } finally {
                      setTryRunning(false)
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Play size={12} /> {tryRunning ? 'Запуск…' : 'Запустить пример'}
                </button>
              </div>
              <pre className="p-4 text-emerald-100 font-mono text-xs sm:text-sm overflow-x-auto whitespace-pre-wrap">
                {guide.try_code}
              </pre>
              {tryOutput !== null && (
                <div data-testid="guide-try-output" className="px-4 py-2.5 bg-slate-900 border-t border-slate-800 font-mono text-xs text-amber-300 whitespace-pre-wrap">
                  <span className="text-slate-400 font-bold">Вывод на экран:</span>{'\n'}{tryOutput}
                </div>
              )}
            </div>
          )}

          {guide.mistake_bad && guide.mistake_good && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5 text-xs">
              <div className="font-extrabold text-amber-900">⚠️ Частая ошибка</div>
              <div className="text-rose-700 line-through">❌ {guide.mistake_bad}</div>
              <div className="text-emerald-800 font-bold">✅ {guide.mistake_good}</div>
            </div>
          )}

          {guide.tip && (
            <div className="text-xs text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 flex items-start gap-2">
              <Lightbulb size={16} className="shrink-0 mt-0.5 text-indigo-600" />
              <span>{guide.tip}</span>
            </div>
          )}

          <button
            type="button"
            data-testid="start-practice-btn"
            onClick={() => setShowGuide(false)}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-sm"
          >
            Понятно, переходим к практике →
          </button>
        </div>
      </div>
    )
  }

  const q = queue[idx]
  if (!q) return <div className="max-w-xl mx-auto p-6 text-sm text-slate-500">Загрузка…</div>

  const qKey = String(q.id)
  const curAns = answers[qKey]
  const pct = Math.round(((idx + 1) / queue.length) * 100)

  const submitAll = async (finalAnsMap: Record<string, any>) => {
    const url = isPlacement
      ? `/duo/courses/${slug}/placement/`
      : levelNum
        ? `/duo/courses/${slug}/levels/${levelNum}/submit/`
        : `/duo/nodes/${nodeId}/submit/`
    const r = await client.post(url, { answers: finalAnsMap })
    if (typeof r.data.xp?.hearts === 'number') {
      setHearts(r.data.xp.hearts)
    }
    setResult(r.data)
  }

  const checkCurrentQuestion = async () => {
    if (isPlacement) {
      if (idx < queue.length - 1) setIdx((i) => i + 1)
      else await submitAll(answers)
      return
    }
    const checkUrl = levelNum
      ? `/duo/courses/${courseSlug}/questions/${q.id}/check/`
      : `/duo/questions/${q.id}/check/`
    const r = await client.post(checkUrl, { answer: curAns ?? null })
    const ok = !!r.data.is_correct

    if (!q.isRetry && !(qKey in firstPassAnswers)) {
      setFirstPassAnswers((prev) => ({ ...prev, [qKey]: curAns }))
    }

    if (ok) {
      setCombo((c) => c + 1)
    } else {
      setCombo(0)
      if (typeof r.data.hearts === 'number') {
        setHearts(r.data.hearts)
      } else {
        setHearts((h) => Math.max(0, h - 1))
      }
      // Ставим ошибочный вопрос в конец урока для закрепления (макс. 2 повтора на вопрос, чтобы не было бесконечного цикла)
      const existingRetries = queue.filter((item) => item.id === q.id && item.isRetry).length
      if (existingRetries < 2) {
        setQueue((prev) => [...prev, { ...q, isRetry: true }])
      }
    }
    setCheckState({
      checked: true,
      isCorrect: ok,
      correctAnswer: r.data.correct_answer || '',
      explanation: r.data.explanation || '',
    })
  }

  const goNext = async () => {
    setCheckState(null)
    setSelectedLeft(null)
    setShowHint(false)
    setTryOutput(null)
    if (idx < queue.length - 1) {
      const nextQ = queue[idx + 1]
      if (nextQ?.isRetry) {
        // Очищаем прошлый неверный ответ, чтобы ученик ввёл/собрал заново осознанно!
        setAnswers((prev) => ({ ...prev, [String(nextQ.id)]: nextQ.kind === 'word_bank' ? [] : nextQ.kind === 'match_pairs' ? {} : '' }))
      }
      setIdx((i) => i + 1)
    } else {
      // Отправляем закреплённые ответы (после отработки ошибок ученик завершает урок)
      await submitAll({ ...firstPassAnswers, ...answers })
    }
  }

  return (
    <div className="max-w-2xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6 overflow-x-hidden">
      <div className="flex items-center gap-2 sm:gap-3">
        <Link to={`/duo-courses/${courseSlug}`} className="p-2 rounded-xl hover:bg-slate-200 text-slate-600 shrink-0">
          <ArrowLeft size={18} />
        </Link>
        <div className="flex-1 h-2.5 sm:h-3 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-bold text-slate-500 shrink-0">{idx + 1}/{queue.length}</span>
        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-rose-600 shrink-0">
          <Heart size={15} className="text-rose-500 fill-rose-500" /> {hearts}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-orange-600 shrink-0">
          <Flame size={15} className="text-orange-500" /> {combo}
        </span>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase text-emerald-600">{title}</span>
            {q.isRetry && (
              <span
                data-testid="retry-badge"
                className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold inline-flex items-center gap-1"
              >
                <RotateCcw size={12} /> Повтор ошибки
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {guide && (
              <button
                type="button"
                data-testid="hint-toggle-btn"
                onClick={() => setShowHint((h) => !h)}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold inline-flex items-center gap-1"
              >
                <Lightbulb size={14} /> Подсказка
              </button>
            )}
            {q.payload?.tts && (
              <button
                type="button"
                data-testid="tts-btn"
                onClick={() => speak(q.payload.tts)}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Volume2 size={14} /> {speakingText === q.payload.tts ? 'Загрузка…' : 'Озвучить'}
              </button>
            )}
          </div>
        </div>

        {showHint && guide && (
          <div data-testid="hint-box" className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
            <div className="font-bold">{guide.topic}:</div>
            <div>{guide.summary}</div>
            {guide.tip && <div className="text-indigo-800 font-semibold">💡 {guide.tip}</div>}
          </div>
        )}

        {!(q.kind === 'fill_blank' && q.prompt.includes('____')) &&
          q.kind !== 'code_task' &&
          q.kind !== 'speaking' && (
            <h2 className="text-lg sm:text-xl font-extrabold break-words">{q.prompt}</h2>
          )}

        {q.kind === 'code_task' && (
          <CodeChallengePanel
            payload={q.payload}
            disabled={!!checkState?.checked}
            onResult={(ans) => setAnswers((p) => ({ ...p, [qKey]: ans }))}
          />
        )}

        {q.kind === 'listening_mcq' && (
          <div data-testid="listening-mcq-panel" className="space-y-4">
            <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="listening-play-btn"
                onClick={() => speak(q.payload?.tts || '', 1)}
                className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-sm"
              >
                <Volume2 size={18} /> {speakingText === q.payload?.tts ? 'Воспроизведение…' : 'Прослушать'}
              </button>
              <button
                type="button"
                data-testid="listening-slow-btn"
                onClick={() => speak(q.payload?.tts || '', 0.8)}
                className="px-4 py-3 rounded-2xl bg-white border border-indigo-200 hover:border-indigo-400 text-indigo-700 text-xs font-extrabold"
              >
                🐢 Медленно (0.8x)
              </button>
            </div>
            <div className="grid gap-2.5">
              {(q.payload?.options || []).map((opt: string) => (
                <button
                  key={opt}
                  type="button"
                  disabled={!!checkState?.checked}
                  onClick={() => setAnswers((p) => ({ ...p, [qKey]: opt }))}
                  className={`p-4 rounded-2xl border-2 text-left font-bold text-sm transition ${
                    curAns === opt ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {q.kind === 'speaking' && (
          <SpeakingChallenge
            targetText={q.payload?.target_text || ''}
            lang={courseSlug === 'kyrgyz' ? 'ky' : 'en'}
            disabled={!!checkState?.checked}
            onSpeakSample={(txt, rate) => speak(txt, rate)}
            onResult={(ans) => setAnswers((p) => ({ ...p, [qKey]: ans }))}
          />
        )}

        {q.kind === 'mcq' && (
          <div className="grid gap-2.5">
            {(q.payload?.options || []).map((opt: string) => (
              <button
                key={opt}
                type="button"
                disabled={!!checkState?.checked}
                onClick={() => setAnswers((p) => ({ ...p, [qKey]: opt }))}
                className={`p-4 rounded-2xl border-2 text-left font-bold text-sm transition ${
                  curAns === opt ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-slate-200 hover:border-emerald-300'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {q.kind === 'fill_blank' && (() => {
          const hasInlineBlank = q.prompt.includes('____')
          const [beforeBlank, afterBlank] = hasInlineBlank ? q.prompt.split('____', 2) : ['', '']
          const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (checkState?.checked) goNext()
              else if (String(curAns || '').trim()) checkCurrentQuestion()
            }
          }
          return (
            <div className="space-y-3">
              {hasInlineBlank ? (
                <div className="text-base sm:text-xl font-extrabold leading-relaxed text-slate-900 break-words">
                  <span>{beforeBlank}</span>
                  <input
                    data-testid="inline-blank-input"
                    autoFocus
                    value={curAns || ''}
                    disabled={!!checkState?.checked}
                    onChange={(e) => setAnswers((p) => ({ ...p, [qKey]: e.target.value }))}
                    onKeyDown={onKeyDown}
                    placeholder="?"
                    style={{ width: `${Math.max(5, Math.min(16, (curAns || '').length + 3))}ch` }}
                    className="inline-block mx-1 px-2.5 py-1 rounded-xl border-2 border-emerald-500 bg-emerald-50/60 focus:bg-white focus:border-emerald-700 outline-none font-mono font-extrabold text-center text-emerald-950 text-base sm:text-lg align-baseline transition max-w-full"
                  />
                  <span>{afterBlank}</span>
                </div>
              ) : (
                <input
                  autoFocus
                  value={curAns || ''}
                  disabled={!!checkState?.checked}
                  onChange={(e) => setAnswers((p) => ({ ...p, [qKey]: e.target.value }))}
                  onKeyDown={onKeyDown}
                  placeholder={q.payload?.placeholder || 'Введите ответ...'}
                  className="w-full p-4 rounded-2xl border-2 border-slate-200 focus:border-emerald-600 outline-none font-bold text-base"
                />
              )}
              {courseSlug === 'kyrgyz' && (
                <div className="flex gap-1.5" data-testid="kyrgyz-char-buttons">
                  {['ө', 'ү', 'ң'].map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      disabled={!!checkState?.checked}
                      onClick={() => setAnswers((p) => ({ ...p, [qKey]: (p[qKey] || '') + ch }))}
                      className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs"
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })()}

        {q.kind === 'word_bank' && (() => {
          const picked: string[] = Array.isArray(curAns) ? curAns : []
          const bank: string[] = q.payload?.bank || []
          return (
            <div className="space-y-4">
              <div className="min-h-[56px] p-3 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-300 flex flex-wrap gap-2">
                {picked.map((tok, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={!!checkState?.checked}
                    onClick={() =>
                      setAnswers((p) => ({
                        ...p,
                        [qKey]: picked.filter((_, j) => j !== i),
                      }))
                    }
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-sm"
                  >
                    {tok}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {bank.map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    disabled={!!checkState?.checked || picked.includes(tok)}
                    onClick={() => setAnswers((p) => ({ ...p, [qKey]: [...picked, tok] }))}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-bold text-sm disabled:opacity-30"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
          )
        })()}

        {q.kind === 'match_pairs' && (() => {
          const map: Record<string, string> = curAns && typeof curAns === 'object' ? curAns : {}
          const left: string[] = q.payload?.left || []
          const right: string[] = q.payload?.right || []
          return (
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <div className="space-y-2">
                {left.map((l) => (
                  <button
                    key={l}
                    type="button"
                    disabled={!!checkState?.checked}
                    onClick={() => setSelectedLeft(l)}
                    className={`w-full p-2.5 sm:p-3 rounded-xl border-2 text-xs sm:text-sm font-bold break-words ${
                      selectedLeft === l
                        ? 'border-indigo-600 bg-indigo-50'
                        : map[l]
                          ? 'border-emerald-400 bg-emerald-50'
                          : 'border-slate-200'
                    }`}
                  >
                    {l} {map[l] ? `→ ${map[l]}` : ''}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {right.map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={!!checkState?.checked}
                    onClick={() => {
                      if (!selectedLeft) return
                      setAnswers((p) => ({ ...p, [qKey]: { ...map, [selectedLeft]: r } }))
                      setSelectedLeft(null)
                    }}
                    className="w-full p-2.5 sm:p-3 rounded-xl border-2 border-slate-200 hover:border-indigo-400 text-xs sm:text-sm font-bold break-words"
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )
        })()}

        {checkState?.checked ? (
          <div
            data-testid="instant-feedback"
            className={`p-4 rounded-2xl border-2 space-y-2 ${
              checkState.isCorrect
                ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                : 'bg-rose-50 border-rose-400 text-rose-950'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="font-extrabold text-sm flex items-center gap-1.5">
                {checkState.isCorrect ? (
                  <>
                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0" /> Отлично! +10 XP
                  </>
                ) : (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <XCircle size={18} className="text-rose-600 shrink-0" />
                    <span>Неверно · Нужно ввести ровно:</span>
                    <code
                      data-testid="correct-answer-pill"
                      className="px-2.5 py-0.5 rounded-lg bg-white border border-rose-300 text-rose-900 font-mono font-extrabold text-sm shadow-sm"
                    >
                      {checkState.correctAnswer}
                    </code>
                    <span className="text-xs font-semibold opacity-80">(повторим в конце)</span>
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="next-question-btn"
                onClick={goNext}
                className={`w-full sm:w-auto px-5 py-3 sm:py-2 rounded-xl text-white text-xs font-bold shrink-0 ${
                  checkState.isCorrect ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {idx < queue.length - 1 ? 'Дальше' : 'Завершить'}
              </button>
            </div>
            {checkState.explanation && (
              <div className="text-xs opacity-85">
                <span className="font-bold">Пояснение:</span> {checkState.explanation}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => setIdx((i) => i - 1)}
              className="px-4 py-3 sm:py-2.5 rounded-xl border border-slate-200 text-xs font-bold disabled:opacity-40 shrink-0"
            >
              Назад
            </button>
            <button
              type="button"
              data-testid="submit-lesson-btn"
              disabled={
                !isPlacement &&
                ((q.kind === 'speaking' && !curAns) || (q.kind === 'code_task' && !curAns))
              }
              onClick={checkCurrentQuestion}
              className="flex-1 sm:flex-initial px-5 sm:px-6 py-3 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold"
            >
              {isPlacement
                ? idx < queue.length - 1
                  ? 'Дальше'
                  : 'Завершить мини-тест'
                : q.kind === 'speaking' && !curAns
                  ? 'Сначала запишите голос ↑'
                  : q.kind === 'code_task' && !curAns
                    ? 'Сначала запустите тесты ↑'
                    : 'Проверить'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
