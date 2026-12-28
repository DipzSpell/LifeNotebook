/** phone.js — saving a file, sharing a link and icon shortcuts, on the website and in the Android app (PhonePlugin.java). */
import { registerPlugin } from '@capacitor/core'
import { hasWidget as isAndroidApp } from '../hooks/useWidget'

const Phone = registerPlugin('Phone')
const WEBSITE = 'https://lnbook.vercel.app'

/** Resolves to false when the person backed out of choosing a place. */
export async function saveFile(name, text, type) {
  if (isAndroidApp) return (await Phone.save({ name, text, type })).saved
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type }))
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Some browsers start the download a moment later
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  return true
}

/** Resolves to 'copied' where there is no share menu. */
export async function shareApp() {
  const text = 'LNbook keeps habits, fitness, sleep and tasks in one place.'
  if (isAndroidApp) return Phone.share({ text: `${text} ${WEBSITE}` })
  if (navigator.share) return navigator.share({ title: 'LNbook', text, url: WEBSITE }).catch(() => {})
  await navigator.clipboard.writeText(WEBSITE)
  return 'copied'
}

/** Android app: a shortcut on the app icon names the page it opens. Returns the listener's handle. */
export const onShortcut = (open) => Phone.addListener('open', ({ path }) => { if (/^\/[a-z-]+$/.test(path)) open(path) })

/** One line of a CSV file. */
export const csvRow = (cells) => cells.map(cell => {
  const text = String(cell ?? '')
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}).join(',')

/**
 * The phone's back button (MainActivity.java): closes what is open, then goes
 * back a page. 'leave' on the first page lets the app go to the background.
 */
window.lnBack = () => {
  if (document.querySelector('[role="dialog"]')) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    return 'closed'
  }
  if (['', '#/', '#/dashboard', '#/login'].includes(window.location.hash)) return 'leave'
  // React Router numbers its pages; the first one may be a widget's or reminder's page
  if (window.history.state?.idx > 0) window.history.back()
  else window.location.replace('#/')
  return 'back'
}
