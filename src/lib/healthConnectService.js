/**
 * healthConnectService.js — reads watch data from Android's Health Connect.
 *
 * Watches such as Fastrack only talk to their own app over Bluetooth. That app
 * shares the data with Health Connect, and this reads it from there:
 *   watch → Fastrack Smart World → Health Connect → LifeNotebook
 * Works in the Android app only; browsers have no access to Health Connect.
 */
import { Capacitor } from '@capacitor/core'
import { Health } from '@capgo/capacitor-health'
import { buildDays, caloriesFrom } from './watchData.js'

export const isWatchSyncSupported = Capacitor.getPlatform() === 'android'

const TYPES = ['steps', 'heartRate', 'sleep', 'calories', 'totalCalories']
const DAYS = 7
const MAX_DAYS = 30 // Health Connect gives nothing older
const DAY = 24 * 60 * 60_000

/** Shows Android's permission sheet. Throws with a readable message. */
export async function connectHealthConnect() {
  const { available } = await Health.isAvailable()
  if (!available) throw new Error('Install or update "Health Connect" from the Play Store, then try again.')
  const { readAuthorized } = await Health.requestAuthorization({ read: TYPES, write: [] })
  if (!readAuthorized.length) throw new Error('No permission given. Allow LNbook in Health Connect → App permissions.')
}

export const openHealthConnect = () => Health.openHealthConnectSettings()

/**
 * The last 7 days, or everything since the last sync when that is longer ago.
 * @returns {{ days, sources: string[] }} sources: the apps the data came from
 */
export async function readWatchData(lastSynced) {
  const away = lastSynced ? Math.ceil((Date.now() - lastSynced) / DAY) + 1 : 0
  const count = Math.min(MAX_DAYS, Math.max(DAYS, away))
  const { readAuthorized } = await Health.checkAuthorization({ read: TYPES, write: [] })
  if (!readAuthorized.length) throw new Error('Health Connect permission was removed. Connect again.')
  const can = (type) => readAuthorized.includes(type)

  const now = new Date()
  const midnight = (daysAgo) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).toISOString()
  const endDate = now.toISOString()

  // Totals come from Health Connect itself, which doesn't count the same steps
  // twice when both the phone and the watch recorded them
  const perDay = async (dataType, aggregation) => can(dataType)
    ? (await Health.queryAggregated({ dataType, startDate: midnight(count - 1), endDate, bucket: 'day', aggregation })).samples
    : []
  const raw = async (dataType, startDate, limit = 2000) => can(dataType)
    ? (await Health.readSamples({ dataType, startDate, endDate, limit, ascending: true })).samples
    : []

  const [steps, calories, heartRate, sleep, hrToday, stepsToday, totals] = await Promise.all([
    perDay('steps', 'sum'), perDay('calories', 'sum'), perDay('heartRate', 'average'),
    raw('sleep', midnight(count)), raw('heartRate', midnight(0)), raw('steps', midnight(0)),
    raw('totalCalories', midnight(count - 1), 20_000), // saved in many small pieces
  ])

  const latestHeartRate = hrToday.reduce(
    (last, s) => (!last || Date.parse(s.startDate) > Date.parse(last.startDate) ? s : last), null)
  const sources = [...new Set([...sleep, ...hrToday, ...stepsToday].map(s => s.sourceId).filter(Boolean))]
  return { days: buildDays({ steps, calories: caloriesFrom(calories, totals), heartRate, latestHeartRate, sleep }), sources }
}
