/** Every badge, with how far along it is. */
import { motion } from 'framer-motion'
import { Star } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { BADGES, currentRun, metWaterGoal } from '../../lib/points'
import { dayProgress, habitStreak, streakDays } from '../../lib/habits'
import { todayKey } from '../../lib/storage'
import Modal from '../ui/Modal'

function BadgeCard({ badge, earned, progress }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`p-3.5 rounded-xl border flex flex-col gap-3 transition-all duration-300 ${
        earned
          ? 'bg-[var(--tint-mood)] border-transparent'
          : 'border-white/5 bg-white/3'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* Badge Icon */}
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0 transition-colors ${
          earned ? 'bg-[var(--tint-mood)]' : 'bg-white/5'
        }`}>
          {badge.icon}
        </div>
        
        {/* Name and Description */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
            <p className="text-sm font-bold text-white">{badge.name}</p>
            {progress?.today && !earned && (
              <span className="text-xs font-semibold text-white bg-[var(--tint-tasks)] rounded-full px-2 py-0.5 whitespace-nowrap">
                {progress.today}
              </span>
            )}
          </div>
          <p className="text-sm text-soft leading-snug mt-0.5">{badge.desc}</p>
        </div>
        
        {/* Earned Status Star / Target text */}
        {earned ? (
          <div className="w-5 h-5 rounded-full bg-[var(--tint-mood)] flex items-center justify-center flex-shrink-0">
            <Star size={10} className="text-soft" fill="currentColor" />
          </div>
        ) : null}
      </div>

      {/* Dynamic Progress Line */}
      <div className="w-full">
        <div className="flex items-center justify-between text-xs text-soft mb-1.5">
          <span>Progress</span>
          <span className={earned ? 'text-soft font-medium' : 'text-soft font-medium'}>
            {earned ? 'Completed' : progress?.text}
          </span>
        </div>
        
        <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress?.percentage || 0}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className={`h-full rounded-full bg-cyan-400`}
          />
        </div>
      </div>
    </motion.div>
  )
}

