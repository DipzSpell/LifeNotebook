/**
 * notifications.js — delivers reminders on whatever the app is running on.
 *
 * Android app: handed to the phone in advance, so they arrive with the app closed.
 * Browser / installed web app: shown while the app is open (a closed web app
 * could only be woken by a push server, which this project doesn't have).
 */
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { onShortcut } from './phone'
import { reminderId } from './reminders.js'

export const isNative = Capacitor.isNativePlatform()
const CHANNEL = 'reminders'
const MAX_SCHEDULED = 100
const ICON = './icons/icon-192.png'

/** 'granted' | 'denied' | 'default' | 'unsupported' */
export async function getPermission() {
  if (isNative) {
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted' || display === 'denied' ? display : 'default'
  }
  return 'Notification' in window ? Notification.permission : 'unsupported'
}

export async function requestPermission() {
  const current = await getPermission()
  if (current !== 'default') return current
  if (isNative) {
    const { display } = await LocalNotifications.requestPermissions()
    return display === 'granted' ? 'granted' : 'denied'
  }
  return Notification.requestPermission()
}

/** Android 12+ may delay alarms by several minutes unless the user allows exact ones. */
export async function hasExactAlarms() {
  if (!isNative) return true
  const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting()
  return exact_alarm === 'granted'
}
export const openExactAlarmSettings = () => LocalNotifications.changeExactNotificationSetting()

const nativePayload = ({ key, title, body, path }) => ({
  id: reminderId(key), title, body, channelId: CHANNEL, smallIcon: 'ic_stat_notify', extra: { path },
})

const ensureChannel = () => LocalNotifications.createChannel({
  id: CHANNEL, name: 'Reminders', description: 'Tasks, daily log and streak reminders', importance: 4,
})

/** Show one now. Resolves to false when the device wouldn't show it. */
export async function showNow(reminder) {
  if ((await getPermission()) !== 'granted') return false
  if (isNative) {
    await ensureChannel()
    // Without this flag the plugin opens Android's alarm settings by itself
    await LocalNotifications.schedule({ notifications: [{ ...nativePayload(reminder), isExactNotification: false }] })
    return true
  }
  const { key, title, body, path } = reminder
  const options = { body, icon: ICON, tag: key, data: { path } }
  // Phones only allow notifications through the service worker
  const registration = await navigator.serviceWorker?.getRegistration()
  if (registration?.active) {
    await registration.showNotification(title, options)
    return true
  }
  try {
    const shown = new Notification(title, options)
    shown.onclick = () => { window.focus(); openPath(path); shown.close() }
    return true
  } catch {
    return false
  }
}

let queue = Promise.resolve()

/** Make the phone's scheduled reminders match this list (Android app only). */
export function syncScheduled(reminders) {
  if (!isNative) return Promise.resolve()
  // One at a time, so an older list can't finish after a newer one
  queue = queue.then(async () => {
    const granted = (await getPermission()) === 'granted'
    const wanted = granted
      ? reminders.filter(r => r.at.getTime() > Date.now()).slice(0, MAX_SCHEDULED)
      : []
    if (wanted.length) {
      const exact = await hasExactAlarms()
      await ensureChannel()
      await LocalNotifications.schedule({
        notifications: wanted.map(r => ({
          ...nativePayload(r), isExactNotification: exact, schedule: { at: r.at, allowWhileIdle: true },
        })),
      })
    }
    // One that is due but a little late must still come, so it isn't stale
    const keep = new Set((granted ? reminders : []).map(r => reminderId(r.key)))
    const { notifications: pending } = await LocalNotifications.getPending()
    const stale = pending.filter(n => !keep.has(n.id)).map(({ id }) => ({ id }))
    if (stale.length) await LocalNotifications.cancel({ notifications: stale })
  }).catch(err => console.error('[Reminders] Scheduling failed:', err))
  return queue
}

function openPath(path) {
  if (path) window.location.hash = `#${path}`
}

/** Tapping a notification or an icon shortcut opens its page. Returns an unsubscribe function. */
export function listenForTaps() {
  if (isNative) {
    const handle = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) =>
      openPath(notification.extra?.path))
    const shortcut = onShortcut(openPath)
    return () => { handle.then(h => h.remove()); shortcut.then(h => h.remove()) }
  }
  const onMessage = (e) => { if (e.data?.type === 'open-path') openPath(e.data.path) }
  navigator.serviceWorker?.addEventListener('message', onMessage)
  return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
}
