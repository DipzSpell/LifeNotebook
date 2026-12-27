/**
 * excelPlan.js — turns an uploaded Excel file into habits, a gym plan and tasks.
 *
 * Tabs it knows: a month ("Dec 2026") with a "Protocols" or "Habit" row holding
 * the day numbers; "GYM PLAN"; and any tab whose header has a Date or Day column
 * and a Task or Subject column. The same tabs as the Google Sheet has
 * (sheetScript.js reads those).
 *
 * Importing only adds: a day that already has something in the app stays as it is.
 */
import { addDays, keyToDate } from './storage.js'
import {
  GYM_HABIT, STUDY_CATEGORY, cellOf, fillCells, gymDaysSchedule, monthOf, newHabit, plainName, readCell,
} from './sheetSync.js'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const HEADERS = {
  date: /^(date|tarikh)$/i,
  day: /^(day|din|weekday)$/i,
  time: /^(time|start|from|start time|samay)$/i,
  task: /^(task|title|topic|subject|chapter|activity|kaam|to ?do|exam|paper)$/i,
  done: /^(done|status|complete|completed|ho gaya)$/i,
}

const two = (n) => String(n).padStart(2, '0')
const text = (value) => String(value ?? '').trim()
const cellsOf = (row, count) => Array.from({ length: count }, (_, i) => text(row[i]))

/** 'Dec 2026' -> '2026-12' */
function monthKey(name) {
  const match = name.match(/^([a-z]{3})[a-z]*[\s-]+(\d{4})$/i)
  const n = match ? MONTHS.indexOf(match[1].toLowerCase()) : -1
  return n < 0 ? null : `${match[2]}-${two(n + 1)}`
}

const weekday = (value) => {
  const word = text(value).toLowerCase()
  return /^(sun|mon|tue|tues|wed|wednes|thu|thur|thurs|fri|sat|satur)(day)?$/.test(word) ? DAYS.indexOf(word.slice(0, 3)) : -1
}

