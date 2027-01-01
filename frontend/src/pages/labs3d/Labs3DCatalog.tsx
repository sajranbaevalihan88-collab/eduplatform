import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, Atom, Box, CheckCircle2, Compass, Cpu, Dna, Flame, FlaskConical, Hand, Landmark, MousePointerClick,
  Orbit, Rotate3d, Sparkles, Trees, Zap, ZoomIn,
} from 'lucide-react'
import client from '../../api/client'
import { useLang } from '../../context/LangContext'
import { loadCompletedTasks } from './components/labStorage'
import type { LabCompletionRecord } from './components/LabLMSBar'

const CAT_TXT = {
  ru: {
    progressLabel: (done: number, total: number) => `Пройдено ${done} из ${total} лабораторий`,
    passedBadge: (pct: number) => `✓ Пройдено · ${pct}%`,
    tasksOf: (d: number, t: number) => `${d} / ${t} заданий`,
  },
  kg: {
    progressLabel: (done: number, total: number) => `${total} лабораториянын ${done} өтүлдү`,
    passedBadge: (pct: number) => `✓ Өтүлдү · ${pct}%`,
    tasksOf: (d: number, t: number) => `${d} / ${t} тапшырма`,
  },
  en: {
    progressLabel: (done: number, total: number) => `Completed ${done} of ${total} labs`,
    passedBadge: (pct: number) => `✓ Completed · ${pct}%`,
    tasksOf: (d: number, t: number) => `${d} / ${t} tasks`,
  },
} as const

interface LabCard {
  id: string
  subject: 'Физика' | 'Химия' | 'Биология' | 'География' | 'Экономика' | 'Информатика' | 'Астрономия' | 'Математика'
  title: string
  desc: string
  gradient: string
  badgeColor: string
  totalTasks: number
  icon: any
  highlights: string[]
}

const LABS: LabCard[] = [
  {
    id: 'physics',
    subject: 'Физика',
    title: 'Физическая лаборатория',
    desc: 'Математический маятник (RK4), бросок под углом и преломление света по закону Снеллиуса — с живыми формулами, графиками и вопросами для класса.',
    gradient: 'from-indigo-600 via-blue-600 to-cyan-500',
    badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
    totalTasks: 10,
    icon: Atom,
    highlights: ['3 опыта', 'График θ(t)', 'Режим проектора'],
  },
  {
    id: 'circuit',
    subject: 'Физика',
    title: 'Электрическая цепь',
    desc: 'Кликабельный 3D-рубильник, выкручиваемые лампочки, амперметр со стрелкой, бегущие заряды и реальный закон Ома I = U / R.',
    gradient: 'from-slate-900 via-indigo-900 to-amber-600',
    badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
    totalTasks: 4,
    icon: Zap,
    highlights: ['Посл. / Паралл.', 'Выкрути лампу', 'Экскурсия'],
  },
  {
    id: 'chemistry',
    subject: 'Химия',
    title: 'Химическая лаборатория',
    desc: '18 реактивов, 20+ реальных реакций: смена цвета, 3D-осадки (золотой дождь PbI₂, Cu(OH)₂, AgCl), пузырьки газа, нагрев, шкала pH и режим «Загадка».',
    gradient: 'from-emerald-600 via-teal-600 to-cyan-600',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
    totalTasks: 10,
    icon: FlaskConical,
    highlights: ['3D-кабинет', 'Проба пламени', 'Шкала pH 0–14'],
  },
  {
    id: 'tree',
    subject: 'Биология',
    title: 'Строение дерева',
    desc: 'Подземный разрез корней, интерактивный спил ствола с годичными кольцами (определение возраста и засушливых лет), смена сезонов и 3D-фотосинтез в листе.',
    gradient: 'from-green-600 via-emerald-600 to-lime-500',
    badgeColor: 'bg-green-100 text-green-800 dark:bg-green-950/70 dark:text-green-300',
    totalTasks: 6,
    icon: Trees,
    highlights: ['Годичные кольца', 'Корни и соки', 'Фотосинтез'],
  },
  {
    id: 'cell',
    subject: 'Биология',
    title: 'Строение клетки (Цитология)',
    desc: 'Животная, растительная клетки и бактерия в 3D-разрезе: ядро с ДНК, митохондрии с искрами АТФ, хлоропласты, жгутик и живой опыт «Осмос / Плазмолиз».',
    gradient: 'from-cyan-600 via-teal-600 to-emerald-500',
    badgeColor: 'bg-green-100 text-green-800 dark:bg-green-950/70 dark:text-green-300',
    totalTasks: 5,
    icon: Dna,
    highlights: ['3 типа клеток', 'Осмос / Плазмолиз', 'Синтез АТФ'],
  },
  {
    id: 'earth',
    subject: 'География',
    title: 'Земля, Вулкан и Тектоника',
    desc: 'Выдвижной 3D-разрез Земли до железного ядра, стратовулкан с взрывным/лавовым извержением и столкновение плит (рост гор Тянь-Шань и сейсмические волны).',
    gradient: 'from-orange-600 via-red-600 to-amber-500',
    badgeColor: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300',
    totalTasks: 4,
    icon: Flame,
    highlights: ['Разрез до ядра', 'Вулкан 3D', 'Горы Тянь-Шань'],
  },
  {
    id: 'economy',
    subject: 'Экономика',
    title: 'Симулятор государства 3D',
    desc: 'Макроэкономическая песочница в сомах (KGS): крути цены на бензин, свет, интернет, налоги, ставку ЦБ, золото и печатный станок — и смотри цепочку последствий в живом 3D-городе!',
    gradient: 'from-amber-600 via-indigo-700 to-slate-900',
    badgeColor: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300',
    totalTasks: 5,
    icon: Landmark,
    highlights: ['Песочница KGS', 'Цепочка последствий', '3D-город и ГЭС'],
  },
  {
    id: 'computer',
    subject: 'Информатика',
    title: 'Устройство компьютера',
    desc: '3D-системный блок со съёмной крышкой и разборкой 0→100%: CPU, кулер, RAM DDR5, GPU, NVMe SSD, материнская плата и БП. Живая нагрузка и симуляция ошибок POST!',
    gradient: 'from-slate-900 via-cyan-900 to-indigo-700',
    badgeColor: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300',
    totalTasks: 5,
    icon: Cpu,
    highlights: ['Разборка 0→100%', 'Тест POST / RAM', 'Нагрузка ИИ'],
  },
  {
    id: 'solar',
    subject: 'Астрономия',
    title: 'Солнечная система',
    desc: 'Солнце, все 8 планет, Луна, кольца Сатурна и пояс астероидов. Управление временем, клик по любой планете и 9-шаговая 3D-экскурсия.',
    gradient: 'from-slate-950 via-purple-950 to-amber-600',
    badgeColor: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300',
    totalTasks: 9,
    icon: Orbit,
    highlights: ['8 планет + Луна', 'Ускорение времени', '9 шагов экскурсии'],
  },
  {
    id: 'math',
    subject: 'Математика',
    title: '3D-Геометрия и развёртки',
    desc: 'Куб, пирамида, цилиндр, конус и сфера с анимированной 3D-развёрткой 0% → 100%, режимом «Стекло / Каркас» и живыми формулами S и V.',
    gradient: 'from-violet-600 via-fuchsia-600 to-pink-500',
    badgeColor: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/70 dark:text-fuchsia-300',
    totalTasks: 5,
    icon: Box,
    highlights: ['3D-развёртка', 'Сечение плоскостью', 'Живые S и V'],
  },
]

