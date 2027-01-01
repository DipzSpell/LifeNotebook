/** Countdowns.jsx — days left until exams, trips, birthdays; also shown by the Countdown widget. */
import { useState } from 'react'
import { ChevronRight, LayoutGrid, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { daysText, isValidDate, sortCountdowns } from '../lib/countdowns'
import { startOf } from '../lib/lifeCalendar'
import { dayText, keyToDate, todayKey } from '../lib/storage'
import Modal from '../components/ui/Modal'
import { Group, SwitchRow } from '../components/ui/SettingsList'

const ICONS = ['📅', '📝', '🎓', '🎂', '✈️', '💍', '🎉', '🏆', '💼', '🏠', '🚗', '👶', '🏖️', '🪔']

function CountdownForm({ countdown, onClose }) {
  const { dispatch } = useApp()
  const [form, setForm] = useState({ name: '', icon: '📅', date: '', yearly: false, first: false, ...countdown, from: countdown?.from || (countdown && startOf(countdown)) || todayKey() })
  const set = (key) => (value) => setForm(f => ({ ...f, [key]: value }))
  const valid = form.name.trim() && isValidDate(form.date)

  const save = (e) => {
    e.preventDefault()
    if (!valid) return
    const { name, icon, date, yearly, first, from } = form
    dispatch({ type: 'SAVE_COUNTDOWN', payload: { id: countdown?.id || `countdown_${Date.now()}`, name: name.trim(), icon, date, yearly, first, ...(!yearly && isValidDate(from) && { from }) } })
    onClose()
  }
  const remove = () => {
    if (!confirm(`Delete "${countdown.name}"?`)) return
    dispatch({ type: 'DELETE_COUNTDOWN', payload: countdown.id })
    onClose()
  }

  return (
    <Modal
      isOpen onClose={onClose} title={countdown ? 'Edit countdown' : 'New countdown'}
      footer={<>
        <button type="button" onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
        <button type="submit" id="countdown-save" form="countdown-form" disabled={!valid} className="glass-btn glass-btn-accent flex-1 font-bold">Save</button>
      </>}
    >
      <form id="countdown-form" onSubmit={save} className="space-y-5">
        <div>
          <label htmlFor="countdown-name" className="section-label block mb-1.5">What are you waiting for?</label>
          <input id="countdown-name" type="text" maxLength={60} autoComplete="off" placeholder="e.g. Final exam" value={form.name} onChange={e => set('name')(e.target.value)} className="glass-input" />
        </div>
        <div>
          <label htmlFor="countdown-date" className="section-label block mb-1.5">Date</label>
          <input id="countdown-date" type="date" min="1900-01-01" max="2199-12-31" value={form.date} onChange={e => set('date')(e.target.value)} className="glass-input" />
        </div>
        {!form.yearly && (
          <div>
            <label htmlFor="countdown-from" className="section-label block mb-1.5">Started on</label>
            <input id="countdown-from" type="date" min="1900-01-01" max={todayKey()} value={form.from} onChange={e => set('from')(e.target.value)} className="glass-input" />
            <p className="text-sm mt-1.5" style={{ color: 'var(--text-secondary)' }}>The first dot of your Goal calendar.</p>
          </div>
        )}
        <div>
          <h3 className="section-label mb-2">Icon</h3>
          <div className="grid grid-cols-7 gap-2">
            {ICONS.map(icon => (
              <button
                key={icon} type="button" aria-label={`Icon ${icon}`} aria-pressed={form.icon === icon} onClick={() => set('icon')(icon)}
                className="h-11 rounded-xl text-2xl" style={{ background: 'var(--bg-glass)', boxShadow: form.icon === icon ? 'inset 0 0 0 2px var(--accent)' : 'none' }}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>
        <Group>
          <SwitchRow id="countdown-yearly" label="Every year" sub="For birthdays and anniversaries" value={form.yearly} onChange={set('yearly')} />
          <SwitchRow id="countdown-first" label="Show first" sub="Big on the widget, even if others are nearer" value={form.first} onChange={set('first')} />
        </Group>
        {countdown && (
          <button type="button" id="countdown-delete" onClick={remove} className="glass-btn w-full font-semibold" style={{ color: 'var(--danger)' }}>
            <Trash2 size={17} aria-hidden="true" /> Delete countdown
          </button>
        )}
      </form>
    </Modal>
  )
}

function Rows({ title, items, onEdit }) {
  return (
    <Group title={title}>
      {items.map(c => (
        <button key={c.id} id={c.id} onClick={() => onEdit(c.id)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[68px] text-left hover:bg-white/5 transition-colors">
          <span className="w-8 text-center text-2xl leading-none flex-shrink-0" aria-hidden="true">{c.icon}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-base font-semibold leading-snug break-words" style={{ color: 'var(--text-primary)' }}>{c.name}</span>
            <span className="block text-sm" style={{ color: 'var(--text-secondary)' }}>
              {keyToDate(c.day).toLocaleDateString(undefined, { weekday: 'short' })}, {dayText(keyToDate(c.day))}{c.yearly && ' · every year'}
            </span>
          </span>
          <span className="flex-shrink-0 text-lg font-extrabold" style={{ color: c.days < 0 ? 'var(--text-secondary)' : 'var(--accent)' }}>{daysText(c.days)}</span>
          <ChevronRight size={18} aria-hidden="true" className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
        </button>
      ))}
    </Group>
  )
}

export default function Countdowns() {
  const { countdowns } = useApp()
  const [editing, setEditing] = useState(null) // an id, or 'new'
  const { coming, past } = sortCountdowns(countdowns)
  const open = countdowns.find(c => c.id === editing)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Countdowns</h1>
        <button id="countdown-add" onClick={() => setEditing('new')} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
          <Plus size={18} strokeWidth={2.5} aria-hidden="true" /> New
        </button>
      </div>

      {countdowns.length === 0 && (
        <p className="glass-card p-8 text-center text-base" style={{ color: 'var(--text-secondary)' }}>
          Add an exam, a trip or a birthday, and see how many days are left.
        </p>
      )}
      {coming.length > 0 && <Rows items={coming} onEdit={setEditing} />}
      {past.length > 0 && <Rows title="Over" items={past} onEdit={setEditing} />}

      <Link id="countdown-widget" to="/widgets" className="glass-btn w-full text-sm font-semibold">
        <LayoutGrid size={18} aria-hidden="true" /> Put it on your home screen
      </Link>

      {(editing === 'new' || open) && <CountdownForm key={editing} countdown={open} onClose={() => setEditing(null)} />}
    </div>
  )
}
