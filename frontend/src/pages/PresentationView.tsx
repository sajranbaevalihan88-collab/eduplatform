import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import client, { mediaUrl } from '../api/client'
import { Eye, Edit, Play, ChevronLeft, ChevronRight, Maximize2, Copy, Trash2, Download } from 'lucide-react'
import { SlideShape, SlideTable, SlideChart } from '../components/SlideVisuals'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'

const resolveSrc = (src?:string)=> src?.startsWith('/media') ? mediaUrl(src) : (src||'')

// YouTube/VK/Rutube → embed-URL (строгий белый список, иначе пустая строка)
const videoEmbedUrl=(src:string)=>{
  const s=(src||'').trim()
  let m=s.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/)
  if(m) return `https://www.youtube.com/embed/${m[1]}`
  m=s.match(/vk\.com\/video(-?\d+)_(\d+)/)
  if(m) return `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}`
  m=s.match(/rutube\.ru\/video\/([\w]+)/)
  if(m) return `https://rutube.ru/play/embed/${m[1]}`
  return ''
}

// Потерянный файл картинки: прячем битую иконку, показываем плейсхолдер (CSS .img-missing)
const imgMissing = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const t = e.currentTarget
  t.style.display = 'none'
  t.parentElement?.classList.add('img-missing')
}

// PowerPoint "shrink text on overflow": если текст не влезает в свой бокс —
// ужимаем zoom так, чтобы влез (иначе строки наползают на соседние блоки).
// Однострочным боксам подбираем ширину (whiteSpace:nowrap-замер), многострочным — высоту.
function FitBox({boxStyle, innerStyle, hasH, paras, className, children}: any){
  const o = useRef<HTMLDivElement|null>(null)
  const el = useRef<HTMLDivElement|null>(null)
  const [,bump] = useState(0)
  const refont = useRef(false)
  useLayoutEffect(()=>{
    const box = o.current, inner = el.current
    if(!box || !inner || !hasH) return
    // веб-шрифт (Liter) подменяется позже — пересчитать после его загрузки
    try{
      if(!refont.current && (document as any)?.fonts?.ready){
        refont.current = true
        ;(document as any).fonts.ready.then(()=>bump(x=>x+1))
      }
    }catch{}
    inner.style.zoom = '1'
    inner.classList.remove('nowrap-probe')
    const ch = box.clientHeight
    const shWrap = inner.scrollHeight
    if(!ch || shWrap <= ch + 3) return
    // высота одной строки (nowrap через класс — перебивает inline pre-wrap)
    inner.classList.add('nowrap-probe')
    const nw = inner.scrollWidth, cw = inner.clientWidth, lineH = inner.scrollHeight
    inner.classList.remove('nowrap-probe')
    let z = ch / shWrap
    // однострочный бокс (высота ~1 строка), текст вылез вширь: ужимаем по ширине
    if((paras||1) === 1 && ch <= lineH * 1.6 && nw > cw && cw > 0){
      z = cw / nw
    }
    z = Math.max(0.5, Math.min(1, z))
    if(z < 0.999) inner.style.zoom = String(z)
  })
  return <div ref={o} style={boxStyle} className={className}><div style={innerStyle}><div ref={el} className="w-full" style={{width:'100%'}}>{children}</div></div></div>
}
// PDF-двойник оригинала: попиксельный рендер страницы через pdf.js (ленивый импорт,
// воркер локальный — работает офлайн; документ кэшируем на URL)
const _pdfDocs = new Map<string, Promise<any>>()
const getPdfDoc = (url:string) => {
  let p = _pdfDocs.get(url)
  if(!p){
    p = (async()=>{
      const pdfjs:any = await import('pdfjs-dist')
      try{
        const w:any = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
        pdfjs.GlobalWorkerOptions.workerSrc = w.default || w
      }catch{}
      return pdfjs.getDocument({url, withCredentials:false}).promise
    })()
    _pdfDocs.set(url, p)
    p.catch(()=>{ _pdfDocs.delete(url) })
  }
  return p
}

function PdfPage({url, page, scale=2, className, style, imgStyle, onError}: any){
  const ref = useRef<HTMLCanvasElement|null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(()=>{
    let dead=false; let task:any=null
    setFailed(false)
    getPdfDoc(url).then(async (doc:any)=>{
      if(dead) return
      try{
        const pg = await doc.getPage(page)
        if(dead) return
        const vp = pg.getViewport({scale})
        const cv = ref.current
        if(!cv) return
        cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height)
        const ctx = cv.getContext('2d')
        if(!ctx) return
        task = pg.render({canvasContext: ctx, viewport: vp})
        await task.promise
      }catch(e:any){
        if(dead) return
        if(e?.name==='RenderingCancelledException') return
        setFailed(true); onError && onError()
      }
    }).catch(()=>{ if(!dead){ setFailed(true); onError && onError() } })
    return ()=>{ dead=true; try{ task?.cancel() }catch{} }
  },[url, page, scale])
  if(failed) return null
  return <canvas ref={ref} className={className} style={{...style, ...(imgStyle||{})}}/>
}

