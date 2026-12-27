import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useApp } from '../context/AppContext'
import { BADGES, checkBadges, currentRun, metWaterGoal } from '../lib/points'
import { WEEKDAYS, changeSchedule, dayProgress, habitStreak, scheduleText, streakDays } from '../lib/habits'
import Toast, { useToast } from '../components/ui/Toast'
import { useNotificationSetup } from '../hooks/useNotificationSetup'
import { WIDGETS, addWidgetToHome, hasWidget } from '../hooks/useWidget'
import { isNative, openExactAlarmSettings, showNow } from '../lib/notifications'
import Modal from '../components/ui/Modal'
import Logo from '../components/Logo'
import { todayKey, getLast7Days } from '../lib/storage'
import {
  Shield, Bell, Moon, Target,
  LogOut, ChevronRight, Heart, Zap, Award,
  Download, Trash2, Star,
  TrendingUp, Activity,
  Database, Info, Sun, Sliders, Volume2,
  CalendarCheck, Dumbbell, LayoutGrid, X, Plus
} from 'lucide-react'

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
          <p className="text-xs text-soft leading-snug mt-0.5">{badge.desc}</p>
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

function SectionHeader({ icon: Icon, color, title }) {
  return (
    <h3 className="text-base font-bold text-white flex items-center gap-2 mb-3">
      <Icon size={20} className={color} />
      {title}
    </h3>
  )
}

