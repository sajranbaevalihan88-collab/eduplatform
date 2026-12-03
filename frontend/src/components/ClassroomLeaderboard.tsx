import { useEffect, useState } from 'react'
import client from '../api/client'
import { Trophy, Medal, Flame, CheckCircle2 } from 'lucide-react'

interface LeaderboardRow {
  rank: number
  student_id: number
  username: string
  display_name: string
  avg_pct: number
  completed: number
  total_tasks: number
  xp: number
}

export default function ClassroomLeaderboard({ classId, myId }: { classId: string | undefined; myId: number | null }) {
  const [data, setData] = useState<{ total_tasks: number; my_rank: number | null; entries: LeaderboardRow[] } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!classId) return
    setLoading(true)
    client.get(`/classrooms/${classId}/leaderboard/`)
      .then((r) => setData(r.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [classId])

  if (loading) {
    return (
      <div className="space-y-3 py-4">
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-16 rounded-xl" />
        <div className="skeleton h-16 rounded-xl" />
      </div>
    )
  }

  if (!data || data.entries.length === 0) {
    return (
      <div className="text-center py-10 space-y-2">
        <Trophy size={36} className="mx-auto text-amber-400" />
        <div className="font-bold text-slate-700 dark:text-slate-200">Рейтинг класса пока пуст</div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Как только ученики вступят в класс и начнут сдавать задания, здесь появится турнирная таблица.
        </p>
      </div>
    )
  }

  const top3 = data.entries.slice(0, 3)
  const medals = ['🥇', '🥈', '🥉']
  const podiumBg = [
    'from-amber-400/20 to-yellow-500/10 border-amber-300 dark:border-amber-700/70',
    'from-slate-300/25 to-slate-400/10 border-slate-300 dark:border-slate-600',
    'from-orange-400/20 to-amber-600/10 border-orange-300 dark:border-orange-800/70',
  ]

  return (
    <div className="space-y-5" data-testid="classroom-leaderboard">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy size={20} className="text-amber-500" />
          <h3 className="font-bold text-base sm:text-lg dark:text-white">Рейтинг и турнир класса</h3>
        </div>
        {data.my_rank && (
          <span className="px-3 py-1.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold">
            Твоё место: #{data.my_rank}
          </span>
        )}
      </div>

      {/* Топ-3 пьедестал (адаптивный для телефона и ПК) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {top3.map((row, i) => {
          const isMe = myId != null && Number(myId) === Number(row.student_id)
          return (
            <div
              key={row.student_id}
              className={`rounded-2xl border bg-gradient-to-br p-4 flex sm:flex-col items-center sm:text-center gap-3 ${podiumBg[i]} ${isMe ? 'ring-2 ring-indigo-500' : ''}`}
            >
              <div className="text-3xl shrink-0">{medals[i]}</div>
              <div className="min-w-0 flex-1 sm:flex-initial">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  {row.display_name} {isMe && <span className="text-xs text-indigo-600 dark:text-indigo-400">(ты)</span>}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">@{row.username}</div>
              </div>
              <div className="text-right sm:text-center shrink-0">
                <div className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center justify-end sm:justify-center gap-1">
                  <Flame size={16} className="text-amber-500" /> {row.xp} XP
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  ср. {row.avg_pct}% · {row.completed}/{row.total_tasks}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Полный список учеников */}
      <div className="space-y-2">
        {data.entries.map((row) => {
          const isMe = myId != null && Number(myId) === Number(row.student_id)
          const pctDone = row.total_tasks > 0 ? Math.min(100, Math.round((row.completed / row.total_tasks) * 100)) : 0
          return (
            <div
              key={row.student_id}
              className={`flex items-center gap-3 p-3.5 rounded-xl border transition ${
                isMe
                  ? 'bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                  : 'bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-extrabold text-sm text-slate-700 dark:text-slate-200 shrink-0">
                {row.rank <= 3 ? medals[row.rank - 1] : `#${row.rank}`}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{row.display_name}</span>
                  {isMe && <span className="px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold">Ты</span>}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex-1 max-w-[160px] h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pctDone}%` }} />
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 shrink-0">
                    <CheckCircle2 size={12} className="text-emerald-500" /> {row.completed}/{row.total_tasks}
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 flex items-center justify-end gap-1">
                  <Medal size={14} className="text-amber-500" /> {row.xp} XP
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">ср. {row.avg_pct}%</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
