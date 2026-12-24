import { ChevronRight, Focus, Square } from 'lucide-react'

export interface TourStep {
  title: string
  subtitle?: string
  description: string
  facts?: Array<{ label: string; value: string }>
  cameraPos: [number, number, number]
  cameraTarget: [number, number, number]
}

interface Props {
  steps: TourStep[]
  stepIndex: number
  onNext: () => void
  onFocus: (step: TourStep) => void
  onStop: () => void
  dark?: boolean
}

export function GuidedTourCard({ steps, stepIndex, onNext, onFocus, onStop, dark = true }: Props) {
  const step = steps[stepIndex]
  if (!step) return null
  const isLast = stepIndex >= steps.length - 1

  return (
    <div
      data-testid="guided-tour-card"
      className={`z-30 rounded-2xl border p-4 shadow-2xl backdrop-blur-md space-y-3 max-w-sm w-full ${
        dark
          ? 'bg-slate-900/90 border-indigo-400/30 text-white'
          : 'bg-white/95 border-slate-200 text-slate-900'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-400">
          Экскурсия · {stepIndex + 1} / {steps.length}
        </span>
        <button
          type="button"
          onClick={onStop}
          className="text-[11px] font-bold px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 inline-flex items-center gap-1"
        >
          <Square size={10} /> Стоп
        </button>
      </div>

      <div>
        <h3 className="text-base font-extrabold">{step.title}</h3>
        {step.subtitle && <div className="text-xs opacity-70 mt-0.5">{step.subtitle}</div>}
      </div>

      <p className="text-xs leading-relaxed opacity-90">{step.description}</p>

      {step.facts && step.facts.length > 0 && (
        <div
          className={`rounded-xl p-2.5 grid grid-cols-2 gap-2 text-[11px] ${
            dark ? 'bg-slate-800/80' : 'bg-slate-50 border border-slate-200'
          }`}
        >
          {step.facts.map((f, i) => (
            <div key={i}>
              <div className="opacity-60">{f.label}</div>
              <div className="font-extrabold">{f.value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onFocus(step)}
          className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 border ${
            dark
              ? 'bg-slate-800 border-slate-700 hover:border-indigo-400 text-slate-100'
              : 'bg-slate-100 border-slate-200 hover:border-indigo-400 text-slate-800'
          }`}
        >
          <Focus size={13} /> Рассмотреть
        </button>
        <button
          type="button"
          data-testid="tour-next-btn"
          onClick={isLast ? onStop : onNext}
          className="flex-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1"
        >
          {isLast ? 'Завершить' : 'Далее'} <ChevronRight size={14} />
        </button>
      </div>
    </div>
  )
}
