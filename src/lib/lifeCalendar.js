/**
 * lifeCalendar.js — a dot for each week of a life, each day of the year, or each day until a goal.
 *
 * Each calendar is { total, now, left, percent }: how many dots there are, which one is now (counted from 0;
 * `total` when all of it is over), how many come after it, and how much is over with now included.
 * DotsWidget.java counts by the same rules, as it works without the app.
 */
import { addDays, dateKey, keyToDate, todayKey } from './storage.js'
import { daysUntil, nextDate, sortCountdowns } from './countdowns.js'

export const LIFE_YEARS = 90
export const MOST_YEARS = 120
/** Of the dot for now, and the text below it. Also in DotsWidget.java, where the first one is used if none is chosen. */
export const DOT_COLOURS = [['Orange', '#FF8A4C'], ['Green', '#6FDE8C'], ['Blue', '#8FD3FF'], ['Pink', '#FF8FCB'], ['Yellow', '#FFD93B']]
/** Longer goals get a dot for each week instead. */
const MOST_DAYS = 3660

const calendar = (total, now) => {
  const on = Math.max(0, Math.min(now, total))
  return { total, now: on, left: Math.max(0, total - on - 1), percent: Math.min(100, Math.floor((on + 1) / total * 100)) }
}

/** `born` is yyyy-mm-dd. Null when it is missing or still to come. */
export function lifeWeeks(born, years = LIFE_YEARS, today = todayKey()) {
  if (!/^\d{4}-\d\d-\d\d$/.test(born || '') || born > today) return null
  const [year, month, day] = born.split('-').map(Number)
  const end = dateKey(new Date(year + years, month - 1, day))
  return calendar(Math.floor(daysUntil(end, born) / 7), Math.floor(daysUntil(today, born) / 7))
}

export function yearDays(today = todayKey()) {
  const year = today.slice(0, 4)
  return calendar(daysUntil(`${year}-12-31`, `${year}-01-01`) + 1, daysUntil(today, `${year}-01-01`))
}

/** The day a countdown is counted from: chosen, or the day it was added. A yearly one starts when it last was. */
export function startOf({ id, date, yearly, from }, today = todayKey()) {
  if (yearly) {
    const next = nextDate({ date, yearly }, today)
    const before = keyToDate(next)
    before.setFullYear(before.getFullYear() - 1)
    return addDays(dateKey(before), 1)
  }
  const added = Number(/^countdown_(\d{13})$/.exec(id || '')?.[1])
  const start = from || (added ? dateKey(added) : today)
  return start < today ? start : today
}

/** The countdown on the goal calendar: the one to show first, else the nearest. Null without one. */
export function goalDays(countdowns, today = todayKey()) {
  const goal = sortCountdowns(countdowns, today).coming[0]
  if (!goal) return null
  const start = startOf(goal, today)
  const days = daysUntil(goal.day, start) + 1
  const weeks = days > MOST_DAYS
  const size = weeks ? 7 : 1
  return { name: goal.name, icon: goal.icon, day: goal.day, days: goal.days, weeks, ...calendar(Math.ceil(days / size), Math.floor(daysUntil(today, start) / size)) }
}

/** How many dots go in a row so that they are as large as they can be. Also in DotsWidget.java. */
export function columnsFor(total, width, height) {
  let best = 1
  let size = 0
  for (let columns = 1; columns <= total; columns++) {
    const cell = Math.min(width / columns, height / Math.ceil(total / columns))
    if (cell > size) [best, size] = [columns, cell]
    else if (width / columns < size) break
  }
  return best
}