// ленивая миниатюра PDF: рендерим только когда видна
function PdfThumb({url, page, active}: any){
  const wrap = useRef<HTMLDivElement|null>(null)
  const [vis, setVis] = useState(false)
  useEffect(()=>{
    const el = wrap.current
    if(!el) return
    const io = new IntersectionObserver((es)=>{ if(es.some(e=>e.isIntersecting)){ setVis(true); io.disconnect() } }, {rootMargin:'200px'})
    io.observe(el)
    return ()=>io.disconnect()
  },[])
  return <div ref={wrap} className="h-full w-full relative overflow-hidden">{vis ? <PdfPage url={url} page={page} scale={0.4} className="w-full h-full object-contain"/> : null}</div>
}
// CSS linear-gradient -> SVG fill: парсим "linear-gradient(315deg, rgba(..) 0%, ...)"
// (SVG не понимает CSS-градиенты: fill="linear-gradient(...)" рисуется ЧЁРНЫМ)
const parseCssGradient = (css: string) => {
  const m = /^linear-gradient\(\s*([\d.]+)deg\s*,(.+)\)\s*$/.exec(css||'')
  if (!m) return null
  const angle = parseFloat(m[1])
  const parts = (m[2]||'').split(/,(?![^(]*\))/).map(s=>s.trim()).filter(Boolean)
  const stops = parts.map(p=>{
    const cm = /^(rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|\S+)\s+([\d.]+)%\s*$/.exec(p)
    if (!cm) return null
    let col = cm[1], op = 1
    const rm = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(col)
    if (rm) {
      col = '#'+[rm[1],rm[2],rm[3]].map(v=>Math.max(0,Math.min(255,Math.round(parseFloat(v)))).toString(16).padStart(2,'0')).join('')
      if (rm[4]!==undefined) op = Math.max(0,Math.min(1,parseFloat(rm[4])))
    }
    return {color: col, opacity: op, offset: Math.max(0,Math.min(100,parseFloat(cm[2])))}
  }).filter(Boolean) as {color:string,opacity:number,offset:number}[]
  if (!stops.length) return null
  const rad = angle*Math.PI/180
  const dx = Math.sin(rad), dy = -Math.cos(rad)
  return {x1: 0.5-dx/2, y1: 0.5-dy/2, x2: 0.5+dx/2, y2: 0.5+dy/2, stops}
}


