import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Layers, Presentation as PresIcon, FlaskConical, Plus, Upload, Search, BookOpen, X, Download, Trash2, FileText } from 'lucide-react'
import client, { mediaUrl, mediaSrc } from '../api/client'
import { openMediaFile } from '../utils/fileOpen'
import { sanitizeHtml } from '../utils/sanitize'
import { isStudent } from '../utils/role'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'
import PdfViewer from '../components/PdfViewer'

async function fetchAllPages(url: string, maxPages = 10): Promise<any[]> {
  const out: any[] = []
  let nextUrl: string | null = url
  let page = 0
  while (nextUrl && page < maxPages) {
    const r: any = await client.get(nextUrl)
    const d = r.data
    if (Array.isArray(d)) return d
    if (Array.isArray(d?.results)) out.push(...d.results)
    const nxt = d?.next
    if (!nxt) break
    try {
      const u = new URL(nxt, window.location.origin)
      const path = u.pathname.replace(/^\/api/, '') + u.search
      nextUrl = path
    } catch {
      nextUrl = null
    }
    page++
  }
  return out
}

function getBookFormatLabel(b: any): string {
  const path = String(b?.file || b?.url || b?.title || '').toLowerCase()
  if (b?.file_type === 'pdf' || path.endsWith('.pdf')) return 'PDF'
  if (path.endsWith('.docx') || path.endsWith('.doc')) return 'Word (.docx)'
  if (path.endsWith('.txt') || path.endsWith('.md')) return 'TXT'
  if (path.endsWith('.pptx') || path.endsWith('.ppt')) return 'PPTX'
  if (path.endsWith('.xlsx') || path.endsWith('.xls') || path.endsWith('.csv')) return 'Excel'
  return b?.file_type === 'document' ? 'Word / Док' : 'Файл'
}

