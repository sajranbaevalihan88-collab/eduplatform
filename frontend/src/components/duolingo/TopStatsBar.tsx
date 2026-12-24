import { Flame, Heart, Sparkles, Trophy } from 'lucide-react'

export interface DuoProfile {
  name: string
  total_xp: number
  level: number
  xp_in_level: number
  xp_for_next: number
  streak_days: number
  hearts: number
}

export function TopStatsBar({ profile }: { profile: DuoProfile | null }) {
  if (!profile) return null
  const pct = Math.min(100, Math.round((profile.xp_in_level / Math.max(1, profile.xp_for_next)) * 100))
  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 sm:px-4 py-2.5 shadow-sm text-xs font-bold">
      <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[180px]">
        <span className="px-2.5 py-1 rounded-xl bg-indigo-600 text-white shrink-0">Уровень {profile.level}</span>
        <div className="flex-1 min-w-0">
          <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
            <span>{profile.xp_in_level} XP</span>
            <span>{profile.xp_for_next} XP</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between sm:justify-start gap-3 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
          <Sparkles size={15} /> {profile.total_xp} XP
        </div>
        <div className="flex items-center gap-1 text-orange-600 dark:text-orange-400">
          <Flame size={15} /> {profile.streak_days} дн.
        </div>
        <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
          <Heart size={15} className="fill-rose-500" /> {profile.hearts}/5
        </div>
      </div>
      <div className="sm:ml-auto hidden sm:flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
        <Trophy size={14} className="text-emerald-600" /> {profile.name}
      </div>
    </div>
  )
}
