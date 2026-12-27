/**
 * weeklyReview.js — what a week looked like, worked out from the app state.
 *
 * Weeks run Monday to Sunday and are named by their Monday's date key.
 * state.weekGoals = { [monday]: { text, result?: 'yes' | 'partly' | 'no' } },
 * stored under the week the goal is for.
 */
import { addDays, mondayOf } from './storage.js'
import { dayProgress, isDone, isDue } from './habits.js'
import { metWaterGoal } from './points.js'
import { sleepMinutes } from './dayRules.js'

const GOOD_SLEEP = 7 * 60
const PATTERN_DAYS = 60
const MIN_GROUP = 5 // days on each side before a difference is worth mentioning

const weekDays = (monday) => Array.from({ length: 7 }, (_, i) => addDays(monday, i))
const goodHabits = (state) => Object.values(state.habits).filter(h => h.type === 'good')
const average = (list) => (list.length ? list.reduce((sum, n) => sum + n, 0) / list.length : null)
const present = (list) => list.filter(n => n !== null)
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** One day's numbers; null where nothing was logged. */
function dayFacts(state, day) {
  const log = state.dailyLogs[day] || {}
  const fitness = state.fitnessLogs[day] || {}
  const { done, total } = dayProgress(goodHabits(state), day)
  return {
    done, total,
    habitsPct: total ? (done / total) * 100 : null,
    mood: log.mood || null,
    sleep: sleepMinutes(log) || null,
    steps: Number(fitness.steps || log.steps) || null,
    gym: log.gymStatus === 'done' || fitness.workoutType ? true : log.gymStatus ? false : null,
    water: metWaterGoal(log),
    points: state.pointsHistory[day] || 0,
  }
}

/** The review to do now: this week's on a Sunday, otherwise last week's. */
export function weekToReview(today) {
  const monday = mondayOf(today)
  return addDays(monday, 6) === today ? monday : addDays(monday, -7)
}

export const hasActivity = (state, monday) =>
  weekDays(monday).some(day => {
    const log = state.dailyLogs[day]
    return state.pointsHistory[day] || log?.loggedAt || log?.mood || log?.steps ||
      Object.values(state.habits).some(h => h.entries?.[day]?.status)
  })

/** The Monday to review when Today should ask for it (Sunday and Monday), or null. */
export function pendingReview(state, today) {
  const monday = weekToReview(today)
  const asksToday = today === addDays(monday, 6) || today === addDays(monday, 7)
  return asksToday && !state.weekGoals?.[addDays(monday, 7)] && hasActivity(state, monday) ? monday : null
}

function summarize(state, days) {
  const facts = days.map(day => dayFacts(state, day))
  const sum = (key) => facts.reduce((total, f) => total + f[key], 0)
  const total = sum('total')
  return {
    habitsPct: total ? Math.round((sum('done') / total) * 100) : null,
    mood: average(present(facts.map(f => f.mood))),
    sleep: average(present(facts.map(f => f.sleep))),
    steps: average(present(facts.map(f => f.steps))),
    stepDays: facts.filter(f => f.steps >= (state.settings?.stepGoal || 8000)).length,
    waterDays: facts.filter(f => f.water).length,
    gymDays: facts.filter(f => f.gym).length,
    points: sum('points'),
  }
}

/** How one habit went: times done, and times it was planned. */
function habitWeek(habit, days) {
  const counted = days.filter(day => isDone(habit, day) || isDue(habit, day))
  return { habit, done: counted.filter(day => isDone(habit, day)).length, total: counted.length }
}

