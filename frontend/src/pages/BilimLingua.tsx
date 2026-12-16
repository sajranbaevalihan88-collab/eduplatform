import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BookOpen, Mic, Square, FileEdit, MessageCircle, GraduationCap,
  CheckCircle2, Search, Send, Sparkles, Activity, Volume2, Award
} from 'lucide-react'
import client from '../api/client'
import { toast } from '../context/UIContext'
import IeltsSection from '../components/lingua/IeltsSection'

type MainTab = 'lessons' | 'phonetics' | 'essay' | 'dialogue' | 'ielts'

const KY_CHARS = ['Ө', 'ө', 'Ү', 'ү', 'Ң', 'ң']

export default function BilimLingua() {
  const [tab, setTab] = useState<MainTab>('lessons')
  const [progress, setProgress] = useState<any>(null)

  // Lessons
  const [lessons, setLessons] = useState<any[]>([])
  const [activeLesson, setActiveLesson] = useState<any>(null)
  const [lessonAnswers, setLessonAnswers] = useState<Record<string, number>>({})
  const [lessonRes, setLessonRes] = useState<any>(null)

  // Phonetics
  const [targets, setTargets] = useState<any[]>([])
  const [selPhoneme, setSelPhoneme] = useState<any>(null)
  const [recording, setRecording] = useState(false)
  const [analyzingPh, setAnalyzingPh] = useState(false)
  const [phRes, setPhRes] = useState<any>(null)
  const [spec, setSpec] = useState<any>(null)
  const recRef = useRef<{ ctx: AudioContext; stream: MediaStream; samples: number[]; t0: number } | null>(null)

  // Essay
  const [topics, setTopics] = useState<any[]>([])
  const [essayTopic, setEssayTopic] = useState('')
  const [essayText, setEssayText] = useState('')
  const [essayBusy, setEssayBusy] = useState(false)
  const [essayRes, setEssayRes] = useState<any>(null)

  // Dialogue & Vocabulary
  const [scenarios, setScenarios] = useState<any[]>([])
  const [activeScen, setActiveScen] = useState<any>(null)
  const [chatLog, setChatLog] = useState<Array<{ role: 'tutor' | 'user'; ky: string; ru?: string; score?: number }>>([])
  const [stepNum, setStepNum] = useState(1)
  const [replyText, setReplyText] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [vocabQ, setVocabQ] = useState('')
  const [vocab, setVocab] = useState<any[]>([])

  const loadProgress = useCallback(() => {
    client.get('/lingua/progress/').then(r => setProgress(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    loadProgress()
    client.get('/lingua/lessons/').then(r => setLessons(Array.isArray(r.data) ? r.data : [])).catch(() => {})
    client.get('/lingua/phonetics/targets/').then(r => {
      const arr = Array.isArray(r.data) ? r.data : []
      setTargets(arr)
      if (arr.length) setSelPhoneme(arr[0])
    }).catch(() => {})
    client.get('/lingua/essay/topics/').then(r => {
      const arr = Array.isArray(r.data) ? r.data : []
      setTopics(arr)
      if (arr.length) setEssayTopic(arr[0].title_ky)
    }).catch(() => {})
    client.get('/lingua/dialogue/scenarios/').then(r => setScenarios(Array.isArray(r.data) ? r.data : [])).catch(() => {})
    client.get('/lingua/vocabulary/').then(r => setVocab(Array.isArray(r.data) ? r.data : [])).catch(() => {})
  }, [loadProgress])

  useEffect(() => {
    const t = window.setTimeout(() => {
      client.get('/lingua/vocabulary/', { params: vocabQ.trim() ? { q: vocabQ.trim() } : {} })
        .then(r => setVocab(Array.isArray(r.data) ? r.data : []))
        .catch(() => {})
    }, 200)
    return () => window.clearTimeout(t)
  }, [vocabQ])

  // --- Lessons ---
  const openLesson = async (id: string) => {
    setLessonRes(null)
    setLessonAnswers({})
    try {
      const r = await client.get(`/lingua/lessons/${id}/`)
      setActiveLesson(r.data)
    } catch {
      toast('Не удалось открыть урок', 'error')
    }
  }

  const submitLesson = async () => {
    if (!activeLesson) return
    try {
      const r = await client.post(`/lingua/lessons/${activeLesson.id}/complete/`, { answers: lessonAnswers })
      setLessonRes(r.data)
      toast(`Урок проверен: ${r.data.correct_count}/${r.data.total} (${Math.round(r.data.score)}%)`, 'success')
      client.get('/lingua/lessons/').then(res => setLessons(Array.isArray(res.data) ? res.data : [])).catch(() => {})
      loadProgress()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка проверки урока', 'error')
    }
  }

  // --- Phonetics ---
  const runPhoneticAnalysis = async (phoneme: string, samples: number[], sampleRate: number, voicedMs: number) => {
    setAnalyzingPh(true)
    try {
      const [an, sp] = await Promise.all([
        client.post('/lingua/phonetics/analyze/', {
          phoneme,
          audio_samples: samples,
          sample_rate: sampleRate,
          voiced_duration_ms: voicedMs,
        }),
        client.post('/lingua/phonetics/spectrogram/', {
          phoneme,
          audio_samples: samples.slice(0, 1024),
          sample_rate: sampleRate,
        }),
      ])
      setPhRes(an.data)
      setSpec(sp.data)
      loadProgress()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка акустического анализа', 'error')
    } finally {
      setAnalyzingPh(false)
    }
  }

  const startMicRecord = async () => {
    if (!selPhoneme) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 })
      const src = ctx.createMediaStreamSource(stream)
      const proc = ctx.createScriptProcessor(2048, 1, 1)
      const samples: number[] = []
      proc.onaudioprocess = ev => {
        const ch = ev.inputBuffer.getChannelData(0)
        for (let i = 0; i < ch.length && samples.length < 32000; i++) samples.push(ch[i])
      }
      src.connect(proc)
      proc.connect(ctx.destination)
      recRef.current = { ctx, stream, samples, t0: performance.now() }
      setRecording(true)
    } catch {
      toast('Нет доступа к микрофону — используйте кнопку «Тестовый сигнал»', 'info')
    }
  }

  const stopMicRecord = async () => {
    const rec = recRef.current
    if (!rec || !selPhoneme) return
    recRef.current = null
    setRecording(false)
    const dur = Math.max(100, performance.now() - rec.t0)
    const sr = rec.ctx.sampleRate || 16000
    rec.stream.getTracks().forEach(t => t.stop())
    try { await rec.ctx.close() } catch {}
    await runPhoneticAnalysis(selPhoneme.phoneme, rec.samples.slice(0, 16000), sr, dur)
  }

  const testPhonemeSample = async () => {
    if (!selPhoneme) return
    const sr = 16000
    const f1 = Number(selPhoneme.f1_target || 480)
    const f2 = Number(selPhoneme.f2_target || 1450)
    const samples: number[] = []
    for (let i = 0; i < 2048; i++) {
      samples.push(
        0.52 * Math.sin(2 * Math.PI * f1 * i / sr) +
        0.31 * Math.sin(2 * Math.PI * f2 * i / sr) +
        0.08 * Math.sin(2 * Math.PI * (f2 + 700) * i / sr)
      )
    }
    await runPhoneticAnalysis(selPhoneme.phoneme, samples, sr, 350)
  }

  // --- Essay ---
  const evaluateEssay = async () => {
    if (!essayText.trim()) {
      toast('Напишите текст эссе перед проверкой', 'error')
      return
    }
    setEssayBusy(true)
    try {
      const r = await client.post('/lingua/essay/evaluate/', {
        essay_text: essayText,
        topic: essayTopic,
      })
      setEssayRes(r.data)
      toast(`Эссе оценено: ${r.data.total_score}/25 (${r.data.cefr_level})`, 'success')
      loadProgress()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка оценки эссе', 'error')
    } finally {
      setEssayBusy(false)
    }
  }

  // --- Dialogue ---
  const startDialogue = async (sc: any) => {
    try {
      const r = await client.get(`/lingua/dialogue/scenarios/${sc.id}/start/`)
      setActiveScen(sc)
      setStepNum(1)
      setChatLog([{ role: 'tutor', ky: r.data.tutor_reply_ky || r.data.greeting_ky || 'Саламатсызбы!', ru: r.data.tutor_reply_ru || r.data.greeting_ru }])
    } catch {
      toast('Не удалось запустить сценарий', 'error')
    }
  }

  const sendDialogueReply = async () => {
    if (!activeScen || !replyText.trim() || chatBusy) return
    const txt = replyText.trim()
    setReplyText('')
    setChatLog(prev => [...prev, { role: 'user', ky: txt }])
    setChatBusy(true)
    try {
      const r = await client.post('/lingua/dialogue/step/', {
        scenario_id: activeScen.id,
        user_reply: txt,
        step: stepNum,
      })
      setStepNum(s => s + 1)
      setChatLog(prev => [
        ...prev,
        {
          role: 'tutor',
          ky: r.data.tutor_reply_ky,
          ru: r.data.tutor_reply_ru,
          score: r.data.politeness_score,
        },
      ])
      loadProgress()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка отправки реплики', 'error')
    } finally {
      setChatBusy(false)
    }
  }

  const wordCount = essayText.trim() ? essayText.trim().split(/\s+/).length : 0

  return (
    <div className="max-w-6xl mx-auto space-y-5 page-enter">
      {/* Шапка BilimLingua */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-700 to-indigo-800 p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold mb-2">
              <Sparkles size={13} /> BilimLingua · Кыргыз тили & Кыргызтест
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold">
              BilimLingua: Кыргызтест & English IELTS Academic
            </h1>
            <p className="text-white/85 text-xs sm:text-sm mt-1 max-w-2xl">
              Фонетика (ө, ү, ң — анализ формант F1/F2), проверка эссе A1–C1, живые диалоги, словарь, а также полноценные тесты уровня A1–C2 и экзамены IELTS (English & Кыргызтест).
            </p>
          </div>
          {progress && (
            <div className="grid grid-cols-3 gap-2 bg-white/10 backdrop-blur rounded-2xl p-3 text-center shrink-0">
              <div>
                <div className="text-lg font-extrabold">{progress.cefr_level}</div>
                <div className="text-[10px] text-white/80">CEFR</div>
              </div>
              <div>
                <div className="text-lg font-extrabold">{progress.lessons_completed ?? 0}</div>
                <div className="text-[10px] text-white/80">Уроков</div>
              </div>
              <div>
                <div className="text-lg font-extrabold">{progress.essays_evaluated ?? 0}</div>
                <div className="text-[10px] text-white/80">Эссе</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Главные вкладки */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {([
          ['lessons', 'Уроки', BookOpen],
          ['phonetics', 'Фонетика F1/F2', Mic],
          ['essay', 'Эссе (Кыргызтест)', FileEdit],
          ['dialogue', 'Диалоги и словарь', MessageCircle],
          ['ielts', 'Кыргызтест / IELTS-KY', GraduationCap],
        ] as [MainTab, string, any][]).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            data-testid={`lingua-tab-${id}`}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-nowrap border transition shrink-0 ${
              tab === id
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
            }`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {/* 1. УРОКИ */}
      {tab === 'lessons' && (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            {lessons.map(l => (
              <button
                key={l.id}
                type="button"
                onClick={() => openLesson(l.id)}
                className={`w-full text-left p-3.5 rounded-2xl border transition ${
                  activeLesson?.id === l.id
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">{l.title_ky}</span>
                  {l.completed && <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{l.title_ru}</div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
                  Упражнений: {l.exercise_count}{l.best_score != null ? ` · Лучший: ${Math.round(l.best_score)}%` : ''}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
            {!activeLesson ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Выберите урок слева, чтобы изучить теорию и пройти упражнения.
              </div>
            ) : (
              <>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">{activeLesson.title_ky}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{activeLesson.title_ru}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2 text-sm text-slate-800 dark:text-slate-200">
                  <p>{activeLesson.theory_ky}</p>
                  {activeLesson.theory_ru && <p className="text-xs text-slate-500 dark:text-slate-400">{activeLesson.theory_ru}</p>}
                </div>
                <div className="space-y-3">
                  {(activeLesson.exercises || []).map((ex: any, i: number) => (
                    <div key={ex.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="text-sm font-semibold dark:text-white">{i + 1}. {ex.question_ky}</div>
                      <div className="grid sm:grid-cols-2 gap-1.5">
                        {(ex.options || []).map((opt: string, oi: number) => (
                          <button
                            key={oi}
                            type="button"
                            onClick={() => setLessonAnswers(p => ({ ...p, [ex.id]: oi }))}
                            className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition ${
                              lessonAnswers[ex.id] === oi
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={submitLesson}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                >
                  Проверить урок
                </button>
                {lessonRes && (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    Результат: {lessonRes.correct_count} / {lessonRes.total} ({Math.round(lessonRes.score)}%)
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 2. ФОНЕТИКА */}
      {tab === 'phonetics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {targets.map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => { setSelPhoneme(p); setPhRes(null); setSpec(null) }}
                className={`p-3 rounded-2xl border text-center transition ${
                  selPhoneme?.id === p.id
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                }`}
              >
                <div className="text-2xl font-extrabold">{p.phoneme}</div>
                <div className="text-[11px] opacity-80">[{p.ipa_symbol}]</div>
              </button>
            ))}
          </div>

          {selPhoneme && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold dark:text-white">
                    Звук [{selPhoneme.phoneme}] — {selPhoneme.name_ky}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Эталон: F1 = {selPhoneme.f1_target} Гц · F2 = {selPhoneme.f2_target} Гц · {selPhoneme.lip_rounding}
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                    Примеры: <b>{selPhoneme.example_word}</b> · Пара: {selPhoneme.minimal_pair}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!recording ? (
                    <button
                      type="button"
                      disabled={analyzingPh}
                      onClick={startMicRecord}
                      className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Mic size={15} /> Записать с микрофона
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopMicRecord}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 animate-pulse"
                    >
                      <Square size={14} /> Стоп и анализ
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={analyzingPh || recording}
                    onClick={testPhonemeSample}
                    data-testid="phonetics-test-btn"
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Activity size={15} /> {analyzingPh ? 'Анализ…' : 'Тестовый сигнал'}
                  </button>
                </div>
              </div>

              {phRes && (
                <div className="grid md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Точность артикуляции</span>
                      <span className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">{Math.round(phRes.match_score ?? 0)}%</span>
                    </div>
                    {phRes.formants && (
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/60">
                          F1: <b>{Math.round(phRes.formants.f1_measured)} Гц</b> (цель {Math.round(phRes.formants.f1_target)})
                        </div>
                        <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/60">
                          F2: <b>{Math.round(phRes.formants.f2_measured)} Гц</b> (цель {Math.round(phRes.formants.f2_target)})
                        </div>
                      </div>
                    )}
                    {phRes.feedback?.articulatory_advice_ru && (
                      <p className="text-xs text-slate-700 dark:text-slate-300">{phRes.feedback.articulatory_advice_ru}</p>
                    )}
                  </div>

                  {spec?.power_spectrum && (
                    <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2">
                      <div className="text-xs font-bold text-emerald-400">Спектрограмма сигнала</div>
                      <div className="h-28 flex items-end gap-0.5">
                        {(spec.power_spectrum as number[]).slice(0, 48).map((v, i) => {
                          const maxV = Math.max(0.001, ...(spec.power_spectrum as number[]).slice(0, 48))
                          const h = Math.max(4, Math.round((v / maxV) * 100))
                          return <div key={i} className="flex-1 bg-emerald-400/90 rounded-t" style={{ height: `${h}%` }} />
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. ЭССЕ (КЫРГЫЗТЕСТ) */}
      {tab === 'essay' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={essayTopic}
              onChange={e => setEssayTopic(e.target.value)}
              className="flex-1 min-w-[220px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold dark:text-white"
            >
              {topics.map(tp => (
                <option key={tp.id} value={tp.title_ky}>[{tp.level}] {tp.title_ky}</option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              {KY_CHARS.map(ch => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setEssayText(prev => prev + ch)}
                  className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold text-xs"
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={7}
            data-testid="lingua-essay-input"
            value={essayText}
            onChange={e => setEssayText(e.target.value)}
            placeholder="Кыргыз тилинде эссе жазыңыз (минимум 50–80 сөз)..."
            className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Слов: <b>{wordCount}</b></span>
            <button
              type="button"
              disabled={essayBusy}
              data-testid="lingua-essay-submit"
              onClick={evaluateEssay}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
            >
              <Award size={16} /> {essayBusy ? 'Проверяю…' : 'Оценить эссе'}
            </button>
          </div>

          {essayRes && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3" data-testid="lingua-essay-result">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Итог: {essayRes.total_score} / {essayRes.max_score ?? 25} · Уровень <span className="text-emerald-600 dark:text-emerald-400">{essayRes.cefr_level}</span>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 font-bold">
                  Слов: {essayRes.word_count}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs text-center">
                {[
                  ['Содержание', essayRes.score_content],
                  ['Структура', essayRes.score_structure],
                  ['Лексика', essayRes.score_lexicon],
                  ['Сингармонизм', essayRes.score_harmony],
                  ['Синтаксис', essayRes.score_syntax],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700">
                    <div className="text-base font-extrabold text-indigo-600 dark:text-indigo-400">{val}/5</div>
                    <div className="text-[11px] text-slate-500">{lbl}</div>
                  </div>
                ))}
              </div>
              {(essayRes.feedback || []).length > 0 && (
                <ul className="list-disc pl-5 text-xs space-y-1 text-slate-700 dark:text-slate-300">
                  {essayRes.feedback.map((f: string, i: number) => <li key={i}>{f}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. ДИАЛОГИ И СЛОВАРЬ */}
      {tab === 'dialogue' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h3 className="font-bold text-sm dark:text-white flex items-center gap-2">
              <MessageCircle size={16} className="text-emerald-600" /> Ролевые диалоги
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {scenarios.map(sc => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => startDialogue(sc)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    activeScen?.id === sc.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {sc.title_ky}
                </button>
              ))}
            </div>
            <div className="h-64 overflow-y-auto p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-2 text-xs">
              {chatLog.length === 0 ? (
                <div className="text-slate-400 text-center py-12">Выберите сценарий выше, чтобы начать диалог.</div>
              ) : (
                chatLog.map((m, i) => (
                  <div key={i} className={`p-2.5 rounded-xl max-w-[85%] ${m.role === 'user' ? 'ml-auto bg-emerald-600 text-white' : 'bg-white dark:bg-slate-900 border dark:border-slate-700 dark:text-white'}`}>
                    <div className="font-semibold">{m.ky}</div>
                    {m.ru && <div className="text-[11px] opacity-75 mt-0.5">{m.ru}</div>}
                    {m.score != null && <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">Вежливость: {Math.round(m.score)}%</div>}
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendDialogueReply()}
                placeholder="Ответ на кыргызском (напр.: Саламатсызбы!)..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
              />
              <button
                type="button"
                disabled={chatBusy || !activeScen}
                onClick={sendDialogueReply}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
              >
                <Send size={14} />
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm dark:text-white flex items-center gap-2">
                <Volume2 size={16} className="text-indigo-500" /> Словарь ({vocab.length})
              </h3>
              <div className="relative flex-1 max-w-[200px]">
                <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  value={vocabQ}
                  onChange={e => setVocabQ(e.target.value)}
                  placeholder="Поиск слова..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs dark:text-white"
                />
              </div>
            </div>
            <div className="h-80 overflow-y-auto divide-y dark:divide-slate-800 text-xs">
              {vocab.slice(0, 80).map((w, i) => (
                <div key={i} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">{w.ky}</span>
                  <span className="text-slate-600 dark:text-slate-300 text-right">{w.ru} <span className="text-slate-400">/ {w.en}</span></span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. КЫРГЫЗТЕСТ / IELTS-KY */}
      {tab === 'ielts' && <IeltsSection onMutate={loadProgress} />}
    </div>
  )
}
