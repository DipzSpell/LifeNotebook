/**
 * watchData.js — turns raw Health Connect records into per-day values.
 * Pure logic (dates are local); reading them is in healthConnectService.js.
 */
import { BRANDS } from './bandData.js'
import { dateKey } from './storage.js'

const MIN_NIGHT_HOURS = 2      // shorter sleep is a nap, not the night
const SAME_NIGHT_GAP = 60 * 60_000 // one night is sometimes saved in pieces

const SOURCE_NAMES = {
  ...Object.fromEntries(BRANDS.filter(b => b.source).map(b => [b.source, b.app])),
  'com.google.android.apps.fitness': 'Google Fit',
}
export const sourceLabel = (id) => SOURCE_NAMES[id] || id

const clock = (ms) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Longest sleep block ending on each day: { [day]: { hours, sleepTime, wakeTime, end } } */
export function nightsFrom(samples) {
  // Apps can copy each other's sleep, so sources are never added together
  const bySource = {}
  for (const s of samples) {
    const start = Date.parse(s.startDate)
    const end = Date.parse(s.endDate)
    if (!(end > start)) continue
    const awake = (s.stages || []).filter(x => x.stage === 'awake').reduce((sum, x) => sum + x.durationMinutes, 0)
    ;(bySource[s.sourceId] ??= []).push({ start, end, asleep: end - start - awake * 60_000 })
  }

  const nights = {}
  for (const sessions of Object.values(bySource)) {
    const blocks = []
    for (const s of sessions.sort((a, b) => a.start - b.start)) {
      const last = blocks[blocks.length - 1]
      if (last && s.start < last.end) {
        // Overlapping copy of the same sleep: keep the longer one
        if (s.asleep > last.asleep) Object.assign(last, s)
      } else if (last && s.start - last.end <= SAME_NIGHT_GAP) {
        last.end = s.end
        last.asleep += s.asleep
      } else blocks.push({ ...s })
    }
    for (const b of blocks) {
      const hours = Math.round((b.asleep / 3_600_000) * 10) / 10
      const day = dateKey(new Date(b.end))
      if (hours < MIN_NIGHT_HOURS || hours <= (nights[day]?.hours ?? 0)) continue
      nights[day] = { hours, sleepTime: clock(b.start), wakeTime: clock(b.end), end: b.end }
    }
  }
  return nights
}

/**
 * Fastrack saves what you burned only as “total calories”. Other apps put the
 * energy of just being alive in there too, so theirs is not used. Active
 * calories win on days that have both.
 */
export function caloriesFrom(active, totals) {
  const fastrack = BRANDS.find(b => b.id === 'fastrack').source
  const sums = {}
  for (const s of totals) {
    if (s.sourceId !== fastrack || !(s.value > 0)) continue
    const day = dateKey(new Date(s.startDate))
    sums[day] ??= { startDate: s.startDate, value: 0 }
    sums[day].value += s.value
  }
  const known = new Set(active.filter(s => s.value > 0).map(s => dateKey(new Date(s.startDate))))
  return [...active, ...Object.entries(sums).filter(([day]) => !known.has(day)).map(([, s]) => s)]
}

/** Merge everything into { [day]: { steps, calories, heartRate, heartRateAt, sleep } } */
export function buildDays({ steps = [], calories = [], heartRate = [], latestHeartRate = null, sleep = [] }) {
  const days = {}
  const day = (iso) => (days[dateKey(new Date(iso))] ??= {})
  for (const s of steps) if (s.value > 0) day(s.startDate).steps = Math.round(s.value)
  for (const s of calories) if (s.value > 0) day(s.startDate).calories = Math.round(s.value)
  for (const s of heartRate) {
    if (s.value > 0) Object.assign(day(s.startDate), { heartRate: Math.round(s.value), heartRateAt: s.startDate })
  }
  // For today the last reading says more than the average
  if (latestHeartRate) {
    Object.assign(day(latestHeartRate.startDate), {
      heartRate: Math.round(latestHeartRate.value), heartRateAt: latestHeartRate.startDate,
    })
  }
  for (const [key, night] of Object.entries(nightsFrom(sleep))) (days[key] ??= {}).sleep = night
  return days
}

/** Rows for the health_readings table. */
export function toReadings(days) {
  return Object.entries(days).flatMap(([reading_date, d]) => {
    const row = (reading_type, value, unit, time) => ({
      reading_type, value, unit, reading_date, source: 'health_connect',
      reading_time: new Date(time ?? `${reading_date}T12:00`).toISOString(),
    })
    return [
      d.steps && row('steps', d.steps, 'count'),
      d.calories && row('calories', d.calories, 'kcal'),
      d.heartRate && row('heart_rate', d.heartRate, 'bpm', d.heartRateAt),
      d.sleep && row('sleep', d.sleep.hours, 'hours', d.sleep.end),
    ].filter(Boolean)
  })
}

/**
 * What the watch adds to a daily log, or null when nothing is new. Never
 * lowers steps and never replaces sleep times the user has entered.
 */
export function logUpdate(watchDay, log = {}, fitness = {}) {
  const update = {}
  const recorded = Math.max(parseInt(log.steps) || 0, parseInt(fitness.steps) || 0)
  if (watchDay.steps > recorded) update.steps = watchDay.steps
  if (watchDay.sleep && !log.sleepTime && !log.wakeTime) {
    update.sleepTime = watchDay.sleep.sleepTime
    update.wakeTime = watchDay.sleep.wakeTime
  }
  return Object.keys(update).length ? update : null
}
