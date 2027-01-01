/**
 * watchLink.js — the Fastrack watch, connected straight over Bluetooth (WatchLink.java).
 * Kept outside React's context: live numbers every second would redraw every page.
 */
import { storage } from './storage'
import { isWatchSupported, Watch } from './watchPlugin'
import { addRecords, NO_RECORDS } from './watchRecords'
import { findTown, weatherFor } from './watchWeather'
import { COMMANDS, decode, encode, fromBase64, readData, SHAPES, toBase64 } from './watchWire'

export { isWatchSupported }

const WEATHER_GAP = 2 * 60 * 60_000
const QUIET_TIME = 4000 // no more data for this long: that was all
const wait = (ms) => new Promise(done => setTimeout(done, ms))

// state: off, connecting, waiting (out of reach), confirm (on the watch), connected, failed, declined, unsupported
const NOTHING = { state: 'off', live: null, syncing: false, records: NO_RECORDS, lastSync: null, town: null, apps: [] }
let watch = NOTHING
let owner = null // whose watch it is: a phone can have more than one account
const watchers = new Set()
const set = (change) => {
  watch = { ...watch, ...change }
  watchers.forEach(tell => tell())
}
export const watchWatch = (tell) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}
export const getWatch = () => watch
export const isWatchOn = (w = watch) => w.state === 'connected'

// ── Commands ──────────────────────────────────────────────────────────

const explain = (err) => new Error(
  err.code === 'AWAY' ? 'The watch is not connected. Bring it near the phone.'
    : err.code === 'REFUSED' ? 'The watch did not accept this. It may not offer it, or it is busy.' : err.message, { cause: err })

export async function tellWatch(command, values) {
  const [id, shape] = COMMANDS[command]
  try {
    return await Watch.send({ id, fields: toBase64(encode(SHAPES[shape], values)) })
  } catch (err) { throw explain(err) }
}

export async function askWatch(command) {
  const [id, shape] = COMMANDS[command]
  try {
    const { fields } = await Watch.send({ read: id })
    return decode(SHAPES[shape], fromBase64(fields))
  } catch (err) { throw explain(err) }
}

// ── Health data ───────────────────────────────────────────────────────

let lastData = 0
let allIn = false
let taking = Promise.resolve()

const keep = (records, more) => {
  // Without room for it, it stays with Android until there is
  if (!storage.set('watchRecords', records, owner)) throw new Error('There is no room left on this phone for the watch’s data.')
  set({ records, ...more })
}

/** Brings over what Android has kept. One at a time, or it would count as new twice. */
const takeData = () => (taking = taking.catch(() => {}).then(async () => {
  const whose = owner
  const { data, length } = await Watch.data()
  if (!length || !whose || whose !== owner) return
  keep(addRecords(watch.records, readData(fromBase64(data))))
  await Watch.saved({ length })
}))

let soon
const takeSoon = () => {
  lastData = Date.now()
  clearTimeout(soon)
  soon = setTimeout(() => takeData().catch(err => console.warn('[Watch] Saving failed:', err)), 800)
}

/** Asks for everything that is new. Resolves once it is in. */
export async function syncWatch() {
  if (watch.syncing || !isWatchOn()) return
  set({ syncing: true })
  try {
    allIn = false
    let accepted = 0
    for (const kind of ['steps', 'sleep', 'heart', 'workouts', 'oxygen', 'stress', 'resting']) {
      try {
        await tellWatch('upload', { [kind]: 1 })
        accepted++
      } catch (err) {
        if (!isWatchOn()) throw err // otherwise this watch doesn't measure it
      }
    }
    if (!accepted) throw new Error('The watch did not send its data. Open its main screen and try again.')
    lastData = Date.now()
    while (!allIn && Date.now() - lastData < QUIET_TIME && isWatchOn()) await wait(200)
    await takeData()
    try {
      keep(addRecords(watch.records, [], { today: await askWatch('today') }))
    } catch { /* an older watch without it: its steps add up to the same */ }
    Watch.battery().catch(() => {})
    const lastSync = Date.now()
    storage.set('watchLastSync', lastSync, owner)
    set({ lastSync })
  } finally { set({ syncing: false }) }
}

/** These days have reached the account. */
export const daysSent = (sent) => keep({ ...watch.records, unsent: watch.records.unsent.filter(day => !sent.includes(day)) })

/** Live numbers, for as long as someone looks at them. */
export function goLive(on) {
  if (!on) set({ live: null })
  if (isWatchOn()) tellWatch('live', { value: on ? 1 : 0 }).catch(() => {})
}

const MEASURES = { heart: 1, stress: 2, oxygen: 3 }
let measuring = null
/** Starts the sensor now. Takes up to a minute with the arm held still. */
export async function measure(kind) {
  const what = MEASURES[kind]
  await tellWatch('measure', { what, on: 1 })
  try {
    const value = await new Promise((done, fail) => {
      measuring = { what, done }
      setTimeout(() => fail(new Error('No result. Wear the watch a little tighter, keep still, and try again.')), 70_000)
    })
    if (kind === 'heart' && watch.live) set({ live: { ...watch.live, heart: value } })
    keep(addRecords(watch.records, [{ kind, items: [{ at: Math.round(Date.now() / 1000), value }] }]))
    return value
  } finally {
    measuring = null
    tellWatch('measure', { what, on: 0 }).catch(() => {})
  }
}

