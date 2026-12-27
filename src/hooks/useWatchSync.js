/**
 * useWatchSync.js — brings watch data (via Health Connect) into the app.
 * Used once, by AppProvider: syncs when the app opens or comes back to the
 * front, and on demand from the Health Sync page.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { dateKey, storage } from '../lib/storage'
import { deriveSleepFlags } from '../lib/dayRules'
import { logUpdate, toReadings } from '../lib/watchData'
import { connectHealthConnect, isWatchSyncSupported, readWatchData } from '../lib/healthConnectService'

const AUTO_SYNC_GAP = 15 * 60_000
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms))

/** Replace this week's watch rows in the synced-readings table. */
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

export function useWatchSync({ uid, initialized, stateRef, dispatch, recalcPoints, ensureFresh }) {
  const [saved, setSaved] = useState(() => storage.get('watchSync', uid) || {})
  const [syncing, setSyncing] = useState(false)
  const busyRef = useRef(false)
  const lastTryRef = useRef(0)

  const remember = useCallback((next) => {
    storage.set('watchSync', next, uid)
    setSaved(next)
  }, [uid])

  /** @returns {{ days, sources, applied, warning }} */
  const sync = useCallback(async () => {
    if (busyRef.current) return null
    busyRef.current = true
    lastTryRef.current = Date.now()
    setSyncing(true)
    try {
      const { days, sources } = await readWatchData()

      // This edits the saved state without the user touching anything, so it
      // must start from the latest copy or it could undo another device's work
      let fresh = await ensureFresh()
      for (let i = 0; !fresh && i < 5; i++) {
        await wait(1500)
        fresh = await ensureFresh()
      }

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
      remember({ connected: true, lastSynced: Date.now(), sources, today: days[dateKey(new Date())] || null })
      return { days, sources, applied: fresh, warning }
    } finally {
      busyRef.current = false
      setSyncing(false)
    }
  }, [uid, stateRef, dispatch, recalcPoints, ensureFresh, remember])

  const connect = useCallback(async () => {
    await connectHealthConnect()
    return sync()
  }, [sync])

  const disconnect = useCallback(() => remember({}), [remember])

  useEffect(() => {
    if (!isWatchSyncSupported || !initialized || uid === 'guest' || !saved.connected) return
    const auto = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastTryRef.current < AUTO_SYNC_GAP) return
      sync().catch(err => console.warn('[WatchSync] Auto sync failed:', err))
    }
    auto()
    document.addEventListener('visibilitychange', auto)
    return () => document.removeEventListener('visibilitychange', auto)
  }, [initialized, uid, saved.connected, sync])

  return { ...saved, syncing, connect, sync, disconnect }
}
