/**
 * sheetSync.js — keeps the habit sheet (Google Sheets) and the app the same.
 * Talking to the sheet is in hooks/useSheetSync.js; its side is sheetScript.js.
 *
 * state.sheet remembers what each cell held after the last sync. A cell that
 * differs from that on one side only was changed there, so that side wins; if
 * both changed, the app does. It is part of the synced state so that all
 * devices share one memory.
 *
 * state.sheet = {
 *   url, key, id, name, gids: { [month]: tab id },
 *   links:   { [habit row name]: habitId },
 *   cells:   { [month]: { [habit row name]: values, day 1 first } },
 *   study:   { [task id]: row } | null while the sheet has no STUDY PLAN tab,
 *   gymWeek: { [weekday]: { title, note, items } }, gymDays: { [dateKey]: title },
 * }
 */
import { addDays, dateKey, keyToDate } from './storage.js'
import { changeSchedule } from './habits.js'
import { updateTodos } from './recurring.js'

const DONE = '✓'
const MISSED = '✗'
const OFF = '-'
export const GYM_HABIT = 'habit_gym'
export const STUDY_CATEGORY = 'Study'

const ICONS = [
  [/wake/i, '⏰'], [/sleep/i, '😴'], [/screen/i, '📵'], [/lecture.*revis|revis/i, '🔁'], [/lecture|class/i, '🎓'],
  [/assign|journal/i, '📝'], [/commute|travel/i, '🚆'], [/gym|workout/i, '🏋️'], [/revenge/i, '🧘'], [/trad/i, '📈'],
  [/code|python|let us c/i, '💻'], [/junk|food/i, '🥗'], [/scroll/i, '📱'], [/water/i, '💧'], [/read|book/i, '📚'],
]

export const plainName = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export const monthOf = (day) => day.slice(0, 7)
const monthBefore = (month) => monthOf(addDays(`${month}-01`, -1))
const dayOf = (month, index) => `${month}-${String(index + 1).padStart(2, '0')}`

/** Months that are kept the same; older ones are only read, once, on connecting. */
export const liveMonths = (today) => [monthBefore(monthOf(today)), monthOf(today)]

/** The sheet's text for a day, or null for something that isn't ours to touch. */
export function readCell(raw) {
  const text = raw.replace('\uFE0F', '')
  if (text === '') return ''
  if (/^[✓✔]$/.test(text)) return DONE
  if (/^[✗✘x]$/i.test(text)) return MISSED
  return /^[-–—]$/.test(text) ? OFF : null
}

const STATUS = { [DONE]: 'done', [MISSED]: 'failed', [OFF]: 'off', '': null }
const GYM_STATUS = { [DONE]: 'done', [MISSED]: 'skipped', [OFF]: 'rest', '': '' }

/** What the app would write in a habit's cell. */
export function cellOf(state, habitId, day) {
  const status = state.habits[habitId]?.entries?.[day]?.status
  if (habitId === GYM_HABIT) {
    const gym = state.dailyLogs[day]?.gymStatus
    if (status === 'done' || gym === 'done' || state.fitnessLogs[day]?.workoutType) return DONE
    if (!status && gym) return gym === 'rest' ? OFF : MISSED
  }
  if (status === 'done') return DONE
  if (status === 'failed') return MISSED
  return status === 'off' || status === 'skipped' ? OFF : ''
}

export function newHabit(name) {
  const icon = ICONS.find(([word]) => word.test(name))?.[1] || '🎯'
  return { id: `sheet_${plainName(name).replace(/ /g, '_')}`, name, icon, type: 'good', category: 'other', entries: {}, createdAt: null }
}

// ── Study plan ─────────────────────────────────────────────────────────────
const toRow = (task) => {
  const [date, time] = task.dueDate.split('T')
  return { date, time: !time || time === '23:59' ? '' : time.slice(0, 5), task: task.title, done: task.status === 'done' }
}
const sheetRow = ({ date, time, task, done }) => ({ date, time, task, done })
const dueDate = (row) => `${row.date}T${row.time || '23:59'}`

