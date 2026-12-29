/**
 * crash.js — tells us when LNbook breaks. Needs crash_reports_migration.sql.
 * A report waits on the device until it is sent, also when the page dies first.
 */
import { Capacitor, registerPlugin } from '@capacitor/core'
import appVersion from './appVersion.json'
import { cleanMessage, cleanStack, describeError } from './crashText'
import { deviceName } from './device'
import { storage } from './storage'
import { supabase } from './supabase'

const isApp = Capacitor.isNativePlatform()
// The app's own address is localhost too
const active = !import.meta.env.DEV && (isApp || window.location.hostname !== 'localhost')
const MAX = 10
const seen = new Set() // one report for each error until the app is opened again

/** "LNbook app on Android 14; SM-X200" */
const device = () => {
  const phone = navigator.userAgent.match(/Android [\d.]+; [^;)]+?(?= Build|[;)])/)?.[0]
  return phone ? deviceName().replace('Android', phone) : deviceName()
}

let sending = false
async function send() {
  if (sending || !navigator.onLine) return
  sending = true
  try {
    for (let next; (next = storage.get('crashes')?.[0]);) {
      const { error } = await supabase.rpc('report_error', next)
      // Without a code there was no answer: again next time
      if (error && !error.code) break
      storage.set('crashes', (storage.get('crashes') ?? []).slice(1))
    }
  } catch { /* a report must never cause an error itself */ } finally { sending = false }
}

function add(report) {
  const waiting = storage.get('crashes') ?? []
  if (waiting.length >= MAX) return
  storage.set('crashes', [...waiting, {
    p_page: window.location.hash.split('?')[0].replace(/^#(?=\/)/, '').replace(/^#.*/, '') || '/', // after signing in, a key can stand there
    p_version: appVersion.name, p_place: isApp ? 'app' : 'website', p_device: device(), ...report,
  }])
  send()
}

export function reportError(error) {
  if (!active || seen.size >= MAX) return
  const found = describeError(error)
  if (!found || seen.has(found.message)) return
  seen.add(found.message)
  add({ p_message: found.message, p_stack: found.stack })
}

/** The Android side (widgets, plugins) died last time: see LNbookApp.java. */
async function reportAndroidCrash() {
  const { text, version } = await registerPlugin('Phone').lastCrash()
  if (text) add({ p_message: cleanMessage(text), p_stack: cleanStack(text), p_version: version, p_place: 'android', p_page: '' })
}

if (active) {
  window.addEventListener('error', e => reportError(e.error ?? e.message))
  window.addEventListener('unhandledrejection', e => reportError(e.reason))
  window.addEventListener('online', send)
  if (isApp) reportAndroidCrash().catch(() => {})
  send()
}