export const hoursText = (minutes) => {
  const m = Math.round(minutes)
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

/**
 * @returns {{ now, before, wins: string[], misses: string[], ideas: string[] }}
 * `before` covers the same weekdays of the week before, so a week that is
 * still running is compared fairly.
 */
export function reviewWeek(state, monday, today) {
  const days = weekDays(monday).filter(day => day <= today)
  const now = summarize(state, days)
  const before = summarize(state, days.map(day => addDays(day, -7)))
  const showSleep = state.settings?.sleepTrackerEnabled !== false
  const showSteps = state.settings?.fitnessTrackerEnabled !== false

  const weeks = goodHabits(state).map(h => habitWeek(h, days)).filter(w => w.total > 0)
  const kept = weeks.filter(w => w.done === w.total).sort((a, b) => b.total - a.total)
  const weak = weeks.filter(w => w.total > 1 && w.done / w.total <= 0.5).sort((a, b) => a.done / a.total - b.done / b.total)
  const slips = Object.values(state.habits)
    .filter(h => h.type === 'bad')
    .map(habit => ({ habit, times: days.filter(day => habit.entries?.[day]?.status === 'done').length }))
    .filter(s => s.times > 0)
  const tasksDone = state.todos.filter(t => t.status === 'done' && days.includes(t.completedDate)).length

  const wins = [
    ...kept.slice(0, 2).map(w => `${w.habit.icon} ${w.habit.name}: done every time you planned it (${w.done} of ${w.total}).`),
    now.habitsPct !== null && before.habitsPct && now.habitsPct - before.habitsPct >= 10 &&
      `📈 Habits went up from ${before.habitsPct}% to ${now.habitsPct}%.`,
    showSleep && now.sleep >= GOOD_SLEEP && `😴 You slept ${hoursText(now.sleep)} a night on average.`,
    showSteps && now.stepDays >= 3 && `👟 You reached your step goal on ${now.stepDays} days.`,
    now.waterDays >= 4 && `💧 You reached your water goal on ${now.waterDays} days.`,
    tasksDone > 0 && `✅ You finished ${plural(tasksDone, 'task')}.`,
    now.mood && before.mood && now.mood - before.mood >= 1 &&
      `🙂 Your mood was better: ${now.mood.toFixed(1)}, up from ${before.mood.toFixed(1)}.`,
  ].filter(Boolean).slice(0, 4)

  const misses = [
    ...weak.slice(0, 2).map(w => `${w.habit.icon} ${w.habit.name}: ${w.done} of ${w.total}.`),
    ...slips.slice(0, 1).map(s => `${s.habit.icon} ${s.habit.name}: slipped ${plural(s.times, 'time')}.`),
    showSleep && now.sleep && now.sleep < GOOD_SLEEP && `😴 You slept ${hoursText(now.sleep)} a night, less than 7 hours.`,
    now.habitsPct !== null && before.habitsPct && before.habitsPct - now.habitsPct >= 10 &&
      `📉 Habits went down from ${before.habitsPct}% to ${now.habitsPct}%.`,
    now.mood && before.mood && before.mood - now.mood >= 1 &&
      `😕 Your mood was lower: ${now.mood.toFixed(1)}, down from ${before.mood.toFixed(1)}.`,
  ].filter(Boolean).slice(0, 4)

  const ideas = [
    ...weak.slice(0, 2).map(w => `${w.habit.name} on ${plural(Math.min(w.total, w.done + 2), 'day')}`),
    showSleep && now.sleep && now.sleep < GOOD_SLEEP && 'Sleep 7 hours on 5 nights',
    showSteps && now.steps && now.stepDays < 3 && 'Reach my step goal on 3 days',
    'Log every day',
  ].filter(Boolean).slice(0, 3)

  return { now, before, wins, misses, ideas }
}

/** Differences between two kinds of days over the last two months. They show
 *  what happens together, which isn't proof that one causes the other. */
export function findPatterns(state, today) {
  const days = Array.from({ length: PATTERN_DAYS }, (_, i) => dayFacts(state, addDays(today, -1 - i)))
  const stepGoal = state.settings?.stepGoal || 8000
  const sleptWell = f => (f.sleep === null ? null : f.sleep >= GOOD_SLEEP)
  const walked = f => (f.steps === null ? null : f.steps >= stepGoal)
  const mood = { key: 'mood', name: 'mood', least: 0.5, show: n => `${n.toFixed(1)} of 10` }
  const habits = { key: 'habitsPct', name: 'habits done', least: 10, show: n => `${Math.round(n)}%` }

  return [
    { id: 'sleep-mood', split: sleptWell, measure: mood, title: 'Sleep and mood', yes: '7 hours or more', no: 'Less than 7 hours' },
    { id: 'gym-mood', split: f => f.gym, measure: mood, title: 'Gym and mood', yes: 'Gym days', no: 'Other days' },
    { id: 'steps-mood', split: walked, measure: mood, title: 'Steps and mood', yes: 'Step goal reached', no: 'Not reached' },
    { id: 'sleep-habits', split: sleptWell, measure: habits, title: 'Sleep and habits', yes: '7 hours or more', no: 'Less than 7 hours' },
  ].flatMap(({ split, measure, ...rest }) => {
    const known = days.filter(f => f[measure.key] !== null && split(f) !== null)
    const yes = known.filter(split).map(f => f[measure.key])
    const no = known.filter(f => !split(f)).map(f => f[measure.key])
    if (yes.length < MIN_GROUP || no.length < MIN_GROUP) return []
    const [a, b] = [average(yes), average(no)]
    if (Math.abs(a - b) < measure.least) return []
    return [{ ...rest, measure: measure.name, yesValue: measure.show(a), noValue: measure.show(b), yesDays: yes.length, noDays: no.length }]
  })
}
