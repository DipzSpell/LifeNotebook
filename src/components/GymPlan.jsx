/** Today's exercises from the habit sheet's GYM PLAN tab, and editing them. */
import { useState } from 'react'
import { ClipboardList, Pencil, Plus, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { gymPlan } from '../lib/sheetSync'
import { todayKey } from '../lib/storage'
import Modal from './ui/Modal'
import Section from './ui/Section'

function Editor({ plan, onClose, addToast }) {
  const { sheetSync } = useApp()
  const [items, setItems] = useState(plan.items)
  const [saving, setSaving] = useState(false)
  const change = (i, key, value) => setItems(list => list.map((item, n) => (n === i ? { ...item, [key]: value } : item)))
  const filled = items.map(i => ({ name: i.name.trim(), sets: i.sets.trim(), note: i.note.trim() })).filter(i => i.name)

  const save = async () => {
    setSaving(true)
    try {
      const sent = await sheetSync.sync({ gym: { title: plan.title, was: plan.items, items: filled } })
      addToast(sent ? 'Gym plan saved' : 'A sync is running. Try again in a moment.', sent ? 'success' : 'info')
      if (sent) return onClose()
    } catch (err) {
      addToast(err.message, 'error')
    }
    setSaving(false)
  }

  return (
    <Modal
      isOpen onClose={onClose} title={plan.title}
      footer={<button id="gym-plan-save" onClick={save} disabled={saving || !filled.length} className="glass-btn glass-btn-accent w-full font-bold">{saving ? 'Saving…' : 'Save to the sheet'}</button>}
    >
      {items.map((item, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-2">
          <input aria-label={`Exercise ${i + 1}`} className="glass-input" placeholder="Exercise" value={item.name} onChange={e => change(i, 'name', e.target.value)} />
          <button aria-label={`Remove exercise ${i + 1}`} className="glass-btn w-11" onClick={() => setItems(list => list.filter((_, n) => n !== i))}><X size={18} /></button>
          <input aria-label={`Sets and reps ${i + 1}`} className="glass-input" placeholder="Sets × reps" value={item.sets} onChange={e => change(i, 'sets', e.target.value)} />
        </div>
      ))}
      <button id="gym-plan-add" className="glass-btn px-4 text-sm" onClick={() => setItems(list => [...list, { name: '', sets: '', note: '' }])}>
        <Plus size={18} /> Add exercise
      </button>
    </Modal>
  )
}

export default function GymPlan({ addToast }) {
  const { sheet } = useApp()
  const [editing, setEditing] = useState(null)
  const today = gymPlan(sheet, todayKey())
  if (!today) return null

  // Monday first
  const week = [1, 2, 3, 4, 5, 6, 0].map(d => sheet.gymWeek?.[d]).filter(w => w?.items.length)
  return (
    <Section icon={ClipboardList} title={`Today: ${today.title}`}>
      {today.items.length > 0 ? (
        <ul className="space-y-2">
          {today.items.map((item, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 text-[15px]" style={{ color: 'var(--text-primary)' }}>
              <span className="min-w-0">
                {item.name}
                {item.note && <span className="block text-sm" style={{ color: 'var(--text-secondary)' }}>{item.note}</span>}
              </span>
              <span className="flex-shrink-0 font-semibold">{item.sets}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{today.note || 'No exercises planned.'}</p>}
      {week.length > 0 && (
        <>
          <h3 className="section-label mt-4 mb-2">Change a workout</h3>
          <div className="flex flex-wrap gap-2">
            {week.map((plan, i) => (
              <button key={i} id={`gym-plan-edit-${i}`} className="glass-btn px-3 text-sm" onClick={() => setEditing(plan)}><Pencil size={14} /> {plan.title}</button>
            ))}
          </div>
        </>
      )}
      {editing && <Editor plan={editing} addToast={addToast} onClose={() => setEditing(null)} />}
    </Section>
  )
}
