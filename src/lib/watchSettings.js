/** watchSettings.js — the watch's own settings: what each holds, and how a form shows it. */
import { formatDistanceToNow } from 'date-fns'

const STATES = {
  off: 'No watch connected', connecting: 'Connecting…', confirm: 'Tap the tick on your watch to agree', waiting: 'Out of reach. It connects by itself when it is near.',
  failed: 'Could not connect. Disconnect the watch in the Fastrack app, keep it close, and try again.',
  declined: 'The watch did not agree. Try again and tap the tick on its screen.', unsupported: 'This watch can’t be used directly.',
}
export const stateText = ({ state, syncing, lastSync }) => STATES[state]
  ?? (syncing ? 'Syncing…' : lastSync ? `Connected, synced ${formatDistanceToNow(lastSync, { addSuffix: true })}` : 'Connected')

const two = (n) => String(n || 0).padStart(2, '0')
export const toTime = (hour, minute) => `${two(hour)}:${two(minute)}`
export const fromTime = (time) => time.split(':').map(Number)

const between = { type: 'hours' }
const minutes = (list) => list.map(n => [n, n < 60 ? `${n} minutes` : n === 60 ? '1 hour' : `${n / 60} hours`])
const toggle = (label) => ({ name: 'on', type: 'switch', label })

/**
 * `start` fills what the watch left empty. `fix` turns the form into what the watch wants,
 * `read` the other way round.
 */
export const SETTINGS = {
  heart: {
    command: 'heart', label: 'Heart rate all day', sub: 'Every 10 minutes', fields: [toggle('Measure all day')],
    read: v => ({ on: v.value ? 1 : 0 }), fix: v => ({ value: v.on ? 10 : 0 }),
  },
  oxygen: { command: 'oxygen', label: 'Blood oxygen during sleep', fields: [toggle('Measure while you sleep')], note: 'Uses more battery.', fix: v => ({ on: v.on, interval: v.interval || 10 }) },
  stress: { command: 'stress', label: 'Stress all day', fields: [toggle('Measure all day')], fix: v => ({ on: v.on, interval: v.interval || 10 }) },
  highHeart: {
    command: 'highHeart', label: 'High heart rate alert', sub: 'During workouts', start: { max: 180 },
    fields: [toggle('Alert me'), { name: 'max', type: 'number', label: 'Above (bpm)', min: 100, max: 220, when: 'on' }],
  },
  sit: {
    command: 'sit', label: 'Time to move', sub: 'When you sit for long', start: { interval: 60, beginHour: 9, endHour: 21, steps: 100 },
    fields: [toggle('Remind me'), { name: 'interval', type: 'choice', label: 'After sitting for', options: minutes([30, 60, 90, 120]), when: 'on' }, { ...between, when: 'on' }],
    // This one counts 11 as on and 10 as off
    read: v => ({ ...v, on: v.on === 11 || v.on === 1 ? 1 : 0 }), fix: v => ({ ...v, on: v.on ? 11 : 10, week: 127 }),
  },
  drink: {
    command: 'drink', label: 'Drink water', start: { interval: 60, beginHour: 9, endHour: 21 },
    fields: [toggle('Remind me'), { name: 'interval', type: 'choice', label: 'Every', options: minutes([30, 60, 90, 120, 180]), when: 'on' }, { ...between, when: 'on' }],
    fix: v => ({ ...v, type: 0, week: 127, cups: 1 }),
  },
  quiet: { command: 'quiet', label: 'Do not disturb', sub: 'No buzzing in these hours', start: { beginHour: 22, endHour: 7 }, fields: [toggle('Every day'), { ...between, when: 'on' }] },
  raise: {
    command: 'raise', label: 'Raise to wake', start: { beginHour: 8, endHour: 22 },
    fields: [{ name: 'when', type: 'choice', label: 'Screen on when you raise your wrist', options: [[0, 'Off'], [1, 'All day'], [2, 'In these hours']] }, { ...between, when: v => v.when === 2 }],
  },
  buzz: { command: 'buzz', label: 'Vibration', fields: [{ name: 'value', type: 'choice', label: 'Strength', options: [[0, 'Light'], [1, 'Medium'], [2, 'Strong'], [3, 'Off']] }] },
  bright: { command: 'bright', label: 'Brightness', fields: [{ name: 'value', type: 'number', label: 'Brightness (%)', min: 10, max: 100 }] },
  screenTime: { command: 'screenTime', label: 'Screen stays on', fields: [{ name: 'value', type: 'number', label: 'Seconds', min: 5, max: 30 }] },
  units: { command: 'units', label: 'Units', fields: [{ name: 'value', type: 'choice', label: 'Show distance in', options: [[0, 'Kilometres'], [1, 'Miles']] }] },
  sos: { command: 'sos', label: 'SOS contact', fields: [{ name: 'name', type: 'text', label: 'Name' }, { name: 'number', type: 'tel', label: 'Phone number' }], contact: true },
}

/** What a form starts with, from what the watch said. */
export const toForm = ({ start = {}, read = v => v }, said) => {
  const form = { ...read(said) }
  // An empty watch says 0 to everything: a start of 9 o'clock is then only a suggestion
  const empty = !form.beginHour && !form.endHour && !form.interval && !form.max
  return empty ? { ...form, ...start } : form
}

// ── Alarms and events ─────────────────────────────────────────────────

const ALARM = 0
const EVENT = 6
const LONG_BUZZ = 5
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] // bit 0 is Sunday
export const isAlarm = (item) => item.type === ALARM
export const isOn = (week, day) => Boolean(week >> day & 1)

/** An alarm without days rings once: today, or tomorrow when that time has passed. */
export function toReminder(form, now = new Date()) {
  const [hour, minute] = fromTime(form.time)
  let date = form.date ? new Date(`${form.date}T00:00`) : null
  if (!date) {
    date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute)
    if (date <= now) date.setDate(date.getDate() + 1)
  }
  return {
    type: form.alarm ? ALARM : form.type || EVENT, id: form.id || 0, hour, minute, week: form.week || 0, on: form.on ? 1 : 0, buzz: LONG_BUZZ, text: form.text || '',
    ...(!form.week && { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() }),
    ...(form.alarm && { snooze: 1, snoozeMinutes: 10 }),
  }
}
export const whenText = (item) => (item.week === 127 ? 'Every day' : item.week ? DAYS.filter((_, d) => isOn(item.week, d)).join(', ')
  : item.year ? new Date(item.year, item.month - 1, item.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Once')

export const QUICK_REPLIES = ['OK', 'On my way', 'I’ll call you later', 'In a meeting', 'Thank you!']
