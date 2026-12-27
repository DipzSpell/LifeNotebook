/**
 * widget.js — what the Android home screen widget shows, and what its taps
 * mean for the app state. The widget itself is in android/…/TodayWidget.java;
 * hooks/useWidget.js connects the two.
 *
 * The widget works without the app, so it is given a week in advance. Its taps
 * wait in a queue on the phone until the app next opens.
 */
import { addDays, todayKey } from './storage.js'
import { isDone, isDue, isRestDay } from './habits.js'
import { waterActions, waterOn } from './water.js'

const DAYS_AHEAD = 7

export function widgetSnapshot(state, uid, today = todayKey()) {
  const habits = Object.values(state.habits).filter(h => h.type === 'good')
  const days = {}
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i)
    days[day] = {
      water: waterOn(state, day),
      habits: habits.filter(h => !isRestDay(h, day)).map(h => ({
        id: h.id, name: h.name, icon: h.icon, done: isDone(h, day), due: isDue(h, day),
      })),
    }
  }
  return { uid, waterGoal: state.settings?.waterGoal || 8, days }
}

/**
 * Turns queued taps into reducer actions.
 * @param taps [{ kind: 'habit', habitId, done, date, at } | { kind: 'water', date, at }], oldest first
 */
export function tapActions(state, taps) {
  const water = {}
  const habits = {}
  for (const tap of taps) {
    if (tap.kind === 'water') water[tap.date] = (water[tap.date] || 0) + 1
    else habits[`${tap.date} ${tap.habitId}`] = tap // the last tap on a habit decides
  }

  const actions = Object.entries(water).flatMap(([date, glasses]) => waterActions(state, date, glasses).actions)
  for (const { habitId, done, date, at } of Object.values(habits)) {
    const habit = state.habits[habitId]
    if (!habit) continue // deleted since
    const entry = habit.entries?.[date]
    // Changed in the app, or on another device, after the tap
    if (entry?.loggedAt && new Date(entry.loggedAt).getTime() > at) continue
    actions.push({ type: 'LOG_HABIT', payload: { habitId, date, status: done ? 'done' : null } })
  }
  return actions
}
