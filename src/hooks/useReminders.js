/**
 * useReminders.js — keeps reminders running while the app is open, and keeps
 * the phone's own schedule up to date (Android app). Used once, by AppProvider.
 */
import { useEffect, useRef, useState } from 'react'
import { storage } from '../lib/storage'
import { buildReminders, dueReminders } from '../lib/reminders'
import { studyReminder } from '../lib/study'
import { isNative, listenForTaps, showNow, syncScheduled } from '../lib/notifications'

const CHECK_MS = 20_000

export function useReminders(state, uid, addNotification, studyTimer) {
  const { initialized, settings, todos, habits, dailyLogs, weekGoals, study } = state
  const active = initialized && uid !== 'guest'
  const latest = useRef(state)
  useEffect(() => { latest.current = state }, [state])

  // Bumped on returning to the app, which moves the scheduled window forward
  const [resumed, setResumed] = useState(0)

  useEffect(() => listenForTaps(), [])

  // Phone schedule: refresh after every change that affects a reminder
  useEffect(() => {
    if (!active || !isNative) return
    const timer = setTimeout(() => {
      // First, as only so many are handed over
      const timeUp = studyReminder(studyTimer, study)
      syncScheduled([...(timeUp ? [timeUp] : []), ...buildReminders({ settings, todos, habits, dailyLogs, weekGoals })])
    }, 300)
    return () => clearTimeout(timer)
  }, [active, settings, todos, habits, dailyLogs, weekGoals, studyTimer, study, resumed])

  // Signed out: the next person on this phone shouldn't get these reminders
  useEffect(() => {
    if (!active) return
    return () => { syncScheduled([]) }
  }, [active])

  useEffect(() => {
    if (!active) return

    const check = () => {
      const now = Date.now()
      const since = storage.get('remindersCheckedAt', uid) ?? now
      // Saved before showing anything, so a second open tab doesn't repeat them
      storage.set('remindersCheckedAt', now, uid)
      for (const r of dueReminders(buildReminders(latest.current), since, now)) {
        addNotification({ title: r.title, description: r.body, type: r.kind === 'streak' ? 'streak' : 'system', local: true })
        // In the Android app the phone has already shown it
        if (!isNative) showNow(r).catch(err => console.warn('[Reminders] Could not show:', err))
      }
    }
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      check()
      setResumed(n => n + 1)
    }

    check()
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, uid, addNotification])
}
