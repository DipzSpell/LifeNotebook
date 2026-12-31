/**
 * useAutoSync.js — runs a sync when the app opens or comes back, a few seconds
 * after an edit, and every few minutes while open.
 */
import { useEffect } from 'react'

const OPEN_GAP = 60_000
const EVERY = 5 * 60_000
const AFTER_EDIT = 5_000

/**
 * @param hasChanges is there anything the other side hasn't been told? Asked
 *   again when it changes, so memoise it on the data it looks at.
 * @param busyRef, lastTryRef kept by sync itself
 */
export function useAutoSync({ connected, sync, busyRef, lastTryRef, hasChanges, name }) {
  useEffect(() => {
    if (!connected) return
    const auto = (gap) => {
      if (document.visibilityState !== 'visible' || Date.now() - lastTryRef.current < gap) return
      sync().catch(err => console.warn(`[${name}] Sync failed:`, err.message))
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
  }, [connected, sync, lastTryRef, name])

  useEffect(() => {
    if (!connected) return
    let timer
    const send = () => {
      if (busyRef.current) timer = setTimeout(send, AFTER_EDIT) // after the one that is running
      else if (hasChanges()) sync().catch(err => console.warn(`[${name}] Sync failed:`, err.message))
    }
    timer = setTimeout(send, AFTER_EDIT)
    return () => clearTimeout(timer)
  }, [connected, sync, busyRef, hasChanges, name])
}
