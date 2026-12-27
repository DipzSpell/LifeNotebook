/**
 * useSheetSync.js — runs the sync with the habit sheet: when the app opens or
 * comes back, a few seconds after an edit, and every few minutes while open.
 * Used once, by AppProvider. With the app closed, android/…/SheetSyncJob.java
 * sends widget taps and fetches changes.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { storage, todayKey } from '../lib/storage'
import { changesState, hasLocalChanges, hasPush, liveMonths, monthOf, planSync } from '../lib/sheetSync'

const OPEN_GAP = 60_000
const EVERY = 5 * 60_000
const AFTER_EDIT = 5_000
const TIMEOUT = 45_000

export const isScriptUrl = (url) =>
  /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(url)

async function call({ url, key }, ask) {
  let answer
  try {
    // A plain text body: Apps Script can't answer the check browsers make for JSON
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ key, ...ask }), signal: AbortSignal.timeout(TIMEOUT) })
    answer = await res.text()
  } catch {
    throw new Error('Could not reach the sheet. Check your internet, and that the script’s access is set to “Anyone”.')
  }
  let data
  try {
    data = JSON.parse(answer)
  } catch {
    throw new Error('The link opened a Google page, not the script. Set its access to “Anyone” and deploy again.')
  }
  if (data.ok) return data
  throw new Error(data.error === 'key' ? 'The script has a different key. Copy it again from here, then deploy a new version.' : `The sheet answered: ${data.error}`)
}

/** This device's key for the script, made before there is a connection to keep it in. */
export function scriptKey(uid) {
  let key = storage.get('sheetKey', uid)
  if (!key) {
    key = [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('')
    storage.set('sheetKey', key, uid)
  }
  return key
}

export function useSheetSync({ state, uid, locked, stateRef, dispatch, recalcPoints, whenFresh }) {
  const { sheet, initialized, habits, dailyLogs, fitnessLogs, todos } = state
  const connected = Boolean(initialized && !locked && uid !== 'guest' && sheet?.url)
  const [status, setStatus] = useState({ syncing: false, error: null, lastSynced: storage.get('sheetSynced', uid) })
  const busyRef = useRef(false)
  const lastTryRef = useRef(0)

  /** @param ask extra wishes for the script; @param connection only when connecting */
  const sync = useCallback(async (ask = {}, connection = null) => {
    if (busyRef.current) return false
    busyRef.current = true
    lastTryRef.current = Date.now()
    setStatus(s => ({ ...s, syncing: true, error: null }))
    try {
      if (!connection && !stateRef.current.sheet) return false
      const today = todayKey()
      const remote = await call(connection || stateRef.current.sheet, { ...ask, months: connection ? 'all' : liveMonths(today) })
      if (connection && !remote.months[monthOf(today)]) {
        throw new Error('This sheet has no tab for this month with a “Protocols” row.')
      }
      // Like watch data, this must start from the latest copy of the account
      if (!(await whenFresh())) throw new Error('Your account could not be reached. The sheet will sync when it can.')

      if (connection) dispatch({ type: 'CONNECT_SHEET', payload: connection })
      const current = connection
        ? { ...stateRef.current, sheet: { links: {}, cells: {}, study: null, ...connection } }
        : stateRef.current
      if (!current.sheet) return false
      const { patch, push } = planSync(current, remote, today)
      if (hasPush(push)) await call(current.sheet, push)
      if (connection || changesState(current, patch)) dispatch({ type: 'APPLY_SHEET', payload: patch })

      // Importing old months isn't something to earn points for
      const dates = new Set(connection ? [today] : patch.pull.map(p => p.date))
      if (patch.tasks.update.length) dates.add(today)
      setTimeout(() => dates.forEach(date => recalcPoints(date)), 100)
      const lastSynced = Date.now()
      storage.set('sheetSynced', lastSynced, uid)
      setStatus(s => ({ ...s, lastSynced }))
      return true
    } catch (err) {
      setStatus(s => ({ ...s, error: err.message }))
      throw err
    } finally {
      busyRef.current = false
      setStatus(s => ({ ...s, syncing: false }))
    }
  }, [uid, stateRef, dispatch, recalcPoints, whenFresh])

  const connect = useCallback((url) => {
    if (!isScriptUrl(url)) return Promise.reject(new Error('That isn’t the web app link. It starts with https://script.google.com/macros/s/ and ends with /exec.'))
    return sync({}, { url, key: scriptKey(uid) })
  }, [sync, uid])

  const disconnect = useCallback(() => dispatch({ type: 'DISCONNECT_SHEET' }), [dispatch])

  useEffect(() => {
    if (!connected) return
    const auto = (gap) => {
      if (document.visibilityState !== 'visible' || Date.now() - lastTryRef.current < gap) return
      sync().catch(err => console.warn('[Sheet] Sync failed:', err.message))
    }
    const back = () => auto(OPEN_GAP)
    back()
    const timer = setInterval(() => auto(EVERY - 1000), EVERY)
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
    }
  }, [connected, sync])

  useEffect(() => {
    if (!connected) return
    let timer
    const send = () => {
      if (busyRef.current) timer = setTimeout(send, AFTER_EDIT) // after the one that is running
      else if (hasLocalChanges(stateRef.current, todayKey())) sync().catch(err => console.warn('[Sheet] Sync failed:', err.message))
    }
    timer = setTimeout(send, AFTER_EDIT)
    return () => clearTimeout(timer)
  }, [connected, sync, stateRef, habits, dailyLogs, fitnessLogs, todos])

  return { ...status, connected, sync, connect, disconnect }
}
