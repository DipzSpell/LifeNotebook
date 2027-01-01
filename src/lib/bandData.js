/** bandData.js — reading what a watch sends over Bluetooth, and which app each brand uses. */

/** Heart rate in a standard Bluetooth message; 0 when the watch isn't on a wrist. Same rules as in BandPlugin.java. */
export function heartRate(view) {
  if (view.byteLength < 2) return 0
  const flags = view.getUint8(0)
  if ((flags & 6) === 4) return 0 // knows about skin contact, and has none
  if (!(flags & 1)) return view.getUint8(1)
  return view.byteLength < 3 ? 0 : view.getUint16(1, true)
}

const BASE = '-0000-1000-8000-00805f9b34fb'
/** 0000180d-0000-1000-8000-00805f9b34fb -> 180d; a maker's own id stays long. */
export const shortId = (id) => (id.toLowerCase().endsWith(BASE) ? id.toLowerCase().slice(0, 8).replace(/^0000/, '') : id.toLowerCase())
export const longId = (id) => (id.length === 4 ? `0000${id}${BASE}` : id)

/**
 * Every maker of watch electronics has its own language over Bluetooth, and
 * brands such as Fastrack buy from many. The services a watch offers give it
 * away. The first match counts.
 */
export const KINDS = [
  { id: 'TG', services: ['27f0', '2760'] },
  { id: 'IDO', services: ['0af0'] },
  { id: 'LW', services: ['c2e6ffb0-e966-1000-8000-bef9c223df6a'] },
  { id: 'ET', services: ['55ff', '56ff'] },
  { id: 'TS', services: ['000001ff-3c17-d293-8e48-14fe2e4da212'] },
  { id: 'R2', services: ['d0a2ff00-2996-d38b-e214-86515df5a1df', '7905ff01-b5ce-4e99-a40f-4b1e122d00d0'] },
  { id: 'SLAY', services: ['7658fd00-878a-4350-a93e-da553e719ed0'] },
  { id: 'HW', services: ['6006'] },
  { id: 'EA', services: ['8800', '9900'] },
]
export const watchKind = (services = []) => {
  const has = new Set(services.map(shortId))
  return KINDS.find(k => k.services.some(id => has.has(id)))?.id || null
}

/** What to send to us so that we can add a watch. */
export const watchReport = ({ name, about }) => [
  `Watch: ${name || 'unknown'}`,
  ['maker', 'model', 'firmware', 'software'].filter(k => about[k]).map(k => `${k}: ${about[k]}`).join(', '),
  `Kind: ${watchKind(about.services) || 'new'}`,
  `Services: ${about.services.map(shortId).join(', ') || 'none'}`,
].filter(Boolean).join('\n')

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
