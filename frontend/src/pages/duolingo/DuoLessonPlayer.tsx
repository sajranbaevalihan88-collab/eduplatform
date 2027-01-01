import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Award, BookOpen, CheckCircle2, Flame, Heart,
  Lightbulb, Mic, MicOff, Play, RotateCcw, SkipForward, Sparkles, Volume2, XCircle,
} from 'lucide-react'
import client, { API_BASE } from '../../api/client'
import { useLang, type Lang } from '../../context/LangContext'
import { CodeChallengePanel } from '../../components/duolingo/CodeChallengePanel'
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

interface WordDiffItem {
  word: string
  ok: boolean
}

const TR: Record<Lang, {
  placementTitle: (title: string) => string
  loadErr: string
  back: string
  placementUnlocked: (unit: string) => string
  levelPassed: string
  tryAgain: string
  correctRatio: (c: number, t: number) => string
  leveledUp: (lv: number) => string
  certIssued: (code: string) => string
  openCert: string
  backToPath: string
  toPath: string
  skipGuide: string
  miniLesson: string
  stepByStep: string
  examples: string
  listen: string
  liveCodeExample: string
  running: string
  runExample: string
  runErrorPrefix: string
  runErrFallback: string
  emptyOutput: string
  screenOutput: string
  commonMistake: string
  startPractice: string
  loading: string
  retryBadge: string
  hint: string
  speakLoading: string
  speakBtn: string
  playing: string
  listenBtn: string
  slowBtn: string
  enterAnswer: string
  greatXp: string
  wrongNeedExact: string
  repeatAtEnd: string
  next: string
  finish: string
  explanation: string
  finishPlacement: string
  recordVoiceFirst: string
  runTestsFirst: string
  check: string
  // Speaking panel
  speakPrompt: (langLabel: string) => string
  sampleBtn: string
  slowTitle: string
  checkingSpeech: string
  sayAgain: string
  tapAndSpeak: string
  listeningBrowser: string
  stopAndCheck: string
  recordingStatus: string
  cantSpeakNow: string
  skippedMark: string
  tooShortErr: string
  noMicErr: string
  asrFallbackNotice: string
  asrUnsupportedNotice: string
  speechPassed: (acc: number) => string
  speechLow: (acc: number) => string
  repeatBtn: string
  micHeard: string
  silence: string
}> = {
  ru: {
    placementTitle: (title) => `Мини-тест уровня: ${title}`,
    loadErr: 'Не удалось загрузить задания',
    back: 'Назад',
    placementUnlocked: (unit) => `Открыто до модуля ${unit}!`,
    levelPassed: 'Уровень пройден!',
    tryAgain: 'Попробуйте ещё раз',
    correctRatio: (c, t) => `Верно: ${c} / ${t}`,
    leveledUp: (lv) => `🚀 Новый уровень! Теперь вы на Уровне ${lv}!`,
    certIssued: (code) => `Выдан сертификат: ${code}`,
    openCert: 'Открыть сертификат',
    backToPath: 'Вернуться к карте курса',
    toPath: 'К карте курса',
    skipGuide: 'Сразу к практике →',
    miniLesson: 'Мини-урок',
    stepByStep: 'Разбор строчка за строчкой',
    examples: 'Примеры',
    listen: 'Слушать',
    liveCodeExample: '▶ Живой пример кода',
    running: 'Запуск…',
    runExample: 'Запустить пример',
    runErrorPrefix: 'Ошибка',
    runErrFallback: 'Ошибка запуска',
    emptyOutput: '(пусто)',
    screenOutput: 'Вывод на экран:',
    commonMistake: '⚠️ Частая ошибка',
    startPractice: 'Понятно, переходим к практике →',
    loading: 'Загрузка…',
    retryBadge: 'Повтор ошибки',
    hint: 'Подсказка',
    speakLoading: 'Загрузка…',
    speakBtn: 'Озвучить',
    playing: 'Воспроизведение…',
    listenBtn: 'Прослушать',
    slowBtn: '🐢 Медленно (0.8x)',
    enterAnswer: 'Введите ответ...',
    greatXp: 'Отлично! +10 XP',
    wrongNeedExact: 'Неверно · Нужно ввести ровно:',
    repeatAtEnd: '(повторим в конце)',
    next: 'Дальше',
    finish: 'Завершить',
    explanation: 'Пояснение:',
    finishPlacement: 'Завершить мини-тест',
    recordVoiceFirst: 'Сначала запишите голос ↑',
    runTestsFirst: 'Сначала запустите тесты ↑',
    check: 'Проверить',
    speakPrompt: (langLabel) => `🎙 Произнесите фразу (${langLabel})`,
    sampleBtn: 'Эталон',
    slowTitle: 'Медленно (0.8x)',
    checkingSpeech: 'Распознаём речь…',
    sayAgain: 'Сказать ещё раз',
    tapAndSpeak: 'Нажать и говорить',
    listeningBrowser: 'Слушаем (браузер)… нажмите, чтобы завершить',
    stopAndCheck: 'Остановить и проверить',
    recordingStatus: 'Запись…',
    cantSpeakNow: 'Не могу говорить сейчас',
    skippedMark: '(пропущено)',
    tooShortErr: 'Запись слишком короткая — нажмите запись, проговорите фразу и только потом остановите.',
    noMicErr: 'Нет доступа к микрофону. Разрешите микрофон в браузере или нажмите «Не могу говорить сейчас».',
    asrFallbackNotice: 'Серверное распознавание недоступно — включено распознавание речи браузера (Web Speech API). Нажмите микрофон и произнесите фразу.',
    asrUnsupportedNotice: 'Распознавание речи недоступно в этом браузере — нажмите «Не могу говорить сейчас», чтобы продолжить урок.',
    speechPassed: (acc) => `✅ Отлично! Совпадение: ${acc}% — нажмите «Проверить» ниже`,
    speechLow: (acc) => `⚠️ Совпадение: ${acc}% (нужно ≥ 72% — попробуйте ещё раз)`,
    repeatBtn: 'Повтор',
    micHeard: 'Микрофон услышал:',
    silence: 'тишина',
  },
  kg: {
    placementTitle: (title) => `Деңгээлди аныктоо тести: ${title}`,
    loadErr: 'Тапшырмалар жүктөлгөн жок',
    back: 'Артка',
    placementUnlocked: (unit) => `${unit} модулуна чейин ачылды!`,
    levelPassed: 'Деңгээл ийгиликтүү өтүлдү!',
    tryAgain: 'Дагы бир жолу аракет кылыңыз',
    correctRatio: (c, t) => `Туура: ${c} / ${t}`,
    leveledUp: (lv) => `🚀 Жаңы деңгээл! Эми сиз ${lv}-деңгээлдесиз!`,
    certIssued: (code) => `Сертификат берилди: ${code}`,
    openCert: 'Сертификатты ачуу',
    backToPath: 'Курс картасына кайтуу',
    toPath: 'Курс картасына',
    skipGuide: 'Дароо практикага →',
    miniLesson: 'Мини-сабак',
    stepByStep: 'Сапма-сап түшүндүрмө',
    examples: 'Мисалдар',
    listen: 'Угуу',
    liveCodeExample: '▶ Жандуу код мисалы',
    running: 'Иштетилүүдө…',
    runExample: 'Мисалды иштетүү',
    runErrorPrefix: 'Ката',
    runErrFallback: 'Иштетүүдө ката кетти',
    emptyOutput: '(бош)',
    screenOutput: 'Экранга чыгаруу:',
    commonMistake: '⚠️ Көп кезиккен ката',
    startPractice: 'Түшүнүктүү, практикага өтөлү →',
    loading: 'Жүктөлүүдө…',
    retryBadge: 'Катаны кайталоо',
    hint: 'Кеңеш',
    speakLoading: 'Жүктөлүүдө…',
    speakBtn: 'Үн менен угуу',
    playing: 'Ойнотулууда…',
    listenBtn: 'Угуп көрүү',
    slowBtn: '🐢 Жай (0.8x)',
    enterAnswer: 'Жоопту жазыңыз...',
    greatXp: 'Азаматсыз! +10 XP',
    wrongNeedExact: 'Туура эмес · Так жооп:',
    repeatAtEnd: '(аягында кайталайбыз)',
    next: 'Кийинки',
    finish: 'Аяктоо',
    explanation: 'Түшүндүрмө:',
    finishPlacement: 'Мини-тестти аяктоо',
    recordVoiceFirst: 'Алгач үнүңүздү жаздырыңыз ↑',
    runTestsFirst: 'Алгач тесттерди иштетиңиз ↑',
    check: 'Текшерүү',
    speakPrompt: (langLabel) => `🎙 Сөз айкашын айтыңыз (${langLabel})`,
    sampleBtn: 'Үлгү',
    slowTitle: 'Жай (0.8x)',
    checkingSpeech: 'Сүйлөө текшерилүүдө…',
    sayAgain: 'Кайра айтуу',
    tapAndSpeak: 'Басып сүйлөңүз',
    listeningBrowser: 'Угуп жатабыз (браузер)… токтотуу үчүн басыңыз',
    stopAndCheck: 'Токтотуп текшерүү',
    recordingStatus: 'Жаздырылууда…',
    cantSpeakNow: 'Азыр сүйлөй албайм',
    skippedMark: '(өткөрүлдү)',
    tooShortErr: 'Жазуу өтө кыска — баскычты басып, фразаны толук айтып, анан токтотуңуз.',
    noMicErr: 'Микрофонго уруксат жок. Браузерден уруксат бериңиз же «Азыр сүйлөй албайм» баскычын басыңыз.',
    asrFallbackNotice: 'Сервердик таануу жеткиликтүү эмес — браузердин үн таануусу (Web Speech API) күйгүзүлдү. Микрофонду басып фразаны айтыңыз.',
    asrUnsupportedNotice: 'Бул браузерде үн таануу иштебейт — сабакты улантуу үчүн «Азыр сүйлөй албайм» баскычын басыңыз.',
    speechPassed: (acc) => `✅ Азаматсыз! Дал келүү: ${acc}% — төмөндөгү «Текшерүү» баскычын басыңыз`,
    speechLow: (acc) => `⚠️ Дал келүү: ${acc}% (≥ 72% керек — дагы аракет кылыңыз)`,
    repeatBtn: 'Кайталоо',
    micHeard: 'Микрофон укканы:',
    silence: 'тынчтык',
  },
  en: {
    placementTitle: (title) => `Placement Test: ${title}`,
    loadErr: 'Failed to load lesson tasks',
    back: 'Back',
    placementUnlocked: (unit) => `Unlocked up to module ${unit}!`,
    levelPassed: 'Level completed!',
    tryAgain: 'Try again',
    correctRatio: (c, t) => `Correct: ${c} / ${t}`,
    leveledUp: (lv) => `🚀 Level Up! You reached Level ${lv}!`,
    certIssued: (code) => `Certificate issued: ${code}`,
    openCert: 'Open certificate',
    backToPath: 'Return to course map',
    toPath: 'Course map',
    skipGuide: 'Skip to practice →',
    miniLesson: 'Mini-lesson',
    stepByStep: 'Line-by-line breakdown',
    examples: 'Examples',
    listen: 'Listen',
    liveCodeExample: '▶ Live code example',
    running: 'Running…',
    runExample: 'Run example',
    runErrorPrefix: 'Error',
    runErrFallback: 'Execution error',
    emptyOutput: '(empty)',
    screenOutput: 'Output:',
    commonMistake: '⚠️ Common mistake',
    startPractice: 'Got it, start practice →',
    loading: 'Loading…',
    retryBadge: 'Mistake review',
    hint: 'Hint',
    speakLoading: 'Loading…',
    speakBtn: 'Listen',
    playing: 'Playing…',
    listenBtn: 'Listen',
    slowBtn: '🐢 Slow (0.8x)',
    enterAnswer: 'Type your answer...',
    greatXp: 'Great! +10 XP',
    wrongNeedExact: 'Incorrect · Exact answer:',
    repeatAtEnd: '(we will review at the end)',
    next: 'Next',
    finish: 'Finish',
    explanation: 'Explanation:',
    finishPlacement: 'Finish placement test',
    recordVoiceFirst: 'Record your voice first ↑',
    runTestsFirst: 'Run code tests first ↑',
    check: 'Check',
    speakPrompt: (langLabel) => `🎙 Speak the phrase (${langLabel})`,
    sampleBtn: 'Sample',
    slowTitle: 'Slow (0.8x)',
    checkingSpeech: 'Checking speech…',
    sayAgain: 'Speak again',
    tapAndSpeak: 'Tap and speak',
    listeningBrowser: 'Listening (browser)… tap to stop',
    stopAndCheck: 'Stop and check',
    recordingStatus: 'Recording…',
    cantSpeakNow: "Can't speak right now",
    skippedMark: '(skipped)',
    tooShortErr: 'Recording is too short — tap record, speak the full phrase, then stop.',
    noMicErr: 'Microphone access denied. Allow microphone access or click "Can\'t speak right now".',
    asrFallbackNotice: 'Server ASR unavailable — switched to browser Web Speech Recognition. Tap the mic and speak the phrase.',
    asrUnsupportedNotice: 'Speech recognition is not supported in this browser — click "Can\'t speak right now" to continue.',
    speechPassed: (acc) => `✅ Great! Match: ${acc}% — click "Check" below`,
    speechLow: (acc) => `⚠️ Match: ${acc}% (need ≥ 72% — try again)`,
    repeatBtn: 'Retry',
    micHeard: 'Microphone heard:',
    silence: 'silence',
  },
}

