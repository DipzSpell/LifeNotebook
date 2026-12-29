/**
 * pinLock.js — checks a 4-digit PIN, for the Love Tracker and the app lock.
 *
 * Only a salted hash is stored, so the PIN itself is never kept.
 * This is a screen lock against someone holding the device: a 4-digit PIN is
 * not encryption, and what is behind it is stored unencrypted.
 */
import { storage } from './storage.js'

const ITERATIONS = 200_000
const MAX_FAILS = 5
const LOCK_MS = 60_000
const RESET_WINDOW_MS = 10 * 60_000

const toHex = (bytes) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), h => parseInt(h, 16))

async function derive(pin, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return toHex(new Uint8Array(bits))
}

export async function hashPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { salt: toHex(salt), iterations: ITERATIONS, hash: await derive(pin, salt, ITERATIONS) }
}

export async function verifyPin(pin, saved) {
  return (await derive(pin, fromHex(saved.salt), saved.iterations)) === saved.hash
}

// Wrong attempts are kept on the device so a page reload doesn't clear them. Each lock counts its own
export const lockedUntil = (uid, guard) => storage.get(guard, uid)?.until || 0

export function recordFailure(uid, guard, now = Date.now()) {
  const fails = (storage.get(guard, uid)?.fails || 0) + 1
  const until = fails >= MAX_FAILS ? now + LOCK_MS : 0
  storage.set(guard, { fails: until ? 0 : fails, until }, uid)
  return until
}

export const clearFailures = (uid, guard) => storage.remove(guard, uid)

/** A forgotten PIN may be replaced only just after a real sign-in. */
export const signedInRecently = (lastSignInAt, now = Date.now()) =>
  !!lastSignInAt && Math.abs(now - new Date(lastSignInAt).getTime()) < RESET_WINDOW_MS
