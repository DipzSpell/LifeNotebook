/** useWatch.js — the watch on Bluetooth: connects by itself, and brings its days into the app. */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { applyWatchDays } from '../lib/applyWatchDays'
import { askWatch, closeWatch, daysSent, getWatch, isWatchOn, isWatchSupported, openWatch, syncWatch, tellWatch, watchWatch } from '../lib/watchLink'
import { forApp } from '../lib/watchRecords'

const SYNC_GAP = 15 * 60_000

export const useWatch = () => useSyncExternalStore(watchWatch, getWatch)

const ageFrom = (dob) => {
  const years = dob ? Math.floor((Date.now() - new Date(dob)) / (365.25 * 86_400_000)) : 0
  return years > 4 && years < 110 ? years : 0
}

/** The step goal from the app's settings; the watch's other goals stay. */
async function tellGoals({ stepGoal }) {
  const before = await askWatch('goals')
  const steps = { on: 1, goal: Number(stepGoal) || 8000 }
  if (before.steps.goal !== steps.goal) await tellWatch('goals', { ...before, steps })
}

/** The watch works out calories and distance from these. What the app doesn't know stays as it is. */
async function tellAboutUser({ dob, height, weight }) {
  const wanted = Object.fromEntries(Object.entries({ age: ageFrom(dob), height: Math.round(Number(height)), weight: Math.round(Number(weight) * 1000) }).filter(([, v]) => v > 0))
  if (!Object.keys(wanted).length) return
  const before = await askWatch('user')
  if (Object.entries(wanted).some(([k, v]) => before[k] !== v)) await tellWatch('user', { ...before, ...wanted })
}

/** Used once, by AppProvider. */
export function useWatchDays({ uid, locked, initialized, stateRef, dispatch, recalcPoints, whenFresh }) {
  const busy = useRef(false)

  useEffect(() => {
    if (!isWatchSupported || locked || !initialized || !uid || uid === 'guest') return
    let told = false
    const send = async () => {
      const { records, syncing } = getWatch()
      const which = records.unsent
      if (busy.current || syncing || !which.length) return
      busy.current = true
      try {
        const { fresh, warning } = await applyWatchDays({ days: forApp(records, which), source: 'bluetooth', uid, stateRef, dispatch, recalcPoints, whenFresh })
        // Only what was saved everywhere and hasn't changed in the meantime; the rest goes again next time
        if (fresh && !warning) daysSent(which.filter(day => getWatch().records.days[day] === records.days[day]))
      } catch (err) {
        console.warn('[Watch] Adding the days failed:', err)
      } finally { busy.current = false }
    }
    let syncing = false
    const stop = watchWatch(() => {
      const now = getWatch()
      if (!isWatchOn(now)) told = false
      // Once after each sync, not for every number in between
      if (syncing && !now.syncing) {
        send()
        if (!told) {
          told = true
          const settings = stateRef.current.settings || {}
          tellAboutUser(settings).catch(() => {}).then(() => tellGoals(settings)).catch(() => {})
        }
      }
      syncing = now.syncing
    })
    openWatch(uid).then(send).catch(err => console.warn('[Watch] Opening failed:', err))
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') syncWatch().then(send).catch(() => {})
    }, SYNC_GAP)
    return () => {
      stop()
      clearInterval(timer)
      closeWatch()
    }
  }, [uid, locked, initialized, stateRef, dispatch, recalcPoints, whenFresh])
}