export default function PresentationView({ embeddedId }: { embeddedId?: string | number } = {}){
  const {t, lang}=useLang()
  const htmlI18n = ({
    ru: {
      btn: 'Скачать офлайн (HTML)',
      shortBtn: 'Офлайн HTML',
      exporting: 'Экспорт…',
      title: 'Скачать автономную HTML-презентацию — работает в любом браузере без интернета',
      success: (name: string) => `Скачан офлайн-файл «${name}.html»`,
      error: 'Не удалось скачать офлайн HTML',
    },
    kg: {
      btn: 'Офлайн жүктөө (HTML)',
      shortBtn: 'Офлайн HTML',
      exporting: 'Жүктөлүүдө…',
      title: 'Интернетсиз каалаган браузерде ачылуучу автономдуу HTML-презентацияны жүктөө',
      success: (name: string) => `Офлайн-файл «${name}.html» жүктөлдү`,
      error: 'Офлайн HTML жүктөө ишке ашкан жок',
    },
    en: {
      btn: 'Download Offline (HTML)',
      shortBtn: 'Offline HTML',
      exporting: 'Exporting…',
      title: 'Download standalone offline HTML presentation — works in any browser without internet',
      success: (name: string) => `Downloaded offline file "${name}.html"`,
      error: 'Failed to download offline HTML',
    },
  } as const)[lang] || {
    btn: 'Скачать офлайн (HTML)',
    shortBtn: 'Офлайн HTML',
    exporting: 'Экспорт…',
    title: 'Скачать автономную HTML-презентацию — работает в любом браузере без интернета',
    success: (name: string) => `Скачан офлайн-файл «${name}.html»`,
    error: 'Не удалось скачать офлайн HTML',
  }
  const params=useParams()
  const id = embeddedId != null ? String(embeddedId) : params.id
  const embedded = embeddedId != null
  const nav=useNavigate()
  const [pres,setPres]=useState<any>(null)
  const [searchParams]=useSearchParams()
  const rawFrom=searchParams.get('from')||''
  const fromPath=rawFrom.startsWith('/') && !rawFrom.startsWith('//') && !rawFrom.startsWith('/\\') ? rawFrom : null
  const startSlide=Math.max(0, Math.min(200, parseInt(searchParams.get('slide')||'0',10)||0))
  const [slides,setSlides]=useState<any[]>([])
  const [idx,setIdx]=useState(startSlide)
  const [me,setMe]=useState<any>(null)
  const [slideshow,setSlideshow]=useState(false)
  const [modeOv,setModeOv]=useState<any>(null) // 'orig' | 'blocks' | null(auto)
  const [loadErr,setLoadErr]=useState('')
  const [exportingHtml,setExportingHtml]=useState(false)

  useEffect(()=>{
    setLoadErr('')
    const raw=localStorage.getItem('user')
    if(raw) try{ setMe(JSON.parse(raw)) }catch{}
    client.get(`/presentations/${id}/`).then(r=>{
      setPres(r.data)
      const s=(r.data.slides||[]).sort((a:any,b:any)=>a.order-b.order)
      setSlides(s)
    }).catch((err:any)=>{
      setLoadErr(err?.response?.data?.detail || 'Не удалось загрузить презентацию')
    })
  },[id])

  if(loadErr) return (
    <div className="max-w-xl mx-auto my-12 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
      <div className="text-lg font-bold text-slate-900 dark:text-white">{loadErr}</div>
      <Link to="/presentations" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">← {t('pv_back')}</Link>
    </div>
  )
  if(!pres) return <div className="p-8 text-center"><div className="skeleton h-32 rounded-2xl max-w-2xl mx-auto"/></div>

  const cur=slides[idx]
  const pdfUrl = pres.pdf_url ? resolveSrc(pres.pdf_url) : ''
  const hasPdf = !!pdfUrl
  const mode = modeOv ?? (hasPdf ? 'orig' : 'blocks')
  // в режиме «Оригинал» страниц может быть больше, чем распарсенных слайдов
  // (старый импорт терял часть слайдов) — навигация идёт по страницам PDF
  const totalPages = (mode==='orig' && hasPdf) ? Math.max(slides.length, Number(pres.pdf_pages||0)) : slides.length
  const pdfFail = ()=> setModeOv('blocks')
  const isOwner = me && (String(pres.owner)===String(me.id) || String(pres.owner_id)===String(me.id) || me.role==='admin' || me.is_staff)
  const handleDelete=async()=>{
    if(!confirm(t('pv_del_confirm'))) return
    try{ await client.delete(`/presentations/${id}/`); toast(t('pres_deleted'),'success'); nav('/presentations') }catch(err:any){ toast(err?.response?.data?.detail||t('pv_del_err'),'error') }
  }
  const bgStyle = (s:any)=>{
    const bt = s.backgroundType || s.background_type
    const imgUrl = s.bgImage || s.bg_image
    const bg = s.background || '#ffffff'
    if (bt === 'solid') return { background: bg }
    if (bt === 'gradient' && s.gradient) return { background: s.gradient }
    if (bt === 'image' && imgUrl) return { backgroundImage:`url(${resolveSrc(imgUrl)})`, backgroundSize:'cover', backgroundPosition:'center', backgroundColor: bg }
    if (s.gradient) return { background: s.gradient }
    if (imgUrl) return { backgroundImage:`url(${resolveSrc(imgUrl)})`, backgroundSize:'cover', backgroundPosition:'center', backgroundColor: bg }
    if (bg.startsWith('linear-gradient')||bg.startsWith('radial-gradient')||bg.startsWith('url(')) return { background: bg }
    return { background: bg }
  }
  // точечная текстура тёмных слайдов как в PowerPoint
  const slideDotsCls = (s:any)=>{
    try{
      const bg = s?.background
      if(typeof bg==='string' && bg.startsWith('#') && !isLight(bg)) return 'slide-dots'
    }catch{}
    return ''
  }
  // aspect слайда из реальных размеров (EMU): 4:3 слайды не тянутся на 16:9
  const slideAspectStyle=(s:any)=>{ const w=s?.width, h=s?.height; if(w&&h&&w>0&&h>0) return {aspectRatio:`${w} / ${h}`} as any; return {aspectRatio:'16 / 9'} as any }

  const isLight = (c:string)=>{    if(!c||typeof c!=='string') return true
    const hex=c.replace('#','').trim().toUpperCase()
    if(hex.length===3) return true
    if(hex.length!==6) return false
    try{
      const r=parseInt(hex.slice(0,2),16), g=parseInt(hex.slice(2,4),16), b=parseInt(hex.slice(4,6),16)
      if(isNaN(r)||isNaN(g)||isNaN(b)) return false
      return 0.299*r+0.587*g+0.114*b > 200
    }catch{return false}
  }
  const textStyleWithBg = (b:any, isTitle=false, isSlideshow=false, slideBg?:string) => {
    // senior: не инвертировать белый текст на тёмном фоне
    const raw = b.style?.color
    let col = raw || (slideBg && !isLight(slideBg) ? '#ffffff' : '#1e293b')
    const slideIsLight = slideBg ? isLight(slideBg) : true
    const hasOwnBg = !!b.style?.background
    const isHighlight = !!b.style?.highlight
    // только белый-на-белом -> тёмный
    if(col && isLight(col) && slideIsLight && !hasOwnBg && !isHighlight){
      col = '#1e293b'
    }
    const baseFs = Number(b.style?.fontSize || 20) * (isSlideshow ? 1.08 : 1)
    const minFs = Math.max(10, Math.round(baseFs * 0.42))
    const vwFs = (baseFs / 9.6).toFixed(2)
    const s:any = {
      fontSize: `clamp(${minFs}px, ${vwFs}vw, ${Math.round(baseFs)}px)`,
      fontFamily: b.style?.fontFamily ? `'${b.style.fontFamily}', 'Segoe UI', system-ui, 'Microsoft YaHei', 'Noto Sans SC', sans-serif` : 'Inter, system-ui, sans-serif',
      fontWeight: b.style?.bold?'700':'400',
      fontStyle: b.style?.italic?'italic':'normal',
      textDecoration: b.style?.underline?'underline':'none',
      textAlign: (b.style?.align|| (b.paragraphs?.[0]?.align||'left')),
      color: col,
      lineHeight: b.style?.lineHeight||1.2,
      wordBreak: 'break-word' as any,
    }
    if (b.style?.background) return {...s, background: b.style.background, padding:'5px 10px', borderRadius:'6px', display:'inline-block', color: raw||col}
    if (b.style?.highlight) return {...s, background: b.style?.highlightColor||'#fef08a', padding:'2px 6px', borderRadius:'4px', display:'inline-block', color: raw||'#1e293b'}
    return s
  }
  const renderRichText = (b:any, isTitle:boolean, isSlideshow:boolean, slideBg?:string)=>{
    // senior: paragraphs + runs
    if(b.paragraphs && Array.isArray(b.paragraphs) && b.paragraphs.length){
      return (
        <div className="w-full">
          {b.paragraphs.map((p:any, pi:number)=>{
            const align = p.align||b.style?.align||'left'
            const level = p.level||0
            const isBullet = level>0 || b.style?.bullet
            return (
              <div key={pi} style={{textAlign: align, marginBottom: '0.1em', marginLeft: isBullet? '1.1em' : 0, position:'relative', whiteSpace:'pre-wrap'}} className={isBullet? 'bullet-para':''}>
                {isBullet && <span style={{position:'absolute', left:'-1em', color:'#e11d48', fontWeight:700}}>•</span>}
                {p.runs ? p.runs.map((r:any, ri:number)=>{
                  const rs:any = r.style||{}
                  let col = rs.color || b.style?.color || (slideBg && !isLight(slideBg)? '#ffffff':'#1e293b')
                  // per-run light fix
                  if(col && isLight(col) && slideBg && isLight(slideBg) && !b.style?.background && !rs.highlight) col = '#1e293b'
                  return <span key={ri} style={{
                    fontSize: rs.fontSize? (rs.fontSize*(isSlideshow?1.08:1)): undefined,
                    fontFamily: rs.fontFamily||undefined,
                    fontWeight: rs.bold?'700': rs.fontWeight||undefined,
                    fontStyle: rs.italic?'italic':undefined,
                    textDecoration: rs.underline?'underline':undefined,
                    color: col,
                    background: rs.highlight ? (rs.highlightColor||'#fef08a') : undefined,
                    padding: rs.highlight? '1px 4px': undefined,
                    borderRadius: rs.highlight? '3px': undefined,
                    textShadow: rs.textShadow || undefined,
                  }}>{r.text}</span>
                }) : <span style={textStyleWithBg(b,isTitle,isSlideshow,slideBg)}>{p.runs?.map((r:any)=>r.text).join('')||''}</span>}
              </div>
            )
          })}
        </div>
      )
    }
    // fallback simple
    const hasBullet = b.style?.bullet
    return <div style={{...textStyleWithBg(b,isTitle,isSlideshow,slideBg), textAlign: b.style?.align||'left', width:'100%'}} className={hasBullet? 'pl-4 relative':''}>{hasBullet && <span style={{position:'absolute', left:0, color:'#e11d48'}}>• </span>}{b.content}</div>
  }

  const renderBlocks = (blocks:any[], isSlideshow=false, slide?:any) => {
    if(!blocks||blocks.length===0) return <div className="flex-1 flex items-center justify-center text-slate-400">{t('pv_empty_slide')}</div>
    const slideBg = slide?.background||slide?.gradient||'#ffffff'
    const hasGeometry = blocks.some((b:any)=> b.style && (b.style.x!==undefined || b.style.w!==undefined))
    // legacy rebus/title fallback только для старых импортов без геометрии
    if(!hasGeometry){
      const hasRebus = blocks.filter((b:any)=>b.type==='image').length>=1 && (blocks.some((b:any)=>b.content?.trim()==='+') || blocks.some((b:any)=>b.content?.trim()==='='))
      const hasTwoImages = blocks.filter((b:any)=>b.type==='image').length>=2
      if (hasRebus && hasTwoImages) {
        const title = blocks.find((b:any)=>b.type==='text' && (b.content?.trim().startsWith('Ребус #') || b.content?.trim()==='РЕБУСЫ'))
        const images = blocks.filter((b:any)=>b.type==='image')
        const plus = blocks.find((b:any)=>b.content?.trim()==='+')
        const equal = blocks.find((b:any)=>b.content?.trim()==='=')
        const bigAnswer = blocks.find((b:any)=>b.type==='text' && (b.style?.fontSize||0)>=36 && b.style?.color==='#FF6B35' && !b.content?.trim().startsWith('Ребус'))
        const hints = blocks.filter((b:any)=>b.type==='text' && (b.style?.fontSize||0)===20 && b.content?.trim()!=='+' && b.content?.trim()!=='=' && !b.content?.trim().startsWith('Ребус') && b.id!==bigAnswer?.id)
        return (
          <div className="flex flex-col items-center gap-4 w-full py-2">
            {title && <div style={textStyleWithBg(title, true, isSlideshow, slideBg)}>{title.content}</div>}
            <div className="flex items-center justify-center gap-4 md:gap-6">
              {images[0] && <img src={resolveSrc(images[0].src)} className={`${isSlideshow?'w-[260px] h-[220px]':'w-[200px] h-[170px]'} object-contain rounded-xl shadow-sm bg-white`} alt=""/>}
              {plus && <span style={{fontSize:isSlideshow?56:44, fontWeight:'800', color:'#2C1810'}}>+</span>}
              {images[1] && <img src={resolveSrc(images[1].src)} className={`${isSlideshow?'w-[260px] h-[220px]':'w-[200px] h-[170px]'} object-contain rounded-xl shadow-sm bg-white`} alt=""/>}
              {equal && <span style={{fontSize:isSlideshow?56:44, fontWeight:'800', color:'#2C1810'}}>=</span>}
            </div>
            {bigAnswer && <div style={textStyleWithBg(bigAnswer, true, isSlideshow, slideBg)}>{bigAnswer.content}</div>}
            {hints.length>0 && <div className="flex gap-6 text-sm text-slate-600"><span>{hints[0]?.content}</span>{hints[1] && <span>• {hints[1]?.content}</span>}</div>}
          </div>
        )
      }
      if (hasRebus && !hasTwoImages) {
        const title = blocks.find((b:any)=>b.type==='text' && b.content?.trim().startsWith('Ребус'))
        const img = blocks.find((b:any)=>b.type==='image')
        const eq = blocks.find((b:any)=>b.content?.trim()==='=')
        const answer = blocks.find((b:any)=>b.type==='text' && (b.style?.fontSize||0)>=30 && b.content?.trim().toUpperCase()===b.content?.trim() && !b.content?.trim().startsWith('Ребус'))
        const subs = blocks.filter((b:any)=>b.type==='text' && b.id!==title?.id && b.id!==eq?.id && b.id!==answer?.id && b.content?.trim()!=='' && b.content?.trim()!=='=')
        return (
          <div className="flex flex-col items-center gap-4 w-full py-4">
            {title && <div style={textStyleWithBg(title, true, isSlideshow, slideBg)}>{title.content}</div>}
            {img && <img src={resolveSrc(img.src)} className={`${isSlideshow?'max-h-[280px]':'max-h-[240px]'} max-w-[70%] object-contain rounded-xl mx-auto`} alt=""/>}
            {eq && <span style={{fontSize:isSlideshow?44:32, fontWeight:'800'}}> = </span>}
            {answer && <div style={textStyleWithBg(answer, true, isSlideshow, slideBg)}>{answer.content}</div>}
            {subs.length>0 && <div className="flex gap-4 text-sm text-slate-500">{subs.slice(0,2).map((b:any)=><span key={b.id} style={textStyleWithBg(b, false, isSlideshow, slideBg)}>{b.content}</span>)}</div>}
          </div>
        )
      }
      const isTitleSlide = blocks.some((b:any)=>b.content?.trim()==='РЕБУСЫ' || b.content?.trim()==='Акционерное Общество')
      if (isTitleSlide) {
        return (
          <div className="flex flex-col items-center justify-center gap-3 w-full py-6">
            {blocks.map((b:any)=>(
              <div key={b.id} style={textStyleWithBg(b, b.content?.trim()==='РЕБУСЫ' || b.content?.trim()==='Акционерное Общество', isSlideshow, slideBg)} className="max-w-[92%] text-center">{b.content}</div>
            ))}
          </div>
        )
      }
      return blocks.map((b:any)=>(
        <div key={b.id} className="w-full flex justify-center">
          {b.type==='text' && <div className="max-w-[90%] text-center w-full">{renderRichText(b,false,isSlideshow,slideBg)}</div>}
          {b.type==='image' && <img onError={imgMissing} src={resolveSrc(b.src)} className={`${isSlideshow?'max-h-[360px]':'max-h-[300px]'} max-w-[80%] object-contain rounded-xl mx-auto`} alt=""/>}
          {b.type==='shape' && <div className="w-[300px] h-[140px] mx-auto"><SlideShape block={b} gid={`pv-leg-sh-${b.id}`}/></div>}
          {b.type==='table' && <div className="w-full max-w-[90%] mx-auto"><SlideTable block={b}/></div>}
          {b.type==='chart' && <div className="w-full max-w-[85%] h-[260px] mx-auto"><SlideChart block={b} gid={`pv-leg-ch-${b.id}`}/></div>}
          {b.type==='video' && (()=>{ const embed=videoEmbedUrl(b.content||''); return embed ? <div className="w-full max-w-[90%] mx-auto aspect-video rounded-lg overflow-hidden bg-black"><iframe src={embed} title="video" className="w-full h-full" allowFullScreen sandbox="allow-scripts allow-presentation allow-popups"/></div> : <div className="w-full max-w-[90%] mx-auto p-4 rounded-lg bg-slate-100 text-slate-500 text-xs text-center">Поддерживаются ссылки YouTube, VK и Rutube</div> })()}
        </div>
      ))
    }
    // senior: absolute layout 1:1 как в PowerPoint — проценты от slideWidth/slideHeight
    const hasShape = blocks.some((b:any)=>b.type==='shape')
    const isCardBg = (slideBg||'').toString().toUpperCase()==='#F8F9FA'
    return (
      <div className="absolute inset-0">
        {blocks
          .slice()
          .sort((a:any,b:any)=> (a.style?.z||0)-(b.style?.z||0))
          .map((b:any)=>{
          const s = b.style||{}
          const left = s.x!=null? `${s.x}%` : undefined
          const top = s.y!=null? `${s.y}%` : undefined
          const width = s.w!=null? `${s.w}%` : undefined
          const height = s.h!=null? `${s.h}%` : undefined
          const rot = s.rotation? `rotate(${s.rotation}deg)` : undefined
          // fallback карточка для Фирма когда подложки не были импортированы (старые презентации p16)
          const needCard = !hasShape && isCardBg && !s.background && (s.fontSize||16) < 24 && blocks.length>12 && (s.w||0) < 60
          const common: any = {
            position:'absolute',
            left, top, width, height,
            transform: rot,
            zIndex: s.z||0,
            overflow: s.h? 'hidden' : undefined,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: s.verticalAlign==='middle'? 'center' : s.verticalAlign==='bottom'? 'flex-end' : 'flex-start',
            padding: s.paddingPct ? `${s.paddingPct[0]}% ${s.paddingPct[1]}% ${s.paddingPct[2]}% ${s.paddingPct[3]}%` : needCard ? '8px 10px' : s.background? '6px 8px' : undefined,
            background: needCard ? '#ffffff' : s.background||undefined,
            borderRadius: needCard ? '8px' : s.background? '6px': undefined,
            boxShadow: needCard ? '0 2px 10px rgba(0,0,0,0.06)' : undefined,
            border: needCard ? '1px solid #f1f5f9' : undefined,
          }
          const animClass = b.animation && b.animation!=='нет' ? `animate-${b.animation}` : ''
          if(b.type==='text'){
            const isTitle = (s.fontSize||0)>=32
            const va = s.verticalAlign||'top', hasH = s.h!=null
            const innerAnchor:any = !hasH ? {position:'relative'} : va==='middle' ? {position:'absolute', left:0, right:0, top:'50%', transform:'translateY(-50%)'} : va==='bottom' ? {position:'absolute', left:0, right:0, bottom:0} : {position:'absolute', left:0, right:0, top:0}
            // дефолтные внутренние отступы PowerPoint (~0.1in ≈ 7px), иначе текст липнет к краю бокса/декору
            const defPad = s.paddingPct ? undefined : '1px 7px'
            const parasCount = (b.paragraphs && b.paragraphs.length) || 1
            return <FitBox key={b.id} boxStyle={{...common, height: hasH ? `${s.h}%` : 'auto', overflow:'visible', display:'block', padding: common.padding || defPad, border: s.stroke ? `${s.strokeWidth||1}px ${s.dash||'solid'} ${s.stroke}` : undefined}} innerStyle={innerAnchor} hasH={hasH} paras={parasCount} className={animClass}><div className="w-full" style={{...textStyleWithBg(b,isTitle,isSlideshow,isCardBg && needCard ? '#ffffff' : slideBg), textAlign: s.align||'left', width:'100%'}}>{renderRichText(b,isTitle,isSlideshow,isCardBg && needCard ? '#ffffff' : slideBg)}</div></FitBox>
          }
          if(b.type==='image'){
            if(b.unrenderable) return <div key={b.id} style={{...common, padding:0, background:'transparent'}} className={animClass}><div className="w-full h-full rounded flex flex-col items-center justify-center bg-slate-100/80 border border-dashed border-slate-300 text-slate-500 text-xs p-2 text-center">{t('pv_img_na_a')}.{b.origExt||'emf'}{t('pv_img_na_b')}</div></div>
            return <div key={b.id} style={{...common, padding:0, background:'transparent'}} className={animClass}><img onError={imgMissing} src={resolveSrc(b.src)} style={{width:'100%', height:'100%', objectFit: s.objectFit||'contain', borderRadius: s.borderRadius||4, opacity: s.opacity||1, boxShadow: s.shadow? '0 4px 16px rgba(0,0,0,0.15)':'none'}} alt=""/></div>
          }
          if(b.type==='shape'){
            // скрываем декоративные прямоугольники импорта (угловые #FF8C69/#7EDBD5) — новые фигуры показываем
            const isDecorative = s.fill && ['#FF8C69','#7EDBD5','#FFE66D','#FF6B35'].includes(s.fill.toUpperCase()) && s.x!==undefined && (s.x<15 || s.x>75) && s.y<20
            if(isDecorative) return null
            return (
              <div key={b.id} style={{...common, background:'transparent', border:'none', boxShadow:'none', padding:0, overflow:'visible'}} className={animClass}>
                <SlideShape block={b} gid={`pv-sh-${b.id}`} />
              </div>
            )
          }
          if(b.type==='table'){
            return (
              <div key={b.id} style={{...common, padding:0, background:'transparent', overflow:'hidden'}} className={animClass}>
                <SlideTable block={b} />
              </div>
            )
          }
          if(b.type==='chart'){
            return (
              <div key={b.id} style={{...common, padding:0, background:'transparent', overflow:'hidden'}} className={animClass}>
                <SlideChart block={b} gid={`pv-ch-${b.id}`} />
              </div>
            )
          }
          if(b.type==='video'){ const embed=videoEmbedUrl(b.content||''); return <div key={b.id} style={{...common, padding:0}} className={animClass}>{embed ? <iframe src={embed} title="video" className="w-full h-full rounded" allowFullScreen sandbox="allow-scripts allow-presentation allow-popups"/> : <div className="w-full h-full rounded bg-slate-100 text-slate-500 text-xs flex items-center justify-center p-2 text-center">Поддерживаются видео YouTube, VK и Rutube</div>}</div> }
          return <div key={b.id} style={common}>{b.content||''}</div>
        })}
      </div>
    )
  }

  const curIsAbsolute = cur && (cur.content?.blocks||[]).some((b:any)=> b.style && b.style.x!==undefined)
  const getTransitionClass=(t:string)=>{ const m:any={fade:'animate-enter', slide:'animate-slide', zoom:'animate-zoom', wipe:'animate-wipe', split:'animate-split', random:'animate-random', 'нет':''}; return m[t]||'' }
  if(slideshow && (cur || (mode==='orig' && hasPdf))){
    return (
      <div className="fixed inset-0 z-50 bg-black flex flex-col">
        <div className="flex-1 flex items-center justify-center p-4 md:p-8">
          <div key={`${idx}-${cur?.transition||'pdf'}`} className={`w-[960px] max-w-[95vw] aspect-video shrink-0 rounded-xl overflow-hidden shadow-2xl relative ${cur?getTransitionClass(cur.transition||'fade'):''} ${cur?slideDotsCls(cur):''} ${curIsAbsolute?'':'bg-white p-6 md:p-10 flex flex-col items-center justify-center gap-3 overflow-auto'}`} style={cur?{...bgStyle(cur), ...slideAspectStyle(cur)}:{background:'#ffffff'}}>
            {mode==='orig' && hasPdf ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <PdfPage url={pdfUrl} page={idx+1} scale={2} className="w-full h-full object-contain" onError={pdfFail}/>
              </div>
            ) : curIsAbsolute ? <div className="absolute inset-0">{renderBlocks(cur?.content?.blocks||[], true, cur)}</div> : renderBlocks(cur?.content?.blocks||[], true, cur)}
          </div>
        </div>
        <div className="h-14 bg-white/10 backdrop-blur flex items-center justify-center gap-3 text-white">
          <button onClick={()=>setIdx(i=>Math.max(0,i-1))} className="px-4 py-2 rounded-lg bg-white text-slate-900">{t('pv_back')}</button>
          <span>{idx+1} / {totalPages}</span>
          <button onClick={()=>setIdx(i=>Math.min(totalPages-1,i+1))} className="px-4 py-2 rounded-lg bg-white text-slate-900">{t('pv_next')}</button>
          <button onClick={()=>setSlideshow(false)} className="ml-4 px-4 py-2 rounded-lg bg-red-600">{t('pv_exit')}</button>
        </div>
      </div>
    )
  }

  return (
    <div className={embedded ? "w-full max-w-5xl mx-auto space-y-3 p-2 sm:p-4" : "max-w-5xl mx-auto space-y-6"}>
      {!embedded && (
        <>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            {fromPath ? (
              <Link to={fromPath} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-600">{t('tt_back_lesson')}</Link>
            ) : pres.lesson ? (
              <Link to={`/lessons/${pres.lesson}`} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-600">{t('pv_to_lesson')}</Link>
            ) : (
              <Link to="/subjects" className="hover:text-indigo-600 dark:hover:text-indigo-400">{t('subjects')}</Link>
            )}
            <span>›</span>
            <span className="text-slate-900 dark:text-slate-100 font-medium truncate">{pres.title}</span>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white break-words">{pres.title}</h1>
              <p className="text-slate-500 dark:text-slate-400 mt-1">{pres.description||t('pres_no_desc')}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-800 dark:text-slate-300">{slides.length} {t('pres_slides')}</span>
                <span>• {new Date(pres.updated_at).toLocaleDateString()}</span>
                {pres.is_public ? <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">{t('pv_public')}</span> : pres.is_lesson_private ? <span className="px-2 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200" title={t('pv_lesson_only_hint')}>{t('pv_lesson_only')}</span> : <span className="px-2 py-1 rounded-full bg-amber-50 text-amber-700">{t('pv_private')}</span>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button onClick={()=>setSlideshow(true)} className="px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 text-white flex items-center justify-center gap-2 text-sm"><Play size={16}/> {t('pv_slideshow')}</button>
              {isOwner ? (
                <Link to={`/presentations/${id}/edit`} className="px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 text-white flex items-center justify-center gap-2 text-sm"><Edit size={16}/> {t('edit')}</Link>
              ) : (
                <span className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-100 text-slate-400 text-sm flex items-center justify-center" title={t('lessons_edit_lock')}>{t('pv_readonly')}</span>
              )}
              {isOwner && <button onClick={handleDelete} className="col-span-2 sm:col-span-1 px-4 py-2.5 min-h-[44px] rounded-xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center gap-2 text-sm hover:bg-red-100" title={t('pv_del_title')}><Trash2 size={16}/>{t('delete')}</button>}
            </div>
          </div>
        </>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div className="flex items-center gap-2">
            <button onClick={()=>setIdx(i=>Math.max(0,i-1))} disabled={idx===0} aria-label={t('pv_back')} className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 disabled:opacity-40 flex items-center justify-center"><ChevronLeft size={20}/></button>
            <span className="px-3 py-2 min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 dark:text-slate-200 text-sm font-medium flex items-center">{idx+1} / {totalPages}</span>
            <button onClick={()=>setIdx(i=>Math.min(totalPages-1,i+1))} disabled={idx===totalPages-1} aria-label={t('pv_next')} className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 dark:text-slate-200 disabled:opacity-40 flex items-center justify-center"><ChevronRight size={20}/></button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasPdf && (
              <div className="flex rounded-xl border dark:border-slate-700 overflow-hidden text-sm">
                <button onClick={()=>setModeOv('orig')} className={`px-3 py-2 min-h-[44px] flex items-center gap-1.5 ${mode==='orig'?'bg-slate-900 dark:bg-indigo-600 text-white':'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>{t('pv_original')}</button>
                <button onClick={()=>setModeOv('blocks')} className={`px-3 py-2 min-h-[44px] flex items-center gap-1.5 ${mode==='blocks'?'bg-slate-900 dark:bg-indigo-600 text-white':'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>{t('pv_blocks')}</button>
              </div>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await client.get(`/presentations/${id}/export_pptx/`, { responseType: 'blob' })
                  const blob = new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  const cleanName = (pres?.title || 'presentation').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'presentation'
                  a.download = `${cleanName}.pptx`
                  document.body.appendChild(a)
                  a.click()
                  a.remove()
                  setTimeout(() => URL.revokeObjectURL(url), 10000)
                  toast(`Скачан файл «${cleanName}.pptx»`, 'success')
                } catch {
                  toast('Не удалось скачать .pptx', 'error')
                }
              }}
              className="px-3 py-2 min-h-[44px] rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-sm font-medium flex items-center gap-1.5"
              title="Скачать в формате PowerPoint (.pptx)"
            >
              <Download size={16}/> <span>.pptx</span>
            </button>
            <button
              type="button"
              data-testid="pv-export-html-btn"
              disabled={exportingHtml}
              onClick={async () => {
                if (exportingHtml) return
                setExportingHtml(true)
                try {
                  const res = await client.get(`/presentations/${id}/export-html/`, { responseType: 'blob' })
                  const blob = new Blob([res.data], { type: 'text/html; charset=utf-8' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  const cleanName = (pres?.title || 'presentation').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'presentation'
                  a.download = `${cleanName}.html`
                  document.body.appendChild(a)
                  a.click()
                  a.remove()
                  setTimeout(() => URL.revokeObjectURL(url), 10000)
                  toast(htmlI18n.success(cleanName), 'success')
                } catch {
                  toast(htmlI18n.error, 'error')
                } finally {
                  setExportingHtml(false)
                }
              }}
              className="px-3 py-2 min-h-[44px] rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 disabled:opacity-50 text-sm font-semibold flex items-center gap-1.5"
              title={htmlI18n.title}
            >
              <Download size={16}/> <span className="hidden sm:inline">{exportingHtml ? htmlI18n.exporting : htmlI18n.btn}</span><span className="sm:hidden">{exportingHtml ? '…' : htmlI18n.shortBtn}</span>
            </button>
            <button onClick={()=>setSlideshow(true)} className="px-3 py-2 min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border dark:border-slate-700 dark:text-slate-200 flex items-center gap-1.5 text-sm"><Maximize2 size={16}/> <span className="hidden sm:inline">{t('pv_fullscreen')}</span><span className="sm:hidden">{t('pv_slideshow')}</span></button>
            {isOwner && <Link to={`/presentations/${id}/edit`} className="px-3 py-2 min-h-[44px] rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-sm flex items-center gap-1"><Edit size={16}/> {t('edit')}</Link>}
          </div>
        </div>

        {(cur || (mode==='orig' && hasPdf)) ? (
          <div key={`${idx}-${cur?.transition||'pdf'}`} className={`aspect-video shrink-0 rounded-xl border shadow-lg overflow-hidden relative ${cur?getTransitionClass(cur.transition||'fade'):''} ${cur&&curIsAbsolute?'':'flex flex-col'}`} style={cur?{...bgStyle(cur), ...slideAspectStyle(cur)}:{background:'#ffffff'}}>
            {mode==='orig' && hasPdf ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <PdfPage url={pdfUrl} page={idx+1} scale={2} className="w-full h-full object-contain" onError={pdfFail}/>
              </div>
            ) : curIsAbsolute ? (
              <>
                <div className="absolute inset-0">
                  {renderBlocks(cur.content?.blocks||[], false, cur)}
                </div>
                {(!cur.content?.blocks || cur.content.blocks.length===0) && <div className="absolute inset-0 flex items-center justify-center text-slate-400">{t('pv_empty_slide')}</div>}
              </>
            ) : (
              <div className="flex-1 p-6 flex flex-col items-center justify-center gap-3 overflow-auto">
                {renderBlocks(cur.content?.blocks||[], false, cur)}
                {(!cur.content?.blocks || cur.content.blocks.length===0) && <div className="flex-1 flex items-center justify-center text-slate-400">{t('pv_empty_slide')}</div>}
              </div>
            )}
            {cur && (
            <div className="absolute bottom-0 left-0 right-0 h-8 bg-slate-50/95 backdrop-blur border-t flex items-center justify-between px-3 text-xs text-slate-500 opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity" title={t('pv_slide_info')}>
              <span>{t('pv_slide')} {idx+1} • {cur.layout||'blank'} {cur.transition && `• ${cur.transition}`}</span>
              <span className="truncate max-w-[50%]">{cur.background?.slice(0,60)}</span>
            </div>
            )}
          </div>
        ) : (
          <div className="aspect-video shrink-0 rounded-xl border flex items-center justify-center text-slate-400">{t('pv_no_slides')}</div>
        )}

        <div className="mt-4 flex gap-2 overflow-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {Array.from({length: totalPages}).map((_,i)=>{
            const s:any = slides[i]
            const thumbBg = s?.background||'#ffffff'
            const thumbIsDark = thumbBg && !isLight(thumbBg) && !thumbBg.startsWith('linear-gradient')
            const thumbHasGeom = (s?.content?.blocks||[]).some((b:any)=> b.style?.x!==undefined)
            return (
            <button key={i} onClick={()=>setIdx(i)} className={`shrink-0 w-32 aspect-video rounded-lg border-2 overflow-hidden text-left relative ${i===idx?'border-indigo-600 ring-2 ring-blue-100':'border-slate-200 hover:border-slate-300'}`}>
              <div className="h-full w-full relative overflow-hidden" style={s?bgStyle(s):{}}>
                {mode==='orig' && hasPdf ? (
                  <PdfThumb url={pdfUrl} page={i+1} active={i===idx}/>
                ) : !s ? null : thumbHasGeom ? (
                  <div className="absolute inset-0 scale-[0.18] origin-top-left w-[555%] h-[555%]">
                    {s.content?.blocks?.slice(0,6).map((b:any)=>(
                      <div key={b.id} style={{
                        position:'absolute',
                        left: b.style?.x!=null? `${b.style.x}%`:undefined,
                        top: b.style?.y!=null? `${b.style.y}%`:undefined,
                        width: b.style?.w!=null? `${b.style.w}%`: '90%',
                        height: b.style?.h!=null? `${b.style.h}%`: undefined,
                        fontSize: '6px',
                        color: b.style?.color || (thumbIsDark? '#fff':'#1e293b'),
                        overflow:'hidden',
                        lineHeight:1.2
                      }} className="truncate">
                        {b.type==='text'? (b.content?.slice(0,40)||'') : (b.type==='image'&&b.src)? <img src={resolveSrc(b.src)} className="w-full h-full object-cover" alt=""/> : b.type==='image'? '🖼' : '⬜'}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-full p-1.5 flex flex-col gap-0.5 overflow-hidden">
                    {s.content?.blocks?.slice(0,2).map((b:any,bi:number)=>(
                      <div key={bi} className="text-[7px] leading-tight truncate" style={{color:b.style?.color || (thumbIsDark? '#fff':'#1e293b')}}>{b.type==='text'? b.content?.slice(0,28) : (b.type==='image'&&b.src)? <img src={resolveSrc(b.src)} className="w-full h-full object-cover rounded-sm" alt=""/> : b.type==='image'? '🖼' : '⬜'}</div>
                    ))}
                  </div>
                )}
              </div>
              <div className="absolute bottom-0 left-0 right-0 px-1.5 py-0.5 bg-slate-900/70 text-white text-[8px] text-center">{t('pv_slide')} {i+1}</div>
            </button>
            )
          })}
        </div>
      </div>

      {cur?.notes && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <div className="text-xs font-bold text-amber-800">{t('pv_notes')}</div>
          <div className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{cur.notes}</div>
        </div>
      )}
    </div>
  )
}
