import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { format } from 'date-fns'
import { useApp } from '../context/AppContext'
import { todayKey } from '../lib/storage'
import { deriveSleepFlags } from '../lib/dayRules'
import { playLevelUpSound, playVictorySound } from '../lib/sounds'
import { useCelebration } from '../hooks/useCelebration'
import EmojiMoodPicker from '../components/ui/EmojiMoodPicker'
import {
  Save, Dumbbell, Clock, Droplets, BookOpen, Heart, Smile,
  CheckCircle2, Loader2, ListChecks, ChevronDown,
} from 'lucide-react'
import CheckCircle from '../components/ui/CheckCircle'
import Section from '../components/ui/Section'
import WaterGlasses from '../components/ui/WaterGlasses'
import Toast, { useToast } from '../components/ui/Toast'

/** A full-width row that ticks on tap */
function CheckRow({ id, label, icon, checked, missed, onClick }) {
  return (
    <button
      id={id} role="checkbox" aria-checked={checked} onClick={onClick}
      className="w-full flex items-center gap-3 min-h-[52px] text-left"
    >
      {icon && <span className="w-7 text-center text-xl leading-none" aria-hidden="true">{icon}</span>}
      <span className="flex-1 min-w-0 text-base font-medium break-words" style={{ color: 'var(--text-primary)' }}>{label}</span>
      <CheckCircle checked={checked} missed={missed} size={30} />
    </button>
  )
}

function HabitRow({ habit, today, onToggle }) {
  const status = habit.entries?.[today]?.status
  const goal = habit.type === 'bad' ? 'clean' : 'done'
  return (
    <CheckRow
      id={`log-habit-${habit.id}`} label={habit.name} icon={habit.icon}
      checked={status === goal} missed={status === (goal === 'clean' ? 'done' : 'failed')}
      onClick={() => onToggle(habit.id, status === goal ? null : goal)}
    />
  )
}

