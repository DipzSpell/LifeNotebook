/**
 * recurring.js — daily/weekly tasks: finishing one queues its next occurrence.
 */
import { dateKey } from './storage.js'

const STEP_DAYS = { daily: 1, weekly: 7 }

export function nextOccurrence(task, now = new Date()) {
  const step = STEP_DAYS[task.recurring]
  if (!step) return null
  const time = task.dueDate?.split('T')[1] || '23:59'
  const [y, m, d] = (task.dueDate?.split('T')[0] || dateKey(now)).split('-').map(Number)
  const next = new Date(y, m - 1, d)
  // Skip occurrences that were missed — the next one is always after today
  do next.setDate(next.getDate() + step)
  while (dateKey(next) <= dateKey(now))

  const seriesId = task.seriesId || task.id
  const day = dateKey(next)
  return {
    ...task,
    id: `${seriesId}_${day}`,
    seriesId,
    spawnedFrom: task.id,
    dueDate: `${day}T${time}`,
    status: 'pending',
    completedDate: null,
    createdAt: now.toISOString(),
  }
}

/** Apply an update to the todo list, adding/removing the next occurrence. */
export function updateTodos(todos, update, now = new Date()) {
  const before = todos.find(t => t.id === update.id)
  if (!before) return todos
  const after = { ...before, ...update }
  let list = todos.map(t => (t.id === update.id ? after : t))

  if (before.status !== 'done' && after.status === 'done') {
    const next = nextOccurrence(after, now)
    if (next && !list.some(t => t.id === next.id)) list = [next, ...list]
  } else if (before.status === 'done' && after.status !== 'done') {
    // Un-ticked: drop the queued occurrence unless it was already finished
    list = list.filter(t => t.spawnedFrom !== after.id || t.status === 'done')
  }
  return list
}