function normalizeClientSpeech(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\bыракмат(\w*)/g, 'рахмат$1')
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function evaluateSpeechLocally(transcript: string, targetText: string) {
  const rawWords = targetText.split(/\s+/).filter(Boolean)
  const targetNorm = normalizeClientSpeech(targetText)
  const heardNorm = normalizeClientSpeech(transcript)
  const tWords = targetNorm ? targetNorm.split(' ') : []
  const hWords = heardNorm ? heardNorm.split(' ') : []
  if (!tWords.length) {
    return { transcript: transcript.trim(), accuracy: 0, passed: false, word_diff: [] as WordDiffItem[] }
  }
  let matched = 0
  const word_diff: WordDiffItem[] = tWords.map((tw, i) => {
    const ok = hWords.some((hw) => hw === tw || (tw.length >= 3 && (hw.includes(tw) || tw.includes(hw))))
    if (ok) matched += 1
    return { word: rawWords[i] || tw, ok }
  })
  const accuracy = Math.round((matched / tWords.length) * 100)
  return {
    transcript: transcript.trim(),
    accuracy,
    passed: accuracy >= 72,
    word_diff,
  }
}

function speakWithBrowserTTS(text: string, lang: 'ky' | 'en', rate: number, onDone: () => void) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onDone()
      return
    }
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = lang === 'ky' ? 'ky-KG' : 'en-US'
    utter.rate = Math.max(0.5, Math.min(1.5, rate))
    const voices = window.speechSynthesis.getVoices?.() || []
    const prefix = lang === 'ky' ? 'ky' : 'en'
    const matchedVoice = voices.find((v) => v.lang?.toLowerCase().startsWith(prefix))
    if (matchedVoice) utter.voice = matchedVoice
    utter.onend = onDone
    utter.onerror = onDone
    window.speechSynthesis.speak(utter)
  } catch {
    onDone()
  }
}

function getSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null
}

function DuoSpeakingPanel({
  targetText,
  lang,
  disabled,
  tr,
  onSpeakSample,
  onResult,
}: {
  targetText: string
  lang: 'en' | 'ky'
  disabled?: boolean
  tr: (typeof TR)['ru']
  onSpeakSample: (text: string, rate?: number) => void
  onResult: (ans: { passed: boolean; skipped?: boolean; transcript?: string; accuracy?: number }) => void
}) {
  const [recording, setRecording] = useState(false)
  const [browserListening, setBrowserListening] = useState(false)
  const [browserAsrMode, setBrowserAsrMode] = useState(false)
  const [checking, setChecking] = useState(false)
  const [volume, setVolume] = useState(0)
  const [notice, setNotice] = useState('')
  const [err, setErr] = useState('')
  const [evalRes, setEvalRes] = useState<{
    transcript: string
    accuracy: number
    passed: boolean
    word_diff: WordDiffItem[]
    engine?: string
  } | null>(null)

  const mediaRef = useRef<MediaRecorder | null>(null)
  const recognitionRef = useRef<any>(null)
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
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort()
      } catch {
        /* ignore */
      }
      recognitionRef.current = null
    }
  }

  useEffect(() => {
    setEvalRes(null)
    setErr('')
    return () => cleanupAudio()
  }, [targetText])

  const submitTranscript = async (transcript: string) => {
    setChecking(true)
    try {
      const r = await client.post('/duo/asr/', {
        transcript,
        target_text: targetText,
        lang,
      })
      if (r.data && typeof r.data.accuracy === 'number') {
        setEvalRes(r.data)
        onResult({
          passed: !!r.data.passed,
          transcript: r.data.transcript,
          accuracy: r.data.accuracy,
        })
        return
      }
    } catch {
      /* fall through to local evaluator */
    } finally {
      setChecking(false)
    }
    const local = evaluateSpeechLocally(transcript, targetText)
    setEvalRes({ ...local, engine: 'browser-speech-local' })
    onResult({
      passed: local.passed,
      transcript: local.transcript,
      accuracy: local.accuracy,
    })
  }

  const startBrowserRecognition = () => {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setNotice(tr.asrUnsupportedNotice)
      setErr('')
      return
    }
    setErr('')
    setEvalRes(null)
    try {
      const rec = new Ctor()
      rec.lang = lang === 'ky' ? 'ky-KG' : 'en-US'
      rec.interimResults = false
      rec.maxAlternatives = 1
      let gotResult = false

      rec.onresult = (ev: any) => {
        gotResult = true
        const transcript = String(ev?.results?.[0]?.[0]?.transcript || '').trim()
        setBrowserListening(false)
        recognitionRef.current = null
        submitTranscript(transcript)
      }
      rec.onerror = (ev: any) => {
        setBrowserListening(false)
        recognitionRef.current = null
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          setErr(tr.noMicErr)
        } else if (ev?.error !== 'aborted') {
          setNotice(tr.asrUnsupportedNotice)
        }
      }
      rec.onend = () => {
        setBrowserListening(false)
        recognitionRef.current = null
        if (!gotResult) {
          /* user stopped without speech */
        }
      }
      recognitionRef.current = rec
      setBrowserListening(true)
      rec.start()
    } catch {
      setBrowserListening(false)
      setNotice(tr.asrUnsupportedNotice)
    }
  }

  const stopBrowserRecognition = () => {
    setBrowserListening(false)
    try {
      recognitionRef.current?.stop()
    } catch {
      /* ignore */
    }
  }

  const startRecording = async () => {
    if (browserAsrMode) {
      startBrowserRecognition()
      return
    }
    setErr('')
    setEvalRes(null)
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setBrowserAsrMode(true)
        setNotice(tr.asrFallbackNotice)
        startBrowserRecognition()
        return
      }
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
      } catch {
        /* analyser optional */
      }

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
          setErr(tr.tooShortErr)
          return
        }
        setChecking(true)
        try {
          const fd = new FormData()
          fd.append('audio', blob, 'speech.webm')
          fd.append('target_text', targetText)
          fd.append('lang', lang)
          const r = await client.post('/duo/asr/', fd)
          if (r.data?.ok === false && r.data?.fallback === 'browser_asr') {
            setBrowserAsrMode(true)
            setErr('')
            if (getSpeechRecognitionCtor()) {
              setNotice(tr.asrFallbackNotice)
            } else {
              setNotice(tr.asrUnsupportedNotice)
            }
            return
          }
          setEvalRes(r.data)
          onResult({
            passed: !!r.data.passed,
            transcript: r.data.transcript,
            accuracy: r.data.accuracy,
          })
        } catch {
          setBrowserAsrMode(true)
          setErr('')
          setNotice(getSpeechRecognitionCtor() ? tr.asrFallbackNotice : tr.asrUnsupportedNotice)
        } finally {
          setChecking(false)
        }
      }
      mediaRef.current = mr
      mr.start(250)
      setRecording(true)
    } catch {
      setErr(tr.noMicErr)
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
            {tr.speakPrompt(lang === 'ky' ? 'Кыргызча' : 'English')}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="speaking-listen-btn"
              onClick={() => onSpeakSample(targetText, 1)}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 hover:border-indigo-400 text-indigo-700 dark:text-indigo-200 text-xs font-bold inline-flex items-center gap-1"
            >
              <Volume2 size={14} /> {tr.sampleBtn}
            </button>
            <button
              type="button"
              onClick={() => onSpeakSample(targetText, 0.8)}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200 text-xs font-bold"
              title={tr.slowTitle}
            >
              🐢 0.8x
            </button>
          </div>
        </div>

        <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white break-words">{targetText}</div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 pt-1">
          {browserListening ? (
            <button
              type="button"
              data-testid="mic-stop-btn"
              onClick={stopBrowserRecognition}
              className="w-full sm:w-auto px-5 py-3.5 sm:py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 animate-pulse"
            >
              <MicOff size={16} /> {tr.listeningBrowser}
            </button>
          ) : !recording ? (
            <button
              type="button"
              data-testid="mic-record-btn"
              disabled={disabled || checking}
              onClick={startRecording}
              className="w-full sm:w-auto px-5 py-3.5 sm:py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <Mic size={16} /> {checking ? tr.checkingSpeech : evalRes ? tr.sayAgain : tr.tapAndSpeak}
            </button>
          ) : (
            <button
              type="button"
              data-testid="mic-stop-btn"
              onClick={stopRecording}
              className="w-full sm:w-auto px-5 py-3.5 sm:py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 animate-pulse"
            >
              <MicOff size={16} /> {tr.stopAndCheck}
            </button>
          )}

          {recording && (
            <div className="flex items-center gap-2 flex-1 min-w-[120px]">
              <div className="flex-1 h-2.5 rounded-full bg-indigo-200 dark:bg-indigo-900 overflow-hidden">
                <div className="h-full bg-indigo-600 transition-all duration-75" style={{ width: `${Math.max(8, volume)}%` }} />
              </div>
              <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">{tr.recordingStatus}</span>
            </div>
          )}

          {!disabled && !evalRes?.passed && (
            <button
              type="button"
              data-testid="skip-speaking-btn"
              onClick={() => onResult({ passed: true, skipped: true, transcript: tr.skippedMark })}
              className="sm:ml-auto text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white inline-flex items-center gap-1"
            >
              <SkipForward size={13} /> {tr.cantSpeakNow}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          data-testid="speaking-fallback-notice"
          className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold"
        >
          {notice}
        </div>
      )}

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
              {evalRes.passed ? tr.speechPassed(evalRes.accuracy) : tr.speechLow(evalRes.accuracy)}
            </span>
            {!evalRes.passed && (
              <button
                type="button"
                onClick={startRecording}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <RotateCcw size={12} /> {tr.repeatBtn}
              </button>
            )}
          </div>
          <div className="text-xs">
            <span className="font-bold opacity-75">{tr.micHeard}</span>{' '}
            <span className="font-semibold">«{evalRes.transcript || tr.silence}»</span>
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

export default function DuoLessonPlayer({ isPlacement = false }: { isPlacement?: boolean }) {
  const { lang } = useLang()
  const tr = TR[lang] || TR.ru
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
  const objectUrlRef = useRef<string | null>(null)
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

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
      audioRef.current = null
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* ignore */
    }
  }

  const speak = async (text: string, rate = 1) => {
    if (!text) return
    const targetLang: 'ky' | 'en' = courseSlug === 'kyrgyz' ? 'ky' : 'en'
    const seq = ++playSeqRef.current
    const finish = () => {
      if (playSeqRef.current === seq) setSpeakingText(null)
    }

    stopAudio()
    setSpeakingText(text)
    try {
      const url = `${API_BASE}/api/duo/tts/?v=3&lang=${encodeURIComponent(targetLang)}&text=${encodeURIComponent(text)}`
      const resp = await fetch(url)
      if (playSeqRef.current !== seq) return
      const ct = (resp.headers.get('content-type') || '').toLowerCase()

      // Graceful server fallback: JSON {ok: false, fallback: 'browser_tts'} -> Web Speech API without red errors
      if (!resp.ok || ct.includes('application/json') || !ct.startsWith('audio/')) {
        if (ct.includes('application/json')) {
          try {
            const payload = await resp.json()
            speakWithBrowserTTS(payload?.text || text, payload?.lang === 'ky' ? 'ky' : targetLang, rate, finish)
            return
          } catch {
            /* fall through */
          }
        }
        speakWithBrowserTTS(text, targetLang, rate, finish)
        return
      }

      const blob = await resp.blob()
      if (playSeqRef.current !== seq) return
      const objUrl = URL.createObjectURL(blob)
      objectUrlRef.current = objUrl
      const audio = new Audio(objUrl)
      audio.playbackRate = rate
      audioRef.current = audio
      audio.onended = () => {
        if (objectUrlRef.current === objUrl) {
          URL.revokeObjectURL(objUrl)
          objectUrlRef.current = null
        }
        finish()
      }
      audio.onerror = () => {
        if (objectUrlRef.current === objUrl) {
          URL.revokeObjectURL(objUrl)
          objectUrlRef.current = null
        }
        if (playSeqRef.current === seq) {
          speakWithBrowserTTS(text, targetLang, rate, finish)
        }
      }
      await audio.play()
      if (playSeqRef.current !== seq) {
        audio.pause()
      }
    } catch {
      if (playSeqRef.current === seq) {
        speakWithBrowserTTS(text, targetLang, rate, finish)
      }
    }
  }

  useEffect(() => {
    return () => {
      stopAudio()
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
          setTitle(tr.placementTitle(r.data.course_title))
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
      .catch((e) => setErr(e?.response?.data?.error || tr.loadErr))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlacement, nodeId, slug, levelNum])

  if (err) {
    return (
      <div className="max-w-xl mx-auto p-6 space-y-4">
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-bold">{err}</div>
        <Link to="/duo-courses" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-600">
          <ArrowLeft size={16} /> {tr.back}
        </Link>
      </div>
    )
  }

  if (result) {
    return (
      <div className="max-w-xl mx-auto p-6 space-y-5">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-sm">
          <div className="text-4xl">{result.passed || isPlacement ? '🎉' : '💪'}</div>
          <h1 className="text-2xl font-extrabold dark:text-white">
            {isPlacement
              ? tr.placementUnlocked(result.unlocked_up_to_unit)
              : result.passed
                ? tr.levelPassed
                : tr.tryAgain}
          </h1>
          <div className="flex justify-center gap-4 text-sm font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
              {tr.correctRatio(result.correct_count, result.total)}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 flex items-center gap-1">
              <Sparkles size={15} /> +{result.xp?.gained_xp ?? 0} XP
            </span>
          </div>
          {result.xp?.leveled_up && (
            <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 font-extrabold text-sm">
              {tr.leveledUp(result.xp.new_level)}
            </div>
          )}
          {result.certificate && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-2">
              <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center justify-center gap-1.5">
                <Award size={18} /> {tr.certIssued(result.certificate.verification_code)}
              </div>
              <Link
                to={`/duo-verify/${result.certificate.verification_code}`}
                className="inline-block px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold"
              >
                {tr.openCert}
              </Link>
            </div>
          )}
          {Array.isArray(result.details) && (
            <div className="text-left space-y-2 pt-2">
              {result.details.map((d: any, i: number) => (
                <div
                  key={i}
                  className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
                    d.is_correct
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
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
            {tr.backToPath}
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
          <Link to={`/duo-courses/${courseSlug}`} className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-600">
            <ArrowLeft size={16} /> {tr.toPath}
          </Link>
          <button
            type="button"
            data-testid="skip-guide-btn"
            onClick={() => setShowGuide(false)}
            className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-600"
          >
            {tr.skipGuide}
          </button>
        </div>

        <div data-testid="lesson-guide-card" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-[11px] sm:text-xs font-extrabold uppercase tracking-wide break-words">
            <BookOpen size={15} className="shrink-0" /> {tr.miniLesson} · {title}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white break-words">{guide.topic}</h1>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-3.5 sm:p-4">
            {guide.summary}
          </p>

          {guide.step_by_step && guide.step_by_step.length > 0 ? (
            <div data-testid="guide-step-by-step" className="space-y-2">
              <div className="text-xs font-bold uppercase text-slate-400">{tr.stepByStep}</div>
              <div className="grid gap-2">
                {guide.step_by_step.map((st, i) => (
                  <div key={i} className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 overflow-hidden">
                    <code className="px-2.5 py-1 rounded-xl bg-slate-900 text-emerald-300 font-mono text-xs font-bold shrink-0 overflow-x-auto max-w-full">
                      {st.code}
                    </code>
                    <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-snug break-words">{st.explain}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            guide.examples && guide.examples.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-slate-400">{tr.examples}</div>
                <div className="grid gap-2">
                  {guide.examples.map((ex, i) => (
                    <div key={i} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-extrabold text-sm text-slate-900 dark:text-white">{ex.phrase}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{ex.translation}</div>
                      </div>
                      {ex.tts && (
                        <button
                          type="button"
                          onClick={() => speak(ex.tts!)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Volume2 size={14} /> {speakingText === ex.tts ? '…' : tr.listen}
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
                <span className="text-[11px] sm:text-xs font-extrabold text-emerald-400">{tr.liveCodeExample}</span>
                <button
                  type="button"
                  data-testid="guide-run-example-btn"
                  disabled={tryRunning}
                  onClick={async () => {
                    setTryRunning(true)
                    try {
                      const r = await runSimplePython(guide.try_code!)
                      setTryOutput(r.error ? `${tr.runErrorPrefix}: ${r.error}` : r.stdout || tr.emptyOutput)
                    } catch (e: any) {
                      setTryOutput(e?.message || tr.runErrFallback)
                    } finally {
                      setTryRunning(false)
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Play size={12} /> {tryRunning ? tr.running : tr.runExample}
                </button>
              </div>
              <pre className="p-4 text-emerald-100 font-mono text-xs sm:text-sm overflow-x-auto whitespace-pre-wrap">
                {guide.try_code}
              </pre>
              {tryOutput !== null && (
                <div data-testid="guide-try-output" className="px-4 py-2.5 bg-slate-900 border-t border-slate-800 font-mono text-xs text-amber-300 whitespace-pre-wrap">
                  <span className="text-slate-400 font-bold">{tr.screenOutput}</span>{'\n'}{tryOutput}
                </div>
              )}
            </div>
          )}

          {guide.mistake_bad && guide.mistake_good && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5 text-xs">
              <div className="font-extrabold text-amber-900 dark:text-amber-200">{tr.commonMistake}</div>
              <div className="text-rose-700 dark:text-rose-300 line-through">❌ {guide.mistake_bad}</div>
              <div className="text-emerald-800 dark:text-emerald-300 font-bold">✅ {guide.mistake_good}</div>
            </div>
          )}

          {guide.tip && (
            <div className="text-xs text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-3.5 flex items-start gap-2">
              <Lightbulb size={16} className="shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
              <span>{guide.tip}</span>
            </div>
          )}

          <button
            type="button"
            data-testid="start-practice-btn"
            onClick={() => setShowGuide(false)}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-sm"
          >
            {tr.startPractice}
          </button>
        </div>
      </div>
    )
  }

  const q = queue[idx]
  if (!q) return <div className="max-w-xl mx-auto p-6 text-sm text-slate-500 dark:text-slate-400">{tr.loading}</div>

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
        setAnswers((prev) => ({ ...prev, [String(nextQ.id)]: nextQ.kind === 'word_bank' ? [] : nextQ.kind === 'match_pairs' ? {} : '' }))
      }
      setIdx((i) => i + 1)
    } else {
      await submitAll({ ...firstPassAnswers, ...answers })
    }
  }

  return (
    <div className="max-w-2xl mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6 overflow-x-hidden">
      <div className="flex items-center gap-2 sm:gap-3">
        <Link to={`/duo-courses/${courseSlug}`} className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
          <ArrowLeft size={18} />
        </Link>
        <div className="flex-1 h-2.5 sm:h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">{idx + 1}/{queue.length}</span>
        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-rose-600 shrink-0">
          <Heart size={15} className="text-rose-500 fill-rose-500" /> {hearts}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-orange-600 shrink-0">
          <Flame size={15} className="text-orange-500" /> {combo}
        </span>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400">{title}</span>
            {q.isRetry && (
              <span
                data-testid="retry-badge"
                className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold inline-flex items-center gap-1"
              >
                <RotateCcw size={12} /> {tr.retryBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {guide && (
              <button
                type="button"
                data-testid="hint-toggle-btn"
                onClick={() => setShowHint((h) => !h)}
                className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1"
              >
                <Lightbulb size={14} /> {tr.hint}
              </button>
            )}
            {q.payload?.tts && (
              <button
                type="button"
                data-testid="tts-btn"
                onClick={() => speak(q.payload.tts)}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Volume2 size={14} /> {speakingText === q.payload.tts ? tr.speakLoading : tr.speakBtn}
              </button>
            )}
          </div>
        </div>

        {showHint && guide && (
          <div data-testid="hint-box" className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-1">
            <div className="font-bold">{guide.topic}:</div>
            <div>{guide.summary}</div>
            {guide.tip && <div className="text-indigo-800 dark:text-indigo-300 font-semibold">💡 {guide.tip}</div>}
          </div>
        )}

        {!(q.kind === 'fill_blank' && q.prompt.includes('____')) &&
          q.kind !== 'code_task' &&
          q.kind !== 'speaking' && (
            <h2 className="text-lg sm:text-xl font-extrabold dark:text-white break-words">{q.prompt}</h2>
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
            <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="listening-play-btn"
                onClick={() => speak(q.payload?.tts || '', 1)}
                className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-sm"
              >
                <Volume2 size={18} /> {speakingText === q.payload?.tts ? tr.playing : tr.listenBtn}
              </button>
              <button
                type="button"
                data-testid="listening-slow-btn"
                onClick={() => speak(q.payload?.tts || '', 0.8)}
                className="px-4 py-3 rounded-2xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 hover:border-indigo-400 text-indigo-700 dark:text-indigo-200 text-xs font-extrabold"
              >
                {tr.slowBtn}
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
                    curAns === opt
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-700 dark:text-slate-100 hover:border-emerald-300'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {q.kind === 'speaking' && (
          <DuoSpeakingPanel
            targetText={q.payload?.target_text || ''}
            lang={courseSlug === 'kyrgyz' ? 'ky' : 'en'}
            disabled={!!checkState?.checked}
            tr={tr}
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
                  curAns === opt
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-slate-700 dark:text-slate-100 hover:border-emerald-300'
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
                <div className="text-base sm:text-xl font-extrabold leading-relaxed text-slate-900 dark:text-white break-words">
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
                    className="inline-block mx-1 px-2.5 py-1 rounded-xl border-2 border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/40 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-700 outline-none font-mono font-extrabold text-center text-emerald-950 dark:text-emerald-200 text-base sm:text-lg align-baseline transition max-w-full"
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
                  placeholder={q.payload?.placeholder || tr.enterAnswer}
                  className="w-full p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white focus:border-emerald-600 outline-none font-bold text-base"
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
                      className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold text-xs"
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
              <div className="min-h-[56px] p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-wrap gap-2">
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
                    className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-slate-100 font-bold text-sm disabled:opacity-30"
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
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 dark:text-indigo-200'
                        : map[l]
                          ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 dark:text-slate-100'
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
                    className="w-full p-2.5 sm:p-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 dark:text-slate-100 hover:border-indigo-400 text-xs sm:text-sm font-bold break-words"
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
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-950 dark:text-emerald-100'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 text-rose-950 dark:text-rose-100'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="font-extrabold text-sm flex items-center gap-1.5">
                {checkState.isCorrect ? (
                  <>
                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0" /> {tr.greatXp}
                  </>
                ) : (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <XCircle size={18} className="text-rose-600 shrink-0" />
                    <span>{tr.wrongNeedExact}</span>
                    <code
                      data-testid="correct-answer-pill"
                      className="px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 font-mono font-extrabold text-sm shadow-sm"
                    >
                      {checkState.correctAnswer}
                    </code>
                    <span className="text-xs font-semibold opacity-80">{tr.repeatAtEnd}</span>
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
                {idx < queue.length - 1 ? tr.next : tr.finish}
              </button>
            </div>
            {checkState.explanation && (
              <div className="text-xs opacity-85">
                <span className="font-bold">{tr.explanation}</span> {checkState.explanation}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => setIdx((i) => i - 1)}
              className="px-4 py-3 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 dark:text-slate-200 text-xs font-bold disabled:opacity-40 shrink-0"
            >
              {tr.back}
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
                  ? tr.next
                  : tr.finishPlacement
                : q.kind === 'speaking' && !curAns
                  ? tr.recordVoiceFirst
                  : q.kind === 'code_task' && !curAns
                    ? tr.runTestsFirst
                    : tr.check}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
