/**
 * useWatchSync.js — brings watch data (via Health Connect) into the app.
 * Used once, by AppProvider: syncs when the app opens, comes back to the
 * front or stays open, and on demand from the Health Sync page.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { dateKey, storage } from '../lib/storage'
import { deriveSleepFlags } from '../lib/dayRules'
import { logUpdate, toReadings } from '../lib/watchData'
import { connectHealthConnect, isWatchSyncSupported, readWatchData } from '../lib/healthConnectService'

const AUTO_SYNC_GAP = 15 * 60_000

/** Replace the watch rows of these days in the synced-readings table. */
async function saveReadings(uid, days) {
  const rows = toReadings(days)
  if (!rows.length) return
  const since = rows.map(r => r.reading_date).sort()[0]
  const { error: deleteError } = await supabase.from('health_readings').delete()
    .eq('user_id', uid).eq('source', 'health_connect').gte('reading_date', since)
  if (deleteError) throw deleteError
  const { error } = await supabase.from('health_readings').insert(rows.map(r => ({ ...r, user_id: uid })))
  if (error?.code === '23514') throw new Error('Run health_connect_migration.sql in Supabase to save watch history.')
  if (error) throw error
}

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

      // This edits the saved state without the user touching anything, so it
      // must start from the latest copy or it could undo another device's work
      const fresh = await whenFresh()

      if (fresh) {
        const { dailyLogs, fitnessLogs, settings } = stateRef.current
        for (const [date, day] of Object.entries(days)) {
          const usable = settings?.sleepTrackerEnabled === false ? { ...day, sleep: undefined } : day
          const update = logUpdate(usable, dailyLogs[date], fitnessLogs[date])
          if (!update) continue
          const flags = update.sleepTime ? deriveSleepFlags(update, settings?.sleepGoal) : {}
          dispatch({ type: 'SAVE_DAILY_LOG', payload: { date, log: { ...update, ...flags } } })
        }
        setTimeout(recalcPoints, 100)
      }

      let warning = fresh ? null : 'Watch data was read, but your account could not be reached. It will be added next time.'
      try {
        await saveReadings(uid, days)
      } catch (err) {
        console.error('[WatchSync] Saving readings failed:', err)
        warning ??= err.message
      }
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
