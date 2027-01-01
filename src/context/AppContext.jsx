import { createContext, useContext, useReducer, useEffect, useCallback, useRef, useState } from 'react'
import { storage, todayKey } from '../lib/storage'
import { isBlank, startingHabits } from '../lib/firstDay'
import { calculateDayPoints, sumPoints } from '../lib/points'
import { useAuth } from './AuthContext'
import { deleteRecords } from '../lib/account'
import { supabase } from '../lib/supabase'
import { playClickSound } from '../lib/sounds'
import { updateTodos } from '../lib/recurring'
import { chooseState } from '../lib/syncPolicy'
import { useTheme } from './ThemeContext'
import { useReminders } from '../hooks/useReminders'
import { useBandSaving } from '../hooks/useBand'
import { useWatchDays } from '../hooks/useWatch'
import { useWatchSync } from '../hooks/useWatchSync'
import { useWidget } from '../hooks/useWidget'
import { useSheetSync } from '../hooks/useSheetSync'
import { useGoogleTasks } from '../hooks/useGoogleTasks'
import { usePro } from '../hooks/usePro'
import { applySheet, markSent } from '../lib/sheetSync'
import { applyTasks, markChanged, setList } from '../lib/googleTasks'
import { applyImport, setWorkout } from '../lib/excelPlan'
import { NEW_STUDY, withSessions, withoutSession } from '../lib/study'
import { withCounts, withMistake, withNote, withoutMistake } from '../lib/mistakes'
import { useStudyTimer } from '../hooks/useStudyTimer'

const AppContext = createContext(null)

// ── Default state ──────────────────────────────────────────────────────────
const getDefaultState = () => ({
  // Daily logs: { [dateKey]: { ... } }
  dailyLogs: {},
  // Habits: { [id]: { id, name, type, icon, category, createdAt, schedule?, entries: { [dateKey]: { status } } } } — see lib/habits.js
  habits: {},
  // Todos: [{ id, title, desc, dueDate, priority, category, status, recurring, completedDate }]
  todos: [],
  // Fitness logs: { [dateKey]: { workoutType, distance, duration, calories, waterGlasses, weight } }
  fitnessLogs: {},
  // Points history: { [dateKey]: number }
  pointsHistory: {},
  // Weekly review: { [monday dateKey]: { text, result } } — see lib/weeklyReview.js
  weekGoals: {},
  // The connected habit sheet, or null — see lib/sheetSync.js
  sheet: null,
  // The connected Google Tasks, or null — see lib/googleTasks.js
  gtasks: null,
  // Gym plan from an uploaded Excel file: { gymWeek, gymDays } | null — see lib/excelPlan.js
  plan: null,
  // Earned badges: string[]
  earnedBadges: [],
  // Love tracker: { entries: [...], specialDates: [...], pin: { salt, iterations, hash } | null }
  loveTracker: { entries: [], specialDates: [], pin: null },
  // Settings
  settings: {
    wakeGoal: '06:00',
    sleepGoal: '23:00',
    waterGoal: 8,
    stepGoal: 8000,
    darkMode: true,
    theme: 'light',
    look: 2,
    notificationsEnabled: false,
    sleepTrackerEnabled: true,
    loveTrackerEnabled: true,
    fitnessTrackerEnabled: true,
    soundEffectsEnabled: true,
    // Workout types: first 4 are cardio, the rest are strength/gym.
    // Persisted via UPDATE_SETTINGS — user can add/remove via Settings.
    workoutTypes: [
      'Cardio', 'Running', 'Swimming', 'Cycling',
      'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core',
      'Full Body', 'HIIT', 'Yoga', 'Push', 'Pull', 'Mix',
    ],
  },
  profile: {
    displayName: '',
    dob: null,
    height: null,
    weight: null,
    onboarding_completed: false,
    bonusPoints: 0,
  },
  // In-app notification history — each: { id, title, description, time, type, read }
  notifications: [],
  // Days left until a date; see lib/countdowns.js
  countdowns: [],
  // What was studied, and how; see lib/study.js
  study: NEW_STUDY,
  // Days with a mistake: { [dateKey]: [{ id, note }] }; see lib/mistakes.js
  mistakes: {},
  // The guide for a new account; see lib/firstDay.js
  guide: null,
  // Stamped on every real edit — lets sync tell unsaved local work from old copies
  updatedAt: null,
  initialized: false,
})

