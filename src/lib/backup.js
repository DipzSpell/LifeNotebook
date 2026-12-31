/** backup.js — the "Download your data" file, and putting it back into an account. */
import { loadRecords, saveRecords } from './account'
import appVersion from './appVersion.json'

// What the file holds of the app's own state, and what each part must be
const PARTS = {
  profile: 'object', dailyLogs: 'object', habits: 'object', todos: 'array', countdowns: 'array', study: 'object', mistakes: 'object', fitnessLogs: 'object', pointsHistory: 'object',
  weekGoals: 'object', plan: 'object', settings: 'object', loveTracker: 'object', earnedBadges: 'array', notifications: 'array',
}
const NEEDED = ['dailyLogs', 'habits', 'todos']
const kindOf = (value) => (Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value)

export async function buildBackup(app, user, username) {
  const { pin: _pin, ...loveTracker } = app.loveTracker // no PIN hash in exported files
  return {
    exportedAt: new Date().toISOString(),
    appVersion: appVersion.name,
    user: { displayName: user.displayName, username, email: user.email, provider: user.provider },
    ...Object.fromEntries(Object.keys(PARTS).map(part => [part, app[part]])),
    loveTracker,
    ...await loadRecords(user.uid),
  }
}

/** The text of a backup file → { exportedAt, email, state, records }. Throws when it isn't one. */
export function readBackup(text) {
  let data
  try { data = JSON.parse(text) } catch { data = null }
  if (kindOf(data) !== 'object' || NEEDED.some(part => kindOf(data[part]) !== PARTS[part])) {
    throw new Error('This isn’t an LNbook backup. Choose the .json file you got from “Download your data”.')
  }
  const state = Object.fromEntries(Object.keys(PARTS).filter(part => kindOf(data[part]) === PARTS[part]).map(part => [part, data[part]]))
  return { exportedAt: data.exportedAt, email: data.user?.email, state, records: data }
}

/** Journal, notebooks, trades and health readings. Running it twice adds nothing twice. */
export const restoreRecords = (uid, backup) => saveRecords(uid, backup.records)
