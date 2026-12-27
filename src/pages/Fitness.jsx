/**
 * Fitness.jsx — steps, workout, body numbers and water for today.
 * Steps and water are shared with the daily log.
 */
import { useState, useEffect, useRef } from 'react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { todayKey, getLast7Days } from '../lib/storage'
import Toast, { useToast } from '../components/ui/Toast'
import ProgressRing from '../components/bevel/ProgressRing'
import Section from '../components/ui/Section'
import GymPlan from '../components/GymPlan'
import WaterGlasses from '../components/ui/WaterGlasses'
import { Save, Dumbbell, Droplets, Scale, Footprints, HeartPulse } from 'lucide-react'

// ── Metabolic Equivalent of Task (MET) Matrix ──────────────────────────────────
const MET_MATRIX = {
  HIIT: 8.0,
  Running: 8.0,
  Yoga: 2.5,
  // All other cardio, strength splits, or custom types default to 5.0
}

// ── Canonical cardio set — drives the Distance-field visibility logic ──────────
// This is the single source of truth in the COMPONENT layer.
// The actual workout-type *labels* come from AppContext (state.settings.workoutTypes).
const CARDIO_TYPES = new Set(['Cardio', 'Running', 'Swimming', 'Cycling'])

// Default fallback list (in case user's state hasn't migrated yet)
const DEFAULT_WORKOUT_TYPES = [
  'Cardio', 'Running', 'Swimming', 'Cycling',
  'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core',
  'Full Body', 'HIIT', 'Yoga', 'Push', 'Pull', 'Mix',
]

function NumberField({ id, label, hint, ...input }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label htmlFor={id} className="section-label">{label}</label>
        {hint}
      </div>
      <input id={id} type="number" inputMode="decimal" className="glass-input" {...input} />
    </div>
  )
}

