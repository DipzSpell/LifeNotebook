/** Puts days that came from a watch into the app and the synced-readings table. */
import { supabase } from './supabase'
import { deriveSleepFlags } from './dayRules'
import { logUpdate, toReadings } from './watchData'

/** Replace these days' rows from this source. */
async function saveReadings(uid, days, source) {
  const rows = toReadings(days, source)
  if (!rows.length) return
  const dates = [...new Set(rows.map(r => r.reading_date))]
  let old = supabase.from('health_readings').delete().eq('user_id', uid).eq('source', source)
  old = source === 'health_connect' ? old.gte('reading_date', dates.sort()[0]) : old.in('reading_date', dates)
  const { error: deleteError } = await old
  if (deleteError) throw deleteError
  const { error } = await supabase.from('health_readings').insert(rows.map(r => ({ ...r, user_id: uid })))
  if (error?.code === '23514') throw new Error('Run health_connect_migration.sql in Supabase to save watch history.')
  if (error) throw error
}

/** @returns {{ fresh, warning }} fresh is false when the account couldn't be reached: nothing was added then. */
export async function applyWatchDays({ days, source, uid, stateRef, dispatch, recalcPoints, whenFresh }) {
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
    await saveReadings(uid, days, source)
  } catch (err) {
    console.error('[WatchSync] Saving readings failed:', err)
    warning ??= err.message
  }
  return { fresh, warning }
}
