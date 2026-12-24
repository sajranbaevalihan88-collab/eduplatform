import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Volume2, RotateCcw, SkipForward } from 'lucide-react'
import client from '../../api/client'

interface WordDiffItem {
  word: string
  ok: boolean
}

interface Props {
  targetText: string
  lang: 'en' | 'ky'
  disabled?: boolean
  onSpeakSample: (text: string, rate?: number) => void
  onResult: (ans: { passed: boolean; skipped?: boolean; transcript?: string; accuracy?: number }) => void
}

export function SpeakingChallenge({ targetText, lang, disabled, onSpeakSample, onResult }: Props) {
  const [recording, setRecording] = useState(false)
  const [checking, setChecking] = useState(false)
  const [volume, setVolume] = useState(0)
  const [err, setErr] = useState('')
  const [evalRes, setEvalRes] = useState<{
    transcript: string
    accuracy: number
    passed: boolean
    word_diff: WordDiffItem[]
    engine?: string
  } | null>(null)

  const mediaRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)

  const cleanupAudio = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    setVolume(0)
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }

  useEffect(() => {
    setEvalRes(null)
    setErr('')
    return () => cleanupAudio()
  }, [targetText])

  const startRecording = async () => {
    setErr('')
    setEvalRes(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      try {
        const ctx = new AudioContext()
        audioCtxRef.current = ctx
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        src.connect(analyser)
        const data = new Uint8Array(analyser.frequencyBinCount)
        const tick = () => {
          analyser.getByteFrequencyData(data)
          const avg = data.reduce((a, b) => a + b, 0) / data.length
          setVolume(Math.min(100, Math.round(avg * 1.6)))
          rafRef.current = requestAnimationFrame(tick)
        }
        tick()
      } catch {}

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''
      const mr = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream)
      chunksRef.current = []
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      mr.onstop = async () => {
        cleanupAudio()
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
        if (blob.size < 400) {
          setErr('Запись слишком короткая — нажмите запись, проговорите фразу и только потом остановите.')
          return
        }
        setChecking(true)
        try {
          const fd = new FormData()
          fd.append('audio', blob, 'speech.webm')
          fd.append('target_text', targetText)
          fd.append('lang', lang)
          const r = await client.post('/duo/asr/', fd)
          setEvalRes(r.data)
          onResult({
            passed: !!r.data.passed,
            transcript: r.data.transcript,
            accuracy: r.data.accuracy,
          })
        } catch (e: any) {
          setErr(e?.response?.data?.error || 'Не удалось распознать речь')
        } finally {
          setChecking(false)
        }
      }
      mediaRef.current = mr
      mr.start(250)
      setRecording(true)
    } catch {
      setErr('Нет доступа к микрофону. Разрешите микрофон в браузере или нажмите «Не могу говорить сейчас».')
    }
  }

  const stopRecording = () => {
    setRecording(false)
    setTimeout(() => {
      if (mediaRef.current && mediaRef.current.state !== 'inactive') {
        mediaRef.current.stop()
      }
    }, 350)
  }

  return (
    <div data-testid="speaking-challenge" className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] sm:text-xs font-extrabold uppercase text-indigo-700 dark:text-indigo-300">
            🎙 Произнесите фразу ({lang === 'ky' ? 'Кыргызча' : 'English'})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="speaking-listen-btn"
              onClick={() => onSpeakSample(targetText, 1)}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 hover:border-indigo-400 text-indigo-700 dark:text-indigo-200 text-xs font-bold inline-flex items-center gap-1"
            >
              <Volume2 size={14} /> Эталон
            </button>
            <button
              type="button"
              onClick={() => onSpeakSample(targetText, 0.8)}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200 text-xs font-bold"
              title="Медленно (0.8x)"
            >
              🐢 0.8x
            </button>
          </div>
        </div>

        <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white break-words">{targetText}</div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 pt-1">
          {!recording ? (
            <button
              type="button"
              data-testid="mic-record-btn"
              disabled={disabled || checking}
              onClick={startRecording}
              className="w-full sm:w-auto px-5 py-3.5 sm:py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <Mic size={16} /> {checking ? 'Распознаём речь (Whisper)…' : evalRes ? 'Сказать ещё раз' : 'Нажать и говорить'}
            </button>
          ) : (
            <button
              type="button"
              data-testid="mic-stop-btn"
              onClick={stopRecording}
              className="w-full sm:w-auto px-5 py-3.5 sm:py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 animate-pulse"
            >
              <MicOff size={16} /> Остановить и проверить
            </button>
          )}

          {recording && (
            <div className="flex items-center gap-2 flex-1 min-w-[120px]">
              <div className="flex-1 h-2.5 rounded-full bg-indigo-200 dark:bg-indigo-900 overflow-hidden">
                <div className="h-full bg-indigo-600 transition-all duration-75" style={{ width: `${Math.max(8, volume)}%` }} />
              </div>
              <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">Запись…</span>
            </div>
          )}

          {!disabled && !evalRes?.passed && (
            <button
              type="button"
              data-testid="skip-speaking-btn"
              onClick={() => onResult({ passed: true, skipped: true, transcript: '(пропущено)' })}
              className="sm:ml-auto text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white inline-flex items-center gap-1"
            >
              <SkipForward size={13} /> Не могу говорить сейчас
            </button>
          )}
        </div>
      </div>

      {err && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold">
          {err}
        </div>
      )}

      {evalRes && (
        <div
          data-testid="speaking-result"
          className={`p-4 rounded-2xl border-2 space-y-2.5 ${
            evalRes.passed
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-sm font-extrabold">
            <span>
              {evalRes.passed
                ? `✅ Отлично! Совпадение: ${evalRes.accuracy}% — нажмите «Проверить» ниже`
                : `⚠️ Совпадение: ${evalRes.accuracy}% (нужно ≥ 72% — попробуйте ещё раз)`}
            </span>
            {!evalRes.passed && (
              <button
                type="button"
                onClick={startRecording}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <RotateCcw size={12} /> Повтор
              </button>
            )}
          </div>
          <div className="text-xs">
            <span className="font-bold opacity-75">Микрофон услышал:</span>{' '}
            <span className="font-semibold">«{evalRes.transcript || 'тишина'}»</span>
          </div>
          {evalRes.word_diff && evalRes.word_diff.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {evalRes.word_diff.map((w, i) => (
                <span
                  key={i}
                  className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${
                    w.ok
                      ? 'bg-emerald-100 dark:bg-emerald-900/50 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                      : 'bg-rose-100 dark:bg-rose-900/50 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
                  }`}
                >
                  {w.word}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
