import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import client from '../api/client'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'
import { Trash2, Save, GripVertical, Type, FileText, Presentation, FlaskConical, Code2, PenTool, Video, Eye, BookOpen, Sparkles, Upload, Copy, Loader2 } from 'lucide-react'
import { AI_FEATURES } from '../utils/features'
import InlineFileReader from '../components/InlineFileReader'

type Block = { id: string, type: string, data: any }

export default function LessonBuilder() {
  const { t } = useLang()
  const { id } = useParams()
  const nav = useNavigate()
  const isNew = !id || id === 'new'
  // привязка создаваемого контента к редактируемому уроку; путь возврата для «Открыть ↗»
  const lessonLinkId = (!isNew && id && id !== 'new') ? id : null
  const fromPath = isNew ? '/lessons/new' : `/lessons/${id}/edit`
  const withFrom = (to: string) => `${to}?from=${encodeURIComponent(fromPath)}`
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  // публичность урока: приватный = только внутри платформы, публичный = всем по ссылке (и гостям)
  const [isPublic, setIsPublic] = useState(false)
  const [subject, setSubject] = useState<any>(null)
  const [fromSubject, setFromSubject] = useState('')
  const [subjects, setSubjects] = useState<any[]>([])
  const [subjectsLoading, setSubjectsLoading] = useState(true)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)
  const [blocks, setBlocks] = useState<Block[]>([{ id: '1', type: 'text', data: { title: 'Введение', content: '' } }])
  const [options, setOptions] = useState({ files: [], presentations: [], tests: [], codes: [], words: [] } as any)
  const [quickWordTitle, setQuickWordTitle] = useState('')
  const [preview, setPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [inlineSubjectName, setInlineSubjectName] = useState('')
  // refs чтобы beforeunload не зависел от deps
  const titleRef = useRef(title); const descRef = useRef(desc); const subjectRef = useRef(subject); const blocksRef = useRef(blocks)
  useEffect(() => { titleRef.current = title }, [title]); useEffect(() => { descRef.current = desc }, [desc]); useEffect(() => { subjectRef.current = subject }, [subject]); useEffect(() => { blocksRef.current = blocks }, [blocks])

  const loadSubjects = () => {
    setSubjectsLoading(true); setSubjectsError(null)
    client.get('/subjects/').then(r => {
      const arr = Array.isArray(r.data) ? r.data : r.data.results || []; setSubjects(arr)
      if (arr.length === 0) setSubjectsError(null) // пусто — не ошибка, покажем inline создание
    }).catch((e: any) => {
      const msg = e?.response?.status === 429 ? 'Слишком много запросов — подожди пару секунд' : (e?.message || 'Не удалось загрузить предметы')
      setSubjectsError(msg); toast(msg, 'error')
    }).finally(() => setSubjectsLoading(false))
  }
  const [optsLoading, setOptsLoading] = useState(true)
  // догружаем ВСЕ страницы (PAGE_SIZE=20 резал списки — старые элементы «пропадали»)
  const fetchAll = async (url: string) => {
    const out: any[] = []
    let next: string | null = url
    let guard = 0
    while (next && guard < 10) {
      guard++
      const r: any = await client.get(next)
      const d: any = r.data
      if (Array.isArray(d)) { out.push(...d); break }
      out.push(...(d.results || []))
      next = d.next || null
    }
    return out
  }
  const loadOptions = () => {
    setOptsLoading(true)
    Promise.all([
      fetchAll('/files/').then(a => setOptions((o: any) => ({ ...o, files: a }))).catch(() => { }),
      fetchAll('/presentations/').then(a => setOptions((o: any) => ({ ...o, presentations: a }))).catch(() => { }),
      fetchAll('/tests/').then(a => setOptions((o: any) => ({ ...o, tests: a }))).catch(() => { }),
      fetchAll('/code-tasks/').then(a => setOptions((o: any) => ({ ...o, codes: a }))).catch(() => { }),
      fetchAll('/word-docs/').then(a => setOptions((o: any) => ({ ...o, words: a }))).catch(() => { }),
    ]).finally(() => setOptsLoading(false))
  }

  // 1) загрузка справочников и урока — только при смене id
  useEffect(() => {
    loadSubjects(); loadOptions()
    if (!isNew && id) client.get(`/lessons/${id}/`).then(r => { setTitle(r.data.title); setDesc(r.data.description || ''); setIsPublic(!!r.data.is_public); setSubject(r.data.subject != null ? Number(r.data.subject) : null); if (r.data.blocks?.length) setBlocks(r.data.blocks) }).catch(e => toast(e?.response?.data?.detail || 'Не удалось загрузить урок', 'error'))
    // предвыбор предмета и темы из ?subject=slug&title=...&desc=...
    if (isNew) {
      const sp = new URLSearchParams(window.location.search)
      const s = sp.get('subject')
      const tParam = sp.get('title')
      const dParam = sp.get('desc')
      if (tParam) setTitle(tParam)
      if (dParam) setDesc(dParam)
      if (s) setFromSubject(s)
      if (s) client.get('/subjects/').then(r => {
        const arr = Array.isArray(r.data) ? r.data : r.data.results || []
        const f = arr.find((x: any) => String(x.slug) === String(s) || String(x.id) === String(s))
        if (f) setSubject(f.id)
      }).catch(() => { })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // 2) beforeunload + autosave draft — черновик только если реально что-то введено
  const [draftBanner, setDraftBanner] = useState<any>(null)
  const persistDraft = (nb?: Block[]) => {
    try {
      const tt = titleRef.current, d = descRef.current, s = subjectRef.current, b = nb || blocksRef.current
      const hasContent = tt.trim() || d.trim() || s || b.length > 1 || (b[0]?.data?.content?.trim() || b[0]?.data?.title?.trim() && b[0]?.data?.title !== 'Введение')
      if (hasContent) localStorage.setItem('lesson-draft', JSON.stringify({ title: tt, desc: d, subject: s, blocks: b, ts: Date.now() }))
    } catch { }
  }
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const tt = titleRef.current, d = descRef.current, s = subjectRef.current, b = blocksRef.current
      const hasContent = tt.trim() || d.trim() || s || b.length > 1 || (b[0]?.data?.content?.trim() || b[0]?.data?.title?.trim() && b[0]?.data?.title !== 'Введение')
      if (hasContent) {
        e.preventDefault(); e.returnValue = ''
        localStorage.setItem('lesson-draft', JSON.stringify({ title: tt, desc: d, subject: s, blocks: b, ts: Date.now() }))
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    // Проверяем черновик — автовосстанавливаем, только если пользователь не открыл форму с явными параметрами ?subject=&title=&desc=
    const sp = new URLSearchParams(window.location.search)
    const hasUrlPrefill = !!(sp.get('subject') || sp.get('title') || sp.get('desc'))
    const draft = localStorage.getItem('lesson-draft')
    if (draft && isNew && !hasUrlPrefill) {
      try {
        const dd = JSON.parse(draft)
        const hasDraftContent = (dd.title && String(dd.title).trim()) || (dd.subject) || (dd.blocks && dd.blocks.length > 1) || (dd.blocks?.[0]?.data?.content?.trim()) || (dd.blocks?.[0]?.data?.title && dd.blocks[0].data.title !== 'Введение')
        const age = Date.now() - (dd.ts || 0)
        if (!hasDraftContent || age > 7 * 24 * 60 * 60 * 1000) {
          localStorage.removeItem('lesson-draft')
        } else {
          // автовосстановление — чтобы «бац его нету» не повторялось
          if (dd.title) setTitle(dd.title || '')
          if (dd.desc) setDesc(dd.desc || '')
          if (dd.subject != null) setSubject(Number(dd.subject))
          if (dd.blocks && Array.isArray(dd.blocks) && dd.blocks.length) setBlocks(dd.blocks)
          setDraftBanner(dd)
          toast(t('lb_draft_restored'), 'info')
        }
      } catch { localStorage.removeItem('lesson-draft') }
    }
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  // Дополнительно: автосохранение каждые 5с если есть изменения (для надёжности)
  useEffect(() => {
    if (!isNew) return
    const iv = setInterval(() => {
      const tt = titleRef.current, d = descRef.current, s = subjectRef.current, b = blocksRef.current
      const hasContent = tt.trim() || d.trim() || s || b.length > 1 || b[0]?.data?.content?.trim()
      if (hasContent) localStorage.setItem('lesson-draft', JSON.stringify({ title: tt, desc: d, subject: s, blocks: b, ts: Date.now() }))
    }, 5000)
    return () => clearInterval(iv)
  }, [isNew])

  const [quickPresTitle, setQuickPresTitle] = useState('')
  const [uploadingPres, setUploadingPres] = useState<string | null>(null)
  const [uploadingFile, setUploadingFile] = useState<string | null>(null)
  const [errors, setErrors] = useState<{ title?: string, subject?: string, blocks?: Record<string, string> }>({})
  const titleInputRef = useRef<HTMLInputElement>(null)
  const subjectRefEl = useRef<HTMLDivElement>(null)
  const blocksRefEl = useRef<HTMLDivElement>(null)
  // Профессионально: вкладки для презентации и inline-создание теста прямо в уроке
  const [presTabs, setPresTabs] = useState<Record<string, 'select' | 'upload' | 'create'>>({})
  const [testInlineOpen, setTestInlineOpen] = useState<Record<string, boolean>>({})
  type InlineOpt = { text: string, is_correct: boolean }
  type InlineQ = { text: string, type: string, points: number, options: InlineOpt[] }
  const [inlineTests, setInlineTests] = useState<Record<string, { title: string, desc: string, pass: number, questions: InlineQ[] }>>({})
  // Автогенерация вопросов прямо в inline-тесте (тот же /tests/generate/, что в ТестВыборателе)
  const [ltAiOpen, setLtAiOpen] = useState<Record<string, boolean>>({})
  const [ltAiPrompt, setLtAiPrompt] = useState('')
  const [ltAiCount, setLtAiCount] = useState<number>(10)
  const [ltAiCountInput, setLtAiCountInput] = useState<string>('10')
  const [ltAiBusy, setLtAiBusy] = useState(false)
  const [ltAiSrc, setLtAiSrc] = useState<string | null>(null)
  const getPresTab = (id: string) => presTabs[id] || (options.presentations.length ? 'select' : 'upload')
  const getInlineTest = (id: string) => inlineTests[id] || { title: '', desc: '', pass: 60, questions: [{ text: 'Сколько будет 2+2?', type: 'single', points: 1, options: [{ text: '3', is_correct: false }, { text: '4', is_correct: true }, { text: '5', is_correct: false }] }] }
  const parsePromptCount = (s: string, fallback: number) => {
    const m = s.toLowerCase().match(/\b(\d{1,2})\s*(?:вопрос\S*|вопр\.?|суроо\S*|question\S*|задани\S*|шт\.?|штук\S*)/i)
    if (m) { const n = parseInt(m[1], 10); if (n >= 1 && n <= 40) return n }
    return Math.max(1, Math.min(40, fallback || 10))
  }
  const ltAiGenerate = async (bid: string) => {
    if (ltAiBusy) return
    if (ltAiPrompt.trim().length < 2) { toast('Напиши тему или запрос для генератора (например: «вопросы по пайтону 10 вопросов»)', 'error'); return }
    const typedNum = parseInt(ltAiCountInput, 10)
    const baseCount = (!isNaN(typedNum) && typedNum >= 1) ? Math.min(40, typedNum) : ltAiCount
    const targetCount = parsePromptCount(ltAiPrompt, baseCount)
    setLtAiCount(targetCount)
    setLtAiCountInput(String(targetCount))
    setLtAiBusy(true)
    try {
      const r = await client.post('/tests/generate/', { count: targetCount, prompt: ltAiPrompt.trim().slice(0, 2000) })
      const got = (r.data.questions || []).map((q: any) => ({ text: String(q.text || ''), type: String(q.type || 'single'), points: q.points || 1, exp: String(q.explanation || ''), options: (q.options || []).map((o: any) => ({ text: String(o.text || ''), is_correct: !!o.is_correct })) })).filter((q: any) => q.text)
      if (!got.length) throw new Error('empty')
      const cur = getInlineTest(bid)
      const isFreshEmpty = cur.questions.length === 0 || (cur.questions.length === 1 && cur.questions[0].text === 'Сколько будет 2+2?' && !cur.title.trim())
      setInlineTests(prev => ({ ...prev, [bid]: { ...cur, questions: isFreshEmpty ? got : [...cur.questions, ...got] } }))
      setLtAiSrc(typeof r.data.source === 'string' ? r.data.source : null)
      toast(`Добавлено ${got.length} вопросов ✓`, 'success')
    } catch (e: any) { toast(e?.response?.data?.error || 'Не получилось сгенерировать — попробуй другую тему', 'error') }
    setLtAiBusy(false)
  }
  const toEmbedUrl = (url: string) => {
    if (!url) return ''
    url = url.trim()
    let m = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/); if (m) return `https://www.youtube.com/embed/${m[1]}`
    m = url.match(/[?&]v=([a-zA-Z0-9_-]+)/); if (m) return `https://www.youtube.com/embed/${m[1]}`
    m = url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/); if (m) return `https://www.youtube.com/embed/${m[1]}`
    m = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]+)/); if (m) return `https://www.youtube.com/embed/${m[1]}`
    return url
  }

  // Возвращает Promise — теперь await refreshOptions() реально ждёт
  const refreshOptions = () => {
    setOptsLoading(true)
    return Promise.all([
      fetchAll('/presentations/').then(a => setOptions((o: any) => ({ ...o, presentations: a }))),
      fetchAll('/tests/').then(a => setOptions((o: any) => ({ ...o, tests: a }))),
      fetchAll('/files/').then(a => setOptions((o: any) => ({ ...o, files: a }))),
      fetchAll('/code-tasks/').then(a => setOptions((o: any) => ({ ...o, codes: a }))),
      fetchAll('/word-docs/').then(a => setOptions((o: any) => ({ ...o, words: a }))).catch(() => { }),
    ]).then(() => toast('Списки обновлены', 'success')).catch(() => toast('Не удалось обновить списки', 'error')).finally(() => setOptsLoading(false))
  }

  const handleQuickCreateWord = async (blockId: string) => {
    const wTitle = quickWordTitle.trim() || `Документ урока`
    try {
      const r = await client.post('/word-docs/', { title: wTitle, page_size: 'A4', body_html: `<h2>${wTitle}</h2><p>Введите текст документа…</p>` })
      setOptions((o: any) => ({ ...o, words: [r.data, ...(o.words || [])] }))
      updateBlock(blockId, { word_id: r.data.id, title: r.data.title })
      setQuickWordTitle('')
      toast(`Word-документ «${r.data.title}» создан ✓`, 'success')
    } catch (e: any) { toast(e?.response?.data?.detail || 'Не удалось создать Word-документ', 'error') }
  }

  const createInlineSubject = async () => {
    const name = inlineSubjectName.trim(); if (!name) return
    const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9а-яё-]/gi, '-').replace(/--+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || `predmet-${Date.now()}`
    try {
      const r = await client.post('/subjects/', { name, slug, description: '', icon: '📚', color: '#3B82F6' })
      setSubjects(prev => [...prev, r.data]); setSubject(r.data.id); setInlineSubjectName(''); toast(`Предмет "${r.data.name}" создан ✓`, 'success')
    } catch (e: any) {
      const msg = e?.response?.data?.slug?.[0] || e?.response?.data?.detail || JSON.stringify(e?.response?.data) || 'Не удалось создать предмет'
      toast(msg, 'error')
    }
  }

  const addBlock = (type: string) => {
    const nid = Date.now().toString()
    const presForBlock = subject ? filteredPresentations[0]?.id ?? options.presentations[0]?.id : options.presentations[0]?.id
    const dataMap: any = {
      text: { title: '', content: '' },
      file: { file_id: options.files[0]?.id },
      word: { word_id: options.words?.[0]?.id },
      presentation: { presentation_id: presForBlock },
      test: { test_id: options.tests[0]?.id },
      code: { title: 'Пример на Python', language: 'python', code: 'for i in range(1, 6):\n    print("Шаг", i)\n' },
      board: {},
      video: { url: '' }
    }
    // не блокируем — создаем пустой блок, пусть создаст внутри
    setBlocks(b => [...b, { id: nid, type, data: dataMap[type] || {} }])
    setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100)
  }

  const handleFileBlockUpload = async (blockId: string, file: File) => {
    if (!file) return
    const allowed = ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.csv', '.txt', '.md', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ppt', '.pptx']
    const ext = '.' + (file.name.split('.').pop()?.toLowerCase() || '')
    if (!allowed.includes(ext)) { toast(`Формат ${ext} не поддерживается. Можно: DOCX, Word (.doc), PDF, Excel (.xlsx, .xls, .csv), TXT, Фото (PNG, JPG, WEBP), PPTX`, 'error'); return }
    if (file.size > 100 * 1024 * 1024) { toast('Файл больше 100 MB', 'error'); return }
    setUploadingFile(blockId)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('title', file.name)
      fd.append('is_public', 'true')
      if (subject) fd.append('subject', String(subject))
      const r = await client.post('/files/', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      const uploaded = r.data
      setOptions((o: any) => ({ ...o, files: [uploaded, ...(o.files || []).filter((x: any) => x.id !== uploaded.id)] }))
      updateBlock(blockId, { file_id: uploaded.id })
      if (errors.blocks?.[blockId]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [blockId]: '' } }))
      toast(`Файл «${uploaded.title}» загружен и готов к чтению ✓`, 'success')
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.response?.data?.[0] || (typeof e?.response?.data === 'string' ? e.response.data : '') || 'Не удалось загрузить файл'
      toast(msg, 'error')
    } finally {
      setUploadingFile(null)
    }
  }

  const duplicateBlock = (idx: number) => {
    const src = blocks[idx]
    if (!src) return
    const copy: Block = { id: String(Date.now() + Math.random()), type: src.type, data: JSON.parse(JSON.stringify(src.data || {})) }
    setBlocks(b => [...b.slice(0, idx + 1), copy, ...b.slice(idx + 1)])
  }

  const handlePresUpload = async (blockId: string, file: File) => {
    if (!subject) { toast('Сначала выбери предмет урока — презентации фильтруются по нему', 'error'); subjectRefEl.current?.scrollIntoView({ behavior: 'smooth' }); return }
    if (!file) return
    const allowed = ['.ppt', '.pptx', '.pdf']
    const ext = '.' + file.name.split('.').pop()?.toLowerCase()
    if (!allowed.includes(ext)) { toast('Разрешены .ppt, .pptx, .pdf', 'error'); return }
    if (file.size > 50 * 1024 * 1024) { toast('Файл >50MB', 'error'); return }
    setUploadingPres(blockId)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('title', file.name.replace(/\.[^/.]+$/, ''))
      fd.append('subject', String(subject))
      // приватно для урока: видно только владельцу, пока урок не опубликован — откроется гостям вместе с публикацией урока
      fd.append('is_lesson_private', 'true')
      fd.append('is_public', 'false')
      if (lessonLinkId) fd.append('lesson', String(lessonLinkId))
      // Новый бэкенд: импорт реальных слайдов (текст+картинки) из pptx
      let pres: any
      try {
        const r = await client.post('/presentations/import/', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        pres = r.data
      } catch (err: any) {
        // fallback для старых бэкендов — старый путь через /files/ + placeholder
        if (err?.response?.status !== 404) {
          throw err
        }
        const r = await client.post('/files/', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        const p = await client.post('/presentations/', { title: file.name.replace(/\.[^/.]+$/, ''), description: `Загружено из ${file.name}`, subject, is_public: false, is_lesson_private: true, ...(lessonLinkId ? { lesson: Number(lessonLinkId) } : {}) })
        await client.post(`/presentations/${p.data.id}/slides/`, { order: 0, background: '#ffffff', content: { blocks: [{ type: 'text', content: `Презентация ${file.name}` }, { type: 'text', content: `Файл: ${r.data.title}` }] } })
        const full = await client.get(`/presentations/${p.data.id}/`)
        pres = full.data
      }
      // optimistic — сразу в список, не ждём refetch
      setOptions((o: any) => ({ ...o, presentations: [{ ...pres, slides_count: pres.slides_count ?? pres.slides?.length ?? 1 }, ...(o.presentations || [])] }))
      await refreshOptions()
      updateBlock(blockId, { presentation_id: pres.id })
      toast(`Презентация "${pres.title}" загружена: ${pres.slides_count ?? pres.slides?.length ?? 0} слайдов ✓`, 'success')
    } catch (e: any) { toast(e.response?.data?.detail || e.response?.data?.error || JSON.stringify(e.response?.data) || 'Ошибка загрузки', 'error') }
    finally { setUploadingPres(null) }
  }

  const handleQuickCreatePres = async (blockId: string) => {
    if (!subject) { toast('Сначала выбери предмет урока', 'error'); return }
    if (!quickPresTitle.trim()) { toast('Укажи название', 'error'); return }
    try {
      const r = await client.post('/presentations/', { title: quickPresTitle.trim(), description: '', subject, is_public: false, is_lesson_private: true, ...(lessonLinkId ? { lesson: Number(lessonLinkId) } : {}) })
      await client.post(`/presentations/${r.data.id}/slides/`, { order: 0, background: '#ffffff', content: { blocks: [{ type: 'text', content: 'Новый слайд' }] } })
      setOptions((o: any) => ({ ...o, presentations: [{ ...r.data, slides_count: 1 }, ...(o.presentations || [])] }))
      await refreshOptions()
      updateBlock(blockId, { presentation_id: r.data.id })
      setQuickPresTitle('')
      toast('Презентация создана ✓', 'success')
    } catch (e: any) { toast(e?.response?.data?.detail || 'Ошибка создания', 'error') }
  }
  const updateBlock = (id: string, patch: any) => setBlocks(b => {
    const nb = b.map(x => x.id === id ? { ...x, data: { ...x.data, ...patch } } : x)
    if (isNew) {
      // мгновенно — чтобы не терять после перехода «Открыть ↗»
      try { const tt = titleRef.current, d = descRef.current, s = subjectRef.current; localStorage.setItem('lesson-draft', JSON.stringify({ title: tt, desc: d, subject: s, blocks: nb, ts: Date.now() })) } catch { }
    }
    return nb
  })
  const move = (idx: number, dir: number) => {
    const nb = [...blocks]
    const ni = idx + dir
    if (ni < 0 || ni >= nb.length) return
    const tmp = nb[idx]; nb[idx] = nb[ni]; nb[ni] = tmp
    setBlocks(nb)
  }
  // Предпросмотр блока — так же, как увидит ученик (LessonView), данные уже есть в options
  const renderPreviewBlock = (b: Block) => {
    if (b.type === 'text') return <><div className="font-semibold mt-1 text-slate-900 dark:text-white">{b.data.title || t('lb_no_title')}</div><div className="whitespace-pre-wrap text-sm mt-1 text-slate-700 dark:text-slate-300">{b.data.content || t('lb_empty')}</div></>
    if (b.type === 'presentation') {
      const p = options.presentations.find((x: any) => String(x.id) === String(b.data.presentation_id))
      if (!b.data.presentation_id) return <div className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 mt-1">{t('lb_pres_not_picked')}</div>
      if (!p) return <div className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl p-3 mt-1">{t('lb_pres_missing_a')}{String(b.data.presentation_id)}{t('lb_pres_missing_b')}</div>
      return <Link to={withFrom(`/presentations/${p.id}`)} target="_blank" className="block mt-1 p-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white hover:shadow-lg transition"><div className="flex items-center gap-2 font-semibold"><Presentation size={20} />{p.title}</div><div className="text-sm opacity-80">{p.slides_count ?? p.slides?.length ?? 0} {t('pres_slides')}{t('lb_open_arrow')}</div></Link>
    }
    if (b.type === 'test') {
      const tst = options.tests.find((x: any) => String(x.id) === String(b.data.test_id))
      if (!b.data.test_id) return <div className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 mt-1">{t('lb_test_not_picked')}</div>
      if (!tst) return <div className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl p-3 mt-1">{t('lb_test_missing_a')}{String(b.data.test_id)}{t('lb_test_missing_b')}</div>
      return <Link to={withFrom(`/tests/${tst.id}/take`)} target="_blank" className="block mt-1 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition"><div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200"><FlaskConical size={20} />{tst.title}</div><div className="text-sm text-slate-600 dark:text-slate-300">{t('lv_take_test')} {tst.questions_count ?? tst.questions?.length ?? 0} {t('lv_qs')} ↗</div></Link>
    }
    if (b.type === 'file') {
      const f = options.files.find((x: any) => String(x.id) === String(b.data.file_id))
      if (!b.data.file_id) return <div className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 mt-1">{t('lb_file_not_picked')}</div>
      if (!f) return <div className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl p-3 mt-1">{t('lb_file_missing_a')}{String(b.data.file_id)}{t('lb_file_missing_b')}</div>
      return <div className="mt-2"><InlineFileReader file={f} defaultOpen={true} /></div>
    }
    if (b.type === 'word') {
      const w = (options.words || []).find((x: any) => String(x.id) === String(b.data.word_id))
      if (!b.data.word_id) return <div className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 rounded-xl p-3 mt-1">Word-документ не выбран</div>
      return <div className="mt-1 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 flex items-center gap-2 font-semibold"><FileText size={18} /> Word: {w?.title || b.data.title || `#${b.data.word_id}`}</div>
    }
    if (b.type === 'code') {
      if (b.data.code?.trim()) {
        return <div className="mt-1 p-4 rounded-xl bg-slate-900 text-emerald-300 font-mono text-xs whitespace-pre-wrap"><div className="text-white font-sans font-bold mb-1.5 flex items-center gap-1.5"><Code2 size={16} />{b.data.title || 'Код'} ({b.data.language || 'python'})</div>{b.data.code}</div>
      }
      const c = options.codes.find((x: any) => String(x.id) === String(b.data.code_id))
      if (!b.data.code_id) return <div className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 mt-1">{t('lb_code_not_picked')}</div>
      if (!c) return <div className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl p-3 mt-1">{t('lb_code_missing_a')}{String(b.data.code_id)}{t('lb_code_missing_b')}</div>
      return <Link to="/code" target="_blank" className="block mt-1 p-4 rounded-xl bg-slate-900 dark:bg-slate-800 border dark:border-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-700 transition"><div className="flex items-center gap-2"><Code2 size={20} />{c.title} — {c.language}</div><div className="text-sm opacity-70">{c.description?.slice(0, 80)}</div></Link>
    }
    if (b.type === 'board') return <div className="mt-1 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 flex items-center gap-2 text-sm"><PenTool size={16} /> {t('lb_board_hint')}</div>
    if (b.type === 'video') {
      const raw = (b.data.url || '').trim()
      if (!raw) return <div className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 mt-1">{t('lb_video_empty')}</div>
      const url = toEmbedUrl(raw)
      const ok = url.startsWith('https://www.youtube.com/embed/') || url.startsWith('https://player.vimeo.com/')
      if (!ok) return <div className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 mt-1">{t('lb_video_bad')} <code className="text-xs bg-white dark:bg-slate-800 px-1 rounded">{raw.slice(0, 60)}</code></div>
      return <div className="aspect-video rounded-xl overflow-hidden border dark:border-slate-700 mt-1"><iframe src={url} className="w-full h-full" allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" title="video" /></div>
    }
    return <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('lb_unknown_block_a')}{b.type}</div>
  }
  const save = async () => {
    const newErrors: { title?: string, subject?: string, blocks?: Record<string, string> } = {}
    if (!title.trim()) {
      newErrors.title = t('lb_err_title')
    }
    if (!subject) {
      newErrors.subject = t('lb_err_subject')
    }
    const blockErrs: Record<string, string> = {}
    let firstBad = ''
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i]
      if ((b.type === 'presentation' && !b.data.presentation_id) || (b.type === 'test' && !b.data.test_id) || (b.type === 'file' && !b.data.file_id) || (b.type === 'word' && !b.data.word_id) || (b.type === 'code' && !b.data.code_id && !b.data.code?.trim())) {
        blockErrs[b.id] = `${t('lb_block_a')}${i + 1} (${b.type})${t('lb_block_pick_b')}`
        if (!firstBad) firstBad = `${t('lb_block_a')}${i + 1} (${b.type})`
      }
      if (b.type === 'text' && !b.data.title?.trim() && !b.data.content?.trim()) {
        blockErrs[b.id] = `${t('lb_block_a')}${i + 1}${t('lb_block_empty_b')}`
        if (!firstBad) firstBad = `${t('lb_block_a')}${i + 1} ${t('lb_type_text')}`
      }
      if (b.type === 'video' && !b.data.url?.trim()) {
        blockErrs[b.id] = `${t('lb_block_a')}${i + 1} ${t('lb_type_video')}${t('lb_block_video_b')}`
        if (!firstBad) firstBad = `${t('lb_block_a')}${i + 1} ${t('lb_type_video')}`
      }
    }
    if (Object.keys(blockErrs).length) newErrors.blocks = blockErrs
    if (Object.keys(newErrors).length) {
      setErrors(newErrors)
      // скролл к первой ошибке — профессионально: не просто toast внизу
      if (newErrors.title) {
        toast(t('lb_need_title_top'), 'error')
        titleInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        titleInputRef.current?.focus()
      } else if (newErrors.subject) {
        toast(t('lb_pick_subject_t'), 'error')
        subjectRefEl.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      } else if (newErrors.blocks) {
        toast(firstBad ? `${firstBad}${t('lb_block_unfilled_b')}` : t('lb_fill_empty'), 'error')
        blocksRefEl.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      return
    }
    setErrors({})
    const token = localStorage.getItem('token')
    if (!token) { toast(t('lb_login_to_save'), 'error'); nav('/login'); return }
    setSaving(true)
    try {
      const payload = { title: title.trim(), description: desc.trim(), subject, blocks, is_public: isPublic }
      if (isNew) {
        const r = await client.post('/lessons/', payload)
        localStorage.removeItem('lesson-draft')
        setDraftBanner(null)
        toast(t('lb_published'), 'success')
        const newId = r.data?.id
        if (newId) nav(`/lessons/${newId}`, { replace: true })
        else nav('/lessons', { replace: true })
      } else {
        await client.patch(`/lessons/${id}/`, payload)
        localStorage.removeItem('lesson-draft')
        setDraftBanner(null)
        toast(t('tb_saved_short'), 'success')
        nav(`/lessons/${id}`, { replace: true })
      }
    } catch (e: any) {
      const msg = e.response?.data?.detail || JSON.stringify(e.response?.data) || t('lb_save_err')
      toast(msg, 'error')
    } finally { setSaving(false) }
  }

  const selectedSubject = subjects.find(s => String(s.id) === String(subject))
  const filteredPresentations = subject ? options.presentations.filter((p: any) => {
    const pid = p.subject ?? p.subject_id ?? p.subject_slug
    const sslug = selectedSubject?.slug
    const sid = String(subject)
    return String(p.subject) === sid || String(p.subject_id) === sid || (p.subject_slug && sslug && p.subject_slug === sslug) || (p.subject_name && selectedSubject && p.subject_name === selectedSubject.name)
  }) : []

  const handleCancel = () => {
    const hasContent = title.trim() || desc.trim() || subject || blocks.length > 1 || blocks[0]?.data?.title?.trim() || blocks[0]?.data?.content?.trim()
    if (hasContent && !confirm(t('lb_cancel_confirm'))) return
    if (window.history.length > 2) nav(-1)
    else nav('/lessons')
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 text-sm">
        <Link to={fromSubject ? `/subjects/${fromSubject}` : '/my-lessons'} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700">← {t('nav_back')}</Link>
        <span className="text-slate-500 dark:text-slate-400">{isNew ? t('lb_new') : t('lb_editing')}</span>
      </div>
      {draftBanner && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[94vw] sm:max-w-md rounded-2xl bg-slate-900/92 dark:bg-black/85 text-white shadow-2xl border border-white/10 px-4 py-3 flex items-center gap-3" data-testid="lb-draft-chip">
          <span className="text-xl shrink-0">↩️</span>
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight">{t('lb_draft_restored')}</div>
            <div className="text-xs text-slate-300 truncate">{draftBanner.title ? `«${draftBanner.title.slice(0, 40)}»` : `${draftBanner.blocks?.length || 0} ${t('lessons_blocks')}`} · {new Date(draftBanner.ts).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <button onClick={() => {
            localStorage.removeItem('lesson-draft')
            setTitle(''); setDesc(''); setSubject(null)
            setBlocks([{ id: '1', type: 'text', data: { title: 'Введение', content: '' } }])
            setDraftBanner(null); toast(t('lb_draft_deleted'), 'info')
          }} className="px-3 py-2 rounded-xl bg-amber-500 text-slate-900 text-xs font-bold hover:bg-amber-400 shrink-0" data-testid="lb-draft-clear">{t('lb_start_fresh')}</button>
          <button onClick={() => setDraftBanner(null)} className="w-11 h-11 rounded-xl bg-white/10 text-white text-sm font-bold hover:bg-white/20 shrink-0" data-testid="lb-draft-hide" title={t('fb_hide') || '✕'} aria-label="Скрыть предупреждение">✕</button>
        </div>
      )}

      <div className="bg-slate-900 rounded-[24px] p-4 sm:p-6 text-white">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
          <div className="flex-1 min-w-0">
            <h1 className="text-xl sm:text-2xl font-display font-bold flex items-center gap-2"><Sparkles size={20} className="shrink-0" /> {isNew ? t('lb_hero_new') : t('lb_hero_edit')}</h1>
            <p className="text-white/80 text-xs sm:text-sm mt-1 leading-relaxed">{t('lb_hero_sub')}</p>
          </div>
          <button onClick={() => setPreview(!preview)} className="self-start sm:self-auto px-4 py-2 min-h-[40px] rounded-xl bg-white text-indigo-700 font-semibold inline-flex items-center gap-2 text-sm shrink-0"><Eye size={16} className="shrink-0" />{preview ? t('lb_editor') : t('lb_preview')}</button>
        </div>
      </div>

      {!preview ? (
        <>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-5 sm:p-6 space-y-4 shadow-sm">
            <div id="lesson-title-field">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Название урока *</label>
              <input ref={titleInputRef} value={title} onChange={e => { setTitle(e.target.value); if (errors.title) setErrors(prev => ({ ...prev, title: undefined })) }} placeholder="Например: Квадратные уравнения — 8 класс" className={`w-full mt-1 px-4 py-3 rounded-xl border font-bold text-lg focus:outline-none focus:ring-2 ${errors.title ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-slate-900 dark:text-white focus:ring-red-200' : 'bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-white focus:border-indigo-400 focus:ring-indigo-200'}`} />
              {errors.title ? <div className="mt-1 text-xs font-medium text-red-500 flex items-center gap-1">⚠ {errors.title}</div> : <div className="text-xs text-slate-400 mt-1">{title.length}/100</div>}
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">О чём урок?</label>
              <textarea value={desc} onChange={e => setDesc(e.target.value)} placeholder="Коротко: цели, для кого, что узнают. Это покажется в списке уроков." rows={2} className="w-full mt-1 px-4 py-3 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Кому доступен урок</label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setIsPublic(false)} data-testid="lb-private"
                  className={`px-3 py-2.5 rounded-xl border text-sm text-left transition ${!isPublic ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 dark:text-white font-semibold' : 'bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                  <span className="block">🔒 Приватный</span>
                  <span className={`block text-xs mt-0.5 ${!isPublic ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-400'}`}>Только на платформе: класс, где урок назначен</span>
                </button>
                <button type="button" onClick={() => setIsPublic(true)} data-testid="lb-public"
                  className={`px-3 py-2.5 rounded-xl border text-sm text-left transition ${isPublic ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 dark:text-white font-semibold' : 'bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                  <span className="block">🌐 Публичный</span>
                  <span className={`block text-xs mt-0.5 ${isPublic ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-400'}`}>Всем по ссылке, даже без входа</span>
                </button>
              </div>
            </div>
            <div ref={subjectRefEl} id="lesson-subject-field">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Предмет *</label>
              {errors.subject && <div className="mt-1 text-xs font-medium text-red-500">⚠ {errors.subject}</div>}
              {subjectsLoading ? (
                <div className="mt-2 flex items-center gap-2 text-sm text-slate-500"><span className="w-4 h-4 border-2 border-indigo-300 border-t-blue-600 rounded-full animate-spin" /> Загрузка предметов...</div>
              ) : subjectsError ? (
                <div className="mt-2 p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
                  <span>{subjectsError}</span>
                  <button onClick={loadSubjects} className="px-3 py-1 rounded-full bg-white dark:bg-slate-800 border text-xs font-semibold">Повторить</button>
                </div>
              ) : !subjects.length ? (
                <div className="mt-2 p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                  <div className="text-sm font-semibold text-amber-800 dark:text-amber-200">Предметов пока нет — создай первый прямо здесь</div>
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">Без предмета урок не опубликуется. Введи название и нажми «Создать».</p>
                  <div className="flex gap-2 mt-3">
                    <input value={inlineSubjectName} onChange={e => setInlineSubjectName(e.target.value)} onKeyDown={e => e.key === 'Enter' && createInlineSubject()} placeholder="Например: Математика" className="flex-1 px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 dark:border-slate-700 dark:text-white text-sm" />
                    <button onClick={createInlineSubject} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Создать</button>
                    <Link to="/subjects" className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 dark:text-white border dark:border-slate-700 text-sm">Все предметы →</Link>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                  {subjects.map(s => (
                    <button key={s.id} type="button" onClick={() => setSubject(s.id)} className={`p-3 rounded-xl border text-left flex items-center gap-2 transition ${String(subject) === String(s.id) ? 'bg-indigo-50 dark:bg-indigo-900/40 border-indigo-400 ring-2 ring-indigo-300/60 dark:text-white font-bold' : 'bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'}`}>
                      <span className="text-lg">{s.icon}</span>
                      <span className="font-medium text-sm truncate">{s.name}</span>
                    </button>
                  ))}
                </div>
              )}
              {selectedSubject && <div className="mt-2 text-sm text-indigo-600 dark:text-indigo-400 font-semibold">Выбран: {selectedSubject.icon} {selectedSubject.name}</div>}
              {!!subjects.length && !selectedSubject && subject && <div className="mt-2 text-xs text-amber-600">Предмет с id={String(subject)} не найден — выбери из списка выше</div>}
              {errors.subject && !selectedSubject && <div className="mt-2 p-2 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 text-xs text-red-700 dark:text-red-300">Без предмета урок не сохранится — кликни на карточку предмета выше или создай новый.</div>}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base dark:text-white">Конструктор — добавь блоки</h3>
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">{blocks.length} блоков</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">Каждый блок — часть урока. Файлы, презентации и тесты можно загрузить и создать прямо здесь.</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 mt-4">
              <button type="button" data-testid="lb-add-text" onClick={() => addBlock('text')} className="p-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex flex-col items-center gap-1 text-xs sm:text-sm font-bold shadow-sm transition"><Type size={19} /> Текст</button>
              <button type="button" data-testid="lb-add-presentation" onClick={() => addBlock('presentation')} className="p-3 rounded-xl bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-900/50 flex flex-col items-center gap-1 text-xs sm:text-sm font-bold transition"><Presentation size={19} /> Презентация</button>
              <button type="button" data-testid="lb-add-video" onClick={() => addBlock('video')} className="p-3 rounded-xl bg-purple-50 dark:bg-purple-900/30 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/50 flex flex-col items-center gap-1 text-xs sm:text-sm font-bold transition"><Video size={19} /> Видео</button>
              <button type="button" data-testid="lb-add-board" onClick={() => addBlock('board')} className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex flex-col items-center gap-1 text-xs sm:text-sm font-bold transition"><PenTool size={19} /> Доска 2D/3D</button>
              <button type="button" data-testid="lb-add-word" onClick={() => addBlock('word')} className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 flex flex-col items-center gap-1 text-xs sm:text-sm font-bold transition"><FileText size={19} /> Word-документ</button>
              <button type="button" data-testid="lb-add-file" onClick={() => addBlock('file')} className="p-3 rounded-xl bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50 flex flex-col items-center gap-1 text-xs sm:text-sm font-bold transition"><Upload size={19} /> Файл (PDF/Excel)</button>
              <button type="button" data-testid="lb-add-test" onClick={() => addBlock('test')} className="p-3 rounded-xl bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 flex flex-col items-center gap-1 text-xs sm:text-sm font-bold transition"><FlaskConical size={19} /> Тест</button>
            </div>
          </div>

          <div ref={blocksRefEl} id="lesson-blocks" className="space-y-3">
            {blocks.map((b, idx) => (
              <div key={b.id} className={`bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-4 sm:p-5 shadow-sm ${errors.blocks?.[b.id] ? 'border-red-400 dark:border-red-600 ring-1 ring-red-300' : ''}`}>
                <div className="flex items-center justify-between mb-3 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical size={14} className="text-slate-400 shrink-0" />
                    <span className="text-xs font-extrabold tracking-widest text-indigo-600 dark:text-indigo-400 uppercase">{b.type} • БЛОК {idx + 1}</span>
                    {b.type === 'text' && <span className={`text-xs px-2 py-0.5 rounded-full truncate ${!b.data.title?.trim() && !b.data.content?.trim() ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300' : 'bg-slate-100 dark:bg-slate-800 dark:text-slate-300'}`}>{b.data.title || 'без заголовка'}</span>}
                    {errors.blocks?.[b.id] && <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300">⚠ ошибка</span>}
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button type="button" onClick={() => move(idx, -1)} aria-label="Блок выше" title="Блок выше" className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 flex items-center justify-center text-base hover:bg-slate-200 dark:hover:bg-slate-700">↑</button>
                    <button type="button" onClick={() => move(idx, 1)} aria-label="Блок ниже" title="Блок ниже" className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 flex items-center justify-center text-base hover:bg-slate-200 dark:hover:bg-slate-700">↓</button>
                    <button type="button" onClick={() => duplicateBlock(idx)} aria-label="Дублировать блок" title="Дублировать блок" className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700"><Copy size={15} /></button>
                    <button type="button" onClick={() => setBlocks(bl => bl.filter(x => x.id !== b.id))} aria-label="Удалить блок" title="Удалить блок" className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center hover:bg-red-100"><Trash2 size={16} /></button>
                  </div>
                </div>
                {b.type === 'text' && (
                  <div className="space-y-2">
                    <input value={b.data.title} onChange={e => { updateBlock(b.id, { title: e.target.value }); if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } })) }} placeholder="Заголовок блока, например «Теория» или «Главное правило»" className="w-full px-3.5 py-2.5 rounded-xl border dark:border-slate-700 bg-indigo-50/50 dark:bg-slate-800 dark:text-white font-semibold focus:outline-none focus:border-indigo-400" />
                    <textarea value={b.data.content} onChange={e => { updateBlock(b.id, { content: e.target.value }); if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } })) }} placeholder="Содержание блока — теория, пример, задание..." rows={4} className="w-full px-3.5 py-2.5 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 dark:text-white focus:outline-none focus:border-indigo-400" />
                    {errors.blocks?.[b.id] && <div className="text-xs text-red-500">⚠ {errors.blocks?.[b.id]}</div>}
                  </div>
                )}
                {b.type === 'file' && (() => {
                  const pickedFile = options.files.find((x: any) => String(x.id) === String(b.data.file_id))
                  return (
                    <div className="space-y-3" data-testid={`lb-file-block-${b.id}`}>
                      {/* Прямая загрузка файла с компьютера прямо здесь */}
                      <label className={`block p-4 rounded-2xl border-2 border-dashed text-center cursor-pointer transition ${uploadingFile === b.id ? 'bg-sky-50 dark:bg-sky-900/30 border-sky-400' : 'bg-sky-50/50 dark:bg-slate-800/70 border-sky-300 dark:border-slate-600 hover:border-indigo-500 hover:bg-sky-50 dark:hover:bg-slate-800'}`}>
                        <div className="flex items-center justify-center gap-2 text-sm font-bold text-indigo-700 dark:text-sky-300">
                          {uploadingFile === b.id ? <><Loader2 size={18} className="animate-spin" /> Загружаю файл…</> : <><Upload size={18} /> Нажми, чтобы загрузить файл с компьютера</>}
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2" data-testid="lb-file-formats">
                          <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[11px] font-bold">DOCX / Word (.doc)</span>
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold">PDF</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">Excel (.xlsx, .xls, .csv)</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">TXT / MD</span>
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 text-[11px] font-bold">Фото (PNG, JPG, WEBP)</span>
                          <span className="px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 text-[11px] font-bold">PPTX</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                          Файл загрузится сразу сюда, привяжется к уроку и полностью откроется прямо на странице урока!
                        </div>
                        <input
                          type="file"
                          className="hidden"
                          data-testid={`lb-file-upload-${b.id}`}
                          accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.md,.png,.jpg,.jpeg,.webp,.gif,.ppt,.pptx,image/*"
                          disabled={uploadingFile === b.id}
                          onChange={e => { const f = e.target.files?.[0]; if (f) handleFileBlockUpload(b.id, f); (e.target as HTMLInputElement).value = '' }}
                        />
                      </label>

                      {/* Или выбрать из ранее загруженных файлов */}
                      {options.files.length > 0 && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">Или выбери из загруженных:</span>
                          <select
                            value={b.data.file_id || ''}
                            onChange={e => { updateBlock(b.id, { file_id: e.target.value ? Number(e.target.value) : null }); if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } })) }}
                            className={`w-full sm:flex-1 min-w-0 px-3 py-2 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 dark:text-white text-sm ${errors.blocks?.[b.id] ? 'border-red-400' : ''}`}
                          >
                            <option value="">— не выбран —</option>
                            {options.files.map((f: any) => <option key={f.id} value={f.id}>{f.title}</option>)}
                          </select>
                        </div>
                      )}

                      {errors.blocks?.[b.id] && <div className="text-xs text-red-500">⚠ {errors.blocks?.[b.id]}</div>}

                      {/* Сразу встроенная читалка выбранного/загруженного файла прямо в конструкторе! */}
                      {pickedFile && (
                        <InlineFileReader file={pickedFile} defaultOpen={true} />
                      )}
                    </div>
                  )
                })()}
                {b.type === 'presentation' && (
                  <div className="space-y-3">
                    {/* Выбранная */}
                    {!!b.data.presentation_id && options.presentations.find((p: any) => String(p.id) === String(b.data.presentation_id)) && (
                      <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 p-2.5 rounded-xl flex items-center justify-between gap-2">
                        <span>✓ Выбрана: <b>{options.presentations.find((p: any) => String(p.id) === String(b.data.presentation_id))?.title}</b> ({options.presentations.find((p: any) => String(p.id) === String(b.data.presentation_id))?.slides_count ?? options.presentations.find((p: any) => String(p.id) === String(b.data.presentation_id))?.slides?.length ?? 0} слайдов)</span>
                        <span className="flex items-center gap-2 shrink-0">
                          <Link to={withFrom(`/presentations/${b.data.presentation_id}`)} target="_blank" className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-semibold no-underline">Открыть ↗</Link>
                          <button type="button" onClick={() => updateBlock(b.id, { presentation_id: null })} className="text-xs underline">Сменить</button>
                        </span>
                      </div>
                    )}
                    {errors.blocks?.[b.id] && <div className="text-xs text-red-600 dark:text-red-400">⚠ {errors.blocks?.[b.id]}</div>}
                    {/* Вкладки */}
                    <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 w-fit">
                      {(['select', 'upload', 'create'] as const).map(tab => (
                        <button type="button" key={tab} onClick={() => setPresTabs(p => ({ ...p, [b.id]: tab }))} className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${getPresTab(b.id) === tab ? 'bg-white dark:bg-slate-700 shadow text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}>
                          {tab === 'select' ? 'Выбрать' : tab === 'upload' ? 'Загрузить' : 'Создать'}
                        </button>
                      ))}
                      <span className="ml-2 text-[11px] text-slate-400 self-center hidden sm:inline">урок сохранится с выбранной презентацией</span>
                    </div>
                    {getPresTab(b.id) === 'select' && (
                      <div className="space-y-2">
                        {!subject ? (
                          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-sm text-amber-800 dark:text-amber-200">Сначала выбери предмет урока выше — покажу только презентации по <b>{selectedSubject?.name || 'выбранному предмету'}</b>. Это быстро помогает найти нужную.</div>
                        ) : filteredPresentations.length === 0 ? (
                          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-sm">
                            <div className="font-semibold text-amber-800 dark:text-amber-200">Нет презентаций по предмету «{selectedSubject?.name}»</div>
                            <div className="text-xs text-amber-700 dark:text-amber-300 mt-1">Загрузи во вкладке «Загрузить» или создай новую — она автоматически привяжется к этому предмету.</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Всего презентаций в системе: {options.presentations.length}</div>
                          </div>
                        ) : (
                          <select value={b.data.presentation_id || ''} onChange={e => { updateBlock(b.id, { presentation_id: e.target.value ? Number(e.target.value) : null }); if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } })) }} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                            <option value="">— выбери из {filteredPresentations.length} по предмету «{selectedSubject?.name}» —</option>
                            {filteredPresentations.map((p: any) => <option key={p.id} value={p.id}>{p.title} ({p.slides_count ?? p.slides?.length ?? 0} слайдов){p.subject_name ? ` • ${p.subject_name}` : ''}</option>)}
                          </select>
                        )}
                        {subject && filteredPresentations.length > 0 && <div className="text-xs text-slate-500 dark:text-slate-400">Показано {filteredPresentations.length} из {options.presentations.length} — фильтр по предмету урока «{selectedSubject?.name}». <button type="button" onClick={() => refreshOptions()} className="underline">Обновить</button></div>}
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => refreshOptions()} className="text-xs px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">↻ Обновить список</button>
                          <Link to="/presentations" target="_blank" className="text-xs px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300">Все презентации →</Link>
                        </div>
                      </div>
                    )}
                    {getPresTab(b.id) === 'upload' && (
                      <div className="space-y-2">
                        <label className={`block p-4 rounded-xl border-2 border-dashed text-center cursor-pointer transition ${uploadingPres === b.id ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-700' : 'bg-orange-50/50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800/60 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:border-orange-300'}`}>
                          <div className="text-sm font-semibold text-orange-700 dark:text-orange-300">{uploadingPres === b.id ? '⏳ Загружаю и разбираю слайды...' : '⬆ Перетащи сюда .pptx/.pdf или кликни'}</div>
                          <div className="text-xs text-orange-600/80 dark:text-orange-400/80 mt-1">Поддерживается .pptx .ppt .pdf до 50MB — слайды и картинки извлекутся автоматически</div>
                          <input type="file" className="hidden" accept=".ppt,.pptx,.pdf" onChange={e => { const f = e.target.files?.[0]; if (f) handlePresUpload(b.id, f); (e.target as HTMLInputElement).value = '' }} disabled={uploadingPres === b.id} />
                        </label>
                        <div className="text-xs text-slate-500 dark:text-slate-400">После загрузки презентация появится в списке «Выбрать» и сразу привяжется к уроку.</div>
                      </div>
                    )}
                    {getPresTab(b.id) === 'create' && (
                      <div className="space-y-2 p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60">
                        <div className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">Быстро создать пустую презентацию</div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input value={quickPresTitle} onChange={e => setQuickPresTitle(e.target.value)} placeholder="Название, напр. Ребусы — 5 класс" className="w-full sm:flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm" />
                          <button type="button" onClick={() => handleQuickCreatePres(b.id)} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shrink-0">Создать и выбрать</button>
                        </div>
                        <Link to="/presentations/new" target="_blank" className="text-xs text-indigo-600 dark:text-indigo-400 underline">Открыть полный редактор →</Link>
                      </div>
                    )}
                    {!!b.data.presentation_id && !options.presentations.find((p: any) => String(p.id) === String(b.data.presentation_id)) && (
                      optsLoading ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 p-2 rounded-xl">Загружаю список презентаций…</div>
                      ) : (
                        <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-2.5 rounded-xl space-y-2">
                          <div>Презентация id {String(b.data.presentation_id)} недоступна (удалена или нет доступа).</div>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => { updateBlock(b.id, { presentation_id: null }); setPresTabs(p => ({ ...p, [b.id]: 'select' })) }} className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold">Выбрать другую</button>
                            <button type="button" onClick={() => { setBlocks(bl => bl.filter(x => x.id !== b.id)) }} className="px-2.5 py-1 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 font-semibold">Удалить блок</button>
                            <button type="button" onClick={() => refreshOptions()} className="underline">обновить список</button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
                {b.type === 'test' && (
                  <div className="space-y-3">
                    {/* Выбран */}
                    {!!b.data.test_id && options.tests.find((t: any) => String(t.id) === String(b.data.test_id)) && (
                      <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 p-2.5 rounded-xl flex items-center justify-between gap-2">
                        <span>✓ Выбран тест: <b>{options.tests.find((t: any) => String(t.id) === String(b.data.test_id))?.title}</b> ({options.tests.find((t: any) => String(t.id) === String(b.data.test_id))?.questions_count ?? 0} вопр.)</span>
                        <span className="flex items-center gap-2 shrink-0">
                          <Link to={withFrom(`/tests/${b.data.test_id}/take`)} target="_blank" className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-semibold no-underline">Открыть ↗</Link>
                          <button type="button" onClick={() => updateBlock(b.id, { test_id: null })} className="text-xs underline">Сменить</button>
                        </span>
                      </div>
                    )}
                    {!!b.data.test_id && !options.tests.find((t: any) => String(t.id) === String(b.data.test_id)) && (
                      optsLoading ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 p-2 rounded-xl">Загружаю список тестов…</div>
                      ) : (
                        <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-2.5 rounded-xl space-y-2">
                          <div>Тест id {String(b.data.test_id)} недоступен (удалён или нет доступа).</div>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => updateBlock(b.id, { test_id: null })} className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold">Выбрать другой</button>
                            <button type="button" onClick={() => { setBlocks(bl => bl.filter(x => x.id !== b.id)) }} className="px-2.5 py-1 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 font-semibold">Удалить блок</button>
                          </div>
                        </div>
                      )
                    )}
                    {errors.blocks?.[b.id] && <div className="text-xs text-red-600 dark:text-red-400">⚠ {errors.blocks?.[b.id]}</div>}
                    {!testInlineOpen[b.id] ? (
                      <>
                        <select value={b.data.test_id || ''} onChange={e => { updateBlock(b.id, { test_id: e.target.value ? Number(e.target.value) : null }); if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } })) }} className={`w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white ${errors.blocks?.[b.id] ? 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40' : ''}`}>
                          <option value="">— выбери готовый тест —</option>
                          {options.tests.map((t: any) => <option key={t.id} value={t.id}>{t.title} ({t.questions_count ?? t.questions?.length ?? 0} вопр.)</option>)}
                        </select>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => { setTestInlineOpen(p => ({ ...p, [b.id]: true })); setInlineTests(prev => ({ ...prev, [b.id]: getInlineTest(b.id) })) }} className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Создать тест прямо здесь</button>
                          <Link to="/tests/new" target="_blank" className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm">Открыть конструктор тестов →</Link>
                          <button type="button" onClick={() => refreshOptions()} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm">↻ Обновить</button>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">После создания тест сразу появится в списке и урок останется — не нужно уходить со страницы. Остальные блоки урока никуда не денутся.</div>
                      </>
                    ) : (
                      <div className="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="text-sm font-bold text-slate-900 dark:text-white">Новый тест для урока</div>
                          <button type="button" onClick={() => setTestInlineOpen(p => ({ ...p, [b.id]: false }))} className="min-h-[40px] px-3 py-1.5 text-sm font-semibold rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700">✕ Свернуть</button>
                        </div>
                        {AI_FEATURES && (
                          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 space-y-2" data-testid="lb-ai">
                            <button type="button" onClick={() => setLtAiOpen(p => ({ ...p, [b.id]: !p[b.id] }))}
                              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 text-sm" data-testid="lb-ai-btn">
                              Создать вопросы автоматически {ltAiOpen[b.id] ? '▾' : '▸'}
                            </button>
                            {ltAiOpen[b.id] && (
                              <div className="space-y-2" data-testid="lb-ai-panel">
                                <textarea value={ltAiPrompt} onChange={e => setLtAiPrompt(e.target.value)}
                                  placeholder="Например: тест на тему «Атомы» для 6 класса, простые вопросы, по-русски"
                                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-sm min-h-[64px]" />
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                    Вопросов (1–40):
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={ltAiCountInput}
                                      onChange={e => {
                                        const raw = e.target.value.replace(/[^\d]/g, '')
                                        setLtAiCountInput(raw)
                                        if (raw !== '') {
                                          const n = Math.max(1, Math.min(40, parseInt(raw, 10) || 1))
                                          setLtAiCount(n)
                                        }
                                      }}
                                      onBlur={() => {
                                        const n = Math.max(1, Math.min(40, parseInt(ltAiCountInput, 10) || ltAiCount || 10))
                                        setLtAiCount(n)
                                        setLtAiCountInput(String(n))
                                      }}
                                      placeholder="10"
                                      className="w-16 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-bold text-slate-900 dark:text-white"
                                    />
                                  </label>
                                  <div className="flex items-center gap-1">
                                    {[5, 10, 15, 20, 30, 40].map(n => (
                                      <button
                                        key={n}
                                        type="button"
                                        onClick={() => { setLtAiCount(n); setLtAiCountInput(String(n)) }}
                                        className={`px-2 py-1 rounded-md text-xs font-bold border transition ${ltAiCount === n && ltAiCountInput === String(n) ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-700'}`}
                                      >
                                        {n}
                                      </button>
                                    ))}
                                  </div>
                                  <button type="button" onClick={() => ltAiGenerate(b.id)} disabled={ltAiBusy}
                                    className="ml-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-50" data-testid="lb-ai-gen">
                                    {ltAiBusy ? '⏳ Думаю…' : 'Сгенерировать'}
                                  </button>
                                </div>
                                {ltAiSrc && <div className={`text-[11px] font-bold px-2 py-1 rounded-lg w-fit ${ltAiSrc.startsWith('gemini') ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'}`}>{ltAiSrc.startsWith('gemini') ? 'сгенерировано автоматически' : 'офлайн-генератор'}</div>}
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">Вопросы добавятся в список ниже — проверь и поправь, потом сохрани тест.</div>
                              </div>
                            )}
                          </div>
                        )}
                        <input value={getInlineTest(b.id).title} onChange={e => setInlineTests(prev => ({ ...prev, [b.id]: { ...getInlineTest(b.id), title: e.target.value } }))} placeholder="Название теста, напр. Ребусы — проверка" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-sm font-semibold" />
                        <textarea value={getInlineTest(b.id).desc} onChange={e => setInlineTests(prev => ({ ...prev, [b.id]: { ...getInlineTest(b.id), desc: e.target.value } }))} placeholder="Описание (необязательно)" rows={2} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-sm" />
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                          <label className="flex items-center gap-1">Проходной % <input type="number" value={getInlineTest(b.id).pass} onChange={e => setInlineTests(prev => ({ ...prev, [b.id]: { ...getInlineTest(b.id), pass: parseInt(e.target.value) || 0 } }))} className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white ml-1" /></label>
                          <span className="text-slate-400">• урок не пропадёт, тест создастся отдельно</span>
                        </div>
                        <div className="space-y-3">
                          {getInlineTest(b.id).questions.map((q, qi) => (
                            <div key={qi} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                              <div className="flex gap-2">
                                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">{qi + 1}</span>
                                <textarea value={q.text} onChange={e => setInlineTests(prev => {
                                  const cur = getInlineTest(b.id); const qs = [...cur.questions]; qs[qi] = { ...qs[qi], text: e.target.value }; return { ...prev, [b.id]: { ...cur, questions: qs } }
                                })} placeholder={`Вопрос ${qi + 1}`} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-medium" rows={2} />
                                <button type="button" onClick={() => setInlineTests(prev => { const cur = getInlineTest(b.id); return { ...prev, [b.id]: { ...cur, questions: cur.questions.filter((_, i) => i !== qi) } } })} className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg">🗑</button>
                              </div>
                              <div className="flex flex-wrap gap-2 text-xs text-slate-700 dark:text-slate-300">
                                <select value={q.type} onChange={e => setInlineTests(prev => { const cur = getInlineTest(b.id); const qs = [...cur.questions]; qs[qi] = { ...qs[qi], type: e.target.value }; return { ...prev, [b.id]: { ...cur, questions: qs } } })} className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                                  <option value="single">Один ответ</option><option value="multiple">Несколько</option><option value="true_false">Верно/Неверно</option>
                                </select>
                                <label className="flex items-center gap-1">Баллы <input type="number" value={q.points} onChange={e => setInlineTests(prev => { const cur = getInlineTest(b.id); const qs = [...cur.questions]; qs[qi] = { ...qs[qi], points: parseInt(e.target.value) || 1 }; return { ...prev, [b.id]: { ...cur, questions: qs } } })} className="w-14 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" /></label>
                              </div>
                              <div className="space-y-1.5">
                                {q.options.map((o, oi) => (
                                  <div key={oi} className="flex items-center gap-2">
                                    <input type={q.type === 'multiple' ? 'checkbox' : 'radio'} name={q.type === 'multiple' ? undefined : `inline-q-${b.id}-${qi}`} checked={o.is_correct} className="accent-emerald-600" onChange={e => setInlineTests(prev => {
                                      const cur = getInlineTest(b.id); const qs = [...cur.questions];
                                      if (q.type === 'single' || q.type === 'true_false') {
                                        qs[qi] = { ...qs[qi], options: qs[qi].options.map((op, idx) => ({ ...op, is_correct: idx === oi })) }
                                      } else { const opts = [...qs[qi].options]; opts[oi] = { ...opts[oi], is_correct: e.target.checked }; qs[qi] = { ...qs[qi], options: opts } }
                                      return { ...prev, [b.id]: { ...cur, questions: qs } }
                                    })} />
                                    <input value={o.text} onChange={e => setInlineTests(prev => { const cur = getInlineTest(b.id); const qs = [...cur.questions]; const opts = [...qs[qi].options]; opts[oi] = { ...opts[oi], text: e.target.value }; qs[qi] = { ...qs[qi], options: opts }; return { ...prev, [b.id]: { ...cur, questions: qs } } })} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm" placeholder={`Вариант ${oi + 1}`} />
                                    <button type="button" onClick={() => setInlineTests(prev => { const cur = getInlineTest(b.id); const qs = [...cur.questions]; qs[qi] = { ...qs[qi], options: qs[qi].options.filter((_, i) => i !== oi) }; return { ...prev, [b.id]: { ...cur, questions: qs } } })} className="text-xs px-1.5 py-1 text-slate-400 hover:text-red-500">✕</button>
                                  </div>
                                ))}
                                <button type="button" onClick={() => setInlineTests(prev => { const cur = getInlineTest(b.id); const qs = [...cur.questions]; qs[qi] = { ...qs[qi], options: [...qs[qi].options, { text: 'Новый вариант', is_correct: false }] }; return { ...prev, [b.id]: { ...cur, questions: qs } } })} className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">+ Вариант</button>
                              </div>
                            </div>
                          ))}
                          <button type="button" onClick={() => setInlineTests(prev => { const cur = getInlineTest(b.id); return { ...prev, [b.id]: { ...cur, questions: [...cur.questions, { text: 'Новый вопрос', type: 'single', points: 1, options: [{ text: 'Вариант 1', is_correct: true }, { text: 'Вариант 2', is_correct: false }] }] } } })} className="w-full py-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400 text-sm font-medium">+ Добавить вопрос</button>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={async () => {
                            const cur = getInlineTest(b.id)
                            if (!cur.title.trim()) { toast('Укажи название теста', 'error'); return }
                            if (!cur.questions.length || cur.questions.some(q => !q.text.trim())) { toast('Заполни все вопросы', 'error'); return }
                            try {
                              const payload = { title: cur.title.trim(), description: cur.desc.trim(), pass_score: cur.pass, time_limit: 0, is_public: false, is_lesson_private: true, ...(lessonLinkId ? { lesson: Number(lessonLinkId) } : {}), questions: cur.questions.map((q, i) => ({ ...q, order: i, options: q.options.map((o, j) => ({ ...o, order: j })) })) }
                              const r = await client.post('/tests/', payload)
                              const newTest = r.data
                              setOptions((o: any) => ({ ...o, tests: [newTest, ...(o.tests || [])] }))
                              updateBlock(b.id, { test_id: newTest.id })
                              setTestInlineOpen(p => ({ ...p, [b.id]: false }))
                              toast(`Тест "${newTest.title}" создан и выбран для урока ✓`, 'success')
                            } catch (e: any) { toast(e?.response?.data?.detail || JSON.stringify(e?.response?.data) || 'Ошибка создания теста', 'error') }
                          }} className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm">Создать тест и привязать к уроку</button>
                          <button type="button" onClick={() => setTestInlineOpen(p => ({ ...p, [b.id]: false }))} className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm">Отмена</button>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">Важно: урок не пропадёт — после создания теста ты останешься в конструкторе урока, просто выбери предмет и нажми «Опубликовать урок».</div>
                      </div>
                    )}
                  </div>
                )}
                {b.type === 'word' && (
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={b.data.word_id || ''}
                        onChange={e => {
                          const wid = e.target.value ? Number(e.target.value) : null
                          const found = (options.words || []).find((w: any) => String(w.id) === String(wid))
                          updateBlock(b.id, { word_id: wid, title: found?.title || '' })
                          if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } }))
                        }}
                        className={`w-full sm:flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm ${errors.blocks?.[b.id] ? 'border-red-400' : ''}`}
                      >
                        <option value="">— выбери документ из мини-Word —</option>
                        {(options.words || []).map((w: any) => (
                          <option key={w.id} value={w.id}>{w.title} ({w.page_size || 'A4'})</option>
                        ))}
                      </select>
                      <Link to="/word" target="_blank" className="px-3 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold inline-flex items-center justify-center whitespace-nowrap">
                        Открыть Word ↗
                      </Link>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60">
                      <input
                        value={quickWordTitle}
                        onChange={e => setQuickWordTitle(e.target.value)}
                        placeholder="Или быстро создать новый Word-документ (название)…"
                        className="w-full sm:flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleQuickCreateWord(b.id)}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
                      >
                        + Создать Word
                      </button>
                    </div>
                    {errors.blocks?.[b.id] && <div className="text-xs text-red-600 dark:text-red-400">⚠ {errors.blocks?.[b.id]}</div>}
                  </div>
                )}
                {b.type === 'code' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        value={b.data.title || ''}
                        onChange={e => updateBlock(b.id, { title: e.target.value })}
                        placeholder="Заголовок кода, напр. «Цикл for»"
                        className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold"
                      />
                      <select
                        value={b.data.language || 'python'}
                        onChange={e => updateBlock(b.id, { language: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold"
                      >
                        <option value="python">Python (запуск в браузере)</option>
                        <option value="javascript">JavaScript</option>
                      </select>
                    </div>
                    <textarea
                      value={b.data.code || ''}
                      onChange={e => {
                        updateBlock(b.id, { code: e.target.value })
                        if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } }))
                      }}
                      rows={5}
                      spellCheck={false}
                      placeholder={'for i in range(1, 6):\n    print(f"Шаг {i}")'}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-950 text-emerald-300 font-mono text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                    />
                    {options.codes.length > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs text-slate-500">
                        <span className="shrink-0">Или выбери готовую задачу из базы:</span>
                        <select
                          value={b.data.code_id || ''}
                          onChange={e => {
                            updateBlock(b.id, { code_id: e.target.value ? Number(e.target.value) : null })
                            if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } }))
                          }}
                          className="w-full sm:flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                        >
                          <option value="">— использовать код выше —</option>
                          {options.codes.map((c: any) => <option key={c.id} value={c.id}>{c.title} ({c.language})</option>)}
                        </select>
                      </div>
                    )}
                    {errors.blocks?.[b.id] && <div className="text-xs text-red-600 dark:text-red-400">⚠ {errors.blocks?.[b.id]}</div>}
                  </div>
                )}
                {b.type === 'board' && <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-200 dark:border-emerald-800 text-sm dark:text-emerald-200 flex items-center gap-2"><PenTool size={16} /> Личная доска 2D/3D — ученик откроет интерактивную доску с графиками, геометрией и 3D-фигурами.</div>}
                {b.type === 'video' && (
                  <div className="space-y-2">
                    <input value={b.data.url || ''} onChange={e => {
                      const raw = e.target.value
                      const emb = toEmbedUrl(raw)
                      updateBlock(b.id, { url: raw.includes('youtu') ? emb : raw })
                      if (errors.blocks?.[b.id]) setErrors(prev => ({ ...prev, blocks: { ...prev.blocks!, [b.id]: '' } }))
                    }} placeholder="Вставь любую ссылку YouTube / Shorts (автоматически станет плеером)" className="w-full px-3.5 py-2.5 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 dark:text-white text-sm" />
                    {b.data.url && toEmbedUrl(b.data.url).startsWith('https://www.youtube.com/embed/') && (
                      <div className="aspect-video rounded-xl overflow-hidden border dark:border-slate-700">
                        <iframe src={toEmbedUrl(b.data.url)} className="w-full h-full" allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" title="preview" />
                      </div>
                    )}
                    {b.data.url && !toEmbedUrl(b.data.url).startsWith('https://www.youtube.com/embed/') && !b.data.url.startsWith('https://player.vimeo.com/') && (
                      <div className="text-xs text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 p-2 rounded-xl">Скопируй ссылку из браузера YouTube — она автоматически конвертируется в embed.</div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {blocks.length === 0 && <div className="text-center py-8 bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 text-slate-400">Добавь первый блок ↑</div>}
          </div>

          <div className="flex gap-3">
            <button onClick={handleCancel} type="button" className="flex-1 py-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-lg hover:bg-slate-50 dark:hover:bg-slate-700">Отмена</button>
            <button onClick={save} disabled={saving} className="flex-[2] py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-lg flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"><Save size={20} />{saving ? 'Сохранение...' : (isNew ? 'Опубликовать урок' : 'Сохранить изменения')}</button>
          </div>
          <div className="text-center">
            <Link to="/lessons" className="text-sm text-slate-500 dark:text-slate-400 hover:text-indigo-600">← К списку уроков</Link>
          </div>
        </>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-700 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><BookOpen size={16} /> Предпросмотр как увидит ученик</div>
          <h1 className="text-2xl font-bold dark:text-white">{title || 'Без названия'}</h1>
          <p className="text-slate-600 dark:text-slate-300">{desc || 'Без описания'}</p>
          {selectedSubject && <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-white text-sm" style={{ background: selectedSubject.color }}>{selectedSubject.icon} {selectedSubject.name}</span>}
          <div className="space-y-3 mt-6">
            {blocks.map((b, i) => (
              <div key={b.id} className="p-4 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 dark:text-slate-100">
                <div className="text-xs font-bold text-slate-400">БЛОК {i + 1} • {b.type.toUpperCase()}</div>
                {renderPreviewBlock(b)}
              </div>
            ))}
          </div>
          <button onClick={() => setPreview(false)} className="w-full mt-4 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold">Вернуться к редактору</button>
        </div>
      )}
    </div>
  )
}
