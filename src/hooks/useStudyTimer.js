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
import { endsAt, newTimer, paused, resumed, sessionActions, sessionOf, studyReminder, timeLeft, withSessions } from '../lib/study'

const TIMER = 'studyTimer'
const WAITING = 'studyWaiting'
const RETRY_MS = 30_000

export function useStudyTimer({ state, uid, stateRef, dispatch, recalcPoints, whenFresh }) {
  const active = state.initialized && uid !== 'guest'
  const [device, setDevice] = useState({ timer: null, waiting: [], over: null })
  const { timer, waiting, over } = device
  const busyRef = useRef(false)

  // The device's storage is what counts: another tab may have changed it
  const read = useCallback(() => ({ timer: storage.get(TIMER, uid), waiting: storage.get(WAITING, uid) || [] }), [uid])
  const save = useCallback((next, ended = null) => {
    if ('timer' in next) storage.set(TIMER, next.timer, uid)
    if ('waiting' in next) storage.set(WAITING, next.waiting, uid)
    setDevice({ ...read(), over: ended })
  }, [uid, read])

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
    refresh()
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [active, read])

  // Time is up. In the Android app the phone tells it while the app is out of sight,
  // and the timer stays until the app is seen, so that the notification isn't taken back.
  useEffect(() => {
    if (!active || !timer || timer.from === null) return
    const check = () => {
      const now = read().timer
      if (now?.id !== timer.id || now.from === null || timeLeft(now) > 0) return
      const seen = document.visibilityState === 'visible'
      if (isNative && !seen) return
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
  }, [active, timer, read, end, stateRef])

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
    save({ timer: newTimer(kind, subject, kind === 'focus' ? study.focus : study.rest) })
    if (study.alert) requestPermission().then(() => save({})).catch(() => {}) // save: plans the notification once allowed
  }, [save, stateRef])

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
    () => ({ study, timer: active ? timer : null, over, start, pause, resume, stop: () => end(), add, remove, forget }),
    [study, active, timer, over, start, pause, resume, end, add, remove, forget],
  )
}
