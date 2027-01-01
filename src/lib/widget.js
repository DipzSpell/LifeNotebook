/**
 * widget.js — what the Android home screen widgets show, and what taps on them
 * mean for the app state. The widgets are in android/app/src/main/java;
 * hooks/useWidget.js connects the two.
 *
 * Widgets work without the app, so they are given a week in advance. Their taps
 * wait in a queue on the phone until the app next opens.
 */
import { addDays, mondayOf, todayKey } from './storage.js'
import { habitStreak, isDone, isDue, isRestDay, timesPerWeek } from './habits.js'
import { mistakeActions, mistakeSnapshot } from './mistakes.js'
import { LIFE_YEARS, startOf } from './lifeCalendar.js'
import { NEW_STUDY, studySnapshot } from './study.js'
import { waterActions, waterOn } from './water.js'
import { gymPlan, gymSource, hasLocalChanges } from './sheetSync.js'

const DAYS_AHEAD = 7
const MAX_TASKS = 30
const GYM_HABIT = 'habit_gym'

const dueDay = (task) => task.dueDate?.split('T')[0]
const byDue = (a, b) => a.dueDate.localeCompare(b.dueDate)

/** 'done', 'rest', 'skipped' or undefined. 'workout' is a gym day that comes
 *  from the workout log, so a widget can't undo it. */
function gymOn({ dailyLogs, fitnessLogs, habits }, day) {
  if (fitnessLogs[day]?.workoutType) return 'workout'
  if (habits[GYM_HABIT] && isDone(habits[GYM_HABIT], day)) return 'done'
  return dailyLogs[day]?.gymStatus || undefined
}

/** Marked as not done (✗), which is more than not being done yet. */
const isMissed = (state, habit, day) =>
  habit.entries?.[day]?.status === 'failed' || (habit.id === GYM_HABIT && gymOn(state, day) === 'skipped')

/** Still open on that day (late ones included), or finished on it. */
const tasksOn = (tasks, day, inSheet) => tasks
  .filter(t => (t.status === 'done' ? t.completedDate === day : dueDay(t) <= day))
  .sort(byDue).slice(0, MAX_TASKS)
  .map(t => ({ id: t.id, title: t.title, due: t.dueDate, done: t.status === 'done', sheet: Boolean(inSheet[t.id]) }))

/** Without today being done or missed: StreakWidget.java adds that, so that a tap counts at once. */
function streakOn(habit, today, doneToday) {
  if (habit.entries?.[today]?.status === 'failed') habit = { ...habit, entries: { ...habit.entries, [today]: undefined } }
  const { count, unit, freezesLeft } = habitStreak(habit, today)
  const weeks = unit === 'week'
  return { before: count - (doneToday && !weeks ? 1 : 0), weeks, freezes: freezesLeft }
}

export function widgetSnapshot(state, uid, today = todayKey()) {
  const habits = Object.values(state.habits).filter(h => h.type === 'good')
  const tasks = (state.todos || []).filter(t => t.dueDate)
  const habitDone = (h, day) => isDone(h, day) || (h.id === GYM_HABIT && /done|workout/.test(gymOn(state, day)))

  const inSheet = state.sheet?.study || {}
  const gymName = (h, day) => {
    const plan = gymPlan(gymSource(state), day)?.title
    return plan ? `${h.name} · ${plan}` : h.name
  }

  const days = {}
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i)
    days[day] = {
      water: waterOn(state, day),
      tasks: tasksOn(tasks, day, inSheet),
      habits: habits.filter(h => habitDone(h, day) || !isRestDay(h, day)).map(h => ({
        id: h.id, name: h.id === GYM_HABIT ? gymName(h, day) : h.name, icon: h.icon,
        done: habitDone(h, day), missed: !habitDone(h, day) && isMissed(state, h, day), due: isDue(h, day), gym: h.id === GYM_HABIT,
      })),
    }
  }

  // This month and this week. log: 1 = done, 0 = planned but not done
  const log = {}
  const waterWeek = {}
  const gym = {}
  const monthStart = `${today.slice(0, 7)}-01`
  const monday = mondayOf(today)
  for (let day = monday < monthStart ? monday : monthStart; day < addDays(today, DAYS_AHEAD); day = addDays(day, 1)) {
    log[day] = {}
    for (const h of habits) {
      if (habitDone(h, day)) log[day][h.id] = 1
      else if (isDue(h, day)) log[day][h.id] = 0
    }
    if (day >= monday && day < today) waterWeek[day] = waterOn(state, day)
    const status = gymOn(state, day)
    if (status) gym[day] = status
  }

  return {
    uid,
    waterGoal: state.settings?.waterGoal || 8,
    days,
    upcoming: tasks.filter(t => t.status !== 'done' && dueDay(t) >= today).sort(byDue).slice(0, MAX_TASKS)
      .map(t => ({ id: t.id, title: t.title, due: t.dueDate, sheet: Boolean(inSheet[t.id]) })),
    today,
    // Counted by CountdownWidget.java and DotsWidget.java themselves
    countdowns: (state.countdowns || []).map(c => ({ name: c.name, icon: c.icon, date: c.date, yearly: c.yearly, first: c.first, from: startOf(c, today) })),
    life: { born: state.profile?.dob || '', years: state.settings?.lifeYears || LIFE_YEARS, colour: state.settings?.dotColour },
    study: studySnapshot(state.study || NEW_STUDY, state.timer, today),
    mistakes: mistakeSnapshot(state.mistakes || {}, today),
    habits: habits.map(h => ({ id: h.id, name: h.name, icon: h.icon, streak: streakOn(h, today, isDone(h, today)) })),
    log,
    waterWeek,
    gym,
    gymTarget: state.habits[GYM_HABIT] ? timesPerWeek(state.habits[GYM_HABIT].schedule) : 0,
    // For SheetSyncJob.java, which talks to the sheet while the app is closed.
    // `current`: the sheet knows everything the app does, so it can be shown as is
    sheet: state.sheet?.id ? {
      url: state.sheet.url,
      key: state.sheet.key,
      links: Object.fromEntries(Object.entries(state.sheet.links).filter(([, id]) => state.habits[id])),
      current: !hasLocalChanges(state, today),
    } : null,
  }
}

