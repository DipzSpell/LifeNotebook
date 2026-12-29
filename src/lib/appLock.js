/**
 * appLock.js — a PIN, and on Android a fingerprint, asked for when LNbook opens.
 *
 * For someone who picks up an unlocked phone. It belongs to this device and this
 * login: logging out removes it, which is also the way back from a forgotten PIN.
 * Only a salted hash of the PIN is kept (pinLock.js).
 */
import { storage } from './storage.js'

export const LOCK_AFTER = [[0, 'At once'], [60_000, '1 minute'], [300_000, '5 minutes']]
export const PIN_GUARD = 'appPinGuard'

const locks = new Map() // the same object until it changes, for useSyncExternalStore
const watchers = new Set()

export function getLock(uid) {
  if (!locks.has(uid)) locks.set(uid, storage.get('appLock', uid))
  return locks.get(uid)
}

export const watchLock = (tell) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}

/** @returns false when the device could not keep it */
export function saveLock(uid, change) {
  const next = { fingerprint: false, after: 60_000, ...getLock(uid), ...change }
  if (!storage.set('appLock', next, uid)) return false
  locks.set(uid, next)
  watchers.forEach(tell => tell())
  return true
}

export function removeLock(uid) {
  storage.remove('appLock', uid)
  storage.remove(PIN_GUARD, uid)
  locks.set(uid, null)
  watchers.forEach(tell => tell())
}

/** Logged out: whoever signs in next starts without a lock. */
export function removeLocks() {
  Object.keys(localStorage).forEach(key => {
    const uid = key.match(/^lt_(.+)_appLock$/)?.[1]
    if (uid) removeLock(uid)
  })
}

// Turned on, changed or off in another tab
globalThis.window?.addEventListener?.('storage', () => {
  locks.clear()
  watchers.forEach(tell => tell())
})

// When the app was last in use. Gone once the app or the tab is closed, so opening it again always asks
const ACTIVE = 'lnbook-active'
export function markActive(uid) {
  try { sessionStorage.setItem(ACTIVE, JSON.stringify([uid, Date.now()])) } catch { /* then it asks more often */ }
}
export function lastActive(uid) {
  try {
    const [who, when] = JSON.parse(sessionStorage.getItem(ACTIVE))
    return who === uid ? when : null
  } catch {
    return null
  }
}

export function shouldLock(lock, active, now = Date.now()) {
  if (!lock) return false
  return !active || now < active || now - active >= lock.after // a clock set back doesn't help
}