const studyTasks = (state, known) => (state.todos || [])
  .filter(t => t.dueDate && (known[t.id] || (t.category === STUDY_CATEGORY && t.status !== 'done')))

// ── What changed in the app ────────────────────────────────────────────────
/** Is there anything the sheet hasn't been told? */
export function hasLocalChanges(state, today) {
  const sheet = state.sheet
  if (!sheet) return false
  for (const month of liveMonths(today)) {
    for (const [name, values] of Object.entries(sheet.cells?.[month] || {})) {
      const id = sheet.links[name]
      if (!state.habits[id]) continue
      if (values.some((v, i) => v !== null && v !== cellOf(state, id, dayOf(month, i)))) return true
    }
  }
  if (!sheet.study) return false
  const tasks = studyTasks(state, sheet.study)
  const ids = new Set(tasks.map(t => t.id))
  return tasks.some(t => !same(sheet.study[t.id], toRow(t))) ||
    Object.entries(sheet.study).some(([id, row]) => !ids.has(id) && !row.done && !row.gone)
}

// ── Sync ───────────────────────────────────────────────────────────────────
/**
 * Compares the app with what the script answered.
 * @returns {{ patch, push }} push goes to the script, then patch to applySheet
 */
export function planSync(state, remote, today) {
  const before = state.sheet
  const live = liveMonths(today)
  const links = { ...before.links }
  const justLinked = new Set()
  const newHabits = []
  const habits = { ...state.habits }

  // Habit rows of this month that the app doesn't know yet
  for (const [name] of remote.months[monthOf(today)]?.habits || []) {
    if (name in links) continue // also when its habit was deleted: it stays deleted
    justLinked.add(name)
    const taken = new Set(Object.values(links))
    const match = Object.values(habits).find(h => h.type === 'good' && !taken.has(h.id) && plainName(h.name) === plainName(name))
    if (match) {
      links[name] = match.id
      continue
    }
    const habit = newHabit(name)
    links[name] = habit.id
    if (habits[habit.id]) continue
    habits[habit.id] = habit
    newHabits.push(habit)
  }

  // Older tabs may spell a name differently ("Gym", now "GYM")
  const byPlainName = Object.fromEntries(Object.entries(links).map(([name, id]) => [plainName(name), id]))

  const cells = {}
  const pull = []
  const set = []
  const firstLogged = {}
  for (const [month, { habits: rows }] of Object.entries(remote.months)) {
    if (month > monthOf(today)) continue
    const isLive = live.includes(month)
    if (isLive) cells[month] = {}
    for (const [name, texts] of rows) {
      const habitId = links[name] ?? (isLive ? undefined : byPlainName[plainName(name)])
      // What was remembered belongs to the link; a new one starts from the sheet
      const known = justLinked.has(name) ? undefined : before.cells?.[month]?.[name]
      const values = texts.map(readCell)
      if (isLive) cells[month][name] = values
      if (!habits[habitId]) continue
      values.forEach((value, i) => {
        const date = dayOf(month, i)
        if (value === null) return
        if (value && !(firstLogged[habitId] < date)) firstLogged[habitId] = date
        const mine = cellOf(state, habitId, date)
        if (mine === value) return
        const was = known?.[i]
        const sheetWins = was === undefined || was === null ? value !== '' : mine === was
        if (sheetWins) {
          pull.push({ habitId, date, value, mine })
        } else if (isLive) {
          set.push({ date, habit: name, value: mine })
          values[i] = mine
        }
      })
    }
  }
  for (const h of newHabits) h.createdAt = keyToDate(firstLogged[h.id] || today).toISOString()

  const study = planStudy(state, remote.study, today)
  const gymDays = {}
  for (const [month, { plan }] of Object.entries(remote.months)) {
    if (month >= live[0]) plan?.forEach((title, i) => { if (title) gymDays[dayOf(month, i)] = title })
  }
  return {
    push: { set, study: study.push },
    patch: {
      newHabits, pull, tasks: study.tasks,
      sheet: {
        ...before, id: remote.id, name: remote.name, gids: remote.gids,
        links, cells, study: study.known, gymWeek: remote.gymWeek, gymDays,
      },
    },
  }
}