// ─── Loading skeleton for a single section ─────────────────────────────────────
function SectionSkeleton({ rows = 2 }) {
  return (
    <div className="glass-card p-4 space-y-3 animate-pulse">
      <div className="h-4 w-32 bg-white/10 rounded-lg" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 bg-white/5 rounded-xl" />
      ))}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function DailyLog() {
  const {
    dispatch, dailyLogs, habits, settings, recalcPoints, initialized,
    getHabitStreak, notify,
  } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const { celebrate } = useCelebration()
  const today = todayKey()

  // ── Derived existing data ────────────────────────────────────────────────────
  // Re-compute whenever dailyLogs changes (fires when AppContext initializes)
  const existing = dailyLogs[today] || {}

  const sleepEnabled   = settings?.sleepTrackerEnabled   !== false
  const fitnessEnabled = settings?.fitnessTrackerEnabled !== false

  // ── Form state ───────────────────────────────────────────────────────────────
  const buildForm = useCallback((src) => ({
    gymStatus:    src.gymStatus    || '',
    workoutType:  src.workoutType  || '',
    brushed:      src.brushed      || false,
    bathed:       src.bathed       || false,
    meditated:    src.meditated    || false,
    wakeTime:     src.wakeTime     || '',
    sleepTime:    src.sleepTime    || '',
    mood:         src.mood         || 0,
    notes:        src.notes        || '',
    waterGlasses: src.waterGlasses || 0,
    steps:        src.steps        !== undefined ? String(src.steps || '') : '',
  }), [])

  const [form, setForm] = useState(() => buildForm(existing))

  // ── ① Async hydration: re-sync form ONCE when AppContext finishes loading ──────
  // This handles the race condition where the component mounts before Supabase
  // data has been fetched. The `initialized` flag flips to true after the load.
  const hydratedRef = useRef(false)
  useEffect(() => {
    if (initialized && !hydratedRef.current) {
      hydratedRef.current = true
      setForm(buildForm(dailyLogs[today] || {}))
      // Also update the alreadyLoggedRef to reflect the loaded state
      alreadyLoggedRef.current = !!(dailyLogs[today]?.loggedAt)
    }
  }, [initialized, today]) // eslint-disable-line react-hooks/exhaustive-deps

  // A watch sync can finish while this page is open: take over what it added,
  // or saving the form would put the old values back
  const { steps: savedSteps, sleepTime: savedSleep, wakeTime: savedWake } = existing
  useEffect(() => {
    setForm(f => ({
      ...f,
      steps: savedSteps > (parseInt(f.steps) || 0) ? String(savedSteps) : f.steps,
      sleepTime: f.sleepTime || savedSleep || '',
      wakeTime: f.wakeTime || savedWake || '',
    }))
  }, [savedSteps, savedSleep, savedWake])

  // ── Anti-exploit guards ──────────────────────────────────────────────────────
  const [isSubmitting, setIsSubmitting]   = useState(false)
  const alreadyLoggedRef                  = useRef(!!existing.loggedAt)
  // Track which habit IDs were already done at the start of THIS session
  // so the update path can detect NEWLY checked habits for incremental points.
  const snapshotHabitsRef = useRef(null)

  // ── Habits data ──────────────────────────────────────────────────────────────
  const goodHabits = useMemo(() =>
    Object.values(habits)
      .filter(h => h.type === 'good')
      .sort((a, b) => a.name.localeCompare(b.name))
  , [habits])

  const badHabits = useMemo(() =>
    Object.values(habits)
      .filter(h => h.type === 'bad')
      .sort((a, b) => a.name.localeCompare(b.name))
  , [habits])

  const allHabits = useMemo(() => [...goodHabits, ...badHabits], [goodHabits, badHabits])

  // Habit checklist completion counts
  const habitsDoneCount = goodHabits.filter(h => h.entries?.[today]?.status === 'done').length

  // Folded at first: Today is the quick place to tick habits
  const [habitsExpanded, setHabitsExpanded] = useState(false)

  // ── Habit toggle handler ─────────────────────────────────────────────────────
  const handleHabitToggle = useCallback((habitId, status) => {
    dispatch({ type: 'LOG_HABIT', payload: { habitId, date: today, status } })
    setTimeout(recalcPoints, 100)
    const habit = habits[habitId]
    if (!habit) return

    const isSuccess = habit.type === 'good' ? status === 'done' : status === 'clean'
    if (isSuccess && settings?.soundEffectsEnabled !== false) {
      playVictorySound()
    }
    if (isSuccess) {
      const streak = getHabitStreak(habitId)
      notify(
        'Habit done',
        `${habit.icon} "${habit.name}" ${streak >= 1 ? `— ${streak + 1} day streak!` : 'done for today!'}`,
        'streak',
      )
    }
  }, [dispatch, habits, today, settings, getHabitStreak, notify, recalcPoints])

  const workoutTypes = settings?.workoutTypes || []
  const waterGoal = settings?.waterGoal || 8
  const soundOn = settings?.soundEffectsEnabled !== false

  // ── ③ Intelligent save handler ───────────────────────────────────────────────
  const handleSave = async () => {
    if (isSubmitting) return
    setIsSubmitting(true)

    try {
      // Snapshot habit completion state BEFORE this save (for delta calculation)
      if (!snapshotHabitsRef.current) {
        snapshotHabitsRef.current = new Set(
          goodHabits
            .filter(h => h.entries?.[today]?.status === 'done')
            .map(h => h.id)
        )
      }

      const isFirstLog = !alreadyLoggedRef.current

      // ─ Dispatch the daily log update ─
      dispatch({
        type: 'SAVE_DAILY_LOG',
        payload: {
          date: today,
          log: {
            ...form,
            steps:        parseInt(form.steps) || 0,
            ...deriveSleepFlags(form, settings?.sleepGoal),
            waterGoalMet: form.waterGlasses >= waterGoal,
            // Preserve original timestamp on re-saves; only stamp on first save
            ...(isFirstLog ? { loggedAt: new Date().toISOString() } : {}),
          },
        },
      })

      // ─ Sync habits that are cross-linked from the daily log form ─
      if (form.gymStatus  === 'done') dispatch({ type: 'LOG_HABIT', payload: { habitId: 'habit_gym',      date: today, status: 'done' } })
      if (form.meditated)             dispatch({ type: 'LOG_HABIT', payload: { habitId: 'habit_meditate', date: today, status: 'done' } })
      if (form.waterGlasses >= waterGoal)     dispatch({ type: 'LOG_HABIT', payload: { habitId: 'habit_water',    date: today, status: 'done' } })

      // ─ Recalculate points after React state settles ─
      setTimeout(recalcPoints, 120)

      // ─ Celebration logic — strict anti-exploit ─
      if (isFirstLog) {
        // FIRST ever save today — full celebration
        // Ref is intentionally updated here (event handler) in addition to the
        // hydration effect above, marking the session "already logged" so a
        // re-save in the same session is treated as an update, not a first log.
        // eslint-disable-next-line react-hooks/immutability
        alreadyLoggedRef.current = true
        snapshotHabitsRef.current = new Set(
          goodHabits.filter(h => h.entries?.[today]?.status === 'done').map(h => h.id)
        )

        celebrate()
        if (soundOn) playLevelUpSound()
        addToast('Day logged! Points awarded & streak updated', 'success')
      } else {
        // RE-SAVE — detect newly checked habits since session start
        const prevSnapshot = snapshotHabitsRef.current || new Set()
        const newlyDone = goodHabits.filter(
          h => h.entries?.[today]?.status === 'done' && !prevSnapshot.has(h.id)
        )

        // Update snapshot with current state
        snapshotHabitsRef.current = new Set(
          goodHabits.filter(h => h.entries?.[today]?.status === 'done').map(h => h.id)
        )

        if (newlyDone.length > 0) {
          // Newly checked habits this session — award incremental feedback
          if (soundOn) playVictorySound()
          addToast(`Log updated! +${newlyDone.length} new habit${newlyDone.length > 1 ? 's' : ''} checked`, 'success')
        } else {
          addToast('Log updated!', 'info')
        }
      }

    } catch (err) {
      console.error('[DailyLog] Save failed:', err)
      addToast('Something went wrong. Please try again.', 'error')
    } finally {
      setTimeout(() => setIsSubmitting(false), 1200)
    }
  }

  // ── Loading skeleton while AppContext is fetching from Supabase ──────────────
  if (!initialized) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-6 w-24 bg-white/10 rounded-lg animate-pulse" />
            <div className="h-3 w-40 bg-white/5 rounded mt-1 animate-pulse" />
          </div>
        </div>
        <SectionSkeleton rows={3} />
        <SectionSkeleton rows={2} />
        <SectionSkeleton rows={4} />
      </div>
    )
  }

  const set = (patch) => setForm(f => ({ ...f, ...patch }))
  const stepGoal = settings?.stepGoal || 8000

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Daily Log</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{format(new Date(), 'EEEE, d MMMM')}</p>
        </div>
        {existing.loggedAt && (
          <span className="flex items-center gap-1.5 px-3 h-9 rounded-full text-sm font-semibold" style={{ background: 'var(--tint-tasks)', color: 'var(--text-primary)' }}>
            <CheckCircle2 size={16} /> Logged
          </span>
        )}
      </div>

      {allHabits.length > 0 && (
        <section className="glass-card">
          <button
            id="log-habits-toggle" aria-expanded={habitsExpanded}
            onClick={() => setHabitsExpanded(v => !v)}
            className="w-full flex items-center gap-2 p-4 sm:p-5 text-left"
          >
            <ListChecks size={20} style={{ color: 'var(--accent)' }} />
            <span className="flex-1 text-lg font-bold" style={{ color: 'var(--text-primary)' }}>Habits</span>
            <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{habitsDoneCount} of {goodHabits.length}</span>
            <ChevronDown size={20} className={`transition-transform ${habitsExpanded ? 'rotate-180' : ''}`} style={{ color: 'var(--text-secondary)' }} />
          </button>
          {habitsExpanded && (
            <div className="px-4 sm:px-5 pb-3">
              {goodHabits.map(h => <HabitRow key={h.id} habit={h} today={today} onToggle={handleHabitToggle} />)}
              {badHabits.length > 0 && <h3 className="section-label pt-3">Avoided today</h3>}
              {badHabits.map(h => <HabitRow key={h.id} habit={h} today={today} onToggle={handleHabitToggle} />)}
            </div>
          )}
        </section>
      )}

      <Section icon={Smile} title="Mood">
        <EmojiMoodPicker value={form.mood} onChange={mood => set({ mood })} />
      </Section>

      <Section icon={Heart} title="Routine">
        <CheckRow id="log-brushed" label="Brushed teeth" checked={form.brushed} onClick={() => set({ brushed: !form.brushed })} />
        <CheckRow id="log-bathed" label="Bathed" checked={form.bathed} onClick={() => set({ bathed: !form.bathed })} />
        <CheckRow id="log-meditated" label="Meditated" checked={form.meditated} onClick={() => set({ meditated: !form.meditated })} />
      </Section>

      {fitnessEnabled && (
        <Section icon={Dumbbell} title="Gym">
          <div className="segmented">
            {[['done', 'Done'], ['skipped', 'Skipped'], ['rest', 'Rest day']].map(([val, label]) => (
              <button key={val} id={`log-gym-${val}`} aria-pressed={form.gymStatus === val} onClick={() => set({ gymStatus: val })}>
                {label}
              </button>
            ))}
          </div>
          {form.gymStatus === 'done' && (
            <div className="mt-4">
              <h3 className="section-label mb-2">Workout</h3>
              <div className="flex flex-wrap gap-2">
                {workoutTypes.map(t => (
                  <button key={t} id={`log-workout-${t.toLowerCase()}`} aria-pressed={form.workoutType === t} className="choice" onClick={() => set({ workoutType: t })}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Section>
      )}

      {(sleepEnabled || fitnessEnabled) && (
        <Section icon={Clock} title={sleepEnabled && fitnessEnabled ? 'Sleep and steps' : sleepEnabled ? 'Sleep' : 'Steps'}>
          <div className="grid grid-cols-2 gap-3">
            {sleepEnabled && (
              <>
                <div>
                  <label htmlFor="log-sleep" className="section-label block mb-1.5">Slept at</label>
                  <input id="log-sleep" type="time" value={form.sleepTime} onChange={e => set({ sleepTime: e.target.value })} className="glass-input" />
                </div>
                <div>
                  <label htmlFor="log-wake" className="section-label block mb-1.5">Woke up at</label>
                  <input id="log-wake" type="time" value={form.wakeTime} onChange={e => set({ wakeTime: e.target.value })} className="glass-input" />
                </div>
              </>
            )}
            {fitnessEnabled && (
              <div className="col-span-2">
                <label htmlFor="log-steps" className="section-label block mb-1.5">Steps (goal {stepGoal.toLocaleString()})</label>
                <input
                  id="log-steps" type="number" inputMode="numeric" placeholder="e.g. 8000"
                  value={form.steps} onChange={e => set({ steps: e.target.value })} className="glass-input"
                />
              </div>
            )}
          </div>
        </Section>
      )}

      <Section icon={Droplets} title="Water">
        <WaterGlasses idPrefix="log-water" value={form.waterGlasses} goal={waterGoal} onChange={waterGlasses => set({ waterGlasses })} />
      </Section>

      <Section icon={BookOpen} title="Notes">
        <textarea
          id="log-notes" rows={4} aria-label="Notes" placeholder="How was your day?"
          value={form.notes} onChange={e => set({ notes: e.target.value })}
          className="glass-input resize-none"
        />
      </Section>

      <button id="log-save" onClick={handleSave} disabled={isSubmitting} className="glass-btn glass-btn-accent w-full min-h-[52px] text-base font-bold">
        {isSubmitting
          ? <><Loader2 size={18} className="animate-spin" /> Saving…</>
          : <><Save size={18} /> {existing.loggedAt ? 'Update log' : 'Save log'}</>}
      </button>
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
