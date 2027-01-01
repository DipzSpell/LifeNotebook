/**
 * useAutoSync.js — runs a sync when the app opens or comes back, a few seconds
 * after an edit, and again and again while open.
 */
import { useEffect } from 'react'


/**
 * @param hasChanges is there anything the other side hasn't been told? Asked
 *   again when it changes, so memoise it on the data it looks at.
 * @param busyRef, lastTryRef kept by sync itself
 * @param every, openGap, afterEdit in milliseconds; openGap is how old a sync may be when the app comes back
 */
export function useAutoSync({ connected, sync, busyRef, lastTryRef, hasChanges, name, every = 5 * 60_000, openGap = 60_000, afterEdit = 5_000 }) {
  useEffect(() => {
    if (!connected) return
    const auto = (gap) => {
      if (document.visibilityState !== 'visible' || Date.now() - lastTryRef.current < gap) return
      sync().catch(err => console.warn(`[${name}] Sync failed:`, err.message))
    }
    const back = () => auto(openGap)
    back()
    const timer = setInterval(() => auto(every - 1000), every)
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
    }
  }, [connected, sync, lastTryRef, name, every, openGap])

  useEffect(() => {
    if (!connected) return
    let timer
    const send = () => {
      if (busyRef.current) timer = setTimeout(send, afterEdit) // after the one that is running
      else if (hasChanges()) sync().catch(err => console.warn(`[${name}] Sync failed:`, err.message))
    }
    timer = setTimeout(send, afterEdit)
    return () => clearTimeout(timer)
  }, [connected, sync, busyRef, hasChanges, name, afterEdit])
}
