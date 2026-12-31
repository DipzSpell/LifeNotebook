/**
 * useStudyTimer.js — the study timer of this device. Used once, by AppProvider.
 *
 * It goes by the clock, so it is right after the phone was locked or the app
 * closed. Finished sessions wait on the device until they can be added to the
 * latest copy of the account; `study` has them already.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { storage } from '../lib/storage'
import { isNative, requestPermission, showNow } from '../lib/notifications'
import { playLevelUpSound } from '../lib/sounds'
import { hasWidget, waitingTaps } from './useWidget'
import { endsAt, newTimer, paused, pressTimer, resumed, sessionActions, sessionOf, studyReminder, timeLeft, withSessions } from '../lib/study'

const TIMER = 'studyTimer'
const WAITING = 'studyWaiting'
const PRESSED = 'studyPressed' // ids of the widget taps the timer already has
const RETRY_MS = 30_000

export function useStudyTimer({ state, uid, stateRef, dispatch, recalcPoints, whenFresh }) {
  const active = state.initialized && uid !== 'guest'
  const [device, setDevice] = useState({ timer: null, waiting: [], pressed: [], over: null })
  const { timer, waiting, pressed, over } = device
  const busyRef = useRef(false)

  // The device's storage is what counts: another tab may have changed it
  const read = useCallback(() => ({ timer: storage.get(TIMER, uid), waiting: storage.get(WAITING, uid) || [], pressed: storage.get(PRESSED, uid) || [] }), [uid])
  const save = useCallback((next, ended = null) => {
    if ('timer' in next) storage.set(TIMER, next.timer, uid)
    if ('waiting' in next) storage.set(WAITING, next.waiting, uid)
    setDevice({ ...read(), over: ended })
  }, [uid, read])

  // Start, break and stop on the home screen come first: they happened before the app was opened
  const press = useCallback(async () => {
    if (!hasWidget) return
    const taps = (await waitingTaps(uid)).filter(t => t.kind === 'study')
    const { timer: before, waiting: sessions, pressed: known } = read()
    const fresh = taps.filter(t => !known.includes(t.id))
    if (!fresh.length) return
    const after = pressTimer(before, fresh)
    storage.set(PRESSED, [...known, ...fresh.map(t => t.id)].slice(-100), uid)
    save({ timer: after.timer, waiting: [...sessions, ...after.sessions] })
  }, [uid, read, save])

  const addWaiting = useCallback(async () => {
    if (busyRef.current || !read().waiting.length) return
    busyRef.current = true
    try {
      // Like watch data: never on top of an old copy
      if (!(await whenFresh())) return
      const sessions = read().waiting
      if (!sessions.length) return
      sessionActions(stateRef.current, sessions).forEach(dispatch)
      const added = new Set(sessions.map(s => s.id))
      storage.set(WAITING, read().waiting.filter(s => !added.has(s.id)), uid)
      setDevice(d => ({ ...d, ...read() }))
      setTimeout(() => new Set(sessions.map(s => s.day)).forEach(day => recalcPoints(day)), 100)
    } finally {
      busyRef.current = false
    }
  }, [uid, read, stateRef, dispatch, recalcPoints, whenFresh])

  /** Ends the timer; `ended` is told to the page when the time ran out. */
  const end = useCallback((ended = null) => {
    const { timer: running, waiting: before } = read()
    if (!running) return setDevice(d => ({ ...d, timer: null }))
    const session = sessionOf(running)
    save({ timer: null, ...(session && { waiting: [...before, session] }) }, ended)
    return session
  }, [read, save])

  useEffect(() => {
    if (!active) return
    const refresh = () => setDevice(d => ({ ...d, ...read() }))
    const seen = () => {
      if (document.visibilityState === 'visible') press().catch(err => console.warn('[Study] Widget not read:', err))
    }
    refresh()
    seen()
    window.addEventListener('storage', refresh)
    document.addEventListener('visibilitychange', seen)
    return () => {
      window.removeEventListener('storage', refresh)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [active, read, press])

  // Time is up. In the Android app the phone tells it while the app is out of sight,
  // and the timer stays until the app is seen, so that the notification isn't taken back.
  useEffect(() => {
    if (!active || !timer || timer.from === null) return
    const check = async () => {
      if (timeLeft(timer) > 0) return
      const seen = document.visibilityState === 'visible'
      if (isNative && !seen) return
      await press().catch(() => {}) // it may have been stopped earlier, on the widget
      const now = read().timer
      if (now?.id !== timer.id || now.from === null || timeLeft(now) > 0) return
      const { study, settings } = stateRef.current
      const late = Date.now() - endsAt(now) > 60_000
      const reminder = studyReminder(now, study)
      if (!isNative && reminder && !late) showNow(reminder).catch(err => console.warn('[Study] Could not show:', err))
      if (seen && !late && settings?.soundEffectsEnabled !== false) playLevelUpSound()
      end(now)
    }
    const alarm = setTimeout(check, timeLeft(timer) + 50)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(alarm)
      document.removeEventListener('visibilitychange', check)
    }
  }, [active, timer, read, press, end, stateRef])

  useEffect(() => {
    if (!active || !waiting.length) return
    const run = () => addWaiting().catch(err => console.warn('[Study] Not added yet:', err))
    run()
    const retry = setInterval(run, RETRY_MS)
    window.addEventListener('online', run)
    return () => {
      clearInterval(retry)
      window.removeEventListener('online', run)
    }
  }, [active, waiting, addWaiting])

  const start = useCallback((kind, subject) => {
    const { study } = stateRef.current
    const { timer: running, waiting: before } = read()
    const session = running && sessionOf(running) // a break in the middle of a session
    save({ timer: newTimer(kind, subject, kind === 'focus' ? study.focus : study.rest), ...(session && { waiting: [...before, session] }) })
    if (study.alert) requestPermission().then(() => save({})).catch(() => {}) // save: plans the notification once allowed
  }, [read, save, stateRef])

  const pause = useCallback(() => {
    const now = read().timer
    if (now && timeLeft(now) > 0) save({ timer: paused(now) })
  }, [read, save])
  const resume = useCallback(() => {
    const now = read().timer
    if (now?.from === null) save({ timer: resumed(now) })
  }, [read, save])

  /** Studied without the timer. */
  const add = useCallback((session) => save({ waiting: [...read().waiting, session] }), [read, save])
  const remove = useCallback((day, id) => {
    save({ waiting: read().waiting.filter(s => s.id !== id) })
    dispatch({ type: 'DELETE_STUDY', payload: { day, id } })
  }, [read, save, dispatch])
  const forget = useCallback(() => save({ timer: null, waiting: [] }), [save])

  const study = useMemo(() => (waiting.length ? withSessions(state.study, waiting) : state.study), [state.study, waiting])
  return useMemo(
    () => ({ study, timer: active ? timer : null, pressed, over, start, pause, resume, stop: () => end(), add, remove, forget }),
    [study, active, timer, pressed, over, start, pause, resume, end, add, remove, forget],
  )
}
