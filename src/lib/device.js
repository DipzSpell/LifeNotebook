/** "Chrome on Windows", for the list of what is signed in. */
import { Capacitor } from '@capacitor/core'

const BROWSERS = [[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]
const SYSTEMS = [[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/CrOS/, 'ChromeOS'], [/Mac/, 'Mac'], [/Linux/, 'Linux']]
const first = (list, text) => list.find(([sign]) => sign.test(text))?.[1]

export function deviceName(userAgent = navigator.userAgent) {
  const system = first(SYSTEMS, userAgent)
  const app = Capacitor.isNativePlatform() ? 'LNbook app' : first(BROWSERS, userAgent) ?? 'Browser'
  return system ? `${app} on ${system}` : app
}