function SettingRow({ icon: Icon, label, sublabel, children, danger }) {
  return (
    <div className={`flex items-center justify-between py-3 border-b last:border-0 ${
      danger ? 'border-red-400/10' : 'border-white/5'
    }`}>
      <div className="flex items-center gap-3">
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
          danger ? 'bg-red-400/15' : 'bg-white/5'
        }`}>
          <Icon size={14} className={danger ? 'text-red-400' : 'text-muted'} />
        </div>
        <div>
          <span className={`text-sm ${danger ? 'text-red-400' : 'text-white'}`}>{label}</span>
          {sublabel && <p className="text-xs text-muted">{sublabel}</p>}
        </div>
      </div>
      {children}
    </div>
  )
}

function Toggle({ value, onChange }) {
  return (
    <button
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={`relative w-11 h-6 flex-shrink-0 rounded-full transition-colors duration-200 ${value ? 'bg-cyan-400' : 'bg-white/25'}`}
    >
      <motion.span
        initial={false}
        animate={{ x: value ? 22 : 4 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className="absolute left-0 top-1 w-4 h-4 rounded-full"
        style={{ background: value ? 'var(--on-accent)' : 'var(--bg-base)' }}
      />
    </button>
  )
}

function NotifNote({ text, action, onAction }) {
  return (
    <div className="flex items-center justify-between gap-3 mt-3 p-3 rounded-xl bg-white/5 border border-white/10">
      <p className="text-xs text-muted leading-relaxed">{text}</p>
      {action && (
        <button type="button" onClick={onAction}
          className="flex-shrink-0 px-3 py-2 rounded-lg text-xs font-semibold text-cyan-400 bg-cyan-400/10 border border-cyan-400/30">
          {action}
        </button>
      )}
    </div>
  )
}

function StatBox({ value, label, tint }) {
  return (
    <div className="p-3" style={{ background: tint, borderRadius: 16, color: 'var(--text-primary)' }}>
      <p className="text-xl font-extrabold leading-tight">{value}</p>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</p>
    </div>
  )
}

const THEMES = [
  { val: 'light', label: 'Light', colors: ['#5B45E0', '#F3F1FF'] },
  { val: 'dark', label: 'Dark', colors: ['#A799FF', '#14121C'] },
  { val: 'system', label: 'Same as device', colors: ['#F3F1FF', '#14121C'] },
  { val: 'midnight', label: 'Midnight gold', colors: ['#F0B429', '#0B0F19'] },
  { val: 'matrix', label: 'Matrix green', colors: ['#22C55E', '#000000'] },
  { val: 'cyberpunk', label: 'Synthwave', colors: ['#EC4899', '#1E0B36'] },
]

// ─── Canonical cardio set — mirrors the one in Fitness.jsx ───────────────────
const CARDIO_TYPES = new Set(['Cardio', 'Running', 'Swimming', 'Cycling'])

const DEFAULT_WORKOUT_TYPES = [
  'Cardio', 'Running', 'Swimming', 'Cycling',
  'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core',
  'Full Body', 'HIIT', 'Yoga', 'Push', 'Pull', 'Mix',
]

function WorkoutTypeManager({ settings, updateSetting, addToast }) {
  const [newType, setNewType] = useState('')
  const types = settings?.workoutTypes?.length ? settings.workoutTypes : DEFAULT_WORKOUT_TYPES

  const handleAdd = () => {
    const trimmed = newType.trim()
    if (!trimmed) return
    const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    if (types.some(t => t.toLowerCase() === capitalized.toLowerCase())) {
      addToast(`"${capitalized}" already exists`, 'error')
      return
    }
    updateSetting('workoutTypes', [...types, capitalized])
    setNewType('')
    addToast(`"${capitalized}" added!`, 'success')
  }

  const handleRemove = (type) => {
    updateSetting('workoutTypes', types.filter(t => t !== type))
    addToast(`"${type}" removed`, 'info')
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleAdd()
  }

  return (
    <div className="pt-2 border-t border-white/5 mt-2">
      {/* Section label */}
      <div className="flex items-center gap-2 mb-3">
        <Dumbbell size={13} className="text-white" />
        <span className="text-xs font-semibold text-white">Workout types</span>
        <span className="text-xs bg-white/8 text-muted rounded-full px-1.5 py-0.5 font-medium">
          {types.length} types
        </span>
      </div>

      {/* Add new type row */}
      <div className="flex gap-2 mb-3 items-center">
        <input
          id="settings-new-workout-type"
          type="text"
          value={newType}
          onChange={e => setNewType(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. Calisthenics, Zumba…"
          maxLength={24}
          className="glass-input text-xs flex-1 py-2.5 min-h-[48px]"
        />
        <motion.button
          id="settings-add-workout-type"
          whileTap={{ scale: 0.93 }}
          onClick={handleAdd}
          disabled={!newType.trim()}
          className="glass-btn glass-btn-accent px-4 min-h-[48px] text-sm font-bold"
        >
          <Plus size={13} />
          Add
        </motion.button>
      </div>

      {/* Cardio types */}
      <div className="mb-3">
        <p className="section-label mb-1.5">
          Cardio
        </p>
        <div className="flex flex-wrap gap-1.5">
          <AnimatePresence>
            {types.filter(t => CARDIO_TYPES.has(t)).map(type => (
              <motion.div
                key={type}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
                className="flex items-center gap-1 pl-3 pr-1 min-h-[40px] rounded-xl text-sm font-medium bg-white/10 text-white"
              >
                {type}
                <button
                  id={`settings-remove-workout-${type.toLowerCase()}`}
                  onClick={() => handleRemove(type)}
                  className="text-soft hover:text-red-400 flex items-center justify-center w-9 h-9"
                  aria-label={`Remove ${type}`}
                >
                  <X size={16} />
                </button>
              </motion.div>
            ))}
            {/* User-added cardio types not in the canonical set won't show here;
                they land in the Strength bucket below */}
          </AnimatePresence>
          {types.filter(t => CARDIO_TYPES.has(t)).length === 0 && (
            <p className="text-xs text-muted italic">No cardio types</p>
          )}
        </div>
      </div>

      {/* Strength / Gym types */}
      <div>
        <p className="section-label mb-1.5">
          Strength and other
        </p>
        <div className="flex flex-wrap gap-1.5">
          <AnimatePresence>
            {types.filter(t => !CARDIO_TYPES.has(t)).map(type => (
              <motion.div
                key={type}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
                className="flex items-center gap-1 pl-3 pr-1 min-h-[40px] rounded-xl text-sm font-medium bg-white/10 text-white"
              >
                {type}
                <button
                  id={`settings-remove-workout-${type.toLowerCase()}`}
                  onClick={() => handleRemove(type)}
                  className="text-soft hover:text-red-400 flex items-center justify-center w-9 h-9"
                  aria-label={`Remove ${type}`}
                >
                  <X size={16} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
          {types.filter(t => !CARDIO_TYPES.has(t)).length === 0 && (
            <p className="text-xs text-muted italic">No strength types</p>
          )}
        </div>
      </div>

      <p className="text-xs text-muted mt-2 leading-relaxed">
        New types show up on the Fitness page.
      </p>
    </div>
  )
}

/** The Gym habit's weekdays; the same plan as "Certain days" on the Habits page. */
function GymDaysPicker({ habit, onChange }) {
  const { schedule } = habit
  const everyDay = WEEKDAYS.map(([day]) => day)
  const days = schedule?.type === 'days' ? schedule.days : schedule ? [] : everyDay

  const toggle = (day) => {
    const next = days.includes(day) ? days.filter(d => d !== day) : [...days, day]
    if (next.length === 0) return // a habit needs at least one day
    onChange(changeSchedule(habit, next.length === 7 ? undefined : { type: 'days', days: next.sort() }))
  }

  return (
    <div>
      <h3 className="section-label mb-2">Gym days</h3>
      <div className="flex flex-wrap gap-2">
        {WEEKDAYS.map(([day, label]) => (
          <button key={day} id={`settings-gym-${day}`} onClick={() => toggle(day)} aria-pressed={days.includes(day)} className="choice">
            {label}
          </button>
        ))}
      </div>
      <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
        {schedule?.type === 'weekly' ? `Now set to ${scheduleText(schedule).toLowerCase()}, on any days.` : 'Other days are rest days for your Gym habit.'}
      </p>
    </div>
  )
}

export default function Profile() {

  const navigate = useNavigate()
  const { user, logout, updateProfile } = useAuth()
  const { dispatch, settings, dailyLogs, habits, todos, totalPoints, pointsHistory, fitnessLogs, resetAppState, loveTracker, notifications, weekGoals, plan } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const theme = settings?.theme || 'light'

  const [editProfile, setEditProfile] = useState(false)
  const [newName, setNewName] = useState(user?.displayName || '')
  const [newAvatar, setNewAvatar] = useState(user?.avatar || '')
  const [showBadges, setShowBadges] = useState(false)
  const [activeSection, setActiveSection] = useState(null)
  const [showClearConfirm, setShowClearConfirm] = useState(false)

  const earned = checkBadges(dailyLogs, habits, todos, totalPoints)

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

  const updateSetting = (key, val) => {
    dispatch({ type: 'UPDATE_SETTINGS', payload: { [key]: val } })
  }

  const notif = useNotificationSetup(addToast)

  const toggleReminder = (key, on, onMessage, offMessage) => {
    // A reminder can't work with notifications off, so turning it on does both
    if (on) return notif.enable(onMessage, { [key]: true })
    updateSetting(key, false)
    addToast(offMessage, 'info')
  }

  const sendTestNotification = async () => {
    const shown = await showNow({
      key: 'test', title: 'LifeNotebook 🔔', body: 'Notifications are working on this device.', path: '/profile',
    }).catch(() => false)
    addToast(shown ? 'Test sent — check your notifications' : 'This device could not show it', shown ? 'success' : 'error')
  }

  // Stats
  const thisWeekPts = getLast7Days().reduce((s, d) => s + (pointsHistory[d] || 0), 0)

  // Days that only hold watch data weren't logged by the user
  const totalDaysLogged = Object.values(dailyLogs).filter(l => l.loggedAt).length
  const gymDaysTotal = Object.values(dailyLogs).filter(l => l.gymStatus === 'done').length

  // Export full data as JSON — lifenotebook_backup.json
  const exportData = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      appVersion: '1.0.0',
      user: {
        displayName: user?.displayName,
        email: user?.email,
        provider: user?.provider,
        uid: user?.uid ? `${user.uid.slice(0, 8)}…` : null, // masked for safety
      },
      dailyLogs,
      habits,
      todos,
      fitnessLogs,
      pointsHistory,
      weekGoals,
      plan,
      settings,
      loveTracker: { ...loveTracker, pin: undefined }, // no PIN hash in exported files
      earnedBadges: earned,
      notifications: notifications || [],
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `lifenotebook_backup.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(a.href)
    addToast('Personal data exported — lifenotebook_backup.json', 'success')
  }

  // Export CSV summary
  const exportCSV = () => {
    const rows = [['Date', 'Gym', 'Mood', 'Water', 'Steps', 'Wake', 'Sleep', 'Points']]
    Object.entries(dailyLogs).sort().forEach(([d, log]) => {
      rows.push([
        d,
        log.gymStatus || '',
        log.mood || '',
        log.waterGlasses || 0,
        log.steps || 0,
        log.wakeTime || '',
        log.sleepTime || '',
        pointsHistory[d] || 0,
      ])
    })
    const csv = rows.map(r => r.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `lifetracker-data-${todayKey()}.csv`
    a.click()
    addToast('CSV exported!', 'success')
  }

  const sections = [
    { id: 'goals', label: 'Goals', icon: Target, color: 'text-cyan-400' },
    { id: 'appearance', label: 'Theme', icon: Moon, color: 'text-cyan-400' },
    { id: 'control-center', label: 'Trackers and sounds', icon: Sliders, color: 'text-cyan-400' },
    { id: 'notifications', label: 'Notifications', icon: Bell, color: 'text-cyan-400' },
    { id: 'privacy', label: 'Privacy', icon: Shield, color: 'text-cyan-400' },
    { id: 'data', label: 'Data', icon: Database, color: 'text-cyan-400' },
    { id: 'about', label: 'About', icon: Info, color: 'text-cyan-400' },
  ]

  return (
    <div className="space-y-4">
      {/* ── Profile Hero ── */}
      <div className="glass-card p-4 sm:p-5">
        <div className="flex items-start gap-4 mb-4">
          {/* Avatar */}
          <div className="relative flex-shrink-0">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.displayName}
                className="w-16 h-16 rounded-2xl object-cover"
                onError={(e) => {
                  e.target.onerror = null
                  e.target.style.display = 'none'
                }}
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-cyan-400 flex items-center justify-center text-2xl font-bold text-on-accent">
                {user?.displayName?.[0]?.toUpperCase() || '?'}
              </div>
            )}
          </div>

          {/* Name + Email */}
          <div className="flex-1 min-w-0">
            {editProfile ? (
              <div className="space-y-2 mt-1">
                <div>
                  <label className="section-label block mb-0.5 font-medium">Display Name</label>
                  <input
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    className="glass-input text-xs w-full py-1.5 px-2"
                    placeholder="Display name"
                  />
                </div>
                <div>
                  <label className="section-label block mb-0.5 font-medium">Avatar URL</label>
                  <input
                    value={newAvatar}
                    onChange={e => setNewAvatar(e.target.value)}
                    className="glass-input text-xs w-full py-1.5 px-2"
                    placeholder="https://example.com/avatar.png"
                  />
                </div>
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={async () => {
                      try {
                        await updateProfile({ displayName: newName, avatarUrl: newAvatar })
                        setEditProfile(false)
                        addToast('Profile updated!', 'success')
                      } catch (err) {
                        addToast(err.message || 'Update failed', 'error')
                      }
                    }}
                    className="glass-btn glass-btn-accent text-xs px-3 py-1.5 flex-1"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setNewName(user?.displayName || '')
                      setNewAvatar(user?.avatar || '')
                      setEditProfile(false)
                    }}
                    className="glass-btn text-xs px-3 py-1.5 flex-1"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h2 className="text-lg font-display font-bold text-white leading-tight">
                  {user?.displayName || 'Champion'}
                </h2>
                <p className="text-xs text-muted truncate">{user?.email}</p>
                <button
                  onClick={() => {
                    setNewName(user?.displayName || '')
                    setNewAvatar(user?.avatar || '')
                    setEditProfile(true)
                  }}
                  className="text-sm font-semibold text-cyan-400 min-h-[32px]"
                >
                  Edit profile
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <StatBox value={totalPoints.toLocaleString()} label="Total points" tint="var(--tint-steps)" />
          <StatBox value={thisWeekPts} label="Points this week" tint="var(--tint-water)" />
          <StatBox value={gymDaysTotal} label="Gym days" tint="var(--tint-tasks)" />
          <StatBox value={totalDaysLogged} label="Days logged" tint="var(--tint-mood)" />
        </div>
      </div>

      {/* ── Achievements ── */}
      <div className="glass-card p-4">
        <button
          id="profile-badges-toggle"
          onClick={() => setShowBadges(!showBadges)}
          aria-expanded={showBadges}
          className="w-full flex items-center justify-between min-h-[32px]"
        >
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Award size={20} className="text-cyan-400" />
            Achievements
            <span className="text-sm font-normal text-soft">{earned.length} of {Object.keys(BADGES).length}</span>
          </h3>
          <ChevronRight
            size={18}
            className={`text-muted transition-transform duration-200 ${showBadges ? 'rotate-90' : ''}`}
          />
        </button>

        <AnimatePresence>
          {showBadges && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 space-y-2 overflow-hidden"
            >
              {Object.values(BADGES).map(b => (
                <BadgeCard key={b.id} badge={b} earned={earned.includes(b.id)} progress={getBadgeProgress(b.id)} />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Quick Links ── */}
      <div className="glass-card p-4">
        <SectionHeader icon={Zap} color="text-cyan-400" title="Go to" />
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Daily log', emoji: '📓', path: '/log' },
            { label: 'Fitness', emoji: '💪', path: '/fitness', enabled: settings?.fitnessTrackerEnabled !== false },
            { label: 'Habits', emoji: '🎯', path: '/habits' },
            { label: 'Stats', emoji: '📊', path: '/stats' },
            { label: 'Tasks', emoji: '✅', path: '/todo' },
            { label: 'Love', emoji: '💕', path: '/love', enabled: settings?.loveTrackerEnabled !== false },
          ].filter(item => item.enabled !== false).map(({ label, emoji, path }) => (
            <button
              key={path}
              onClick={() => navigate(path)}
              className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-[var(--bg-base)]"
            >
              <span className="text-xl">{emoji}</span>
              <span className="text-xs text-soft font-medium text-center leading-tight">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Settings Accordion ── */}
      {sections.map(({ id, label, icon: Icon, color }) => (
        <div key={id} className="glass-card overflow-hidden">
          <button
            onClick={() => setActiveSection(activeSection === id ? null : id)}
            aria-expanded={activeSection === id}
            className="w-full flex items-center justify-between p-4 min-h-[56px]"
          >
            <span className="text-base font-bold text-white flex items-center gap-2">
              <Icon size={20} className={color} />
              {label}
            </span>
            <ChevronRight
              size={18}
              className={`text-muted transition-transform duration-200 ${activeSection === id ? 'rotate-90' : ''}`}
            />
          </button>

          <AnimatePresence>
            {activeSection === id && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4 border-t border-white/5 pt-3">

                  {/* ── GOALS ── */}
                  {id === 'goals' && (
                    <div className="space-y-3">
                      <div>
                        <label className="section-label block mb-1">Daily steps</label>
                        <input
                          id="settings-stepgoal"
                          type="number"
                          defaultValue={settings.stepGoal || 8000}
                          onBlur={e => {
                            updateSetting('stepGoal', parseInt(e.target.value) || 8000)
                            addToast('Step goal updated!', 'success')
                          }}
                          className="glass-input text-sm"
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">Daily water (glasses)</label>
                        <input
                          id="settings-watergoal"
                          type="number"
                          defaultValue={settings.waterGoal || 8}
                          onBlur={e => {
                            updateSetting('waterGoal', parseInt(e.target.value) || 8)
                            addToast('Water goal updated!', 'success')
                          }}
                          className="glass-input text-sm"
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">Wake up at</label>
                        <input
                          id="settings-wake"
                          type="time"
                          defaultValue={settings.wakeGoal || '06:00'}
                          onBlur={e => {
                            updateSetting('wakeGoal', e.target.value)
                            addToast('Wake goal updated!', 'success')
                          }}
                          className="glass-input text-sm"
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">Go to sleep at</label>
                        <input
                          id="settings-sleep"
                          type="time"
                          defaultValue={settings.sleepGoal || '23:00'}
                          onBlur={e => {
                            updateSetting('sleepGoal', e.target.value)
                            addToast('Sleep goal updated!', 'success')
                          }}
                          className="glass-input text-sm"
                        />
                      </div>
                      {habits.habit_gym && (
                        <GymDaysPicker
                          habit={habits.habit_gym}
                          onChange={updates => dispatch({ type: 'UPDATE_HABIT', payload: { id: 'habit_gym', updates } })}
                        />
                      )}

                      {/* ── Workout types ── */}
                      <WorkoutTypeManager
                        settings={settings}
                        updateSetting={updateSetting}
                        addToast={addToast}
                      />
                    </div>
                  )}

                  {/* ── APPEARANCE & THEME ── */}
                  {id === 'appearance' && (
                    <div className="space-y-3">
                      <p className="text-xs text-muted mb-3">
                        Pick the colours you like.
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        {THEMES.map(({ val, label, colors }) => (
                          <button
                            key={val}
                            aria-pressed={theme === val}
                            onClick={() => updateSetting('theme', val)}
                            className={`p-3 rounded-2xl border-2 text-left ${theme === val ? 'border-cyan-400' : 'border-white/10'}`}
                          >
                            <span className="flex h-8 rounded-lg overflow-hidden mb-2 border border-white/10">
                              {colors.map(color => <span key={color} className="flex-1" style={{ background: color }} />)}
                            </span>
                            <span className="text-sm font-semibold text-white">{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ── CONTROL CENTER ── */}
                  {id === 'control-center' && (
                    <div className="space-y-1">
                      {hasWidget && (
                        <div className="pb-3 border-b border-white/5">
                          <div>
                            <SettingRow
                              icon={LayoutGrid}
                              label="Home screen widgets"
                              sublabel="Tick things off without opening the app. Tap one to add it."
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {WIDGETS.map(([widget, name]) => (
                              <button
                                key={widget}
                                id={`add-widget-${widget}`}
                                className="glass-btn px-4 text-sm"
                                onClick={async () => {
                                  const asked = await addWidgetToHome(widget).catch(() => false)
                                  if (!asked) addToast('Hold an empty spot on your home screen, tap Widgets, then LNbook.', 'info')
                                }}
                              >
                                <Plus size={16} aria-hidden="true" /> {name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <SettingRow
                        icon={Moon}
                        label="Sleep Tracker"
                        sublabel="Track wake/sleep times and goals"
                      >
                        <Toggle
                          value={settings.sleepTrackerEnabled !== false}
                          onChange={v => {
                            updateSetting('sleepTrackerEnabled', v)
                            addToast(v ? 'Sleep Tracker enabled!' : 'Sleep Tracker disabled', 'info')
                          }}
                        />
                      </SettingRow>
                      <SettingRow
                        icon={Heart}
                        label="Love Tracker"
                        sublabel="PIN-protected private journal & dates"
                      >
                        <Toggle
                          value={settings.loveTrackerEnabled !== false}
                          onChange={v => {
                            updateSetting('loveTrackerEnabled', v)
                            addToast(v ? 'Love Tracker enabled!' : 'Love Tracker disabled', 'info')
                          }}
                        />
                      </SettingRow>
                      <SettingRow
                        icon={Activity}
                        label="Fitness Tracker"
                        sublabel="Track gym days, steps, and exercises"
                      >
                        <Toggle
                          value={settings.fitnessTrackerEnabled !== false}
                          onChange={v => {
                            updateSetting('fitnessTrackerEnabled', v)
                            addToast(v ? 'Fitness Tracker enabled!' : 'Fitness Tracker disabled', 'info')
                          }}
                        />
                      </SettingRow>
                      <SettingRow
                        icon={Volume2}
                        label="Sounds"
                        sublabel="Small sounds when you tap"
                      >
                        <Toggle
                          value={settings.soundEffectsEnabled !== false}
                          onChange={v => {
                            updateSetting('soundEffectsEnabled', v)
                            addToast(v ? 'UI Sounds enabled!' : 'UI Sounds disabled', 'info')
                          }}
                        />
                      </SettingRow>
                    </div>
                  )}

                  {/* ── NOTIFICATIONS ── */}
                  {id === 'notifications' && (
                    <div className="space-y-1">
                      <SettingRow
                        icon={Bell}
                        label="Notifications"
                        sublabel="Reminds you when a task is due"
                      >
                        <Toggle
                          value={settings.notificationsEnabled || false}
                          onChange={v => {
                            if (v) return notif.enable('Notifications enabled!')
                            updateSetting('notificationsEnabled', false)
                            addToast('All reminders are off', 'info')
                          }}
                        />
                      </SettingRow>
                      <SettingRow icon={Sun} label="Morning Reminder" sublabel="Daily log reminder at 8 AM">
                        <Toggle
                          value={!!(settings.notificationsEnabled && settings.morningReminder)}
                          onChange={v => toggleReminder('morningReminder', v, 'Morning reminder on!', 'Morning reminder off')}
                        />
                      </SettingRow>
                      <SettingRow icon={Moon} label="Evening Reminder" sublabel="Daily log reminder at 9 PM">
                        <Toggle
                          value={!!(settings.notificationsEnabled && settings.eveningReminder)}
                          onChange={v => toggleReminder('eveningReminder', v, 'Evening reminder on!', 'Evening reminder off')}
                        />
                      </SettingRow>
                      <SettingRow icon={Activity} label="Streak Alert" sublabel="At 8 PM, if a streak is about to break">
                        <Toggle
                          value={!!(settings.notificationsEnabled && settings.streakAlert)}
                          onChange={v => toggleReminder('streakAlert', v, 'Streak alerts on!', 'Streak alerts off')}
                        />
                      </SettingRow>

                      <SettingRow icon={CalendarCheck} label="Weekly Review" sublabel="Sundays at 7 PM">
                        <Toggle
                          value={!!(settings.notificationsEnabled && settings.weeklyReminder)}
                          onChange={v => toggleReminder('weeklyReminder', v, 'Weekly review reminder on!', 'Weekly review reminder off')}
                        />
                      </SettingRow>

                      {settings.notificationsEnabled && notif.permission && notif.permission !== 'granted' && (
                        <NotifNote text={notif.permission === 'default'
                          ? 'This device has not been given permission yet.' : notif.problem}
                          action={notif.permission === 'default' && 'Allow'}
                          onAction={() => notif.enable('Notifications enabled!')} />
                      )}
                      {settings.notificationsEnabled && notif.permission === 'granted' && (
                        <>
                          {!notif.exact && (
                            <NotifNote text="Reminders may come a few minutes late. Allow “Alarms & reminders” for exact timing."
                              action="Allow" onAction={openExactAlarmSettings} />
                          )}
                          <NotifNote text={isNative
                            ? 'Reminders arrive even when the app is closed.'
                            : 'In the browser, reminders arrive only while the app is open. Missed ones show when you open it again.'}
                            action="Send test" onAction={sendTestNotification} />
                        </>
                      )}
                    </div>
                  )}

                  {/* ── PRIVACY & SECURITY ── */}
                  {id === 'privacy' && (
                    <div className="space-y-4">

                      {/* Section intro */}
                      <div className="flex items-start gap-3 p-3 rounded-xl bg-[var(--tint-tasks)]">
                        <div className="w-8 h-8 rounded-xl bg-lime-400/20 border border-lime-400/30 flex items-center justify-center flex-shrink-0">
                          <Shield size={15} className="text-white" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-white leading-tight">Your data</p>
                          <p className="text-xs text-muted mt-0.5 leading-relaxed">
                            Your data is saved to your account, so it is there on every device you sign in on. You can export or delete it at any time.
                          </p>
                        </div>
                      </div>

                      {/* ── 1. Export My Data ── */}
                      <div>
                        <p className="section-label mb-2">Export</p>
                        <button
                          id="privacy-export-json"
                          onClick={exportData}
                          className="w-full flex items-center gap-3 p-3.5 rounded-xl
                                     bg-white/5 hover:bg-white/10
                                     transition-all duration-200 active:scale-[0.98] group"
                        >
                          <div className="w-9 h-9 rounded-xl bg-lime-400/20 border border-lime-400/30 flex items-center justify-center flex-shrink-0 group-hover:bg-lime-400/30 transition-colors">
                            <Download size={16} className="text-white" />
                          </div>
                          <div className="text-left flex-1">
                            <p className="text-sm font-semibold text-white">Export everything</p>
                            <p className="text-xs text-muted">
                              Downloads <span className="text-white font-mono">lifenotebook_backup.json</span> — habits, logs, tasks, all
                            </p>
                          </div>
                          <ChevronRight size={14} className="text-muted group-hover:text-white transition-colors" />
                        </button>
                      </div>

                      {/* ── 3. Session Info + Log out ── */}
                      <div>
                        <p className="section-label mb-2">Account</p>
                        <div className="rounded-xl border border-white/8 bg-white/5 p-4 space-y-3">
                          {/* Session identity */}
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-lg flex-shrink-0">
                              {user?.avatar ? (
                                <img src={user.avatar} className="w-10 h-10 rounded-xl object-cover" alt="avatar" />
                              ) : (
                                <span className="text-lg">{user?.displayName?.[0]?.toUpperCase() || '?'}</span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-white truncate">{user?.displayName || 'User'}</p>
                              <p className="text-xs text-muted truncate">
                                {user?.email
                                  ? user.email.replace(/(.{2}).+(@.+)/, '$1••••$2')
                                  : 'No email on file'
                                }
                              </p>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
                                <span className="text-xs text-white font-medium">Signed in</span>
                                <span className="text-xs text-muted">·</span>
                                <span className="text-xs text-muted capitalize">{user?.provider || 'email'} auth</span>
                              </div>
                            </div>
                          </div>

                          {/* Divider */}
                          <div className="h-px bg-white/5" />

                          {/* Log out button */}
                          <button
                            id="privacy-secure-logout"
                            onClick={async () => {
                              try {
                                await logout()
                                addToast('Logged out', 'success')
                              } catch (err) {
                                addToast(err.message || 'Logout failed. Please try again.', 'error')
                              }
                            }}
                            className="w-full flex items-center justify-center gap-2.5 py-2.5 rounded-xl
                                       border border-red-400/40 bg-[var(--bg-base)]
                                       text-red-400 text-xs font-semibold
                                       hover:bg-red-400/15 hover:border-red-400/50
                                       transition-all duration-200 active:scale-[0.98] group"
                          >
                            <LogOut size={14} className="group-hover:translate-x-[-2px] transition-transform" />
                            Log out
                          </button>
                        </div>
                      </div>

                    </div>
                  )}

                  {/* ── DATA ── */}
                  {id === 'data' && (
                    <div className="space-y-3">
                      <p className="text-xs text-muted mb-3">
                        Your data is saved to your account. Export a copy whenever you like.
                      </p>
                      <button
                        onClick={exportData}
                        className="w-full flex items-center gap-3 p-3 rounded-xl bg-cyan-400/10 border border-cyan-400/20
                                   hover:bg-cyan-400/20 transition-all active:scale-95"
                      >
                        <Download size={15} className="text-cyan-400" />
                        <div className="text-left">
                          <p className="text-sm font-medium text-white">Export everything</p>
                          <p className="text-xs text-muted">A backup file (JSON)</p>
                        </div>
                      </button>
                      <button
                        onClick={exportCSV}
                        className="w-full flex items-center gap-3 p-3 rounded-xl bg-cyan-400/10 border border-cyan-400/20
                                   hover:bg-cyan-400/20 transition-all active:scale-95"
                      >
                        <TrendingUp size={15} className="text-cyan-400" />
                        <div className="text-left">
                          <p className="text-sm font-medium text-white">Export daily logs</p>
                          <p className="text-xs text-muted">A spreadsheet (CSV)</p>
                        </div>
                      </button>

                      {/* Storage Info */}
                      <div className="bg-white/5 rounded-xl p-3 mt-2">
                        <p className="text-xs font-medium text-white mb-2">Data summary</p>
                        <div className="space-y-1">
                          {[
                            { label: 'Days logged', val: totalDaysLogged },
                            { label: 'Fitness logs', val: Object.keys(fitnessLogs).length },
                            { label: 'Habits', val: Object.keys(habits).length },
                            { label: 'Tasks', val: todos.length },
                          ].map(({ label, val }) => (
                            <div key={label} className="flex justify-between">
                              <span className="text-xs text-muted">{label}</span>
                              <span className="text-xs text-white font-medium">{val}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        onClick={() => setShowClearConfirm(true)}
                        className="w-full flex items-center gap-3 p-3 rounded-xl border border-red-400/40
                                   hover:bg-red-400/15 transition-all active:scale-95"
                      >
                        <Trash2 size={15} className="text-red-400" />
                        <div className="text-left">
                          <p className="text-sm font-medium text-red-400">Delete all data</p>
                          <p className="text-xs text-muted">This can’t be undone</p>
                        </div>
                      </button>
                    </div>
                  )}

                  {/* ── ABOUT ── */}
                  {id === 'about' && (
                    <div className="space-y-3">
                      <div className="text-center py-2">
                        <Logo size={48} className="rounded-2xl mx-auto mb-3 shadow-lg" />
                        <p className="text-sm font-bold text-white">LifeNotebook</p>
                        <p className="text-xs text-muted">Version 1.0.0</p>
                        <p className="text-xs text-muted mt-1">Your day, in one place</p>
                      </div>
                      <div className="space-y-1">
                        {[
                          { label: 'Built with', val: 'React + Vite + Supabase' },
                          { label: 'Storage', val: 'Supabase (Cloud Synced)' },
                          { label: 'Auth', val: 'Google OAuth + Email' },
                          { label: 'PWA', val: 'Installable on Mobile' },
                        ].map(({ label, val }) => (
                          <div key={label} className="flex justify-between py-2 border-b border-white/5 last:border-0">
                            <span className="text-xs text-muted">{label}</span>
                            <span className="text-xs text-soft">{val}</span>
                          </div>
                        ))}
                      </div>
                      <div className="bg-cyan-400/10 border border-cyan-400/20 rounded-xl p-3">
                        <p className="text-xs text-cyan-400 font-medium mb-1">Install as an app</p>
                        <p className="text-xs text-muted leading-relaxed">
                          On iOS: tap Share → Add to Home Screen{'\n'}
                          On Android: tap Menu → Install App
                        </p>
                      </div>
                    </div>
                  )}

                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}


      <Modal
        isOpen={showClearConfirm} onClose={() => setShowClearConfirm(false)} title="Delete all your data?"
        footer={
          <>
            <button onClick={() => setShowClearConfirm(false)} className="glass-btn flex-1 text-sm font-semibold">Cancel</button>
            <button
              onClick={async () => {
                try {
                  await resetAppState()
                  setShowClearConfirm(false)
                  addToast('All your data was deleted', 'success')
                } catch {
                  addToast('Could not delete your data. Please try again.', 'error')
                }
              }}
              className="flex-1 min-h-[44px] rounded-2xl text-sm font-bold"
              style={{ background: 'var(--danger)', color: 'var(--on-accent)' }}
            >
              Delete everything
            </button>
          </>
        }
      >
        <p className="text-[15px] text-soft leading-relaxed">
          Your logs, habits, tasks and points are deleted from this device and from your account. This can’t be undone.
        </p>
      </Modal>
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
