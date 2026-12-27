/**
 * install.js — how this device can install LNbook.
 * Android gets the real app (public/LNbook.apk), because an installed website
 * can't have widgets. Everything else gets the website as an app.
 */
import { useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'

export const APK_URL = '/LNbook.apk'
const DAY = 86400000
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

let browserPrompt = null // Chrome and Edge hand this over once the site can be installed
let state = { way: null, open: false }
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
  e.preventDefault()
  browserPrompt = e
  update({ way: findWay() })
})
window.addEventListener('appinstalled', () => {
  browserPrompt = null
  update({ way: findWay(), open: kind === 'android' && state.open })
})

/** way: 'android' | 'ios' | 'computer' | null when there is nothing to install */
export const useInstall = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l) }, () => state)

export const openInstall = () => update({ open: true })
export const isSnoozed = () => Number(localStorage.getItem(SNOOZE_KEY)) > Date.now()
export const snooze = (days) => localStorage.setItem(SNOOZE_KEY, String(Date.now() + days * DAY))
export const closeInstall = () => {
  if (!isSnoozed()) snooze(7)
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
