import { useEffect, useState } from 'react'
import { Volume2, CheckCircle2, Award, BarChart3, Send, Loader2, Settings } from 'lucide-react'
import client from '../../api/client'
import { toast } from '../../context/UIContext'

type SubTab = 'grammar' | 'listening' | 'reading' | 'writing' | 'speaking' | 'analytics'

export default function IeltsSection({ onMutate }: { onMutate?: () => void }) {
  const [sub, setSub] = useState<SubTab>('grammar')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Datasets
  const [grammar, setGrammar] = useState<any>(null)
  const [listening, setListening] = useState<any>(null)
  const [reading, setReading] = useState<any>(null)
  const [writingPrompts, setWritingPrompts] = useState<any>(null)
  const [speakingSets, setSpeakingSets] = useState<any[]>([])
  const [analytics, setAnalytics] = useState<any>(null)

  // Answers & results
  const [gAns, setGAns] = useState<Record<string, any>>({})
  const [gRes, setGRes] = useState<any>(null)

  const [lAns, setLAns] = useState<Record<string, any>>({})
  const [lRes, setLRes] = useState<any>(null)
  const [showTranscript, setShowTranscript] = useState<Record<string, boolean>>({})

  const [rAns, setRAns] = useState<Record<string, any>>({})
  const [rRes, setRRes] = useState<any>(null)

  const [wTask1Id, setWTask1Id] = useState('w1_data')
  const [wTask1Text, setWTask1Text] = useState('')
  const [wTask2Id, setWTask2Id] = useState('w2_ai_edu')
  const [wTask2Text, setWTask2Text] = useState('')
  const [wRes, setWRes] = useState<any>(null)

  const [spSetIdx, setSpSetIdx] = useState(0)
  const [spAnswers, setSpAnswers] = useState<Record<string, string>>({})
  const [spRes, setSpRes] = useState<any>(null)

  const [targetBand, setTargetBand] = useState('7.0')
  const [studentName, setStudentName] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    const load = async () => {
      try {
        if (sub === 'grammar' && !grammar) {
          const r = await client.get('/lingua/ielts/grammar/')
          if (alive) setGrammar(r.data)
        } else if (sub === 'listening' && !listening) {
          const r = await client.get('/lingua/ielts/listening/')
          if (alive) setListening(r.data)
        } else if (sub === 'reading' && !reading) {
          const r = await client.get('/lingua/ielts/reading/')
          if (alive) setReading(r.data)
        } else if (sub === 'writing' && !writingPrompts) {
          const r = await client.get('/lingua/ielts/writing/prompts/')
          if (alive) {
            setWritingPrompts(r.data)
            if (r.data?.task1?.[0]?.id) setWTask1Id(r.data.task1[0].id)
            if (r.data?.task2?.[0]?.id) setWTask2Id(r.data.task2[0].id)
          }
        } else if (sub === 'speaking' && speakingSets.length === 0) {
          const r = await client.get('/lingua/ielts/speaking/')
          if (alive) setSpeakingSets(Array.isArray(r.data) ? r.data : [])
        } else if (sub === 'analytics') {
          const r = await client.get('/lingua/ielts/analytics/')
          if (alive) {
            setAnalytics(r.data)
            setTargetBand(String(r.data?.target_band ?? 7.0))
            setStudentName(String(r.data?.student_name ?? ''))
          }
        }
      } catch (e: any) {
        if (alive) toast(e?.response?.data?.error || 'Не удалось загрузить секцию Кыргызтест', 'error')
      } finally {
        if (alive) setLoading(false)
      }
    }
    load()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub])

  const speakLines = (lines: any[]) => {
    if (!('speechSynthesis' in window)) {
      toast('Озвучка недоступна в этом браузере — откройте текст диалога', 'info')
      return
    }
    window.speechSynthesis.cancel()
    const fullText = (lines || [])
      .map((ln: any) => (typeof ln === 'string' ? ln : (ln.text_ky || ln.text || '')))
      .join('. ')
    const u = new SpeechSynthesisUtterance(fullText)
    u.lang = 'ky-KG'
    u.rate = 0.92
    window.speechSynthesis.speak(u)
  }

  const submitObjective = async (kind: 'grammar' | 'listening' | 'reading') => {
    setSubmitting(true)
    try {
      const answers = kind === 'grammar' ? gAns : kind === 'listening' ? lAns : rAns
      const r = await client.post(`/lingua/ielts/${kind}/submit/`, { answers, duration_seconds: 120 })
      if (kind === 'grammar') setGRes(r.data)
      else if (kind === 'listening') setLRes(r.data)
      else setRRes(r.data)
      toast(`Проверено! Band: ${r.data?.band ?? r.data?.overall_band ?? '—'}`, 'success')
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
        task1_prompt_id: wTask1Id,
        task1_text: wTask1Text,
        task2_prompt_id: wTask2Id,
        task2_text: wTask2Text,
        duration_seconds: 300,
      })
      setWRes(r.data)
      toast(`Письмо оценено: Band ${r.data?.overall_band ?? r.data?.writing_band ?? '—'}`, 'success')
      onMutate?.()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка оценки письма', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const submitSpeaking = async () => {
    const curSet = speakingSets[spSetIdx]
    if (!curSet) return
    const items: any[] = []
    for (const q of curSet.part1 || []) {
      items.push({ question_id: q.id, part: 1, transcript: spAnswers[q.id] || '', audio_duration_sec: 15, speech_ratio: 0.75, rms_energy: 0.25 })
    }
    if (curSet.part2?.id) {
      items.push({ question_id: curSet.part2.id, part: 2, transcript: spAnswers[curSet.part2.id] || '', audio_duration_sec: 60, speech_ratio: 0.8, rms_energy: 0.25 })
    }
    for (const q of curSet.part3 || []) {
      items.push({ question_id: q.id, part: 3, transcript: spAnswers[q.id] || '', audio_duration_sec: 25, speech_ratio: 0.78, rms_energy: 0.25 })
    }
    setSubmitting(true)
    try {
      const r = await client.post('/lingua/ielts/speaking/submit/', {
        set_id: curSet.id,
        responses: items,
        duration_seconds: 180,
      })
      setSpRes(r.data)
      toast(`Говорение оценено: Band ${r.data?.speaking_band ?? r.data?.overall_band ?? '—'}`, 'success')
      onMutate?.()
    } catch (e: any) {
      toast(e?.response?.data?.error || 'Ошибка оценки говорения', 'error')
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

  const renderObjectiveQuestion = (q: any, ansMap: Record<string, any>, setMap: React.Dispatch<React.SetStateAction<Record<string, any>>>) => {
    const val = ansMap[q.id] ?? ''
    const opts: string[] = q.options || (q.type === 'tfng' ? ['TRUE', 'FALSE', 'NOT GIVEN'] : [])
    return (
      <div key={q.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
        <div className="text-sm font-semibold text-slate-900 dark:text-white">
          <span className="text-indigo-600 dark:text-indigo-400 mr-1.5">{q.number}.</span>
          {q.question_ky || q.prompt_ky}
        </div>
        {q.prompt_ru && <div className="text-xs text-slate-500 dark:text-slate-400">{q.prompt_ru}</div>}
        {opts.length > 0 ? (
          <div className="grid sm:grid-cols-2 gap-1.5 pt-1">
            {opts.map((opt, idx) => {
              const optVal = q.type === 'tfng' ? opt : (typeof opt === 'string' && q.options ? opt : idx)
              const selected = String(val) === String(optVal) || String(val) === String(idx)
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMap(prev => ({ ...prev, [q.id]: q.options && sub === 'grammar' ? idx : optVal }))}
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
            placeholder="Введите ответ..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Подвкладки IELTS-KY */}
      <div className="flex flex-wrap gap-1.5">
        {([
          ['grammar', 'Грамматика'],
          ['listening', 'Аудирование'],
          ['reading', 'Чтение'],
          ['writing', 'Письмо'],
          ['speaking', 'Говорение'],
          ['analytics', 'Аналитика'],
        ] as [SubTab, string][]).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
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
            <span className="font-bold text-indigo-900 dark:text-indigo-200">
              Лексика и грамматика Кыргызтест — {grammar.total_questions} вопросов ({grammar.time_minutes} мин)
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitObjective('grammar')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> Проверить ответы
            </button>
          </div>
          {gRes && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                  Результат: {gRes.correct_count ?? 0} / {gRes.total ?? grammar.total_questions} ({gRes.percentage ?? 0}%)
                </div>
                <div className="text-xs text-emerald-700 dark:text-emerald-300">
                  Band: <b>{gRes.band ?? gRes.overall_band}</b> · CEFR: <b>{gRes.cefr_level}</b>
                </div>
              </div>
              <Award size={28} className="text-emerald-600 dark:text-emerald-400" />
            </div>
          )}
          <div className="space-y-3">
            {(grammar.questions || []).slice(0, 20).map((q: any) => renderObjectiveQuestion(q, gAns, setGAns))}
          </div>
        </div>
      ) : sub === 'listening' && listening ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 rounded-xl p-3 text-xs">
            <span className="font-bold text-sky-900 dark:text-sky-200">
              Аудирование — {listening.total_questions} вопросов ({listening.time_minutes} мин)
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitObjective('listening')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> Проверить
            </button>
          </div>
          {lRes && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-900 dark:text-emerald-200">
              Listening Band: {lRes.band ?? lRes.listening_band ?? lRes.overall_band} · Верно: {lRes.correct_count}/{lRes.total} ({lRes.cefr_level})
            </div>
          )}
          {(listening.sections || []).map((sec: any) => (
            <div key={sec.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm dark:text-white">{sec.title_ky}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{sec.title_ru || sec.context_ru}</p>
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
                      {typeof ln === 'string' ? ln : <><b>{ln.speaker}:</b> {ln.text_ky || ln.text}</>}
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
              Чтение — {reading.total_questions} вопросов ({reading.time_minutes} мин)
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitObjective('reading')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> Проверить
            </button>
          </div>
          {rRes && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-900 dark:text-emerald-200">
              Reading Band: {rRes.band ?? rRes.reading_band ?? rRes.overall_band} · Верно: {rRes.correct_count}/{rRes.total} ({rRes.cefr_level})
            </div>
          )}
          {(reading.passages || []).map((pas: any) => (
            <div key={pas.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div>
                <h4 className="font-bold text-base dark:text-white">{pas.title_ky}</h4>
                {pas.title_ru && <p className="text-xs text-slate-500 dark:text-slate-400">{pas.title_ru}</p>}
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-sm leading-relaxed space-y-2 text-slate-800 dark:text-slate-200 max-h-72 overflow-y-auto">
                {(pas.paragraphs || []).map((par: any, idx: number) => (
                  <p key={idx}>{typeof par === 'string' ? par : (par.text_ky || par.text || '')}</p>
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
              <label className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Task 1</label>
              <select
                value={wTask1Id}
                onChange={e => setWTask1Id(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold dark:text-white"
              >
                {(writingPrompts.task1 || []).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.title_ky}</option>
                ))}
              </select>
              <textarea
                rows={6}
                value={wTask1Text}
                onChange={e => setWTask1Text(e.target.value)}
                placeholder="Напишите описание графика/данных на кыргызском языке..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <label className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Task 2 (Эссе)</label>
              <select
                value={wTask2Id}
                onChange={e => setWTask2Id(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold dark:text-white"
              >
                {(writingPrompts.task2 || []).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.title_ky}</option>
                ))}
              </select>
              <textarea
                rows={6}
                value={wTask2Text}
                onChange={e => setWTask2Text(e.target.value)}
                placeholder="Напишите развёрнутое эссе на кыргызском языке..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={submitWriting}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <Send size={15} /> {submitting ? 'Оцениваю…' : 'Оценить Writing'}
          </button>
          {wRes && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-sm">
              <div className="font-extrabold text-emerald-900 dark:text-emerald-200">
                Writing Band: {wRes.overall_band ?? wRes.writing_band} · CEFR: {wRes.cefr_level}
              </div>
              {wRes.task1 && <div className="text-xs text-slate-700 dark:text-slate-300">Task 1: Band {wRes.task1.band} ({wRes.task1.word_count} сл.)</div>}
              {wRes.task2 && <div className="text-xs text-slate-700 dark:text-slate-300">Task 2: Band {wRes.task2.band} ({wRes.task2.word_count} сл.)</div>}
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
                <option key={s.id} value={idx}>{s.title_ky}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={submitting}
              onClick={submitSpeaking}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send size={14} /> Оценить Speaking
            </button>
          </div>
          {spRes && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-900 dark:text-emerald-200">
              Speaking Band: {spRes.speaking_band ?? spRes.overall_band} · CEFR: {spRes.cefr_level}
            </div>
          )}
          <div className="space-y-3">
            {(speakingSets[spSetIdx]?.part1 || []).map((q: any) => (
              <div key={q.id} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Part 1</div>
                <div className="text-sm font-semibold dark:text-white">{q.question_ky}</div>
                {q.question_ru && <div className="text-xs text-slate-500">{q.question_ru}</div>}
                <textarea
                  rows={2}
                  value={spAnswers[q.id] || ''}
                  onChange={e => setSpAnswers(p => ({ ...p, [q.id]: e.target.value }))}
                  placeholder="Ваш ответ (транскрипт речи на кыргызском)..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
                />
              </div>
            ))}
          </div>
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
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm dark:text-white">
                <BarChart3 size={16} className="text-indigo-500" /> Последние попытки
              </div>
              <div className="divide-y dark:divide-slate-800 text-xs">
                {analytics.recent_attempts.map((a: any) => (
                  <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-semibold dark:text-slate-200 uppercase">{a.mode}</span>
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">
                      Band {a.overall_band} ({a.cefr_level})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
