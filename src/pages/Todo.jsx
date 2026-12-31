/** Todo.jsx — tasks with due dates, priorities and repeats. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, isBefore, isToday } from 'date-fns'
import { useApp } from '../context/AppContext'
import { PRIORITY_POINTS, useQuickActions } from '../hooks/useQuickActions'
import CheckCircle from '../components/ui/CheckCircle'
import Modal from '../components/ui/Modal'
import { MotionList, MotionRow } from '../components/ui/MotionList'
import Toast, { useToast } from '../components/ui/Toast'
import { useNotificationSetup } from '../hooks/useNotificationSetup'
import { Bell, BellRing, ChevronRight, ListTodo, Plus, Trash2, Clock, RefreshCw } from 'lucide-react'

const PRIORITIES = [
  { val: 'high', label: 'High', tint: 'var(--tint-sleep)' },
  { val: 'medium', label: 'Medium', tint: 'var(--tint-steps)' },
  { val: 'low', label: 'Low', tint: 'var(--tint-tasks)' },
]
const CATEGORIES = ['Personal', 'Study', 'Work', 'Health', 'Finance', 'Other']
const REPEATS = [{ val: 'none', label: 'Once' }, { val: 'daily', label: 'Daily' }, { val: 'weekly', label: 'Weekly' }]
const FILTERS = [
  { val: 'all', label: 'All' },
  { val: 'today', label: 'Today' },
  { val: 'pending', label: 'To do' },
  { val: 'done', label: 'Done' },
]

function Tag({ tint = 'var(--bg-glass)', children }) {
  return (
    <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold" style={{ background: tint, color: 'var(--text-primary)' }}>
      {children}
    </span>
  )
}

function AddTaskModal({ isOpen, onClose }) {
  const { dispatch } = useApp()
  const [form, setForm] = useState({
    title: '', desc: '', dueDate: '', dueTime: '',
    priority: 'medium', category: 'Personal', recurring: 'none',
  })

  const handleAdd = () => {
    if (!form.title.trim()) return
    const id = `todo_${Date.now()}`
    let dueDateTime = null
    if (form.dueDate) {
      dueDateTime = form.dueTime
        ? `${form.dueDate}T${form.dueTime}`
        : `${form.dueDate}T23:59`
    }
    dispatch({
      type: 'ADD_TODO',
      payload: {
        id, title: form.title.trim(), desc: form.desc,
        dueDate: dueDateTime, priority: form.priority,
        category: form.category, recurring: form.recurring,
        status: 'pending', createdAt: new Date().toISOString(),
      },
    })

    setForm({ title: '', desc: '', dueDate: '', dueTime: '', priority: 'medium', category: 'Personal', recurring: 'none' })
    onClose()
  }

  const footer = (
    <>
      <button type="button" onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
      <button
        id="todo-add-confirm" onClick={handleAdd} disabled={!form.title.trim()}
        className="glass-btn glass-btn-accent flex-1 font-bold"
      >
        Save task
      </button>
    </>
  )

  const field = (key) => ({ value: form[key], onChange: e => setForm(f => ({ ...f, [key]: e.target.value })) })
  const choice = (key, val, id, label) => (
    <button
      key={val} type="button" id={id} aria-pressed={form[key] === val} className="choice"
      onClick={() => setForm(f => ({ ...f, [key]: val }))}
    >
      {label}
    </button>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="New task" footer={footer}>
      <div>
        <label htmlFor="todo-title" className="section-label block mb-1.5">What needs to be done?</label>
        <input id="todo-title" type="text" className="glass-input" {...field('title')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="todo-date" className="section-label block mb-1.5">Due date</label>
          <input id="todo-date" type="date" className="glass-input" {...field('dueDate')} />
        </div>
        <div>
          <label htmlFor="todo-time" className="section-label block mb-1.5">Time</label>
          <input id="todo-time" type="time" className="glass-input" {...field('dueTime')} />
        </div>
      </div>
      <div>
        <h3 className="section-label mb-2">Priority</h3>
        <div className="flex flex-wrap gap-2">{PRIORITIES.map(p => choice('priority', p.val, `todo-priority-${p.val}`, p.label))}</div>
      </div>
      <div>
        <h3 className="section-label mb-2">Repeat</h3>
        <div className="flex flex-wrap gap-2">{REPEATS.map(r => choice('recurring', r.val, `todo-recurring-${r.val}`, r.label))}</div>
      </div>
      <div>
        <h3 className="section-label mb-2">Category</h3>
        <div className="flex flex-wrap gap-2">{CATEGORIES.map(cat => choice('category', cat, `todo-cat-${cat.toLowerCase()}`, cat))}</div>
      </div>
      <div>
        <label htmlFor="todo-desc" className="section-label block mb-1.5">Details (optional)</label>
        <textarea id="todo-desc" rows={2} className="glass-input resize-none" {...field('desc')} />
      </div>
    </Modal>
  )
}

function TaskRow({ task, ref, ...row }) {
  const { dispatch, recalcPoints, gtasks } = useApp()
  const list = gtasks?.lists.find(l => l.id === gtasks.known[task.id]?.l)?.title
  const { toggleTask } = useQuickActions()
  const done = task.status === 'done'
  const due = task.dueDate ? new Date(task.dueDate) : null
  const isOverdue = due && !done && isBefore(due, new Date())
  const priority = PRIORITIES.find(p => p.val === task.priority) || PRIORITIES[2]

  const deleteTask = () => {
    dispatch({ type: 'DELETE_TODO', payload: task.id })
    setTimeout(recalcPoints, 100)
  }

  return (
    <MotionRow ref={ref} {...row} className="glass-card flex items-start gap-1 pl-4 pr-2 py-3">
      <button
        id={`todo-${task.id}-toggle`} role="checkbox" aria-checked={done} onClick={() => toggleTask(task)}
        className="flex-1 min-w-0 flex items-start gap-3 text-left"
      >
        <CheckCircle checked={done} size={30} />
        <span className="min-w-0 pt-0.5">
          <span
            className="flex items-center gap-2 text-base font-semibold leading-snug"
            style={{ color: done ? 'var(--text-muted)' : 'var(--text-primary)', textDecoration: done ? 'line-through' : 'none' }}
          >
            <span className="min-w-0 break-words">{task.title}</span>
            {task.recurring && task.recurring !== 'none' && <RefreshCw size={14} className="flex-shrink-0" aria-label={`Repeats ${task.recurring}`} />}
          </span>
          {task.under && <span className="block text-sm break-words" style={{ color: 'var(--text-secondary)' }}>Part of {task.under}</span>}
          {task.desc && <span className="block text-sm break-words whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>{task.desc}</span>}
          {due && (
            <span className="flex items-center gap-1.5 text-sm mt-0.5" style={{ color: isOverdue ? 'var(--danger)' : 'var(--text-secondary)' }}>
              <Clock size={14} /> {isOverdue && 'Overdue, '}{format(due, task.dueDate.endsWith('T23:59') ? 'd MMM' : 'd MMM, h:mm a')}
            </span>
          )}
          <span className="flex flex-wrap items-center gap-1.5 mt-2">
            <Tag tint={priority.tint}>{priority.label}</Tag>
            {task.category && <Tag>{task.category}</Tag>}
            {list && <Tag>Google: {list}</Tag>}
            <Tag>+{PRIORITY_POINTS[task.priority] || 5} pts</Tag>
          </span>
        </span>
      </button>
      <button
        onClick={deleteTask} aria-label={`Delete ${task.title}`}
        className="w-10 h-10 flex items-center justify-center flex-shrink-0" style={{ color: 'var(--text-muted)' }}
      >
        <Trash2 size={17} />
      </button>
    </MotionRow>
  )
}

export default function Todo() {
  const { todos, settings, gtasks, tasksSync } = useApp()
  const navigate = useNavigate()
  const { toasts, addToast, removeToast } = useToast()
  const { permission, enable } = useNotificationSetup(addToast)
  const remindersOn = settings?.notificationsEnabled && permission === 'granted'
  const [addOpen, setAddOpen] = useState(false)
  const [filter, setFilter] = useState('all')

  const filtered = todos.filter(t => {
    if (filter === 'pending') return t.status === 'pending'
    if (filter === 'done') return t.status === 'done'
    if (filter === 'today') {
      return t.dueDate && isToday(new Date(t.dueDate)) && t.status !== 'done'
    }
    return true
  }).sort((a, b) => {
    const pOrd = { high: 0, medium: 1, low: 2 }
    return (a.status === 'done') - (b.status === 'done') || (pOrd[a.priority] ?? 2) - (pOrd[b.priority] ?? 2)
  })

  const pendingCount = todos.filter(t => t.status === 'pending').length
  const doneCount = todos.filter(t => t.status === 'done').length

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{pendingCount} to do, {doneCount} done</p>
        </div>
        <div className="flex gap-2">
          <button
            id="todo-notif-btn" onClick={() => enable('Task reminders are on')} className="glass-btn w-11"
            title={remindersOn ? 'Task reminders are on' : 'Turn on task reminders'}
            aria-label={remindersOn ? 'Task reminders are on' : 'Turn on task reminders'}
          >
            {remindersOn ? <BellRing size={18} style={{ color: 'var(--accent)' }} /> : <Bell size={18} />}
          </button>
          <button id="todo-add-btn" onClick={() => setAddOpen(true)} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
            <Plus size={18} strokeWidth={2.5} /> New
          </button>
        </div>
      </div>

      <div className="segmented">
        {FILTERS.map(f => (
          <button key={f.val} id={`todo-filter-${f.val}`} aria-pressed={filter === f.val} onClick={() => setFilter(f.val)}>{f.label}</button>
        ))}
      </div>

      <button id="todo-google" onClick={() => navigate('/google-tasks')} className="glass-btn w-full px-4 text-sm font-semibold !justify-start">
        <ListTodo size={18} className="flex-shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left">
          {!gtasks ? 'Show your Google Tasks here' : tasksSync.error ? 'Google Tasks didn’t sync' : tasksSync.syncing ? 'Google Tasks, syncing…' : 'Google Tasks connected'}
        </span>
        <ChevronRight size={18} className="flex-shrink-0" aria-hidden="true" />
      </button>

      {filtered.length === 0 ? (
        <p className="glass-card p-8 text-center text-base" style={{ color: 'var(--text-secondary)' }}>
          {filter === 'done' ? 'Nothing finished yet.' : 'Nothing waiting here.'}
        </p>
      ) : (
        <MotionList className="space-y-3 relative">{filtered.map(t => <TaskRow key={t.id} task={t} count={filtered.length} />)}</MotionList>
      )}

      <AddTaskModal isOpen={addOpen} onClose={() => setAddOpen(false)} />
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