// ── Reducer ────────────────────────────────────────────────────────────────
function appReducer(state, action) {
  const next = reduce(state, action)
  // INIT only loads data; everything else is an edit that still needs syncing.
  // Reminders aren't edits either: a forgotten open tab showing one must not
  // upload its old copy over changes made on another device.
  if (next === state || action.type === 'INIT' || action.payload?.local) return next
  return { ...next, updatedAt: new Date().toISOString() }
}

function reduce(state, action) {
  switch (action.type) {
    case 'INIT': {
      // Merge nested objects over the defaults so accounts saved before a
      // setting existed still get its default value.
      const base = getDefaultState()
      const p = action.payload
      const settings = { ...base.settings, ...p.settings }
      // The redesign arrives once for everyone, whatever theme was saved
      // before it. `look` is then stored with the next edit, so a theme picked
      // afterwards stays.
      if (p.settings && p.settings.look !== base.settings.look) {
        settings.look = base.settings.look
        settings.theme = base.settings.theme
      }
      return {
        ...base,
        ...p,
        settings,
        profile: { ...base.profile, ...p.profile },
        study: { ...base.study, ...p.study },
        loveTracker: { ...base.loveTracker, ...p.loveTracker },
        updatedAt: p.updatedAt ?? null,
        initialized: true,
      }
    }

    // Daily log
    case 'SAVE_DAILY_LOG': {
      const { date, log } = action.payload
      // Steps/water also live on the fitness log; keep both copies equal so
      // an older fitness entry can't override what was just logged.
      const fitness = state.fitnessLogs[date]
      const shared = {}
      if (log.steps !== undefined) shared.steps = log.steps
      if (log.waterGlasses !== undefined) shared.waterGlasses = log.waterGlasses
      return {
        ...state,
        dailyLogs: { ...state.dailyLogs, [date]: { ...state.dailyLogs[date], ...log, date } },
        fitnessLogs: fitness
          ? { ...state.fitnessLogs, [date]: { ...fitness, ...shared } }
          : state.fitnessLogs,
      }
    }

    // Habits
    case 'ADD_HABIT': {
      const h = action.payload
      return { ...state, habits: { ...state.habits, [h.id]: h } }
    }
    case 'UPDATE_HABIT': {
      const { id, updates } = action.payload
      return { ...state, habits: { ...state.habits, [id]: { ...state.habits[id], ...updates } } }
    }
    case 'DELETE_HABIT': {
      const { [action.payload]: _deleted, ...rest } = state.habits
      return { ...state, habits: rest }
    }
    case 'LOG_HABIT': {
      const { habitId, date, status } = action.payload
      const habit = state.habits[habitId]
      if (!habit) return state
      return {
        ...state,
        habits: {
          ...state.habits,
          [habitId]: {
            ...habit,
            entries: { ...habit.entries, [date]: { status, loggedAt: new Date().toISOString() } },
          },
        },
      }
    }

    // Todos
    case 'ADD_TODO':
      return { ...state, todos: [action.payload, ...state.todos] }
    case 'UPDATE_TODO':
      return markChanged(state, { ...state, todos: updateTodos(state.todos, action.payload) })
    case 'DELETE_TODO':
      return markChanged(state, { ...state, todos: state.todos.filter(t => t.id !== action.payload) })

    // Fitness
    case 'SAVE_FITNESS_LOG': {
      const { date, log } = action.payload
      return {
        ...state,
        fitnessLogs: { ...state.fitnessLogs, [date]: { ...state.fitnessLogs[date], ...log } },
      }
    }

    // Points
    case 'UPDATE_POINTS': {
      const { date, pts } = action.payload
      if (state.pointsHistory[date] === pts) return state
      return { ...state, pointsHistory: { ...state.pointsHistory, [date]: pts } }
    }

    // Weekly review
    case 'SET_WEEK_GOAL': {
      const { week, updates } = action.payload
      return { ...state, weekGoals: { ...state.weekGoals, [week]: { ...state.weekGoals[week], ...updates } } }
    }

    // Uploaded Excel file
    case 'IMPORT_PLAN':
      return applyImport(state, action.payload)
    case 'SET_WORKOUT':
      return setWorkout(state, action.payload)

    // Habit sheet
    case 'CONNECT_SHEET':
      return { ...state, sheet: { links: {}, cells: {}, study: null, ...action.payload } }
    case 'APPLY_SHEET':
      return markChanged(state, applySheet(state, action.payload))
    case 'SHEET_SENT':
      return markSent(state, action.payload)
    case 'UNLINK_SHEET_HABIT': {
      const links = { ...state.sheet?.links }
      delete links[action.payload]
      return state.sheet ? { ...state, sheet: { ...state.sheet, links } } : state
    }
    case 'DISCONNECT_SHEET':
      return { ...state, sheet: null }

    // Google Tasks
    case 'CONNECT_GTASKS':
      return { ...state, gtasks: action.payload }
    case 'APPLY_GTASKS':
      return applyTasks(state, action.payload)
    case 'SET_GTASKS_LIST':
      return state.gtasks ? setList(state, action.payload) : state
    case 'SET_GTASKS_SEND':
      return state.gtasks ? { ...state, gtasks: { ...state.gtasks, send: action.payload } } : state
    case 'DISCONNECT_GTASKS':
      return { ...state, gtasks: null }

    // Countdowns
    case 'SAVE_COUNTDOWN': {
      const saved = action.payload
      const others = state.countdowns.filter(c => c.id !== saved.id).map(c => (saved.first && c.first ? { ...c, first: false } : c))
      return { ...state, countdowns: [...others, saved] }
    }
    case 'DELETE_COUNTDOWN':
      return { ...state, countdowns: state.countdowns.filter(c => c.id !== action.payload) }

    // Study
    case 'SET_STUDY':
      return { ...state, study: { ...state.study, ...action.payload } }
    case 'ADD_STUDY':
      return { ...state, study: withSessions(state.study, action.payload) }
    case 'DELETE_STUDY':
      return { ...state, study: withoutSession(state.study, action.payload.day, action.payload.id) }

    // Mistakes
    case 'ADD_MISTAKE':
      return { ...state, mistakes: withMistake(state.mistakes, action.payload) }
    case 'NOTE_MISTAKE':
      return { ...state, mistakes: withNote(state.mistakes, action.payload) }
    case 'DELETE_MISTAKE':
      return { ...state, mistakes: withoutMistake(state.mistakes, action.payload) }
    case 'FILL_MISTAKES':
      return { ...state, mistakes: withCounts(state.mistakes, action.payload) }

    // First-day guide
    case 'SET_GUIDE':
      return { ...state, guide: action.payload }

    // Badges
    case 'SET_BADGES':
      return { ...state, earnedBadges: action.payload }

    // Love tracker
    case 'SET_LOVE_PIN':
      return { ...state, loveTracker: { ...state.loveTracker, pin: action.payload } }

    case 'ADD_LOVE_ENTRY':
      return {
        ...state,
        loveTracker: {
          ...state.loveTracker,
          entries: [action.payload, ...state.loveTracker.entries],
        },
      }
    case 'DELETE_LOVE_ENTRY':
      return {
        ...state,
        loveTracker: {
          ...state.loveTracker,
          entries: state.loveTracker.entries.filter(e => e.id !== action.payload),
        },
      }
    case 'ADD_SPECIAL_DATE':
      return {
        ...state,
        loveTracker: {
          ...state.loveTracker,
          specialDates: [action.payload, ...state.loveTracker.specialDates],
        },
      }
    case 'DELETE_SPECIAL_DATE':
      return {
        ...state,
        loveTracker: {
          ...state.loveTracker,
          specialDates: state.loveTracker.specialDates.filter(d => d.id !== action.payload),
        },
      }

    // Settings
    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.payload } }

    case 'ADD_BONUS_POINTS':
      return {
        ...state,
        profile: {
          ...state.profile,
          bonusPoints: (state.profile?.bonusPoints || 0) + action.payload,
        },
      }

    case 'COMPLETE_PROFILE': {
      const { displayName, dob, height, weight } = action.payload
      return {
        ...state,
        profile: {
          ...state.profile,
          displayName,
          dob,
          height,
          weight,
          onboarding_completed: true,
        },
      }
    }

    case 'UPDATE_PROFILE':
      return { ...state, profile: { ...state.profile, ...action.payload } }

    // ── Notifications ────────────────────────────────────────────────────
    case 'ADD_NOTIFICATION':
      // Prepend new notification; cap list at 50 to avoid bloating stored state
      return {
        ...state,
        notifications: [action.payload, ...state.notifications].slice(0, 50),
      }

    case 'MARK_ALL_NOTIFICATIONS_READ':
      return {
        ...state,
        notifications: state.notifications.map(n => ({ ...n, read: true })),
      }

    // From a backup file. What belongs to this account only stays: the PIN,
    // the sheet and Google Tasks. What was known of the old tasks says nothing about these
    case 'RESTORE':
      return reduce(state, {
        type: 'INIT',
        payload: { ...action.payload, sheet: state.sheet, gtasks: state.gtasks && { ...state.gtasks, day: null, known: {} }, loveTracker: { ...action.payload.loveTracker, pin: state.loveTracker.pin } },
      })

    case 'RESET_STATE': {
      return {
        ...getDefaultState(),
        habits: startingHabits(),
        settings: {
          ...state.settings,
        },
        initialized: true,
      }
    }

    default:
      return state
  }
}

