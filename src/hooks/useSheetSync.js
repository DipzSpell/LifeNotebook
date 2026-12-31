/**
 * useSheetSync.js — runs the sync with the habit sheet: when the app opens or
 * comes back, a few seconds after an edit, and every few minutes while open.
 * Used once, by AppProvider. With the app closed, android/…/SheetSyncJob.java
 * sends widget taps and fetches changes.
 */
import { useCallback, useRef, useState } from 'react'
import { storage, todayKey } from '../lib/storage'
import { BAD_LINK, callScript, isScriptUrl, scriptKey } from '../lib/appsScript'
import { changesState, hasLocalChanges, hasPush, liveMonths, monthOf, planSync } from '../lib/sheetSync'
import { useAutoSync } from './useAutoSync'

const call = (connection, ask) => callScript(connection, ask, 'the sheet')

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
    if (!isScriptUrl(url)) return Promise.reject(new Error(BAD_LINK))
    return sync({}, { url, key: scriptKey(uid, 'sheetKey') })
  }, [sync, uid])

  const disconnect = useCallback(() => dispatch({ type: 'DISCONNECT_SHEET' }), [dispatch])

  const hasChanges = useCallback(
    () => hasLocalChanges({ sheet, habits, dailyLogs, fitnessLogs, todos }, todayKey()),
    [sheet, habits, dailyLogs, fitnessLogs, todos],
  )
  useAutoSync({ connected, sync, busyRef, lastTryRef, hasChanges, name: 'Sheet' })

  return { ...status, connected, sync, connect, disconnect }
}
