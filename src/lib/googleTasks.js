/**
 * googleTasks.js — keeps Google Tasks and the app's tasks the same. Talking to
 * Google is in hooks/useGoogleTasks.js; its side is tasksScript.js.
 *
 * Google decides a linked task's text and date, which can't be edited here. A
 * tick counts from whichever side changed it since the last sync; if both did,
 * they agree. A task is deleted in Google only when the user deleted it here.
 *
 * state.gtasks = {
 *   url, key, day: last sync, lists: [{ id, title }],
 *   off: [ids of lists to leave out],
 *   send: list id new app tasks go to, or null to keep them in the app,
 *   known: { [task id]: { g: id in Google, l: its list, done, del?: deleted here } },
 * }
 */
import { addDays, dateKey } from './storage.js'
import { updateTodos } from './recurring.js'
import { STUDY_CATEGORY, plainName } from './sheetSync.js'

const FROM_GOOGLE = 'gt_' // starts the id of tasks that were made there
const DONE_DAYS = 7
const MAX_ADD = 40 // in one go; the script may run for only so long

const isGoogles = (id) => id.startsWith(FROM_GOOGLE)
const isDone = (task) => task.status === 'done'
const dayOf = (task) => task.dueDate?.split('T')[0] || ''
// The order of keys says nothing: the database changes it
const flat = (known) => Object.entries(known).map(([id, k]) => [id, k.g, k.l, k.done, k.del].join()).sort().join('\n')
const sameLists = (a, b) => a.map(l => l.id + l.title).join('\n') === b.map(l => l.id + l.title).join('\n')

export const newConnection = ({ url, key }) => ({ url, key, day: null, lists: [], off: [], send: null, known: {} })

/** Finished tasks are read from this day on; longer ago if the last sync was. */
export function doneSince({ day }, today) {
  const usual = addDays(today, -DONE_DAYS)
  const missed = day ? addDays(day, -2) : usual
  return missed < usual ? missed : usual
}

/** App tasks waiting to be added to Google. The habit sheet's own lines stay there. */
function unsent({ todos, gtasks, sheet }) {
  if (!gtasks.send) return []
  return todos.filter(t => !isDone(t) && !isGoogles(t.id) && !gtasks.known[t.id]
    && !(sheet?.study && (sheet.study[t.id] || t.category === STUDY_CATEGORY)))
}

/** Is there anything Google hasn't been told? */
export function hasTaskChanges(state) {
  const { gtasks, todos } = state
  if (!gtasks) return false
  const mine = Object.fromEntries(todos.map(t => [t.id, t]))
  return unsent(state).length > 0 || Object.entries(gtasks.known).some(([id, k]) => !gtasks.off.includes(k.l)
    && (k.del ? !k.done : mine[id] && isDone(mine[id]) !== k.done))
}

/**
 * Compares the app with what the script answered.
 * @returns {{ patch, push }} push goes to the script, then patch to applyTasks
 */
export function planTasks(state, remote, today) {
  const { gtasks: before, todos } = state
  const mine = Object.fromEntries(todos.map(t => [t.id, t]))
  const idOf = Object.fromEntries(Object.entries(before.known).map(([id, k]) => [k.g, id]))
  const titleOf = Object.fromEntries(remote.tasks.map(t => [t.g, t.title.trim()]))
  const push = { done: [], remove: [], add: [], to: null }
  const patch = { add: [], update: [], remove: [], known: {}, lists: remote.lists, day: today }
  const { known } = patch

  for (const r of remote.tasks) {
    const title = r.title.trim()
    if (!title) continue
    const doneOn = r.done ? dateKey(new Date(r.done)) : null
    let id = idOf[r.g]
    if (!id) {
      id = `${FROM_GOOGLE}${r.g}`
      // Sent from here before, or typed in both places: one task, not two
      const twin = !mine[id] && !r.done && todos.find(t => !isDone(t) && !isGoogles(t.id) && !before.known[t.id] && !known[t.id]
        && plainName(t.title) === plainName(title) && dayOf(t) === r.date)
      if (twin) id = twin.id
    }
    const was = before.known[id]
    const task = mine[id]
    const now = { g: r.g, l: r.l, done: Boolean(r.done) }
    if (was?.del) {
      if (!r.done) push.remove.push({ g: r.g, l: r.l })
      known[id] = { ...now, del: true }
      continue
    }
    const fields = { title, desc: r.notes, under: titleOf[r.parent] || '' }
    if (!task) {
      // Finished before the last sync, so it was here already and left again
      if (doneOn && before.day && !was && doneOn < addDays(before.day, -1)) continue
      known[id] = now
      patch.add.push({ id, ...fields, dueDate: r.date ? `${r.date}T23:59` : null, doneOn })
      continue
    }
    known[id] = now
    const changes = {}
    for (const [key, value] of Object.entries(fields)) if ((task[key] || '') !== value) changes[key] = value
    // Google keeps no time, so a time set here stays while the date does
    if (dayOf(task) !== r.date) changes.dueDate = r.date ? `${r.date}T23:59` : null
    if (isDone(task) !== now.done) {
      if (was && isDone(task) !== was.done) {
        now.done = isDone(task)
        push.done.push({ g: r.g, l: r.l, done: now.done })
      } else {
        changes.status = now.done ? 'done' : 'pending'
        changes.completedDate = doneOn
      }
    }
    if (Object.keys(changes).length) patch.update.push({ id, changes, done: isDone(task), undone: task.completedDate })
  }

  // Known, but not in the answer
  for (const [id, was] of Object.entries(before.known)) {
    if (known[id]) continue
    if (before.off.includes(was.l)) { known[id] = was; continue }
    const task = mine[id]
    if (was.del || !task) continue
    if (!was.done) {
      if (!isDone(task)) patch.remove.push(id) // deleted in Google
      continue
    }
    known[id] = { ...was, done: isDone(task) } // finished a while ago
    if (!isDone(task)) push.done.push({ g: was.g, l: was.l, done: false })
  }

  const lists = remote.lists.filter(l => !before.off.includes(l.id))
  push.to = (lists.find(l => l.id === before.send) || lists[0])?.id
  if (push.to) {
    push.add = unsent({ ...state, gtasks: { ...before, known: { ...before.known, ...known } } }).slice(0, MAX_ADD)
      .map(t => ({ id: t.id, title: t.title.slice(0, 1000), notes: (t.desc || '').slice(0, 8000), date: dayOf(t) }))
  }
  return { push, patch }
}

