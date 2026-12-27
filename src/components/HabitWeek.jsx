/** Every habit's last seven days and current streak, for Stats. */
import { Snowflake } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { useApp } from '../context/AppContext'
import { getLast7Days } from '../lib/storage'
import { habitStreak, isDone, isRestDay, streakDays } from '../lib/habits'
import HabitNote from './HabitNote'

export default function HabitWeek() {
  const { habits } = useApp()
  const days = getLast7Days()
  const rows = Object.values(habits)
    .map(habit => ({ habit, streak: habitStreak(habit) }))
    .sort((a, b) => streakDays(b.streak.count, b.streak.unit) - streakDays(a.streak.count, a.streak.unit))

  if (rows.length === 0) {
    return <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>Add a habit to see its week here.</p>
  }

  return (
    <>
    <ul className="space-y-1">
      {rows.map(({ habit: h, streak }) => (
        <li key={h.id} className="flex items-center gap-3 min-h-[48px]">
          <span className="w-7 text-center text-xl leading-none" aria-hidden="true">{h.icon}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{h.name}</span>
            <HabitNote habit={h} fallback="No streak yet" />
          </span>
          <span className="flex gap-1" role="img" aria-label={`${days.filter(d => isDone(h, d)).length} of the last 7 days`}>
            {days.map(d => (
              <span
                key={d} title={`${format(parseISO(d), 'EEE d MMM')}${streak.frozen.has(d) ? ': streak freeze used' : ''}`}
                className="w-4 h-7 rounded-md flex items-center justify-center"
                style={
                  isDone(h, d) ? { background: 'var(--accent)' }
                    : streak.frozen.has(d) ? { background: 'var(--tint-water)', color: 'var(--text-primary)' }
                      : isRestDay(h, d) ? { border: '1px dashed var(--text-muted)' }
                        : { background: 'var(--border-subtle)' }
                }
              >
                {streak.frozen.has(d) && <Snowflake size={11} />}
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
      <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded" style={{ background: 'var(--accent)' }} /> Done</span>
      <span className="flex items-center gap-1.5"><Snowflake size={12} /> Freeze used</span>
      <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded" style={{ border: '1px dashed var(--text-muted)' }} /> Not planned</span>
    </div>
    </>
  )
}
