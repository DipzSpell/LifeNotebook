/**
 * watchRecords.js — what came straight from the watch, turned into days.
 * A record is { raw, days, unsent }: raw holds the last few days as the watch
 * measured them (so that something sent twice counts once), days what it adds up to.
 * Pure logic; the dates are local.
 */
import { addDays, dateKey } from './storage.js'

const KEEP_RAW = 4 // days; a night starts the day before
const KEEP_DAYS = 90
const EMPTY = 0xFFFFFFFF // the watch's word for an unused place
const SAME_NIGHT_GAP = 60 * 60
const LONGEST_STAGE = 4 * 60 * 60 // without news for this long, it was no longer on the wrist
const MIN_NIGHT = 2 * 60 * 60

export const NO_RECORDS = { raw: {}, days: {}, unsent: [] }

const clock = (seconds) => {
  const d = new Date(seconds * 1000)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const dayOf = (seconds) => dateKey(new Date(seconds * 1000))

// What the watch writes down for each change while you sleep
const STAGES = { 1: 'light', 2: 'awake', 3: 'rem', 4: 'light', 5: 'deep' }

/** The longest sleep that ends on each day: { [day]: { hours, sleepTime, wakeTime, end, deep, light, rem, awake } }, stages in minutes */
export function nightsOf(nodes, scores = {}) {
  const sleeps = []
  let current = null
  const times = Object.keys(nodes).map(Number).sort((a, b) => a - b)
  times.forEach((at, i) => {
    const stage = STAGES[nodes[at]]
    if (!stage) { current = null; return }
    const next = times[i + 1]
    if (!next || next - at > LONGEST_STAGE) { current = null; return }
    if (!current) {
      const last = sleeps.at(-1)
      if (last && at - last.end <= SAME_NIGHT_GAP) {
        current = last
        current.awake += at - last.end
      } else sleeps.push(current = { start: at, end: at, deep: 0, light: 0, rem: 0, awake: 0 })
    }
    current[stage] += next - at
    current.end = next
  })
  const nights = {}
  for (const s of sleeps) {
    const asleep = s.deep + s.light + s.rem
    const day = dayOf(s.end)
    if (asleep < MIN_NIGHT || asleep <= (nights[day]?.asleep ?? 0)) continue
    nights[day] = {
      asleep, hours: Math.round(asleep / 360) / 10, sleepTime: clock(s.start), wakeTime: clock(s.end), end: s.end * 1000,
      ...Object.fromEntries(['deep', 'light', 'rem', 'awake'].map(k => [k, Math.round(s[k] / 60)])),
      ...(scores[s.start] && { score: scores[s.start] }),
    }
  }
  return nights
}

const spread = (values) => ({ min: Math.min(...values), max: Math.max(...values), average: Math.round(values.reduce((a, b) => a + b, 0) / values.length) })

/** One day out of the raw numbers. `n` is how much it is based on. */
function dayFrom(raw, day, nights) {
  const of = (kind) => Object.entries(raw[kind] || {}).filter(([at]) => dayOf(at)=== day).sort((a, b) => a[0] - b[0])
  const out = { n: 0 }
  const moves = of('steps')
  if (moves.length) {
    const sum = (i) => moves.reduce((total, [, v]) => total + v[i], 0)
    Object.assign(out, { steps: sum(0), calories: Math.round(sum(1) / 1000), distance: Math.round(sum(2) / 100), minutes: Math.round(sum(3) / 60) })
  }
  for (const kind of ['heart', 'oxygen', 'stress']) {
    const all = of(kind)
    if (all.length) out[kind] = { ...spread(all.map(([, v]) => v)), last: all.at(-1)[1], lastAt: all.at(-1)[0] * 1000 }
    out.n += all.length
  }
  const resting = of('resting').at(-1)
  if (resting) out.resting = resting[1]
  const workouts = of('workouts').map(([at, w]) => ({ at: at * 1000, ...w }))
  if (workouts.length) out.workouts = workouts
  if (nights[day]) out.sleep = nights[day]
  return out
}

/** A day is only ever added to: old raw numbers are gone by the time more of that day could come. */
function join(before = {}, now) {
  const most = (k) => Math.max(before[k] || 0, now[k] || 0) || undefined
  const fuller = now.n >= (before.n || 0) ? { ...before, ...now } : { ...now, ...before }
  const sleep = (before.sleep?.asleep || 0) > (now.sleep?.asleep || 0) ? before.sleep : now.sleep
  const workouts = Object.values(Object.fromEntries([...(before.workouts || []), ...(now.workouts || [])].map(w => [w.at, w])))
  const day = { ...fuller, steps: most('steps'), calories: most('calories'), distance: most('distance'), minutes: most('minutes'), sleep, workouts: workouts.length ? workouts : undefined }
  return Object.fromEntries(Object.entries(day).filter(([, v]) => v !== undefined))
}

/**
 * Adds what readData() found, and the watch's own total for today if it told that.
 * `unsent` are the days that still have to go to the account.
 */
export function addRecords(records, found, { now = new Date(), today } = {}) {
  const raw = structuredClone(records.raw)
  const latest = now.getTime() / 1000 + 86_400
  const touched = new Set()
  for (const { kind, items } of found) {
    const kept = raw[kind] ??= {}
    for (const item of items) {
      const { at } = item
      // A watch that lost its battery counts from 1970
      if (!at || at === EMPTY || at > latest || at < latest - 400 * 86_400) continue
      if (kind === 'steps') {
        const before = kept[at] || [0, 0, 0, 0]
        kept[at] = [item.steps, item.calories, item.distance, item.seconds].map((v, i) => Math.max(v, before[i]))
      } else if (kind === 'workouts') {
        kept[at] = { type: item.type, minutes: Math.round((item.seconds || item.end - at) / 60), steps: item.steps, calories: Math.round(item.calories / 1000), distance: Math.round(item.distance / 100), heart: item.heart }
      } else if (kind === 'sleep' || (item.value > 0 && item.value < 255)) kept[at] = item.value
      else continue
      touched.add(dayOf(at))
      if (kind === 'sleep' || kind === 'scores') touched.add(addDays(dayOf(at), 1))
    }
  }

  const days = { ...records.days }
  const nights = nightsOf(raw.sleep || {}, raw.scores)
  const changed = new Set()
  const put = (day, more) => {
    const next = join(days[day], more)
    if (JSON.stringify(next) === JSON.stringify(days[day]) || (!days[day] && Object.keys(next).length < 2)) return
    days[day] = next
    changed.add(day)
  }
  for (const day of touched) put(day, dayFrom(raw, day, nights))
  if (today?.steps || today?.calories) {
    put(dateKey(now), { n: 0, steps: today.steps, calories: Math.round(today.calories / 1000), distance: Math.round(today.distance / 100), minutes: Math.round(today.seconds / 60) })
  }

  const rawFrom = new Date(now).setHours(0, 0, 0, 0) / 1000 - (KEEP_RAW - 1) * 86_400
  for (const kind of Object.keys(raw)) raw[kind] = Object.fromEntries(Object.entries(raw[kind]).filter(([at]) => at >= rawFrom))
  const first = addDays(dateKey(now), -KEEP_DAYS)
  return {
    raw,
    days: Object.fromEntries(Object.entries(days).filter(([day]) => day >= first)),
    unsent: [...new Set([...records.unsent, ...changed])].filter(day => day >= first).sort(),
  }
}

/** The days as the rest of the app knows them: see buildDays in watchData.js. */
export const forApp = (records, which) => Object.fromEntries(which.filter(day => records.days[day]).map(day => {
  const { steps, calories, heart, sleep } = records.days[day]
  return [day, { steps, calories, sleep, ...(heart && { heartRate: heart.last, heartRateAt: heart.lastAt }) }]
}))

const WORKOUTS = {
  1: 'Outdoor walk', 2: 'Outdoor run', 3: 'Hike', 4: 'Mountain climbing', 5: 'Trail run', 6: 'Outdoor cycling', 7: 'Open water swim',
  8: 'Indoor walk', 9: 'Treadmill', 10: 'Indoor workout', 11: 'Indoor cycling', 12: 'Elliptical', 13: 'Yoga', 14: 'Rowing', 15: 'Pool swim',
  17: 'Skating', 21: 'HIIT', 22: 'Weight training', 23: 'Plank', 24: 'Jumping', 25: 'Stairs', 26: 'Core training', 28: 'Pilates',
  29: 'Stretching', 30: 'Strength training', 31: 'Cross training', 54: 'Dance', 57: 'Aerobics', 59: 'Boxing', 64: 'Judo', 65: 'Taekwondo', 66: 'Karate',
  68: 'Football', 69: 'Basketball', 70: 'Volleyball', 71: 'Badminton', 72: 'Table tennis', 73: 'Cricket', 76: 'Handball', 77: 'Squash', 87: 'Meditation',
  101: 'Free workout', 102: 'Rope skipping', 107: 'Tennis', 109: 'Hockey', 124: 'Push-ups', 128: 'Fast walk', 129: 'Indoor walk', 142: 'Volleyball', 146: 'Zumba',
}
export const workoutName = (type) => WORKOUTS[type] || 'Workout'