/** Excel's day number, 2026-12-28, 28/12/2026 (day first) or 28 Dec 2026 */
export function readDate(value) {
  let y, m, d
  if (typeof value === 'number') {
    if (value < 36526 || value > 73050) return null // 2000 to 2099
    const date = new Date(Math.floor(value - 25569) * 86400000)
    return date.toISOString().slice(0, 10)
  }
  const s = text(value)
  let match
  if ((match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [, y, m, d] = match
  else if ((match = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [, d, m, y] = match
  else if ((match = s.match(/^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{4})$/i))) {
    [, d, m, y] = match
    m = MONTHS.indexOf(m.toLowerCase()) + 1
  } else return null
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === Number(d) ? date.toISOString().slice(0, 10) : null
}

/** Part of a day, "9 AM", "8:30 pm", "14:00" or "9:00 - 10:00" (its start) -> "09:00" */
export function readTime(value) {
  if (typeof value === 'number') {
    const minutes = Math.round((value % 1) * 1440) % 1440
    return minutes || (value >= 0 && value < 1) ? `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}` : ''
  }
  const match = text(value).match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*([ap])?\.?m?\.?(?:\s*(?:-|–|to)\s*\d.*)?$/i)
  if (!match) return ''
  let hour = Number(match[1])
  if (match[3]) hour = (hour % 12) + (match[3].toLowerCase() === 'p' ? 12 : 0)
  return hour > 23 || Number(match[2] || 0) > 59 ? '' : `${two(hour)}:${match[2] || '00'}`
}

function readMonth(rows, month) {
  const head = rows.findIndex(row => /^(protocols?|habits?)$/i.test(text(row[0])))
  if (head < 0) return null
  const [y, m] = month.split('-').map(Number)
  const length = new Date(y, m, 0).getDate()
  const columns = [] // columns[0] is where day 1 is
  rows[head].forEach((value, c) => {
    if (c > 0 && columns.length < length && text(value) === String(columns.length + 1)) columns.push(c)
  })
  const pick = (row) => columns.map(c => text(row[c]))
  const habits = []
  let r = head + 1
  for (; r < rows.length; r++) {
    const name = text(rows[r][0])
    if (name.toUpperCase() === 'TOTAL' || (!name && habits.length)) break
    if (name) habits.push([name, pick(rows[r]).map(readCell)])
  }
  const plan = rows.slice(r).find(row => /^plan\b/i.test(text(row[0])))
  return { habits, plan: plan ? pick(plan) : null }
}

function readGym(rows) {
  const week = {}
  let block = null
  for (const row of rows) {
    const [first, title, name, sets, note] = cellsOf(row, 5)
    const day = weekday(first)
    if (day >= 0) block = week[day] = { title, note, items: [] }
    else if (first) block = null
    if (block && name.length > 1) block.items.push({ name, sets, note: first ? '' : note })
  }
  return Object.keys(week).length ? week : null
}

/** Rows of a timetable; null when the tab has no such header. */
function readTasks(rows) {
  let columns
  const head = rows.slice(0, 15).findIndex(row => {
    columns = Object.fromEntries(Object.entries(HEADERS).map(([key, word]) => [key, row.findIndex(v => word.test(text(v)))]))
    return columns.task >= 0 && (columns.date >= 0 || columns.day >= 0)
  })
  if (head < 0) return null
  const list = []
  let skipped = 0
  let last = ''
  for (const row of rows.slice(head + 1)) {
    const at = (key) => (columns[key] < 0 ? '' : row[columns[key]] ?? '')
    // A date or day written once, over several rows
    const dated = columns.date >= 0 ? at('date') : at('day')
    if (text(dated)) last = dated
    const title = text(at('task'))
    if (!title) continue
    const date = readDate(last)
    const day = date ? -1 : weekday(last)
    if (!date && day < 0) {
      skipped++
      continue
    }
    list.push({ title, date, day, time: readTime(at('time')), done: /^([✓✔y]|yes|done|true|1|completed?|haan)$/i.test(text(at('done'))) })
  }
  return { list, skipped }
}

/** What an uploaded file holds, from the tabs readXlsx gives. */
export function readPlan(tabs) {
  const plan = { months: {}, gymWeek: null, tasks: [], skipped: 0, ignored: [] }
  for (const { name, rows } of tabs) {
    const month = monthKey(name)
    const grid = month && readMonth(rows, month)
    if (grid) {
      plan.months[month] = grid
      continue
    }
    const gym = /gym|workout/i.test(name) && readGym(rows)
    if (gym) {
      plan.gymWeek = gym
      continue
    }
    const tasks = readTasks(rows)
    if (tasks) {
      plan.tasks.push(...tasks.list)
      plan.skipped += tasks.skipped
    } else if (rows.length) plan.ignored.push(name)
  }
  return plan
}

/** Compares the file with the app: what importing it would add. */
export function planImport(state, file, today) {
  const months = Object.keys(file.months).sort()
  const now = monthOf(today)
  // Habits come from this month's tab, or else the next one, or else the last
  const main = file.months[now] ? now : months.find(m => m > now) || months.at(-1)

  const byName = {}
  for (const h of Object.values(state.habits)) if (h.type === 'good') byName[plainName(h.name)] ??= h.id
  const newHabits = []
  for (const [name] of file.months[main]?.habits || []) {
    const key = plainName(name)
    if (!key || byName[key]) continue
    const habit = newHabit(name)
    byName[key] = habit.id
    if (!state.habits[habit.id]) newHabits.push(habit)
  }

  const ticks = []
  const firstLogged = {}
  const gymDays = {}
  for (const [month, { habits, plan }] of Object.entries(file.months)) {
    for (const [name, values] of habits) {
      const habitId = byName[plainName(name)]
      if (!habitId) continue
      values.forEach((value, i) => {
        const date = `${month}-${two(i + 1)}`
        if (!value || date > today || cellOf(state, habitId, date)) return
        if (!(firstLogged[habitId] < date)) firstLogged[habitId] = date
        ticks.push({ habitId, date, value, mine: '' })
      })
    }
    plan?.forEach((title, i) => { if (title) gymDays[`${month}-${two(i + 1)}`] = title })
  }
  for (const h of newHabits) h.createdAt = keyToDate(firstLogged[h.id] || today).toISOString()

  const seen = new Set((state.todos || []).flatMap(t => [t.id, t.seriesId, `${plainName(t.title)} ${t.dueDate}`]))
  const tasks = []
  for (const { title, date, day, time, done } of file.tasks) {
    const weekly = !date
    let on = date
    if (weekly) for (on = today; keyToDate(on).getDay() !== day;) on = addDays(on, 1)
    const dueDate = `${on}T${time || '23:59'}`
    const id = `excel_${weekly ? DAYS[day] : date}_${time.replace(':', '')}_${plainName(title).replace(/ /g, '_')}`
    const same = `${plainName(title)} ${dueDate}`
    if (seen.has(id) || seen.has(same)) continue
    seen.add(id).add(same)
    const finished = done && !weekly
    tasks.push({
      id, title, desc: '', dueDate, priority: 'medium', category: STUDY_CATEGORY, recurring: weekly ? 'weekly' : 'none',
      status: finished ? 'done' : 'pending', completedDate: finished ? (on < today ? on : today) : null,
    })
  }

  const gym = file.gymWeek || Object.keys(gymDays).length ? { gymWeek: file.gymWeek, gymDays } : null
  return { newHabits, ticks, tasks, gym, today }
}

/** Reducer for IMPORT_PLAN; parts the user left out are empty. */
export function applyImport(state, { newHabits, ticks, tasks, gym, today }) {
  const next = fillCells(state, newHabits, ticks)
  const have = new Set((state.todos || []).map(t => t.id))
  const createdAt = new Date().toISOString()
  next.todos = [...tasks.filter(t => !have.has(t.id)).map(t => ({ ...t, createdAt })), ...(state.todos || [])]
  if (gym) {
    next.plan = {
      gymWeek: gym.gymWeek || state.plan?.gymWeek || null,
      gymDays: { ...state.plan?.gymDays, ...gym.gymDays },
    }
    const habit = next.habits[GYM_HABIT]
    const schedule = habit && !habit.schedule && gymDaysSchedule(gym.gymWeek)
    if (schedule) next.habits = { ...next.habits, [GYM_HABIT]: { ...habit, ...schedule(habit, today) } }
  }
  return next
}

/** Reducer for SET_WORKOUT: a workout of the uploaded plan, changed in the app. */
export function setWorkout(state, { title, items }) {
  if (!state.plan?.gymWeek) return state
  const gymWeek = Object.fromEntries(Object.entries(state.plan.gymWeek)
    .map(([day, workout]) => [day, workout.title === title ? { ...workout, items } : workout]))
  return { ...state, plan: { ...state.plan, gymWeek } }
}
