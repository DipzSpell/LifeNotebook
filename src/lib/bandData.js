/** bandData.js — reading what a watch sends over Bluetooth, and which app each brand uses. */

/** Heart rate in a standard Bluetooth message; 0 when the watch isn't on a wrist. Same rules as in BandPlugin.java. */
export function heartRate(view) {
  if (view.byteLength < 2) return 0
  const flags = view.getUint8(0)
  if ((flags & 6) === 4) return 0 // knows about skin contact, and has none
  if (!(flags & 1)) return view.getUint8(1)
  return view.byteLength < 3 ? 0 : view.getUint16(1, true)
}

/**
 * Steps and sleep only leave a watch through its own app. `shares` is false
 * where we couldn't confirm that the app works with Health Connect.
 */
export const BRANDS = [
  { id: 'fastrack', name: 'Fastrack', app: 'Fastrack Smart World', source: 'com.titan.fastrack.reflex', shares: true },
  { id: 'samsung', name: 'Samsung', app: 'Samsung Health', source: 'com.sec.android.app.shealth', shares: true },
  { id: 'amazfit', name: 'Amazfit', app: 'Zepp', source: 'com.huami.watch.hmwatchmanager', shares: true },
  { id: 'xiaomi', name: 'Xiaomi / Redmi', app: 'Mi Fitness', source: 'com.xiaomi.wearable', shares: true },
  { id: 'noise', name: 'Noise', app: 'NoiseFit', shares: false },
  { id: 'boat', name: 'boAt', app: 'boAt Crest', shares: false },
  { id: 'other', name: 'Other', app: 'your watch’s own app', shares: false },
]
