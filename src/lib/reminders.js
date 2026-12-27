/**
 * reminders.js — works out which reminders exist, from the app state alone.
 *
 * Pure logic: delivery is in notifications.js (phone / browser) and
 * hooks/useReminders.js (timing). Dates are local, like everything else here.
 */
import { addDays, dateKey } from './storage.js'
import { habitStreak, isDue } from './habits.js'

const HOUR = 60 * 60_000
const DATE_ONLY_TIME = '23:59' // what Todo.jsx stores when no time is picked
const DATE_ONLY_HOUR = 9       // remind for those in the morning, not at midnight

/** How late a missed reminder is still worth showing. */
const GRACE = { task: 24 * HOUR, morning: 3 * HOUR, evening: 3 * HOUR, streak: 4 * HOUR, weekly: 24 * HOUR }

const atHour = (now, dayOffset, hour) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour)

export function taskReminderTime(task) {
  if (!task.dueDate) return null
  const [day, time] = task.dueDate.split('T')
  const at = new Date(`${day}T${!time || time === DATE_ONLY_TIME ? `0${DATE_ONLY_HOUR}:00` : time}`)
  return Number.isNaN(at.getTime()) ? null : at
}

/**
 * @returns [{ key, kind, at: Date, title, body, path }] sorted by time, from
 * recently missed ones up to `days` ahead.
 */
export function buildReminders({ settings, todos = [], habits = {}, dailyLogs = {}, weekGoals = {} }, now = new Date(), days = 14) {
  if (!settings?.notificationsEnabled) return []
  const list = []

  for (const task of todos) {
    const at = task.status === 'done' ? null : taskReminderTime(task)
    if (at) {
      list.push({
        key: `task_${task.id}_${task.dueDate}`, kind: 'task', at, path: '/todo',
        title: 'Task due ⏰', body: task.title,
      })
    }
  }

  for (let i = 0; i < days; i++) {
    const morning = atHour(now, i, 8)
    const day = dateKey(morning)
    if (settings.morningReminder && !dailyLogs[day]?.loggedAt) {
      list.push({
        key: `morning_${day}`, kind: 'morning', at: morning, path: '/log',
        title: 'Good morning ☀️', body: 'Start your day — fill in your daily log.',
      })
    }
    if (settings.eveningReminder) {
      list.push({
        key: `evening_${day}`, kind: 'evening', at: atHour(now, i, 21), path: '/log',
        title: 'How was your day? 🌙', body: "Update today's log before you sleep.",
      })
    }
  }

  if (settings.weeklyReminder) {
    for (let i = 0; i < days; i++) {
      const at = atHour(now, i, 19)
      const day = dateKey(at)
      if (at.getDay() !== 0 || weekGoals[addDays(day, 1)]) continue // reviewed already
      list.push({
        key: `weekly_${day}`, kind: 'weekly', at, path: '/review',
        title: 'Your week in review 📊', body: 'See how it went and pick one goal for next week.',
      })
    }
  }

  if (settings.streakAlert) {
    // Only today and tomorrow: a streak alive now is over by the day after
    for (const i of [0, 1]) {
      const at = atHour(now, i, 20)
      const day = dateKey(at)
      const atRisk = Object.values(habits).filter(h =>
        !h.entries?.[day]?.status && isDue(h, day) && habitStreak(h, day).count > 0)
      if (!atRisk.length) continue
      const names = atRisk.slice(0, 3).map(h => h.name).join(', ')
      const more = atRisk.length > 3 ? ` +${atRisk.length - 3} more` : ''
      list.push({
        key: `streak_${day}`, kind: 'streak', at, path: '/habits',
        title: 'Streak at risk 🔥', body: `Not logged yet today: ${names}${more}`,
      })
    }
  }

  return list
    .filter(r => r.at.getTime() > now.getTime() - GRACE[r.kind] && r.at < atHour(now, days, 0))
    .sort((a, b) => a.at - b.at)
}

/** Reminders whose time came after `since` (ms) and up to now. */
export const dueReminders = (reminders, since, now = Date.now()) =>
  reminders.filter(r => r.at.getTime() > since && r.at.getTime() <= now)

/** Stable positive 31-bit id, as Android needs an integer per notification. */
export function reminderId(key) {
  let hash = 0
  for (const ch of key) hash = (hash * 31 + ch.codePointAt(0)) | 0
  return (hash & 0x7fffffff) || 1
}
