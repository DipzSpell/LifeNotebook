/** The settings dialogs of the Profile page. Each change is saved at once. */
import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Activity, Bell, CalendarCheck, Flame, Heart, Lock, Moon, Plus, Sun, Volume2, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/AppContext'
import { PRO_THEMES } from '../../lib/plans'
import { useNotificationSetup } from '../../hooks/useNotificationSetup'
import { WEEKDAYS, changeSchedule, scheduleText } from '../../lib/habits'
import { isNative, openExactAlarmSettings, showNow } from '../../lib/notifications'
import Field from '../ui/Field'
import Modal from '../ui/Modal'
import { SwitchRow } from '../ui/SettingsList'

export const THEMES = [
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
    <div>
      {/* Add new type row */}
      <div className="flex gap-2 mb-3 items-center">
        <input
          id="settings-new-workout-type"
          type="text"
          value={newType}
          onChange={e => setNewType(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="New workout type"
          placeholder="e.g. Calisthenics, Zumba…"
          maxLength={24}
          className="glass-input flex-1 py-2.5 min-h-[48px]"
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
            <p className="text-sm text-muted italic">No cardio types</p>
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
            <p className="text-sm text-muted italic">No strength types</p>
          )}
        </div>
      </div>

      <p className="text-sm text-muted mt-2 leading-relaxed">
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

function useSetting() {
  const { dispatch } = useApp()
  return (key, value) => dispatch({ type: 'UPDATE_SETTINGS', payload: { [key]: value } })
}

/** Rows that fill the dialog from side to side. */
const Rows = ({ children }) => <div className="-mx-5 divide-y divide-[var(--border-subtle)]">{children}</div>

const GOALS = [
  { key: 'stepGoal', id: 'settings-stepgoal', label: 'Steps a day', start: 8000, min: 500, max: 100000 },
  { key: 'waterGoal', id: 'settings-watergoal', label: 'Glasses of water a day', start: 8, min: 1, max: 30 },
]
const TIMES = [
  { key: 'wakeGoal', id: 'settings-wake', label: 'Wake up at', start: '06:00' },
  { key: 'sleepGoal', id: 'settings-sleep', label: 'Go to sleep at', start: '23:00' },
]

export function Goals({ onClose }) {
  const { settings, habits, dispatch } = useApp()
  const update = useSetting()
  return (
    <Modal isOpen onClose={onClose} title="Goals">
      <div className="grid grid-cols-2 gap-3 items-end">
        {GOALS.map(({ key, id, label, start, min, max }) => (
          <Field
            key={key} id={id} label={label} type="number" inputMode="numeric" min={min} max={max} defaultValue={settings[key] || start}
            onChange={e => { const n = parseInt(e.target.value); if (n >= min && n <= max) update(key, n) }}
            onBlur={e => { const n = parseInt(e.target.value); if (!(n >= min && n <= max)) e.target.value = settings[key] || start }}
          />
        ))}
        {TIMES.map(({ key, id, label, start }) => (
          <Field key={key} id={id} label={label} type="time" defaultValue={settings[key] || start} onChange={e => { if (e.target.value) update(key, e.target.value) }} />
        ))}
      </div>
      {habits.habit_gym && (
        <GymDaysPicker habit={habits.habit_gym} onChange={updates => dispatch({ type: 'UPDATE_HABIT', payload: { id: 'habit_gym', updates } })} />
      )}
    </Modal>
  )
}

export function WorkoutTypes({ onClose, addToast }) {
  const { settings } = useApp()
  return (
    <Modal isOpen onClose={onClose} title="Workout types">
      <WorkoutTypeManager settings={settings} updateSetting={useSetting()} addToast={addToast} />
    </Modal>
  )
}

export function Theme({ onClose }) {
  const { settings, pro } = useApp()
  const navigate = useNavigate()
  const locked = val => pro.locked && PRO_THEMES.includes(val) && val !== settings.theme
  const update = useSetting()
  const theme = settings.theme || 'light'
  return (
    <Modal isOpen onClose={onClose} title="Theme">
      <div className="grid grid-cols-2 gap-3">
        {THEMES.map(({ val, label, colors }) => (
          <button
            key={val} id={`theme-${val}`} aria-pressed={theme === val} onClick={() => locked(val) ? navigate('/plans') : update('theme', val)}
            className={`p-3 rounded-2xl border-2 text-left ${theme === val ? 'border-cyan-400' : 'border-white/10'}`}
          >
            <span className="flex h-10 rounded-lg overflow-hidden mb-2 border border-white/10">
              {colors.map(color => <span key={color} className="flex-1" style={{ background: color }} />)}
            </span>
            <span className="text-sm font-semibold text-white">{label}</span>
            {locked(val) && <span className="flex items-center gap-1 text-sm text-soft"><Lock size={14} aria-hidden="true" /> Pro</span>}
          </button>
        ))}
      </div>
    </Modal>
  )
}

const TRACKERS = [
  { key: 'sleepTrackerEnabled', icon: Moon, tint: 'var(--tint-sleep)', label: 'Sleep', sub: 'Wake and sleep times' },
  { key: 'fitnessTrackerEnabled', icon: Activity, tint: 'var(--tint-steps)', label: 'Fitness', sub: 'Gym days, steps and workouts' },
  { key: 'loveTrackerEnabled', icon: Heart, tint: 'var(--tint-mood)', label: 'Love', sub: 'Private dates and notes, behind a PIN' },
  { key: 'soundEffectsEnabled', icon: Volume2, tint: 'var(--tint-water)', label: 'Sounds', sub: 'Small sounds when you tap' },
]

export function Trackers({ onClose }) {
  const { settings } = useApp()
  const update = useSetting()
  return (
    <Modal isOpen onClose={onClose} title="Trackers and sounds">
      <Rows>
        {TRACKERS.map(({ key, ...row }) => <SwitchRow key={key} id={`switch-${key}`} {...row} value={settings[key] !== false} onChange={on => update(key, on)} />)}
      </Rows>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Turning a tracker off hides it. What you saved in it stays.</p>
    </Modal>
  )
}

function Note({ text, action, onAction }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-2xl" style={{ background: 'var(--bg-glass)' }}>
      <p className="flex-1 text-sm" style={{ color: 'var(--text-secondary)' }}>{text}</p>
      {action && <button type="button" onClick={onAction} className="glass-btn px-4 text-sm font-semibold flex-shrink-0" style={{ color: 'var(--accent)' }}>{action}</button>}
    </div>
  )
}

