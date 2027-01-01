import { useEffect, useLayoutEffect, useState, useRef, useCallback, memo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import client, { mediaUrl } from '../api/client'
import {
  Plus, Trash2, Save, Eye, Play, Type, Image as ImgIcon, Table, BarChart3, Video,
  Palette, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, Copy, Layers,
  Maximize2, ZoomIn, ZoomOut, List, ListOrdered, Highlighter, Undo2, Redo2, Shapes,
  BookOpen, Pencil, Printer, ArrowUp, ArrowDown, BringToFront, SendToBack, CheckCircle2,
  Wand2, ChevronDown, Lock, Unlock, GripHorizontal, MessageSquare, FileImage, Sparkles,
  RotateCw, LayoutTemplate, AlignHorizontalJustifyCenter, AlignVerticalJustifyCenter, Download, Smile,
} from 'lucide-react'
import { PdfPage, FitBox } from '../components/pptxView'
import {
  SlideShape, SlideTable, SlideChart, ChartDataModal, createDefaultTable, createDefaultChartData,
  renderShapeHtml, renderTableHtml, renderChartHtml, ChartKind, getShapeDef,
} from '../components/SlideVisuals'
import {
  ShapePickerPopover, TableSizePickerPopover, ChartPickerPopover,
  TextPresetPopover, SlideLayoutPopover, PresentationTemplatesModal, TEXT_PRESETS,
  IconStickerPopover, BackgroundPickerPopover,
} from '../components/SlideInsertMenus'
import SlidePropsPanel from '../components/SlidePropsPanel'
import { toast } from '../context/UIContext'
import { useLang } from '../context/LangContext'

const resolveSrc = (src?: string) => src?.startsWith('/media') ? mediaUrl(src) : (src || '')

const imgMissing = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const t = e.currentTarget
  t.style.display = 'none'
  t.parentElement?.classList.add('img-missing')
}

type Block = {
  id: string
  type: 'text' | 'image' | 'shape' | 'table' | 'chart' | 'video' | 'icon'
  content?: string
  src?: string
  shape?: string
  style?: any
  table?: any
  chartData?: any
  animation?: string
  paragraphs?: any
}
type Slide = {
  id?: number
  order: number
  background: string
  backgroundType?: 'solid' | 'gradient' | 'image'
  gradient?: string
  bgImage?: string
  content: { blocks: Block[] }
  notes?: string
  layout?: string
  transition?: string
  width?: number
  height?: number
}
type Snapshot = { slides: Slide[]; active: number }

const FONTS = ['Inter', 'Manrope', 'Arial', 'Times New Roman', 'Courier New', 'Georgia', 'Verdana']
const TRANSITIONS = ['нет', 'fade', 'slide', 'zoom', 'wipe', 'split', 'random']
const ANIMATIONS = ['нет', 'fadeIn', 'slideIn', 'zoomIn', 'bounce', 'flip', 'float']

const PPT_THEMES = [
  { id: 'office', name: 'Офис', bg: '#ffffff', type: 'solid' as const, grad: '', titleColor: '#1e293b', bodyColor: '#475569', accent: '#2563eb' },
  { id: 'midnight', name: 'Полночь', bg: '#0f172a', type: 'gradient' as const, grad: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)', titleColor: '#f8fafc', bodyColor: '#cbd5e1', accent: '#38bdf8' },
  { id: 'alatoo', name: 'Ала-Тоо', bg: '#1e3a8a', type: 'gradient' as const, grad: 'linear-gradient(135deg, #1e3a8a 0%, #0284c7 60%, #0ea5e9 100%)', titleColor: '#ffffff', bodyColor: '#e0f2fe', accent: '#facc15' },
  { id: 'emerald', name: 'Изумруд', bg: '#064e3b', type: 'gradient' as const, grad: 'linear-gradient(135deg, #022c22 0%, #065f46 60%, #0d9488 100%)', titleColor: '#ffffff', bodyColor: '#d1fae5', accent: '#34d399' },
  { id: 'chalk', name: 'Меловая', bg: '#113325', type: 'gradient' as const, grad: 'radial-gradient(circle at 30% 25%, #1c543e 0%, #0d2b1f 100%)', titleColor: '#ffffff', bodyColor: '#d1fae5', accent: '#fde047' },
  { id: 'sunset', name: 'Закат', bg: '#7c2d12', type: 'gradient' as const, grad: 'linear-gradient(135deg, #4c1d95 0%, #be123c 55%, #f97316 100%)', titleColor: '#ffffff', bodyColor: '#ffedd5', accent: '#fde047' },
  { id: 'kyrgyz', name: 'Кыргыз', bg: '#991b1b', type: 'gradient' as const, grad: 'linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #ca8a04 100%)', titleColor: '#ffffff', bodyColor: '#fef9c3', accent: '#facc15' },
  { id: 'academy', name: 'Академия', bg: '#fdf8ee', type: 'gradient' as const, grad: 'linear-gradient(135deg, #fffbeb 0%, #fde68a 100%)', titleColor: '#451a03', bodyColor: '#78350f', accent: '#b45309' },
  { id: 'lavender', name: 'Лаванда', bg: '#f3e8ff', type: 'gradient' as const, grad: 'linear-gradient(135deg, #faf5ff 0%, #ddd6fe 55%, #fbcfe8 100%)', titleColor: '#3b0764', bodyColor: '#581c87', accent: '#9333ea' },
  { id: 'sky', name: 'Небо', bg: '#e0f2fe', type: 'gradient' as const, grad: 'linear-gradient(135deg, #f0f9ff 0%, #bae6fd 55%, #e0e7ff 100%)', titleColor: '#0c4a6e', bodyColor: '#0369a1', accent: '#0284c7' },
  { id: 'cyber', name: 'Космос', bg: '#090d1f', type: 'gradient' as const, grad: 'radial-gradient(circle at 20% 20%, #3b0764 0%, #090d1f 65%, #0f172a 100%)', titleColor: '#f8fafc', bodyColor: '#f5d0fe', accent: '#22d3ee' },
  { id: 'minimal', name: 'Минимал', bg: '#f1f5f9', type: 'solid' as const, grad: '', titleColor: '#0f172a', bodyColor: '#334155', accent: '#0f172a' },
]

/** Compress large phone/desktop photos cleanly on client canvas so bgImage & images never exceed 500KB backend limit */
function compressImageToDataUrl(file: File, maxW = 1440, maxH = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read_error'))
    reader.onload = () => {
      const rawUrl = String(reader.result || '')
      if (rawUrl.length <= 360_000) { resolve(rawUrl); return }
      const img = new Image()
      img.onerror = () => resolve(rawUrl)
      img.onload = () => {
        try {
          const ratio = Math.min(1, maxW / (img.width || maxW), maxH / (img.height || maxH))
          const w = Math.max(1, Math.round(img.width * ratio))
          const h = Math.max(1, Math.round(img.height * ratio))
          const cv = document.createElement('canvas')
          cv.width = w; cv.height = h
          const ctx = cv.getContext('2d')
          if (!ctx) { resolve(rawUrl); return }
          ctx.drawImage(img, 0, 0, w, h)
          const compressed = cv.toDataURL('image/jpeg', quality)
          resolve(compressed.length < rawUrl.length ? compressed : rawUrl)
        } catch {
          resolve(rawUrl)
        }
      }
      img.src = rawUrl
    }
    reader.readAsDataURL(file)
  })
}

function isDarkColor(hex: string) {
  try {
    if (!hex || typeof hex !== 'string') return false
    const h = hex.trim().toUpperCase()
    if (h.startsWith('LINEAR-GRADIENT') || h.startsWith('RADIAL')) return false
    let c = h.replace('#', '')
    if (c.length === 3) c = c.split('').map(ch => ch + ch).join('')
    if (c.length !== 6) return false
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16)
    if (isNaN(r) || isNaN(g) || isNaN(b)) return false
    return 0.299 * r + 0.587 * g + 0.114 * b < 128
  } catch { return false }
}

function slideDotsCls(bg: any) {
  try {
    if (typeof bg === 'string' && bg.startsWith('#') && isDarkColor(bg)) return 'slide-dots'
  } catch { }
  return ''
}

function anchoredInner(s: any) {
  const va = s.verticalAlign || 'top', hasH = s.h != null
  if (!hasH) return { position: 'relative' as const }
  if (va === 'middle') return { position: 'absolute' as const, left: 0, right: 0, top: '50%', transform: 'translateY(-50%)' }
  if (va === 'bottom') return { position: 'absolute' as const, left: 0, right: 0, bottom: 0 }
  return { position: 'absolute' as const, left: 0, right: 0, top: 0 }
}

const runHasStyle = (st: any) => !!st && ['fontSize', 'color', 'bold', 'italic', 'fontFamily', 'underline'].some(k => st[k] !== undefined)
function restyleParas(oldPs: any[], val: string) {
  const ps = Array.isArray(oldPs) ? oldPs : []
  let proto: any = null
  for (const p of ps) { for (const r of (p.runs || [])) { if (runHasStyle(r?.style)) { proto = r.style; break } } if (proto) break }
  const tmpl = ps.map((p: any) => {
    let t: any = null
    for (const r of (p.runs || [])) { if (runHasStyle(r?.style)) { t = r.style; break } }
    return { align: p.align, level: p.level ?? 0, lineHeight: p.lineHeight, style: t || {} }
  })
  for (const t of tmpl) { if (!Object.keys(t.style).length && proto) t.style = { ...proto } }
  const lines = String(val ?? '').split('\n')
  const out = (lines.length && (lines.length > 1 || lines[0] !== '')) ? lines : ['']
  return out.map((ln: string, i: number) => {
    const t = tmpl[Math.min(i, tmpl.length - 1)] || { style: {}, align: 'left', level: 0 }
    return { align: t.align || 'left', level: t.level ?? 0, lineHeight: t.lineHeight || null, runs: [{ text: ln, style: { ...(t.style || {}) } }] }
  })
}

function videoEmbedUrl(src: string) {
  const s = (src || '').trim()
  let m = s.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/)
  if (m) return `https://www.youtube.com/embed/${m[1]}`
  m = s.match(/vk\.com\/video(-?\d+)_(\d+)/)
  if (m) return `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}`
  m = s.match(/rutube\.ru\/video\/([\w]+)/)
  if (m) return `https://rutube.ru/play/embed/${m[1]}`
  return ''
}

function getSlideBgStyle(s: Slide): React.CSSProperties {
  const bt = s.backgroundType || (s as any).background_type
  const bg = (s as any).background || '#ffffff'
  const grad = (s as any).gradient || ''
  const imgUrl = s.bgImage || (s as any).bg_image || ''
  if (bt === 'solid') return { background: bg }
  if (bt === 'gradient' && grad) return { background: grad }
  if (bt === 'image' && imgUrl) return { backgroundImage: `url(${resolveSrc(imgUrl)})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: bg }
  if (grad && (grad.startsWith('linear-gradient') || grad.startsWith('radial-gradient'))) return { background: grad }
  if (imgUrl && (imgUrl.startsWith('data:image') || imgUrl.startsWith('http') || imgUrl.startsWith('/'))) return { backgroundImage: `url(${resolveSrc(imgUrl)})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: bg }
  if (bg && (bg.startsWith('linear-gradient') || bg.startsWith('radial-gradient') || bg.startsWith('url('))) return { background: bg }
  return { background: bg || '#ffffff' }
}

const getTransitionClass = (tr: string) => ({ fade: 'animate-enter', slide: 'animate-slide', zoom: 'animate-zoom', wipe: 'animate-wipe', split: 'animate-split', random: 'animate-random', 'нет': '' } as any)[tr] || ''
const getAnimationClass = (a: string) => ({ fadeIn: 'animate-fadeIn', slideIn: 'animate-slideIn', zoomIn: 'animate-zoomIn', bounce: 'animate-bounce', flip: 'animate-flip', float: 'animate-float', 'нет': '' } as any)[a] || ''
const slideAspectStyle = (s: any) => (s?.width && s?.height && s.width > 0 && s.height > 0) ? { aspectRatio: `${s.width} / ${s.height}` } : { aspectRatio: '16 / 9' }
const textLineHeight = (st: any) => st?.lineHeight && st.lineHeight >= 0.5 && st.lineHeight <= 3 ? st.lineHeight : 1.25
const fontStack = (f?: string) => f ? `'${f}', 'Segoe UI', system-ui, -apple-system, 'Microsoft YaHei', 'Noto Sans SC', sans-serif` : undefined

function renderStaticBlock(b: any, prefix: string, fontScale = 1) {
  const st = b.style || {}
  const anim = getAnimationClass(b.animation || 'нет')
  const boxPos: React.CSSProperties = {
    position: 'absolute',
    left: `${st.x ?? 0}%`,
    top: `${st.y ?? 0}%`,
    width: `${st.w ?? 80}%`,
    height: st.h != null ? `${st.h}%` : 'auto',
    zIndex: st.z || 0,
    opacity: st.opacity ?? 1,
    transform: st.rotation ? `rotate(${st.rotation}deg)` : undefined,
  }
  if (b.type === 'text') {
    return (
      <div
        key={b.id}
        className={anim}
        style={{
          ...boxPos,
          overflow: 'visible',
          display: 'block',
          padding: st.background ? '6px 8px' : '2px 7px',
          background: st.background || 'transparent',
          borderRadius: st.borderRadius ? `${st.borderRadius}px` : undefined,
          boxShadow: st.shadow ? '0 4px 14px rgba(15,23,42,0.1)' : undefined,
          border: st.stroke ? `${st.strokeWidth || 1}px ${st.dash || 'solid'} ${st.stroke}` : undefined,
        }}
      >
        <div style={anchoredInner(st)}>
          <div style={{
            fontSize: (st.fontSize || 18) * fontScale,
            fontFamily: fontStack(st.fontFamily),
            lineHeight: textLineHeight(st),
            color: st.color || '#1e293b',
            textAlign: st.align || 'left',
            fontWeight: st.bold ? 700 : 400,
            fontStyle: st.italic ? 'italic' : 'normal',
            textDecoration: st.underline ? 'underline' : 'none',
            whiteSpace: 'pre-wrap',
          }}>
            {b.paragraphs ? b.paragraphs.map((p: any, pi: number) => (
              <div key={pi} style={{ textAlign: p.align || st.align || 'left', marginBottom: '0.18em', lineHeight: p.lineHeight || textLineHeight(st) }}>
                {p.runs ? p.runs.map((r: any, ri: number) => (
                  <span key={ri} style={{
                    fontFamily: fontStack(r.style?.fontFamily),
                    fontSize: r.style?.fontSize ? r.style.fontSize * fontScale : undefined,
                    fontWeight: r.style?.bold ? 700 : undefined,
                    fontStyle: r.style?.italic ? 'italic' : undefined,
                    textDecoration: r.style?.underline ? 'underline' : undefined,
                    color: r.style?.color,
                    background: r.style?.highlight ? '#fef08a' : undefined,
                  }}>{r.text}</span>
                )) : p.text}
              </div>
            )) : (
              st.bullet
                ? String(b.content || '').split('\n').map((ln, idx) => <div key={idx}>• {ln}</div>)
                : st.numbered
                  ? String(b.content || '').split('\n').map((ln, idx) => <div key={idx}>{idx + 1}. {ln}</div>)
                  : b.content
            )}
          </div>
        </div>
      </div>
    )
  }
  if (b.type === 'image') {
    return (
      <div key={b.id} className={anim} style={boxPos}>
        {b.unrenderable ? (
          <div className="w-full h-full rounded flex items-center justify-center bg-slate-100 border border-dashed border-slate-300 text-slate-500 text-xs p-2 text-center">
            Изображение недоступно
          </div>
        ) : (
          <img
            onError={imgMissing}
            src={resolveSrc(b.src)}
            style={{
              width: '100%', height: '100%',
              objectFit: st.objectFit || 'contain',
              borderRadius: st.borderRadius ? `${st.borderRadius}px` : undefined,
              boxShadow: st.shadow ? '0 8px 24px rgba(15,23,42,0.18)' : undefined,
            }}
            alt=""
          />
        )}
      </div>
    )
  }
  if (b.type === 'shape') {
    return (
      <div key={b.id} className={anim} style={{ ...boxPos, overflow: 'visible' }}>
        <SlideShape block={b} gid={`${prefix}-sh-${b.id}`} />
      </div>
    )
  }
  if (b.type === 'table') {
    return (
      <div key={b.id} className={anim} style={boxPos}>
        <SlideTable block={b} />
      </div>
    )
  }
  if (b.type === 'chart') {
    return (
      <div key={b.id} className={anim} style={boxPos}>
        <SlideChart block={b} gid={`${prefix}-ch-${b.id}`} />
      </div>
    )
  }
  if (b.type === 'video') {
    const embed = videoEmbedUrl(b.content || '')
    return (
      <div key={b.id} className={anim} style={boxPos}>
        {embed ? (
          <iframe src={embed} title="video" className="w-full h-full rounded-lg" allowFullScreen sandbox="allow-scripts allow-presentation allow-popups" />
        ) : (
          <div className="w-full h-full rounded-lg bg-slate-100 border border-dashed border-slate-300 text-slate-500 text-xs flex items-center justify-center p-2 text-center">
            Поддерживаются видео YouTube, VK и Rutube
          </div>
        )}
      </div>
    )
  }
  return <div key={b.id} className={anim} style={{ ...boxPos, fontSize: st.fontSize || 32, textAlign: 'center' }}>{b.content}</div>
}

const SlideThumbItem = memo(function SlideThumbItem({
  slide,
  index,
  isActive,
  canDelete,
  onSelect,
  onDelete,
}: {
  slide: Slide
  index: number
  isActive: boolean
  canDelete: boolean
  onSelect: (idx: number) => void
  onDelete: (idx: number) => void
}) {
  const hasG = (slide.content.blocks || []).some((b: any) => b.style?.x !== undefined)
  const sBg = (slide as any).background || '#ffffff'
  const isDark = isDarkColor(sBg)
  return (
    <div
      data-slide-index={index}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(index)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(index) } }}
      className={`text-left rounded-lg border-2 overflow-hidden bg-white dark:bg-slate-800 relative cursor-pointer group w-[84px] sm:w-[108px] shrink-0 lg:w-auto ${isActive ? 'border-[#d24726] shadow-md' : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'}`}
    >
      <div className="aspect-video shrink-0 overflow-hidden relative" style={{ ...getSlideBgStyle(slide), ...slideAspectStyle(slide) }}>
        {hasG ? (
          <div className="absolute inset-0 pointer-events-none origin-top-left scale-[0.088] sm:scale-[0.112] lg:scale-[0.19]" style={{ width: 960, height: 540 }}>
            {slide.content.blocks.slice(0, 12).map((b: any) => renderStaticBlock(b, `th-${index}`, 1))}
          </div>
        ) : (
          <div className="p-1.5 flex flex-col gap-0.5 overflow-hidden h-full">
            {slide.content.blocks.slice(0, 3).map((b: any, bi: number) => (
              <div key={bi} className="truncate text-[9px] leading-tight" style={{ fontWeight: b.style?.bold ? 700 : 400, color: b.style?.color || (isDark ? '#fff' : '#1e293b') }}>
                {b.type === 'text' ? b.content?.slice(0, 30) : b.type}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="px-2 py-1 flex items-center justify-between bg-slate-50 dark:bg-slate-800/90 border-t dark:border-slate-700 dark:text-slate-200">
        <span className="text-[11px] font-bold">{index + 1} {slide.transition && slide.transition !== 'нет' ? `· ${slide.transition}` : ''}</span>
        <span className="text-[10px] text-slate-400">{slide.layout || 'slide'}</span>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onDelete(index)
        }}
        disabled={!canDelete}
        title="Удалить слайд"
        className={`absolute top-1 right-1 w-6 h-6 rounded-full bg-white dark:bg-slate-900 border dark:border-slate-700 shadow flex items-center justify-center ${!canDelete ? 'opacity-30 cursor-not-allowed' : 'opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600'} transition-opacity`}
      >
        <Trash2 size={11} />
      </button>
    </div>
  )
})

