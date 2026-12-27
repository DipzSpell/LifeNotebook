/**
 * habits.js — when a habit is due, and how long its streak is.
 *
 * habit.schedule
 *   (missing)                      every day
 *   { type: 'days', days: [1, 3] } those weekdays only (0 = Sunday)
 *   { type: 'weekly', times: 4 }   any days, that many times Monday to Sunday
 * habit.pastSchedules              [{ until, schedule }], oldest first, so that
 *                                  changing the plan doesn't rewrite old days.
 *
 * Streak freezes aren't stored: each habit may miss FREEZES_PER_MONTH planned
 * days in a calendar month before its streak ends. A frozen day neither adds
 * to the streak nor breaks it.
 */
import { dateKey, todayKey } from './storage.js'

export const FREEZES_PER_MONTH = 2
// Monday first, as everywhere else in the app
export const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]

const toDate = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const addDays = (key, n) => {
  const d = toDate(key)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}
const mondayOf = (key) => addDays(key, -((toDate(key).getDay() + 6) % 7))

const statusOn = (habit, day) => habit.entries?.[day]?.status
export const isDone = (habit, day) => statusOn(habit, day) === (habit.type === 'bad' ? 'clean' : 'done')

function scheduleOn(habit, day) {
  const past = habit.pastSchedules?.find(p => day < p.until)
  return past ? past.schedule : habit.schedule
}

const timesPerWeek = (schedule) =>
  schedule?.type === 'weekly' ? schedule.times : schedule?.type === 'days' ? schedule.days.length : 7

/** Times done from Monday up to, but not including, `end`. */
function doneSinceMonday(habit, monday, end) {
  let done = 0
  for (let day = monday; day < end; day = addDays(day, 1)) if (isDone(habit, day)) done++
  return done
}

/** { done, times } for the week around `day`; null unless it's a times-a-week habit. */
export function weekProgress(habit, day = todayKey()) {
  const schedule = scheduleOn(habit, day)
  if (schedule?.type !== 'weekly') return null
  const monday = mondayOf(day)
  return { done: doneSinceMonday(habit, monday, addDays(monday, 7)), times: schedule.times }
}

/** Has to be done on this day. A times-a-week habit only does once the days
 *  left in the week are all needed. */
export function isDue(habit, day) {
  if (habit.createdAt && day < dateKey(habit.createdAt)) return false // didn't exist yet
  const schedule = scheduleOn(habit, day)
  if (schedule?.type === 'days') return schedule.days.includes(toDate(day).getDay())
  if (schedule?.type === 'weekly') {
    const monday = mondayOf(day)
    const needed = schedule.times - doneSinceMonday(habit, monday, day)
    const daysLeft = 7 - Math.round((toDate(day) - toDate(monday)) / 86_400_000)
    return needed >= daysLeft
  }
  return true
}

/** Nothing to do on this day: not one of its weekdays, or the week is complete. */
export function isRestDay(habit, day) {
  if (isDone(habit, day)) return false
  const week = weekProgress(habit, day)
  return week ? week.done >= week.times : !isDue(habit, day)
}

/** How many habits counted on a day, and how many of those were done. */
export function dayProgress(habits, day) {
  const counted = habits.filter(h => isDone(h, day) || isDue(h, day))
  return { done: counted.filter(h => isDone(h, day)).length, total: counted.length }
}

// ── Streaks ────────────────────────────────────────────────────────────────
function countStreak(habit, today) {
  const first = Object.keys(habit.entries || {}).filter(day => isDone(habit, day)).sort()[0]
  const weekly = habit.schedule?.type === 'weekly'
  const used = {}
  const frozen = new Set()
  let count = 0
  let best = 0

  const add = () => { best = Math.max(best, ++count) }
  // Spends `missed` freezes if this month still has them, else ends the streak
  const miss = (day, missed) => {
    const month = day.slice(0, 7)
    if (count > 0 && (used[month] || 0) + missed <= FREEZES_PER_MONTH) {
      used[month] = (used[month] || 0) + missed
      return true
    }
    count = 0
    return false
  }

  if (first && weekly) {
    for (let monday = mondayOf(first); monday <= today; monday = addDays(monday, 7)) {
      const next = addDays(monday, 7)
      // Weeks from before a plan change are held to the easier of the plans
      const times = Math.min(
        habit.schedule.times,
        timesPerWeek(scheduleOn(habit, monday)), timesPerWeek(scheduleOn(habit, addDays(monday, 6))),
      )
      const done = doneSinceMonday(habit, monday, next)
      if (done >= times) add()
      else if (next <= today) miss(monday, times - done)
    }
  } else if (first) {
    for (let day = first; day <= today; day = addDays(day, 1)) {
      const status = statusOn(habit, day)
      if (isDone(habit, day)) add()
      else if (day === today && !status) break // still time to do it
      else if (scheduleOn(habit, day)?.type === 'weekly' || !isDue(habit, day)) continue
      else if (habit.type === 'bad' && status === 'done') count = 0 // a slip is not a missed day
      else if (miss(day, 1)) frozen.add(day)
    }
  }

  return {
    count,
    best,
    unit: weekly ? 'week' : 'day',
    freezesLeft: FREEZES_PER_MONTH - (used[today.slice(0, 7)] || 0),
    frozen, // days a freeze covered; empty for times-a-week habits
  }
}

// Asked for by every row on every render; a habit object never changes in place
const cache = new WeakMap()

/** The habit's streak as it stands on `today`. */
export function habitStreak(habit, today = todayKey()) {
  const hit = cache.get(habit)
  if (hit?.today === today) return hit.streak
  const streak = countStreak(habit, today)
  cache.set(habit, { today, streak })
  return streak
}

export const streakText = ({ count, unit }) => `${count} ${unit}${count === 1 ? '' : 's'}`

/** A streak in days, to compare habits counted in days and in weeks. */
export const streakDays = (count, unit) => (unit === 'week' ? count * 7 : count)

// ── Schedule ───────────────────────────────────────────────────────────────
export function scheduleText(schedule) {
  if (schedule?.type === 'weekly') return schedule.times === 1 ? 'Once a week' : `${schedule.times} times a week`
  if (schedule?.type === 'days') {
    return WEEKDAYS.filter(([n]) => schedule.days.includes(n)).map(([, name]) => name).join(', ')
  }
  return 'Every day'
}

/** The fields to save when a habit's plan changes today. */
export function changeSchedule(habit, schedule, today = todayKey()) {
  if (JSON.stringify(habit.schedule ?? null) === JSON.stringify(schedule ?? null)) return {}
  const past = habit.pastSchedules || []
  // Changed twice in one day: the plan in between never applied to anything
  if (past.at(-1)?.until === today) return { schedule }
  return { schedule, pastSchedules: [...past, { until: today, schedule: habit.schedule }] }
}
