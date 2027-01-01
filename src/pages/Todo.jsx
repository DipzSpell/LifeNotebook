/** Todo.jsx — tasks in lists, laid out like Google Tasks. */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { differenceInCalendarDays, format, formatDistanceToNow, isBefore } from 'date-fns'
import { ArrowUpDown, Bell, ChevronDown, EllipsisVertical, ListTodo, Plus, RefreshCw, Settings, Star } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useNotificationSetup } from '../hooks/useNotificationSetup'
import { useQuickActions } from '../hooks/useQuickActions'
import { canEdit, listOf } from '../lib/googleTasks'
import { storage } from '../lib/storage'
import TaskSheet from '../components/tasks/TaskSheet'
import CheckCircle from '../components/ui/CheckCircle'
import Modal from '../components/ui/Modal'
import { MotionList, MotionRow } from '../components/ui/MotionList'
import { Group, Row } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const STARRED = 'starred'
const ALL = 'all'
const APP_ONLY = 'app' // not in Google
const CATEGORY = 'cat:'
const SORTS = [['mine', 'My order'], ['date', 'Date'], ['title', 'Title']]

const isDone = (t) => t.status === 'done'

const compare = {
  mine: (a, b) => (a.pos && b.pos ? a.pos.localeCompare(b.pos) : 0),
  date: (a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'),
  title: (a, b) => a.title.localeCompare(b.title),
}

/** In the chosen order, with the parts of a task right below it. */
function arrange(tasks, sort) {
  const sorted = [...tasks].sort(compare[sort])
  const isPart = (t) => t.under && tasks.some(p => p !== t && !p.under && p.title === t.under)
  const placed = new Set()
  return sorted.filter(t => !isPart(t)).flatMap(t => {
    const parts = t.under ? [] : sorted.filter(p => p.under === t.title && !placed.has(p.id) && isPart(p))
    parts.forEach(p => placed.add(p.id))
    return [{ task: t }, ...parts.map(task => ({ task, part: true }))]
  })
}

function dayText(task) {
  const due = new Date(task.dueDate)
  const away = differenceInCalendarDays(due, new Date())
  const day = { '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow' }[away] || format(due, due.getFullYear() === new Date().getFullYear() ? 'EEE, d MMM' : 'd MMM yyyy')
  return task.dueDate.endsWith('T23:59') ? day : `${day}, ${format(due, 'h:mm a')}`
}

function TaskRow({ task, part, onOpen, ref, ...row }) {
  const { dispatch } = useApp()
  const { toggleTask } = useQuickActions()
  const done = isDone(task)
  const late = task.dueDate && !done && isBefore(new Date(task.dueDate), new Date())

  return (
    <MotionRow ref={ref} {...row} className={`flex items-start pr-1 ${part ? 'pl-9' : 'pl-1'}`}>
      <button id={`todo-${task.id}-toggle`} role="checkbox" aria-checked={done} aria-label={task.title} onClick={() => toggleTask(task)} className="w-12 h-12 flex items-center justify-center flex-shrink-0">
        <CheckCircle checked={done} size={22} />
      </button>
      <button id={`todo-${task.id}-open`} onClick={onOpen} className="flex-1 min-w-0 min-h-[48px] py-3 text-left">
        <span className="block text-base leading-6 break-words" style={{ color: done ? 'var(--text-secondary)' : 'var(--text-primary)', textDecoration: done ? 'line-through' : 'none' }}>{task.title}</span>
        {task.desc && <span className="block text-sm break-words line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{task.desc}</span>}
        {(task.dueDate || (task.recurring && task.recurring !== 'none')) && !done && (
          <span className="inline-flex items-center gap-1.5 mt-1.5 px-3 h-7 rounded-full text-sm" style={{ border: '1px solid var(--border-glass)', color: late ? 'var(--danger)' : 'var(--text-secondary)' }}>
            {task.dueDate && dayText(task)}
            {task.recurring && task.recurring !== 'none' && <RefreshCw size={13} aria-label={`Repeats ${task.recurring}`} />}
          </span>
        )}
        {done && task.completedDate && <span className="block text-sm" style={{ color: 'var(--text-secondary)' }}>Done {format(new Date(`${task.completedDate}T12:00`), 'EEE, d MMM')}</span>}
      </button>
      {!done && (
        <button
          id={`todo-${task.id}-star`} aria-pressed={Boolean(task.starred)} aria-label={`Star ${task.title}`}
          onClick={() => dispatch({ type: 'UPDATE_TODO', payload: { id: task.id, starred: !task.starred } })} className="w-12 h-12 flex items-center justify-center flex-shrink-0"
        >
          <Star size={20} fill={task.starred ? 'var(--accent)' : 'none'} style={{ color: task.starred ? 'var(--accent)' : 'var(--text-muted)' }} />
        </button>
      )}
    </MotionRow>
  )
}

function NewList({ onClose, onMade, addToast }) {
  const { gtasks, tasksSync } = useApp()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = canEdit(gtasks)

  const make = async () => {
    setBusy(true)
    try {
      onMade(await tasksSync.addList(name.trim()))
    } catch (err) {
      addToast(err.message, 'error', 5000)
      setBusy(false)
    }
  }

  return (
    <Modal
      isOpen onClose={onClose} size="sm" title="New list"
      footer={ready
        ? <button id="todo-list-save" onClick={make} disabled={!name.trim() || busy} className="glass-btn glass-btn-accent flex-1 font-bold">{busy ? 'Making it…' : 'Save'}</button>
        : <button id="todo-list-update" onClick={() => navigate('/google-tasks')} className="glass-btn glass-btn-accent flex-1 font-bold">Show me how</button>}
    >
      {ready ? (
        <div>
          <label htmlFor="todo-list-name" className="section-label block mb-1.5">Name</label>
          <input id="todo-list-name" className="glass-input" autoComplete="off" autoFocus maxLength={200} value={name} onChange={e => setName(e.target.value)} />
        </div>
      ) : (
        <p className="text-[15px]" style={{ color: 'var(--text-primary)' }}>To make lists from here, update your Google script once. A list you make in Google Tasks shows up here by itself.</p>
      )}
    </Modal>
  )
}

export default function Todo() {
  const app = useApp()
  const { todos, settings, gtasks, tasksSync, pro, uid } = app
  const navigate = useNavigate()
  const { toasts, addToast, removeToast } = useToast()
  const { permission, enable } = useNotificationSetup(addToast)
  const remindersOn = settings?.notificationsEnabled && permission === 'granted'
  const [chosen, setChosen] = useState(() => storage.get('taskList', uid))
  const [sort, setSort] = useState(() => storage.get('taskSort', uid) || 'mine')
  const [open, setOpen] = useState(null) // 'new' | 'list' | 'sort' | 'menu' | a task's id
  const [showDone, setShowDone] = useState(false)

  // The list from last time may be further along than the screen is wide
  const tabBar = useRef(null)
  useEffect(() => { tabBar.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [])

  const placeOf = (t) => (gtasks ? listOf(t, app) || APP_ONLY : ALL)
  const lists = gtasks?.lists.filter(l => !gtasks.off.includes(l.id)) || []
  const tabs = gtasks
    ? [...lists, ...(!lists.length || todos.some(t => placeOf(t) === APP_ONLY) ? [{ id: APP_ONLY, title: 'Only in LNbook' }] : [])]
    : [{ id: ALL, title: 'My Tasks' }, ...[...new Set(todos.map(t => t.category).filter(Boolean))].sort().map(c => ({ id: CATEGORY + c, title: c }))]
  const tab = chosen === STARRED || tabs.some(t => t.id === chosen) ? chosen : tabs[0].id
  const isIn = (t, id) => (id === STARRED ? t.starred && !isDone(t) : id.startsWith(CATEGORY) ? t.category === id.slice(CATEGORY.length) : placeOf(t) === id)
  const choose = (id) => {
    setChosen(id)
    setShowDone(false)
    storage.set('taskList', id, uid)
  }

  const here = todos.filter(t => isIn(t, tab))
  const rows = arrange(here.filter(t => !isDone(t)), sort)
  const done = here.filter(isDone).sort((a, b) => (b.completedDate || '').localeCompare(a.completedDate || ''))
  const task = todos.find(t => t.id === open)
  const close = () => setOpen(null)
  // With new tasks going to Google anyway, none can stay here only
  const targets = gtasks ? [...lists, ...(gtasks.send ? [] : [{ id: null, title: 'Only in LNbook' }])] : []
  const start = {
    to: lists.some(l => l.id === tab) ? tab : tab === STARRED && gtasks ? gtasks.send || lists[0]?.id : null,
    starred: tab === STARRED, category: tab.startsWith(CATEGORY) ? tab.slice(CATEGORY.length) : '',
  }
  const tabButton = (id, children, extra) => (
    <button
      key={id} id={`todo-tab-${id}`} role="tab" aria-selected={tab === id} onClick={e => { choose(id); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }} {...extra}
      className="relative flex items-center justify-center gap-2 h-12 px-4 sm:px-3 flex-shrink-0 sm:flex-grow text-[15px] font-semibold whitespace-nowrap" style={{ color: tab === id ? 'var(--accent)' : 'var(--text-secondary)' }}
    >
      {children}
      {tab === id && <span aria-hidden="true" className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full" style={{ background: 'var(--accent)' }} />}
    </button>
  )

  return (
    <div className="pb-20">
      <h1 className="page-title text-center">Tasks</h1>

      <div ref={tabBar} role="tablist" aria-label="Lists" className="flex overflow-x-auto no-scrollbar mt-2 mb-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        {tabButton(STARRED, <Star size={20} fill={tab === STARRED ? 'currentColor' : 'none'} aria-hidden="true" />, { 'aria-label': 'Starred' })}
        {tabs.map(({ id, title }) => {
          const count = todos.filter(t => !isDone(t) && isIn(t, id)).length
          return tabButton(id, <>{title}{count > 0 && <span className="min-w-[24px] px-1.5 h-6 rounded-full text-xs font-bold flex items-center justify-center" style={{ background: 'var(--bg-glass)', color: 'var(--text-primary)' }}>{count}</span>}</>)
        })}
        {gtasks && !pro.locked && (
          <button id="todo-new-list" onClick={() => setOpen('list')} className="flex items-center justify-center gap-1.5 h-12 px-4 sm:px-3 flex-shrink-0 sm:flex-grow text-[15px] font-semibold whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
            <Plus size={18} aria-hidden="true" /> New list
          </button>
        )}
      </div>

      <div className="space-y-3">
        <section className="glass-card px-2 pt-2 pb-3">
          <div className="flex items-center pl-3">
            <h2 className="flex-1 min-w-0 truncate text-base font-bold" style={{ color: 'var(--text-primary)' }}>{tab === STARRED ? 'Starred' : tabs.find(t => t.id === tab).title}</h2>
            <button id="todo-sort" onClick={() => setOpen('sort')} aria-label="Sort" className="w-12 h-12 flex items-center justify-center" style={{ color: 'var(--text-secondary)' }}><ArrowUpDown size={19} /></button>
            <button id="todo-menu" onClick={() => setOpen('menu')} aria-label="More" className="w-12 h-12 flex items-center justify-center" style={{ color: 'var(--text-secondary)' }}><EllipsisVertical size={20} /></button>
          </div>
          {tasksSync.error && gtasks && <p id="todo-sync-error" role="alert" className="px-3 pb-2 text-sm" style={{ color: 'var(--danger)' }}>Google Tasks didn’t sync. {tasksSync.error}</p>}
          {rows.length === 0 && (
            <p className="px-3 py-8 text-center text-[15px]" style={{ color: 'var(--text-secondary)' }}>
              {tab === STARRED ? 'No starred tasks. Tap the star next to a task to find it here.' : done.length ? 'All tasks completed. Nice work!' : 'No tasks yet.'}
            </p>
          )}
          <MotionList className="relative">{rows.map(({ task: t, part }) => <TaskRow key={t.id} task={t} part={part} count={rows.length} onOpen={() => setOpen(t.id)} />)}</MotionList>
        </section>

        {done.length > 0 && (
          <section className="glass-card px-2">
            <button id="todo-completed" aria-expanded={showDone} onClick={() => setShowDone(!showDone)} className="w-full flex items-center gap-2 pl-3 pr-3 h-14 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              <span className="flex-1 text-left">Completed ({done.length})</span>
              <ChevronDown size={20} aria-hidden="true" style={{ transform: showDone ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            </button>
            {showDone && <MotionList className="relative pb-2">{done.map(t => <TaskRow key={t.id} task={t} count={done.length} onOpen={() => setOpen(t.id)} />)}</MotionList>}
          </section>
        )}

        {!gtasks && (
          <Group><Row id="todo-google" icon={ListTodo} tint="var(--tint-tasks)" label="Connect Google Tasks" sub="See your Google lists here" onClick={() => navigate('/google-tasks')} /></Group>
        )}
      </div>

      {/* Portalled: a page that is still sliding in would carry it along */}
      {createPortal(
        <button
          id="todo-add-btn" onClick={() => setOpen('new')} aria-label="New task"
          className="fixed right-4 lg:right-8 bottom-[calc(5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] lg:bottom-8 z-30 w-14 h-14 rounded-2xl flex items-center justify-center active:scale-95 transition-transform"
          style={{ background: 'var(--accent)', color: 'var(--on-accent)', boxShadow: 'var(--shadow-pop)' }}
        >
          <Plus size={26} strokeWidth={2.5} />
        </button>, document.body,
      )}

      {(open === 'new' || task) && <TaskSheet key={open} task={task || null} lists={targets} start={start} onClose={close} />}
      {open === 'list' && <NewList onClose={close} onMade={id => { choose(id); close() }} addToast={addToast} />}
      <Modal isOpen={open === 'sort'} onClose={close} size="sm" title="Sort by">
        <div className="flex flex-wrap gap-2">
          {SORTS.map(([id, label]) => (
            <button key={id} id={`todo-sort-${id}`} aria-pressed={sort === id} className="choice" onClick={() => { setSort(id); storage.set('taskSort', id, uid); close() }}>{label}</button>
          ))}
        </div>
      </Modal>
      <Modal isOpen={open === 'menu'} onClose={close} size="sm" title="Tasks">
        <Group>
          {gtasks && !pro.locked && (
            <Row
              id="todo-sync" icon={RefreshCw} tint="var(--tint-tasks)" label={tasksSync.syncing ? 'Syncing…' : 'Sync now'} disabled={tasksSync.syncing}
              sub={tasksSync.lastSynced ? `Last ${formatDistanceToNow(tasksSync.lastSynced, { addSuffix: true })}` : undefined}
              onClick={() => { close(); tasksSync.sync().catch(() => {}) }} // its error is on the page
            />
          )}
          {gtasks && <Row id="todo-google-settings" icon={Settings} tint="var(--tint-water)" label="Google Tasks settings" onClick={() => navigate('/google-tasks')} />}
          <Row id="todo-notif-btn" icon={Bell} tint="var(--tint-steps)" label="Task reminders" value={remindersOn ? 'On' : 'Off'} onClick={() => (remindersOn ? navigate('/profile') : enable('Task reminders are on'))} />
        </Group>
      </Modal>
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
