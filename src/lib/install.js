/**
 * install.js — how this device can install LNbook.
 * Android gets the real app, because an installed website can't have widgets:
 * LNbook-lite.apk, or LNbook-watch.apk to also see notifications and calls on a watch.
 * Play Protect blocks that one on many devices, so only an app that is that edition already updates to it. Everything else gets the website as an app.
 * Inside the Android app it looks for a newer APK on the website instead.
 */
import { useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'
import appVersion from './appVersion.json'
import { Watch } from './watchPlugin'

export const SITE = 'https://lnbook.vercel.app'
export const APK = 'LNbook-lite.apk'
export const WATCH_APK = 'LNbook-watch.apk'
// Apps of the watch edition up to 1.35 update from LNbook.apk, so that is the same file as LNbook-watch.apk
const DAY = 86400000
const HOUR = 3600000
const SNOOZE_KEY = 'install-snoozed-until'

export function deviceKind({ userAgent, maxTouchPoints = 0 }) {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios'
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'ios' // iPad asks for desktop sites
  if (/Android/.test(userAgent)) return 'android'
  // Android tablets ask for desktop sites too, and then say Linux
  if (/Linux/.test(userAgent) && !/CrOS/.test(userAgent) && maxTouchPoints > 1) return 'android'
  return 'computer'
}

const kind = Capacitor.isNativePlatform() ? null : deviceKind(navigator)
const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

/** Opened from an icon, not in a browser tab */
export const isInstalled = !kind || installed

let browserPrompt = null // Chrome and Edge hand this over once the site can be installed
let state = { way: null, open: false, newVersion: null, hasWatchEdition: false }
const listeners = new Set()
const update = (change) => {
  state = { ...state, ...change }
  listeners.forEach(l => l())
}
const findWay = () => {
  if (kind === 'android') return 'android' // also from the installed website
  if (installed) return null
  if (kind === 'ios') return 'ios'
  return browserPrompt ? 'computer' : null
}
state.way = findWay()

window.addEventListener('beforeinstallprompt', (e) => {
  if (!kind) return // inside the app
  e.preventDefault()
  browserPrompt = e
  update({ way: findWay() })
})
window.addEventListener('appinstalled', () => {
  if (!kind) return
  browserPrompt = null
  update({ way: findWay(), open: kind === 'android' && state.open })
})

/** Is there a newer APK on the website? Throws when that can't be found out. */
export async function checkForUpdate() {
  const answer = await fetch(`${SITE}/app-version.json?t=${Date.now()}`, { cache: 'no-store' })
  if (!answer.ok) throw new Error(`Version check: ${answer.status}`)
  const latest = await answer.json()
  const found = latest.code > appVersion.code
  const hasWatchEdition = found && (await Watch.status().catch(() => ({}))).canRead === true
  update(found ? { way: 'update', newVersion: latest.name, hasWatchEdition } : { way: null, newVersion: null })
  return found
}

if (Capacitor.getPlatform() === 'android') {
  let checkedAt = 0
  const check = () => {
    if (document.visibilityState !== 'visible' || Date.now() - checkedAt < HOUR) return
    checkedAt = Date.now()
    checkForUpdate().catch(() => { checkedAt = 0 }) // offline: again next time the app is opened
  }
  check()
  document.addEventListener('visibilitychange', check)
}

/** way: 'android' | 'ios' | 'computer' | 'update' | null when there is nothing to install */
export const useInstall = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l) }, () => state)

export const openInstall = () => update({ open: true })
export const isSnoozed = () => Number(localStorage.getItem(SNOOZE_KEY)) > Date.now()
export const snooze = (days) => localStorage.setItem(SNOOZE_KEY, String(Date.now() + days * DAY))
export const closeInstall = () => {
  if (!isSnoozed()) snooze(state.way === 'update' ? 1 : 7)
  update({ open: false })
}

/** Show the browser's own install question. It can be used only once. */
export async function installWebsite() {
  const prompt = browserPrompt
  browserPrompt = null
  closeInstall()
  await prompt?.prompt()
  update({ way: findWay() })
}
