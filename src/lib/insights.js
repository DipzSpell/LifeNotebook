/**
 * insights.js — what tends to happen together in someone's own days.
 *
 * Every check splits the last 6 months in two ("slept 7 hours" or not) and
 * compares one number between them. With this many checks some differences
 * appear by pure chance, so one only counts when it is large next to the usual
 * ups and downs. Worked out on the device; nothing is sent anywhere.
 */
import { addDays, keyToDate } from './storage.js'
import { dayProgress, isDone, isDue } from './habits.js'
import { dayFacts, GOOD_SLEEP } from './weeklyReview.js'

export const DAYS = 180
export const MIN_GROUP = 7 // days needed on each side
const SURE = 3.2           // about 1 in 600 by chance, for each check
const VERY_SURE = 4
const MAX_HABITS = 3
const MAX_SHOWN = 8
const WEEKDAY_NAMES = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']

// `least`: smaller differences aren't worth telling. `noise`: the least spread to
// assume, so that a few identical days don't look like proof
const MEASURES = {
  mood: { name: 'Mood', more: 'Your mood is higher', less: 'Your mood is lower', least: 0.5, noise: 1, max: 10, show: n => `${n.toFixed(1)} of 10` },
  habits: { name: 'Habits done', more: 'You do more of your habits', less: 'You do fewer of your habits', least: 8, noise: 12, max: 100, show: n => `${Math.round(n)}%` },
  profit: { name: 'Days in profit', more: 'You end more trading days in profit', less: 'You end fewer trading days in profit', least: 15, noise: 40, max: 100, show: n => `${Math.round(n)}%` },
}

const average = (list) => list.reduce((sum, n) => sum + n, 0) / list.length

/** How far apart two groups are, next to how much the days differ anyway (Welch's t). */
export function certainty(a, b, noise) {
  const spread = (list) => {
    const mid = average(list)
    return Math.max(noise ** 2, list.reduce((sum, n) => sum + (n - mid) ** 2, 0) / (list.length - 1)) / list.length
  }
  return Math.abs(average(a) - average(b)) / Math.sqrt(spread(a) + spread(b))
}

/** Closed trades → { [day]: { total, count } } */
export function tradeDays(trades) {
  const days = {}
  for (const t of trades) {
    const day = (days[t.trade_date] ??= { total: 0, count: 0 })
    day.total += Number(t.pnl) || 0
    day.count++
  }
  return days
}

function readDay(state, day, trading) {
  const facts = dayFacts(state, day)
  // "Sleep on time" would make sleep and habits go together by itself
  const others = Object.values(state.habits).filter(h => h.type === 'good' && h.id !== 'habit_sleep')
  const { done, total } = dayProgress(others, day)
  const traded = trading[day]
  return {
    ...facts, day,
    weekday: keyToDate(day).getDay(),
    trades: traded?.count ?? null,
    values: {
      mood: facts.mood,
      // A day on which nothing at all was logged says nothing about the habits
      habits: total && (done || facts.mood || facts.sleep) ? (done / total) * 100 : null,
      profit: traded ? (traded.total > 0 ? 100 : 0) : null,
    },
  }
}

/** @returns the insight, or null when there is too little to go on or no clear difference */
function compare(days, { split, measure, id, sure = SURE, ...words }) {
  const { least, noise, more, less, name, max, show } = MEASURES[measure]
  const yes = [], no = []
  for (const day of days) {
    const side = split(day), value = day.values[measure]
    if (side !== null && value !== null) (side ? yes : no).push(value)
  }
  if (yes.length < MIN_GROUP || no.length < MIN_GROUP) return null
  const [a, b] = [average(yes), average(no)]
  const score = certainty(yes, no, noise)
  if (Math.abs(a - b) < least || score < sure) return null
  return {
    id: `${id}-${measure}`, split: id, measure, score, clear: score >= VERY_SURE, higher: a > b,
    title: `${a > b ? more : less} ${words.when}`,
    name,
    sides: [
      { label: words.yes, value: show(a), part: a / max, days: yes.length },
      { label: words.no, value: show(b), part: b / max, days: no.length },
    ],
  }
}

const known = (value, test) => (value === null ? null : test(value))

