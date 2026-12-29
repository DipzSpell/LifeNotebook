/** useBand.js — the watch on Bluetooth: connects again by itself, and saves its heart rate now and then. */
import { useEffect, useSyncExternalStore } from 'react'
import { closeBand, getBand, openBand, watchBand } from '../lib/band'
import { todayKey } from '../lib/storage'
import { supabase } from '../lib/supabase'

const SAVE_GAP = 5 * 60_000

export const useBand = () => useSyncExternalStore(watchBand, getBand)

/** Used once, by AppProvider. */
export function useBandSaving({ uid, initialized }) {
  useEffect(() => {
    if (!initialized || !uid || uid === 'guest') return
    openBand(uid)
    let last = 0
    const stop = watchBand(() => {
      const { bpm } = getBand()
      if (!bpm || Date.now() - last < SAVE_GAP) return
      last = Date.now()
      supabase.from('health_readings').insert({
        user_id: uid, reading_type: 'heart_rate', value: bpm, unit: 'bpm',
        reading_date: todayKey(), reading_time: new Date().toISOString(), source: 'bluetooth',
      }).then(({ error }) => { if (error) console.warn('[Band] Saving failed:', error.message) })
    })
    return () => { stop(); closeBand() }
  }, [uid, initialized])
}
