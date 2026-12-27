/**
 * expiries.js — quick-pick F&O expiry dates.
 *
 * NSE contracts expire on Tuesday, BSE (SENSEX/BANKEX) on Thursday. Only
 * NIFTY and SENSEX options have weekly expiries; everything else is monthly
 * (last Tuesday/Thursday). Exchange holidays move an expiry to the previous
 * trading day — not modelled here, so the form keeps the date editable.
 */
import { dateKey } from './storage.js'

const BSE = new Set(['SENSEX', 'BANKEX', 'SENSEX50'])
const WEEKLY = new Set(['NIFTY', 'SENSEX'])

export function getNextExpiries(symbol = '', segment = 'Options', from = dateKey(new Date())) {
  const sym = symbol.trim().toUpperCase() || 'NIFTY'
  const weekday = BSE.has(sym) ? 4 : 2
  const weekly = segment === 'Options' && WEEKLY.has(sym)
  const [y, m, d] = (from || dateKey(new Date())).split('-').map(Number)
  const day = new Date(y, m - 1, d) // the trade date itself counts (expiry-day trades)
  day.setDate(day.getDate() + ((weekday - day.getDay() + 7) % 7))

  const out = []
  while (out.length < (weekly ? 4 : 3)) {
    const nextWeek = new Date(day)
    nextWeek.setDate(day.getDate() + 7)
    if (weekly || nextWeek.getMonth() !== day.getMonth()) out.push(dateKey(day))
    day.setDate(day.getDate() + 7)
  }
  return out
}