function checks(state, days) {
  const { settings = {}, habits } = state
  const stepGoal = settings.stepGoal || 8000
  const list = []
  const add = (measures, check) => measures.forEach(measure => list.push({ ...check, measure }))

  if (settings.sleepTrackerEnabled !== false) {
    add(['mood', 'habits', 'profit'], {
      id: 'sleep', split: d => known(d.sleep, m => m >= GOOD_SLEEP),
      when: 'after 7 hours of sleep or more', yes: '7 hours or more', no: 'Less than 7 hours',
    })
  }
  if (settings.fitnessTrackerEnabled !== false) {
    add(['mood'], { id: 'gym', split: d => d.gym, when: 'on gym days', yes: 'Gym days', no: 'Other days' })
    add(['mood'], { id: 'steps', split: d => known(d.steps, n => n >= stepGoal), when: 'on days you reach your step goal', yes: 'Step goal reached', no: 'Not reached' })
  }
  add(['mood'], { id: 'water', split: d => d.water, when: 'on days you reach your water goal', yes: 'Water goal reached', no: 'Not reached' })
  add(['mood', 'habits'], { id: 'weekend', split: d => d.weekday === 0 || d.weekday === 6, when: 'at the weekend', yes: 'Saturday and Sunday', no: 'Monday to Friday' })
  add(['habits', 'profit'], { id: 'mood', split: d => known(d.mood, n => n >= 6), when: 'on days your mood is 6 or more', yes: 'Mood 6 or more', no: 'Mood below 6' })
  add(['profit'], { id: 'many-trades', split: d => known(d.trades, n => n >= 3), when: 'when you take 3 trades or more', yes: '3 trades or more', no: '1 or 2 trades' })

  // The weakest day is picked out of seven, so it has to stand out more
  const byDay = WEEKDAY_NAMES.map((name, weekday) => {
    const values = days.filter(d => d.weekday === weekday && d.values.habits !== null).map(d => d.values.habits)
    return { name, weekday, average: values.length >= MIN_GROUP ? average(values) : Infinity }
  }).sort((a, b) => a.average - b.average)[0]
  if (byDay.average < Infinity) {
    add(['habits'], { id: 'weekday', sure: 3.8, split: d => d.weekday === byDay.weekday, when: `on ${byDay.name}`, yes: byDay.name, no: 'Other days' })
  }

  // Gym and water are checked above already
  for (const h of Object.values(habits)) {
    if (['habit_gym', 'habit_water', 'habit_sleep'].includes(h.id)) continue
    if (h.type === 'good') {
      add(['mood'], {
        id: `habit:${h.id}`, split: d => (isDone(h, d.day) ? true : isDue(h, d.day) ? false : null),
        when: `on days you do “${h.name}”`, yes: `${h.icon} Done`, no: 'Not done',
      })
    } else {
      add(['mood'], {
        id: `habit:${h.id}`, split: d => ({ done: true, clean: false })[h.entries?.[d.day]?.status] ?? null,
        when: `on days “${h.name}” happens`, yes: `${h.icon} Happened`, no: 'Avoided',
      })
    }
  }
  return list
}

const lastDays = (state, today, trades) => {
  const trading = tradeDays(trades)
  return Array.from({ length: DAYS }, (_, i) => readDay(state, addDays(today, -1 - i), trading))
}

/** The clearest first. `trades`: closed trades with trade_date and pnl. */
export function findInsights(state, today, trades = []) {
  const days = lastDays(state, today, trades)
  let habits = 0
  let weekend = false
  return checks(state, days).map(check => compare(days, check)).filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .filter(found => {
      if (found.split.startsWith('habit:')) return ++habits <= MAX_HABITS
      // A weak Sunday is the same news as a weak weekend
      if (found.measure === 'habits' && ['weekend', 'weekday'].includes(found.split)) return !weekend && (weekend = true)
      return true
    })
    .slice(0, MAX_SHOWN)
}

/** What last night's sleep usually goes with, or null: { sleep, text }. */
export function insightForToday(insights, state, today) {
  const { sleep } = dayFacts(state, today)
  if (sleep === null || sleep >= GOOD_SLEEP) return null
  const found = insights.find(i => i.split === 'sleep' && i.higher)
  if (!found) return null
  const [rested, short] = found.sides
  return {
    sleep,
    text: {
      mood: `After short nights your mood is usually ${short.value}. After 7 hours or more it is ${rested.value}.`,
      habits: `After short nights you usually do ${short.value} of your habits. After 7 hours or more it is ${rested.value}.`,
      profit: `After short nights ${short.value} of your trading days ended in profit. After 7 hours or more it was ${rested.value}.`,
    }[found.measure],
  }
}

/** How many of the last 180 days have what the insights are made from. */
export function insightData(state, today, trades = []) {
  const { settings = {} } = state
  const days = lastDays(state, today, trades)
  const count = (test) => days.filter(test).length
  return [
    { id: 'mood', label: 'Mood', days: count(d => d.mood !== null), path: '/log' },
    settings.sleepTrackerEnabled !== false && { id: 'sleep', label: 'Sleep', days: count(d => d.sleep !== null), path: '/log' },
    settings.fitnessTrackerEnabled !== false && { id: 'gym', label: 'Gym', days: count(d => d.gym !== null), path: '/log' },
    { id: 'habits', label: 'Habits', days: count(d => d.done > 0), path: '/habits' },
    { id: 'trades', label: 'Trading days', days: count(d => d.trades !== null), path: '/trading-journal' },
  ].filter(Boolean)
}