const REMINDERS = [
  { key: 'morningReminder', icon: Sun, tint: 'var(--tint-steps)', label: 'Morning', sub: 'Every day at 8 AM' },
  { key: 'eveningReminder', icon: Moon, tint: 'var(--tint-sleep)', label: 'Evening', sub: 'Every day at 9 PM' },
  { key: 'streakAlert', icon: Flame, tint: 'var(--tint-mood)', label: 'Streaks', sub: 'At 8 PM, when one is about to break' },
  { key: 'weeklyReminder', icon: CalendarCheck, tint: 'var(--tint-water)', label: 'Weekly review', sub: 'Sundays at 7 PM' },
]

export function Notifications({ onClose, addToast }) {
  const { settings } = useApp()
  const update = useSetting()
  const { permission, exact, enable, problem } = useNotificationSetup(addToast)
  const on = !!settings.notificationsEnabled

  const sendTest = async () => {
    const shown = await showNow({ key: 'test', title: 'LifeNotebook 🔔', body: 'Notifications are working on this device.', path: '/profile' }).catch(() => false)
    addToast(shown ? 'Test sent. Check your notifications' : 'This device could not show it', shown ? 'success' : 'error')
  }

  return (
    <Modal isOpen onClose={onClose} title="Notifications">
      <Rows>
        <SwitchRow
          id="switch-notifications" icon={Bell} tint="var(--tint-tasks)" label="Notifications" sub="Also tells you when a task is due" value={on}
          onChange={next => next ? enable('Notifications are on') : update('notificationsEnabled', false)}
        />
        {/* A reminder can't work with notifications off, so turning it on does both */}
        {REMINDERS.map(({ key, label, ...row }) => (
          <SwitchRow key={key} id={`switch-${key}`} label={label} {...row} value={on && !!settings[key]} onChange={next => next ? enable(`${label} reminder is on`, { [key]: true }) : update(key, false)} />
        ))}
      </Rows>
      {on && permission && permission !== 'granted' && (
        <Note text={permission === 'default' ? 'This device has not been given permission yet.' : problem} action={permission === 'default' && 'Allow'} onAction={() => enable('Notifications are on')} />
      )}
      {on && permission === 'granted' && (
        <>
          {!exact && <Note text="Reminders may come a few minutes late. Allow “Alarms & reminders” for exact timing." action="Allow" onAction={openExactAlarmSettings} />}
          <Note
            text={isNative ? 'Reminders arrive even when the app is closed.' : 'In the browser, reminders arrive only while the app is open. Missed ones show when you open it again.'}
            action="Send test" onAction={sendTest}
          />
        </>
      )}
    </Modal>
  )
}
