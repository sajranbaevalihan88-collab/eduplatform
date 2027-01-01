import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Mic, MicOff, Trash2, Volume2 } from 'lucide-react'
import client, { API_BASE } from '../../api/client'
import { useLang, type Lang } from '../../context/LangContext'

interface StudioPhrase {
  text: string
  translation: string
  stage: string
  hash: string
  has_native: boolean
}

const TR: Record<Lang, {
  accessErr: string
  saveErr: string
  micErr: string
  toCourses: string
  recordedStats: (rec: number, total: number) => string
  heading: string
  desc: string
  listen: string
  saving: string
  reRecord: string
  record: string
  stop: string
  revertTitle: string
}> = {
  ru: {
    accessErr: 'Доступно только учителям и администраторам',
    saveErr: 'Ошибка сохранения записи',
    micErr: 'Нет доступа к микрофону в браузере',
    toCourses: 'К курсам',
    recordedStats: (rec, total) => `Озвучено носителем: ${rec} / ${total}`,
    heading: '🎙 Студия живой кыргызской озвучки',
    desc: 'Нажмите «Записать» напротив любой фразы, произнесите её чистым кыргызским голосом и остановите — запись сохранится в базе данных и сразу заменит AI-озвучку для всех учеников (0% акцента!).',
    listen: 'Слушать',
    saving: 'Сохранение…',
    reRecord: 'Перезаписать',
    record: 'Записать',
    stop: 'Стоп',
    revertTitle: 'Вернуть стандартную озвучку',
  },
  kg: {
    accessErr: 'Мугалимдерге жана администраторлорго гана жеткиликтүү',
    saveErr: 'Жазууну сактоодо ката кетти',
    micErr: 'Браузерде микрофонго уруксат берилген эмес',
    toCourses: 'Курстарга кайтуу',
    recordedStats: (rec, total) => `Тил ээси үн коштогон: ${rec} / ${total}`,
    heading: '🎙 Кыргызча жандуу үн коштоо студиясы',
    desc: 'Каалаган сөз айкашынын тушундагы «Жаздыруу» баскычын басып, таза кыргызча айтып токтотуңуз — жазуу базага сакталып, бардык окуучулар үчүн AI-озвучканы дароо алмаштырат (0% акцент!).',
    listen: 'Угуу',
    saving: 'Сакталууда…',
    reRecord: 'Кайра жаздыруу',
    record: 'Жаздыруу',
    stop: 'Токтотуу',
    revertTitle: 'Стандарттык үн коштоого кайтаруу',
  },
  en: {
    accessErr: 'Available to teachers and administrators only',
    saveErr: 'Failed to save recording',
    micErr: 'Microphone access denied in browser',
    toCourses: 'Back to courses',
    recordedStats: (rec, total) => `Native recordings: ${rec} / ${total}`,
    heading: '🎙 Native Kyrgyz Voice Studio',
    desc: 'Click "Record" next to any phrase, speak it in natural Kyrgyz, and stop — the clip is stored in the database and immediately replaces synthetic audio for all students (zero accent!).',
    listen: 'Listen',
    saving: 'Saving…',
    reRecord: 'Re-record',
    record: 'Record',
    stop: 'Stop',
    revertTitle: 'Restore default audio',
  },
}

function speakBrowserFallback(text: string) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'ky-KG'
    u.rate = 0.92
    window.speechSynthesis.speak(u)
  } catch {
    /* ignore speechSynthesis errors */
  }
}