// Страница предмета: четыре вкладки — Уроки / Презентации / Тесты / Книги.
// Учителю: создание и загрузка прямо внутри вкладки; ученику — просмотр и прохождение.
export default function SubjectDetail(){
  const {t}=useLang()
  const {slug}=useParams()
  const [searchParams, setSearchParams]=useSearchParams()
  const [subject,setSubject]=useState<any>(null)
  const initTab = (()=>{
    const raw = (searchParams.get('tab') || '').toLowerCase()
    if (raw === 'pres' || raw === 'presentations') return 'pres'
    if (raw === 'tests' || raw === 'test') return 'tests'
    if (raw === 'books' || raw === 'files') return 'books'
    return 'lessons'
  })()
  const [tab,setTab]=useState<'lessons'|'pres'|'tests'|'books'>(initTab)
  const [lessons,setLessons]=useState<any[]>([])
  const [pres,setPres]=useState<any[]>([])
  const [tests,setTests]=useState<any[]>([])
  const [books,setBooks]=useState<any[]>([])
  const [book,setBook]=useState<any>(null)
  const [q,setQ]=useState('')
  const [me,setMe]=useState<any>(null)
  const [uploading,setUploading]=useState(false)
  const [bookObjUrl,setBookObjUrl]=useState('')
  const [bookHtml,setBookHtml]=useState('')
  const [bookText,setBookText]=useState('')
  const [bookLoading,setBookLoading]=useState(false)
  const [bookErr,setBookErr]=useState('')
  const [pendingBook,setPendingBook]=useState<File|null>(null)
  const [bookTitle,setBookTitle]=useState('')
  const fileRef=useRef<HTMLInputElement>(null)

  useEffect(()=>{
    const raw = (searchParams.get('tab') || '').toLowerCase()
    if (raw === 'pres' || raw === 'presentations') setTab('pres')
    else if (raw === 'tests' || raw === 'test') setTab('tests')
    else if (raw === 'books' || raw === 'files') setTab('books')
    else if (raw === 'lessons') setTab('lessons')
  },[searchParams])

  useEffect(()=>{
    client.get('/subjects/').then(r=>{
      const arr=Array.isArray(r.data)?r.data:r.data.results||[]
      setSubject(arr.find((s:any)=>String(s.slug)===String(slug))||null)
    }).catch(()=>{})
    // свежий профиль с сервера (localStorage может быть протухшим после смены роли)
    client.get('/auth/me/').then(r=>setMe(r.data)).catch(()=>{
      const raw=localStorage.getItem('user')
      if(raw) try{ setMe(JSON.parse(raw)) }catch{}
    })
  },[slug])

  useEffect(()=>{
    if(!slug) return
    const s=encodeURIComponent(slug)
    fetchAllPages(`/lessons/?subject=${s}`).then(setLessons).catch(()=>setLessons([]))
    fetchAllPages(`/presentations/?subject=${s}`).then(setPres).catch(()=>setPres([]))
    fetchAllPages(`/tests/?subject=${s}`).then(setTests).catch(()=>setTests([]))
    loadBooks()
  },[slug])

  // перезагружаем данные активной вкладки при каждом переключении —
  // чтобы после загрузки файла/перезапуска бэкенда список был свежим
  useEffect(()=>{
    if(!slug) return
    const s=encodeURIComponent(slug)
    if(tab==='lessons') fetchAllPages(`/lessons/?subject=${s}`).then(setLessons).catch(()=>{})
    if(tab==='pres') fetchAllPages(`/presentations/?subject=${s}`).then(setPres).catch(()=>{})
    if(tab==='tests') fetchAllPages(`/tests/?subject=${s}`).then(setTests).catch(()=>{})
    if(tab==='books') loadBooks()
  },[slug,tab])

  const canEdit=(item:any)=>{
    if(!me) return false
    if(me.role==='admin'||me.is_staff) return true
    return String(item.owner)===String(me.id)||String(item.owner_id)===String(me.id)
  }
  const isTeacher=!isStudent()
  const isAdmin=!!me && (me.role==='admin'||me.is_staff)

  const loadBooks=()=>{
    const s=encodeURIComponent(slug||'')
    fetchAllPages(`/files/?subject=${s}`).then(arr=>{
      setBooks(arr.filter((f:any)=>f.file_type==='pdf'||f.file_type==='document'))
    }).catch(()=>setBooks([]))
  }
  const canDeleteFile=(f:any)=> me && (me.role==='admin'||me.is_staff || String(f.owner)===String(me.id) || String(f.owner_id)===String(me.id))
  const delBook=async(e:any,f:any)=>{
    e.stopPropagation()
    if(!confirm(t('del_confirm'))) return
    try{
      await client.delete(`/files/${f.id}/`)
      setBooks(prev=>prev.filter(x=>x.id!==f.id))
      if(book?.id===f.id){ if(bookObjUrl) URL.revokeObjectURL(bookObjUrl); setBook(null); setBookObjUrl('') }
      toast(t('file_deleted'),'success')
    }catch(err:any){
      toast(err?.response?.data?.detail||t('lessons_del_err'),'error')
    }
  }
  // Открытие книги/документа:
  // - PDF -> открываем как application/pdf blob во встроенном ридере
  // - Word (.docx) -> рендерим форматированный документ через mammoth (или preview_text с бэкенда)
  // - TXT / MD / CSV / DOC -> получаем текст через /files/:id/preview_text/
  const openBook=async(b:any)=>{
    if(bookObjUrl) URL.revokeObjectURL(bookObjUrl)
    setBookObjUrl(''); setBookHtml(''); setBookText(''); setBookErr(''); setBook(b); setBookLoading(true)
    const rawPath = String(b.file || b.url || '').toLowerCase()
    const isPdf = b.file_type === 'pdf' || rawPath.endsWith('.pdf')
    const isDocx = rawPath.endsWith('.docx')
    try{
      if(isPdf){
        const r=await client.get(b.url||mediaUrl(b.file), {responseType:'blob'})
        const blob=new Blob([r.data], {type:'application/pdf'})
        setBookObjUrl(URL.createObjectURL(blob))
      } else if(isDocx){
        try{
          const r=await client.get(b.url||mediaUrl(b.file), {responseType:'arraybuffer'})
          const mammoth:any = await import('mammoth')
          const res = await mammoth.convertToHtml({ arrayBuffer: r.data })
          const html = sanitizeHtml(String(res?.value || ''))
          if(html.trim()){
            setBookHtml(html)
          } else {
            const pr = await client.get(`/files/${b.id}/preview_text/`)
            const ph = sanitizeHtml(String(pr.data?.html || ''))
            if(ph.trim()) setBookHtml(ph)
            else setBookText(String(pr.data?.text || ''))
          }
        }catch{
          const pr = await client.get(`/files/${b.id}/preview_text/`)
          const ph = sanitizeHtml(String(pr.data?.html || ''))
          if(ph.trim()) setBookHtml(ph)
          else setBookText(String(pr.data?.text || ''))
        }
      } else {
        const pr = await client.get(`/files/${b.id}/preview_text/`)
        const ph = sanitizeHtml(String(pr.data?.html || ''))
        if(ph.trim()) setBookHtml(ph)
        else setBookText(String(pr.data?.text || ''))
      }
    }catch(e:any){
      setBookErr(t('books_load_err'))
    }
    setBookLoading(false)
  }
  useEffect(()=>()=>{ if(bookObjUrl) URL.revokeObjectURL(bookObjUrl) },[bookObjUrl])

  const uploadPres=async(file:File)=>{
    setUploading(true)
    try{
      const fd=new FormData()
      fd.append('file',file)
      fd.append('title',file.name.replace(/\.[^/.]+$/,''))
      if(subject?.id) fd.append('subject',String(subject.id))
      fd.append('is_public','true')
      const r=await client.post('/presentations/import/', fd, {headers:{'Content-Type':'multipart/form-data'}})
      const count=r.data?.slides_count ?? r.data?.slides?.length ?? 0
      toast(`${t('pres_uploaded')} — ${count} ${t('pres_slides_short')}`,'success')
      const s=encodeURIComponent(slug||'')
      client.get(`/presentations/?subject=${s}`).then(rr=>setPres(Array.isArray(rr.data)?rr.data:rr.data.results||[])).catch(()=>{})
    }catch(e:any){
      toast(e?.response?.data?.detail||e?.response?.data?.error||t('pres_import_err'),'error')
    }
    setUploading(false)
  }

  const uploadBook=async(title:string)=>{
    if(!pendingBook) return
    const file=pendingBook
    setUploading(true)
    try{
      const fd=new FormData()
      fd.append('file',file)
      fd.append('title',(title||file.name.replace(/\.[^/.]+$/,'')).trim())
      if(subject?.id) fd.append('subject',String(subject.id))
      fd.append('is_public','true')
      await client.post('/files/', fd, {headers:{'Content-Type':'multipart/form-data'}})
      toast(t('books_uploaded'),'success')
      setPendingBook(null); setBookTitle('')
      loadBooks()
    }catch(e:any){
      toast(e?.response?.data?.detail||e?.response?.data?.error||t('pres_import_err'),'error')
    }
    setUploading(false)
  }

  const humanSize=(n:number)=>{
    if(!n) return ''
    if(n<1024*1024) return `${Math.round(n/1024)} KB`
    return `${(n/1024/1024).toFixed(1)} MB`
  }

  const fl=lessons.filter(l=>!q||l.title.toLowerCase().includes(q.toLowerCase()))
  const fp=pres.filter(p=>!q||(p.title||'').toLowerCase().includes(q.toLowerCase()))
  const ft=tests.filter(x=>!q||x.title.toLowerCase().includes(q.toLowerCase()))
  const fb=books.filter(b=>!q||(b.title||'').toLowerCase().includes(q.toLowerCase()))

  const tabs=[
    {key:'lessons' as const, label:t('lessons'), icon:Layers, count:lessons.length},
    {key:'pres' as const, label:t('presentations'), icon:PresIcon, count:pres.length},
    {key:'tests' as const, label:t('tests'), icon:FlaskConical, count:tests.length},
    {key:'books' as const, label:t('subj_tab_books'), icon:BookOpen, count:books.length},
  ]

  return (
    <div className="space-y-5 page-enter">
      <div className="bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-2xl border overflow-hidden">
        <div className="h-2" style={{background:subject?.color||'#6366F1'}}/>
        <div className="p-5">
          <Link to="/subjects" className="text-sm text-indigo-600 hover:underline">← {t('subj_back')}</Link>
          <h1 className="text-2xl font-display font-bold mt-2 flex items-center gap-3 dark:text-white">
            <span className="w-11 h-11 rounded-xl flex items-center justify-center text-xl" style={{background:`${subject?.color||'#6366F1'}15`}}>{subject?.icon||'📘'}</span>
            {subject?.name||slug}
          </h1>
          {subject?.description && <p className="text-sm text-slate-500 mt-2">{subject.description}</p>}
        </div>
        <div className="flex border-t dark:border-slate-800 overflow-x-auto tab-scroll">
          {tabs.map(x=>(
            <button key={x.key} onClick={()=>{ setTab(x.key); setSearchParams({ tab: x.key }, { replace: true }) }}
              className={`px-4 py-3 text-sm font-semibold flex items-center gap-2 whitespace-nowrap border-b-2 transition ${tab===x.key?'border-indigo-600 text-indigo-600 bg-indigo-50/50 dark:bg-indigo-900/20':'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>
              <x.icon size={16}/>{x.label}<span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">{x.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-xs min-w-0">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder={t('lessons_search_ph')} className="pl-9 pr-4 py-2.5 min-h-[44px] rounded-xl border bg-white w-full focus-ring dark:bg-slate-900 dark:text-white text-sm"/>
        </div>
        {isTeacher && tab==='lessons' && <Link to={`/lessons/new?subject=${slug}`} className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shrink-0"><Plus size={16}/>{t('create')}</Link>}
        {isTeacher && tab==='pres' && <>
          <Link to={`/presentations/new?subject=${slug}`} className="flex-1 sm:flex-initial px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shrink-0"><Plus size={16}/>{t('create')}</Link>
          <button onClick={()=>fileRef.current?.click()} disabled={uploading} className="flex-1 sm:flex-initial px-4 py-2.5 min-h-[44px] rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"><Upload size={16}/>{uploading?'...':t('subj_upload')}</button>
          <input ref={fileRef} type="file" accept=".pptx,.ppt,.pdf" className="hidden" onChange={e=>{const f=e.target.files?.[0]; if(f) uploadPres(f); e.target.value=''}}/>
        </>}
        {isTeacher && tab==='tests' && <Link to={`/tests/new?subject=${slug}`} className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shrink-0"><Plus size={16}/>{t('create')}</Link>}
        {isAdmin && tab==='books' && <>
          <button onClick={()=>fileRef.current?.click()} disabled={uploading} className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"><Upload size={16}/>{uploading?'...':`${t('subj_upload_book')} (PDF, Word, TXT)`}</button>
          <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.txt,.md" className="hidden" onChange={e=>{const f=e.target.files?.[0]; if(f){ setPendingBook(f); setBookTitle(f.name.replace(/\.[^/.]+$/,'')) } e.target.value=''}}/>
        </>}
      </div>

      {tab==='lessons' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {fl.map(l=>(
            <Link key={l.id} to={`/lessons/${l.id}`} className="bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-2xl border p-4 hover:shadow-md transition block">
              <h3 className="font-bold line-clamp-2 dark:text-white">{l.title}</h3>
              {l.description && <p className="text-sm text-slate-500 line-clamp-2 mt-1">{l.description}</p>}
              <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                <span>{l.blocks_count ?? 0} {t('subj_blocks')}</span>
                {canEdit(l) && <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 font-semibold">{l.is_public?t('subj_public'):t('subj_private')}</span>}
              </div>
            </Link>
          ))}
          {fl.length===0 && <div className="col-span-full text-center py-10 text-slate-400">{t('subj_empty_lessons')}</div>}
        </div>
      )}

      {tab==='pres' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {fp.map(p=>(
            <Link key={p.id} to={`/presentations/${p.id}`} className="bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-2xl border p-4 hover:shadow-md transition block">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-500 dark:text-orange-400"><PresIcon size={16}/></span>
                <h3 className="font-bold line-clamp-2 dark:text-white">{p.title}</h3>
              </div>
              <div className="mt-3 text-xs text-slate-400">{p.slides_count ?? p.slides?.length ?? 0} {t('pres_slides_short')}</div>
            </Link>
          ))}
          {fp.length===0 && <div className="col-span-full text-center py-10 text-slate-400">{t('subj_empty_pres')}</div>}
        </div>
      )}

      {tab==='tests' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ft.map(x=>(
            <div key={x.id} className="bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-2xl border p-4 hover:shadow-md transition">
              <h3 className="font-bold line-clamp-2 dark:text-white">{x.title}</h3>
              {x.description && <p className="text-sm text-slate-500 line-clamp-2 mt-1">{x.description}</p>}
              <div className="mt-3 flex items-center gap-2 text-xs">
                <span className="text-slate-400">{x.questions_count ?? 0} {t('subj_questions')}</span>
                {canEdit(x) && <Link to={`/tests/${x.id}/edit`} className="ml-auto px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center">{t('subj_edit')}</Link>}
                <Link to={`/tests/${x.id}/take`} className={`${canEdit(x)?'':'ml-auto'} px-3 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 text-white font-semibold flex items-center justify-center`}>{t('subj_take')}</Link>
              </div>
            </div>
          ))}
          {ft.length===0 && <div className="col-span-full text-center py-10 text-slate-400">{t('subj_empty_tests')}</div>}
        </div>
      )}
      {tab==='books' && (
        <div className="space-y-4">
          {isTeacher && !isAdmin && <p className="text-xs text-slate-400">{t('books_admin_only')}</p>}
          {book && (
            <div className="bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-2xl border overflow-hidden">
              <div className="px-4 py-2.5 flex items-center gap-2 border-b dark:border-slate-800">
                <BookOpen size={16} className="text-cyan-600 shrink-0"/>
                <span className="font-bold text-sm truncate dark:text-white">{book.title}</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                  {getBookFormatLabel(book)}
                </span>
                {bookObjUrl ? (
                  <a href={bookObjUrl} target="_blank" rel="noopener noreferrer" className="ml-auto px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 shrink-0"><Download size={13}/>{t('books_open_new')}</a>
                ) : (
                  <button onClick={()=>openMediaFile(mediaSrc(book.url||book.file), book.title).catch(()=>alert(t('books_load_err')))} className="ml-auto px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 shrink-0"><Download size={13}/>{t('books_download')}</button>
                )}
                <button onClick={()=>{ if(bookObjUrl) URL.revokeObjectURL(bookObjUrl); setBook(null); setBookObjUrl(''); setBookHtml(''); setBookText('') }} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500"><X size={14}/></button>
              </div>
              {bookLoading ? (
                <div className="p-14 text-center text-sm text-slate-500 dark:text-slate-400">⏳ {t('books_loading')}</div>
              ) : bookObjUrl ? (
                <div className="p-2 sm:p-3 bg-slate-100 dark:bg-slate-950/80">
                  <PdfViewer blobUrl={bookObjUrl} fileId={book.id} maxHeightClass="max-h-[72vh]" />
                </div>
              ) : bookHtml ? (
                <div className="p-6 sm:p-10 max-h-[75vh] overflow-y-auto bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                  <div
                    className="max-w-3xl mx-auto prose dark:prose-invert prose-slate text-sm sm:text-base leading-relaxed space-y-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2"
                    dangerouslySetInnerHTML={{ __html: bookHtml }}
                  />
                </div>
              ) : bookText ? (
                <div className="p-6 sm:p-10 max-h-[75vh] overflow-y-auto bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                  <pre className="max-w-3xl mx-auto whitespace-pre-wrap font-sans text-sm sm:text-base leading-relaxed">{bookText}</pre>
                </div>
              ) : (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  <FileText size={36} className="mx-auto mb-3 opacity-40"/>
                  <p>{bookErr||t('books_doc_hint')}</p>
                  <button onClick={()=>openMediaFile(mediaSrc(book.url||book.file), book.title).catch(()=>alert(t('books_load_err')))} className="inline-block mt-3 px-4 py-2 rounded-xl bg-cyan-600 text-white text-sm font-semibold"><Download size={14} className="inline mr-1"/>{t('books_download')}</button>
                </div>
              )}
            </div>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {fb.map(b=>(
              <div key={b.id} onClick={()=>openBook(b)} className="cursor-pointer text-left bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-2xl border p-4 hover:shadow-md transition">
                <div className="flex items-start gap-2">
                  <span className="p-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 text-cyan-600 dark:text-cyan-400 shrink-0"><BookOpen size={16}/></span>
                  <h3 className="font-bold line-clamp-2 flex-1 dark:text-white">{b.title}</h3>
                  {canDeleteFile(b) && <button onClick={e=>delBook(e,b)} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 shrink-0"><Trash2 size={14}/></button>}
                </div>
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold">{getBookFormatLabel(b)}</span>
                  {b.size ? <span>{humanSize(b.size)}</span> : null}
                  <span className="ml-auto text-cyan-600 font-semibold">{t('subj_open')}</span>
                </div>
              </div>
            ))}
            {fb.length===0 && <div className="col-span-full text-center py-10 text-slate-400">{t('subj_empty_books')}</div>}
          </div>
        </div>
      )}

      {pendingBook && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50" onClick={()=>{ if(!uploading){ setPendingBook(null); setBookTitle('') } }}>
          <div className="bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-2xl border shadow-2xl w-full max-w-md p-5 space-y-3" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold dark:text-white flex items-center gap-2"><BookOpen size={18}/> {t('books_upload_title')}</h2>
              <button onClick={()=>{ if(!uploading){ setPendingBook(null); setBookTitle('') } }} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 dark:text-white" aria-label={t('close')}><X size={18}/></button>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold uppercase shrink-0">{pendingBook.name.endsWith('.pdf')?'PDF':'Word'}</span>
              <span className="truncate">{pendingBook.name}</span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">{t('books_title_label')}</label>
              <input autoFocus value={bookTitle} onChange={e=>setBookTitle(e.target.value)} placeholder={t('books_title_ph')}
                className="w-full px-3 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800 dark:text-white text-sm" onKeyDown={e=>{ if(e.key==='Enter' && bookTitle.trim()) uploadBook(bookTitle) }}/>
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>{ if(!uploading){ setPendingBook(null); setBookTitle('') } }} disabled={uploading} className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-semibold disabled:opacity-50">{t('close')}</button>
              <button onClick={()=>uploadBook(bookTitle)} disabled={uploading||!bookTitle.trim()} className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"><Upload size={15}/>{uploading?'...':t('subj_upload_book')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