export default function Fitness() {
  const { dispatch, fitnessLogs, dailyLogs, settings, recalcPoints, profile, initialized } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const today = todayKey()
  const waterGoal = settings?.waterGoal || 8

  // ── Pull workout types from global settings (with safe fallback) ─────────────
  const workoutTypes = settings?.workoutTypes?.length
    ? settings.workoutTypes
    : DEFAULT_WORKOUT_TYPES

  const buildForm = () => {
    const existing = fitnessLogs[today] || {}
    return {
      workoutType:   existing.workoutType   || '',
      distance:      existing.distance      || '',
      duration:      existing.duration      || '',
      calories:      existing.calories      || '',
      waterGlasses:  existing.waterGlasses  ?? dailyLogs[today]?.waterGlasses ?? 0,
      weight:        existing.weight        || '',
      steps:         existing.steps         ?? dailyLogs[today]?.steps ?? '',
      heartRate:     existing.heartRate     || '',
      activeMinutes: existing.activeMinutes || '',
    }
  }
  const [form, setForm] = useState(buildForm)

  // Re-sync once the saved data has loaded — opening this page directly mounts
  // it first, and saving the blank form would overwrite today's entry.
  const hydratedRef = useRef(initialized)
  useEffect(() => {
    if (!initialized || hydratedRef.current) return
    hydratedRef.current = true
    setForm(buildForm())
  }, [initialized]) // eslint-disable-line react-hooks/exhaustive-deps

  // Same for steps arriving from a watch while the page is open
  const savedSteps = fitnessLogs[today]?.steps ?? dailyLogs[today]?.steps
  useEffect(() => {
    setForm(f => (savedSteps > (parseInt(f.steps) || 0) ? { ...f, steps: savedSteps } : f))
  }, [savedSteps])

  // And for water added from the quick log
  const savedWater = fitnessLogs[today]?.waterGlasses ?? dailyLogs[today]?.waterGlasses
  useEffect(() => {
    if (savedWater !== undefined) setForm(f => ({ ...f, waterGlasses: savedWater }))
  }, [savedWater])

  // ── Derived: is the selected workout type a cardio type? ─────────────────────
  const isCardio = CARDIO_TYPES.has(form.workoutType)

  // MET-based calorie estimate. Applied only when the user changes the workout
  // or duration, so a saved or hand-typed value is never replaced on load.
  const withCalories = (f) => {
    const duration = parseFloat(f.duration)
    if (!f.duration) return { ...f, calories: '' }
    if (!f.workoutType || !(duration > 0)) return f
    const weight = parseFloat(profile?.weight) || 70
    const met = MET_MATRIX[f.workoutType] || 5.0
    return { ...f, calories: String(Math.round(met * 3.5 * (weight / 200) * duration)) }
  }

  // ── Guard: fitness module disabled ───────────────────────────────────────────
  if (settings?.fitnessTrackerEnabled === false) {
    return <Navigate to="/dashboard" replace />
  }

  const handleSave = () => {
    if (!initialized) return addToast('Still loading your data — try again in a moment', 'info')
    dispatch({
      type: 'SAVE_FITNESS_LOG',
      payload: {
        date: today,
        log: {
          ...form,
          // Clear distance if switching from cardio to strength avoids stale data
          distance:      isCardio ? parseFloat(form.distance) || 0 : 0,
          steps:         parseInt(form.steps)         || 0,
          duration:      parseInt(form.duration)      || 0,
          calories:      parseInt(form.calories)      || 0,
          waterGlasses:  parseInt(form.waterGlasses)  || 0,
          weight:        parseFloat(form.weight)      || 0,
          heartRate:     parseInt(form.heartRate)     || 0,
          activeMinutes: parseInt(form.activeMinutes) || 0,
          savedAt: new Date().toISOString(),
        },
      },
    })
    // Sync shared fields back to the daily log
    dispatch({
      type: 'SAVE_DAILY_LOG',
      payload: {
        date: today,
        log: {
          steps:        parseInt(form.steps)        || 0,
          waterGlasses: parseInt(form.waterGlasses) || 0,
          waterGoalMet: (parseInt(form.waterGlasses) || 0) >= waterGoal,
        },
      },
    })
    setTimeout(recalcPoints, 100)
    addToast('Fitness data saved!', 'success')
  }

  // Last 7 days weight history
  const last7 = getLast7Days()
  const weightHistory = last7.map(d => fitnessLogs[d]?.weight).filter(Boolean)
  const latestWeight = weightHistory[weightHistory.length - 1]

  // Step goal progress
  const stepGoal   = settings?.stepGoal || 8000
  const stepsToday = parseInt(form.steps) || 0
  const stepPct    = Math.min(100, Math.round((stepsToday / stepGoal) * 100))

  // ── Split the full list into two buckets for section headings ─────────────────
  const cardioList   = workoutTypes.filter(t => CARDIO_TYPES.has(t))
  const strengthList = workoutTypes.filter(t => !CARDIO_TYPES.has(t))

  const typeGroups = [['Cardio', cardioList], ['Strength and other', strengthList]]
  const field = (key) => ({ value: form[key], onChange: e => setForm(f => ({ ...f, [key]: e.target.value })) })

  return (
    <div className="space-y-4">
      <h1 className="page-title">Fitness</h1>

      <GymPlan addToast={addToast} />

      <Section icon={Footprints} title="Steps">
        <div className="flex items-center gap-4 mb-4">
          <ProgressRing
            pct={stepPct} size={84} stroke={9} from="var(--accent)" mini trackColor="var(--border-subtle)"
            center={<span className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>{stepPct}%</span>}
          />
          <div>
            <p className="stat-number leading-tight" style={{ color: 'var(--text-primary)' }}>{stepsToday.toLocaleString()}</p>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Goal {stepGoal.toLocaleString()}</p>
          </div>
        </div>
        <NumberField id="fitness-steps" label="Steps today" placeholder="e.g. 8000" {...field('steps')} />
      </Section>

      <Section icon={Dumbbell} title="Workout">
        <div className="space-y-4">
          {typeGroups.filter(([, list]) => list.length > 0).map(([title, list]) => (
            <div key={title}>
              <h3 className="section-label mb-2">{title}</h3>
              <div className="flex flex-wrap gap-2">
                {list.map(t => (
                  <button
                    key={t} id={`fitness-workout-${t.toLowerCase().replace(/\s+/g, '-')}`}
                    aria-pressed={form.workoutType === t} className="choice"
                    onClick={() => setForm(f => withCalories({
                      ...f, workoutType: t, ...(!CARDIO_TYPES.has(t) && { distance: '' }),
                    }))}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="fitness-duration" label="Minutes" placeholder="0" value={form.duration}
              onChange={e => setForm(f => withCalories({ ...f, duration: e.target.value }))} />
            <NumberField id="fitness-calories" label="Calories" placeholder="0" {...field('calories')}
              hint={<button type="button" onClick={() => setForm(withCalories)} className="text-sm font-semibold px-2 min-h-[36px] -my-2" style={{ color: 'var(--accent)' }}>Estimate</button>} />
            {isCardio && <NumberField id="fitness-distance" label="Distance (km)" step="0.1" placeholder="0.0" {...field('distance')} />}
          </div>
        </div>
      </Section>

      <Section icon={HeartPulse} title="Heart and activity">
        <div className="grid grid-cols-2 gap-3">
          <NumberField id="fitness-hr" label="Heart rate (bpm)" placeholder="72" {...field('heartRate')} />
          <NumberField id="fitness-active" label="Active minutes" placeholder="30" {...field('activeMinutes')} />
        </div>
      </Section>

      <Section icon={Droplets} title="Water">
        <WaterGlasses idPrefix="fitness-water" value={form.waterGlasses} goal={waterGoal} onChange={waterGlasses => setForm(f => ({ ...f, waterGlasses }))} />
      </Section>

      <Section icon={Scale} title="Weight" note={latestWeight && `Last: ${latestWeight} kg`}>
        <NumberField id="fitness-weight" label="Today (kg)" step="0.1" placeholder="e.g. 72.5" {...field('weight')} />
      </Section>

      <button id="fitness-save" onClick={handleSave} className="glass-btn glass-btn-accent w-full min-h-[52px] text-base font-bold">
        <Save size={18} /> Save
      </button>
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
