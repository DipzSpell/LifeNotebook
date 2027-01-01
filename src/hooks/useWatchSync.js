/**
 * useWatchSync.js — brings watch data (via Health Connect) into the app.
 * Used once, by AppProvider: syncs when the app opens, comes back to the
 * front or stays open, and on demand from the Health Sync page.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { applyWatchDays } from '../lib/applyWatchDays'
import { dateKey, storage } from '../lib/storage'
import { connectHealthConnect, isWatchSyncSupported, readWatchData } from '../lib/healthConnectService'

const AUTO_SYNC_GAP = 15 * 60_000

export function useWatchSync({ uid, locked, initialized, stateRef, dispatch, recalcPoints, whenFresh }) {
  const [saved, setSaved] = useState(() => storage.get('watchSync', uid) || {})
  const [syncing, setSyncing] = useState(false)
  const busyRef = useRef(false)
  const lastTryRef = useRef(0)
  const lastSyncedRef = useRef(saved.lastSynced)

  const remember = useCallback((next) => {
    storage.set('watchSync', next, uid)
    lastSyncedRef.current = next.lastSynced
    setSaved(next)
  }, [uid])

  /** @returns {{ days, sources, applied, warning }} */
  const sync = useCallback(async () => {
    if (busyRef.current) return null
    busyRef.current = true
    lastTryRef.current = Date.now()
    setSyncing(true)
    try {
      const { days, sources } = await readWatchData(lastSyncedRef.current)

      const { fresh, warning } = await applyWatchDays({ days, source: 'health_connect', uid, stateRef, dispatch, recalcPoints, whenFresh })
      // What didn't reach the account is read again next time
      remember({ connected: true, lastSynced: !fresh ? lastSyncedRef.current ?? null : Date.now(), sources, today: days[dateKey(new Date())] || null })
      return { days, sources, applied: fresh, warning }
    } finally {
      busyRef.current = false
      setSyncing(false)
    }
  }, [uid, stateRef, dispatch, recalcPoints, whenFresh, remember])

  const connect = useCallback(async () => {
    await connectHealthConnect()
    return sync()
  }, [sync])

  const disconnect = useCallback(() => remember({}), [remember])

  useEffect(() => {
    if (!isWatchSyncSupported || locked || !initialized || uid === 'guest' || !saved.connected) return
    const auto = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastTryRef.current < AUTO_SYNC_GAP) return
      sync().catch(err => console.warn('[WatchSync] Auto sync failed:', err))
    }
    auto()
    document.addEventListener('visibilitychange', auto)
    const timer = setInterval(auto, AUTO_SYNC_GAP)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', auto)
    }
  }, [initialized, locked, uid, saved.connected, sync])

  return { ...saved, syncing, connect, sync, disconnect }
}