const changedAfter = (loggedAt, at) => !!loggedAt && new Date(loggedAt).getTime() > at

const statusOf = ({ done, missed }) => (done ? 'done' : missed ? 'failed' : null)

function gymActions({ dailyLogs, fitnessLogs, habits }, tap) {
  const { date, done, missed, at } = tap
  if (!done && fitnessLogs[date]?.workoutType) return []
  const entry = habits[GYM_HABIT]?.entries?.[date]
  if (changedAfter(entry?.loggedAt, at)) return []
  const actions = [{ type: 'SAVE_DAILY_LOG', payload: { date, log: { gymStatus: done ? 'done' : missed ? 'skipped' : '' } } }]
  if (!done && !missed && !dailyLogs[date]?.gymStatus) actions.pop()
  if (habits[GYM_HABIT]) actions.push({ type: 'LOG_HABIT', payload: { habitId: GYM_HABIT, date, status: statusOf(tap) } })
  return actions
}

/**
 * Turns queued taps into reducer actions.
 * @param taps oldest first, each with { kind, date, at } and
 *   'habit': habitId, done, missed · 'task': taskId, done · 'gym': done, missed · 'water': nothing more
 *   'mistake': done (false takes one back)
 */
export function tapActions(state, taps) {
  const water = {}
  const last = {}
  for (const tap of taps) {
    if (tap.kind === 'mistake') continue
    if (tap.kind === 'water') water[tap.date] = (water[tap.date] || 0) + 1
    // The last tap decides. A task is one thing, whichever day it was tapped on
    else if (tap.kind === 'task') last[`task ${tap.taskId}`] = tap
    else last[`${tap.kind} ${tap.date} ${tap.habitId || ''}`] = tap
  }

  // `sent`: SheetSyncJob already told the sheet, so a newer change there counts
  const sent = taps.filter(t => t.sent)
  const actions = Object.entries(water).flatMap(([date, glasses]) => waterActions(state, date, glasses).actions)
  actions.push(...mistakeActions(state.mistakes || {}, taps.filter(t => t.kind === 'mistake')))
  for (const tap of Object.values(last)) {
    const { kind, date, done, at } = tap
    if (kind === 'gym') {
      actions.push(...gymActions(state, tap))
    } else if (kind === 'task') {
      const task = state.todos.find(t => t.id === tap.taskId)
      if (!task || (task.status === 'done') === done) continue
      actions.push({
        type: 'UPDATE_TODO',
        payload: { id: task.id, status: done ? 'done' : 'pending', completedDate: done ? date : null },
      })
    } else {
      const habit = state.habits[tap.habitId]
      // Deleted since, or changed in the app or on another device after the tap
      if (!habit || changedAfter(habit.entries?.[date]?.loggedAt, at)) continue
      actions.push({ type: 'LOG_HABIT', payload: { habitId: habit.id, date, status: statusOf(tap) } })
    }
  }
  if (sent.length) actions.push({ type: 'SHEET_SENT', payload: sent })
  return actions
}