export default function DuoStudioPage() {
  const { lang } = useLang()
  const tr = TR[lang] || TR.ru
  const [phrases, setPhrases] = useState<StudioPhrase[]>([])
  const [stats, setStats] = useState({ total: 0, recorded: 0 })
  const [recordingHash, setRecordingHash] = useState<string | null>(null)
  const [busyHash, setBusyHash] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const mediaRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const objectUrlRef = useRef<string | null>(null)

  const load = () => {
    setErr('')
    client
      .get('/duo/studio/phrases/')
      .then((r) => {
        setPhrases(r.data.phrases || [])
        setStats({ total: r.data.total || 0, recorded: r.data.recorded || 0 })
      })
      .catch((e) => setErr(e?.response?.data?.error || tr.accessErr))
  }

  useEffect(() => {
    load()
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
      audioRef.current?.pause()
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const playPhrase = async (text: string) => {
    try {
      audioRef.current?.pause()
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
        objectUrlRef.current = null
      }
      const url = `${API_BASE}/api/duo/tts/?v=${Date.now()}&lang=ky&text=${encodeURIComponent(text)}`
      const resp = await fetch(url)
      const ct = (resp.headers.get('content-type') || '').toLowerCase()
      if (!resp.ok || ct.includes('application/json') || !ct.startsWith('audio/')) {
        speakBrowserFallback(text)
        return
      }
      const blob = await resp.blob()
      const objUrl = URL.createObjectURL(blob)
      objectUrlRef.current = objUrl
      const audio = new Audio(objUrl)
      audioRef.current = audio
      audio.onended = () => {
        if (objectUrlRef.current === objUrl) {
          URL.revokeObjectURL(objUrl)
          objectUrlRef.current = null
        }
      }
      await audio.play()
    } catch {
      speakBrowserFallback(text)
    }
  }

  const startRec = async (item: StudioPhrase) => {
    setErr('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunksRef.current = []
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
        if (blob.size < 300) return
        setBusyHash(item.hash)
        try {
          const fd = new FormData()
          fd.append('audio', blob, `${item.hash}.webm`)
          fd.append('text', item.text)
          fd.append('lang', 'ky')
          await client.post('/duo/studio/upload/', fd)
          load()
        } catch (e: any) {
          setErr(e?.response?.data?.error || tr.saveErr)
        } finally {
          setBusyHash(null)
        }
      }
      mediaRef.current = mr
      mr.start(200)
      setRecordingHash(item.hash)
    } catch {
      setErr(tr.micErr)
    }
  }

  const stopRec = () => {
    setRecordingHash(null)
    setTimeout(() => {
      if (mediaRef.current && mediaRef.current.state !== 'inactive') {
        mediaRef.current.stop()
      }
    }, 300)
  }

  const removeNative = async (h: string) => {
    setBusyHash(h)
    try {
      await client.delete(`/duo/studio/delete/${h}/`)
      load()
    } finally {
      setBusyHash(null)
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-3 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/duo-courses" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-600">
          <ArrowLeft size={16} /> {tr.toCourses}
        </Link>
        <span className="px-3.5 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold">
          {tr.recordedStats(stats.recorded, stats.total)}
        </span>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 space-y-2">
        <h1 className="text-xl sm:text-2xl font-extrabold dark:text-white">{tr.heading}</h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          {tr.desc}
        </p>
      </div>

      {err && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-bold">
          {err}
        </div>
      )}

      <div className="grid gap-2.5">
        {phrases.map((item) => {
          const isRec = recordingHash === item.hash
          const isBusy = busyHash === item.hash
          return (
            <div
              key={item.hash}
              className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                item.has_native
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-extrabold text-slate-600 dark:text-slate-300">
                    {item.stage}
                  </span>
                  <span className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white break-words">
                    {item.text}
                  </span>
                  {item.has_native && <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />}
                </div>
                {item.translation && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.translation}</div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => playPhrase(item.text)}
                  className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Volume2 size={14} /> {tr.listen}
                </button>
                {!isRec ? (
                  <button
                    type="button"
                    disabled={!!recordingHash || isBusy}
                    onClick={() => startRec(item)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-1"
                  >
                    <Mic size={14} /> {isBusy ? tr.saving : item.has_native ? tr.reRecord : tr.record}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRec}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold inline-flex items-center gap-1 animate-pulse"
                  >
                    <MicOff size={14} /> {tr.stop}
                  </button>
                )}
                {item.has_native && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => removeNative(item.hash)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 text-slate-500 hover:text-rose-600"
                    title={tr.revertTitle}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