// ── Watch faces ───────────────────────────────────────────────────────

const FACE_PROBLEMS = {
  REFUSED: 'The watch did not take the face. Charge it a little, open its main screen, and try again.',
  BROKEN: 'The face did not arrive in one piece. Try again with the watch near the phone.',
  SLOW: 'The watch stopped answering. Try again with the watch near the phone.',
  UNSUPPORTED: 'This watch doesn’t take faces from LNbook.',
}
let faceProgress = null

/** `place` is the face on the watch that goes away for it. Takes minutes. */
export async function putFace(file, place, onProgress) {
  const wasLive = Boolean(watch.live)
  goLive(false)
  try {
    if (place) await tellWatch('face', { current: place })
    faceProgress = onProgress
    await Watch.putFace({ file: toBase64(file) })
  } catch (err) {
    throw FACE_PROBLEMS[err.code] ? new Error(FACE_PROBLEMS[err.code], { cause: err }) : explain(err)
  } finally {
    faceProgress = null
    if (wasLive) goLive(true)
  }
}

// ── Weather ───────────────────────────────────────────────────────────

async function sendWeather(force) {
  const { town } = watch
  if (!town || !isWatchOn() || (!force && Date.now() - (storage.get('watchWeatherAt', owner) || 0) < WEATHER_GAP)) return
  await tellWatch('weather', await weatherFor(town))
  storage.set('watchWeatherAt', Date.now(), owner)
}

export async function setTown(name) {
  const town = name ? await findTown(name) : null
  if (town) storage.set('watchTown', town, owner)
  else storage.remove('watchTown', owner)
  set({ town })
  if (town) await sendWeather(true)
}

// ── The connection ────────────────────────────────────────────────────

const quietly = (work) => work.catch(err => console.warn('[Watch]', err.message))

function onState(now) {
  if (!owner) return
  const wasOn = isWatchOn()
  set(now.state === 'off' ? { ...NOTHING, account: owner, records: watch.records, lastSync: watch.lastSync, town: watch.town } : { ...now, ...(now.state !== 'connected' && { live: null }) })
  if (now.state !== 'connected' || wasOn) return
  storage.set('watchMine', { id: now.id, name: now.name }, owner)
  quietly(syncWatch().then(() => sendWeather()))
}

if (isWatchSupported) {
  Watch.addListener('state', onState)
  Watch.addListener('data', takeSoon)
  Watch.addListener('synced', () => { allIn = true })
  Watch.addListener('face', ({ progress }) => faceProgress?.(progress))
  Watch.addListener('weather', () => quietly(sendWeather(true)))
  Watch.addListener('live', n => set({ live: { steps: n[1], calories: Math.round(n[2] / 1000), distance: Math.round(n[3] / 100), minutes: Math.round(n[4] / 60), heart: n[5], oxygen: n[7] } }))
  Watch.addListener('measured', n => { if (n[1] === measuring?.what && n[2] > 0 && n[2] < 255) measuring.done(n[2]) })
  document.addEventListener('visibilitychange', () => {
    if (!owner || watch.state === 'off' || document.visibilityState !== 'visible') return
    quietly(Watch.status().then(now => set(now))) // something may have been allowed in the phone's settings
    if (isWatchOn() && Date.now() - (watch.lastSync || 0) > 10 * 60_000) quietly(syncWatch().then(() => sendWeather()))
  })
}

export async function connectWatch({ id, name }) {
  set({ state: 'connecting', id, name })
  try {
    await Watch.connect({ id, name, account: owner })
  } catch (err) {
    set({ state: 'failed' })
    throw err
  }
}

export async function disconnectWatch() {
  await takeData().catch(() => {})
  storage.remove('watchMine', owner)
  await Watch.disconnect()
}

/** Someone opened their account. Their watch connects by itself. */
export async function openWatch(uid) {
  if (!isWatchSupported) return
  owner = uid
  set({ ...NOTHING, account: uid, records: storage.get('watchRecords', uid) || NO_RECORDS, lastSync: storage.get('watchLastSync', uid), town: storage.get('watchTown', uid) })
  const now = await Watch.status()
  if (owner !== uid) return
  const mine = storage.get('watchMine', uid)
  if (now.state === 'off' || now.id !== mine?.id) { // logged out in between, or another account's
    if (now.state !== 'off') await Watch.disconnect()
    if (mine) await connectWatch(mine)
    return
  }
  onState(now)
  if (now.state !== 'connected') await Watch.resume()
}

/** Logging out. The next person must not get this one's steps. */
export function closeWatch() {
  if (!isWatchSupported || !owner) return
  const had = watch.state !== 'off'
  const account = owner
  owner = null
  set(NOTHING)
  if (had) Watch.disconnect({ account }).catch(() => {})
}

// ── What Android has to do ────────────────────────────────────────────

const android = (name) => async (options) => set(await Watch[name](options))
export const setOnPhone = android('set')
export const allowAnswer = android('allowAnswer')
export const openNoticeSettings = () => Watch.openNoticeSettings()
export const openBluetoothSettings = () => Watch.openBluetoothSettings()
export const pairForCalls = () => Watch.pairForCalls().then(now => set(now), err => { throw explain(err) })
export const pickContact = () => Watch.pickContact()