export default function PresentationEditor() {
  const { t, lang } = useLang()
  const PUI = {
    ru: {
      imp: 'Импорт', prev: 'Предпросмотр', show: 'Слайд-шоу', full: 'На весь', exit: 'Выйти',
      home: 'Главная', insert: 'Вставка', design: 'Дизайн', trans: 'Переходы', anim: 'Анимации',
      pub: 'Публичная', priv: 'Приватная',
      htmlBtn: 'Скачать офлайн (HTML)', htmlExporting: 'Экспорт…',
      htmlTitle: 'Скачать автономный HTML-файл — открывается в любом браузере без интернета',
      htmlOk: (n: string) => `Скачан офлайн-файл «${n}.html»`,
      htmlErr: 'Не удалось экспортировать офлайн HTML',
    },
    en: {
      imp: 'Import', prev: 'Preview', show: 'Slideshow', full: 'Fullscreen', exit: 'Exit',
      home: 'Home', insert: 'Insert', design: 'Design', trans: 'Transitions', anim: 'Animations',
      pub: 'Public', priv: 'Private',
      htmlBtn: 'Download Offline (HTML)', htmlExporting: 'Exporting…',
      htmlTitle: 'Download standalone offline HTML presentation — works without internet',
      htmlOk: (n: string) => `Downloaded offline file "${n}.html"`,
      htmlErr: 'Failed to export offline HTML',
    },
    kg: {
      imp: 'Импорт', prev: 'Алдын ала', show: 'Слайд-шоу', full: 'Толук экран', exit: 'Чыгуу',
      home: 'Башкы', insert: 'Киргизүү', design: 'Дизайн', trans: 'Өтүүлөр', anim: 'Анимация',
      pub: 'Ачык', priv: 'Жеке',
      htmlBtn: 'Офлайн жүктөө (HTML)', htmlExporting: 'Жүктөлүүдө…',
      htmlTitle: 'Интернетсиз каалаган браузерде ачылуучу автономдуу HTML-презентацияны жүктөө',
      htmlOk: (n: string) => `Офлайн-файл «${n}.html» жүктөлдү`,
      htmlErr: 'Офлайн HTML экспорттоо ишке ашкан жок',
    },
  }[lang] || {
    imp: 'Импорт', prev: 'Предпросмотр', show: 'Слайд-шоу', full: 'На весь', exit: 'Выйти',
    home: 'Главная', insert: 'Вставка', design: 'Дизайн', trans: 'Переходы', anim: 'Анимации',
    pub: 'Публичная', priv: 'Приватная',
    htmlBtn: 'Скачать офлайн (HTML)', htmlExporting: 'Экспорт…',
    htmlTitle: 'Скачать автономный HTML-файл — открывается в любом браузере без интернета',
    htmlOk: (n: string) => `Скачан офлайн-файл «${n}.html»`,
    htmlErr: 'Не удалось экспортировать офлайн HTML',
  }

  const { id } = useParams()
  const nav = useNavigate()
  const isNew = !id

  const [title, setTitle] = useState('Новая презентация')
  const [desc, setDesc] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [subject, setSubject] = useState<any>(null)
  const [subjects, setSubjects] = useState<any[]>([])
  const [subjSlug, setSubjSlug] = useState('')
  const [slides, setSlidesRaw] = useState<Slide[]>([{
    order: 0, background: '#ffffff', backgroundType: 'solid', layout: 'title', transition: 'fade', content: {
      blocks: [
        { id: 'b1', type: 'text', content: 'Заголовок презентации', style: { fontSize: 36, bold: true, align: 'center', color: '#1e293b', fontFamily: 'Manrope', x: 5, y: 20, w: 90, h: 18, z: 1, unit: '%' } },
        { id: 'b2', type: 'text', content: 'Подзаголовок — идея урока, класс, цель', style: { fontSize: 18, align: 'center', color: '#64748b', fontFamily: 'Inter', x: 10, y: 42, w: 80, h: 12, z: 2, unit: '%' } },
      ],
    },
  }])
  const setSlides: React.Dispatch<React.SetStateAction<Slide[]>> = (v) => { setSlidesRaw(v); setDirty(true) }

  const [active, setActive] = useState(0)
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null)
  const [activeCell, setActiveCell] = useState<{ r: number; c: number } | null>(null)
  const [editingText, setEditingText] = useState<string | null>(null)
  const [editingShape, setEditingShape] = useState<string | null>(null)
  const [clipboardBlock, setClipboardBlock] = useState<Block | null>(null)

  const [showPreview, setShowPreview] = useState(false)
  const [slideshow, setSlideshow] = useState(false)
  const [showIdx, setShowIdx] = useState(0)
  const [showSpeakerNotes, setShowSpeakerNotes] = useState(false)
  const [pdfUrl, setPdfUrl] = useState('')
  const [pvMode, setPvMode] = useState<'orig' | 'blocks'>('orig')

  const [zoom, setZoom] = useState(100)
  const [canvasFit, setCanvasFit] = useState(1)
  const canvasWrapRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const slideListRef = useRef<HTMLDivElement>(null)
  const fullscreenRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const bgImageRef = useRef<HTMLInputElement>(null)
  const pptxInputRef = useRef<HTMLInputElement>(null)
  const savingRef = useRef(false)

  const [loadFailed, setLoadFailed] = useState(false)
  const [ribbonTab, setRibbonTab] = useState<'home' | 'insert' | 'design' | 'transitions' | 'animations'>('home')
  const [openMenu, setOpenMenu] = useState<null | 'text' | 'shapes' | 'table' | 'chart' | 'layout' | 'bg' | 'icons'>(null)
  const [transitionReplay, setTransitionReplay] = useState(0)
  const [animReplay, setAnimReplay] = useState(0)
  const [showSlideNumbers, setShowSlideNumbers] = useState(false)
  const [history, setHistory] = useState<Snapshot[]>([])
  const [redoStack, setRedoStack] = useState<Snapshot[]>([])
  const [importing, setImporting] = useState(false)
  const [propsOpen, setPropsOpen] = useState(false)
  const [isEditFullscreen, setIsEditFullscreen] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [importedId, setImportedId] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  const [dragging, setDragging] = useState<{
    id: string; startX: number; startY: number; origX: number; origY: number; origW: number; origH: number; origRot: number; wasSelected: boolean; blockType: Block['type']
  } | null>(null)
  const dragMovedRef = useRef(false)
  const [resizing, setResizing] = useState<{
    id: string; handle: string; startX: number; startY: number; origX: number; origY: number; origW: number; origH: number; origRot: number
  } | null>(null)
  const [rotating, setRotating] = useState<{
    id: string; cx: number; cy: number; startAngle: number; origRot: number; origX: number; origY: number; origW: number; origH: number
  } | null>(null)
  const [liveTransform, setLiveTransform] = useState<{
    id: string; x: number; y: number; w: number; h: number; rotation: number
  } | null>(null)
  const liveTransformRef = useRef<{ id: string; x: number; y: number; w: number; h: number; rotation: number } | null>(null)
  const [guides, setGuides] = useState<{ v: number | null; h: number | null }>({ v: null, h: null })
  const [chartModalBlockId, setChartModalBlockId] = useState<string | null>(null)
  const [showTemplates, setShowTemplates] = useState(false)
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; blockId: string } | null>(null)

  const cur = slides[active] || slides[0]
  const curSelected = cur?.content.blocks.find(b => b.id === selectedBlock)
  const isAbsolute = cur && (cur.content.blocks || []).some((b: any) => b.style && b.style.x !== undefined)

  useEffect(() => {
    if (!openMenu && !ctxMenu) return
    const close = () => { setOpenMenu(null); setCtxMenu(null) }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [openMenu, ctxMenu])

  useEffect(() => {
    if (!editingText) return
    try {
      const el = (canvasRef.current || document).querySelector('[data-editing="1"]') as HTMLTextAreaElement | null
      if (el) {
        el.focus()
        const len = el.value.length
        el.setSelectionRange(len, len)
      }
    } catch { }
  }, [editingText, active])

  const blockOrigText = (b: any) => {
    if (b.paragraphs && b.paragraphs.length) {
      return b.paragraphs.map((p: any) => p.runs ? p.runs.map((r: any) => r.text || '').join('') : (p.text || '')).join('\n')
    }
    return String(b.content || '')
  }

  const pushHistory = useCallback(() => {
    setHistory(h => [...h.slice(-24), { slides: JSON.parse(JSON.stringify(slides)), active }])
    setRedoStack([])
  }, [slides, active])

  /** Start editing a text block (records a single undo checkpoint) */
  const startEditingText = useCallback((blockId: string) => {
    setSelectedBlock(blockId)
    setEditingText(prev => {
      if (prev !== blockId) pushHistory()
      return blockId
    })
  }, [pushHistory])

  /** Live-sync every keystroke into slides state so clicking outside / Save / Bold NEVER loses edits */
  const updateTextLive = useCallback((blockId: string, val: string) => {
    setSlidesRaw(sl => sl.map((si, i) => i !== active ? si : {
      ...si,
      content: {
        ...si.content,
        blocks: si.content.blocks.map(x => {
          if (x.id !== blockId) return x
          const oldPs = (x as any).paragraphs
          if (oldPs && oldPs.length) return { ...x, content: val, paragraphs: restyleParas(oldPs, val) }
          return { ...x, content: val }
        }),
      },
    }))
    setDirty(true)
  }, [active])

  useEffect(() => {
    client.get('/subjects/').then(r => {
      const arr = Array.isArray(r.data) ? r.data : r.data.results || []
      setSubjects(arr)
    }).catch(() => { })
    if (!isNew) {
      client.get(`/presentations/${id}/`).then(r => {
        setTitle(r.data.title); setDesc(r.data.description || ''); setIsPublic(!!r.data.is_public)
        setSubject(r.data.subject ?? r.data.subject_id ?? null)
        if (r.data.pdf_url) setPdfUrl(resolveSrc(r.data.pdf_url))
        if (r.data.slides?.length) {
          const s = r.data.slides.sort((a: any, b: any) => a.order - b.order).map((s: any, idx: number) => ({
            id: s.id, order: idx, background: s.background || '#ffffff',
            backgroundType: s.backgroundType || s.background_type || 'solid',
            gradient: s.gradient, bgImage: s.bgImage || s.bg_image,
            layout: s.layout || 'blank', transition: s.transition || 'fade',
            width: s.width, height: s.height,
            content: s.content?.blocks ? s.content : { blocks: [{ id: 'b' + idx, type: 'text', content: 'Слайд ' + (idx + 1) }] },
            notes: s.notes || '',
          }))
          setSlidesRaw(s)
        }
      }).catch(() => {
        toast('Не удалось загрузить презентацию — проверь соединение и обнови страницу', 'error')
        setLoadFailed(true)
      })
    }
    const sp = new URLSearchParams(window.location.search)
    const subjFromUrl = sp.get('subject')
    setSubjSlug(subjFromUrl || '')
    if (subjFromUrl && isNew) {
      client.get('/subjects/').then(r => {
        const arr = Array.isArray(r.data) ? r.data : r.data.results || []
        const found = arr.find((x: any) => String(x.slug) === String(subjFromUrl) || String(x.id) === String(subjFromUrl))
        if (found) setSubject(found.id)
      }).catch(() => { })
    }
  }, [id])

  const selectSlide = useCallback((i: number) => {
    setActive(i)
    setSelectedBlock(null)
    setActiveCell(null)
    setEditingText(null)
    setEditingShape(null)
    setCtxMenu(null)
  }, [])

  useEffect(() => {
    const list = slideListRef.current
    if (!list) return
    const el = list.querySelector(`[data-slide-index="${active}"]`) as HTMLElement | null
    if (!el) return
    if (window.innerWidth >= 1024) {
      list.scrollTo({ top: Math.max(0, el.offsetTop - 12), behavior: 'smooth' })
    } else {
      const left = el.offsetLeft - (list.clientWidth - el.clientWidth) / 2
      list.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
    }
  }, [active, slides.length])

  const undo = () => {
    if (!history.length) return
    const prev = history[history.length - 1]
    setRedoStack(r => [...r.slice(-24), { slides: JSON.parse(JSON.stringify(slides)), active }])
    setSlidesRaw(prev.slides)
    setActive(Math.min(prev.active, prev.slides.length - 1))
    setHistory(h => h.slice(0, -1))
    setDirty(true)
  }

  const redo = () => {
    if (!redoStack.length) return
    const next = redoStack[redoStack.length - 1]
    setHistory(h => [...h.slice(-24), { slides: JSON.parse(JSON.stringify(slides)), active }])
    setSlidesRaw(next.slides)
    setActive(Math.min(next.active, next.slides.length - 1))
    setRedoStack(r => r.slice(0, -1))
    setDirty(true)
  }

  // ==================== FIT-TO-STAGE (ИСПРАВЛЕНИЕ БАГА ПОСЛЕ СЛАЙД-ШОУ!) ====================
  const baseSlideW = 960
  const baseSlideH = (cur?.width && cur?.height && cur.width > 0 && cur.height > 0)
    ? Math.round(960 * (cur.height / cur.width))
    : 540

  const recalcFit = useCallback(() => {
    const wrap = canvasWrapRef.current
    if (!wrap) return
    const cw = wrap.clientWidth
    if (cw < 160) return
    const stageH = stageRef.current?.clientHeight || 0
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640
    const maxW = Math.min(cw, baseSlideW)
    const fitByW = maxW / baseSlideW
    const reserveH = isMobile ? 54 : 115
    const fitByH = stageH > 180 ? Math.min(1, (stageH - reserveH) / baseSlideH) : 1
    const fit = Math.max(0.28, Math.min(1, fitByW, Math.max(0.32, fitByH)))
    setCanvasFit(prev => Math.abs(prev - fit) > 0.002 ? fit : prev)
  }, [baseSlideW, baseSlideH])

  useLayoutEffect(() => {
    if (!isAbsolute) return
    recalcFit()
    const raf = requestAnimationFrame(recalcFit)
    const wrap = canvasWrapRef.current
    const stage = stageRef.current
    const ro = new ResizeObserver(() => recalcFit())
    if (wrap) ro.observe(wrap)
    if (stage) ro.observe(stage)
    window.addEventListener('resize', recalcFit)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('resize', recalcFit)
    }
  }, [isAbsolute, baseSlideW, baseSlideH, active, slides.length, slideshow, showPreview, isEditFullscreen, recalcFit])

  const canvasScale = Math.max(0.25, (zoom / 100) * canvasFit)

  const saveRef = useRef<(silent?: boolean) => void | Promise<void>>(() => {})

  // Горячие клавиши редактора
  useEffect(() => {
    if (slideshow || showPreview) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return
      const ctrl = e.ctrlKey || e.metaKey
      if (e.key === 'F5') { e.preventDefault(); setSlideshow(true) }
      else if (e.key === 'Escape') {
        if (chartModalBlockId) { setChartModalBlockId(null); return }
        if (showTemplates) { setShowTemplates(false); return }
        if (ctxMenu) { setCtxMenu(null); return }
        setSelectedBlock(null); setActiveCell(null); setOpenMenu(null)
      }
      else if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current() }
      else if (ctrl && e.key.toLowerCase() === 'c' && curSelected) {
        e.preventDefault()
        setClipboardBlock(JSON.parse(JSON.stringify(curSelected)))
        toast('Блок скопирован (Ctrl+V чтобы вставить)', 'info')
      }
      else if (ctrl && e.key.toLowerCase() === 'v' && clipboardBlock) {
        e.preventDefault()
        pasteBlock(clipboardBlock)
      }
      else if (ctrl && e.key.toLowerCase() === 'd' && selectedBlock) { e.preventDefault(); duplicateBlock() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBlock) { e.preventDefault(); deleteBlock(selectedBlock) }
      else if (selectedBlock && !curSelected?.style?.locked && !e.altKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        const step = e.shiftKey ? 5 : 1
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
        setSlides(sl => sl.map((s, i) => i !== active ? s : {
          ...s,
          content: {
            ...s.content,
            blocks: s.content.blocks.map(b => b.id !== selectedBlock || b.style?.x === undefined ? b : {
              ...b, style: { ...b.style, x: Math.max(-10, Math.min(96, (b.style.x || 0) + dx)), y: Math.max(-10, Math.min(96, (b.style.y || 0) + dy)) },
            }),
          },
        }))
      }
      else if (e.key === 'PageDown' || (e.key === 'ArrowDown' && e.altKey)) { e.preventDefault(); selectSlide(Math.min(active + 1, slides.length - 1)) }
      else if (e.key === 'PageUp' || (e.key === 'ArrowUp' && e.altKey)) { e.preventDefault(); selectSlide(Math.max(active - 1, 0)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slideshow, showPreview, chartModalBlockId, showTemplates, ctxMenu, history, redoStack, slides, selectedBlock, curSelected, active, clipboardBlock])

  // Слайд-шоу: клавиатура
  useEffect(() => {
    if (!slideshow) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setSlideshow(false) }
      else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown' || e.key === 'Enter') { e.preventDefault(); setShowIdx(i => Math.min(i + 1, slides.length - 1)) }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') { e.preventDefault(); setShowIdx(i => Math.max(i - 1, 0)) }
      else if (e.key === 'Home') { e.preventDefault(); setShowIdx(0) }
      else if (e.key === 'End') { e.preventDefault(); setShowIdx(slides.length - 1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slideshow, slides.length])

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [dirty])

  // ==================== ПЛАВНОЕ 60 FPS ПЕРЕТАСКИВАНИЕ, РЕСАЙЗ И ПОВОРОТ ====================
  const commitLiveTransform = useCallback(() => {
    const lt = liveTransformRef.current
    liveTransformRef.current = null
    setLiveTransform(null)
    setGuides({ v: null, h: null })
    if (!lt) return
    pushHistory()
    setSlides(sl => sl.map((s, i) => i !== active ? s : {
      ...s,
      content: {
        ...s.content,
        blocks: s.content.blocks.map(b => b.id === lt.id ? {
          ...b,
          style: {
            ...b.style,
            x: parseFloat(lt.x.toFixed(2)),
            y: parseFloat(lt.y.toFixed(2)),
            w: parseFloat(lt.w.toFixed(2)),
            h: parseFloat(lt.h.toFixed(2)),
            rotation: Math.round(lt.rotation),
          },
        } : b),
      },
    }))
  }, [active, pushHistory])

  const handleDragStart = (e: React.PointerEvent, blockId: string) => {
    if (e.button !== 0) return
    const block = cur?.content.blocks.find(b => b.id === blockId)
    if (!block || block.style?.x === undefined) return
    const wasSelected = selectedBlock === blockId
    setCtxMenu(null)
    setSelectedBlock(blockId)
    if (editingText && editingText !== blockId) setEditingText(null)
    if (block.style?.locked) return
    // Do NOT call preventDefault on text/shape so native double-click & mobile tap-to-edit fire cleanly
    if (block.type !== 'text' && block.type !== 'shape') e.preventDefault()
    liveTransformRef.current = null
    dragMovedRef.current = false
    setDragging({
      id: blockId,
      startX: e.clientX,
      startY: e.clientY,
      origX: block.style.x ?? 10,
      origY: block.style.y ?? 10,
      origW: block.style.w ?? 30,
      origH: block.style.h ?? 20,
      origRot: block.style.rotation ?? 0,
      wasSelected,
      blockType: block.type,
    })
  }

  const handleDragMove = (e: PointerEvent) => {
    if (!dragging) return
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width < 10 || rect.height < 10) return
    if (Math.abs(e.clientX - dragging.startX) < 4 && Math.abs(e.clientY - dragging.startY) < 4 && !liveTransformRef.current) return
    dragMovedRef.current = true
    const dx = ((e.clientX - dragging.startX) / rect.width) * 100
    const dy = ((e.clientY - dragging.startY) / rect.height) * 100
    const bw = dragging.origW
    const bh = dragging.origH
    let newX = Math.max(-5, Math.min(105 - bw, dragging.origX + dx))
    let newY = Math.max(-5, Math.min(105 - bh, dragging.origY + dy))

    let snapV: number | null = null
    let snapH: number | null = null

    if (!e.altKey) {
      const threshX = 1.0
      const threshY = 1.2
      // Опорные линии: центр/края слайда + соседние блоки
      const vTargets: number[] = [50, 5, 95]
      const hTargets: number[] = [50, 6, 94]
      for (const ob of (cur?.content.blocks || [])) {
        if (ob.id === dragging.id || ob.style?.x === undefined) continue
        const ox = ob.style.x, ow = ob.style.w || 20
        const oy = ob.style.y, oh = ob.style.h || 15
        vTargets.push(ox, ox + ow / 2, ox + ow)
        hTargets.push(oy, oy + oh / 2, oy + oh)
      }
      for (const tx of vTargets) {
        if (Math.abs((newX + bw / 2) - tx) < threshX) { newX = tx - bw / 2; snapV = tx; break }
        if (Math.abs(newX - tx) < threshX * 0.8) { newX = tx; snapV = tx; break }
        if (Math.abs((newX + bw) - tx) < threshX * 0.8) { newX = tx - bw; snapV = tx; break }
      }
      for (const ty of hTargets) {
        if (Math.abs((newY + bh / 2) - ty) < threshY) { newY = ty - bh / 2; snapH = ty; break }
        if (Math.abs(newY - ty) < threshY * 0.8) { newY = ty; snapH = ty; break }
        if (Math.abs((newY + bh) - ty) < threshY * 0.8) { newY = ty - bh; snapH = ty; break }
      }
    }

    setGuides({ v: snapV, h: snapH })
    const next = { id: dragging.id, x: newX, y: newY, w: bw, h: bh, rotation: dragging.origRot }
    liveTransformRef.current = next
    setLiveTransform(next)
  }

  const handleDragEnd = () => {
    if (!dragging) return
    const d = dragging
    const didMove = dragMovedRef.current
    setDragging(null)
    if (!didMove && d.wasSelected) {
      if (d.blockType === 'text') startEditingText(d.id)
      else if (d.blockType === 'shape') setEditingShape(d.id)
    }
    commitLiveTransform()
  }

  const handleResizeStart = (e: React.PointerEvent, blockId: string, handle: string) => {
    if (e.button !== 0) return
    const block = cur?.content.blocks.find(b => b.id === blockId)
    if (!block || block.style?.locked) return
    e.preventDefault()
    e.stopPropagation()
    setCtxMenu(null)
    liveTransformRef.current = null
    setResizing({
      id: blockId,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      origX: block.style?.x ?? 10,
      origY: block.style?.y ?? 10,
      origW: block.style?.w ?? 30,
      origH: block.style?.h ?? 20,
      origRot: block.style?.rotation ?? 0,
    })
  }

  const handleResizeMove = (e: PointerEvent) => {
    if (!resizing) return
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width < 10 || rect.height < 10) return
    const dx = ((e.clientX - resizing.startX) / rect.width) * 100
    const dy = ((e.clientY - resizing.startY) / rect.height) * 100
    let newW = resizing.origW
    let newH = resizing.origH
    let newX = resizing.origX
    let newY = resizing.origY
    const handle = resizing.handle
    const isCorner = handle.length === 2

    if (handle.includes('e')) newW = Math.max(4, resizing.origW + dx)
    if (handle.includes('s')) newH = Math.max(3, resizing.origH + dy)
    if (handle.includes('w')) {
      const clampedW = Math.max(4, resizing.origW - dx)
      newX = resizing.origX + (resizing.origW - clampedW)
      newW = clampedW
    }
    if (handle.includes('n')) {
      const clampedH = Math.max(3, resizing.origH - dy)
      newY = resizing.origY + (resizing.origH - clampedH)
      newH = clampedH
    }

    // Shift + угловая ручка = сохраняем пропорции как в PowerPoint / Figma!
    if (e.shiftKey && isCorner && resizing.origW > 0 && resizing.origH > 0) {
      const ratio = resizing.origW / resizing.origH
      const propH = Math.max(3, newW / ratio)
      if (handle.includes('n')) newY = resizing.origY + (resizing.origH - propH)
      newH = propH
    }

    newX = Math.max(-5, Math.min(105 - newW, newX))
    newY = Math.max(-5, Math.min(105 - newH, newY))
    const next = { id: resizing.id, x: newX, y: newY, w: newW, h: newH, rotation: resizing.origRot }
    liveTransformRef.current = next
    setLiveTransform(next)
  }

  const handleResizeEnd = () => {
    if (!resizing) return
    setResizing(null)
    commitLiveTransform()
  }

  const handleRotateStart = (e: React.PointerEvent, blockId: string) => {
    if (e.button !== 0) return
    const block = cur?.content.blocks.find(b => b.id === blockId)
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!block || block.style?.locked || !rect) return
    e.preventDefault()
    e.stopPropagation()
    const origX = block.style?.x ?? 10
    const origY = block.style?.y ?? 10
    const origW = block.style?.w ?? 30
    const origH = block.style?.h ?? 20
    const origRot = block.style?.rotation ?? 0
    const cx = rect.left + ((origX + origW / 2) / 100) * rect.width
    const cy = rect.top + ((origY + origH / 2) / 100) * rect.height
    const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI
    liveTransformRef.current = null
    setRotating({ id: blockId, cx, cy, startAngle, origRot, origX, origY, origW, origH })
  }

  const handleRotateMove = (e: PointerEvent) => {
    if (!rotating) return
    const curAngle = (Math.atan2(e.clientY - rotating.cy, e.clientX - rotating.cx) * 180) / Math.PI
    let rot = rotating.origRot + (curAngle - rotating.startAngle)
    rot = ((rot % 360) + 360) % 360
    if (rot > 180) rot -= 360
    if (e.shiftKey) rot = Math.round(rot / 15) * 15
    else if (Math.abs(rot) < 4) rot = 0
    else if (Math.abs(Math.abs(rot) - 90) < 4) rot = rot > 0 ? 90 : -90
    const next = { id: rotating.id, x: rotating.origX, y: rotating.origY, w: rotating.origW, h: rotating.origH, rotation: Math.round(rot) }
    liveTransformRef.current = next
    setLiveTransform(next)
  }

  const handleRotateEnd = () => {
    if (!rotating) return
    setRotating(null)
    commitLiveTransform()
  }

  useEffect(() => {
    if (!dragging) return
    const mm = (e: PointerEvent) => handleDragMove(e)
    const mu = () => handleDragEnd()
    window.addEventListener('pointermove', mm)
    window.addEventListener('pointerup', mu)
    window.addEventListener('pointercancel', mu)
    return () => {
      window.removeEventListener('pointermove', mm)
      window.removeEventListener('pointerup', mu)
      window.removeEventListener('pointercancel', mu)
    }
  }, [dragging, cur, active, commitLiveTransform])

  useEffect(() => {
    if (!resizing) return
    const mm = (e: PointerEvent) => handleResizeMove(e)
    const mu = () => handleResizeEnd()
    window.addEventListener('pointermove', mm)
    window.addEventListener('pointerup', mu)
    window.addEventListener('pointercancel', mu)
    return () => {
      window.removeEventListener('pointermove', mm)
      window.removeEventListener('pointerup', mu)
      window.removeEventListener('pointercancel', mu)
    }
  }, [resizing, cur, active, commitLiveTransform])

  useEffect(() => {
    if (!rotating) return
    const mm = (e: PointerEvent) => handleRotateMove(e)
    const mu = () => handleRotateEnd()
    window.addEventListener('pointermove', mm)
    window.addEventListener('pointerup', mu)
    window.addEventListener('pointercancel', mu)
    return () => {
      window.removeEventListener('pointermove', mm)
      window.removeEventListener('pointerup', mu)
      window.removeEventListener('pointercancel', mu)
    }
  }, [rotating, commitLiveTransform])

  const toggleEditFullscreen = async () => {
    const el = fullscreenRef.current as any
    try {
      if (!document.fullscreenElement) {
        if (el?.requestFullscreen) await el.requestFullscreen()
        else setIsEditFullscreen(v => !v)
      } else {
        if (document.exitFullscreen) await document.exitFullscreen()
        else setIsEditFullscreen(false)
      }
    } catch {
      setIsEditFullscreen(v => !v)
    }
  }
  useEffect(() => {
    const onFs = () => setIsEditFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  // ==================== ОПЕРАЦИИ СО СЛАЙДАМИ ====================
  const addSlide = (layout = 'blank') => {
    pushHistory()
    const genId = () => 'b' + Date.now().toString().slice(-6) + Math.random().toString(36).slice(2, 5)
    const layouts: Record<string, { blocks: Block[]; bg?: string; grad?: string; bgType?: 'solid' | 'gradient' }> = {
      blank: { blocks: [{ id: genId(), type: 'text', content: 'Новый слайд', style: { fontSize: 28, bold: true, fontFamily: 'Manrope', color: '#1e293b', x: 8, y: 12, w: 84, h: 15, z: 1, unit: '%' } }] },
      title: {
        blocks: [
          { id: genId(), type: 'text', content: 'Заголовок слайда', style: { fontSize: 36, bold: true, align: 'center', fontFamily: 'Manrope', color: '#0f172a', x: 6, y: 24, w: 88, h: 18, z: 1, unit: '%' } },
          { id: genId(), type: 'text', content: 'Подзаголовок или имя автора', style: { fontSize: 18, align: 'center', color: '#64748b', x: 12, y: 46, w: 76, h: 12, z: 2, unit: '%' } },
        ],
      },
      content: {
        blocks: [
          { id: genId(), type: 'text', content: 'Заголовок раздела', style: { fontSize: 28, bold: true, fontFamily: 'Manrope', color: '#0f172a', x: 6, y: 8, w: 88, h: 14, z: 1, unit: '%' } },
          { id: genId(), type: 'text', content: 'Главный тезис 1\nГлавный тезис 2\nГлавный тезис 3', style: { fontSize: 18, bullet: true, color: '#334155', x: 8, y: 26, w: 84, h: 52, z: 2, unit: '%' } },
        ],
      },
      two_col: {
        blocks: [
          { id: genId(), type: 'text', content: 'Сравнение / Две колонки', style: { fontSize: 26, bold: true, fontFamily: 'Manrope', color: '#0f172a', x: 5, y: 7, w: 90, h: 13, z: 1, unit: '%' } },
          { id: genId(), type: 'text', content: 'Левая колонка\n• Тезис 1\n• Тезис 2', style: { fontSize: 17, x: 5, y: 24, w: 43, h: 60, z: 2, background: '#f8fafc', borderRadius: 10, color: '#1e293b', unit: '%' } },
          { id: genId(), type: 'text', content: 'Правая колонка\n• Тезис 1\n• Тезис 2', style: { fontSize: 17, x: 52, y: 24, w: 43, h: 60, z: 3, background: '#f8fafc', borderRadius: 10, color: '#1e293b', unit: '%' } },
        ],
      },
      image: {
        blocks: [
          { id: genId(), type: 'text', content: 'Слайд с иллюстрацией', style: { fontSize: 26, bold: true, color: '#0f172a', x: 6, y: 8, w: 88, h: 12, z: 1, unit: '%' } },
          { id: genId(), type: 'image', src: 'https://picsum.photos/800/450', style: { x: 8, y: 24, w: 50, h: 62, z: 2, borderRadius: 10, unit: '%' } },
          { id: genId(), type: 'text', content: 'Описание иллюстрации и ключевые выводы по теме.', style: { fontSize: 17, color: '#334155', x: 62, y: 28, w: 32, h: 52, z: 3, unit: '%' } },
        ],
      },
      table: {
        blocks: [
          { id: genId(), type: 'text', content: 'Таблица данных', style: { fontSize: 24, bold: true, color: '#0f172a', x: 6, y: 7, w: 88, h: 12, z: 1, unit: '%' } },
          { id: genId(), type: 'table', table: createDefaultTable(4, 3), style: { x: 6, y: 22, w: 88, h: 64, z: 2, unit: '%' } },
        ],
      },
      chart: {
        blocks: [
          { id: genId(), type: 'text', content: 'Аналитика и график', style: { fontSize: 24, bold: true, color: '#0f172a', x: 6, y: 7, w: 88, h: 12, z: 1, unit: '%' } },
          { id: genId(), type: 'chart', style: { chartType: 'bar', x: 10, y: 22, w: 80, h: 66, z: 2, unit: '%' }, chartData: createDefaultChartData('Результаты по четвертям') },
        ],
      },
      quote: {
        blocks: [
          { id: genId(), type: 'text', content: '«Образование — самое мощное оружие, с помощью которого можно изменить мир.»', style: { fontSize: 28, italic: true, bold: true, align: 'center', fontFamily: 'Georgia', color: '#0f172a', x: 10, y: 26, w: 80, h: 32, z: 1, unit: '%' } },
          { id: genId(), type: 'text', content: '— Нельсон Мандела', style: { fontSize: 17, align: 'center', color: '#64748b', x: 20, y: 62, w: 60, h: 10, z: 2, unit: '%' } },
        ],
      },
      thanks: {
        bg: '#0f172a',
        bgType: 'gradient',
        grad: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)',
        blocks: [
          { id: genId(), type: 'text', content: 'Спасибо за внимание!', style: { fontSize: 44, bold: true, align: 'center', fontFamily: 'Manrope', color: '#ffffff', x: 8, y: 34, w: 84, h: 20, z: 1, unit: '%' } },
          { id: genId(), type: 'text', content: 'Вопросы и обсуждение', style: { fontSize: 20, align: 'center', color: '#cbd5e1', x: 18, y: 56, w: 64, h: 12, z: 2, unit: '%' } },
        ],
      },
    }
    const spec = layouts[layout] || layouts.blank
    spec.blocks.forEach((b: any, i: number) => { if (!b.style) b.style = {}; if (b.style.z === undefined) b.style.z = i + 1; if (!b.style.unit) b.style.unit = '%' })
    const insertAt = active + 1
    const nextSlide: Slide = {
      order: insertAt,
      background: spec.bg || '#ffffff',
      backgroundType: spec.bgType || 'solid',
      gradient: spec.grad,
      layout,
      transition: cur?.transition || 'fade',
      content: { blocks: spec.blocks },
    }
    setSlides(s => {
      const copy = [...s]
      copy.splice(insertAt, 0, nextSlide)
      return copy.map((x, idx) => ({ ...x, order: idx }))
    })
    selectSlide(insertAt)
  }

  const moveSlide = (dir: -1 | 1) => {
    const ni = active + dir
    if (ni < 0 || ni >= slides.length) return
    pushHistory()
    setSlides(s => {
      const c = [...s]
      const tmp = c[active]; c[active] = c[ni]; c[ni] = tmp
      return c.map((x, i) => ({ ...x, order: i }))
    })
    setActive(ni)
  }

  const duplicateSlide = () => {
    pushHistory()
    const copy = { ...cur, id: undefined, content: JSON.parse(JSON.stringify(cur.content)) }
    const at = active + 1
    setSlides(s => { const c = [...s]; c.splice(at, 0, { ...copy, order: at }); return c.map((s2, i2) => ({ ...s2, order: i2 })) })
    selectSlide(at)
  }

  const deleteSlide = () => {
    if (slides.length <= 1) return
    pushHistory()
    setSlides(s => s.filter((_, i) => i !== active).map((x, i) => ({ ...x, order: i })))
    selectSlide(Math.max(0, active - 1))
  }

  // ==================== ОПЕРАЦИИ С БЛОКАМИ ====================
  const addBlock = (type: Block['type'], extra: any = {}) => {
    pushHistory()
    const nid = 'b' + Date.now() + Math.random().toString(36).slice(2, 4)
    const maxZ = Math.max(0, ...(cur?.content.blocks || []).map(b => b.style?.z || 0))
    const geomByType: any = {
      text: { x: 18, y: 36, w: 64, h: 18 },
      image: { x: 20, y: 18, w: 56, h: 56 },
      shape: { x: 34, y: 30, w: 28, h: 32 },
      table: { x: 8, y: 20, w: 84, h: 52 },
      chart: { x: 12, y: 18, w: 76, h: 62 },
      video: { x: 15, y: 20, w: 70, h: 54 },
      icon: { x: 42, y: 34, w: 16, h: 24 },
    }
    let block: Block = { id: nid, type } as any
    const baseGeom = { ...(geomByType[type] || { x: 20, y: 30, w: 50, h: 30 }), z: maxZ + 1, unit: '%' }

    if (type === 'text') {
      block = {
        id: nid, type,
        content: extra.content || 'Введите текст…',
        style: { fontSize: 18, color: '#1e293b', align: 'left', fontFamily: 'Inter', lineHeight: 1.35, ...baseGeom, ...(extra.style || {}) },
      }
    } else if (type === 'video') {
      block = { id: nid, type, content: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', style: { ...baseGeom } }
    } else if (type === 'image') {
      block = { id: nid, type, src: extra.src || 'https://picsum.photos/800/450', style: { borderRadius: 8, objectFit: 'contain', ...baseGeom } }
    } else if (type === 'shape') {
      const shKey = extra.shape || 'rect'
      const def = getShapeDef(shKey)
      const shGeom = def.isLine
        ? { ...baseGeom, x: 25, y: 46, w: 50, h: 8 }
        : ['circle', 'star', 'heart', 'plus', 'diamond', 'pentagon', 'hexagon', 'badge'].includes(shKey)
          ? { ...baseGeom, x: 38, y: 26, w: 24, h: 42 }
          : shKey === 'callout'
            ? { ...baseGeom, x: 30, y: 26, w: 36, h: 30 }
            : { ...baseGeom, x: 32, y: 30, w: 34, h: 26 }
      block = {
        id: nid, type, shape: shKey,
        content: shKey === 'callout' ? 'Важная заметка!' : '',
        style: {
          fill: def.isLine ? 'transparent' : '#3b82f6',
          stroke: '#1d4ed8',
          strokeWidth: def.isLine ? 4 : 2,
          dash: 'solid',
          opacity: 1,
          textColor: '#ffffff',
          textSize: 16,
          textBold: true,
          ...shGeom,
        },
      }
    } else if (type === 'table') {
      const tRows = extra.rows || 3
      const tCols = extra.cols || 3
      const tbl = createDefaultTable(tRows, tCols)
      if (extra.theme) tbl.theme = extra.theme
      block = { id: nid, type, table: tbl, style: { ...baseGeom } }
    } else if (type === 'chart') {
      const kind: ChartKind = extra.chartType || 'bar'
      block = {
        id: nid, type, content: '',
        style: { chartType: kind, ...baseGeom },
        chartData: createDefaultChartData(kind === 'pie' || kind === 'donut' ? 'Распределение' : 'Показатели'),
      }
    } else if (type === 'icon') {
      block = { id: nid, type, content: extra.icon || '★', style: { fontSize: 42, ...baseGeom } }
    }

    setSlides(sl => sl.map((s, i) => i !== active ? s : { ...s, content: { ...s.content, blocks: [...s.content.blocks, block] } }))
    setSelectedBlock(nid)
    setActiveCell(type === 'table' ? { r: 0, c: 0 } : null)
    if (type === 'text') setEditingText(nid)
  }

  const pasteBlock = (src: Block) => {
    pushHistory()
    const nid = 'b' + Date.now()
    const clone: Block = JSON.parse(JSON.stringify(src))
    clone.id = nid
    const maxZ = Math.max(1, ...(cur?.content.blocks || []).map(b => b.style?.z || 1))
    if (clone.style?.x !== undefined) {
      clone.style.x = Math.min(86, (clone.style.x || 0) + 3)
      clone.style.y = Math.min(86, (clone.style.y || 0) + 3)
      clone.style.z = maxZ + 1
      clone.style.locked = false
    }
    setSlides(sl => sl.map((s, i) => i !== active ? s : { ...s, content: { ...s.content, blocks: [...s.content.blocks, clone] } }))
    setSelectedBlock(nid)
    toast('Блок вставлен', 'success')
  }

  const duplicateBlock = () => {
    if (!selectedBlock || !curSelected) return
    pasteBlock(curSelected)
  }

  const updateSlide = (patch: Partial<Slide>) => {
    setSlides(sl => sl.map((s, i) => {
      if (i !== active) return s
      const next = { ...s, ...patch }
      // Auto-contrast standard text colors when switching between dark and light slide backgrounds
      if (patch.background !== undefined && patch.backgroundType !== 'image') {
        const nextDark = isDarkColor(patch.background)
        const DARK_DEFAULTS = new Set(['#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#000000', '#451a03', '#78350f'])
        const LIGHT_DEFAULTS = new Set(['#ffffff', '#f8fafc', '#e2e8f0', '#cbd5e1', '#e0f2fe', '#d1fae5', '#ffedd5', '#fef9c3', '#f5d0fe'])
        const updatedBlocks = (next.content.blocks || []).map((b: any, bi: number) => {
          if (b.type !== 'text' || b.style?.background) return b
          const curCol = String(b.style?.color || '#1e293b').toLowerCase()
          const isHeading = (b.style?.fontSize || 18) >= 24 || bi === 0
          let newCol: string | null = null
          if (nextDark && DARK_DEFAULTS.has(curCol)) newCol = isHeading ? '#ffffff' : '#e2e8f0'
          else if (!nextDark && LIGHT_DEFAULTS.has(curCol)) newCol = isHeading ? '#1e293b' : '#475569'
          if (!newCol) return b
          const paras = Array.isArray(b.paragraphs)
            ? b.paragraphs.map((p: any) => ({
              ...p,
              runs: Array.isArray(p.runs) ? p.runs.map((r: any) => ({ ...r, style: { ...(r.style || {}), color: newCol } })) : p.runs,
            }))
            : b.paragraphs
          return { ...b, style: { ...b.style, color: newCol }, ...(paras ? { paragraphs: paras } : {}) }
        })
        next.content = { ...next.content, blocks: updatedBlocks }
      }
      return next
    }))
  }

  const applyTransitionAll = (tr: string) => {
    pushHistory()
    setSlides(sl => sl.map(s => ({ ...s, transition: tr })))
    toast(`Переход «${tr}» применён ко всем слайдам`, 'success')
  }

  const updateSelected = (patch: any) => {
    if (!selectedBlock) return
    setSlides(sl => sl.map((s, i) => i !== active ? s : {
      ...s,
      content: {
        ...s.content,
        blocks: s.content.blocks.map(b => b.id === selectedBlock ? {
          ...b, ...patch,
          style: patch.style ? { ...b.style, ...patch.style } : b.style,
        } : b),
      },
    }))
  }

  const updateSelectedStyle = (patch: any) => {
    if (!selectedBlock) return
    setSlides(sl => sl.map((s, i) => i !== active ? s : {
      ...s,
      content: {
        ...s.content,
        blocks: s.content.blocks.map(b => {
          if (b.id !== selectedBlock) return b
          const paras = (b as any).paragraphs
          let np = paras
          if (Array.isArray(paras) && paras.length) {
            const RK = ['fontSize', 'color', 'fontFamily', 'bold', 'italic', 'underline', 'highlight', 'highlightColor', 'textShadow']
            const keys = Object.keys(patch).filter(k => RK.includes(k))
            np = paras.map((p: any) => ({
              ...p,
              ...(patch.align !== undefined ? { align: patch.align } : {}),
              runs: keys.length ? (Array.isArray(p.runs) && p.runs.length) ? p.runs.map((r: any) => ({ ...r, style: { ...(r.style || {}), ...Object.fromEntries(keys.map(k => [k, patch[k]])) } })) : p.runs : p.runs,
            }))
          }
          return { ...b, style: { ...b.style, ...patch }, ...(np !== paras ? { paragraphs: np } : {}) }
        }),
      },
    }))
  }

  const deleteBlock = (blockId: string | null) => {
    if (!blockId) return
    pushHistory()
    setSlides(sl => sl.map((s, i) => i !== active ? s : { ...s, content: { ...s.content, blocks: s.content.blocks.filter(b => b.id !== blockId) } }))
    setSelectedBlock(prev => prev === blockId ? null : prev)
    setActiveCell(null)
  }

  const bringForward = () => {
    if (!selectedBlock || !curSelected) return
    const maxZ = Math.max(1, ...(cur?.content.blocks || []).map(b => b.style?.z || 1))
    updateSelectedStyle({ z: maxZ + 1 })
  }

  const sendBackward = () => {
    if (!selectedBlock || !curSelected) return
    updateSelectedStyle({ z: Math.max(0, (curSelected.style?.z || 1) - 1) })
  }

  const centerBlock = (axis: 'h' | 'v') => {
    if (!selectedBlock || !curSelected || curSelected.style?.x === undefined) return
    if (axis === 'h') updateSelectedStyle({ x: Math.max(0, Math.round((100 - (curSelected.style.w || 40)) / 2)) })
    else updateSelectedStyle({ y: Math.max(0, Math.round((100 - (curSelected.style.h || 20)) / 2)) })
  }

  const alignBlock = (edge: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => {
    if (!selectedBlock || !curSelected || curSelected.style?.x === undefined) return
    const w = curSelected.style.w || 40
    const h = curSelected.style.h || 20
    if (edge === 'left') updateSelectedStyle({ x: 4 })
    else if (edge === 'centerH') updateSelectedStyle({ x: Math.max(0, Math.round((100 - w) / 2)) })
    else if (edge === 'right') updateSelectedStyle({ x: Math.max(0, Math.round(96 - w)) })
    else if (edge === 'top') updateSelectedStyle({ y: 5 })
    else if (edge === 'centerV') updateSelectedStyle({ y: Math.max(0, Math.round((100 - h) / 2)) })
    else if (edge === 'bottom') updateSelectedStyle({ y: Math.max(0, Math.round(95 - h)) })
  }

  const applyBackgroundAll = () => {
    pushHistory()
    setSlides(sl => sl.map(s => ({
      ...s,
      background: cur.background,
      backgroundType: cur.backgroundType || 'solid',
      gradient: cur.gradient || '',
      bgImage: cur.bgImage || '',
    })))
    toast('Фон применён ко всем слайдам ✓', 'success')
  }

  // ---- Операции с таблицей ----
  const updateTableCell = (blockId: string, r: number, c: number, text: string) => {
    setSlides(sl => sl.map((s, i) => i !== active ? s : {
      ...s,
      content: {
        ...s.content,
        blocks: s.content.blocks.map(bb => {
          if (bb.id !== blockId) return bb
          const tbl = bb.table || createDefaultTable(3, 3)
          const rows = Math.max(tbl.rows || 3, r + 1)
          const cols = Math.max(tbl.cols || 3, c + 1)
          const cells = Array.from({ length: rows }, (_, ri) =>
            Array.from({ length: cols }, (_, ci) => tbl.cells?.[ri]?.[ci] ? { ...tbl.cells[ri][ci] } : { text: '', style: {} })
          )
          cells[r][c] = { ...cells[r][c], text }
          return { ...bb, table: { ...tbl, rows, cols, cells } }
        }),
      },
    }))
  }

  const updateTableColWidths = (blockId: string, colWidths: number[]) => {
    setSlides(sl => sl.map((s, i) => i !== active ? s : {
      ...s,
      content: {
        ...s.content,
        blocks: s.content.blocks.map(bb => bb.id !== blockId ? bb : {
          ...bb, table: { ...(bb.table || createDefaultTable(3, 3)), colWidths },
        }),
      },
    }))
  }

  const updateBlockById = (blockId: string, patch: any) => {
    setSlides(sl => sl.map((s, i) => i !== active ? s : {
      ...s,
      content: {
        ...s.content,
        blocks: s.content.blocks.map(b => b.id === blockId ? {
          ...b,
          ...patch,
          style: patch.style ? { ...b.style, ...patch.style } : b.style,
        } : b),
      },
    }))
  }

  const applyTemplate = (tplSlides: Slide[], mode: 'replace' | 'append', tplName: string) => {
    pushHistory()
    if (mode === 'replace') {
      setSlides(tplSlides.map((s, idx) => ({ ...s, order: idx })))
      selectSlide(0)
      if (!title || title === 'Новая презентация') setTitle(tplName)
      toast(`Применён шаблон «${tplName}» (${tplSlides.length} слайдов)`, 'success')
    } else {
      const startIdx = slides.length
      setSlides(prev => [...prev, ...tplSlides].map((s, idx) => ({ ...s, order: idx })))
      selectSlide(startIdx)
      toast(`Добавлено ${tplSlides.length} слайдов из шаблона «${tplName}»`, 'success')
    }
  }

  const deleteSlideAt = useCallback((idx: number) => {
    if (slides.length <= 1) { toast('Должен остаться хотя бы один слайд', 'error'); return }
    if (!confirm(`Удалить слайд ${idx + 1}?`)) return
    pushHistory()
    setSlides(sl => sl.filter((_, i) => i !== idx).map((x, i) => ({ ...x, order: i })))
    if (idx <= active) setActive(Math.max(0, active - 1))
    if (active === idx) setSelectedBlock(null)
  }, [slides.length, active, pushHistory])

  const editTableSize = (action: 'addRow' | 'delRow' | 'addCol' | 'delCol', targetId?: string) => {
    const bid = targetId || selectedBlock
    if (!bid) return
    pushHistory()
    setSlides(sl => sl.map((s, i) => i !== active ? s : {
      ...s,
      content: {
        ...s.content,
        blocks: s.content.blocks.map(bb => {
          if (bb.id !== bid || bb.type !== 'table') return bb
          const tbl = bb.table || createDefaultTable(3, 3)
          let rows = tbl.rows || tbl.cells?.length || 3
          let cols = tbl.cols || tbl.cells?.[0]?.length || 3
          let cells: any[][] = Array.from({ length: rows }, (_, ri) =>
            Array.from({ length: cols }, (_, ci) => tbl.cells?.[ri]?.[ci] ? JSON.parse(JSON.stringify(tbl.cells[ri][ci])) : { text: '', style: {} })
          )
          let colWidths = tbl.colWidths
          if (action === 'addRow' && rows < 14) {
            rows += 1
            cells.push(Array.from({ length: cols }, (_, ci) => ({ text: ci === 0 ? `Строка ${rows - 1}` : '', style: {} })))
          } else if (action === 'delRow' && rows > 1) {
            rows -= 1
            cells = cells.slice(0, rows)
          } else if (action === 'addCol' && cols < 10) {
            cols += 1
            cells = cells.map((row, ri) => [...row, { text: ri === 0 ? `Столбец ${cols}` : '', style: {} }])
            colWidths = Array.from({ length: cols }, () => Number((100 / cols).toFixed(2)))
          } else if (action === 'delCol' && cols > 1) {
            cols -= 1
            cells = cells.map(row => row.slice(0, cols))
            colWidths = Array.from({ length: cols }, () => Number((100 / cols).toFixed(2)))
          }
          return { ...bb, table: { ...tbl, rows, cols, cells, colWidths } }
        }),
      },
    }))
  }

  const updateTableProps = (patch: any) => {
    if (!selectedBlock || curSelected?.type !== 'table') return
    updateSelected({ table: { ...(curSelected.table || createDefaultTable(3, 3)), ...patch } })
  }

  const updateActiveCellStyle = (patch: any) => {
    if (!selectedBlock || curSelected?.type !== 'table' || !activeCell) return
    const { r, c } = activeCell
    const tbl = curSelected.table || createDefaultTable(3, 3)
    const rows = tbl.rows || 3, cols = tbl.cols || 3
    const cells = Array.from({ length: rows }, (_, ri) =>
      Array.from({ length: cols }, (_, ci) => tbl.cells?.[ri]?.[ci] ? JSON.parse(JSON.stringify(tbl.cells[ri][ci])) : { text: '', style: {} })
    )
    cells[r][c] = { ...cells[r][c], style: { ...(cells[r][c]?.style || {}), ...patch } }
    updateSelected({ table: { ...tbl, cells } })
  }

  // ---- Темы и медиа ----
  const applyTheme = (th: typeof PPT_THEMES[number], allSlides = false) => {
    pushHistory()
    setSlides(sl => sl.map((s, i) => {
      if (!allSlides && i !== active) return s
      const updatedBlocks = (s.content.blocks || []).map((b, bi) => {
        if (b.type === 'text') {
          const isHeading = (b.style?.fontSize || 18) >= 24 || bi === 0
          const nextCol = isHeading ? th.titleColor : th.bodyColor
          const paras = Array.isArray((b as any).paragraphs)
            ? (b as any).paragraphs.map((p: any) => ({
              ...p,
              runs: Array.isArray(p.runs) ? p.runs.map((r: any) => ({ ...r, style: { ...(r.style || {}), color: nextCol } })) : p.runs,
            }))
            : (b as any).paragraphs
          return { ...b, style: { ...b.style, color: nextCol }, ...(paras ? { paragraphs: paras } : {}) }
        }
        if (b.type === 'shape') return { ...b, style: { ...b.style, fill: th.accent } }
        return b
      })
      return {
        ...s,
        background: th.bg,
        backgroundType: th.type,
        gradient: th.grad || '',
        bgImage: '',
        content: { ...s.content, blocks: updatedBlocks },
      }
    }))
    toast(allSlides ? `Тема «${th.name}» применена ко всем слайдам` : `Тема «${th.name}» применена к слайду`, 'success')
  }

  const addVideo = () => {
    addBlock('video')
    toast('Видео добавлено — вставьте ссылку YouTube / VK / Rutube в панели «Свойства»', 'info')
  }

  const handleImageUpload = async (e: any) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 15 * 1024 * 1024) { toast('Картинка больше 15MB', 'error'); e.target.value = ''; return }
    try {
      const dataUrl = await compressImageToDataUrl(file, 1440, 1440, 0.85)
      addBlock('image', { src: dataUrl })
      toast('Картинка добавлена на слайд', 'success')
    } catch {
      toast('Не удалось загрузить картинку', 'error')
    }
    e.target.value = ''
  }

  const replaceSelectedImage = async (file: File) => {
    if (file.size > 15 * 1024 * 1024) { toast('Картинка больше 15MB', 'error'); return }
    try {
      const dataUrl = await compressImageToDataUrl(file, 1440, 1440, 0.85)
      pushHistory()
      updateSelected({ src: dataUrl })
      toast('Изображение заменено', 'success')
    } catch {
      toast('Не удалось загрузить картинку', 'error')
    }
  }

  const handleBgImage = async (e: any) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 15 * 1024 * 1024) { toast('Фото фона больше 15MB', 'error'); e.target.value = ''; return }
    try {
      const compressed = await compressImageToDataUrl(file, 1440, 810, 0.82)
      pushHistory()
      updateSlide({ backgroundType: 'image', bgImage: compressed, gradient: '' })
      toast('Фото-фон применён к слайду ✓', 'success')
    } catch {
      toast('Не удалось загрузить фото фона', 'error')
    }
    e.target.value = ''
  }

  const [exportingPptx, setExportingPptx] = useState(false)
  const [exportingHtml, setExportingHtml] = useState(false)

  // ==================== АВТОНОМНЫЙ ОФЛАЙН HTML-ЭКСПОРТ ====================
  const exportSlidesOfflineHtml = async () => {
    if (exportingHtml) return
    setExportingHtml(true)
    try {
      const presId = id || importedId
      let res
      if (presId && !dirty) {
        res = await client.get(`/presentations/${presId}/export-html/`, { responseType: 'blob' })
      } else {
        const exportPayload = slides.map((s: any, i: number) => ({
          ...s,
          order: i,
          background_type: s.backgroundType || s.background_type || 'solid',
          bg_image: s.bgImage || s.bg_image || '',
        }))
        res = await client.post(
          '/presentations/export-html/',
          { title: title || 'Презентация', description: desc || '', slides: exportPayload },
          { responseType: 'blob' }
        )
      }
      const blob = new Blob([res.data], { type: 'text/html; charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const cleanName = (title || 'presentation').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'presentation'
      a.download = `${cleanName}.html`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
      toast(PUI.htmlOk(cleanName), 'success')
    } catch (e: any) {
      let msg = PUI.htmlErr
      try {
        const d = e?.response?.data
        if (d instanceof Blob) {
          const txt = await d.text()
          const parsed = JSON.parse(txt)
          msg = parsed?.error || parsed?.detail || msg
        } else if (d?.error || d?.detail) {
          msg = d.error || d.detail
        }
      } catch { }
      toast(msg, 'error')
    } finally {
      setExportingHtml(false)
    }
  }

  // ==================== ЭКСПОРТ В НАСТОЯЩИЙ .PPTX ====================
  const exportSlidesPptx = async () => {
    if (exportingPptx) return
    setExportingPptx(true)
    try {
      const exportPayload = slides.map((s: any, i: number) => ({
        ...s,
        order: i,
        background_type: s.backgroundType || s.background_type || 'solid',
        bg_image: s.bgImage || s.bg_image || '',
      }))
      const res = await client.post(
        '/presentations/export_pptx/',
        { title: title || 'Презентация', slides: exportPayload },
        { responseType: 'blob' }
      )
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const cleanName = (title || 'presentation').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'presentation'
      a.download = `${cleanName}.pptx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
      toast(`Скачан файл «${cleanName}.pptx»`, 'success')
    } catch (e: any) {
      let msg = 'Не удалось экспортировать .pptx'
      try {
        const d = e?.response?.data
        if (d instanceof Blob) {
          const txt = await d.text()
          const parsed = JSON.parse(txt)
          msg = parsed?.error || parsed?.detail || msg
        } else if (d?.error || d?.detail) {
          msg = d.error || d.detail
        }
      } catch { }
      toast(msg, 'error')
    } finally {
      setExportingPptx(false)
    }
  }

  // ==================== ЭКСПОРТ PDF ====================
  const exportSlidesPdf = () => {
    const esc = (s: string) => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c])
    const safeNum = (v: any, fb: number) => { const n = Number(v); return Number.isFinite(n) ? n : fb }
    const safeCssVal = (v: any, fb: string) => {
      const s = String(v || '').trim()
      if (!s || /[<>;"'\\]|expression|javascript|url\s*\(/i.test(s)) return fb
      return esc(s.slice(0, 220))
    }
    const safeAlign = (v: any) => (['left', 'center', 'right', 'justify'].includes(String(v)) ? String(v) : 'left')
    const safeFit = (v: any) => (['contain', 'cover', 'fill', 'none'].includes(String(v)) ? String(v) : 'contain')
    const safeFont = (v: any) => String(v || 'Inter').replace(/[^a-zA-Zа-яА-ЯёЁ0-9 _-]/g, '').slice(0, 48) || 'Inter'
    const pagesHtml = slides.map(s => {
      const rawBg = s.backgroundType === 'gradient' && s.gradient ? s.gradient : (s.background || '#ffffff')
      const bg = safeCssVal(rawBg, '#ffffff')
      const blocksHtml = (s.content.blocks || [])
        .slice()
        .sort((a: any, b: any) => (safeNum(a.style?.z, 0)) - (safeNum(b.style?.z, 0)))
        .map((b: any) => {
          const st = b.style || {}
          const pos = `position:absolute;left:${safeNum(st.x, 5)}%;top:${safeNum(st.y, 10)}%;width:${safeNum(st.w, 90)}%;height:${st.h != null ? `${safeNum(st.h, 20)}%` : 'auto'};z-index:${Math.round(safeNum(st.z, 1))};`
          if (b.type === 'text') {
            const txt = b.paragraphs ? b.paragraphs.map((p: any) => p.runs ? p.runs.map((r: any) => r.text || '').join('') : (p.text || '')).join('\n') : (b.content || '')
            return `<div style="${pos}font-size:${safeNum(st.fontSize, 18)}px;font-weight:${st.bold ? 700 : 400};font-style:${st.italic ? 'italic' : 'normal'};color:${safeCssVal(st.color, '#1e293b')};text-align:${safeAlign(st.align)};white-space:pre-wrap;font-family:'${safeFont(st.fontFamily)}',sans-serif;background:${safeCssVal(st.background, 'transparent')};border-radius:${safeNum(st.borderRadius, 0)}px;padding:${st.background ? '6px 8px' : '2px 6px'}">${esc(txt)}</div>`
          }
          if (b.type === 'image' && b.src) {
            const srcStr = resolveSrc(b.src)
            if (/^javascript:|^data:text\/html|^data:image\/svg/i.test(srcStr.trim())) return ''
            return `<img src="${esc(srcStr)}" style="${pos}object-fit:${safeFit(st.objectFit)};border-radius:${safeNum(st.borderRadius, 0)}px;" />`
          }
          if (b.type === 'shape') return renderShapeHtml(b, pos)
          if (b.type === 'table') return renderTableHtml(b, pos)
          if (b.type === 'chart') return renderChartHtml(b, pos)
          return ''
        }).join('')
      return `<section class="slide" style="background:${bg}">${blocksHtml}</section>`
    }).join('')
    // Печатаем через скрытый iframe без выполнения скриптов и без передачи window.opener
    const frame = document.createElement('iframe')
    frame.style.display = 'none'
    document.body.appendChild(frame)
    try {
      const doc = frame.contentDocument
      if (!doc) { toast('Не удалось открыть печать PDF', 'error'); return }
      doc.open()
      doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:landscape;margin:0}*{box-sizing:border-box}body{margin:0;background:#fff;font-family:Inter,system-ui,sans-serif}.slide{width:960px;height:540px;position:relative;overflow:hidden;page-break-after:always}@media print{.slide{width:100vw;height:100vh}}</style></head><body>${pagesHtml}</body></html>`)
      doc.close()
      setTimeout(() => {
        try { frame.contentWindow?.focus(); frame.contentWindow?.print() } catch { }
        setTimeout(() => frame.remove(), 2500)
      }, 250)
    } catch {
      frame.remove()
      toast('Не удалось открыть печать PDF', 'error')
    }
  }

  const currentSubjObj = subjects.find((s: any) => (subject && String(s.id) === String(subject)) || (subjSlug && String(s.slug) === String(subjSlug)))
  const effectiveSubjSlug = currentSubjObj?.slug || subjSlug

  // ==================== СОХРАНЕНИЕ И ИМПОРТ ====================
  const editRevRef = useRef(0)
  useEffect(() => {
    editRevRef.current += 1
  }, [slides, title, desc, subject, isPublic])

  const save = async (silent = false) => {
    if (loadFailed) { toast('Презентация не загружена — обновите страницу', 'error'); return }
    const token = localStorage.getItem('token') || localStorage.getItem('access')
    if (!token) { toast('Войди чтобы сохранить', 'error'); nav('/login'); return }
    if (!title.trim()) { toast('Укажи название презентации', 'error'); return }
    if (!silent && !subject && !confirm('Сохранить без предмета? Презентация сохранится в раздел «Мои уроки → Презентации».')) return
    const revAtStart = editRevRef.current
    setSaving(true); savingRef.current = true
    const afterSaveDestination = effectiveSubjSlug
      ? `/subjects/${effectiveSubjSlug}?tab=pres`
      : '/my-lessons?tab=pres'
    const afterSaveMessage = currentSubjObj
      ? `Презентация «${title.trim()}» сохранена в раздел «Предметы → ${currentSubjObj.name} → Презентации»`
      : 'Презентация сохранена в раздел «Мои уроки → Презентации»'
    const buildSlidesPayload = () => slides.map((s: any, i) => ({
      order: i,
      background: s.background,
      background_type: s.backgroundType || 'solid',
      gradient: s.gradient || '',
      bg_image: s.bgImage || '',
      content: s.content,
      notes: s.notes || '',
      layout: s.layout || 'blank',
      transition: s.transition || 'fade',
      width: s.width || 0,
      height: s.height || 0,
    }))
    try {
      const targetId = isNew ? importedId : id
      if (isNew && !importedId) {
        const r = await client.post('/presentations/', { title: title.trim(), description: desc.trim(), subject: subject || null, is_public: isPublic })
        const pid = r.data.id
        await client.post(`/presentations/${pid}/sync_slides/`, { slides: buildSlidesPayload() })
        if (editRevRef.current === revAtStart) setDirty(false)
        toast(afterSaveMessage, 'success')
        nav(afterSaveDestination)
      } else if (targetId) {
        await client.patch(`/presentations/${targetId}/`, { title: title.trim(), description: desc.trim(), subject: subject || null, is_public: isPublic })
        await client.post(`/presentations/${targetId}/sync_slides/`, { slides: buildSlidesPayload() })
        if (editRevRef.current === revAtStart) setDirty(false)
        if (!silent) {
          toast(afterSaveMessage, 'success')
          nav(afterSaveDestination)
        }
      }
    } catch (e: any) {
      toast(e.response?.data?.detail || JSON.stringify(e.response?.data) || 'Ошибка сохранения', 'error')
    }
    setSaving(false); savingRef.current = false
  }

  saveRef.current = save

  useEffect(() => {
    if (isNew || !id) return
    const iv = setInterval(() => { if (dirty && !savingRef.current) saveRef.current(true) }, 5000)
    return () => clearInterval(iv)
  }, [isNew, id, dirty])

  const handleCancel = () => {
    if (dirty && !confirm('Есть несохранённые правки. Выйти без сохранения?')) return
    if (importedId) { nav('/profile?tab=draft'); return }
    if (window.history.length > 2) nav(-1)
    else nav('/presentations')
  }

  const handlePptxImport = async (e: any) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 100 * 1024 * 1024) { alert('Файл >100MB'); return }
    const ext = '.' + file.name.split('.').pop()?.toLowerCase()
    if (!['.pptx', '.ppt', '.pdf'].includes(ext)) { alert('Только .pptx/.ppt/.pdf'); return }
    setImporting(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('title', file.name.replace(/\.[^/.]+$/, ''))
      if (subject) fd.append('subject', String(subject))
      fd.append('is_public', 'false')
      const r = await client.post('/presentations/import/', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      const imported = (r.data.slides || []).sort((a: any, b: any) => a.order - b.order).map((s: any, idx: number) => ({
        id: s.id, order: idx, background: s.background || '#ffffff',
        backgroundType: s.backgroundType || s.background_type || 'solid',
        gradient: s.gradient, bgImage: s.bgImage || s.bg_image,
        layout: s.layout || 'blank', transition: s.transition || 'fade',
        width: s.width, height: s.height, content: s.content, notes: s.notes || '',
      }))
      if (isNew) {
        if (imported.length) { setSlides(imported); setTitle(r.data.title); setDesc(r.data.description || '') }
        setImportedId(r.data.id)
        toast(`Импортировано ${imported.length} слайдов из ${file.name}`, 'success')
      } else {
        for (const s of imported) {
          await client.post(`/presentations/${id}/slides/`, { order: slides.length, background: s.background, content: s.content, notes: s.notes || '' })
        }
        const fresh = await client.get(`/presentations/${id}/`)
        const s = fresh.data.slides.sort((a: any, b: any) => a.order - b.order).map((x: any, idx: number) => ({ id: x.id, order: idx, background: x.background || '#ffffff', content: x.content, notes: x.notes || '' }))
        setSlides(s)
        toast(`Добавлено ${imported.length} слайдов`, 'success')
        try { await client.delete(`/presentations/${r.data.id}/`) } catch { }
      }
    } catch (err: any) {
      toast(err?.response?.data?.detail || 'Ошибка импорта', 'error')
    } finally {
      setImporting(false)
      if (pptxInputRef.current) pptxInputRef.current.value = ''
    }
  }

  useEffect(() => { if (slideshow) setShowIdx(active) }, [slideshow, active])

  // ==================== РЕНДЕР-ХЕЛПЕРЫ ====================
  const runStyleOf = (cb: any) => {
    if (Array.isArray(cb?.paragraphs) && cb.paragraphs.length) {
      const f = (cb.paragraphs[0]?.runs || []).find((r: any) => r?.style && (r.style.fontSize || r.style.color || r.style.fontFamily))
      if (f) return f.style
      const s = cb.style || {}
      if (s.fontSize || s.color || s.fontFamily) return s
      for (const pp of cb.paragraphs.slice(1)) {
        const r2 = (pp.runs || []).find((r: any) => r?.style && (r.style.fontSize || r.style.color || r.style.fontFamily))
        if (r2) return r2.style
      }
    }
    return {}
  }
  const editInline = (b: any, s: any) => {
    const rs = runStyleOf(b) as any
    return {
      fontSize: ((rs.fontSize || s?.fontSize || 16)) + 'px',
      color: rs.color || s?.color || '#1e293b',
      fontFamily: fontStack(rs.fontFamily || s?.fontFamily),
      fontWeight: (rs.bold || s?.bold) ? 700 : 400,
      fontStyle: rs.italic || s?.italic ? 'italic' : undefined,
      textAlign: s?.align || 'left',
      lineHeight: textLineHeight(s),
    }
  }

  const renderBlockOverlay = (b: Block, isSelected: boolean) => {
    if (!isSelected) return null
    const locked = !!b.style?.locked
    const isTransforming = liveTransform?.id === b.id
    return (
      <>
        {/* Плавающая мини-панель действий */}
        {!isTransforming && (
          <div
            data-pe-overlay
            onMouseDown={e => e.stopPropagation()}
            onPointerDown={e => e.stopPropagation()}
            className="absolute -top-9 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-slate-900/95 text-white shadow-xl border border-white/15 whitespace-nowrap"
            style={{ transform: `translateX(-50%) scale(var(--pe-inv, 1))`, transformOrigin: 'bottom center' }}
          >
            {b.type === 'table' && (
              <>
                <span
                  onMouseDown={e => e.stopPropagation()}
                  onPointerDown={e => handleDragStart(e, b.id)}
                  className="px-1.5 py-0.5 rounded hover:bg-white/15 cursor-move flex items-center gap-1 text-[11px] font-semibold text-orange-300 touch-none"
                  title="Перетащить таблицу"
                >
                  <GripHorizontal size={13} /> Двигать
                </span>
                <span className="w-px h-3.5 bg-white/20 mx-0.5" />
                <button type="button" onClick={() => editTableSize('addRow', b.id)} className="px-1.5 py-0.5 rounded hover:bg-white/15 text-[11px] font-semibold">+Стр</button>
                <button type="button" onClick={() => editTableSize('addCol', b.id)} className="px-1.5 py-0.5 rounded hover:bg-white/15 text-[11px] font-semibold">+Стлб</button>
                <span className="w-px h-3.5 bg-white/20 mx-0.5" />
              </>
            )}
            {b.type === 'chart' && (
              <>
                <button
                  type="button"
                  onClick={() => setChartModalBlockId(b.id)}
                  className="px-2 py-0.5 rounded bg-[#b7472a] hover:bg-[#d24726] text-white text-[11px] font-bold flex items-center gap-1"
                  title="Редактировать таблицу значений диаграммы"
                >
                  <BarChart3 size={12} /> Изменить данные
                </button>
                <span className="w-px h-3.5 bg-white/20 mx-0.5" />
              </>
            )}
            {(b.type === 'text' || (b.type === 'shape' && b.shape !== 'line' && b.shape !== 'lineArrow')) && (
              <button
                type="button"
                data-testid="pe-edit-text-btn"
                onClick={() => b.type === 'text' ? startEditingText(b.id) : setEditingShape(b.id)}
                title="Редактировать текст"
                className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1"
              >
                <Pencil size={11} /> Текст
              </button>
            )}
            <button type="button" onClick={duplicateBlock} title="Дублировать (Ctrl+D)" className="p-1 rounded hover:bg-white/15"><Copy size={12} /></button>
            <button type="button" onClick={bringForward} title="На передний план" className="p-1 rounded hover:bg-white/15"><BringToFront size={12} /></button>
            <button type="button" onClick={sendBackward} title="На задний план" className="p-1 rounded hover:bg-white/15"><SendToBack size={12} /></button>
            <button type="button" onClick={() => updateSelectedStyle({ locked: !locked })} title={locked ? 'Разблокировать' : 'Заблокировать'} className={`p-1 rounded hover:bg-white/15 ${locked ? 'text-amber-400' : ''}`}>
              {locked ? <Lock size={12} /> : <Unlock size={12} />}
            </button>
            <button type="button" onClick={() => deleteBlock(b.id)} title="Удалить (Del)" className="p-1 rounded hover:bg-red-500/80 text-red-300 hover:text-white"><Trash2 size={12} /></button>
          </div>
        )}

        {/* Живая подсказка координат/размера/угла при перетаскивании */}
        {isTransforming && liveTransform && (
          <div
            className="absolute -top-8 left-1/2 -translate-x-1/2 z-40 px-2 py-0.5 rounded-md bg-slate-900/95 text-white text-[11px] font-mono font-bold shadow-lg whitespace-nowrap pointer-events-none"
            style={{ transform: `translateX(-50%) scale(var(--pe-inv, 1))`, transformOrigin: 'bottom center' }}
          >
            {rotating
              ? `${Math.round(liveTransform.rotation)}°`
              : resizing
                ? `${Math.round(liveTransform.w)}% × ${Math.round(liveTransform.h)}%`
                : `X ${Math.round(liveTransform.x)}% · Y ${Math.round(liveTransform.y)}%`}
          </div>
        )}

        {/* 8 ручек масштабирования — хитбоксы смещены наружу от текста, чтобы никогда не перехватывать двойной клик по заголовку */}
        {!locked && editingText !== b.id && ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => {
          const hitLeft = h.includes('w') ? -14 : h.includes('e') ? -2 : -10
          const hitTop = h.includes('n') ? -14 : h.includes('s') ? -2 : -10
          const hitW = (h === 'n' || h === 's') ? 20 : 16
          const hitH = (h === 'e' || h === 'w') ? 20 : 16
          const dotLeft = h.includes('w') ? 8.5 : h.includes('e') ? -3.5 : 4.5
          const dotTop = h.includes('n') ? 8.5 : h.includes('s') ? -3.5 : 4.5
          return (
            <div
              key={h}
              className="absolute z-20"
              style={{
                left: h.includes('w') ? 0 : h.includes('e') ? undefined : '50%',
                right: h.includes('e') ? 0 : undefined,
                top: h.includes('n') ? 0 : h.includes('s') ? undefined : '50%',
                bottom: h.includes('s') ? 0 : undefined,
                transform: (h === 'n' || h === 's') ? 'translateX(-50%)' : (h === 'e' || h === 'w') ? 'translateY(-50%)' : undefined,
                width: 0, height: 0,
              }}
            >
              <span
                data-resize-handle={h}
                onMouseDown={e => e.stopPropagation()}
                onPointerDown={e => handleResizeStart(e, b.id, h)}
                className="absolute block touch-none"
                style={{
                  left: hitLeft, top: hitTop, width: hitW, height: hitH,
                  cursor: h === 'nw' || h === 'se' ? 'nwse-resize' : h === 'ne' || h === 'sw' ? 'nesw-resize' : h === 'n' || h === 's' ? 'ns-resize' : 'ew-resize',
                }}
              >
                <span className="resize-dot pointer-events-none absolute block bg-white border-2 border-[#b7472a] rounded-full shadow" style={{ width: 11, height: 11, left: dotLeft, top: dotTop }} />
              </span>
            </div>
          )
        })}

        {/* Ручка вращения прямо на холсте (как в PowerPoint / Figma) */}
        {!locked && b.type !== 'table' && (
          <div
            data-pe-overlay
            className="absolute left-1/2 -bottom-8 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-auto"
            style={{ transform: `translateX(-50%) scale(var(--pe-inv, 1))`, transformOrigin: 'top center' }}
          >
            <div className="w-px h-3 bg-[#b7472a]" />
            <button
              type="button"
              onMouseDown={e => e.stopPropagation()}
              onPointerDown={e => handleRotateStart(e, b.id)}
              onDoubleClick={e => { e.stopPropagation(); pushHistory(); updateSelectedStyle({ rotation: 0 }) }}
              title="Потяните для поворота (Shift — шаг 15°, двойной клик — сброс 0°)"
              className="w-6 h-6 rounded-full bg-white border-2 border-[#b7472a] text-[#b7472a] hover:bg-[#b7472a] hover:text-white shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing touch-none transition-colors"
            >
              <RotateCw size={11} />
            </button>
          </div>
        )}
      </>
    )
  }

  const propsPanelNode = (
    <SlidePropsPanel
      cur={cur}
      curSelected={curSelected}
      selectedBlock={selectedBlock}
      activeCell={activeCell}
      runStyleOf={runStyleOf}
      restyleParas={restyleParas}
      updateSelected={updateSelected}
      updateSelectedStyle={updateSelectedStyle}
      updateSlide={updateSlide}
      applyBackgroundAll={applyBackgroundAll}
      applyTransitionAll={applyTransitionAll}
      centerBlock={centerBlock}
      alignBlock={alignBlock}
      bringForward={bringForward}
      sendBackward={sendBackward}
      duplicateBlock={duplicateBlock}
      deleteSelected={() => deleteBlock(selectedBlock)}
      onUploadReplaceImage={replaceSelectedImage}
      onPickBgImage={() => bgImageRef.current?.click()}
      onEditTableSize={act => editTableSize(act)}
      onUpdateTableProps={updateTableProps}
      onUpdateActiveCellStyle={updateActiveCellStyle}
      onOpenChartModal={() => selectedBlock && setChartModalBlockId(selectedBlock)}
    />
  )

  return (
    <div ref={fullscreenRef} className={`${isEditFullscreen ? 'fixed inset-0 z-50 bg-slate-200 dark:bg-slate-950 flex flex-col' : 'flex flex-col h-full w-full overflow-hidden bg-slate-100 dark:bg-slate-950'}`}>
      <h1 className="sr-only">Редактор презентаций</h1>

      {/* 1. ШАПКА POWERPOINT */}
      <div className="bg-[#b7472a] dark:bg-[#8f2d14] text-white px-2 sm:px-3 py-1.5 flex items-center gap-1.5 sm:gap-2 shrink-0 shadow-md z-20">
        <button
          type="button"
          onClick={() => nav(effectiveSubjSlug ? `/subjects/${effectiveSubjSlug}?tab=pres` : '/my-lessons?tab=pres')}
          className="px-2 sm:px-2.5 h-9 rounded-lg bg-black/20 hover:bg-black/35 text-white text-xs sm:text-sm font-bold shrink-0 flex items-center justify-center"
          title={t('back')}
        >
          <span>←</span><span className="hidden md:inline ml-1">{t('back')}</span>
        </button>
        <div className="hidden sm:flex w-8 h-8 rounded-lg bg-white text-[#b7472a] items-center justify-center font-black text-sm shrink-0 shadow">P</div>
        <input
          value={title}
          aria-label="Название презентации"
          data-testid="pe-title-input"
          onChange={e => { setTitle(e.target.value); setDirty(true) }}
          className="flex-1 min-w-[80px] px-2.5 h-9 rounded-lg bg-white/15 hover:bg-white/20 focus:bg-white focus:text-slate-900 text-white placeholder-white/70 font-bold text-xs sm:text-sm outline-none transition"
          title={title}
          placeholder={t('prog_title_ph')}
        />
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={undo} disabled={!history.length} title="Отменить (Ctrl+Z)" className="w-8 h-9 sm:w-9 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center shrink-0"><Undo2 size={15} /></button>
          <button type="button" onClick={redo} disabled={!redoStack.length} title="Вернуть (Ctrl+Y)" className="w-8 h-9 sm:w-9 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center shrink-0"><Redo2 size={15} /></button>
          <button
            type="button"
            onClick={() => setSlideshow(true)}
            title="Запустить слайд-шоу (F5)"
            className="px-2.5 sm:px-3 h-9 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white font-bold text-xs sm:text-sm flex items-center gap-1 shrink-0"
          >
            <Play size={14} className="fill-white" /> <span className="hidden sm:inline">{PUI.show}</span>
          </button>
          <button
            type="button"
            onClick={() => save()}
            disabled={saving}
            data-testid="pe-save-btn"
            className="px-3 sm:px-4 h-9 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-md shrink-0 whitespace-nowrap disabled:opacity-60"
          >
            <Save size={15} />
            <span>{saving ? '…' : t('save')}</span>
            {dirty && <span className="w-2 h-2 rounded-full bg-amber-300 ring-2 ring-slate-950/30 animate-pulse" />}
          </button>
        </div>
      </div>

      {/* 2. СТРОКА ДОКУМЕНТА */}
      <div className="px-2 sm:px-3 py-1.5 bg-white dark:bg-slate-900 border-b dark:border-slate-800 flex items-center gap-1.5 sm:gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <BookOpen size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
          <select
            value={subject || ''}
            onChange={e => {
              const val = e.target.value ? Number(e.target.value) : null
              setSubject(val)
              const found = subjects.find((s: any) => String(s.id) === String(val))
              setSubjSlug(found?.slug || '')
            }}
            className="px-2.5 py-1.5 rounded-lg border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold max-w-[165px]"
          >
            <option value="">{t('subj_no_subject')}</option>
            {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.icon} {s.name}</option>)}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setIsPublic(v => !v)}
          data-testid="pres-visibility"
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 ${isPublic
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
            : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
        >
          {isPublic ? '🌐' : '🔒'} {isPublic ? PUI.pub : PUI.priv}
        </button>
        <input ref={pptxInputRef} type="file" accept=".pptx,.ppt,.pdf" className="hidden" onChange={handlePptxImport} />
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
        <input ref={bgImageRef} type="file" accept="image/*" className="hidden" onChange={handleBgImage} />
        <button
          type="button"
          onClick={() => setShowTemplates(true)}
          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-indigo-100"
        >
          <LayoutTemplate size={13} /> Шаблоны
        </button>
        <button
          type="button"
          data-testid="pe-quick-bg-btn"
          onMouseDown={e => e.stopPropagation()}
          onClick={() => { setRibbonTab('design'); setOpenMenu(m => m === 'bg' ? null : 'bg') }}
          className="px-2.5 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-purple-100"
        >
          <Palette size={13} /> Фоны
        </button>
        <button
          type="button"
          onClick={() => pptxInputRef.current?.click()}
          disabled={importing}
          className="px-2.5 py-1.5 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-orange-100"
        >
          {importing ? 'Импорт…' : `⬆ ${PUI.imp} PPTX/PDF`}
        </button>
        <button
          type="button"
          onClick={() => setShowPreview(true)}
          className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          <Eye size={13} /> {PUI.prev}
        </button>
        <button
          type="button"
          onClick={exportSlidesPptx}
          disabled={exportingPptx}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50"
          title="Скачать настоящий файл PowerPoint (.pptx) со слайдами, таблицами, фигурами и диаграммами"
        >
          <Download size={13} /> {exportingPptx ? 'Экспорт…' : 'Скачать .pptx'}
        </button>
        <button
          type="button"
          data-testid="pe-export-html-btn"
          onClick={exportSlidesOfflineHtml}
          disabled={exportingHtml}
          className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-sky-100 dark:hover:bg-sky-900/50 disabled:opacity-50"
          title={PUI.htmlTitle}
        >
          <Download size={13} /> {exportingHtml ? PUI.htmlExporting : PUI.htmlBtn}
        </button>
        <button
          type="button"
          onClick={exportSlidesPdf}
          className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          <Printer size={13} /> PDF / Печать
        </button>
        <button
          type="button"
          onClick={toggleEditFullscreen}
          className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          <Maximize2 size={13} /> {isEditFullscreen ? PUI.exit : PUI.full}
        </button>
        <button
          type="button"
          onClick={handleCancel}
          className="ml-auto px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          {t('cancel')}
        </button>
      </div>

      {/* 3. ЛЕНТА ИНСТРУМЕНТОВ (RIBBON) */}
      <div className="bg-white dark:bg-slate-900 order-3 lg:order-2 border-t lg:border-t-0 border-b-0 lg:border-b dark:border-slate-800 shrink-0 relative z-20">
        <div className="flex items-center gap-1 px-2 py-1 border-b dark:border-slate-800 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(['home', 'insert', 'design', 'transitions', 'animations'] as const).map(rt => (
            <button
              key={rt}
              type="button"
              onClick={() => { setRibbonTab(rt); setOpenMenu(null) }}
              className={`px-3.5 py-1.5 shrink-0 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition ${ribbonTab === rt
                ? 'bg-[#b7472a] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
            >
              {rt === 'home' ? PUI.home : rt === 'insert' ? PUI.insert : rt === 'design' ? PUI.design : rt === 'transitions' ? PUI.trans : PUI.anim}
            </button>
          ))}

          <div className="ml-auto hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0 pr-1">
            <button type="button" onClick={() => setZoom(z => Math.max(50, z - 10))} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><ZoomOut size={14} /></button>
            <input type="range" min={50} max={150} value={zoom} onChange={e => setZoom(parseInt(e.target.value))} className="w-20 accent-[#b7472a]" />
            <button type="button" onClick={() => setZoom(z => Math.min(150, z + 10))} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><ZoomIn size={14} /></button>
            <button type="button" onClick={() => { setZoom(100); recalcFit() }} title="По размеру окна" className="font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200">{zoom}%</button>
          </div>
        </div>

        <div className="px-2 sm:px-2.5 py-1.5 lg:py-2 flex flex-nowrap lg:flex-wrap items-center gap-1.5 lg:gap-2 overflow-x-auto lg:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-h-[48px] lg:min-h-[54px] dark:text-slate-100">
          {ribbonTab === 'home' && (
            <>
              <div className="relative flex items-center gap-0.5 pr-2.5 border-r dark:border-slate-700 shrink-0">
                <button type="button" onClick={() => addSlide('content')} className="px-2.5 h-9 rounded-l-lg bg-[#b7472a]/10 dark:bg-[#b7472a]/25 text-[#b7472a] dark:text-orange-300 border border-[#b7472a]/30 font-bold text-xs flex items-center gap-1 hover:bg-[#b7472a]/20 whitespace-nowrap">
                  <Plus size={14} /> Слайд
                </button>
                <button
                  type="button"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => setOpenMenu(m => m === 'layout' ? null : 'layout')}
                  title="Выбрать макет нового слайда"
                  className="px-1.5 h-9 rounded-r-lg bg-[#b7472a]/10 dark:bg-[#b7472a]/25 text-[#b7472a] dark:text-orange-300 border border-l-0 border-[#b7472a]/30 hover:bg-[#b7472a]/20 flex items-center"
                >
                  <ChevronDown size={13} />
                </button>
                <button type="button" onClick={duplicateSlide} title="Дублировать слайд" className="ml-1 h-9 w-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0"><Copy size={14} /></button>
                {openMenu === 'layout' && <SlideLayoutPopover onSelect={addSlide} onClose={() => setOpenMenu(null)} />}
              </div>

              <div className="flex items-center gap-1 pr-2.5 border-r dark:border-slate-700 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedBlock && curSelected?.type === 'text') startEditingText(selectedBlock)
                    else if (selectedBlock && curSelected?.type === 'shape') setEditingShape(selectedBlock)
                  }}
                  disabled={!selectedBlock || (curSelected?.type !== 'text' && curSelected?.type !== 'shape')}
                  title="Редактировать текст"
                  className={`h-9 w-9 rounded-lg border dark:border-slate-700 flex items-center justify-center disabled:opacity-35 ${editingText || editingShape ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                ><Pencil size={14} /></button>
                <select value={curSelected?.style?.fontFamily || runStyleOf(curSelected).fontFamily || 'Inter'} onChange={e => selectedBlock && updateSelectedStyle({ fontFamily: e.target.value })} className="px-2 h-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white text-xs w-[108px] shrink-0">
                  {FONTS.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
                <select value={curSelected?.style?.fontSize || runStyleOf(curSelected).fontSize || 18} onChange={e => selectedBlock && updateSelectedStyle({ fontSize: parseInt(e.target.value) })} className="px-1.5 h-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white text-xs shrink-0">
                  {[10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 44, 54, 64, 72].map(s => <option key={s} value={s}>{s}pt</option>)}
                </select>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ bold: !curSelected?.style?.bold })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.bold ? 'bg-slate-900 dark:bg-indigo-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Bold size={15} /></button>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ italic: !curSelected?.style?.italic })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.italic ? 'bg-slate-900 dark:bg-indigo-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Italic size={15} /></button>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ underline: !curSelected?.style?.underline })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.underline ? 'bg-slate-900 dark:bg-indigo-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Underline size={15} /></button>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ highlight: !curSelected?.style?.highlight })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.highlight ? 'bg-amber-400 text-slate-950' : 'hover:bg-amber-100 dark:hover:bg-slate-800'}`}><Highlighter size={15} /></button>
                <input type="color" value={curSelected?.style?.color || '#1e293b'} onChange={e => selectedBlock && updateSelectedStyle({ color: e.target.value })} className="w-8 h-9 rounded-lg border dark:border-slate-700 shrink-0 cursor-pointer bg-transparent" title="Цвет текста" />
              </div>

              <div className="flex items-center gap-1 pr-2.5 border-r dark:border-slate-700 shrink-0">
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ align: 'left' })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.align === 'left' ? 'bg-slate-200 dark:bg-slate-700' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><AlignLeft size={15} /></button>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ align: 'center' })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.align === 'center' ? 'bg-slate-200 dark:bg-slate-700' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><AlignCenter size={15} /></button>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ align: 'right' })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.align === 'right' ? 'bg-slate-200 dark:bg-slate-700' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><AlignRight size={15} /></button>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ bullet: !curSelected?.style?.bullet, numbered: false })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.bullet ? 'bg-indigo-200 dark:bg-indigo-800' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><List size={15} /></button>
                <button type="button" onClick={() => selectedBlock && updateSelectedStyle({ numbered: !curSelected?.style?.numbered, bullet: false })} className={`h-9 w-9 rounded-lg flex items-center justify-center ${curSelected?.style?.numbered ? 'bg-indigo-200 dark:bg-indigo-800' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><ListOrdered size={15} /></button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => addBlock('text')} title="Добавить текст" className="px-2.5 h-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1"><Type size={13} /> Текст</button>
                <button type="button" onClick={() => { setRibbonTab('insert'); setOpenMenu('shapes') }} title="Вставить фигуру" className="px-2.5 h-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1"><Shapes size={13} /> Фигуры</button>
                <button type="button" onClick={duplicateBlock} disabled={!selectedBlock} title="Дублировать (Ctrl+D)" className="h-9 w-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center disabled:opacity-35"><Copy size={14} /></button>
                <button type="button" onClick={bringForward} disabled={!selectedBlock} title="На передний план" className="h-9 w-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center disabled:opacity-35"><BringToFront size={14} /></button>
                <button type="button" onClick={sendBackward} disabled={!selectedBlock} title="На задний план" className="h-9 w-9 rounded-lg border dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center disabled:opacity-35"><SendToBack size={14} /></button>
              </div>
            </>
          )}

          {ribbonTab === 'insert' && (
            <div className="flex gap-1.5 lg:gap-2 flex-nowrap lg:flex-wrap items-center shrink-0">
              <div className="relative flex shrink-0">
                <button type="button" onClick={() => addBlock('text')} className="px-3 h-9 rounded-l-lg bg-[#b7472a] hover:bg-[#9c3a20] text-white font-bold flex items-center gap-1.5 text-xs whitespace-nowrap">
                  <Type size={14} /> Текст
                </button>
                <button
                  type="button"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => setOpenMenu(m => m === 'text' ? null : 'text')}
                  className="px-1.5 h-9 rounded-r-lg bg-[#9c3a20] hover:bg-[#822f19] text-white border-l border-white/20 flex items-center"
                  title="Стили текстовых блоков"
                >
                  <ChevronDown size={13} />
                </button>
                {openMenu === 'text' && (
                  <TextPresetPopover
                    onSelect={(p: typeof TEXT_PRESETS[number]) => addBlock('text', { content: p.content, style: p.style })}
                    onClose={() => setOpenMenu(null)}
                  />
                )}
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => setOpenMenu(m => m === 'shapes' ? null : 'shapes')}
                  className={`px-3 h-9 rounded-lg border font-bold flex items-center gap-1.5 text-xs whitespace-nowrap transition ${openMenu === 'shapes'
                    ? 'bg-[#b7472a] text-white border-[#b7472a]'
                    : 'bg-white dark:bg-slate-800 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                >
                  <Shapes size={14} /> Фигуры <ChevronDown size={13} />
                </button>
                {openMenu === 'shapes' && (
                  <ShapePickerPopover
                    onSelect={sh => addBlock('shape', { shape: sh })}
                    onClose={() => setOpenMenu(null)}
                  />
                )}
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => setOpenMenu(m => m === 'table' ? null : 'table')}
                  className={`px-3 h-9 rounded-lg border font-bold flex items-center gap-1.5 text-xs whitespace-nowrap transition ${openMenu === 'table'
                    ? 'bg-[#b7472a] text-white border-[#b7472a]'
                    : 'bg-white dark:bg-slate-800 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                >
                  <Table size={14} /> Таблица <ChevronDown size={13} />
                </button>
                {openMenu === 'table' && (
                  <TableSizePickerPopover
                    onSelect={(rows, cols, theme) => addBlock('table', { rows, cols, theme })}
                    onClose={() => setOpenMenu(null)}
                  />
                )}
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => setOpenMenu(m => m === 'chart' ? null : 'chart')}
                  className={`px-3 h-9 rounded-lg border font-bold flex items-center gap-1.5 text-xs whitespace-nowrap transition ${openMenu === 'chart'
                    ? 'bg-[#b7472a] text-white border-[#b7472a]'
                    : 'bg-white dark:bg-slate-800 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                >
                  <BarChart3 size={14} /> Диаграмма <ChevronDown size={13} />
                </button>
                {openMenu === 'chart' && (
                  <ChartPickerPopover
                    onSelect={kind => addBlock('chart', { chartType: kind })}
                    onClose={() => setOpenMenu(null)}
                  />
                )}
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  data-testid="pe-add-sticker"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => setOpenMenu(m => m === 'icons' ? null : 'icons')}
                  className={`px-3 h-9 rounded-lg border font-bold flex items-center gap-1.5 text-xs whitespace-nowrap transition ${openMenu === 'icons'
                    ? 'bg-[#b7472a] text-white border-[#b7472a]'
                    : 'bg-white dark:bg-slate-800 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                >
                  <Smile size={14} /> Стикеры <ChevronDown size={13} />
                </button>
                {openMenu === 'icons' && (
                  <IconStickerPopover
                    onSelect={icon => addBlock('icon', { icon })}
                    onClose={() => setOpenMenu(null)}
                  />
                )}
              </div>

              <button type="button" onClick={() => fileInputRef.current?.click()} className="px-3 h-9 rounded-lg bg-white dark:bg-slate-800 border dark:border-slate-700 font-bold flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-slate-50 dark:hover:bg-slate-700">
                <ImgIcon size={14} /> Картинка
              </button>

              <button type="button" onClick={addVideo} className="px-3 h-9 rounded-lg bg-white dark:bg-slate-800 border dark:border-slate-700 font-bold flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-slate-50 dark:hover:bg-slate-700">
                <Video size={14} /> Видео
              </button>

              <button
                type="button"
                onClick={() => addBlock('shape', { shape: 'callout' })}
                className="px-3 h-9 rounded-lg bg-white dark:bg-slate-800 border dark:border-slate-700 font-bold flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <MessageSquare size={14} /> Выноска
              </button>
            </div>
          )}

          {ribbonTab === 'design' && (
            <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 lg:gap-2 shrink-0">
              <div className="relative shrink-0">
                <button
                  type="button"
                  data-testid="pe-open-bg-gallery"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => setOpenMenu(m => m === 'bg' ? null : 'bg')}
                  className={`px-3 h-9 rounded-lg font-bold flex items-center gap-1.5 text-xs whitespace-nowrap shadow-xs transition ${openMenu === 'bg'
                    ? 'bg-purple-700 text-white'
                    : 'bg-purple-600 hover:bg-purple-700 text-white'
                    }`}
                >
                  <Palette size={14} /> Фоны и градиенты <ChevronDown size={13} />
                </button>
                {openMenu === 'bg' && (
                  <BackgroundPickerPopover
                    curBg={cur.background}
                    onApply={patch => { pushHistory(); updateSlide(patch) }}
                    onPickPhoto={() => bgImageRef.current?.click()}
                    onApplyAll={applyBackgroundAll}
                    onClose={() => setOpenMenu(null)}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowTemplates(true)}
                className="px-3 h-9 rounded-lg bg-[#b7472a] hover:bg-[#9c3a20] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
              >
                <LayoutTemplate size={14} /> Шаблоны
              </button>
              <div className="w-px h-6 bg-slate-300 dark:bg-slate-700 shrink-0" />
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">Темы:</span>
              {PPT_THEMES.map(th => (
                <button
                  key={th.id}
                  type="button"
                  data-testid={`pe-theme-${th.id}`}
                  onClick={() => applyTheme(th, false)}
                  onDoubleClick={() => applyTheme(th, true)}
                  title={`Тема «${th.name}» (клик — на слайд, двойной клик — на все слайды)`}
                  className="px-2.5 h-9 rounded-lg border-2 border-white/60 dark:border-slate-600 shadow-xs text-[11px] font-extrabold whitespace-nowrap shrink-0 transition hover:scale-105"
                  style={{ background: th.grad || th.bg, color: th.titleColor }}
                >
                  {th.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const matched = PPT_THEMES.find(th => th.bg === cur.background && (!th.grad || th.grad === cur.gradient))
                  if (matched && !cur.bgImage) applyTheme(matched, true)
                  else applyBackgroundAll()
                }}
                className="px-2.5 h-9 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 size={13} /> Ко всем слайдам
              </button>
              <div className="w-px h-6 bg-slate-300 dark:bg-slate-700 shrink-0" />
              <button type="button" onClick={() => bgImageRef.current?.click()} className="px-2.5 h-9 rounded-lg bg-white dark:bg-slate-800 border dark:border-slate-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0">
                <ImgIcon size={13} /> Фон-фото
              </button>
              <input
                type="color"
                data-testid="pe-bg-color-input"
                value={cur.background?.startsWith('#') ? cur.background : '#ffffff'}
                onChange={e => updateSlide({ background: e.target.value, backgroundType: 'solid', gradient: '', bgImage: '' })}
                className="w-9 h-9 rounded-lg border dark:border-slate-700 cursor-pointer shrink-0"
                title="Цвет фона"
              />
              <button
                type="button"
                onClick={() => setShowSlideNumbers(v => !v)}
                className={`px-2.5 h-9 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 ${showSlideNumbers ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-slate-800 dark:border-slate-700'}`}
                title="Показывать номера слайдов"
              >
                № {showSlideNumbers ? 'Вкл' : 'Выкл'}
              </button>
            </div>
          )}

          {ribbonTab === 'transitions' && (
            <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 shrink-0">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">Переход:</span>
              {TRANSITIONS.map(tr => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => { updateSlide({ transition: tr }); setTransitionReplay(k => k + 1) }}
                  className={`px-3 h-9 rounded-lg border text-xs font-bold capitalize whitespace-nowrap shrink-0 ${cur.transition === tr ? 'bg-[#b7472a] text-white border-[#b7472a]' : 'bg-white dark:bg-slate-800 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                >
                  {tr}
                </button>
              ))}
              <button type="button" onClick={() => setTransitionReplay(k => k + 1)} className="px-3 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0">
                <Play size={12} className="fill-white" /> Тест
              </button>
              <button type="button" onClick={() => applyTransitionAll(cur.transition || 'fade')} className="px-3 h-9 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0">
                <CheckCircle2 size={13} /> Ко всем слайдам
              </button>
            </div>
          )}

          {ribbonTab === 'animations' && (
            <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 shrink-0">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0"><Sparkles size={13} /> Анимация:</span>
              {ANIMATIONS.map(a => (
                <button
                  key={a}
                  type="button"
                  onClick={() => {
                    if (!selectedBlock) { toast('Сначала выдели блок на слайде', 'info'); return }
                    updateSelected({ animation: a })
                    setAnimReplay(k => k + 1)
                  }}
                  className={`px-3 h-9 rounded-lg border text-xs font-bold capitalize whitespace-nowrap shrink-0 ${curSelected?.animation === a ? 'bg-[#b7472a] text-white border-[#b7472a]' : 'bg-white dark:bg-slate-800 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                >
                  {a}
                </button>
              ))}
              <button
                type="button"
                onClick={() => selectedBlock ? setAnimReplay(k => k + 1) : toast('Сначала выдели блок на слайде', 'info')}
                className="px-3 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Play size={12} className="fill-white" /> Тест
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. РАБОЧАЯ ОБЛАСТЬ */}
      <div className="flex-1 order-2 lg:order-3 flex flex-col-reverse lg:flex-row min-h-0 bg-slate-200 dark:bg-slate-950">
        {/* Левая панель слайдов (на мобилке компактная горизонтальная кинолента) */}
        <div className="lg:w-[220px] bg-slate-50 dark:bg-slate-900 border-r dark:border-slate-800 border-t lg:border-t-0 p-1.5 lg:p-2 flex flex-col gap-1.5 lg:gap-2 overflow-auto max-h-[108px] lg:max-h-none shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] lg:text-[11px] font-extrabold tracking-widest text-slate-500 dark:text-slate-400">СЛАЙДЫ ({slides.length})</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => moveSlide(-1)} disabled={active === 0} title="Выше" className="p-1 rounded bg-white dark:bg-slate-800 border dark:border-slate-700 dark:text-slate-200 disabled:opacity-35"><ArrowUp size={12} /></button>
              <button type="button" onClick={() => moveSlide(1)} disabled={active >= slides.length - 1} title="Ниже" className="p-1 rounded bg-white dark:bg-slate-800 border dark:border-slate-700 dark:text-slate-200 disabled:opacity-35"><ArrowDown size={12} /></button>
              <button type="button" onClick={duplicateSlide} title="Дублировать слайд" className="lg:hidden p-1 rounded bg-white dark:bg-slate-800 border dark:border-slate-700 dark:text-slate-200"><Copy size={12} /></button>
              <button type="button" onClick={() => addSlide('content')} className="p-1 rounded bg-[#b7472a] text-white" title="Новый слайд"><Plus size={13} /></button>
            </div>
          </div>

          <div ref={slideListRef} className="flex gap-1.5 lg:gap-2 overflow-x-auto lg:grid [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {slides.map((s, i) => (
              <SlideThumbItem
                key={i}
                slide={s}
                index={i}
                isActive={i === active}
                canDelete={slides.length > 1}
                onSelect={selectSlide}
                onDelete={deleteSlideAt}
              />
            ))}
          </div>

          <div className="relative hidden lg:flex gap-1 mt-auto pt-1">
            <button onClick={() => addSlide('content')} className="flex-1 py-2 rounded-l-xl bg-[#b7472a] hover:bg-[#9c3a20] text-white font-bold flex items-center justify-center gap-1 text-xs">
              <Plus size={14} /> Новый слайд
            </button>
            <button
              type="button"
              onMouseDown={e => e.stopPropagation()}
              onClick={() => setOpenMenu(m => m === 'layout' ? null : 'layout')}
              className="px-2 py-2 rounded-r-xl bg-[#9c3a20] hover:bg-[#822f19] text-white border-l border-white/20 flex items-center"
              title="Выбрать макет слайда"
            >
              <ChevronDown size={13} />
            </button>
            <button onClick={duplicateSlide} title="Дублировать слайд" className="px-2.5 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"><Copy size={14} /></button>
            <button onClick={deleteSlide} disabled={slides.length <= 1} title="Удалить слайд" className="px-2.5 py-2 rounded-xl border dark:border-slate-700 bg-white dark:bg-slate-800 text-red-600 dark:text-red-400 disabled:opacity-40"><Trash2 size={14} /></button>
          </div>
        </div>

        {/* Центральный холст */}
        <div
          ref={stageRef}
          className="flex-1 p-2 sm:p-4 lg:p-6 flex flex-col items-center overflow-auto bg-slate-200 dark:bg-slate-950"
          onMouseDown={() => { setSelectedBlock(null); setActiveCell(null); setEditingText(null); setEditingShape(null) }}
        >
          <div className="hidden sm:flex items-center gap-2 mb-3 text-xs text-slate-600 dark:text-slate-300" onMouseDown={e => e.stopPropagation()}>
            <Layers size={14} /> Слайд {active + 1} из {slides.length} · {cur.layout || 'slide'} · {cur.transition || 'нет'}
            <button onClick={() => setZoom(z => Math.max(50, z - 10))} className="p-1 rounded bg-white dark:bg-slate-800 border dark:border-slate-700"><ZoomOut size={12} /></button>
            <button onClick={() => { setZoom(100); recalcFit() }} className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border dark:border-slate-700 font-mono font-bold" title="Сбросить масштаб 100%">{zoom}%</button>
            <button onClick={() => setZoom(z => Math.min(150, z + 10))} className="p-1 rounded bg-white dark:bg-slate-800 border dark:border-slate-700"><ZoomIn size={12} /></button>
            <button onClick={() => setShowGrid(v => !v)} className={`ml-1 px-2 py-1 rounded border text-xs font-semibold ${showGrid ? 'bg-[#b7472a] text-white border-[#b7472a]' : 'bg-white dark:bg-slate-800 dark:border-slate-700'}`}>
              ⊞ Сетка {showGrid ? 'вкл' : 'выкл'}
            </button>
          </div>

          {isAbsolute ? (
            <div
              ref={canvasWrapRef}
              className="w-full max-w-[960px] shrink-0 flex justify-center"
              style={{ height: Math.round(baseSlideH * canvasScale) + 28 }}
            >
              <div
                style={{
                  width: Math.round(baseSlideW * canvasScale),
                  height: Math.round(baseSlideH * canvasScale),
                  position: 'relative',
                }}
              >
                <div
                  key={`stage-${active}-${transitionReplay}`}
                  data-testid="pe-slide-canvas"
                  className={`rounded-lg shadow-2xl border border-slate-300/80 dark:border-slate-700 relative flex flex-col pe-canvas ${transitionReplay > 0 ? getTransitionClass(cur.transition || 'нет') : ''}`}
                  style={{
                    ...getSlideBgStyle(cur),
                    width: baseSlideW,
                    height: baseSlideH,
                    transform: `scale(${canvasScale})`,
                    transformOrigin: 'top left',
                    ['--pe-inv' as any]: 1 / canvasScale,
                  }}
                >
                  <div ref={canvasRef} className="flex-1 relative">
                    {showGrid && (
                      <div
                        className="absolute inset-0 pointer-events-none opacity-[0.18]"
                        style={{ backgroundImage: 'radial-gradient(circle, #64748b 1.2px, transparent 1.2px)', backgroundSize: '24px 24px' }}
                      />
                    )}

                    {guides.v != null && (
                      <div className="absolute top-0 bottom-0 pointer-events-none z-40 border-l-2 border-dashed border-[#d24726]" style={{ left: `${guides.v}%` }} />
                    )}
                    {guides.h != null && (
                      <div className="absolute left-0 right-0 pointer-events-none z-40 border-t-2 border-dashed border-[#d24726]" style={{ top: `${guides.h}%` }} />
                    )}

                    {(() => {
                      const hasShape = cur.content.blocks.some((x: any) => x.type === 'shape')
                      const isCardBg = (cur.background || '').toUpperCase() === '#F8F9FA'
                      return cur.content.blocks.map((b: any) => {
                        const s = b.style || {}
                        const lt = liveTransform?.id === b.id ? liveTransform : null
                        const bx = lt ? lt.x : s.x
                        const by = lt ? lt.y : s.y
                        const bw = lt ? lt.w : s.w
                        const bh = lt ? lt.h : s.h
                        const brot = lt ? lt.rotation : (s.rotation || 0)
                        const isSelected = selectedBlock === b.id
                        const needCard = !hasShape && isCardBg && !s.background && (s.fontSize || 16) < 24 && (cur.content.blocks.length || 0) > 12 && (s.w || 0) < 60
                        const common: React.CSSProperties = {
                          position: 'absolute',
                          left: bx != null ? `${bx}%` : '0%',
                          top: by != null ? `${by}%` : '0%',
                          width: bw != null ? `${bw}%` : '90%',
                          height: bh != null ? `${bh}%` : 'auto',
                          transform: brot ? `rotate(${brot}deg)` : undefined,
                          zIndex: isSelected ? Math.max(s.z || 1, 20) : (s.z || 0),
                          opacity: s.opacity ?? 1,
                          overflow: 'visible',
                          touchAction: 'none',
                          willChange: lt ? 'left, top, width, height, transform' : undefined,
                        }
                        const openBlockMenu = (e: React.MouseEvent) => {
                          e.preventDefault()
                          e.stopPropagation()
                          setSelectedBlock(b.id)
                          const mx = Math.min(e.clientX, window.innerWidth - 220)
                          const my = Math.min(e.clientY, window.innerHeight - 320)
                          setCtxMenu({ x: Math.max(8, mx), y: Math.max(8, my), blockId: b.id })
                        }
                        const animCls = getAnimationClass(b.animation || 'нет')
                        const selCls = isSelected
                          ? 'ring-2 ring-[#d24726] ring-offset-1 ring-offset-transparent'
                          : 'hover:ring-1 hover:ring-blue-400/70'

                        if (b.type === 'text') {
                          const edParas = (b.paragraphs && b.paragraphs.length) || 1
                          const isEdit = editingText === b.id
                          return (
                            <FitBox
                              key={`${b.id}-${isSelected ? animReplay : 0}`}
                              onMouseDown={(e: any) => e.stopPropagation()}
                              onPointerDown={(e: any) => { e.stopPropagation(); if (isEdit) return; handleDragStart(e, b.id) }}
                              onDoubleClick={(e: any) => { e.stopPropagation(); startEditingText(b.id) }}
                              onContextMenu={openBlockMenu}
                              boxStyle={{
                                ...common,
                                height: bh != null ? `${bh}%` : 'auto',
                                display: 'block',
                                padding: needCard ? '8px 10px' : s.background ? '6px 8px' : '2px 7px',
                                background: needCard ? '#ffffff' : s.background && !['#FFE66D', '#FF8C69', '#FFE600'].includes(s.background) ? s.background : 'transparent',
                                borderRadius: needCard ? '8px' : s.borderRadius ? `${s.borderRadius}px` : (s.background ? '6px' : 0),
                                boxShadow: needCard ? '0 2px 10px rgba(0,0,0,0.06)' : s.shadow ? '0 6px 18px rgba(15,23,42,0.12)' : undefined,
                                border: needCard ? '1px solid #f1f5f9' : (s.stroke ? `${s.strokeWidth || 1}px ${s.dash || 'solid'} ${s.stroke}` : undefined),
                                cursor: isEdit ? 'text' : (s.locked ? 'default' : 'move'),
                              }}
                              innerStyle={anchoredInner(s)}
                              hasH={bh != null}
                              paras={edParas}
                              fit={false}
                              className={`group rounded-md ${selCls} ${animCls}`}
                              overlay={renderBlockOverlay(b, isSelected)}
                            >
                              {isEdit ? (
                                <textarea
                                  key={'e' + b.id}
                                  data-editing="1"
                                  data-testid="pe-text-editor"
                                  value={blockOrigText(b)}
                                  onChange={e => updateTextLive(b.id, e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); setEditingText(null) } }}
                                  onDoubleClick={e => e.stopPropagation()}
                                  onMouseDown={e => e.stopPropagation()}
                                  onPointerDown={e => e.stopPropagation()}
                                  rows={Math.max(2, blockOrigText(b).split('\n').length)}
                                  style={{ ...(editInline(b, s) as any), resize: 'none' }}
                                  className="w-full min-h-[1.4em] bg-white/10 ring-2 ring-indigo-500/80 rounded px-1 focus:outline-none overflow-y-auto cursor-text"
                                />
                              ) : (
                                <div
                                  key={'v' + b.id}
                                  data-testid={`pe-text-block-${b.id}`}
                                  onDoubleClick={(e: any) => { e.stopPropagation(); startEditingText(b.id) }}
                                  className="w-full cursor-move"
                                >
                                  {b.paragraphs ? b.paragraphs.map((p: any, pi: number) => (
                                    <div key={pi} style={{ textAlign: p.align || s.align || 'left', marginBottom: '0.2em', paddingLeft: p.level ? '1em' : 0, position: 'relative', fontSize: s.fontSize || 16, fontFamily: fontStack(s.fontFamily), lineHeight: p.lineHeight || textLineHeight(s), color: s.color || '#1e293b' }}>
                                      {(p.level || s.bullet) && <span style={{ position: 'absolute', left: 0, color: '#e11d48' }}>•</span>}
                                      {p.runs ? p.runs.map((r: any, ri: number) => (
                                        <span key={ri} style={{ fontSize: r.style?.fontSize, fontFamily: fontStack(r.style?.fontFamily), fontWeight: r.style?.bold ? 700 : undefined, fontStyle: r.style?.italic ? 'italic' : undefined, textDecoration: r.style?.underline ? 'underline' : undefined, color: r.style?.color, background: r.style?.highlight ? '#fef08a' : undefined }}>{r.text}</span>
                                      )) : p.text}
                                    </div>
                                  )) : (
                                    <div style={{ fontSize: s.fontSize || 18, fontFamily: fontStack(s.fontFamily), lineHeight: textLineHeight(s), fontWeight: s.bold ? 700 : 400, fontStyle: s.italic ? 'italic' : 'normal', textDecoration: s.underline ? 'underline' : 'none', color: s.color || '#1e293b', textAlign: s.align || 'left', whiteSpace: 'pre-wrap' }}>
                                      {s.bullet
                                        ? String(b.content || '').split('\n').map((ln, idx) => <div key={idx}>• {ln}</div>)
                                        : s.numbered
                                          ? String(b.content || '').split('\n').map((ln, idx) => <div key={idx}>{idx + 1}. {ln}</div>)
                                          : b.content}
                                    </div>
                                  )}
                                </div>
                              )}
                            </FitBox>
                          )
                        }

                        if (b.type === 'image') {
                          return (
                            <div
                              key={b.id}
                              onMouseDown={e => e.stopPropagation()}
                              onPointerDown={e => { e.stopPropagation(); handleDragStart(e, b.id) }}
                              onContextMenu={openBlockMenu}
                              style={{ ...common, cursor: s.locked ? 'default' : 'move' }}
                              className={`group rounded-lg ${selCls} ${animCls}`}
                            >
                              <div className="w-full h-full overflow-hidden" style={{ borderRadius: s.borderRadius ? `${s.borderRadius}px` : undefined, boxShadow: s.shadow ? '0 8px 24px rgba(15,23,42,0.18)' : undefined }}>
                                {b.unrenderable ? (
                                  <div className="w-full h-full flex items-center justify-center bg-slate-100 border border-dashed border-slate-300 text-slate-500 text-xs p-2 text-center">Картинка недоступна</div>
                                ) : (
                                  <img onError={imgMissing} src={resolveSrc(b.src)} style={{ width: '100%', height: '100%', objectFit: s.objectFit || 'contain', pointerEvents: 'none' }} alt="" />
                                )}
                              </div>
                              {renderBlockOverlay(b, isSelected)}
                            </div>
                          )
                        }

                        if (b.type === 'shape') {
                          const isEditingThisShape = editingShape === b.id
                          return (
                            <div
                              key={b.id}
                              onMouseDown={e => e.stopPropagation()}
                              onPointerDown={e => { e.stopPropagation(); if (isEditingThisShape) return; handleDragStart(e, b.id) }}
                              onContextMenu={openBlockMenu}
                              style={{ ...common, cursor: s.locked ? 'default' : 'move' }}
                              className={`group ${selCls} ${animCls}`}
                            >
                              <SlideShape
                                block={b}
                                gid={`ed-sh-${b.id}`}
                                editable
                                editing={isEditingThisShape}
                                onStartEdit={() => { setSelectedBlock(b.id); setEditingShape(b.id) }}
                                onStopEdit={() => setEditingShape(null)}
                                onCommitText={val => { pushHistory(); updateSelected({ content: val }) }}
                              />
                              {renderBlockOverlay(b, isSelected)}
                            </div>
                          )
                        }

                        if (b.type === 'table') {
                          return (
                            <div
                              key={b.id}
                              onMouseDown={e => e.stopPropagation()}
                              onPointerDown={e => {
                                e.stopPropagation()
                                if (!isSelected) { handleDragStart(e, b.id); setActiveCell({ r: 0, c: 0 }) }
                              }}
                              onContextMenu={openBlockMenu}
                              style={{ ...common, cursor: isSelected ? 'default' : 'move' }}
                              className={`group rounded-lg ${selCls} ${animCls}`}
                            >
                              <SlideTable
                                block={b}
                                editable
                                selected={isSelected}
                                activeCell={isSelected ? activeCell : null}
                                onSelectCell={(r, c) => { setSelectedBlock(b.id); setActiveCell({ r, c }) }}
                                onUpdateCell={(r, c, txt) => updateTableCell(b.id, r, c, txt)}
                                onResizeColumns={widths => updateTableColWidths(b.id, widths)}
                              />
                              {renderBlockOverlay(b, isSelected)}
                            </div>
                          )
                        }

                        if (b.type === 'chart') {
                          return (
                            <div
                              key={b.id}
                              onMouseDown={e => e.stopPropagation()}
                              onPointerDown={e => { e.stopPropagation(); handleDragStart(e, b.id) }}
                              onDoubleClick={e => { e.stopPropagation(); setSelectedBlock(b.id); setChartModalBlockId(b.id) }}
                              onContextMenu={openBlockMenu}
                              title="Двойной клик — изменить данные диаграммы"
                              style={{ ...common, cursor: s.locked ? 'default' : 'move' }}
                              className={`group rounded-xl ${selCls} ${animCls}`}
                            >
                              <SlideChart block={b} gid={`ed-ch-${b.id}`} />
                              {renderBlockOverlay(b, isSelected)}
                            </div>
                          )
                        }

                        if (b.type === 'video') {
                          return (
                            <div
                              key={b.id}
                              onMouseDown={e => e.stopPropagation()}
                              onPointerDown={e => { e.stopPropagation(); handleDragStart(e, b.id) }}
                              onContextMenu={openBlockMenu}
                              style={{ ...common, cursor: 'move' }}
                              className={`group rounded-lg ${selCls} bg-black`}
                            >
                              <iframe src={videoEmbedUrl(b.content || '')} title="video" className="w-full h-full pointer-events-none rounded-lg" allowFullScreen sandbox="allow-scripts allow-presentation allow-popups" />
                              {renderBlockOverlay(b, isSelected)}
                            </div>
                          )
                        }

                        return (
                          <div
                            key={b.id}
                            onMouseDown={e => e.stopPropagation()}
                            onPointerDown={e => { e.stopPropagation(); handleDragStart(e, b.id) }}
                            onContextMenu={openBlockMenu}
                            style={{ ...common, cursor: 'move', fontSize: s.fontSize || 36, textAlign: 'center' }}
                            className={`group ${selCls}`}
                          >
                            {b.content || ''}
                            {renderBlockOverlay(b, isSelected)}
                          </div>
                        )
                      })
                    })()}

                    {cur.content.blocks.length === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center text-slate-400 border-2 border-dashed m-4 rounded-xl pointer-events-none">
                        Пустой слайд — добавьте текст, фигуру, таблицу или диаграмму из вкладки «Вставка»
                      </div>
                    )}
                    {showSlideNumbers && (
                      <div className="absolute bottom-2.5 right-3.5 px-2 py-0.5 rounded-md bg-black/25 text-white text-xs font-mono font-bold pointer-events-none select-none">
                        {active + 1} / {slides.length}
                      </div>
                    )}
                  </div>

                  <div
                    className="h-7 bg-slate-50 border-t hidden sm:flex items-center justify-between px-3 text-[11px] text-slate-500 shrink-0 rounded-b-lg"
                    onMouseDown={e => e.stopPropagation()}
                  >
                    <span className="flex items-center gap-2">
                      <FileImage size={12} /> Заметки:
                      <input
                        value={cur.notes || ''}
                        onChange={e => updateSlide({ notes: e.target.value })}
                        placeholder="Подсказки докладчику…"
                        className="bg-transparent border-none focus:outline-none w-44 md:w-[320px] max-w-full"
                      />
                    </span>
                    <span className="flex items-center gap-1">
                      <Palette size={12} /> Фон:
                      <input
                        type="color"
                        value={cur.background?.startsWith('#') ? cur.background : '#ffffff'}
                        onChange={e => updateSlide({ background: e.target.value, backgroundType: 'solid', gradient: '', bgImage: '' })}
                        className="w-5 h-5 rounded border ml-1 align-middle cursor-pointer"
                      />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-[960px] aspect-video shrink-0 bg-white rounded-lg shadow-xl border flex flex-col overflow-hidden p-8 gap-3" style={getSlideBgStyle(cur)} onMouseDown={e => e.stopPropagation()}>
              {cur.content.blocks.map((b: any) => (
                <div key={b.id} onClick={() => setSelectedBlock(b.id)} className={`p-2 rounded-lg border-2 cursor-pointer ${selectedBlock === b.id ? 'border-[#d24726]' : 'border-transparent hover:border-slate-200'}`}>
                  {b.type === 'text' && <div style={{ fontSize: b.style?.fontSize || 20, color: b.style?.color || '#1e293b' }}>{b.content}</div>}
                  {b.type === 'image' && <img onError={imgMissing} src={resolveSrc(b.src)} className="rounded-lg max-h-[260px] w-full object-contain" alt="" />}
                  {b.type === 'shape' && <div className="h-24"><SlideShape block={b} gid={`leg-sh-${b.id}`} /></div>}
                  {b.type === 'table' && <div className="h-44"><SlideTable block={b} editable selected={selectedBlock === b.id} onUpdateCell={(r, c, txt) => updateTableCell(b.id, r, c, txt)} /></div>}
                  {b.type === 'chart' && <div className="h-52"><SlideChart block={b} gid={`leg-ch-${b.id}`} /></div>}
                </div>
              ))}
            </div>
          )}

          <div className="mt-2.5 w-full max-w-[960px] flex items-center justify-between gap-1.5 px-1 sm:px-0" onMouseDown={e => e.stopPropagation()}>
            <div className="flex items-center gap-1">
              <button onClick={() => selectSlide(Math.max(0, active - 1))} disabled={active === 0} aria-label="Предыдущий слайд" className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-white dark:bg-slate-800 dark:text-white border dark:border-slate-700 text-xs sm:text-sm font-semibold disabled:opacity-40 whitespace-nowrap">‹<span className="hidden sm:inline"> Назад</span></button>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400 px-1.5 font-mono whitespace-nowrap">{active + 1}/{slides.length}</span>
              <button onClick={() => selectSlide(Math.min(slides.length - 1, active + 1))} disabled={active === slides.length - 1} aria-label="Следующий слайд" className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-white dark:bg-slate-800 dark:text-white border dark:border-slate-700 text-xs sm:text-sm font-semibold disabled:opacity-40 whitespace-nowrap"><span className="hidden sm:inline">Вперед </span>›</button>
            </div>
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                onMouseDown={e => e.stopPropagation()}
                onClick={() => { setRibbonTab('design'); setOpenMenu(m => m === 'bg' ? null : 'bg') }}
                className="sm:hidden px-2.5 py-1.5 rounded-lg bg-purple-600 text-white font-bold text-xs flex items-center gap-1 whitespace-nowrap"
              >
                <Palette size={13} /> Фон
              </button>
              <button onClick={() => setSlideshow(true)} className="hidden sm:flex px-3.5 py-2 rounded-lg bg-[#b7472a] hover:bg-[#9c3a20] text-white font-bold text-xs sm:text-sm items-center gap-1.5 whitespace-nowrap">
                <Play size={14} className="fill-white" /> Слайд-шоу
              </button>
              <button onClick={() => setPropsOpen(true)} className="xl:hidden px-3 py-1.5 sm:py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white font-bold text-xs flex items-center gap-1 whitespace-nowrap" data-testid="pe-props-open">
                <Wand2 size={13} /> Свойства
              </button>
            </div>
          </div>
        </div>

        <div className="w-[300px] bg-white dark:bg-slate-900 border-l dark:border-slate-800 hidden xl:flex flex-col shrink-0">
          {propsPanelNode}
        </div>
      </div>

      {propsOpen && (
        <div className="fixed inset-0 z-50 xl:hidden" data-testid="pe-props-sheet">
          <div className="absolute inset-0 bg-black/40" onClick={() => setPropsOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-white dark:bg-slate-900 rounded-t-2xl shadow-2xl animate-enterUp flex flex-col max-h-[70dvh]">
            <div className="p-3 border-b dark:border-slate-700 flex items-center justify-between shrink-0">
              <span className="font-bold text-sm dark:text-white flex items-center gap-1.5"><Wand2 size={14} /> Свойства</span>
              <button onClick={() => setPropsOpen(false)} className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 dark:text-white font-bold">✕</button>
            </div>
            <div className="overflow-y-auto flex-1 flex flex-col dark:text-white">
              {propsPanelNode}
            </div>
          </div>
        </div>
      )}

      {/* ОВЕРЛЕЙ: ПРЕДПРОСМОТР (НЕ РАЗМОНТИРУЕТ ХОЛСТ!) */}
      {showPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900 flex flex-col">
          <div className="h-12 bg-slate-800 flex items-center justify-between px-4 text-white shrink-0">
            <span className="font-bold text-sm">{title} — предпросмотр · {slides.length} слайдов</span>
            <div className="flex items-center gap-2">
              {pdfUrl && (
                <div className="flex rounded-lg overflow-hidden text-xs">
                  <button onClick={() => setPvMode('orig')} className={`px-3 py-1.5 ${pvMode === 'orig' ? 'bg-white text-slate-900 font-bold' : 'bg-slate-700 text-slate-200'}`}>Оригинал</button>
                  <button onClick={() => setPvMode('blocks')} className={`px-3 py-1.5 ${pvMode === 'blocks' ? 'bg-white text-slate-900 font-bold' : 'bg-slate-700 text-slate-200'}`}>Конструктор</button>
                </div>
              )}
              <button onClick={() => setShowPreview(false)} className="px-4 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-bold">✕ Закрыть</button>
            </div>
          </div>
          <div className="flex-1 overflow-auto p-6 sm:p-8 bg-slate-800 flex flex-col items-center gap-6">
            {slides.map((s, i) => {
              if (pvMode === 'orig' && pdfUrl) {
                return (
                  <div key={i} className="w-[900px] max-w-[92vw] aspect-video shrink-0 rounded-xl border-4 border-white shadow-2xl overflow-hidden relative flex items-center justify-center bg-black">
                    <PdfPage url={pdfUrl} page={i + 1} scale={1.5} className="w-full h-full object-contain" onError={() => setPvMode('blocks')} />
                  </div>
                )
              }
              return (
                <div
                  key={`${i}-${s.transition}`}
                  className={`w-[960px] max-w-[92vw] shrink-0 rounded-xl border-4 border-white shadow-2xl overflow-hidden relative ${getTransitionClass(s.transition || 'нет')} ${slideDotsCls(s.background)}`}
                  style={{ ...getSlideBgStyle(s), ...slideAspectStyle(s) }}
                >
                  <div className="absolute inset-0">
                    {(s.content.blocks || []).slice().sort((a: any, b: any) => (a.style?.z || 0) - (b.style?.z || 0)).map((b: any) => renderStaticBlock(b, `pv-${i}`, 1))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ОВЕРЛЕЙ: СЛАЙД-ШОУ (НЕ РАЗМОНТИРУЕТ ХОЛСТ!) */}
      {slideshow && (() => {
        const s = slides[showIdx] || slides[0]
        const pct = slides.length > 1 ? ((showIdx + 1) / slides.length) * 100 : 100
        return (
          <div className="fixed inset-0 z-50 bg-black flex flex-col select-none">
            <div
              className="flex-1 flex items-center justify-center p-4 sm:p-8 cursor-pointer overflow-hidden"
              onClick={() => { if (showIdx < slides.length - 1) setShowIdx(i => i + 1) }}
              title="Нажмите по слайду для перехода к следующему"
            >
              <div
                key={`${showIdx}-${s.transition}`}
                className={`w-[1060px] max-w-[95vw] max-h-[82vh] shrink-0 rounded-xl overflow-hidden shadow-2xl relative ${getTransitionClass(s.transition || 'нет')} ${slideDotsCls(s.background)}`}
                style={{ ...getSlideBgStyle(s), ...slideAspectStyle(s) }}
              >
                <div className="absolute inset-0">
                  {(s.content.blocks || [])
                    .slice()
                    .sort((a: any, b: any) => (a.style?.z || 0) - (b.style?.z || 0))
                    .map((b: any) => renderStaticBlock(b, `show-${showIdx}`, 1.08))}
                </div>
              </div>
            </div>

            {showSpeakerNotes && (
              <div className="mx-auto mb-2 w-[900px] max-w-[92vw] rounded-xl bg-slate-900/95 border border-white/15 px-4 py-2.5 text-slate-200 text-xs">
                <div className="text-[10px] uppercase tracking-wider text-orange-400 font-bold mb-0.5">Заметки докладчика</div>
                <div>{s.notes?.trim() || 'Для этого слайда заметок нет.'}</div>
              </div>
            )}

            <div className="h-1 bg-white/10 w-full">
              <div className="h-full bg-[#d24726] transition-all duration-300" style={{ width: `${pct}%` }} />
            </div>

            <div className="h-14 bg-slate-950/90 backdrop-blur border-t border-white/10 flex items-center justify-center gap-2 sm:gap-3 px-4 text-white shrink-0">
              <button onClick={() => setShowIdx(i => Math.max(0, i - 1))} disabled={showIdx === 0} className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs sm:text-sm font-semibold">‹ Назад</button>
              <span className="font-mono text-xs sm:text-sm font-bold px-2">{showIdx + 1} / {slides.length}</span>
              <button onClick={() => setShowIdx(i => Math.min(slides.length - 1, i + 1))} disabled={showIdx >= slides.length - 1} className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs sm:text-sm font-semibold">Вперед ›</button>
              <button onClick={() => setShowSpeakerNotes(v => !v)} className={`ml-2 px-3 py-2 rounded-lg text-xs font-semibold ${showSpeakerNotes ? 'bg-amber-500 text-slate-950' : 'bg-white/10 hover:bg-white/20'}`}>Заметки</button>
              <button onClick={() => setSlideshow(false)} className="ml-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs sm:text-sm font-bold">Выйти (Esc)</button>
            </div>
          </div>
        )
      })()}

      {/* МОДАЛКА: РЕДАКТОР ДАННЫХ ДИАГРАММЫ (КАК В EXCEL / POWERPOINT) */}
      {chartModalBlockId && (() => {
        const blk = cur?.content.blocks.find(b => b.id === chartModalBlockId)
        if (!blk || blk.type !== 'chart') return null
        return (
          <ChartDataModal
            block={blk}
            onChange={patch => updateBlockById(blk.id, patch)}
            onClose={() => setChartModalBlockId(null)}
          />
        )
      })()}

      {/* МОДАЛКА: ГОТОВЫЕ ШАБЛОНЫ ПРЕЗЕНТАЦИЙ */}
      {showTemplates && (
        <PresentationTemplatesModal
          onApply={(tplSlides, mode, tplName) => applyTemplate(tplSlides as Slide[], mode, tplName)}
          onClose={() => setShowTemplates(false)}
        />
      )}

      {/* КОНТЕКСТНОЕ МЕНЮ ПО ПРАВОЙ КНОПКЕ МЫШИ */}
      {ctxMenu && (() => {
        const blk = cur?.content.blocks.find(b => b.id === ctxMenu.blockId)
        if (!blk) return null
        const locked = !!blk.style?.locked
        const itemCls = 'w-full px-3 py-1.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 rounded-lg'
        return (
          <div
            onMouseDown={e => e.stopPropagation()}
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            className="fixed z-50 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 space-y-0.5"
          >
            {(blk.type === 'text' || (blk.type === 'shape' && blk.shape !== 'line' && blk.shape !== 'lineArrow')) && (
              <button type="button" onClick={() => { blk.type === 'text' ? startEditingText(blk.id) : setEditingShape(blk.id); setCtxMenu(null) }} className={itemCls}>
                <Pencil size={13} /> Редактировать текст
              </button>
            )}
            {blk.type === 'chart' && (
              <button type="button" onClick={() => { setChartModalBlockId(blk.id); setCtxMenu(null) }} className={`${itemCls} text-[#b7472a] dark:text-orange-400 font-bold`}>
                <BarChart3 size={13} /> Изменить данные…
              </button>
            )}
            {blk.type === 'table' && (
              <>
                <button type="button" onClick={() => { editTableSize('addRow', blk.id); setCtxMenu(null) }} className={itemCls}><Plus size={13} /> Добавить строку</button>
                <button type="button" onClick={() => { editTableSize('addCol', blk.id); setCtxMenu(null) }} className={itemCls}><Plus size={13} /> Добавить столбец</button>
              </>
            )}
            <button type="button" onClick={() => { setClipboardBlock(JSON.parse(JSON.stringify(blk))); toast('Скопировано (Ctrl+V)', 'info'); setCtxMenu(null) }} className={itemCls}>
              <Copy size={13} /> Копировать <span className="ml-auto text-[10px] text-slate-400">Ctrl+C</span>
            </button>
            <button type="button" onClick={() => { pasteBlock(blk); setCtxMenu(null) }} className={itemCls}>
              <Copy size={13} /> Дублировать <span className="ml-auto text-[10px] text-slate-400">Ctrl+D</span>
            </button>
            <div className="my-1 border-t dark:border-slate-800" />
            <button type="button" onClick={() => { bringForward(); setCtxMenu(null) }} className={itemCls}><BringToFront size={13} /> На передний план</button>
            <button type="button" onClick={() => { sendBackward(); setCtxMenu(null) }} className={itemCls}><SendToBack size={13} /> На задний план</button>
            <button type="button" onClick={() => { centerBlock('h'); setCtxMenu(null) }} className={itemCls}><AlignHorizontalJustifyCenter size={13} /> По центру (гориз.)</button>
            <button type="button" onClick={() => { centerBlock('v'); setCtxMenu(null) }} className={itemCls}><AlignVerticalJustifyCenter size={13} /> По центру (верт.)</button>
            <button type="button" onClick={() => { updateSelectedStyle({ locked: !locked }); setCtxMenu(null) }} className={itemCls}>
              {locked ? <Unlock size={13} /> : <Lock size={13} />} {locked ? 'Разблокировать' : 'Заблокировать'}
            </button>
            <div className="my-1 border-t dark:border-slate-800" />
            <button type="button" onClick={() => { deleteBlock(blk.id); setCtxMenu(null) }} className="w-full px-3 py-1.5 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 rounded-lg">
              <Trash2 size={13} /> Удалить <span className="ml-auto text-[10px] opacity-60">Del</span>
            </button>
          </div>
        )
      })()}
    </div>
  )
}
