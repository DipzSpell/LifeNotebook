/**
 * countdowns.js — days left until a date.
 *
 * state.countdowns: [{ id, name, icon, date: 'yyyy-mm-dd', yearly, first }]
 *   yearly  comes back every year, like a birthday
 *   from    the day the goal calendar starts, if not the day it was added; see lifeCalendar.js
 *   first   shown before nearer ones; at most one has it
 * CountdownWidget.java counts by the same rules, as it works without the app.
 */
import { dateKey, keyToDate, todayKey } from './storage.js'

/** The day it counts to: for a yearly one the next time it comes. */
export function nextDate({ date, yearly }, today = todayKey()) {
  if (!yearly || date >= today) return date
  const [, month, day] = date.split('-').map(Number)
  const year = Number(today.slice(0, 4))
  const thisYear = dateKey(new Date(year, month - 1, day))
  return thisYear >= today ? thisYear : dateKey(new Date(year + 1, month - 1, day))
}

/** Rounded, because a clock change makes a day an hour longer or shorter. */
export const daysUntil = (day, today = todayKey()) => Math.round((keyToDate(day) - keyToDate(today)) / 86_400_000)

/** What is still to come (the one to show first leads, then the nearest), and what is over (latest first). */
export function sortCountdowns(countdowns = [], today = todayKey()) {
  const all = countdowns.map(c => ({ ...c, day: nextDate(c, today), days: daysUntil(nextDate(c, today), today) }))
  return {
    coming: all.filter(c => c.days >= 0).sort((a, b) => !!b.first - !!a.first || a.days - b.days),
    past: all.filter(c => c.days < 0).sort((a, b) => b.days - a.days),
  }
}

export function daysText(days) {
  if (days === 0) return 'Today'
  const n = Math.abs(days)
  return `${n.toLocaleString()} ${n === 1 ? 'day' : 'days'}${days < 0 ? ' ago' : ''}`
}

export const isValidDate = (date) => /^(19|20|21)\d\d-\d\d-\d\d$/.test(date)
