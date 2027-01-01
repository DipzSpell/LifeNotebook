/**
 * watchWire.js — what the commands of a Fastrack watch hold. The envelope around
 * them, the order and the answers are done by WatchLink.java.
 * The fields are protobuf: every field has a number, which is all the watch sees.
 */

// A plain string is a field's name; the value says what is in it
const num = (n) => [n, 'num']
const int = (n) => [n, 'int'] // may be below zero
const text = (n) => [n, 'text']
const one = (n, shape) => [n, 'one', shape]
const many = (n, shape) => [n, 'many', shape]

const HOURS = { beginHour: num(2), beginMinute: num(3), endHour: num(4), endMinute: num(5) }
const GOAL = { on: num(1), goal: num(2) }
const ON_MAX = { on: num(1), max: num(2), min: num(3) }
const list = (item) => ({ part: num(1), items: many(2, item) })
const value = { at: num(1), value: num(2) }

export const SHAPES = {
  user: { sex: num(1), age: num(2), height: num(3), weight: num(4), hand: num(5), skin: num(6) }, // cm, grams
  number: { value: num(1) },
  quiet: { on: num(1), ...HOURS, now: num(6) },
  goals: { steps: one(1, GOAL), calories: one(2, GOAL), distance: one(3, GOAL), minutes: one(4, GOAL), sleep: one(5, GOAL) }, // cal, m, seconds
  sit: {
    interval: num(1), week: num(2), beginHour: num(3), beginMinute: num(4), endHour: num(5), endMinute: num(6), steps: num(7), on: num(8),
    noon: num(9), noonBeginHour: num(10), noonBeginMinute: num(11), noonEndHour: num(12), noonEndMinute: num(13),
  },
  weather: {
    format: num(1), now: int(2), place: text(3),
    days: many(4, { day: num(1), night: num(2), min: int(3), max: int(4), sunrise: num(5), sunset: num(6), humidity: num(11) }),
  },
  reminders: {
    what: num(1), id: num(2), type: num(4),
    items: many(3, {
      type: num(1), id: num(2), hour: num(3), minute: num(4), year: num(5), month: num(6), day: num(7),
      week: num(8), on: num(9), snooze: num(10), snoozeMinutes: num(11), buzz: num(12), text: text(13),
    }),
  },
  raise: { when: num(1), ...HOURS },
  contacts: list({ name: text(1), number: text(2) }),
  drink: {
    type: num(1), on: num(2), interval: num(3), week: num(4),
    beginHour: num(5), beginMinute: num(6), endHour: num(7), endMinute: num(8), steps: num(9), cups: num(10),
  },
  every: { on: num(1), interval: num(2) },
  limits: ON_MAX,
  sos: { name: text(1), number: text(2) },
  replies: { items: many(1, { text: text(1) }) },
  measure: { what: num(1), on: num(2) },
  upload: { steps: num(1), sleep: num(2), heart: num(3), gps: num(4), workouts: num(5), oxygen: num(6), stress: num(7), resting: num(10) },
  today: { steps: num(1), calories: num(2), distance: num(3), seconds: num(4) },
  info: { width: num(10), height: num(11), shape: num(12), previewWidth: num(13), previewHeight: num(14), previewCorner: num(15), pixels: num(18) },
  face: { id: num(1), current: text(2), ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`place${i}`, text(i + 3)])) },
}

/** Number of each command. Reading one gives the same shape back. */
export const COMMANDS = {
  info: [3, 'info'], face: [33, 'face'],
  user: [4, 'user'], bright: [7, 'number'], screenTime: [8, 'number'], units: [11, 'number'], device: [12, 'number'], quiet: [13, 'quiet'],
  goals: [15, 'goals'], heart: [17, 'number'], sit: [18, 'sit'], weather: [20, 'weather'], reminders: [22, 'reminders'], raise: [28, 'raise'],
  upload: [29, 'upload'], today: [40, 'today'], contacts: [42, 'contacts'], drink: [45, 'drink'], measure: [48, 'measure'],
  oxygen: [50, 'every'], stress: [51, 'every'], live: [52, 'number'], buzz: [53, 'number'], highHeart: [57, 'limits'], sos: [58, 'sos'], replies: [60, 'replies'],
}

