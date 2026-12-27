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
import { Plus, Flame, Trash2, Check, X, SkipForward } from 'lucide-react'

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
   ADD HABIT MODAL
───────────────────────────────────────────────────────────────────────────── */
function AddHabitModal({ isOpen, onClose }) {
  const { dispatch } = useApp()
  const [form, setForm] = useState({ name: '', icon: '🎯', type: 'good', category: 'other', timeOfDay: 'morning' })

  const handleAdd = () => {
    if (!form.name.trim()) return
    const id = `habit_${Date.now()}`
    dispatch({
      type: 'ADD_HABIT',
      payload: { id, ...form, entries: {}, createdAt: new Date().toISOString() },
    })
    setForm({ name: '', icon: '🎯', type: 'good', category: 'other', timeOfDay: 'morning' })
    onClose()
  }

  const footer = (
    <>
      <button type="button" onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
      <button
        id="habit-add-confirm" onClick={handleAdd} disabled={!form.name.trim()}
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
    <Modal isOpen={isOpen} onClose={onClose} title="New habit" footer={footer}>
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

      <div>
        <h3 className="section-label mb-2">Do you want to build it or stop it?</h3>
        <div className="flex flex-wrap gap-2">
          {choice('type', 'good', 'habit-type-good', 'Build it')}
          {choice('type', 'bad', 'habit-type-bad', 'Stop it')}
        </div>
      </div>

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
    return { date, key, done: goodHabits.filter(h => h.entries?.[key]?.status === 'done').length }
  })
  const possible = goodHabits.length * 7
  const pct = possible ? Math.round((days.reduce((sum, d) => sum + d.done, 0) / possible) * 100) : 0

  return (
    <section className="glass-card p-4 sm:p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>This week</h2>
        <span className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>{pct}% done</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-3">
        {days.map(({ date, key, done }) => {
          const share = goodHabits.length ? done / goodHabits.length : 0
          const isToday = key === today
          return (
            <div key={key} className="flex flex-col items-center gap-1.5" title={`${format(date, 'EEEE')}: ${done} of ${goodHabits.length}`}>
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

function HabitRow({ habit }) {
  const { dispatch, getHabitStreak } = useApp()
  const { logHabit } = useQuickActions()
  const status = habit.entries?.[todayKey()]?.status
  const streak = getHabitStreak(habit.id)
  const isBad = habit.type === 'bad'
  const goal = isBad ? 'clean' : 'done'
  const checked = status === goal
  const toggle = (value) => logHabit(habit, status === value ? null : value)

  const note = {
    skipped: 'Skipped today',
    failed: 'Missed today',
    done: isBad ? 'Slipped today' : null,
  }[status]

  const deleteHabit = () => {
    if (confirm(`Delete "${habit.name}"? All history will be lost.`)) {
      dispatch({ type: 'DELETE_HABIT', payload: habit.id })
    }
  }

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
          <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {note || (streak > 0
              ? <><Flame size={13} /> {streak} {streak === 1 ? 'day' : 'days'}</>
              : <span className="capitalize">{habit.category}</span>)}
          </span>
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
      <SmallButton label={`Delete ${habit.name}`} onClick={deleteHabit}>
        <Trash2 size={16} />
      </SmallButton>
    </li>
  )
}

export default function Habits() {
  const { habits } = useApp()
  const [addOpen, setAddOpen] = useState(false)
  const [tab, setTab] = useState('good')

  const goodHabits = Object.values(habits).filter(h => h.type === 'good')
  const badHabits = Object.values(habits).filter(h => h.type === 'bad')
  const shown = tab === 'good' ? goodHabits : badHabits

  const grouped = TIME_GROUPS
    .map(g => ({ ...g, items: shown.filter(h => timeGroupOf(h) === g.id) }))
    .filter(g => g.items.length > 0)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Habits</h1>
        <button id="habit-add-btn" onClick={() => setAddOpen(true)} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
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
            {tab === 'good' ? 'Start with one small habit you can do every day.' : 'Add something you want to do less of.'}
          </p>
          <button id="habit-add-empty-btn" onClick={() => setAddOpen(true)} className="glass-btn glass-btn-accent px-5 text-sm font-bold">
            <Plus size={18} /> Add a habit
          </button>
        </div>
      ) : (
        grouped.map(group => (
          <section key={group.id} className="glass-card px-4 pt-4 pb-2">
            <h2 className="section-label">{group.label}</h2>
            <ul>{group.items.map(h => <HabitRow key={h.id} habit={h} />)}</ul>
          </section>
        ))
      )}

      <AddHabitModal isOpen={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  )
}
