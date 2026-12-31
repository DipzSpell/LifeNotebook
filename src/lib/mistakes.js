/**
 * mistakes.js — on which days a mistake was made, and how often.
 *
 * state.mistakes: { [day]: [{ id, note }] }   one entry for each mistake
 *
 * A month's share is its mistakes ÷ the days in that month, as in the tracker
 * sheet this comes from: two mistakes on one day count twice.
 */
import { addDays, keyToDate, todayKey } from './storage.js'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const two = (n) => String(n).padStart(2, '0')
export const monthOf = (day) => day.slice(0, 7)
export const daysIn = (month) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
export const monthsOf = (year) => MONTHS.map((_, i) => `${year}-${two(i + 1)}`)
export function addMonths(month, n) {
  const date = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + n, 1)
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}`
}

// ── Changes ──
const setDay = (mistakes, day, list) => {
  const { [day]: _day, ...others } = mistakes
  return list.length ? { ...others, [day]: list } : others
}
export const withMistake = (mistakes, { day, id, note = '' }) => setDay(mistakes, day, [...(mistakes[day] || []), { id, note }])
export const withNote = (mistakes, { day, id, note }) =>
  setDay(mistakes, day, (mistakes[day] || []).map(m => (m.id === id ? { ...m, note } : m)))
export const withoutMistake = (mistakes, { day, id }) => setDay(mistakes, day, (mistakes[day] || []).filter(m => m.id !== id))

/** How many a list of dates ({ [day]: count }) would add: none for days that already have as many. */
export const missing = (mistakes, counts) =>
  Object.entries(counts).reduce((sum, [day, n]) => sum + Math.max(0, n - (mistakes[day]?.length || 0)), 0)

/** Adds those. Adding the same list again changes nothing. */
export function withCounts(mistakes, counts) {
  const next = { ...mistakes }
  for (const [day, n] of Object.entries(counts)) {
    const list = [...(next[day] || [])]
    for (let i = 1; list.length < n; i++) {
      const id = `mistake_${day}_${i}`
      if (!list.some(m => m.id === id)) list.push({ id, note: '' })
    }
    if (list.length) next[day] = list
  }
  return next
}

// ── Numbers ──
export const isUsed = (mistakes) => Object.keys(mistakes).length > 0

/** Whole days since the last one, 0 when it was today; null without any. */
export function daysSince(mistakes, today = todayKey()) {
  const last = Object.keys(mistakes).filter(day => day <= today).sort().at(-1)
  return last ? Math.round((keyToDate(today) - keyToDate(last)) / 86_400_000) : null
}

export const countIn = (mistakes, month) =>
  Object.entries(mistakes).reduce((sum, [day, list]) => (monthOf(day) === month ? sum + list.length : sum), 0)

/**
 * A year, counted from the first month that has a mistake. The average, best and
 * worst leave out the month that is still running: it always looks better than it is.
 */
export function yearStats(mistakes, year, today = todayKey()) {
  const first = Object.keys(mistakes).sort()[0]
  const now = monthOf(today)
  const months = monthsOf(year).map(month => {
    const count = countIn(mistakes, month)
    return { month, count, share: count / daysIn(month), tracked: Boolean(first) && month >= monthOf(first) && month <= now }
  })
  const tracked = months.filter(m => m.tracked)
  const finished = tracked.filter(m => m.month < now)
  const by = (better) => (finished.length > 1 ? finished.reduce((a, b) => (better(b, a) ? b : a)) : null)

  let free = 0
  if (tracked.length) {
    const end = tracked.at(-1).month === now ? today : `${year}-12-31`
    for (let day = `${tracked[0].month}-01`; day <= end; day = addDays(day, 1)) if (!mistakes[day]) free++
  }
  return {
    months,
    total: months.reduce((sum, m) => sum + m.count, 0),
    average: finished.length ? finished.reduce((sum, m) => sum + m.share, 0) / finished.length : null,
    best: by((a, b) => a.share < b.share),
    worst: by((a, b) => a.share > b.share),
    free,
  }
}

/**
 * For MistakesWidget.java: { [day]: count } of this month and of the last two days
 * that have one (undoing today's brings the one before back), the last six months,
 * and how many of today's can be undone there: those without a note.
 */
export function mistakeSnapshot(mistakes, today = todayKey()) {
  const known = Object.keys(mistakes).filter(day => day <= today).sort()
  const shown = new Set([...known.filter(day => monthOf(day) === monthOf(today)), ...known.slice(-2)])
  return {
    days: Object.fromEntries([...shown].map(day => [day, mistakes[day].length])),
    months: Object.fromEntries([5, 4, 3, 2, 1, 0].map(n => addMonths(monthOf(today), -n)).map(month => [month, countIn(mistakes, month)])),
    today,
    undo: (mistakes[today] || []).filter(m => !m.note.trim()).length,
  }
}

/** Taps on that widget, oldest first, as reducer actions. One added and undone there leaves nothing. */
export function mistakeActions(mistakes, taps) {
  const actions = []
  for (const day of new Set(taps.map(t => t.date))) {
    const plain = (mistakes[day] || []).filter(m => !m.note.trim()).map(m => m.id)
    const added = []
    for (const tap of taps.filter(t => t.date === day)) {
      const id = `mistake_${tap.id}`
      if (tap.done) {
        if (!mistakes[day]?.some(m => m.id === id)) added.push(id)
      } else if (added.length) added.pop()
      else if (plain.length) actions.push({ type: 'DELETE_MISTAKE', payload: { day, id: plain.pop() } })
    }
    actions.push(...added.map(id => ({ type: 'ADD_MISTAKE', payload: { day, id } })))
  }
  return actions
}

export const percent = (share) => `${(share * 100).toFixed(1)}%`

// ── Many dates at once ──
/** Text with a month on each line, typed or copied from a sheet, as rows of cells. */
export const textRows = (text) => text.split(/\r?\n/).map(line => {
  if (line.includes('\t')) return line.split('\t')
  const match = line.match(/^\s*([a-z]+)[\s.:=-]*(.*)$/i)
  return match ? [match[1], match[2]] : [line]
})

/** The year written in a "Year:" row, or null. */
export function yearIn(rows) {
  const row = rows.find(cells => /^\s*year\b/i.test(cells[0] ?? ''))
  return row ? Number(row.join(' ').match(/\b(?:19|20)\d\d\b/)?.[0]) || null : null
}

/** Rows of [month, "3,9,11"] → { counts: { [day]: n }, skipped: dates that don't exist or are still to come } */
export function readDates(rows, year, today = todayKey()) {
  const counts = {}
  const skipped = []
  for (const [name, dates] of rows) {
    const word = String(name ?? '').trim().toLowerCase()
    const index = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/.test(word)
      ? MONTHS.indexOf(word.slice(0, 3)) : -1
    if (index < 0) continue
    const month = `${year}-${two(index + 1)}`
    for (const number of String(dates ?? '').match(/\d+/g) || []) {
      const day = `${month}-${two(Number(number))}`
      if (Number(number) < 1 || Number(number) > daysIn(month) || day > today) skipped.push(`${Number(number)} ${word[0].toUpperCase()}${word.slice(1, 3)}`)
      else counts[day] = (counts[day] || 0) + 1
    }
  }
  return { counts, skipped }
}
