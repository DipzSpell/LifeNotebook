/** usePro.js — whether this account has Pro. Used once, by AppProvider; pages read `pro` from useApp(). */
import { useCallback, useEffect, useState } from 'react'
import { storage } from '../lib/storage'
import { supabase } from '../lib/supabase'

/** @param answer from my_pro() in pro_migration.sql; null when unknown, and then nothing is locked */
function status(answer) {
  const active = !!answer?.until && new Date(answer.until) > new Date()
  return {
    onSale: !!answer?.on_sale,
    early: !!answer?.early, // joined before Pro existed, keeps everything
    until: answer?.until ?? null,
    active,
    locked: !!answer?.on_sale && !active && !answer.early,
  }
}

export function usePro(uid) {
  const [pro, setPro] = useState(() => status(storage.get('pro', uid)))

  const refresh = useCallback(async () => {
    if (uid === 'guest') return null
    const { data, error } = await supabase.rpc('my_pro')
    if (error) console.warn('[Pro] Could not check:', error.message)
    // Offline: what was true last time, though Pro may have run out since
    else storage.set('pro', data, uid)
    const next = status(error ? storage.get('pro', uid) : data)
    setPro(old => JSON.stringify(old) === JSON.stringify(next) ? old : next)
    return next
  }, [uid])

  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') refresh() }
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
    }
  }, [refresh])

  return { ...pro, refresh }
}