export default function Achievements({ earned, onClose }) {
  const { dailyLogs, habits, todos, totalPoints, pointsHistory, fitnessLogs } = useApp()

  const getBadgeProgress = (badgeId) => {
    const isEarned = earned.includes(badgeId)
    const today = todayKey()
    const todayLog = dailyLogs[today] || {}
    const todayFitness = fitnessLogs[today] || {}
    const todaySteps = parseInt(todayFitness.steps || todayLog.steps) || 0
    const todayWater = parseInt(todayFitness.waterGlasses || todayLog.waterGlasses) || 0
    const todayMeditate = !!todayLog.meditated
    const todayGym = todayLog.gymStatus === 'done'
    const todaySleepOnTime = !!todayLog.sleptOnTime

    switch (badgeId) {
      case 'WARRIOR_7': {
        const currentStreak = currentRun(
          d => dailyLogs[d]?.gymStatus === 'done',
          d => dailyLogs[d]?.gymStatus === 'rest',
        )
        const current = isEarned ? 7 : currentStreak
        const pct = isEarned ? 100 : Math.min(100, Math.round((currentStreak / 7) * 100))
        return {
          current,
          target: 7,
          percentage: pct,
          text: `${current} / 7 days`,
          today: todayGym ? 'Gym done! +1' : null
        }
      }
      case 'CLEAN_WEEK': {
        const goodHabits = Object.values(habits).filter(h => h.type === 'good')
        const allDone = d => { const { done, total } = dayProgress(goodHabits, d); return total > 0 && done === total }
        const cleanDays = currentRun(allDone, d => goodHabits.length > 0 && dayProgress(goodHabits, d).total === 0)
        const current = isEarned ? 7 : cleanDays
        const pct = isEarned ? 100 : Math.min(100, Math.round((cleanDays / 7) * 100))
        const todayAllDone = allDone(today)
        return {
          current,
          target: 7,
          percentage: pct,
          text: `${current} / 7 days`,
          today: todayAllDone ? 'All good habits done!' : null
        }
      }
      case 'EARLY_BIRD': {
        const wokeEarlyToday = !!todayLog.wokeEarly
        const current = isEarned ? 1 : 0
        return {
          current,
          target: 1,
          percentage: current * 100,
          text: `${current} / 1 times`,
          today: wokeEarlyToday ? 'Woke early today!' : null
        }
      }
      case 'STEP_MASTER': {
        const current = isEarned ? 10000 : Math.min(10000, todaySteps)
        const pct = isEarned ? 100 : Math.min(100, Math.round((current / 10000) * 100))
        return {
          current,
          target: 10000,
          percentage: pct,
          text: `${current.toLocaleString()} / 10,000 steps`,
          today: todaySteps > 0 ? `+${todaySteps.toLocaleString()} steps today` : null
        }
      }
      case 'HYDRATION_HERO': {
        const streak = currentRun(d => metWaterGoal(dailyLogs[d]))
        const current = isEarned ? 7 : streak
        const pct = isEarned ? 100 : Math.min(100, Math.round((streak / 7) * 100))
        return {
          current: current,
          target: 7,
          percentage: pct,
          text: `${current} / 7 days`,
          today: todayWater > 0 ? `+${todayWater} glasses today` : null
        }
      }
      case 'ZEN_MASTER': {
        const streak = currentRun(d => !!dailyLogs[d]?.meditated)
        const current = isEarned ? 7 : streak
        const pct = isEarned ? 100 : Math.min(100, Math.round((streak / 7) * 100))
        return {
          current: current,
          target: 7,
          percentage: pct,
          text: `${current} / 7 days`,
          today: todayMeditate ? 'Meditated today!' : null
        }
      }
      case 'CENTURION': {
        const pct = Math.min(100, Math.round((totalPoints / 1000) * 100))
        const todayPoints = pointsHistory[today] || 0
        return {
          current: totalPoints,
          target: 1000,
          percentage: pct,
          text: `${totalPoints.toLocaleString()} / 1,000 pts`,
          today: todayPoints > 0 ? `+${todayPoints} pts today` : null
        }
      }
      case 'DIAMOND': {
        const habitList = Object.values(habits)
        let maxStreak = 0
        habitList.forEach(h => {
          const { count, unit } = habitStreak(h)
          const streak = streakDays(count, unit)
          if (streak > maxStreak) maxStreak = streak
        })
        const current = isEarned ? 30 : maxStreak
        const pct = isEarned ? 100 : Math.min(100, Math.round((maxStreak / 30) * 100))
        const todayDoneAny = habitList.some(h => h.entries?.[today]?.status === 'done')
        return {
          current,
          target: 30,
          percentage: pct,
          text: `${current} / 30 days`,
          today: todayDoneAny ? 'Streak preserved' : null
        }
      }
      case 'NIGHT_OWL_TAMED': {
        const streak = currentRun(d => !!dailyLogs[d]?.sleptOnTime)
        const current = isEarned ? 5 : streak
        const pct = isEarned ? 100 : Math.min(100, Math.round((streak / 5) * 100))
        return {
          current: current,
          target: 5,
          percentage: pct,
          text: `${current} / 5 days`,
          today: todaySleepOnTime ? 'Slept on time today!' : null
        }
      }
      case 'TASK_KING': {
        const completedCount = todos.filter(t => t.status === 'done').length
        const pct = Math.min(100, Math.round((completedCount / 50) * 100))
        const todayDoneCount = todos.filter(t => t.completedDate === today && t.status === 'done').length
        return {
          current: completedCount,
          target: 50,
          percentage: pct,
          text: `${completedCount} / 50 tasks`,
          today: todayDoneCount > 0 ? `+${todayDoneCount} done today` : null
        }
      }
      default:
        return { current: 0, target: 100, percentage: 0, text: '0%', today: null }
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={`Achievements, ${earned.length} of ${Object.keys(BADGES).length}`} size="lg">
      <div className="space-y-2">
        {Object.values(BADGES).map(b => (
          <BadgeCard key={b.id} badge={b} earned={earned.includes(b.id)} progress={getBadgeProgress(b.id)} />
        ))}
      </div>
    </Modal>
  )
}
