/**
 * Habits.jsx — this week at a glance, then today's habits by time of day.
 *
 * timeOfDay is stored on habits made since the field exists; older ones are
 * placed by CATEGORY_TIME_FALLBACK, for display only.
 */
import { useState } from 'react'
import { format } from 'date-fns'
import { useApp } from '../context/AppContext'
import { useQuickActions } from '../hooks/useQuickActions'
import { todayKey, dateKey } from '../lib/storage'
import CheckCircle from '../components/ui/CheckCircle'
import Modal from '../components/ui/Modal'
import HabitNote from '../components/HabitNote'
import {
  FREEZES_PER_MONTH, WEEKDAYS, changeSchedule, dayProgress, isRestDay, scheduleText,
} from '../lib/habits'
import { Plus, Pencil, Snowflake, Trash2, Check, X, SkipForward } from 'lucide-react'

const HABIT_ICONS = ['🏋️','🚶','📚','🧘','💧','😴','🎯','💪','🥗','✍️','🎵','🏃','🧹','💊','🛁','☀️','🌙','🤸','🎨','🎮']
const HABIT_CATEGORIES = ['fitness', 'mind', 'health', 'productivity', 'social', 'other']

/* ── Time-of-day grouping ─────────────────────────────────────────────────── */
const TIME_GROUPS = [
  { id: 'morning',   label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening',   label: 'Evening' },
]

// UI-only fallback for habits created before the timeOfDay field existed.
const CATEGORY_TIME_FALLBACK = {
  fitness: 'morning',
  health: 'morning',
  productivity: 'afternoon',
  other: 'afternoon',
  mind: 'evening',
  social: 'evening',
}

const timeGroupOf = h => h.timeOfDay || CATEGORY_TIME_FALLBACK[h.category] || 'afternoon'

/* ─────────────────────────────────────────────────────────────────────────────
   HABIT FORM — add a new habit, or change one
───────────────────────────────────────────────────────────────────────────── */
const FREQUENCIES = [
  { id: 'daily',  label: 'Every day' },
  { id: 'days',   label: 'Certain days' },
  { id: 'weekly', label: 'Times a week' },
]

const formFor = (habit) => ({
  name: habit?.name || '',
  icon: habit?.icon || '🎯',
  type: habit?.type || 'good',
  category: habit?.category || 'other',
  timeOfDay: habit ? timeGroupOf(habit) : 'morning',
  frequency: habit?.schedule?.type || 'daily',
  days: habit?.schedule?.days || [1, 3, 5],
  times: habit?.schedule?.times || 3,
})

/** All seven days is simply "every day", which is stored as no schedule. */
function scheduleFrom({ type, frequency, days, times }) {
  if (type === 'bad') return undefined
  if (frequency === 'weekly') return { type: 'weekly', times }
  if (frequency === 'days' && days.length < 7) return { type: 'days', days: [...days].sort() }
  return undefined
}

/** Mount with a new `key` per habit: the form starts from the habit's values. */
function HabitModal({ habit, isOpen, onClose }) {
  const { dispatch } = useApp()
  const [form, setForm] = useState(() => formFor(habit))
  const valid = form.name.trim() && !(form.type === 'good' && form.frequency === 'days' && form.days.length === 0)

  const handleSave = () => {
    if (!valid) return
    const { type, icon, category, timeOfDay } = form
    const fields = { name: form.name.trim(), icon, category, timeOfDay }
    const schedule = scheduleFrom(form)
    if (habit) {
      dispatch({ type: 'UPDATE_HABIT', payload: { id: habit.id, updates: { ...fields, ...changeSchedule(habit, schedule) } } })
    } else {
      dispatch({
        type: 'ADD_HABIT',
        payload: { id: `habit_${Date.now()}`, ...fields, type, schedule, entries: {}, createdAt: new Date().toISOString() },
      })
    }
    onClose()
  }

  const deleteHabit = () => {
    if (confirm(`Delete "${habit.name}"? All history will be lost.`)) {
      onClose()
      dispatch({ type: 'DELETE_HABIT', payload: habit.id })
    }
  }

  const toggleDay = (day) => setForm(f => ({
    ...f, days: f.days.includes(day) ? f.days.filter(d => d !== day) : [...f.days, day],
  }))

  const footer = (
    <>
      <button type="button" onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
      <button
        id="habit-add-confirm" onClick={handleSave} disabled={!valid}
        className="glass-btn glass-btn-accent flex-1 font-bold"
      >
        Save habit
      </button>
    </>
  )

  const choice = (key, val, id, label) => (
    <button
      key={val} type="button" id={id} aria-pressed={form[key] === val} className="choice"
      onClick={() => setForm(f => ({ ...f, [key]: val }))}
    >
      {label[0].toUpperCase() + label.slice(1)}
    </button>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={habit ? 'Edit habit' : 'New habit'} footer={footer}>
      <div>
        <label htmlFor="habit-name" className="section-label block mb-1.5">Name</label>
        <input id="habit-name" type="text" placeholder="e.g. Read 20 minutes"
          value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          className="glass-input" />
      </div>

      <div>
        <h3 className="section-label mb-2">Icon</h3>
        <div className="grid grid-cols-5 sm:grid-cols-7 gap-2">
          {HABIT_ICONS.map(icon => (
            <button key={icon} type="button" id={`habit-icon-${icon}`} aria-label={`Icon ${icon}`}
              aria-pressed={form.icon === icon}
              onClick={() => setForm(f => ({ ...f, icon }))}
              className="h-12 rounded-xl text-2xl"
              style={{ background: 'var(--bg-glass)', boxShadow: form.icon === icon ? 'inset 0 0 0 2px var(--accent)' : 'none' }}>
              {icon}
            </button>
          ))}
        </div>
      </div>

      {/* Fixed once made: the days already logged mean something else for each */}
      {!habit && (
        <div>
          <h3 className="section-label mb-2">Do you want to build it or stop it?</h3>
          <div className="flex flex-wrap gap-2">
            {choice('type', 'good', 'habit-type-good', 'Build it')}
            {choice('type', 'bad', 'habit-type-bad', 'Stop it')}
          </div>
        </div>
      )}

      {form.type === 'good' && (
        <div>
          <h3 className="section-label mb-2">How often?</h3>
          <div className="flex flex-wrap gap-2">
            {FREQUENCIES.map(({ id, label }) => choice('frequency', id, `habit-freq-${id}`, label))}
          </div>
          {form.frequency === 'days' && (
            <div className="grid grid-cols-7 gap-1.5 mt-3">
              {WEEKDAYS.map(([day, label]) => (
                <button
                  key={day} type="button" id={`habit-day-${day}`} aria-pressed={form.days.includes(day)}
                  onClick={() => toggleDay(day)} className="choice" style={{ padding: 0 }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {form.frequency === 'weekly' && (
            <div className="grid grid-cols-6 gap-1.5 mt-3">
              {[1, 2, 3, 4, 5, 6].map(n => (
                <button
                  key={n} type="button" id={`habit-times-${n}`} aria-pressed={form.times === n} aria-label={scheduleText({ type: 'weekly', times: n })}
                  onClick={() => setForm(f => ({ ...f, times: n }))} className="choice" style={{ padding: 0 }}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          {form.frequency !== 'daily' && (
            <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
              {form.frequency === 'weekly'
                ? 'Any days you like, Monday to Sunday. The streak counts weeks.'
                : form.days.length ? 'Other days are rest days and never break the streak.' : 'Pick at least one day.'}
            </p>
          )}
        </div>
      )}

      <div>
        <h3 className="section-label mb-2">Time of day</h3>
        <div className="flex flex-wrap gap-2">
          {TIME_GROUPS.map(({ id, label }) => choice('timeOfDay', id, `habit-time-${id}`, label))}
        </div>
      </div>

      <div>
        <h3 className="section-label mb-2">Category</h3>
        <div className="flex flex-wrap gap-2">
          {HABIT_CATEGORIES.map(cat => choice('category', cat, `habit-cat-${cat}`, cat))}
        </div>
      </div>

      {habit && (
        <button type="button" id="habit-delete" onClick={deleteHabit} className="glass-btn w-full font-semibold" style={{ color: 'var(--danger)' }}>
          <Trash2 size={17} /> Delete habit
        </button>
      )}
    </Modal>
  )
}

/* Seven days; a day fills up with the share of habits done on it */
function WeekStrip({ goodHabits }) {
  const today = todayKey()
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - i))
    const key = dateKey(date)
    return { date, key, ...dayProgress(goodHabits, key) }
  })
  const possible = days.reduce((sum, d) => sum + d.total, 0)
  const pct = possible ? Math.round((days.reduce((sum, d) => sum + d.done, 0) / possible) * 100) : 0

  return (
    <section className="glass-card p-4 sm:p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>This week</h2>
        <span className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>{pct}% done</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-3">
        {days.map(({ date, key, done, total }) => {
          const share = total ? done / total : 0
          const isToday = key === today
          return (
            <div key={key} className="flex flex-col items-center gap-1.5" title={`${format(date, 'EEEE')}: ${total ? `${done} of ${total}` : 'nothing planned'}`}>
              <span className="text-xs" style={{ color: isToday ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: isToday ? 700 : 500 }}>
                {format(date, 'EEE')}
              </span>
              <div className="relative w-full h-14 rounded-xl overflow-hidden" style={{ background: 'var(--bg-glass)' }}>
                <div className="absolute inset-x-0 bottom-0 transition-[height] duration-300" style={{ height: `${share * 100}%`, background: 'var(--accent)' }} />
                {share === 1 && (
                  <Check size={18} strokeWidth={3} className="absolute inset-0 m-auto" style={{ color: 'var(--on-accent)' }} />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function SmallButton({ id, label, pressed, onClick, children }) {
  return (
    <button
      id={id} title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}
      className="w-9 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
      style={{
        background: pressed ? 'var(--bg-glass)' : 'transparent',
        color: pressed ? 'var(--text-primary)' : 'var(--text-muted)',
      }}
    >
      {children}
    </button>
  )
}

function HabitRow({ habit, onEdit }) {
  const { logHabit } = useQuickActions()
  const status = habit.entries?.[todayKey()]?.status
  const isBad = habit.type === 'bad'
  const goal = isBad ? 'clean' : 'done'
  const checked = status === goal
  const toggle = (value) => logHabit(habit, status === value ? null : value)

  const note = {
    skipped: 'Skipped today',
    failed: 'Missed today',
    done: isBad ? 'Slipped today' : null,
  }[status]

  return (
    <li className="flex items-center gap-1">
      <button
        id={`habit-${habit.id}-${goal}`}
        role="checkbox" aria-checked={checked}
        title={isBad ? 'Avoided today' : 'Done today'}
        onClick={() => toggle(goal)}
        className="flex-1 min-w-0 flex items-center gap-3 min-h-[60px] text-left"
      >
        <CheckCircle checked={checked} size={34} />
        <span className="w-8 text-center text-2xl leading-none flex-shrink-0" aria-hidden="true">{habit.icon}</span>
        <span className="min-w-0">
          <span className="block text-base font-semibold break-words leading-snug" style={{ color: 'var(--text-primary)' }}>{habit.name}</span>
          {note && <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>{note}</span>}
          <HabitNote habit={habit} showFreezes fallback={note ? null : scheduleText(habit.schedule)} />
        </span>
      </button>

      {isBad ? (
        <SmallButton id={`habit-${habit.id}-done`} label="Slipped today" pressed={status === 'done'} onClick={() => toggle('done')}>
          <X size={18} />
        </SmallButton>
      ) : (
        <>
          <SmallButton id={`habit-${habit.id}-skip`} label="Skip today" pressed={status === 'skipped'} onClick={() => toggle('skipped')}>
            <SkipForward size={17} />
          </SmallButton>
          <SmallButton id={`habit-${habit.id}-fail`} label="Missed today" pressed={status === 'failed'} onClick={() => toggle('failed')}>
            <X size={18} />
          </SmallButton>
        </>
      )}
      <SmallButton id={`habit-${habit.id}-edit`} label={`Edit ${habit.name}`} onClick={onEdit}>
        <Pencil size={16} />
      </SmallButton>
    </li>
  )
}

export default function Habits() {
  const { habits } = useApp()
  // `key` changes on every opening, so the form always starts fresh
  const [modal, setModal] = useState({ open: false, habit: null, key: 0 })
  const openModal = (habit = null) => setModal(m => ({ open: true, habit, key: m.key + 1 }))
  const [tab, setTab] = useState('good')

  const goodHabits = Object.values(habits).filter(h => h.type === 'good')
  const badHabits = Object.values(habits).filter(h => h.type === 'bad')
  const shown = tab === 'good' ? goodHabits : badHabits

  const resting = shown.filter(h => isRestDay(h, todayKey()))
  const grouped = [
    ...TIME_GROUPS.map(g => ({ ...g, items: shown.filter(h => timeGroupOf(h) === g.id && !resting.includes(h)) })),
    { id: 'rest', label: 'Not needed today', items: resting },
  ].filter(g => g.items.length > 0)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Habits</h1>
        <button id="habit-add-btn" onClick={() => openModal()} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
          <Plus size={18} strokeWidth={2.5} /> New
        </button>
      </div>

      <WeekStrip goodHabits={goodHabits} />

      <div className="segmented">
        <button id="habits-tab-good" aria-pressed={tab === 'good'} onClick={() => setTab('good')}>Building ({goodHabits.length})</button>
        <button id="habits-tab-bad" aria-pressed={tab === 'bad'} onClick={() => setTab('bad')}>Stopping ({badHabits.length})</button>
      </div>

      {shown.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <p className="text-base mb-4" style={{ color: 'var(--text-secondary)' }}>
            {tab === 'good' ? 'Start with one small habit you can keep up.' : 'Add something you want to do less of.'}
          </p>
          <button id="habit-add-empty-btn" onClick={() => openModal()} className="glass-btn glass-btn-accent px-5 text-sm font-bold">
            <Plus size={18} /> Add a habit
          </button>
        </div>
      ) : (
        grouped.map(group => (
          <section key={group.id} className="glass-card px-4 pt-4 pb-2">
            <h2 className="section-label">{group.label}</h2>
            <ul>{group.items.map(h => <HabitRow key={h.id} habit={h} onEdit={() => openModal(h)} />)}</ul>
          </section>
        ))
      )}

      {shown.length > 0 && (
        <p className="flex items-start gap-2 px-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          <Snowflake size={16} className="flex-shrink-0 mt-0.5" />
          Missed a day? Each habit has {FREEZES_PER_MONTH} streak freezes a month, used on their own to keep the streak alive.
        </p>
      )}

      <HabitModal
        key={modal.key} habit={modal.habit} isOpen={modal.open}
        onClose={() => setModal(m => ({ ...m, open: false }))}
      />
    </div>
  )
}
