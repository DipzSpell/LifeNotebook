/**
 * dayRules.js — derives the sleep flags stored on a daily log.
 *
 * Bedtimes are compared on a noon-to-noon scale, so 00:30 counts as later
 * than 23:00 instead of earlier.
 */
const toMinutes = (time) => {
  if (!time) return null
  const [h, m] = time.split(':').map(Number)
  return Number.isNaN(h) || Number.isNaN(m) ? null : h * 60 + m
}

const NOON = 12 * 60
const DAY = 24 * 60
const bedtime = (time) => {
  const min = toMinutes(time)
  return min === null ? null : min < NOON ? min + DAY : min
}

export function deriveSleepFlags({ wakeTime, sleepTime }, sleepGoal) {
  const wake = toMinutes(wakeTime)
  const slept = bedtime(sleepTime)
  const goal = bedtime(sleepGoal) ?? 23 * 60
  return {
    wokeEarly: wake !== null && wake < 6 * 60,
    sleptOnTime: slept !== null && slept <= goal,
    sleptLate: slept !== null && slept >= DAY + 2 * 60, // 2 AM or later
  }
}

/** Minutes slept, across midnight if needed; null until both times are set. */
export function sleepMinutes({ sleepTime, wakeTime }) {
  const slept = toMinutes(sleepTime)
  const woke = toMinutes(wakeTime)
  return slept === null || woke === null ? null : (woke - slept + DAY) % DAY
}