const SUBJECTS = ['Все', 'Физика', 'Химия', 'Биология', 'География', 'Экономика', 'Информатика', 'Астрономия', 'Математика'] as const

export default function Labs3DCatalog() {
  const { lang } = useLang()
  const ct = CAT_TXT[lang] || CAT_TXT.ru
  const [filter, setFilter] = useState<(typeof SUBJECTS)[number]>('Все')
  const [completions, setCompletions] = useState<Record<string, LabCompletionRecord>>({})

  useEffect(() => {
    const hasToken = (() => {
      try {
        return Boolean(localStorage.getItem('token') || localStorage.getItem('access'))
      } catch {
        return false
      }
    })()
    if (!hasToken) return
    let active = true
    client
      .get('/classrooms/lab-completions/')
      .then((r) => {
        if (!active) return
        const arr: LabCompletionRecord[] = Array.isArray(r.data) ? r.data : r.data?.results || []
        const bySlug: Record<string, LabCompletionRecord> = {}
        arr.forEach((item) => {
          if (item.lab_slug) bySlug[item.lab_slug] = item
        })
        setCompletions(bySlug)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const completedLabsCount = LABS.filter((l) => Boolean(completions[l.id])).length
  const progressPct = Math.round((completedLabsCount / LABS.length) * 100)
  const visible = filter === 'Все' ? LABS : LABS.filter((l) => l.subject === filter)

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-6 space-y-6 overflow-x-hidden">
      {/* Hero */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-blue-600 to-emerald-600 p-5 sm:p-8 text-white shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-extrabold uppercase tracking-wider">
            <Sparkles size={13} /> 3D-Лаборатории EduPlatform
          </div>
          <div
            data-testid="labs-progress-counter"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/25 border border-emerald-200/40 backdrop-blur text-xs font-extrabold text-white"
          >
            <CheckCircle2 size={14} className="text-emerald-200" />
            <span>{ct.progressLabel(completedLabsCount, LABS.length)}</span>
            <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px]">{progressPct}%</span>
          </div>
        </div>
        {completedLabsCount > 0 && (
          <div className="w-full max-w-md h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-300 transition-all duration-500"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        )}
        <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">
          Изучайте науку в 3D своими руками
        </h1>
        <p className="text-sm sm:text-base text-white/90 max-w-2xl">
          Настоящие физические и химические симуляции прямо в браузере — без установки программ, на школьных ноутбуках, проекторе и телефоне.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            to="/labs-3d/physics"
            className="px-4 py-2.5 rounded-2xl bg-white text-indigo-700 hover:bg-indigo-50 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
          >
            Открыть Физику <ArrowRight size={15} />
          </Link>
          <Link
            to="/labs-3d/solar"
            className="px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5"
          >
            Солнечная система
          </Link>
        </div>
      </div>

      {/* How to control strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {[
          { icon: Rotate3d, title: 'Вращайте', desc: 'Тяните пальцем или мышкой' },
          { icon: ZoomIn, title: 'Зум 3D', desc: 'Щипок или колёсико мыши' },
          { icon: MousePointerClick, title: 'Нажимайте', desc: 'Тап по деталям в 3D' },
          { icon: Compass, title: 'Экскурсия', desc: 'Пошаговый тур с камерой' },
        ].map((item, i) => {
          const Icon = item.icon
          return (
            <div key={i} className="p-2.5 sm:p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start sm:items-center gap-2 sm:gap-2.5">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Icon size={16} />
              </div>
              <div className="min-w-0">
                <div className="font-extrabold text-[11px] sm:text-xs dark:text-white leading-tight">{item.title}</div>
                <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">{item.desc}</div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Subject filter pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {SUBJECTS.map((subj) => {
          const cnt = subj === 'Все' ? LABS.length : LABS.filter((l) => l.subject === subj).length
          return (
            <button
              key={subj}
              type="button"
              onClick={() => setFilter(subj)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold border whitespace-nowrap transition ${
                filter === subj
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
              }`}
            >
              {subj} ({cnt})
            </button>
          )
        })}
      </div>

      {/* Lab Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {visible.map((lab) => {
          const Icon = lab.icon
          const srv = completions[lab.id]
          const localDone = lab.totalTasks > 0 ? loadCompletedTasks(lab.id).length : 0
          const done = Math.max(localDone, srv?.tasks_completed || 0)
          return (
            <div
              key={lab.id}
              data-testid={`lab-card-${lab.id}`}
              className={`bg-white dark:bg-slate-900 rounded-3xl border overflow-hidden shadow-sm hover:shadow-md hover:border-indigo-400 transition flex flex-col justify-between ${
                srv ? 'border-emerald-300 dark:border-emerald-800/80' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className={`h-36 bg-gradient-to-br ${lab.gradient} p-4 flex flex-col justify-between relative overflow-hidden`}>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 z-10">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${lab.badgeColor}`}>
                      {lab.subject}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {srv && (
                        <span
                          data-testid={`lab-done-badge-${lab.id}`}
                          className="px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold shadow-sm inline-flex items-center gap-1"
                        >
                          {ct.passedBadge(srv.pct)}
                        </span>
                      )}
                      {lab.totalTasks > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-black/35 text-white text-[11px] font-extrabold backdrop-blur">
                          {ct.tasksOf(done, lab.totalTasks)}
                        </span>
                      )}
                    </div>
                  </div>
                  <Icon size={64} className="text-white/25 absolute -right-2 -bottom-2" />
                  <div className="flex flex-wrap gap-1.5 z-10">
                    {lab.highlights.map((h) => (
                      <span key={h} className="px-2 py-0.5 rounded-lg bg-white/20 text-white text-[10px] font-bold backdrop-blur">
                        {h}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="p-4 sm:p-5 space-y-2">
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{lab.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{lab.desc}</p>
                </div>
              </div>
              <div className="px-4 sm:px-5 pb-4 sm:pb-5">
                <Link
                  to={`/labs-3d/${lab.id}`}
                  data-testid={`open-lab-${lab.id}`}
                  className="w-full py-2.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition"
                >
                  Открыть в 3D <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      {/* Teacher callout */}
      <div className="p-4 sm:p-5 rounded-3xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
          <Hand size={22} />
        </div>
        <div className="text-xs sm:text-sm text-amber-950 dark:text-amber-100">
          <b>Учителям:</b> выводите 3D-лабораторию на интерактивную доску или проектор, включайте режим <b>«Проектор»</b>, запускайте <b>«Экскурсию»</b> и обсуждайте с классом вкладку <b>«Вопросы»</b> прямо на уроке.
        </div>
      </div>
    </div>
  )
}
