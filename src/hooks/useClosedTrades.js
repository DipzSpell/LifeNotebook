/** useClosedTrades.js — the result of each closed trade since a day. Trades aren't part of the app state. */
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function useClosedTrades(uid, since) {
  const [result, setResult] = useState({ trades: [], loading: true, failed: false })
  const load = useCallback(async () => {
    if (!uid || uid === 'guest') return { trades: [], loading: false, failed: false }
    const { data, error } = await supabase.from('trades').select('trade_date, pnl')
      .eq('user_id', uid).neq('status', 'Open').gte('trade_date', since)
      .order('trade_date', { ascending: false }).limit(1000)
    if (error) console.warn('[Insights] Trades could not be read:', error.message)
    return { trades: data ?? [], loading: false, failed: !!error }
  }, [uid, since])

  useEffect(() => {
    let left = false
    load().then(next => { if (!left) setResult(next) })
    return () => { left = true }
  }, [load])
  return result
}