/** Health data by the number of its message. */
const DATA = {
  3001: ['steps', { at: num(1), steps: num(2), calories: num(3), distance: num(4), seconds: num(5), heart: num(6) }],
  3002: ['sleep', value],
  3003: ['heart', value],
  3005: ['workouts', { type: num(1), at: num(2), end: num(3), steps: num(4), calories: num(5), distance: num(6), seconds: num(7), heart: num(14) }],
  3006: ['oxygen', value],
  3007: ['stress', value],
  3010: ['resting', value],
  3012: ['scores', { value: num(1), at: num(2), end: num(3) }],
}

function varint(out, number) {
  let n = BigInt.asUintN(64, BigInt(Math.round(number))) // below zero takes ten bytes, as protobuf wants
  while (n > 127n) {
    out.push(Number(n & 127n) | 128)
    n >>= 7n
  }
  out.push(Number(n))
}

/** Zero and empty are left out: that is what a missing field means. */
export function encode(shape, values) {
  const out = []
  const bytes = (field, inside) => {
    varint(out, field * 8 + 2)
    varint(out, inside.length)
    for (const b of inside) out.push(b)
  }
  for (const [name, [field, kind, inner]] of Object.entries(shape)) {
    const v = values[name]
    if (v == null) continue
    if (kind === 'many') v.forEach(item => bytes(field, encode(inner, item)))
    else if (kind === 'one') bytes(field, encode(inner, v))
    else if (kind === 'text') { if (v) bytes(field, new TextEncoder().encode(v)) }
    else if (Number(v)) {
      varint(out, field * 8)
      varint(out, Number(v))
    }
  }
  return Uint8Array.from(out)
}

/** Fields that we don't know are skipped; a message that breaks off gives what came before. */
export function decode(shape, bytes) {
  const byField = {}
  const out = {}
  for (const [name, [field, kind, inner]] of Object.entries(shape)) {
    byField[field] = { name, kind, inner }
    out[name] = kind === 'many' ? [] : kind === 'text' ? '' : kind === 'one' ? decode(inner, new Uint8Array()) : 0
  }
  let at = 0
  const number = () => {
    let n = 0n
    for (let shift = 0n; shift < 70n; shift += 7n) {
      if (at >= bytes.length) return null
      const b = bytes[at++]
      n |= BigInt(b & 127) << shift
      if (b < 128) return n
    }
    return null
  }
  while (at < bytes.length) {
    const key = number()
    if (key === null) break
    const known = byField[Number(key >> 3n)]
    const wire = Number(key & 7n)
    if (wire === 0) {
      const n = number()
      if (n === null) break
      if (known?.kind === 'num' || known?.kind === 'int') out[known.name] = Number(known.kind === 'int' ? BigInt.asIntN(64, n) : n)
      continue
    }
    const length = wire === 2 ? number() : wire === 5 ? 4n : wire === 1 ? 8n : null
    if (length === null || at + Number(length) > bytes.length) break
    const inside = bytes.subarray(at, at += Number(length))
    if (wire !== 2 || !known) continue
    if (known.kind === 'many') out[known.name].push(decode(known.inner, inside))
    else if (known.kind === 'one') out[known.name] = decode(known.inner, inside)
    else if (known.kind === 'text') out[known.name] = new TextDecoder().decode(inside)
  }
  return out
}

export const toBase64 = (bytes) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''))
export const fromBase64 = (text) => Uint8Array.from(atob(text), c => c.charCodeAt(0))

/** The health messages that WatchLink.java kept, one after another: [{ kind, items }] */
export function readData(bytes) {
  const found = []
  for (let at = 0; at + 6 <= bytes.length;) {
    const length = bytes[at + 1] | bytes[at + 2] << 8
    const end = at + length + 4
    if (bytes[at] !== 0xEA || end > bytes.length) break
    const known = DATA[bytes[at + 3] | bytes[at + 4] << 8]
    if (known) found.push({ kind: known[0], items: decode(list(known[1]), bytes.subarray(at + 5, end - 1)).items })
    at = end
  }
  return found
}
