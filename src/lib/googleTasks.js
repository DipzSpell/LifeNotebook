/**
 * googleTasks.js — keeps Google Tasks and the app's tasks the same. Talking to
 * Google is in hooks/useGoogleTasks.js; its side is tasksScript.js.
 *
 * A linked task's text and date come from Google, unless they were edited here since
 * the last sync (needs version 2 of the script). A tick counts from whichever side
 * changed it since then; if both did, they agree. A task is deleted in Google only when the user deleted it here.
 *
 * state.gtasks = {
 *   url, key, version: of the script, day: last sync, lists: [{ id, title }],
 *   off: [ids of lists to leave out],
 *   send: list id new app tasks go to, or null to keep them in the app (a task's own `to` goes first),
 *   known: { [task id]: { g: id in Google, l: its list, done, del?: deleted here, e?: edits Google hasn't got } },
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
const flat = (known) => Object.entries(known).map(([id, k]) => [id, k.g, k.l, k.done, k.del, k.e].join()).sort().join('\n')
const sameLists = (a, b) => a.map(l => l.id + l.title).join('\n') === b.map(l => l.id + l.title).join('\n')

export const newConnection = ({ url, key }) => ({ url, key, day: null, lists: [], off: [], send: null, known: {} })

/** Finished tasks are read from this day on; longer ago if the last sync was. */
export function doneSince({ day }, today) {
  const usual = addDays(today, -DONE_DAYS)
  const missed = day ? addDays(day, -2) : usual
  return missed < usual ? missed : usual
}

/** Names, details and dates can be changed here, and lists made. */
export const canEdit = (gtasks) => gtasks.version >= 2

/** The list an app task waits to be added to, or null. The habit sheet's own lines stay there. */
function target(task, { gtasks, sheet }) {
  if (isDone(task) || isGoogles(task.id) || gtasks.known[task.id]) return null
  if (sheet?.study && (sheet.study[task.id] || (task.category === STUDY_CATEGORY && !task.to))) return null
  const shown = gtasks.lists.filter(l => !gtasks.off.includes(l.id)).map(l => l.id)
  return [task.to, gtasks.send].find(id => id && shown.includes(id)) || (gtasks.send && shown[0]) || null
}

/** The Google list a task is in, or soon will be; null for one that is only in the app. */
export function listOf(task, state) {
  const list = state.gtasks.known[task.id]?.l || target(task, state)
  return list && !state.gtasks.off.includes(list) ? list : null
}

/** Is there anything Google hasn't been told? */
export function hasTaskChanges(state) {
  const { gtasks, todos } = state
  if (!gtasks) return false
  const mine = Object.fromEntries(todos.map(t => [t.id, t]))
  return todos.some(t => target(t, state)) || Object.entries(gtasks.known).some(([id, k]) => !gtasks.off.includes(k.l)
    && (k.del ? !k.done : mine[id] && (isDone(mine[id]) !== k.done || (k.e && canEdit(gtasks)))))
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
  const push = { done: [], remove: [], edit: [], add: [], to: null }
  const patch = { add: [], update: [], remove: [], known: {}, edited: {}, lists: remote.lists, version: remote.version, day: today }
  const { known } = patch
  const sendEdit = (id, { g, l, e }) => {
    const { title, desc, dueDate } = mine[id]
    push.edit.push({ g, l, title: title.slice(0, 1000), notes: (desc || '').slice(0, 8000), date: dueDate ? dayOf(mine[id]) : '' })
    patch.edited[id] = e
  }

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
    const fields = { title, desc: r.notes, under: titleOf[r.parent] || '', ...(r.pos && { pos: r.pos }) }
    if (!task) {
      // Finished before the last sync, so it was here already and left again
      if (doneOn && before.day && !was && doneOn < addDays(before.day, -1)) continue
      known[id] = now
      patch.add.push({ id, ...fields, dueDate: r.date ? `${r.date}T23:59` : null, doneOn })
      continue
    }
    known[id] = now
    const changes = {}
    const mineWins = was?.e && canEdit(remote)
    if (was?.e) patch.edited[id] = was.e
    if (mineWins) {
      delete fields.title
      delete fields.desc
      sendEdit(id, { ...now, e: was.e })
    }
    for (const [key, value] of Object.entries(fields)) if ((task[key] || '') !== value) changes[key] = value
    // Google keeps no time, so a time set here stays while the date does
    if (!mineWins && dayOf(task) !== r.date) changes.dueDate = r.date ? `${r.date}T23:59` : null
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
    known[id] = { g: was.g, l: was.l, done: isDone(task) } // finished a while ago
    if (was.e && canEdit(remote)) sendEdit(id, was)
    if (!isDone(task)) push.done.push({ g: was.g, l: was.l, done: false })
  }

  // One list at a time; the next sync takes the next
  const then = { ...state, gtasks: { ...before, lists: remote.lists, known: { ...before.known, ...known } } }
  push.to = todos.map(t => target(t, then)).find(Boolean) || null
  if (push.to) {
    push.add = todos.filter(t => target(t, then) === push.to).slice(0, MAX_ADD)
      .map(t => ({ id: t.id, title: t.title.slice(0, 1000), notes: (t.desc || '').slice(0, 8000), date: dayOf(t) }))
  }
  return { push, patch }
}