export const hasTaskPush = ({ done, remove, add }) => done.length + remove.length + add.length > 0

/** Adds to the patch what the script answered to a push. */
export function withAnswer(patch, push, { added, missing }) {
  const known = { ...patch.known }
  for (const [id, g] of Object.entries(added)) known[id] = { g, l: push.to, done: false }
  const gone = new Set([...missing, ...push.remove.map(t => t.g)])
  for (const [id, k] of Object.entries(known)) if (gone.has(k.g)) delete known[id]
  return { ...patch, known }
}

export const changesTasks = ({ gtasks }, { add, update, remove, known, lists, day }) =>
  add.length + update.length + remove.length > 0 || gtasks.day !== day
  || !sameLists(gtasks.lists, lists) || flat(gtasks.known) !== flat(known)

/** Reducer for APPLY_GTASKS. Skips anything the user touched since planTasks. */
export function applyTasks(state, { add, update, remove, known, lists, day }) {
  const { gtasks } = state
  if (!gtasks) return state // disconnected meanwhile
  const leftOut = (k) => gtasks.off.includes(k?.l)

  let todos = state.todos.filter(t => !(remove.includes(t.id) && !isDone(t)))
  for (const { id, changes, done } of update) {
    const task = todos.find(t => t.id === id)
    if (!task) continue
    const { status, completedDate, ...text } = changes
    todos = updateTodos(todos, { id, ...text, ...(status && isDone(task) === done ? { status, completedDate } : {}) })
  }
  const have = new Set(todos.map(t => t.id))
  const added = add.filter(t => !have.has(t.id) && !leftOut(known[t.id])).map(({ doneOn, ...task }) => ({
    ...task, priority: 'medium', category: '', recurring: 'none',
    status: doneOn ? 'done' : 'pending', completedDate: doneOn, createdAt: new Date().toISOString(),
  }))
  todos = [...added, ...todos]

  const here = new Set(todos.map(t => t.id))
  const next = {}
  for (const [id, k] of Object.entries(known)) {
    if (here.has(id) || k.del) next[id] = k
    else if (!leftOut(k)) next[id] = { ...k, del: true } // deleted during the sync
  }
  return { ...state, todos, gtasks: { ...gtasks, lists, day, known: next } }
}

/** After an edit: tasks the user deleted are to be deleted in Google too. */
export function markDeleted(before, after) {
  if (!after.gtasks || before.todos === after.todos) return after
  const here = new Set(after.todos.map(t => t.id))
  const gone = before.todos.filter(t => !here.has(t.id) && after.gtasks.known[t.id])
  if (!gone.length) return after
  const known = { ...after.gtasks.known }
  for (const { id } of gone) known[id] = { ...known[id], del: true }
  return { ...after, gtasks: { ...after.gtasks, known } }
}

/** Leaves a list out, or takes it in again. Its open tasks leave the app, not Google. */
export function setList(state, { id, on }) {
  const { gtasks } = state
  const off = gtasks.off.filter(l => l !== id)
  if (on) return { ...state, gtasks: { ...gtasks, off } }
  // New tasks can't go to a list that is left out
  const send = gtasks.send === id ? gtasks.lists.find(l => l.id !== id && !off.includes(l.id))?.id || null : gtasks.send
  const leaves = (taskId) => isGoogles(taskId) && gtasks.known[taskId]?.l === id
  return {
    ...state,
    todos: state.todos.filter(t => isDone(t) || !leaves(t.id)),
    gtasks: { ...gtasks, send, off: [...off, id], known: Object.fromEntries(Object.entries(gtasks.known).filter(([taskId]) => !leaves(taskId))) },
  }
}
