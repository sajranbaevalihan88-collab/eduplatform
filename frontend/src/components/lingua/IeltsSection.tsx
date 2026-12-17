import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Volume2, CheckCircle2, XCircle, Award, BarChart3, Send,
  Loader2, Settings, Clock, Globe2, Trophy, FileCheck2, Mic, Square, Printer
} from 'lucide-react'
import client from '../../api/client'
import { toast } from '../../context/UIContext'

type ExamLang = 'ky' | 'en'
type SubTab = 'grammar' | 'listening' | 'reading' | 'writing' | 'speaking' | 'mock' | 'analytics'

const CRIT_RU: Record<string, string> = {
  TR: 'Тема (TR)',
  CC: 'Связность (CC)',
  LR: 'Лексика (LR)',
  GRA: 'Грамматика (GRA)',
  FC: 'Беглость (FC)',
  PR: 'Произношение (PR)',
}

function fmtTimer(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function IeltsSection({ onMutate }: { onMutate?: () => void }) {
  const [examLang, setExamLang] = useState<ExamLang>('en')
  const [sub, setSub] = useState<SubTab>('grammar')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)

  // Datasets keyed by language
  const [cache, setCache] = useState<Record<string, any>>({})
  const [analytics, setAnalytics] = useState<any>(null)

  // Answers & results (reset on lang switch)
  const [gAns, setGAns] = useState<Record<string, any>>({})
  const [gRes, setGRes] = useState<any>(null)

  const [lAns, setLAns] = useState<Record<string, any>>({})
  const [lRes, setLRes] = useState<any>(null)
  const [showTranscript, setShowTranscript] = useState<Record<string, boolean>>({})

  const [rAns, setRAns] = useState<Record<string, any>>({})
  const [rRes, setRRes] = useState<any>(null)

  const [wTask1Id, setWTask1Id] = useState('')
  const [wTask1Text, setWTask1Text] = useState('')
  const [wTask2Id, setWTask2Id] = useState('')
  const [wTask2Text, setWTask2Text] = useState('')
  const [wRes, setWRes] = useState<any>(null)

  const [spSetIdx, setSpSetIdx] = useState(0)
  const [spAnswers, setSpAnswers] = useState<Record<string, string>>({})
  const [spDurations, setSpDurations] = useState<Record<string, number>>({})
  const [dictatingId, setDictatingId] = useState<string | null>(null)
  const recRef = useRef<{ rec: any; qid: string; t0: number } | null>(null)
  const [spRes, setSpRes] = useState<any>(null)

  const [mockRes, setMockRes] = useState<any>(null)

  const [targetBand, setTargetBand] = useState('7.0')
  const [studentName, setStudentName] = useState('')
  const [selectedAttempt, setSelectedAttempt] = useState<any>(null)
  const [loadingAttempt, setLoadingAttempt] = useState(false)

  const openAttemptDetail = async (aid: string) => {
    setLoadingAttempt(true)
    try {
      const r = await client.get(`/lingua/ielts/attempts/${aid}/`)
      setSelectedAttempt(r.data)
    } catch {
      toast('Не удалось загрузить детали попытки', 'error')
    } finally {
      setLoadingAttempt(false)
    }
  }

  const grammar = cache[`${examLang}:grammar`] || null
  const listening = cache[`${examLang}:listening`] || null
  const reading = cache[`${examLang}:reading`] || null
  const writingPrompts = cache[`${examLang}:writing`] || null
  const speakingSets: any[] = cache[`${examLang}:speaking`] || []

  // Live exam timer
  useEffect(() => {
    setElapsedSec(0)
    const iv = window.setInterval(() => setElapsedSec(s => s + 1), 1000)
    return () => window.clearInterval(iv)
  }, [sub, examLang])

  const switchLang = (next: ExamLang) => {
    if (next === examLang) return
    setExamLang(next)
    setGAns({}); setGRes(null)
    setLAns({}); setLRes(null)
    setRAns({}); setRRes(null)
    setWTask1Text(''); setWTask2Text(''); setWRes(null)
    setSpSetIdx(0); setSpAnswers({}); setSpRes(null)
    setMockRes(null)
  }

  useEffect(() => {
    let alive = true
    const key = `${examLang}:${sub}`
    const load = async () => {
      if (sub === 'mock') return
      if (sub !== 'analytics' && cache[key]) {
        if (sub === 'writing' && cache[key]) {
          setWTask1Id(prev => prev || cache[key]?.task1?.[0]?.id || '')
          setWTask2Id(prev => prev || cache[key]?.task2?.[0]?.id || '')
        }
        return
      }
      setLoading(true)
      try {
        const params = { lang: examLang }
        if (sub === 'grammar') {
          const r = await client.get('/lingua/ielts/grammar/', { params })
          if (alive) setCache(c => ({ ...c, [key]: r.data }))
        } else if (sub === 'listening') {
          const r = await client.get('/lingua/ielts/listening/', { params })
          if (alive) setCache(c => ({ ...c, [key]: r.data }))
        } else if (sub === 'reading') {
          const r = await client.get('/lingua/ielts/reading/', { params })
          if (alive) setCache(c => ({ ...c, [key]: r.data }))
        } else if (sub === 'writing') {
          const r = await client.get('/lingua/ielts/writing/prompts/', { params })
          if (alive) {
            setCache(c => ({ ...c, [key]: r.data }))
            setWTask1Id(r.data?.task1?.[0]?.id || '')
            setWTask2Id(r.data?.task2?.[0]?.id || '')
          }
        } else if (sub === 'speaking') {
          const r = await client.get('/lingua/ielts/speaking/', { params })
          if (alive) setCache(c => ({ ...c, [key]: Array.isArray(r.data) ? r.data : [] }))
        } else if (sub === 'analytics') {
          const r = await client.get('/lingua/ielts/analytics/')
          if (alive) {
            setAnalytics(r.data)
            setTargetBand(String(r.data?.target_band ?? 7.0))
            setStudentName(String(r.data?.student_name ?? ''))
          }
        }
      } catch (e: any) {
        if (alive) toast(e?.response?.data?.error || 'Не удалось загрузить секцию экзамена', 'error')
      } finally {
        if (alive) setLoading(false)
      }
    }
    load()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub, examLang])

  const speakLines = (lines: any[]) => {
    if (!('speechSynthesis' in window)) {
      toast('Озвучка недоступна в этом браузере — откройте текст аудио', 'info')
      return
    }
    window.speechSynthesis.cancel()
    const fullText = (lines || [])
      .map((ln: any) => (typeof ln === 'string' ? ln : (ln.text || ln.text_ky || '')))
      .join('. ')
    const u = new SpeechSynthesisUtterance(fullText)
    u.lang = examLang === 'en' ? 'en-GB' : 'ky-KG'
    u.rate = 0.94
    window.speechSynthesis.speak(u)
  }

  const submitObjective = async (kind: 'grammar' | 'listening' | 'reading') => {
    setSubmitting(true)
    try {
      const answers = kind === 'grammar' ? gAns : kind === 'listening' ? lAns : rAns
      const r = await client.post(`/lingua/ielts/${kind}/submit/`, {
        lang: examLang,
        answers,
        duration_seconds: elapsedSec,
      })
      if (kind === 'grammar') setGRes(r.data)
      else if (kind === 'listening') setLRes(r.data)
      else setRRes(r.data)
      toast(`Проверено! Band: ${r.data?.band ?? r.data?.overall_band ?? '—'} · ${r.data?.cefr_level ?? ''}`, 'success')
      onMutate?.()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка проверки', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const submitWriting = async () => {
    if (!wTask1Text.trim() && !wTask2Text.trim()) {
      toast('Напишите текст хотя бы для одного задания (Task 1 или Task 2)', 'error')
      return
    }
    setSubmitting(true)
    try {
      const r = await client.post('/lingua/ielts/writing/submit/', {
        lang: examLang,
        task1_prompt_id: wTask1Id || (examLang === 'en' ? 'en_w1_energy' : 'w1_data'),
        task1_text: wTask1Text,
        task2_prompt_id: wTask2Id || (examLang === 'en' ? 'en_w2_ai_edu' : 'w2_ai_edu'),
        task2_text: wTask2Text,
        duration_seconds: elapsedSec,
      })
      setWRes(r.data)
      toast(`Writing Band: ${r.data?.overall_band ?? r.data?.writing_band ?? '—'} (${r.data?.cefr_level ?? ''})`, 'success')
      onMutate?.()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка оценки письма', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const toggleDictation = (qid: string) => {
    if (dictatingId === qid && recRef.current) {
      try { recRef.current.rec.stop() } catch {}
      const sec = Math.max(1, Math.round((performance.now() - recRef.current.t0) / 1000))
      setSpDurations(d => ({ ...d, [qid]: (d[qid] || 0) + sec }))
      recRef.current = null
      setDictatingId(null)
      return
    }
    if (recRef.current) {
      try { recRef.current.rec.stop() } catch {}
      recRef.current = null
      setDictatingId(null)
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      toast('Голосовой ввод не поддерживается этим браузером — введите ответ текстом', 'info')
      return
    }
    try {
      const rec = new SR()
      rec.lang = examLang === 'en' ? 'en-US' : 'ky-KG'
      rec.continuous = true
      rec.interimResults = false
      rec.onresult = (ev: any) => {
        let added = ''
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) added += (ev.results[i][0]?.transcript || '') + ' '
        }
        if (added.trim()) {
          setSpAnswers(p => ({ ...p, [qid]: ((p[qid] || '') + ' ' + added.trim()).trim() }))
        }
      }
      rec.onerror = () => {
        setDictatingId(null)
        recRef.current = null
      }
      rec.onend = () => {
        if (recRef.current?.qid === qid) {
          const sec = Math.max(1, Math.round((performance.now() - recRef.current.t0) / 1000))
          setSpDurations(d => ({ ...d, [qid]: (d[qid] || 0) + sec }))
          recRef.current = null
          setDictatingId(null)
        }
      }
      recRef.current = { rec, qid, t0: performance.now() }
      setDictatingId(qid)
      rec.start()
    } catch {
      toast('Не удалось запустить микрофон — введите ответ текстом', 'info')
      setDictatingId(null)
    }
  }

  useEffect(() => () => { try { recRef.current?.rec?.stop() } catch {} }, [])

  const printCertificate = () => {
    if (!mockRes) return
    const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c])
    const frame = document.createElement('iframe')
    frame.style.display = 'none'
    document.body.appendChild(frame)
    try {
      const doc = frame.contentDocument
      if (!doc) { frame.remove(); return }
      const examTitle = examLang === 'en' ? 'English IELTS Academic — Test Report Form (TRF)' : 'Кыргызтест (IELTS-KY) — Сертификат результата'
      doc.open()
      doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(examTitle)}</title><style>body{font-family:Inter,system-ui,sans-serif;padding:36px;color:#0f172a}.card{border:3px solid #4f46e5;border-radius:18px;padding:28px;max-width:720px;margin:0 auto}.band{font-size:36px;font-weight:800;color:#4f46e5;margin:10px 0}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:18px}.box{border:1px solid #cbd5e1;border-radius:10px;padding:12px;text-align:center}.meta{color:#475569;font-size:13px;margin-top:18px}</style></head><body><div class="card"><div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#059669;font-weight:700">EduPlatform · BilimLingua</div><h1 style="margin:6px 0 4px">${esc(examTitle)}</h1><div class="band">Итоговый Band: ${esc(mockRes.overall_band)} · ${esc(mockRes.cefr_level)}</div><div class="grid"><div class="box"><div>Аудирование</div><b>${esc(mockRes.listening_band ?? '—')}</b></div><div class="box"><div>Чтение</div><b>${esc(mockRes.reading_band ?? '—')}</b></div><div class="box"><div>Письмо</div><b>${esc(mockRes.writing_band ?? '—')}</b></div><div class="box"><div>Говорение</div><b>${esc(mockRes.speaking_band ?? '—')}</b></div></div><div class="meta">Дата: ${new Date().toLocaleDateString('ru-RU')} · ID попытки: ${esc(mockRes.attempt_id || '—')}</div></div></body></html>`)
      doc.close()
      setTimeout(() => {
        try { frame.contentWindow?.focus(); frame.contentWindow?.print() } catch {}
        setTimeout(() => frame.remove(), 2000)
      }, 200)
    } catch {
      frame.remove()
    }
  }

  const buildSpeakingPayload = () => {
    const curSet = speakingSets[spSetIdx]
    if (!curSet) return { set_id: examLang === 'en' ? 'en_sp1' : 'sp_set1', responses: [] }
    const items: any[] = []
    for (const q of curSet.part1 || []) {
      items.push({ question_id: q.id, part: 1, transcript: spAnswers[q.id] || '', audio_duration_sec: spDurations[q.id] || 18, speech_ratio: 0.78, rms_energy: 0.25 })
    }
    if (curSet.part2?.id) {
      items.push({ question_id: curSet.part2.id, part: 2, transcript: spAnswers[curSet.part2.id] || '', audio_duration_sec: spDurations[curSet.part2.id] || 90, speech_ratio: 0.82, rms_energy: 0.25 })
    }
    for (const q of curSet.part3 || []) {
      items.push({ question_id: q.id, part: 3, transcript: spAnswers[q.id] || '', audio_duration_sec: spDurations[q.id] || 30, speech_ratio: 0.8, rms_energy: 0.25 })
    }
    return { set_id: curSet.id, responses: items }
  }

  const submitSpeaking = async () => {
    const payload = buildSpeakingPayload()
    setSubmitting(true)
    try {
      const r = await client.post('/lingua/ielts/speaking/submit/', {
        lang: examLang,
        ...payload,
        duration_seconds: elapsedSec,
      })
      setSpRes(r.data)
      toast(`Speaking Band: ${r.data?.speaking_band ?? r.data?.overall_band ?? '—'}`, 'success')
      onMutate?.()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка оценки говорения', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const submitFullMock = async () => {
    const spPayload = buildSpeakingPayload()
    setSubmitting(true)
    try {
      const r = await client.post('/lingua/ielts/mock/submit/', {
        lang: examLang,
        grammar_answers: gAns,
        listening_answers: lAns,
        reading_answers: rAns,
        writing_task1_prompt_id: wTask1Id || (examLang === 'en' ? 'en_w1_energy' : 'w1_data'),
        writing_task1_text: wTask1Text,
        writing_task2_prompt_id: wTask2Id || (examLang === 'en' ? 'en_w2_ai_edu' : 'w2_ai_edu'),
        writing_task2_text: wTask2Text,
        speaking_set_id: spPayload.set_id,
        speaking_responses: spPayload.responses,
        duration_seconds: elapsedSec,
      })
      setMockRes(r.data)
      toast(`Итоговый экзамен: Band ${r.data?.overall_band} (${r.data?.cefr_level})`, 'success')
      onMutate?.()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка сдачи пробного экзамена', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const saveSettings = async () => {
    const tb = parseFloat(targetBand)
    if (!Number.isFinite(tb) || tb < 1 || tb > 9) {
      toast('Целевой Band должен быть от 1.0 до 9.0', 'error')
      return
    }
    setSubmitting(true)
    try {
      await client.put('/lingua/ielts/settings/', { student_name: studentName, target_band: tb })
      const r = await client.get('/lingua/ielts/analytics/')
      setAnalytics(r.data)
      toast('Цель сохранена', 'success')
      onMutate?.()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка сохранения цели', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const w1Words = useMemo(() => (wTask1Text.trim() ? wTask1Text.trim().split(/\s+/).length : 0), [wTask1Text])
  const w2Words = useMemo(() => (wTask2Text.trim() ? wTask2Text.trim().split(/\s+/).length : 0), [wTask2Text])
  const curW1Prompt = (writingPrompts?.task1 || []).find((p: any) => p.id === wTask1Id) || writingPrompts?.task1?.[0]
  const curW2Prompt = (writingPrompts?.task2 || []).find((p: any) => p.id === wTask2Id) || writingPrompts?.task2?.[0]

  const renderReviewList = (review: any[]) => {
    if (!Array.isArray(review) || review.length === 0) return null
    return (
      <details className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4" open>
        <summary className="cursor-pointer font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <FileCheck2 size={16} className="text-indigo-500" /> Разбор ответов ({review.filter(x => x.is_correct).length}/{review.length} верно)
        </summary>
        <div className="mt-3 space-y-2 max-h-96 overflow-y-auto pr-1">
          {review.map((item: any, idx: number) => (
            <div
              key={item.id || idx}
              className={`p-3 rounded-xl border text-xs space-y-1 ${
                item.is_correct
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {item.number ? `${item.number}. ` : ''}{item.question || item.prompt || item.id}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {item.level && <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 font-bold text-[10px]">{item.level}</span>}
                  {item.is_correct
                    ? <CheckCircle2 size={15} className="text-emerald-600" />
                    : <XCircle size={15} className="text-rose-600" />}
                </div>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                Ваш ответ: <b>{item.selected || '—'}</b> · Верно: <b className="text-emerald-700 dark:text-emerald-400">{item.correct_answer}</b>
              </div>
              {item.explanation && <div className="text-slate-500 dark:text-slate-400">{item.explanation}</div>}
            </div>
          ))}
        </div>
      </details>
    )
  }

  const renderObjectiveQuestion = (
    q: any,
    ansMap: Record<string, any>,
    setMap: React.Dispatch<React.SetStateAction<Record<string, any>>>,
    isGrammar = false,
  ) => {
    const val = ansMap[q.id] ?? ''
    const opts: string[] = q.options || (q.type === 'tfng' ? ['TRUE', 'FALSE', 'NOT GIVEN'] : [])
    return (
      <div key={q.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            <span className="text-indigo-600 dark:text-indigo-400 mr-1.5">{q.number}.</span>
            {q.question || q.question_ky || q.prompt || q.prompt_ky}
          </div>
          {q.level && (
            <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-extrabold shrink-0">
              {q.level}
            </span>
          )}
        </div>
        {q.prompt_ru && <div className="text-xs text-slate-500 dark:text-slate-400">{q.prompt_ru}</div>}
        {opts.length > 0 ? (
          <div className="grid sm:grid-cols-2 gap-1.5 pt-1">
            {opts.map((opt, idx) => {
              const storeVal = isGrammar ? idx : opt
              const selected = val !== '' && String(val) === String(storeVal)
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMap(prev => ({ ...prev, [q.id]: storeVal }))}
                  className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition ${
                    selected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {opt}
                </button>
              )
            })}
          </div>
        ) : (
          <input
            value={val}
            onChange={e => setMap(prev => ({ ...prev, [q.id]: e.target.value }))}
            placeholder={examLang === 'en' ? 'Type your answer...' : 'Введите ответ...'}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          />
        )}
      </div>
    )
  }

  const gAnswered = Object.keys(gAns).length
  const lAnswered = Object.values(lAns).filter(v => String(v ?? '').trim() !== '').length
  const rAnswered = Object.values(rAns).filter(v => String(v ?? '').trim() !== '').length

  return (
    <div className="space-y-4">
      {/* Переключатель языка экзамена + таймер */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Globe2 size={16} className="text-indigo-500 mr-1" />
          <button
            type="button"
            data-testid="ielts-lang-en"
            onClick={() => switchLang('en')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition ${
              examLang === 'en'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            🇬🇧 English IELTS Academic (A1–C2)
          </button>
          <button
            type="button"
            data-testid="ielts-lang-ky"
            onClick={() => switchLang('ky')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition ${
              examLang === 'ky'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            🇰🇬 Кыргызтест (IELTS-KY)
          </button>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-mono font-bold text-slate-700 dark:text-slate-200">
          <Clock size={14} className="text-indigo-500" /> {fmtTimer(elapsedSec)}
        </div>
      </div>

      {/* Подвкладки секций */}
      <div className="flex flex-wrap gap-1.5">
        {([
          ['grammar', examLang === 'en' ? 'Тест уровня (A1–C2)' : 'Грамматика'],
          ['listening', 'Аудирование'],
          ['reading', 'Чтение'],
          ['writing', 'Письмо'],
          ['speaking', 'Говорение'],
          ['mock', 'Полный экзамен'],
          ['analytics', 'Аналитика'],
        ] as [SubTab, string][]).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            data-testid={`ielts-sub-${id}`}
            onClick={() => setSub(id)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
              sub === id
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 size={18} className="animate-spin" /> Загрузка секции…
        </div>
      ) : sub === 'grammar' && grammar ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 text-xs">
            <div className="font-bold text-indigo-900 dark:text-indigo-200">
              {examLang === 'en' ? 'English CEFR Placement (A1 → C2)' : 'Лексика и грамматика Кыргызтест'} — отвечено {gAnswered} / {grammar.total_questions} ({grammar.time_minutes} мин)
            </div>
            <button
              type="button"
              disabled={submitting}
              data-testid="ielts-grammar-submit"
              onClick={() => submitObjective('grammar')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> Проверить уровень
            </button>
          </div>

          {gRes && (
            <div className="space-y-3" data-testid="ielts-grammar-result">
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-base font-extrabold text-emerald-900 dark:text-emerald-200">
                    Уровень: {gRes.cefr_level} · Band {gRes.band ?? gRes.overall_band}
                  </div>
                  <div className="text-xs text-emerald-700 dark:text-emerald-300">
                    Верно: {gRes.correct_count ?? 0} / {gRes.total ?? grammar.total_questions} ({gRes.percentage ?? 0}%)
                  </div>
                </div>
                <Award size={30} className="text-emerald-600 dark:text-emerald-400" />
              </div>

              {gRes.level_breakdown && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {Object.entries(gRes.level_breakdown).map(([lvl, rec]: [string, any]) => (
                    <div key={lvl} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                      <div className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">{lvl}</div>
                      <div className="text-sm font-extrabold dark:text-white">{rec.pct}%</div>
                      <div className="text-[10px] text-slate-500">{rec.correct}/{rec.total}</div>
                    </div>
                  ))}
                </div>
              )}
              {renderReviewList(gRes.review || gRes.reviews)}
            </div>
          )}

          <div className="space-y-3">
            {(grammar.questions || []).map((q: any) => renderObjectiveQuestion(q, gAns, setGAns, true))}
          </div>
        </div>
      ) : sub === 'listening' && listening ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 rounded-xl p-3 text-xs">
            <span className="font-bold text-sky-900 dark:text-sky-200">
              Аудирование — отвечено {lAnswered} / {listening.total_questions} ({listening.time_minutes} мин)
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitObjective('listening')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> Проверить аудирование
            </button>
          </div>
          {lRes && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Аудирование — Band: {lRes.band ?? lRes.listening_band ?? lRes.overall_band} · Верно: {lRes.correct_count}/{lRes.total} ({lRes.cefr_level})
              </div>
              {renderReviewList(lRes.review || lRes.reviews)}
            </div>
          )}
          {(listening.sections || []).map((sec: any) => (
            <div key={sec.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm dark:text-white">{sec.title || sec.title_ky}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{sec.context || sec.title_ru || sec.context_ru}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => speakLines(sec.audio_lines || [])}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Volume2 size={14} /> Слушать
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTranscript(p => ({ ...p, [sec.id]: !p[sec.id] }))}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                  >
                    {showTranscript[sec.id] ? 'Скрыть текст' : 'Текст аудио'}
                  </button>
                </div>
              </div>
              {showTranscript[sec.id] && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs space-y-1 text-slate-700 dark:text-slate-300">
                  {(sec.audio_lines || []).map((ln: any, i: number) => (
                    <div key={i}>
                      {typeof ln === 'string' ? ln : <><b>{ln.speaker}:</b> {ln.text || ln.text_ky}</>}
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-2.5">
                {(sec.questions || []).map((q: any) => renderObjectiveQuestion(q, lAns, setLAns))}
              </div>
            </div>
          ))}
        </div>
      ) : sub === 'reading' && reading ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800 rounded-xl p-3 text-xs">
            <span className="font-bold text-violet-900 dark:text-violet-200">
              Чтение — отвечено {rAnswered} / {reading.total_questions} ({reading.time_minutes} мин)
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitObjective('reading')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> Проверить чтение
            </button>
          </div>
          {rRes && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Чтение — Band: {rRes.band ?? rRes.reading_band ?? rRes.overall_band} · Верно: {rRes.correct_count}/{rRes.total} ({rRes.cefr_level})
              </div>
              {renderReviewList(rRes.review || rRes.reviews)}
            </div>
          )}
          {(reading.passages || []).map((pas: any) => (
            <div key={pas.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div>
                <h4 className="font-bold text-base dark:text-white">{pas.title || pas.title_ky}</h4>
                {(pas.category || pas.title_ru) && <p className="text-xs text-slate-500 dark:text-slate-400">{pas.category || pas.title_ru}</p>}
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-sm leading-relaxed space-y-2 text-slate-800 dark:text-slate-200 max-h-72 overflow-y-auto">
                {(pas.paragraphs || []).map((par: any, idx: number) => (
                  <p key={idx}>{typeof par === 'string' ? par : (par.text || par.text_ky || '')}</p>
                ))}
              </div>
              <div className="space-y-2.5">
                {(pas.questions || []).map((q: any) => renderObjectiveQuestion(q, rAns, setRAns))}
              </div>
            </div>
          ))}
        </div>
      ) : sub === 'writing' && writingPrompts ? (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Задание 1 — Описание данных (мин. 150 слов)</label>
                <span className={`text-xs font-bold ${w1Words >= 150 ? 'text-emerald-600' : 'text-amber-600'}`}>{w1Words} / 150</span>
              </div>
              <select
                value={wTask1Id}
                onChange={e => setWTask1Id(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold dark:text-white"
              >
                {(writingPrompts.task1 || []).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.title || p.title_ky}</option>
                ))}
              </select>
              {curW1Prompt && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                  <div>{curW1Prompt.prompt || curW1Prompt.prompt_ky}</div>
                  {curW1Prompt.data_summary && <pre className="whitespace-pre-wrap font-mono text-[11px] text-indigo-700 dark:text-indigo-300">{curW1Prompt.data_summary}</pre>}
                </div>
              )}
              <textarea
                rows={7}
                value={wTask1Text}
                onChange={e => setWTask1Text(e.target.value)}
                placeholder={examLang === 'en' ? 'Summarise the main features and comparisons (150+ words)...' : 'Напишите описание данных на кыргызском языке...'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Задание 2 — Эссе (мин. 250 слов)</label>
                <span className={`text-xs font-bold ${w2Words >= 250 ? 'text-emerald-600' : 'text-amber-600'}`}>{w2Words} / 250</span>
              </div>
              <select
                value={wTask2Id}
                onChange={e => setWTask2Id(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold dark:text-white"
              >
                {(writingPrompts.task2 || []).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.title || p.title_ky}</option>
                ))}
              </select>
              {curW2Prompt && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-300">
                  {curW2Prompt.prompt || curW2Prompt.prompt_ky}
                </div>
              )}
              <textarea
                rows={7}
                data-testid="ielts-writing-task2"
                value={wTask2Text}
                onChange={e => setWTask2Text(e.target.value)}
                placeholder={examLang === 'en' ? 'Write a structured academic essay (250+ words)...' : 'Напишите развёрнутое эссе на кыргызском языке...'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            data-testid="ielts-writing-submit"
            onClick={submitWriting}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <Send size={15} /> {submitting ? 'Оцениваю…' : 'Оценить письмо (Тема / Связность / Лексика / Грамматика)'}
          </button>

          {wRes && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3 text-sm" data-testid="ielts-writing-result">
              <div className="font-extrabold text-emerald-900 dark:text-emerald-200">
                Письмо — Band: {wRes.overall_band ?? wRes.writing_band} · Уровень: {wRes.cefr_level}
              </div>
              <div className="grid md:grid-cols-2 gap-3 text-xs">
                {[
                  ['Задание 1', wRes.task1],
                  ['Задание 2', wRes.task2],
                ].map(([lbl, item]: any) => item && (
                  <div key={lbl} className="p-3 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700 space-y-1.5">
                    <div className="font-bold dark:text-white">{lbl}: Band {item.band} ({item.word_count} слов)</div>
                    {item.criteria && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-center">
                        {Object.entries(item.criteria).map(([ck, cv]: [string, any]) => (
                          <div key={ck} className="p-1.5 rounded bg-slate-50 dark:bg-slate-800">
                            <div className="font-extrabold text-indigo-600 dark:text-indigo-400">{cv}</div>
                            <div className="text-[10px] text-slate-500">{CRIT_RU[ck] || ck}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(item.feedback) && item.feedback.map((f: string, i: number) => (
                      <div key={i} className="text-slate-600 dark:text-slate-300">• {f}</div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : sub === 'speaking' && speakingSets.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={spSetIdx}
              onChange={e => setSpSetIdx(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
            >
              {speakingSets.map((s, idx) => (
                <option key={s.id} value={idx}>{s.title || s.title_ky}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={submitting}
              onClick={submitSpeaking}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send size={14} /> Оценить говорение
            </button>
          </div>

          {spRes && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2 text-sm">
              <div className="font-extrabold text-emerald-900 dark:text-emerald-200">
                Говорение — Band: {spRes.speaking_band ?? spRes.overall_band} · Уровень: {spRes.cefr_level}
              </div>
              {spRes.criteria && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                  {Object.entries(spRes.criteria).map(([ck, cv]: [string, any]) => (
                    <div key={ck} className="p-2 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700">
                      <div className="font-extrabold text-indigo-600 dark:text-indigo-400">{cv}</div>
                      <div className="text-[10px] text-slate-500">{CRIT_RU[ck] || ck}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Часть 1 */}
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Часть 1 — Интервью</div>
            {(speakingSets[spSetIdx]?.part1 || []).map((q: any) => (
              <div key={q.id} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-sm font-semibold dark:text-white">{q.question || q.question_ky}</div>
                  <button
                    type="button"
                    onClick={() => toggleDictation(q.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 ${
                      dictatingId === q.id ? 'bg-rose-600 text-white animate-pulse' : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    }`}
                  >
                    {dictatingId === q.id ? <><Square size={12} /> Стоп</> : <><Mic size={12} /> Надиктовать</>}
                  </button>
                </div>
                {q.question_ru && <div className="text-xs text-slate-500">{q.question_ru}</div>}
                <textarea
                  rows={2}
                  value={spAnswers[q.id] || ''}
                  onChange={e => setSpAnswers(p => ({ ...p, [q.id]: e.target.value }))}
                  placeholder={examLang === 'en' ? 'Надиктуйте или введите ответ на английском...' : 'Надиктуйте или введите ответ на кыргызском...'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
              </div>
            ))}
          </div>

          {/* Часть 2 Карточка */}
          {speakingSets[spSetIdx]?.part2 && (
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">Часть 2 — Монолог по карточке (1–2 мин)</div>
                <button
                  type="button"
                  onClick={() => toggleDictation(speakingSets[spSetIdx].part2.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                    dictatingId === speakingSets[spSetIdx].part2.id ? 'bg-rose-600 text-white animate-pulse' : 'bg-amber-600 text-white'
                  }`}
                >
                  {dictatingId === speakingSets[spSetIdx].part2.id ? <><Square size={12} /> Стоп</> : <><Mic size={12} /> Надиктовать монолог</>}
                </button>
              </div>
              <div className="text-sm font-bold dark:text-white">
                {speakingSets[spSetIdx].part2.title || speakingSets[spSetIdx].part2.topic_ky || speakingSets[spSetIdx].part2.question_ky}
              </div>
              {Array.isArray(speakingSets[spSetIdx].part2.bullets) && (
                <ul className="list-disc pl-5 text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                  {speakingSets[spSetIdx].part2.bullets.map((b: string, i: number) => <li key={i}>{b}</li>)}
                </ul>
              )}
              <textarea
                rows={4}
                value={spAnswers[speakingSets[spSetIdx].part2.id] || ''}
                onChange={e => setSpAnswers(p => ({ ...p, [speakingSets[spSetIdx].part2.id]: e.target.value }))}
                placeholder={examLang === 'en' ? 'Раскройте все пункты карточки (1–2 минуты речи)...' : 'Развёрнутый монолог (1–2 минуты)...'}
                className="w-full px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-700 bg-white dark:bg-slate-900 text-sm dark:text-white"
              />
            </div>
          )}

          {/* Часть 3 */}
          {(speakingSets[spSetIdx]?.part3 || []).length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">Часть 3 — Обсуждение</div>
              {speakingSets[spSetIdx].part3.map((q: any) => (
                <div key={q.id} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="text-sm font-semibold dark:text-white">{q.question || q.question_ky}</div>
                    <button
                      type="button"
                      onClick={() => toggleDictation(q.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 ${
                        dictatingId === q.id ? 'bg-rose-600 text-white animate-pulse' : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                      }`}
                    >
                      {dictatingId === q.id ? <><Square size={12} /> Стоп</> : <><Mic size={12} /> Надиктовать</>}
                    </button>
                  </div>
                  {q.question_ru && <div className="text-xs text-slate-500">{q.question_ru}</div>}
                  <textarea
                    rows={2}
                    value={spAnswers[q.id] || ''}
                    onChange={e => setSpAnswers(p => ({ ...p, [q.id]: e.target.value }))}
                    placeholder={examLang === 'en' ? 'Аргументированный ответ на английском...' : 'Аргументированный ответ...'}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : sub === 'mock' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold dark:text-white flex items-center gap-2">
                <Trophy size={20} className="text-amber-500" />
                {examLang === 'en' ? 'Full English IELTS Academic Mock Exam' : 'Полный пробный экзамен Кыргызтест (IELTS-KY)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Заполните ответы во вкладках Listening, Reading, Writing и Speaking, затем нажмите кнопку ниже — система рассчитает официальный Overall Band `(L + R + W + S) / 4` и ваш уровень CEFR.
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              data-testid="ielts-mock-submit"
              onClick={submitFullMock}
              className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold flex items-center gap-2 disabled:opacity-50"
            >
              <Trophy size={16} /> {submitting ? 'Считаю Band…' : 'Сдать полный экзамен'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <div className="text-slate-500">Аудирование</div>
              <div className="font-bold dark:text-white mt-0.5">{lAnswered} ответов</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <div className="text-slate-500">Чтение</div>
              <div className="font-bold dark:text-white mt-0.5">{rAnswered} ответов</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <div className="text-slate-500">Письмо</div>
              <div className="font-bold dark:text-white mt-0.5">{w1Words + w2Words} слов</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <div className="text-slate-500">Говорение</div>
              <div className="font-bold dark:text-white mt-0.5">{Object.values(spAnswers).filter(Boolean).length} ответов</div>
            </div>
          </div>

          {mockRes && (
            <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-600 to-emerald-600 text-white space-y-3" data-testid="ielts-mock-result">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs uppercase tracking-wider opacity-85">Сертификат результата (TRF)</div>
                  <div className="text-2xl font-extrabold">Итоговый Band: {mockRes.overall_band} · {mockRes.cefr_level}</div>
                </div>
                <button
                  type="button"
                  onClick={printCertificate}
                  data-testid="ielts-print-trf"
                  className="px-3.5 py-2 rounded-xl bg-white text-indigo-700 text-xs font-extrabold flex items-center gap-1.5 shadow-sm hover:bg-indigo-50"
                >
                  <Printer size={14} /> Распечатать сертификат
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2.5 rounded-xl bg-white/15"><div>Аудирование</div><div className="text-lg font-extrabold">{mockRes.listening_band ?? '—'}</div></div>
                <div className="p-2.5 rounded-xl bg-white/15"><div>Чтение</div><div className="text-lg font-extrabold">{mockRes.reading_band ?? '—'}</div></div>
                <div className="p-2.5 rounded-xl bg-white/15"><div>Письмо</div><div className="text-lg font-extrabold">{mockRes.writing_band ?? '—'}</div></div>
                <div className="p-2.5 rounded-xl bg-white/15"><div>Говорение</div><div className="text-lg font-extrabold">{mockRes.speaking_band ?? '—'}</div></div>
              </div>
            </div>
          )}
        </div>
      ) : sub === 'analytics' && analytics ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
              <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">{analytics.total_attempts}</div>
              <div className="text-xs text-slate-500">Попыток</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{analytics.best_band ?? '—'}</div>
              <div className="text-xs text-slate-500">Лучший Band</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
              <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">{analytics.average_overall ?? '—'}</div>
              <div className="text-xs text-slate-500">Средний Band</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
              <div className="text-2xl font-extrabold text-violet-600 dark:text-violet-400">{analytics.target_band}</div>
              <div className="text-xs text-slate-500">Цель (Band)</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm dark:text-white">
              <Settings size={16} className="text-indigo-500" /> Настройка целевого балла
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={studentName}
                onChange={e => setStudentName(e.target.value)}
                placeholder="Имя кандидата"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
              <input
                type="number"
                step="0.5"
                min="1"
                max="9"
                value={targetBand}
                onChange={e => setTargetBand(e.target.value)}
                className="w-24 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold dark:text-white"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={saveSettings}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50"
              >
                Сохранить
              </button>
            </div>
          </div>

          {(analytics.recent_attempts || []).length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm dark:text-white">
                  <BarChart3 size={16} className="text-indigo-500" /> Последние попытки
                </div>
                <span className="text-[11px] text-slate-400">Нажмите для разбора</span>
              </div>
              <div className="divide-y dark:divide-slate-800 text-xs">
                {analytics.recent_attempts.map((a: any) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openAttemptDetail(a.id)}
                    className={`w-full py-2 px-2 rounded-lg flex items-center justify-between gap-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/70 ${selectedAttempt?.id === a.id ? 'bg-indigo-50/70 dark:bg-indigo-950/40' : ''}`}
                  >
                    <span className="font-semibold dark:text-slate-200 uppercase">{a.mode}</span>
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">
                      Band {a.overall_band} ({a.cefr_level})
                    </span>
                  </button>
                ))}
              </div>
              {loadingAttempt && <div className="text-xs text-slate-400 py-2">Загрузка разбора…</div>}
              {selectedAttempt && !loadingAttempt && (
                <div className="mt-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold dark:text-white uppercase">Попытка {selectedAttempt.mode} · Band {selectedAttempt.overall_band}</span>
                    <button type="button" onClick={() => setSelectedAttempt(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white font-bold">✕</button>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Уровень: <b>{selectedAttempt.cefr_level}</b> · Время: {fmtTimer(selectedAttempt.duration_seconds || 0)}
                  </div>
                  {renderReviewList(selectedAttempt.details?.review || selectedAttempt.details?.reviews)}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
