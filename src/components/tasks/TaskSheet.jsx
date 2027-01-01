/** TaskSheet.jsx — a new task, or one that was tapped. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Star, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { canEdit } from '../../lib/googleTasks'
import Modal from '../ui/Modal'

const PRIORITIES = [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]
const REPEATS = [['none', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly']]
const CATEGORIES = ['Personal', 'Study', 'Work', 'Health', 'Finance', 'Other'].map(c => [c, c])
const ANY_TIME = '23:59' // how a date without a time is kept

/**
 * @param task null for a new one
 * @param lists where a new one can go: [{ id, title }]; the id is null for "only in LNbook"
 * @param start what a new one begins with: { to, starred, category }
 */
export default function TaskSheet({ task, lists, start, onClose }) {
  const { dispatch, recalcPoints, gtasks } = useApp()
  const [dueDate, dueTime] = task?.dueDate?.split('T') || []
  const [form, setForm] = useState({
    title: task?.title || '', desc: task?.desc || '', dueDate: dueDate || '', dueTime: dueTime && dueTime !== ANY_TIME ? dueTime.slice(0, 5) : '',
    priority: task?.priority || 'medium', category: task ? task.category || '' : start.category || '', recurring: task?.recurring || 'none',
    starred: task ? Boolean(task.starred) : Boolean(start.starred), to: start?.to || null,
  })
  const [more, setMore] = useState(false)
  const [sure, setSure] = useState(false)
  const google = Boolean(task && gtasks?.known[task.id])
  const fixed = google && !canEdit(gtasks)

  const set = (key, value) => setForm(f => ({ ...f, [key]: value }))
  const field = (key) => ({ value: form[key], onChange: e => set(key, e.target.value) })
  const choices = (key, options, name) => (
    <div className="flex flex-wrap gap-2">
      {options.map(([val, label]) => (
        <button key={val} type="button" id={`todo-${name}-${val.toLowerCase()}`} aria-pressed={form[key] === val} className="choice" onClick={() => set(key, val)}>{label}</button>
      ))}
    </div>
  )

  const save = () => {
    const title = form.title.trim()
    if (!title) return
    const { priority, category, recurring, starred } = form
    const fields = {
      title, desc: form.desc, priority, category, recurring, starred,
      dueDate: form.dueDate ? `${form.dueDate}T${form.dueTime || ANY_TIME}` : null,
    }
    if (task) dispatch({ type: 'UPDATE_TODO', payload: { id: task.id, ...fields } })
    else dispatch({ type: 'ADD_TODO', payload: { id: `todo_${Date.now()}`, ...fields, to: form.to, status: 'pending', createdAt: new Date().toISOString() } })
    setTimeout(recalcPoints, 100)
    onClose()
  }
  const remove = () => {
    if (!sure) { setSure(true); return }
    dispatch({ type: 'DELETE_TODO', payload: task.id })
    setTimeout(recalcPoints, 100)
    onClose()
  }

  return (
    <Modal
      isOpen onClose={onClose} title={task ? 'Task' : 'New task'}
      footer={
        <>
          {task
            ? <button id="todo-delete" type="button" onClick={remove} className="glass-btn flex-1 text-sm font-semibold" style={{ color: 'var(--danger)' }}><Trash2 size={17} aria-hidden="true" /> {sure ? (google ? 'Delete in Google too' : 'Yes, delete') : 'Delete'}</button>
            : <button type="button" onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>}
          <button id="todo-add-confirm" type="button" onClick={save} disabled={!form.title.trim()} className="glass-btn glass-btn-accent flex-1 font-bold">Save</button>
        </>
      }
    >
      {fixed && (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          To change the name, details or date here, <Link id="todo-update-script" to="/google-tasks" className="font-semibold underline" style={{ color: 'var(--text-primary)' }}>update your Google script</Link> once. Until then, change them in Google Tasks.
        </p>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <label htmlFor="todo-title" className="section-label block mb-1.5">Title</label>
          <input id="todo-title" type="text" className="glass-input" autoComplete="off" autoFocus={!task} disabled={fixed} {...field('title')} onKeyDown={e => { if (e.key === 'Enter') save() }} />
        </div>
        <button id="todo-star" type="button" aria-pressed={form.starred} aria-label="Starred" onClick={() => set('starred', !form.starred)} className="glass-btn w-12 flex-shrink-0">
          <Star size={20} fill={form.starred ? 'var(--accent)' : 'none'} style={{ color: form.starred ? 'var(--accent)' : 'var(--text-secondary)' }} />
        </button>
      </div>
      <div>
        <label htmlFor="todo-desc" className="section-label block mb-1.5">Details</label>
        <textarea id="todo-desc" rows={3} className="glass-input resize-none" disabled={fixed} {...field('desc')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="todo-date" className="section-label block mb-1.5">Date</label>
          <input id="todo-date" type="date" className="glass-input" disabled={fixed} {...field('dueDate')} />
        </div>
        <div>
          <label htmlFor="todo-time" className="section-label block mb-1.5">Time</label>
          <input id="todo-time" type="time" className="glass-input" disabled={!form.dueDate} {...field('dueTime')} />
        </div>
      </div>
      {!task && lists.length > 1 && (
        <div>
          <label htmlFor="todo-list" className="section-label block mb-1.5">List</label>
          <select id="todo-list" className="glass-input" value={form.to || ''} onChange={e => set('to', e.target.value || null)}>
            {lists.map(l => <option key={l.id || 'app'} value={l.id || ''}>{l.title}</option>)}
          </select>
        </div>
      )}
      <button id="todo-more" type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex items-center gap-2 min-h-[44px] text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
        <ChevronDown size={18} aria-hidden="true" style={{ transform: more ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} /> Repeat, priority and category
      </button>
      {more && (
        <>
          <div><h3 className="section-label mb-2">Repeat</h3>{choices('recurring', REPEATS, 'recurring')}</div>
          <div><h3 className="section-label mb-2">Priority</h3>{choices('priority', PRIORITIES, 'priority')}</div>
          <div><h3 className="section-label mb-2">Category</h3>{choices('category', CATEGORIES, 'cat')}</div>
        </>
      )}
    </Modal>
  )
}
