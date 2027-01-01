/**
 * band.js — live heart rate straight from a watch over Bluetooth: BandPlugin.java
 * in the Android app, the browser's own Bluetooth on the website (Chrome, Edge).
 * Kept outside React's context: a new number every second would redraw every page.
 */
import { Capacitor, registerPlugin } from '@capacitor/core'
import { heartRate, KINDS, longId } from './bandData'
import { storage } from './storage'
import { connectWatch } from './watchLink'

export const isApp = Capacitor.getPlatform() === 'android'
export const isBandSupported = isApp || (typeof navigator !== 'undefined' && !!navigator.bluetooth)

const Band = isApp ? registerPlugin('Band') : null
const NOTHING = { state: 'off', name: null, bpm: null, battery: null, about: null }

const INFO = { maker: 'manufacturer_name_string', model: 'model_number_string', firmware: 'firmware_revision_string', software: 'software_revision_string' }

// state: off, connecting, waiting (out of reach), connected, noHeart, failed
let band = NOTHING
let device = null // the website's connection
let owner = 'guest' // whose watch it is: a phone can have more than one account
const watchers = new Set()
const set = (change) => {
  band = { ...band, ...change }
  watchers.forEach(tell => tell())
}
export const watchBand = (tell) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}
export const getBand = () => band

const onState = (state) => {
  if (band.state === 'off') return // came in just after disconnecting
  if (state === 'connected') storage.set('band', { id: band.id, name: band.name }, owner)
  if (state === 'direct') { // a Fastrack watch: watchLink.js gets everything from it
    const { id, name } = band
    disconnectBand()
    connectWatch({ id, name }).catch(err => console.warn('[Band] Handing over failed:', err))
    return
  }
  if (state === 'noHeart' || state === 'failed') storage.remove('band', owner)
  set(state === 'connected' ? { state } : { state, bpm: null })
}

if (isApp) {
  Band.addListener('state', ({ state }) => onState(state))
  Band.addListener('heart', ({ bpm }) => set({ bpm }))
  Band.addListener('about', (about) => set({ about }))
  Band.addListener('battery', ({ percent }) => set({ battery: percent }))
}

/** App only: calls `found` for each device nearby. Returns a function that stops looking. */
export async function searchBands(found, ended) {
  const listeners = await Promise.all([Band.addListener('found', found), Band.addListener('scanEnd', ended)])
  const stop = () => {
    listeners.forEach(l => l.remove())
    Band.stopScan().catch(() => {})
  }
  try {
    await Band.scan()
  } catch (err) {
    stop()
    throw err
  }
  return stop
}

export async function connectBand({ id, name }) {
  set({ ...NOTHING, state: 'connecting', id, name })
  try {
    await Band.connect({ id })
  } catch (err) {
    set({ ...NOTHING, state: 'failed', name })
    throw err
  }
}

/** Website only. The browser names just the services that were asked for beforehand. */
async function askAbout(server) {
  const about = { services: [] }
  try {
    about.services = (await server.getPrimaryServices()).map(s => s.uuid)
    const info = await server.getPrimaryService('device_information')
    for (const [key, id] of Object.entries(INFO)) {
      try {
        const text = new TextDecoder().decode(await (await info.getCharacteristic(id)).readValue()).replaceAll('\0', '').trim()
        if (text) about[key] = text
      } catch { /* not every watch has all of them */ }
    }
  } catch { /* no service that we know of */ }
  return about
}

/** Website only: the browser shows its own list. Resolves to nothing when it was closed. */
export async function chooseBand() {
  let chosen
  try {
    // Most watches don't say beforehand what they can do, so a filter would hide them
    chosen = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ['heart_rate', 'battery_service', 'device_information', ...KINDS.flatMap(k => k.services.map(longId))] })
  } catch (err) {
    if (err.name === 'NotFoundError') return
    throw new Error('Bluetooth could not be used. Check that it is turned on, and allowed for this website.', { cause: err })
  }
  disconnectBand()
  device = chosen
  set({ ...NOTHING, state: 'connecting', name: chosen.name || 'Your watch' })
  const mine = () => device === chosen
  try {
    const server = await chosen.gatt.connect()
    let heart
    try {
      heart = await (await server.getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement')
    } catch (err) {
      if (err.name !== 'NotFoundError') throw err
    }
    if (!mine()) return chosen.gatt.disconnect()
    const about = await askAbout(server)
    if (!mine()) return chosen.gatt.disconnect()
    set({ about })
    if (!heart) {
      device = null
      chosen.gatt.disconnect()
      return onState('noHeart')
    }
    chosen.addEventListener('gattserverdisconnected', () => { if (mine()) { device = null; set(NOTHING) } }, { once: true })
    heart.addEventListener('characteristicvaluechanged', e => {
      const bpm = heartRate(e.target.value)
      if (mine() && bpm) set({ bpm })
    })
    await heart.startNotifications()
    if (mine()) set({ state: 'connected' })
  } catch {
    if (!mine()) return
    device = null
    chosen.gatt.disconnect()
    return onState('failed')
  }
  try {
    const level = await (await chosen.gatt.getPrimaryService('battery_service')).getCharacteristic('battery_level')
    const percent = (await level.readValue()).getUint8(0)
    if (mine()) set({ battery: percent })
  } catch { /* not every watch tells */ }
}

export function disconnectBand() {
  storage.remove('band', owner)
  closeBand()
}

/** Lets go of the watch, but remembers it: for logging out. */
export function closeBand() {
  const old = device
  device = null
  if (old?.gatt.connected) old.gatt.disconnect()
  if (isApp) Band.disconnect().catch(() => {})
  set(NOTHING)
}

/** Someone opened their account. In the app their last watch connects by itself, without asking anything. */
export function openBand(uid) {
  owner = uid
  const last = isApp && storage.get('band', owner)
  if (!last || band.state !== 'off') return
  set({ ...NOTHING, state: 'waiting', ...last })
  Band.connect({ id: last.id, quietly: true }).catch(() => set(NOTHING))
}