function planStudy(state, rows, today) {
  const push = { save: [], remove: [] }
  const tasks = { add: [], update: [], remove: [] }
  const before = state.sheet.study || {}
  if (!rows) return { push, tasks, known: null }

  const known = {}
  const mine = Object.fromEntries((state.todos || []).map(t => [t.id, t]))
  for (const full of rows) {
    const row = sheetRow(full)
    const { id } = full
    if (!row.date) continue // no date yet, or one that can't be read
    known[id] = row
    const task = mine[id]
    if (!task) {
      if (!before[id]) tasks.add.push({ id, row })
      else if (before[id].gone) known[id] = before[id]
      else if (row.done) known[id] = { ...row, gone: true } // finished, then deleted in the app: the sheet keeps it
      else { push.remove.push(id); delete known[id] }
    } else if (task.dueDate && !same(toRow(task), row)) {
      if (before[id] && !same(toRow(task), before[id])) {
        known[id] = toRow(task)
        push.save.push({ id, ...known[id] })
      } else {
        tasks.update.push({ id, row, mine: toRow(task) })
      }
    }
  }
  const inSheet = new Set(rows.map(r => r.id))
  for (const task of studyTasks(state, before)) {
    if (inSheet.has(task.id)) continue
    if (before[task.id]) {
      if (task.status !== 'done') tasks.remove.push(task.id) // its row was deleted
      continue
    }
    known[task.id] = toRow(task)
    push.save.push({ id: task.id, ...known[task.id] })
  }
  return { push, tasks: { ...tasks, today }, known }
}

export const hasPush = ({ set, study }) => set.length + study.save.length + study.remove.length > 0
export const changesState = (state, { newHabits, pull, tasks, sheet }) =>
  newHabits.length + pull.length + tasks.add.length + tasks.update.length + tasks.remove.length > 0 || !same(state.sheet, sheet)

/** Adds habits and writes cells into the state, except where `mine` no longer holds. */
export function fillCells(state, newHabits, pull) {
  const habits = { ...state.habits }
  const dailyLogs = { ...state.dailyLogs }
  for (const h of newHabits) habits[h.id] ??= h

  for (const { habitId, date, value, mine } of pull) {
    const habit = habits[habitId]
    if (!habit || cellOf(state, habitId, date) !== mine) continue
    const entries = { ...habit.entries }
    // No loggedAt: a widget tap that is still waiting may be newer than this
    if (STATUS[value]) entries[date] = { status: STATUS[value] }
    else delete entries[date]
    habits[habitId] = { ...habit, entries }
    if (habitId === GYM_HABIT) dailyLogs[date] = { ...dailyLogs[date], date, gymStatus: GYM_STATUS[value] }
  }
  return { ...state, habits, dailyLogs }
}

/** Rest days in the gym plan aren't missed days: a schedule change, or null if there are none. */
export function gymDaysSchedule(week) {
  const days = Object.keys(week || {}).filter(d => !/^rest/i.test(week[d].title)).map(Number)
  return days.length && days.length < 7 ? (gym, today) => changeSchedule(gym, { type: 'days', days }, today) : null
}