export const hasTaskPush = ({ done, remove, edit, add }) => done.length + remove.length + edit.length + add.length > 0

/** Adds to the patch what the script answered to a push. */
export function withAnswer(patch, push, { added, missing }) {
  const known = { ...patch.known }
  for (const [id, g] of Object.entries(added)) known[id] = { g, l: push.to, done: false }
  const gone = new Set([...missing, ...push.remove.map(t => t.g)])
  for (const [id, k] of Object.entries(known)) if (gone.has(k.g)) delete known[id]
  return { ...patch, known }
}

export const changesTasks = ({ gtasks }, { add, update, remove, known, lists, version, day }) =>
  add.length + update.length + remove.length > 0 || gtasks.day !== day || gtasks.version !== version
  || !sameLists(gtasks.lists, lists) || flat(gtasks.known) !== flat(known)

/** Reducer for APPLY_GTASKS. Skips anything the user touched since planTasks. */
export function applyTasks(state, { add, update, remove, known, edited, lists, version, day }) {
  const { gtasks } = state
  if (!gtasks) return state // disconnected meanwhile
  const leftOut = (k) => gtasks.off.includes(k?.l)
  // Edited again since planTasks: the next sync sends it
  const newEdit = (id) => gtasks.known[id]?.e !== edited[id] && gtasks.known[id]?.e

  let todos = state.todos.filter(t => !(remove.includes(t.id) && !isDone(t)))
  for (const { id, changes, done } of update) {
    const task = todos.find(t => t.id === id)
    if (!task) continue
    const { status, completedDate, ...rest } = changes
    const text = newEdit(id) ? {} : rest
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
    if (here.has(id) || k.del) next[id] = newEdit(id) ? { ...k, e: newEdit(id) } : k
    else if (!leftOut(k)) next[id] = { ...k, del: true } // deleted during the sync
  }
  return { ...state, todos, gtasks: { ...gtasks, lists, version, day, known: next } }
}

/** After the user deleted or edited tasks: Google is to do the same. */
export function markChanged(before, after) {
  if (!after.gtasks || before.todos === after.todos) return after
  const now = Object.fromEntries(after.todos.map(t => [t.id, t]))
  const linked = before.todos.filter(t => after.gtasks.known[t.id])
  const gone = linked.filter(t => !now[t.id])
  const edited = linked.filter(t => now[t.id] && (now[t.id].title !== t.title || (now[t.id].desc || '') !== (t.desc || '') || dayOf(now[t.id]) !== dayOf(t)))
  if (!gone.length && !edited.length) return after
  const known = { ...after.gtasks.known }
  for (const { id } of gone) known[id] = { ...known[id], del: true }
  for (const { id } of edited) known[id] = { ...known[id], e: (known[id].e || 0) + 1 }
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
