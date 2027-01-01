/**
 * useGoogleTasks.js — runs the sync with Google Tasks while the app is open.
 * Used once, by AppProvider. What changes is worked out in lib/googleTasks.js.
 */
import { useCallback, useRef, useState } from 'react'
import { storage, todayKey } from '../lib/storage'
import { BAD_LINK, callScript, isScriptUrl, scriptKey } from '../lib/appsScript'
import { changesTasks, doneSince, hasTaskChanges, hasTaskPush, newConnection, planTasks, withAnswer } from '../lib/googleTasks'
import { useAutoSync } from './useAutoSync'

// Google can't tell the app about a change, so the app asks often
const PACE = { every: 30_000, openGap: 5_000, afterEdit: 2_000 }

const call = (connection, ask) => callScript(connection, ask, 'Google Tasks')

export function useGoogleTasks({ state, uid, locked, stateRef, dispatch, recalcPoints, whenFresh }) {
  const { gtasks, initialized, todos } = state
  const connected = Boolean(initialized && !locked && uid !== 'guest' && gtasks?.url)
  const [status, setStatus] = useState({ syncing: false, error: null, lastSynced: storage.get('gtasksSynced', uid) })
  const busyRef = useRef(false)
  const lastTryRef = useRef(0)

  /** @param connection only when connecting */
  const sync = useCallback(async (connection = null) => {
    if (busyRef.current) return false
    busyRef.current = true
    lastTryRef.current = Date.now()
    setStatus(s => ({ ...s, syncing: true, error: null }))
    try {
      const start = connection || stateRef.current.gtasks
      if (!start) return false
      const today = todayKey()
      const remote = await call(start, { since: doneSince(start, today), off: start.off })
      const synced = () => {
        const lastSynced = Date.now()
        storage.set('gtasksSynced', lastSynced, uid)
        setStatus(s => ({ ...s, lastSynced }))
        return true
      }
      const now = stateRef.current
      if (!connection && now.gtasks?.off.join() === start.off.join()) {
        const { push, patch } = planTasks(now, remote, today)
        if (!hasTaskPush(push) && !changesTasks(now, patch)) return synced() // the usual answer: nothing new
      }
      // Like watch data, this must start from the latest copy of the account
      if (!(await whenFresh())) throw new Error('Your account could not be reached. Google Tasks will sync when it can.')

      if (connection) dispatch({ type: 'CONNECT_GTASKS', payload: connection })
      const current = connection ? { ...stateRef.current, gtasks: connection } : stateRef.current
      // Something about the lists changed meanwhile: the next sync has the right answer
      if (!current.gtasks || current.gtasks.off.join() !== start.off.join()) return false
      const plan = planTasks(current, remote, today)
      const patch = hasTaskPush(plan.push) ? withAnswer(plan.patch, plan.push, await call(current.gtasks, { push: plan.push })) : plan.patch
      if (connection || changesTasks(current, patch)) dispatch({ type: 'APPLY_GTASKS', payload: patch })

      // Tasks that were already finished on connecting aren't something to earn points for
      const dates = new Set([
        ...patch.update.flatMap(u => (u.changes.status ? [u.changes.completedDate || u.undone] : [])),
        ...(connection ? [] : patch.add.map(t => t.doneOn)),
      ].filter(Boolean))
      setTimeout(() => dates.forEach(date => recalcPoints(date)), 100)
      return synced()
    } catch (err) {
      setStatus(s => ({ ...s, error: err.message }))
      throw err
    } finally {
      busyRef.current = false
      setStatus(s => ({ ...s, syncing: false }))
    }
  }, [uid, stateRef, dispatch, recalcPoints, whenFresh])

  const connect = useCallback((url) => (isScriptUrl(url)
    ? sync(newConnection({ url, key: scriptKey(uid, 'gtasksKey') }))
    : Promise.reject(new Error(BAD_LINK))), [sync, uid])

  const disconnect = useCallback(() => dispatch({ type: 'DISCONNECT_GTASKS' }), [dispatch])

  /** Makes a list in Google and answers with its id. */
  const addList = useCallback(async (title) => {
    const { id } = await call(stateRef.current.gtasks, { newList: title })
    await sync()
    return id
  }, [stateRef, sync])

  const sheet = state.sheet
  const hasChanges = useCallback(() => hasTaskChanges({ todos, gtasks, sheet }), [todos, gtasks, sheet])
  useAutoSync({ connected, sync, busyRef, lastTryRef, hasChanges, name: 'Google Tasks', ...PACE })

  return { ...status, connected, sync, connect, disconnect, addList }
}
