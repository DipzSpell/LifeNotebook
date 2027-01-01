/**
 * useWidget.js — keeps the Android home screen widgets up to date and brings in
 * the taps made on them while the app was closed. Used once, by AppProvider.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { tapActions, widgetSnapshot } from '../lib/widget'

export const hasWidget = Capacitor.getPlatform() === 'android'
const TodayWidget = registerPlugin('TodayWidget')

export const WIDGETS = [
  ['today', 'Today'], ['tasks', 'Tasks'], ['water', 'Water'], ['streak', 'Streaks'], ['week', 'This week'], ['habits', 'Habits'], ['gym', 'Gym'], ['countdown', 'Countdown'], ['focus', 'Focus timer'], ['study', 'Study'], ['goal', 'Study goal'], ['subjects', 'Study by subject'], ['studymonth', 'Study month'], ['mistakes', 'Mistakes'],
  ['life', 'Life calendar'], ['year', 'Year calendar'], ['deadline', 'Goal calendar'],
]

export const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]

/** Ask Android to place a widget. Resolves to false if the launcher can't. */
export const addWidgetToHome = async (widget, size = 'medium') => (await TodayWidget.pin({ widget, size })).supported

/**
 * The calendar on the lock screen, as { kind, supported }: 'life', 'year', 'goal' or '' for none.
 * With `kind` it is changed first; `kind` stays '' if the phone refuses.
 */
export const lockWallpaper = (kind) => TodayWidget.wallpaper(kind === undefined ? {} : { kind })

/** Taps made on the widgets of this account that the app hasn't confirmed yet, oldest first. */
export const waitingTaps = async (uid) => (await TodayWidget.pending()).taps.filter(t => t.uid === uid)

/** `pressed`: ids of the taps that hooks/useStudyTimer.js has worked into `timer` */
export function useWidget({ state, study, timer: studyTimer, pressed, uid, locked, stateRef, dispatch, recalcPoints, whenFresh }) {
  const { initialized, habits, dailyLogs, fitnessLogs, todos, countdowns, mistakes, settings, profile, sheet, plan } = state
  const active = hasWidget && initialized && uid !== 'guest'

  // Taps already in the app state, to be dropped from the phone's queue
  const appliedRef = useRef(new Set())
  const busyRef = useRef(false)
  const [resumed, setResumed] = useState(0)

  const applyTaps = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    try {
      const waiting = async () => (await waitingTaps(uid)).filter(t => t.kind !== 'study' && !appliedRef.current.has(t.id))
      if (!(await waiting()).length) return
      // Like watch data, taps must land on the latest copy. Offline they stay queued.
      if (!(await whenFresh())) return
      const taps = await waiting()
      const actions = tapActions(stateRef.current, taps)
      taps.forEach(t => appliedRef.current.add(t.id))
      actions.forEach(dispatch)
      const dates = new Set(taps.map(t => t.date))
      setTimeout(() => dates.forEach(date => recalcPoints(date)), 100)
      setResumed(n => n + 1) // sends the ids back even when nothing changed
    } finally {
      busyRef.current = false
    }
  }, [uid, stateRef, dispatch, recalcPoints, whenFresh])

  useEffect(() => {
    if (!active) return
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      setResumed(n => n + 1)
      applyTaps().catch(err => console.warn('[Widget] Taps not applied:', err))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [active, applyTaps])

  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => {
      const applied = [...appliedRef.current]
      const snapshot = widgetSnapshot({ habits, dailyLogs, fitnessLogs, todos, countdowns, mistakes, settings, profile, sheet, plan, study, timer: studyTimer }, uid)
      // Without Pro: only the free widgets, and no sheet sync while the app is closed
      TodayWidget.update({ snapshot: locked ? { ...snapshot, locked, sheet: null } : snapshot, applied: [...applied, ...pressed] })
        .then(() => applied.forEach(id => appliedRef.current.delete(id)))
        .catch(err => console.warn('[Widget] Not updated:', err))
    }, 150)
    return () => clearTimeout(timer)
  }, [active, uid, locked, habits, dailyLogs, fitnessLogs, todos, countdowns, mistakes, settings, profile, sheet, plan, study, studyTimer, pressed, resumed])

  // Signed out: nobody else should see these habits on the home screen
  useEffect(() => {
    if (!active) return
    return () => { TodayWidget.clear().catch(() => {}) }
  }, [active, uid])
}