// ── Provider ───────────────────────────────────────────────────────────────
export function AppProvider({ children }) {
  const { user, updateProfile } = useAuth()
  const uid = user?.uid || 'guest'
  const [state, dispatch] = useReducer(appReducer, getDefaultState())

  const { setTheme } = useTheme()

  // Always the latest committed state, for callbacks that outlive a render
  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state }, [state])

  // ── Sync bookkeeping ─────────────────────────────────────────────────────
  // Nothing is uploaded until a cloud load has succeeded — otherwise a failed
  // load would replace the user's saved data with a near-empty state.
  const cloudReadyRef = useRef(false)
  const syncMetaRef = useRef(null)
  const [syncedStamp, setSyncedStamp] = useState(undefined) // of the copy that is in the account
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [syncTick, setSyncTick] = useState(0)

  const markSynced = useCallback((base, stamp) => {
    syncMetaRef.current = { base: base ?? null, stamp: stamp ?? null }
    storage.set('syncMeta', syncMetaRef.current, uid)
    setSyncedStamp(stamp ?? null)
  }, [uid])

  // Load from Supabase (or localStorage fallback) on mount / user change / retry
  useEffect(() => {
    if (!uid || uid === 'guest') return

    let active = true
    let retryTimer = null

    async function loadState() {
      try {
        const { data, error } = await supabase
          .from('user_states')
          .select('state, updated_at')
          .eq('user_id', uid)
          .maybeSingle()

        if (!active) return
        if (error) throw error

        const local = storage.get('appState', uid)
        const meta = storage.get('syncMeta', uid)
        const { source, conflict } = chooseState({ local, meta, cloudRow: data })

        if (conflict) {
          // Another device saved after our last sync: keep a copy of the
          // unsynced local edits instead of dropping them silently.
          console.warn('[Sync] Cloud data is newer; local copy kept in appState_conflict')
          storage.set('appState_conflict', local, uid)
        }

        cloudReadyRef.current = true
        if (source === 'cloud') {
          markSynced(data.updated_at, data.state.updatedAt)
          dispatch({ type: 'INIT', payload: data.state })
        } else {
          // Uploaded by the save effect below, because its stamp isn't synced yet
          syncMetaRef.current = meta
          const payload = source === 'local' && !isBlank(local) ? local : { habits: startingHabits(), guide: { step: 'habits' } }
          dispatch({
            type: 'INIT',
            payload: { ...payload, updatedAt: payload.updatedAt || new Date().toISOString() },
          })
        }
      } catch (err) {
        if (!active) return
        console.warn('Falling back to local storage due to error:', err)
        if (!stateRef.current.initialized) {
          dispatch({ type: 'INIT', payload: storage.get('appState', uid) || {} })
        }
        retryTimer = setTimeout(() => setLoadAttempt(n => n + 1), 30_000)
      }
    }

    loadState()

    return () => {
      active = false
      clearTimeout(retryTimer)
    }
  }, [uid, loadAttempt, markSynced])

  // True when this copy is saved and still the newest one. If another device has
  // saved since, loads that version and returns false (ask again afterwards).
  const ensureFresh = useCallback(async () => {
    const meta = syncMetaRef.current
    if (!cloudReadyRef.current || (stateRef.current.updatedAt ?? null) !== (meta?.stamp ?? null)) return false
    const { data, error } = await supabase
      .from('user_states').select('updated_at').eq('user_id', uid).maybeSingle()
    if (error) return false
    if (!data || data.updated_at === meta?.base) return true
    setLoadAttempt(n => n + 1)
    return false
  }, [uid])

  // For edits nobody makes on screen (watch data, widget taps): waits a little
  // for the latest copy. False when the account can't be reached.
  const whenFresh = useCallback(async () => {
    for (let i = 0; i < 6; i++) {
      if (i) await new Promise(resolve => setTimeout(resolve, 1500))
      if (await ensureFresh()) return true
    }
    return false
  }, [ensureFresh])

  // Back online: finish the load that failed, or push edits made meanwhile
  useEffect(() => {
    const handleOnline = () => {
      if (cloudReadyRef.current) setSyncTick(n => n + 1)
      else setLoadAttempt(n => n + 1)
    }
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [])

  // Save locally at once, then sync to Supabase with a debounce
  useEffect(() => {
    if (!uid || uid === 'guest' || !state.initialized) return

    storage.set('appState', state, uid)

    const stamp = state.updatedAt ?? null
    if (!cloudReadyRef.current || stamp === syncMetaRef.current?.stamp) return

    let retry
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase
          .from('user_states')
          .upsert({ user_id: uid, state, updated_at: new Date().toISOString() })
          .select('updated_at')
          .single()
        if (error) throw error
        markSynced(data.updated_at, stamp)
      } catch (err) {
        console.error('Failed to sync to Supabase:', err)
        retry = setTimeout(() => setSyncTick(n => n + 1), 30_000)
      }
    }, 1500)

    return () => { clearTimeout(timer); clearTimeout(retry) }
  }, [state, uid, syncTick, markSynced])

  // Recalculate a day's points, today's by default. Reads the ref, not the
  // closure: callers run this from a setTimeout right after a dispatch and
  // need the updated state.
  const recalcPoints = useCallback((date = todayKey()) => {
    const { dailyLogs, fitnessLogs, habits, todos, settings } = stateRef.current
    const earned = calculateDayPoints(
      dailyLogs[date] || { date }, habits, todos, fitnessLogs[date] || {},
      { waterGoal: settings?.waterGoal },
    )
    dispatch({ type: 'UPDATE_POINTS', payload: { date, pts: sumPoints(earned) } })
  }, [])

  const studyTimer = useStudyTimer({ state, uid, stateRef, dispatch, recalcPoints, whenFresh })
  const { timer, forget: forgetStudy } = studyTimer

  // Computed values
  const totalPoints = Object.values(state.pointsHistory).reduce((s, p) => s + (p || 0), 0) + (state.profile?.bonusPoints || 0)

  const todayPoints = state.pointsHistory[todayKey()] || 0

  const getTodayLog = useCallback(() => state.dailyLogs[todayKey()] || null, [state.dailyLogs])

  const getTodayFitness = useCallback(() => state.fitnessLogs[todayKey()] || {}, [state.fitnessLogs])

  const getUpcomingTodos = useCallback((days = 7) => {
    const now = new Date()
    const end = new Date()
    end.setDate(end.getDate() + days)
    return state.todos
      .filter(t => {
        if (t.status === 'done') return false
        if (!t.dueDate) return false
        const due = new Date(t.dueDate)
        return due >= now && due <= end
      })
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
  }, [state.todos])

  // Safe global sound effects listener
  useEffect(() => {
    const handleGlobalClick = (e) => {
      try {
        const target = e.target.closest('button, a, [role="button"]')
        if (target && state.settings?.soundEffectsEnabled !== false) {
          playClickSound()
        }
      } catch (err) {
        console.debug('Failed to play click sound safely:', err)
      }
    }
    document.addEventListener('click', handleGlobalClick, { capture: true })
    return () => document.removeEventListener('click', handleGlobalClick, { capture: true })
  }, [state.settings?.soundEffectsEnabled])
 
  // Hand the saved theme to ThemeProvider, which also resolves 'system'
  useEffect(() => {
    if (state.initialized) setTheme(state.settings?.theme || 'light')
  }, [state.initialized, state.settings?.theme, setTheme])

  // Explicit Supabase and local data reset
  const resetAppState = async () => {
    if (!uid || uid === 'guest') return
    
    await deleteRecords(uid)
    forgetStudy()

    // Reset local react-driven application state
    dispatch({ type: 'RESET_STATE' })
  }

  // ── Notification helpers ──
  const _fireSystemNotif = useCallback((title, body) => {
    if (!('Notification' in window)) return
    if (Notification.permission !== 'granted') return
    if (state.settings?.notificationsEnabled === false) return
    try { new Notification(title, { body, icon: '/icons/icon-192.png' }) } catch { /* OS push not supported */ }
  }, [state.settings?.notificationsEnabled])

  const addNotification = useCallback(({ title, description, type = 'system', local = false }) => {
    dispatch({
      type: 'ADD_NOTIFICATION',
      payload: {
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        description,
        time: new Date().toISOString(),
        type,
        read: false,
        ...(local && { local }),
      },
    })
  }, [dispatch])

  const notify = useCallback((title, body, type = 'system') => {
    addNotification({ title, description: body, type })
    _fireSystemNotif(title, body)
  }, [addNotification, _fireSystemNotif])

  useReminders(state, uid, addNotification, timer)
  const pro = usePro(uid)
  useBandSaving({ uid, initialized: state.initialized })
  useWatchDays({ uid, locked: pro.locked, initialized: state.initialized, stateRef, dispatch, recalcPoints, whenFresh })
  const watch = useWatchSync({
    uid, locked: pro.locked, initialized: state.initialized, stateRef, dispatch, recalcPoints, whenFresh,
  })
  useWidget({ state, study: studyTimer.study, timer, pressed: studyTimer.pressed, uid, locked: pro.locked, stateRef, dispatch, recalcPoints, whenFresh })
  const sheetSync = useSheetSync({ state, uid, locked: pro.locked, stateRef, dispatch, recalcPoints, whenFresh })
  const tasksSync = useGoogleTasks({ state, uid, locked: pro.locked, stateRef, dispatch, recalcPoints, whenFresh })

  const markAllNotificationsRead = useCallback(() => {
    dispatch({ type: 'MARK_ALL_NOTIFICATIONS_READ' })
  }, [dispatch])

  const completeProfileOnboarding = async (displayName, dob, height, weight) => {
    if (!uid || uid === 'guest') return

    // 1. Update user metadata in Supabase Auth & AuthContext state
    await updateProfile({
      displayName,
      dob,
      height,
      weight,
      onboarding_completed: true,
    })

    // 2. Dispatch context actions to update local state immediately
    dispatch({ type: 'ADD_BONUS_POINTS', payload: 15 })
    dispatch({ type: 'COMPLETE_PROFILE', payload: { displayName, dob, height, weight } })

    // 3. Fire welcome notification
    notify('Profile Verified! 🎁', '15 Bonus points successfully claimed.', 'points')
    // The save effect stores and syncs the new state
  }

  const value = {
    ...state,
    study: studyTimer.study,
    studyTimer,
    dispatch,
    totalPoints,
    todayPoints,
    getTodayLog,
    getTodayFitness,
    getUpcomingTodos,
    recalcPoints,
    uid,
    saved: syncedStamp === (state.updatedAt ?? null), // everything is in the account
    resetAppState,
    completeProfileOnboarding,
    watch,
    sheetSync,
    tasksSync,
    pro,
    // Notification API
    notify,
    addNotification,
    markAllNotificationsRead,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export const useApp = () => {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