/** Reducer for APPLY_SHEET. Skips anything the user touched since planSync. */
export function applySheet(state, { newHabits, pull, tasks, sheet }) {
  if (!state.sheet) return state // disconnected meanwhile
  const { habits, dailyLogs } = fillCells(state, newHabits, pull)

  const gym = habits[GYM_HABIT]
  if (gym && !gym.schedule && !state.sheet.gymWeek && Object.values(sheet.links).includes(GYM_HABIT)) {
    const schedule = gymDaysSchedule(sheet.gymWeek)
    if (schedule) habits[GYM_HABIT] = { ...gym, ...schedule(gym, tasks.today) }
  }

  let todos = (state.todos || []).filter(t => !tasks.remove.includes(t.id))
  for (const { id, row, mine } of tasks.update) {
    const task = todos.find(t => t.id === id)
    if (!task || !same(toRow(task), mine)) continue
    const status = row.done ? 'done' : 'pending'
    todos = updateTodos(todos, {
      id, title: row.task, dueDate: dueDate(row), status,
      completedDate: row.done ? task.completedDate || tasks.today : null,
    })
  }
  const have = new Set(todos.map(t => t.id))
  const added = tasks.add.filter(t => !have.has(t.id)).map(({ id, row }) => ({
    id, title: row.task, desc: '', dueDate: dueDate(row), priority: 'medium', category: STUDY_CATEGORY, recurring: 'none',
    status: row.done ? 'done' : 'pending',
    completedDate: row.done ? (row.date < tasks.today ? row.date : tasks.today) : null,
    createdAt: new Date().toISOString(),
  }))
  return { ...state, habits, dailyLogs, todos: [...added, ...todos], sheet }
}

/** Reducer for SHEET_SENT: widget taps that already went to the sheet by themselves. */
export function markSent(state, taps) {
  if (!state.sheet) return state
  const cells = { ...state.sheet.cells }
  const study = state.sheet.study && { ...state.sheet.study }
  for (const { kind, habitId, taskId, date, done, missed } of taps) {
    if (kind === 'task') {
      if (study?.[taskId]) study[taskId] = { ...study[taskId], done }
      continue
    }
    const id = kind === 'gym' ? GYM_HABIT : habitId
    const name = Object.keys(state.sheet.links).find(n => state.sheet.links[n] === id)
    const month = monthOf(date)
    if (!cells[month]?.[name]) continue
    const day = Number(date.slice(8)) - 1
    cells[month] = { ...cells[month], [name]: cells[month][name].map((v, i) => (i === day ? (done ? DONE : missed ? MISSED : '') : v)) }
  }
  return { ...state, sheet: { ...state.sheet, cells, study } }
}

// ── Gym plan and downloads ─────────────────────────────────────────────────
/** Where the gym plan is: the connected sheet, or else the uploaded Excel file. */
export const gymSource = ({ sheet, plan }) => (sheet?.gymWeek ? sheet : plan)

/** { title, note, items } planned for a day; null without a plan. */
export function gymPlan(sheet, day) {
  const weekly = sheet?.gymWeek?.[keyToDate(day).getDay()]
  const title = sheet?.gymDays?.[day]
  if (!title) return weekly?.title ? weekly : null
  // The month tab can move a workout to another day
  const from = Object.values(sheet.gymWeek || {}).find(w => w.title.toUpperCase().startsWith(title.toUpperCase()))
  return from || { title, note: '', items: [] }
}

export const monthName = (month) => keyToDate(`${month}-01`).toLocaleDateString('en', { month: 'long', year: 'numeric' })

/** Opens with the Google account of the browser; the file keeps the sheet's own look. */
export const downloadUrl = ({ id, gids }, month) => (month
  ? `https://docs.google.com/spreadsheets/d/${id}/export?format=pdf&gid=${gids[month]}&portrait=false&fitw=true`
  : `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`)

/** On the first three days of a month: the month that just ended, if it has a tab. */
export function endedMonth(sheet, today = dateKey(new Date())) {
  const month = monthBefore(monthOf(today))
  return Number(today.slice(8)) <= 3 && sheet?.gids?.[month] !== undefined ? month : null
}
