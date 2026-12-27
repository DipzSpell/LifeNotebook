/** Every habit's last seven days and current streak, for Stats. */
import { Flame } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { useApp } from '../context/AppContext'
import { getLast7Days } from '../lib/storage'

export default function HabitWeek() {
  const { habits, getHabitStreak } = useApp()
  const days = getLast7Days()
  const rows = Object.values(habits)
    .map(h => ({ ...h, streak: getHabitStreak(h.id), success: h.type === 'good' ? 'done' : 'clean' }))
    .sort((a, b) => b.streak - a.streak)

  if (rows.length === 0) {
    return <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>Add a habit to see its week here.</p>
  }

  return (
    <ul className="space-y-1">
      {rows.map(h => (
        <li key={h.id} className="flex items-center gap-3 min-h-[48px]">
          <span className="w-7 text-center text-xl leading-none" aria-hidden="true">{h.icon}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{h.name}</span>
            <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              {h.streak > 0 ? <><Flame size={13} /> {h.streak} {h.streak === 1 ? 'day' : 'days'}</> : 'No streak yet'}
            </span>
          </span>
          <span className="flex gap-1" role="img" aria-label={`${days.filter(d => h.entries?.[d]?.status === h.success).length} of the last 7 days`}>
            {days.map(d => (
              <span
                key={d} title={format(parseISO(d), 'EEE d MMM')} className="w-4 h-7 rounded-md"
                style={{ background: h.entries?.[d]?.status === h.success ? 'var(--accent)' : 'var(--border-subtle)' }}
              />
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}
