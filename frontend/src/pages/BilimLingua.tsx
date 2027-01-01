import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BookOpen, Mic, Square, FileEdit, MessageCircle, GraduationCap,
  CheckCircle2, Search, Send, Sparkles, Activity, Volume2, Award, BookMarked, RotateCcw
} from 'lucide-react'
import client from '../api/client'
import { useLang, type Lang } from '../context/LangContext'
import { toast } from '../context/UIContext'
import IeltsSection from '../components/lingua/IeltsSection'
import GrammarGuide from '../components/lingua/GrammarGuide'

type MainTab = 'lessons' | 'grammar' | 'phonetics' | 'essay' | 'dialogue' | 'ielts'

const KY_CHARS = ['Ө', 'ө', 'Ү', 'ү', 'Ң', 'ң']
const WORD_RE = /[а-яА-ЯёЁөӨүҮңҢa-zA-Z0-9]+(?:[-'][а-яА-ЯёЁөӨүҮңҢa-zA-Z0-9]+)*/g

const TR: Record<Lang, {
  badge: string
  heading: string
  subtitle: string
  statCefr: string
  statLessons: string
  statEssays: string
  tabLessons: string
  tabGrammar: string
  tabPhonetics: string
  tabEssay: string
  tabDialogue: string
  tabIelts: string
  openLessonErr: string
  lessonCheckedToast: (c: number, total: number, score: number) => string
  checkLessonErr: string
  exercisesCount: (n: number) => string
  bestScore: (n: number) => string
  pickLessonHint: string
  checkLessonBtn: string
  resultLabel: string
  phoneticErr: string
  noMicInfo: string
  soundLabel: string
  referenceLabel: string
  hz: string
  examplesLabel: string
  pairLabel: string
  recordMicBtn: string
  stopAnalyzeBtn: string
  analyzing: string
  testSignalBtn: string
  recordingHint: (ph: string) => string
  levelLabel: string
  articulationAcc: string
  targetLabel: string
  spectrogramTitle: string
  essayEmptyErr: string
  essayScoredToast: (score: number, cefr: string) => string
  essayErr: string
  essayPlaceholder: string
  wordsLabel: string
  checkingBtn: string
  evaluateEssayBtn: string
  totalLabel: string
  cefrLevelLabel: string
  critContent: string
  critStructure: string
  critLexicon: string
  critHarmony: string
  critSyntax: string
  textRemarks: string
  startScenErr: string
  sendReplyErr: string
  roleDialogues: (n: number) => string
  vocabCards: (n: number) => string
  chooseScenario: string
  restartBtn: string
  chooseScenarioHint: string
  politenessLabel: string
  markersLabel: string
  hintLabel: string
  quickKyLetters: string
  replyPlaceholderScen: (title: string) => string
  replyPlaceholderEmpty: string
  sendBtn: string
  vocabSearchPh: string
  listModeBtn: string
  flashModeBtn: string
  allCategories: string
  translationLabel: string
  tapToFlip: string
  speakTitle: string
}> = {
  ru: {
    badge: 'BilimLingua · Кыргыз тили & Кыргызтест',
    heading: 'BilimLingua: Кыргызтест & English IELTS Academic',
    subtitle: 'Фонетика (ө, ү, ң — анализ формант F1/F2), проверка эссе A1–C1, живые диалоги, словарь, а также полноценные тесты уровня A1–C2 и экзамены IELTS (English & Кыргызтест).',
    statCefr: 'CEFR',
    statLessons: 'Уроков',
    statEssays: 'Эссе',
    tabLessons: 'Уроки',
    tabGrammar: 'Грамматика',
    tabPhonetics: 'Фонетика F1/F2',
    tabEssay: 'Эссе (Кыргызтест)',
    tabDialogue: 'Диалоги и словарь',
    tabIelts: 'Кыргызтест / IELTS',
    openLessonErr: 'Не удалось открыть урок',
    lessonCheckedToast: (c, total, score) => `Урок проверен: ${c}/${total} (${score}%)`,
    checkLessonErr: 'Ошибка проверки урока',
    exercisesCount: (n) => `Упражнений: ${n}`,
    bestScore: (n) => ` · Лучший: ${n}%`,
    pickLessonHint: 'Выберите урок слева, чтобы изучить теорию и пройти упражнения.',
    checkLessonBtn: 'Проверить урок',
    resultLabel: 'Результат',
    phoneticErr: 'Ошибка акустического анализа',
    noMicInfo: 'Нет доступа к микрофону — используйте кнопку «Тестовый сигнал»',
    soundLabel: 'Звук',
    referenceLabel: 'Эталон',
    hz: 'Гц',
    examplesLabel: 'Примеры',
    pairLabel: 'Пара',
    recordMicBtn: 'Записать с микрофона',
    stopAnalyzeBtn: 'Стоп и анализ',
    analyzing: 'Анализ…',
    testSignalBtn: 'Тестовый сигнал',
    recordingHint: (ph) => `🎙️ Идёт запись — тяните звук [${ph}] 1–1.5 секунды…`,
    levelLabel: 'Уровень',
    articulationAcc: 'Точность артикуляции',
    targetLabel: 'цель',
    spectrogramTitle: 'Спектрограмма сигнала',
    essayEmptyErr: 'Напишите текст эссе перед проверкой',
    essayScoredToast: (score, cefr) => `Эссе оценено: ${score}/25 (${cefr})`,
    essayErr: 'Ошибка оценки эссе',
    essayPlaceholder: 'Кыргыз тилинде эссе жазыңыз (минимум 50–80 сөз)...',
    wordsLabel: 'Слов',
    checkingBtn: 'Проверяю…',
    evaluateEssayBtn: 'Оценить эссе',
    totalLabel: 'Итог',
    cefrLevelLabel: 'Уровень',
    critContent: 'Содержание',
    critStructure: 'Структура',
    critLexicon: 'Лексика',
    critHarmony: 'Сингармонизм',
    critSyntax: 'Синтаксис',
    textRemarks: 'Конкретные замечания по тексту:',
    startScenErr: 'Не удалось запустить сценарий',
    sendReplyErr: 'Ошибка отправки реплики',
    roleDialogues: (n) => `Ролевые диалоги (${n})`,
    vocabCards: (n) => `Словарь и карточки (${n})`,
    chooseScenario: 'Выберите сценарий',
    restartBtn: 'Начать заново',
    chooseScenarioHint: 'Выберите сценарий выше, чтобы начать живой диалог.',
    politenessLabel: 'Вежливость',
    markersLabel: 'Маркеры',
    hintLabel: 'Подсказка',
    quickKyLetters: 'Быстрая вставка кыргызских букв',
    replyPlaceholderScen: (title) => `Ответ по сценарию «${title}» на кыргызском...`,
    replyPlaceholderEmpty: 'Сначала выберите сценарий выше...',
    sendBtn: 'Отправить',
    vocabSearchPh: 'Поиск по кыргызскому, русскому или английскому слову...',
    listModeBtn: '📋 Список',
    flashModeBtn: '🃏 Режим карточек',
    allCategories: 'Все категории',
    translationLabel: 'Перевод',
    tapToFlip: 'Нажми, чтобы перевернуть',
    speakTitle: 'Озвучить',
  },
  kg: {
    badge: 'BilimLingua · Кыргыз тили & Кыргызтест',
    heading: 'BilimLingua: Кыргызтест & English IELTS Academic',
    subtitle: 'Фонетика (ө, ү, ң — F1/F2 форманттык талдоо), A1–C1 эссе текшерүү, жандуу диалогдор, сөздүк, ошондой эле A1–C2 деңгээл тесттери жана IELTS / Кыргызтест сынактары.',
    statCefr: 'CEFR',
    statLessons: 'Сабактар',
    statEssays: 'Эсселер',
    tabLessons: 'Сабактар',
    tabGrammar: 'Грамматика',
    tabPhonetics: 'Фонетика F1/F2',
    tabEssay: 'Эссе (Кыргызтест)',
    tabDialogue: 'Диалогдор жана сөздүк',
    tabIelts: 'Кыргызтест / IELTS',
    openLessonErr: 'Сабак ачылган жок',
    lessonCheckedToast: (c, total, score) => `Сабак текшерилди: ${c}/${total} (${score}%)`,
    checkLessonErr: 'Сабакты текшерүүдө ката кетти',
    exercisesCount: (n) => `Көнүгүүлөр: ${n}`,
    bestScore: (n) => ` · Эң мыкты: ${n}%`,
    pickLessonHint: 'Теорияны окуп, көнүгүүлөрдү аткаруу үчүн сол жактан сабак тандаңыз.',
    checkLessonBtn: 'Сабакты текшерүү',
    resultLabel: 'Жыйынтык',
    phoneticErr: 'Акустикалык талдоодо ката кетти',
    noMicInfo: 'Микрофонго уруксат жок — «Сынак сигналы» баскычын колдонуңуз',
    soundLabel: 'Тыбыш',
    referenceLabel: 'Эталон',
    hz: 'Гц',
    examplesLabel: 'Мисалдар',
    pairLabel: 'Жуп сөз',
    recordMicBtn: 'Микрофондон жаздыруу',
    stopAnalyzeBtn: 'Токтотуу жана талдоо',
    analyzing: 'Талданууда…',
    testSignalBtn: 'Сынак сигналы',
    recordingHint: (ph) => `🎙️ Жаздырылууда — [${ph}] тыбышын 1–1.5 секунда созуп айтыңыз…`,
    levelLabel: 'Деңгээл',
    articulationAcc: 'Артикуляция тактыгы',
    targetLabel: 'максат',
    spectrogramTitle: 'Сигнал спектрограммасы',
    essayEmptyErr: 'Текшерүүдөн мурун эссе текстин жазыңыз',
    essayScoredToast: (score, cefr) => `Эссе бааланды: ${score}/25 (${cefr})`,
    essayErr: 'Эссени баалоодо ката кетти',
    essayPlaceholder: 'Кыргыз тилинде эссе жазыңыз (кеминде 50–80 сөз)...',
    wordsLabel: 'Сөздөр',
    checkingBtn: 'Текшерилүүдө…',
    evaluateEssayBtn: 'Эссени баалоо',
    totalLabel: 'Жыйынтык',
    cefrLevelLabel: 'Деңгээл',
    critContent: 'Мазмуну',
    critStructure: 'Түзүлүшү',
    critLexicon: 'Сөз байлыгы',
    critHarmony: 'Үндөштүк мыйзамы',
    critSyntax: 'Синтаксис',
    textRemarks: 'Текст боюнча так эскертүүлөр:',
    startScenErr: 'Сценарий иштетилген жок',
    sendReplyErr: 'Жоопту жөнөтүүдө ката кетти',
    roleDialogues: (n) => `Ролдук диалогдор (${n})`,
    vocabCards: (n) => `Сөздүк жана карточкалар (${n})`,
    chooseScenario: 'Сценарий тандаңыз',
    restartBtn: 'Кайра баштоо',
    chooseScenarioHint: 'Жандуу диалог баштоо үчүн жогорудан сценарий тандаңыз.',
    politenessLabel: 'Сылыктык',
    markersLabel: 'Сылык белгилер',
    hintLabel: 'Кеңеш',
    quickKyLetters: 'Кыргыз тамгаларын тез киргизүү',
    replyPlaceholderScen: (title) => `«${title}» сценарийи боюнча кыргызча жооп жазыңыз...`,
    replyPlaceholderEmpty: 'Алгач жогорудан сценарий тандаңыз...',
    sendBtn: 'Жөнөтүү',
    vocabSearchPh: 'Кыргызча, орусча же англисче сөз издөө...',
    listModeBtn: '📋 Тизме',
    flashModeBtn: '🃏 Карточка режими',
    allCategories: 'Бардык категориялар',
    translationLabel: 'Котормо',
    tapToFlip: 'Аударуу үчүн басыңыз',
    speakTitle: 'Үн менен угуу',
  },
  en: {
    badge: 'BilimLingua · Kyrgyz Language & Kyrgyztest',
    heading: 'BilimLingua: Kyrgyztest & English IELTS Academic',
    subtitle: 'Phonetics (ө, ү, ң — F1/F2 formant analysis), A1–C1 essay scoring, live dialogues, vocabulary flashcards, plus full A1–C2 placement tests and IELTS / Kyrgyztest mock exams.',
    statCefr: 'CEFR',
    statLessons: 'Lessons',
    statEssays: 'Essays',
    tabLessons: 'Lessons',
    tabGrammar: 'Grammar',
    tabPhonetics: 'Phonetics F1/F2',
    tabEssay: 'Essay (Kyrgyztest)',
    tabDialogue: 'Dialogues & Vocab',
    tabIelts: 'Kyrgyztest / IELTS',
    openLessonErr: 'Failed to open lesson',
    lessonCheckedToast: (c, total, score) => `Lesson checked: ${c}/${total} (${score}%)`,
    checkLessonErr: 'Failed to check lesson',
    exercisesCount: (n) => `Exercises: ${n}`,
    bestScore: (n) => ` · Best: ${n}%`,
    pickLessonHint: 'Select a lesson on the left to study the theory and complete exercises.',
    checkLessonBtn: 'Check lesson',
    resultLabel: 'Result',
    phoneticErr: 'Acoustic analysis failed',
    noMicInfo: 'Microphone access denied — use the "Test signal" button instead',
    soundLabel: 'Sound',
    referenceLabel: 'Target',
    hz: 'Hz',
    examplesLabel: 'Examples',
    pairLabel: 'Minimal pair',
    recordMicBtn: 'Record from microphone',
    stopAnalyzeBtn: 'Stop & analyze',
    analyzing: 'Analyzing…',
    testSignalBtn: 'Test signal',
    recordingHint: (ph) => `🎙️ Recording — sustain the [${ph}] sound for 1–1.5 seconds…`,
    levelLabel: 'Level',
    articulationAcc: 'Articulation accuracy',
    targetLabel: 'target',
    spectrogramTitle: 'Signal Spectrogram',
    essayEmptyErr: 'Write your essay before submitting',
    essayScoredToast: (score, cefr) => `Essay scored: ${score}/25 (${cefr})`,
    essayErr: 'Failed to evaluate essay',
    essayPlaceholder: 'Write an essay in Kyrgyz (minimum 50–80 words)...',
    wordsLabel: 'Words',
    checkingBtn: 'Evaluating…',
    evaluateEssayBtn: 'Evaluate essay',
    totalLabel: 'Total',
    cefrLevelLabel: 'Level',
    critContent: 'Content',
    critStructure: 'Structure',
    critLexicon: 'Vocabulary',
    critHarmony: 'Vowel harmony',
    critSyntax: 'Syntax',
    textRemarks: 'Specific text notes:',
    startScenErr: 'Failed to start scenario',
    sendReplyErr: 'Failed to send reply',
    roleDialogues: (n) => `Role-play dialogues (${n})`,
    vocabCards: (n) => `Vocabulary & flashcards (${n})`,
    chooseScenario: 'Choose a scenario',
    restartBtn: 'Restart',
    chooseScenarioHint: 'Select a scenario above to start a live dialogue.',
    politenessLabel: 'Politeness',
    markersLabel: 'Markers',
    hintLabel: 'Tip',
    quickKyLetters: 'Quick Kyrgyz letter buttons',
    replyPlaceholderScen: (title) => `Reply in Kyrgyz for "${title}"...`,
    replyPlaceholderEmpty: 'Select a scenario above first...',
    sendBtn: 'Send',
    vocabSearchPh: 'Search Kyrgyz, Russian, or English word...',
    listModeBtn: '📋 List',
    flashModeBtn: '🃏 Flashcards',
    allCategories: 'All categories',
    translationLabel: 'Translation',
    tapToFlip: 'Tap to flip',
    speakTitle: 'Pronounce',
  },
}

function countWords(text: string): number {
  const m = text.match(WORD_RE)
  return m ? m.length : 0
}

function downsampleTo16k(input: Float32Array[], srcRate: number): number[] {
  const totalLen = input.reduce((acc, a) => acc + a.length, 0)
  if (!totalLen) return []
  const merged = new Float32Array(totalLen)
  let off = 0
  for (const chunk of input) {
    merged.set(chunk, off)
    off += chunk.length
  }
  const targetRate = 16000
  if (srcRate <= targetRate + 100) {
    return Array.from(merged)
  }
  const ratio = srcRate / targetRate
  const outLen = Math.floor(merged.length / ratio)
  const out = new Array<number>(outLen)
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(merged.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += merged[j]
    out[i] = sum / Math.max(1, end - start)
  }
  return out
}

function extractLoudestWindow(samples: number[], sampleRate = 16000): { window: number[]; voicedMs: number } {
  if (samples.length === 0) return { window: [], voicedMs: 0 }
  const frameLen = Math.floor(sampleRate * 0.02)
  let voicedFrames = 0
  for (let i = 0; i + frameLen <= samples.length; i += frameLen) {
    let e = 0
    for (let j = 0; j < frameLen; j++) e += samples[i + j] * samples[i + j]
    if (Math.sqrt(e / frameLen) > 0.008) voicedFrames++
  }
  const voicedMs = voicedFrames * 20
  const winLen = Math.floor(sampleRate * 0.55)
  if (samples.length <= winLen) return { window: samples, voicedMs: Math.max(voicedMs, Math.round((samples.length / sampleRate) * 1000)) }
  const hop = Math.floor(sampleRate * 0.04)
  let bestStart = 0
  let bestEnergy = -1
  for (let st = 0; st + winLen <= samples.length; st += hop) {
    let energy = 0
    for (let j = 0; j < winLen; j++) energy += samples[st + j] * samples[st + j]
    if (energy > bestEnergy) {
      bestEnergy = energy
      bestStart = st
    }
  }
  return { window: samples.slice(bestStart, bestStart + winLen), voicedMs }
}

export default function BilimLingua() {
  const { lang } = useLang()
  const tr = TR[lang] || TR.ru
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
  const [micLevel, setMicLevel] = useState(0)
  const [analyzingPh, setAnalyzingPh] = useState(false)
  const [phRes, setPhRes] = useState<any>(null)
  const [spec, setSpec] = useState<any>(null)
  const recRef = useRef<{ ctx: AudioContext; stream: MediaStream; chunks: Float32Array[]; t0: number } | null>(null)

  // Essay
  const [topics, setTopics] = useState<any[]>([])
  const [essayTopic, setEssayTopic] = useState('')
  const [essayText, setEssayText] = useState('')
  const [essayBusy, setEssayBusy] = useState(false)
  const [essayRes, setEssayRes] = useState<any>(null)

  // Dialogue & Vocabulary
  const [dlgSubTab, setDlgSubTab] = useState<'chat' | 'vocab'>('chat')
  const [scenarios, setScenarios] = useState<any[]>([])
  const [activeScen, setActiveScen] = useState<any>(null)
  const [chatLog, setChatLog] = useState<Array<{
    role: 'tutor' | 'user'
    ky: string
    ru?: string
    en?: string
    score?: number
    breakdown?: string
    affixes?: string[]
    notes?: string[]
    prompt?: string
  }>>([])
  const [stepNum, setStepNum] = useState(2)
  const [replyText, setReplyText] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const chatBoxRef = useRef<HTMLDivElement | null>(null)
  const [vocabQ, setVocabQ] = useState('')
  const [vocabCat, setVocabCat] = useState<string>('all')
  const [vocab, setVocab] = useState<any[]>([])
  const [flashMode, setFlashMode] = useState(false)
  const [flippedIdx, setFlippedIdx] = useState<Record<number, boolean>>({})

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
      toast(tr.openLessonErr, 'error')
    }
  }

  const submitLesson = async () => {
    if (!activeLesson) return
    try {
      const r = await client.post(`/lingua/lessons/${activeLesson.id}/complete/`, { answers: lessonAnswers })
      setLessonRes(r.data)
      toast(tr.lessonCheckedToast(r.data.correct_count, r.data.total, Math.round(r.data.score)), 'success')
      client.get('/lingua/lessons/').then(res => setLessons(Array.isArray(res.data) ? res.data : [])).catch(() => {})
      loadProgress()
    } catch (e: any) {
      toast(e?.response?.data?.error || tr.checkLessonErr, 'error')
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
      toast(e?.response?.data?.error || tr.phoneticErr, 'error')
    } finally {
      setAnalyzingPh(false)
    }
  }

  const startMicRecord = async () => {
    if (!selPhoneme) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      })
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      const ctx = new AudioCtx()
      if (ctx.state === 'suspended') await ctx.resume()
      const src = ctx.createMediaStreamSource(stream)
      const proc = ctx.createScriptProcessor(2048, 1, 1)
      const chunks: Float32Array[] = []
      proc.onaudioprocess = ev => {
        const ch = ev.inputBuffer.getChannelData(0)
        chunks.push(new Float32Array(ch))
        let sum = 0
        for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i]
        const rms = Math.sqrt(sum / ch.length)
        setMicLevel(Math.min(100, Math.round(rms * 350)))
      }
      src.connect(proc)
      proc.connect(ctx.destination)
      recRef.current = { ctx, stream, chunks, t0: performance.now() }
      setRecording(true)
    } catch {
      toast(tr.noMicInfo, 'info')
    }
  }

  const stopMicRecord = async () => {
    const rec = recRef.current
    if (!rec || !selPhoneme) return
    recRef.current = null
    setRecording(false)
    setMicLevel(0)
    const sr = rec.ctx.sampleRate || 48000
    rec.stream.getTracks().forEach(t => t.stop())
    try { await rec.ctx.close() } catch {}
    const pcm16 = downsampleTo16k(rec.chunks, sr)
    const { window: voicedWin, voicedMs } = extractLoudestWindow(pcm16, 16000)
    await runPhoneticAnalysis(selPhoneme.phoneme, voicedWin, 16000, Math.max(voicedMs, 180))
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
      toast(tr.essayEmptyErr, 'error')
      return
    }
    setEssayBusy(true)
    try {
      const matchedTopic = topics.find(tp => tp.title_ky === essayTopic)
      const r = await client.post('/lingua/essay/evaluate/', {
        essay_text: essayText,
        topic: essayTopic,
        target_level: matchedTopic?.level || '',
      })
      setEssayRes(r.data)
      toast(tr.essayScoredToast(r.data.total_score, r.data.cefr_level), 'success')
      loadProgress()
    } catch (e: any) {
      toast(e?.response?.data?.error || tr.essayErr, 'error')
    } finally {
      setEssayBusy(false)
    }
  }

  // --- Dialogue ---
  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight
    }
  }, [chatLog])

  const startDialogue = async (sc: any) => {
    try {
      const r = await client.get(`/lingua/dialogue/scenarios/${sc.id}/start/`)
      setActiveScen(sc)
      setStepNum(2)
      setChatLog([{
        role: 'tutor',
        ky: r.data.tutor_reply_ky || r.data.greeting_ky || 'Саламатсызбы!',
        ru: r.data.tutor_reply_ru || r.data.greeting_ru,
        en: r.data.tutor_reply_en || r.data.greeting_en,
        prompt: r.data.next_step_prompt_ky,
      }])
    } catch {
      toast(tr.startScenErr, 'error')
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
          en: r.data.tutor_reply_en,
          score: r.data.politeness_score,
          breakdown: r.data.politeness_breakdown,
          affixes: r.data.politeness_affixes_found,
          notes: r.data.vocabulary_notes,
          prompt: r.data.next_step_prompt_ky,
        },
      ])
      loadProgress()
    } catch (e: any) {
      toast(e?.response?.data?.error || tr.sendReplyErr, 'error')
    } finally {
      setChatBusy(false)
    }
  }

  const speakWord = (text: string) => {
    try {
      if (!('speechSynthesis' in window)) return
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'ky-KG'
      u.rate = 0.9
      window.speechSynthesis.speak(u)
    } catch {}
  }

  const wordCount = countWords(essayText)

  return (
    <div className="max-w-6xl mx-auto space-y-5 page-enter">
      {/* Шапка BilimLingua */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-700 to-indigo-800 p-4 sm:p-6 text-white shadow-lg overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold mb-2">
              <Sparkles size={13} /> {tr.badge}
            </div>
            <h1 className="text-xl sm:text-3xl font-display font-extrabold leading-tight">
              {tr.heading}
            </h1>
            <p className="text-white/85 text-xs sm:text-sm mt-1 max-w-2xl">
              {tr.subtitle}
            </p>
          </div>
          {progress && (
            <div className="w-full md:w-auto grid grid-cols-3 gap-2 bg-white/10 backdrop-blur rounded-2xl p-3 text-center shrink-0">
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-extrabold truncate" title={String(progress.cefr_level || '')}>
                  {String(progress.cefr_level || 'A1').split(' ')[0]}
                </div>
                <div className="text-[10px] text-white/80">{tr.statCefr}</div>
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-extrabold">{progress.lessons_completed ?? 0}</div>
                <div className="text-[10px] text-white/80">{tr.statLessons}</div>
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-extrabold">{progress.essays_evaluated ?? 0}</div>
                <div className="text-[10px] text-white/80">{tr.statEssays}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Главные вкладки */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {([
          ['lessons', tr.tabLessons, BookOpen],
          ['grammar', tr.tabGrammar, BookMarked],
          ['phonetics', tr.tabPhonetics, Mic],
          ['essay', tr.tabEssay, FileEdit],
          ['dialogue', tr.tabDialogue, MessageCircle],
          ['ielts', tr.tabIelts, GraduationCap],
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
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'en' ? (l.title_en || l.title_ru) : l.title_ru}
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
                  {tr.exercisesCount(l.exercise_count)}{l.best_score != null ? tr.bestScore(Math.round(l.best_score)) : ''}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
            {!activeLesson ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr.pickLessonHint}
              </div>
            ) : (
              <>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">{activeLesson.title_ky}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'en' ? (activeLesson.title_en || activeLesson.title_ru) : activeLesson.title_ru}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2 text-sm text-slate-800 dark:text-slate-200">
                  <p>{activeLesson.theory_ky}</p>
                  {lang === 'en' && activeLesson.theory_en ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{activeLesson.theory_en}</p>
                  ) : activeLesson.theory_ru && lang !== 'kg' ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{activeLesson.theory_ru}</p>
                  ) : null}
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
                  {tr.checkLessonBtn}
                </button>
                {lessonRes && (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    {tr.resultLabel}: {lessonRes.correct_count} / {lessonRes.total} ({Math.round(lessonRes.score)}%)
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 1.5 ГРАММАТИКА (СХЕМЫ И ПРИМЕРЫ) */}
      {tab === 'grammar' && <GrammarGuide />}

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
                    {tr.soundLabel} [{selPhoneme.phoneme}] — {selPhoneme.name_ky}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {tr.referenceLabel}: F1 = {selPhoneme.f1_target} {tr.hz} · F2 = {selPhoneme.f2_target} {tr.hz} · {selPhoneme.lip_rounding}
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                    {tr.examplesLabel}: <b>{selPhoneme.example_word}</b> · {tr.pairLabel}: {selPhoneme.minimal_pair}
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
                      <Mic size={15} /> {tr.recordMicBtn}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopMicRecord}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 animate-pulse"
                    >
                      <Square size={14} /> {tr.stopAnalyzeBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={analyzingPh || recording}
                    onClick={testPhonemeSample}
                    data-testid="phonetics-test-btn"
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Activity size={15} /> {analyzingPh ? tr.analyzing : tr.testSignalBtn}
                  </button>
                </div>
              </div>

              {recording && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-300">
                    <span>{tr.recordingHint(selPhoneme.phoneme)}</span>
                    <span>{tr.levelLabel}: {micLevel}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-rose-200 dark:bg-rose-900 overflow-hidden">
                    <div className="h-full bg-rose-600 transition-all duration-75" style={{ width: `${Math.max(4, micLevel)}%` }} />
                  </div>
                </div>
              )}

              {phRes && (
                <div className="grid md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">{tr.articulationAcc}</span>
                        {phRes.verdict && <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{phRes.verdict}</div>}
                      </div>
                      <span className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">{Math.round(phRes.match_score ?? 0)}%</span>
                    </div>
                    {phRes.formants && (
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/60">
                          F1: <b>{Math.round(phRes.formants.f1_measured)} {tr.hz}</b> ({tr.targetLabel} {Math.round(phRes.formants.f1_target)})
                        </div>
                        <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/60">
                          F2: <b>{Math.round(phRes.formants.f2_measured)} {tr.hz}</b> ({tr.targetLabel} {Math.round(phRes.formants.f2_target)})
                        </div>
                      </div>
                    )}
                    {(() => {
                      const adv = phRes.articulation || phRes.feedback || {}
                      const text =
                        lang === 'kg'
                          ? (adv.articulatory_advice_ky || adv.articulatory_advice_ru)
                          : lang === 'en'
                            ? (adv.articulatory_advice_en || adv.articulatory_advice_ru)
                            : adv.articulatory_advice_ru
                      return text ? <p className="text-xs text-slate-700 dark:text-slate-300">{text}</p> : null
                    })()}
                    {phRes.minimal_pair_distinction && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{phRes.minimal_pair_distinction}</p>
                    )}
                  </div>

                  {spec?.power_spectrum && (
                    <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2">
                      <div className="text-xs font-bold text-emerald-400">{tr.spectrogramTitle}</div>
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
            placeholder={tr.essayPlaceholder}
            className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">{tr.wordsLabel}: <b>{wordCount}</b></span>
            <button
              type="button"
              disabled={essayBusy}
              data-testid="lingua-essay-submit"
              onClick={evaluateEssay}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
            >
              <Award size={16} /> {essayBusy ? tr.checkingBtn : tr.evaluateEssayBtn}
            </button>
          </div>

          {essayRes && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3" data-testid="lingua-essay-result">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {tr.totalLabel}: {essayRes.total_score} / {essayRes.max_score ?? 25} · {tr.cefrLevelLabel} <span className="text-emerald-600 dark:text-emerald-400">{essayRes.cefr_level}</span>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 font-bold">
                  {tr.wordsLabel}: {essayRes.word_count}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs text-center">
                {[
                  [tr.critContent, essayRes.score_content],
                  [tr.critStructure, essayRes.score_structure],
                  [tr.critLexicon, essayRes.score_lexicon],
                  [tr.critHarmony, essayRes.score_harmony],
                  [tr.critSyntax, essayRes.score_syntax],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border dark:border-slate-700">
                    <div className="text-base font-extrabold text-indigo-600 dark:text-indigo-400">{val}/5</div>
                    <div className="text-[11px] text-slate-500">{lbl}</div>
                  </div>
                ))}
              </div>
              {essayRes.criteria_explanations && (
                <div className="grid sm:grid-cols-2 gap-2 text-xs">
                  {([
                    [tr.critContent, essayRes.criteria_explanations.content],
                    [tr.critStructure, essayRes.criteria_explanations.structure],
                    [tr.critLexicon, essayRes.criteria_explanations.lexicon],
                    [tr.critHarmony, essayRes.criteria_explanations.harmony],
                    [tr.critSyntax, essayRes.criteria_explanations.syntax],
                  ] as [string, string][]).filter(([, v]) => Boolean(v)).map(([lbl, text]) => (
                    <div key={lbl} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="font-bold text-slate-900 dark:text-white mb-0.5">{lbl}</div>
                      <div className="text-slate-600 dark:text-slate-300">{text}</div>
                    </div>
                  ))}
                </div>
              )}
              {(essayRes.highlighted_errors || []).length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-rose-700 dark:text-rose-400">{tr.textRemarks}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {essayRes.highlighted_errors.map((err: any, idx: number) => (
                      <div
                        key={idx}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] border ${
                          err.color === 'red'
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        <b>{err.word}:</b> {err.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDlgSubTab('chat')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                dlgSubTab === 'chat'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <MessageCircle size={14} /> {tr.roleDialogues(scenarios.length)}
            </button>
            <button
              type="button"
              onClick={() => setDlgSubTab('vocab')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                dlgSubTab === 'vocab'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Volume2 size={14} /> {tr.vocabCards(vocab.length)}
            </button>
          </div>

          {dlgSubTab === 'chat' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm dark:text-white flex items-center gap-2">
                  <MessageCircle size={16} className="text-emerald-600" /> {tr.chooseScenario}
                </h3>
                {activeScen && (
                  <button
                    type="button"
                    onClick={() => startDialogue(activeScen)}
                    className="text-xs font-bold text-slate-500 hover:text-emerald-600 flex items-center gap-1"
                  >
                    <RotateCcw size={13} /> {tr.restartBtn}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {scenarios.map(sc => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => startDialogue(sc)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      activeScen?.id === sc.id
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    {sc.title_ky}
                  </button>
                ))}
              </div>
              <div
                ref={chatBoxRef}
                className="h-80 overflow-y-auto p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-3 text-xs"
              >
                {chatLog.length === 0 ? (
                  <div className="text-slate-400 text-center py-20">{tr.chooseScenarioHint}</div>
                ) : (
                  chatLog.map((m, i) => {
                    const subText = lang === 'en' ? (m.en || m.ru) : lang === 'ru' ? m.ru : undefined
                    return (
                      <div
                        key={i}
                        className={`p-3 rounded-2xl max-w-[88%] space-y-1.5 ${
                          m.role === 'user'
                            ? 'ml-auto bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white shadow-sm'
                        }`}
                      >
                        <div className="font-semibold text-sm leading-snug">{m.ky}</div>
                        {subText && <div className="text-[11px] opacity-75">{subText}</div>}
                        {m.score != null && (
                          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                m.score >= 80
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                  : m.score >= 50
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                              }`}>
                                {tr.politenessLabel}: {Math.round(m.score)}%
                              </span>
                              {m.affixes && m.affixes.length > 0 && (
                                <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                  {tr.markersLabel}: {m.affixes.join(', ')}
                                </span>
                              )}
                            </div>
                            {m.breakdown && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">{m.breakdown}</div>
                            )}
                            {m.notes && m.notes.length > 0 && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {m.notes.slice(0, 3).join(' · ')}
                              </div>
                            )}
                          </div>
                        )}
                        {m.prompt && (
                          <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold pt-0.5">
                            👉 {tr.hintLabel}: {m.prompt}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {KY_CHARS.map(ch => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setReplyText(prev => prev + ch)}
                    className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold text-xs"
                  >
                    {ch}
                  </button>
                ))}
                <span className="text-[11px] text-slate-400 ml-1">{tr.quickKyLetters}</span>
              </div>
              <div className="flex gap-2">
                <input
                  value={replyText}
                  onChange={e => setReplyText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendDialogueReply()}
                  placeholder={
                    activeScen
                      ? tr.replyPlaceholderScen(activeScen.title_ky)
                      : tr.replyPlaceholderEmpty
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm dark:text-white"
                />
                <button
                  type="button"
                  disabled={chatBusy || !activeScen}
                  onClick={sendDialogueReply}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send size={14} /> {tr.sendBtn}
                </button>
              </div>
            </div>
          )}

          {dlgSubTab === 'vocab' && (() => {
            const categories = ['all', ...Array.from(new Set(vocab.map((w: any) => w.category).filter(Boolean)))]
            const filtered = vocabCat === 'all' ? vocab : vocab.filter((w: any) => w.category === vocabCat)
            return (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search size={14} className="absolute left-3 top-3 text-slate-400" />
                    <input
                      value={vocabQ}
                      onChange={e => setVocabQ(e.target.value)}
                      placeholder={tr.vocabSearchPh}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => { setFlashMode(f => !f); setFlippedIdx({}) }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                      flashMode
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {flashMode ? tr.listModeBtn : tr.flashModeBtn}
                  </button>
                </div>

                {categories.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {categories.slice(0, 10).map(cat => (
                      <button
                        key={String(cat)}
                        type="button"
                        onClick={() => setVocabCat(String(cat))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                          vocabCat === cat
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {cat === 'all' ? tr.allCategories : String(cat)}
                      </button>
                    ))}
                  </div>
                )}

                {flashMode ? (
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                    {filtered.slice(0, 60).map((w: any, i: number) => {
                      const flipped = !!flippedIdx[i]
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setFlippedIdx(p => ({ ...p, [i]: !p[i] }))}
                          className={`p-4 rounded-2xl border text-left transition min-h-[108px] flex flex-col justify-between ${
                            flipped
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-400'
                              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            {flipped ? tr.translationLabel : tr.tapToFlip}
                          </div>
                          {!flipped ? (
                            <div className="text-base font-extrabold text-slate-900 dark:text-white">{w.ky}</div>
                          ) : (
                            <div>
                              <div className="text-sm font-bold text-indigo-700 dark:text-indigo-300">{w.ru}</div>
                              <div className="text-xs text-slate-500">{w.en}</div>
                            </div>
                          )}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2 max-h-[420px] overflow-y-auto pr-1 text-xs">
                    {filtered.slice(0, 100).map((w: any, i: number) => (
                      <div key={i} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 dark:text-white">{w.ky}</div>
                          <div className="text-slate-600 dark:text-slate-300">{w.ru} <span className="text-slate-400">· {w.en}</span></div>
                        </div>
                        <button
                          type="button"
                          title={tr.speakTitle}
                          onClick={() => speakWord(w.ky)}
                          className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-indigo-600 hover:bg-indigo-50 shrink-0"
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      )}

      {/* 5. КЫРГЫЗТЕСТ / IELTS-KY */}
      {tab === 'ielts' && <IeltsSection onMutate={loadProgress} />}
    </div>
  )
}
