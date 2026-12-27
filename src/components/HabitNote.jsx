/** The small line under a habit's name: this week's count and the streak. */
import { Flame, Snowflake } from 'lucide-react'
import { habitStreak, streakText, weekProgress } from '../lib/habits'

export default function HabitNote({ habit, showFreezes = false, fallback }) {
  const streak = habitStreak(habit)
  const week = weekProgress(habit)
  if (!week && !streak.count && !fallback) return null

  return (
    <span className="flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
      {week && <span>{week.done} of {week.times} this week</span>}
      {streak.count > 0 ? (
        <>
          <span className="flex items-center gap-1"><Flame size={13} /> {streakText(streak)}</span>
          {showFreezes && (
            <span className="flex items-center gap-1" title={`${streak.freezesLeft} streak freezes left this month`}>
              <Snowflake size={12} aria-hidden="true" /> {streak.freezesLeft}
              <span className="sr-only">freezes left this month</span>
            </span>
          )}
        </>
      ) : !week && fallback}
    </span>
  )
}
