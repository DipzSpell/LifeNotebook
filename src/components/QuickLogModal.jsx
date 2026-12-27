import { useState, useEffect } from 'react'
import Modal from './ui/Modal'
import EmojiMoodPicker from './ui/EmojiMoodPicker'
import { useApp } from '../context/AppContext'
import { todayKey } from '../lib/storage'
import { deriveSleepFlags } from '../lib/dayRules'
import { playVictorySound } from '../lib/sounds'
import Toast, { useToast } from './ui/Toast'
import CheckCircle from './ui/CheckCircle'
import WaterGlasses from './ui/WaterGlasses'

// This is a standalone modal for the Quick Log flow
export default function QuickLogModal({ isOpen, onClose }) {
  const { dispatch, dailyLogs, fitnessLogs, settings, recalcPoints } = useApp()
  const today = todayKey()
  const existing = dailyLogs[today] || {}
  const waterGoal = settings?.waterGoal || 8

  // Toast notifications
  const { toasts, addToast, removeToast } = useToast()

  const [form, setForm] = useState({
    gymStatus: '',
    brushed: false,
    bathed: false,
    meditated: false,
    wakeTime: '',
    sleepTime: '',
    mood: 0,
    notes: '',
    waterGlasses: 0,
  })

  useEffect(() => {
    if (isOpen) {
      setForm({
        gymStatus: existing.gymStatus || '',
        brushed: existing.brushed || false,
        bathed: existing.bathed || false,
        meditated: existing.meditated || false,
        wakeTime: existing.wakeTime || '',
        sleepTime: existing.sleepTime || '',
        mood: existing.mood || 0,
        notes: existing.notes || '',
        waterGlasses: fitnessLogs[today]?.waterGlasses || existing.waterGlasses || 0,
      })
    }
    // Only on opening: a watch sync meanwhile must not reset what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const handleSave = () => {
    try {
      dispatch({
        type: 'SAVE_DAILY_LOG',
        payload: {
          date: today,
          log: {
            ...form,
            ...deriveSleepFlags(form, settings?.sleepGoal),
            waterGoalMet: form.waterGlasses >= waterGoal,
            loggedAt: new Date().toISOString(),
          },
        },
      })

      // Also update habit entries
      if (form.gymStatus === 'done') {
        dispatch({ type: 'LOG_HABIT', payload: { habitId: 'habit_gym', date: today, status: 'done' } })
      }
      if (form.meditated) {
        dispatch({ type: 'LOG_HABIT', payload: { habitId: 'habit_meditate', date: today, status: 'done' } })
      }
      if (form.waterGlasses >= waterGoal) {
        dispatch({ type: 'LOG_HABIT', payload: { habitId: 'habit_water', date: today, status: 'done' } })
      }

      setTimeout(recalcPoints, 100)
      if (settings?.soundEffectsEnabled !== false) {
        playVictorySound()
      }

      addToast("Day logged", "success")

      setTimeout(() => {
        onClose()
      }, 800)
    } catch (err) {
      console.error(err)
      addToast(err.message || "Failed to save log", "error")
    }
  }

  const footer = (
    <>
      <button type="button" onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
      <button type="button" id="quicklog-save" onClick={handleSave} className="glass-btn glass-btn-accent flex-1 font-bold">Save</button>
    </>
  )

  const set = (patch) => setForm(f => ({ ...f, ...patch }))

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Quick log" footer={footer}>
      <Toast toasts={toasts} removeToast={removeToast} />

      <section>
        <h3 className="section-label mb-2">Mood</h3>
        <EmojiMoodPicker value={form.mood} onChange={mood => set({ mood })} />
      </section>

      <section>
        <h3 className="section-label mb-2">Gym</h3>
        <div className="segmented">
          {[['done', 'Done'], ['skipped', 'Skipped'], ['rest', 'Rest day']].map(([val, label]) => (
            <button
              key={val} type="button" id={`quicklog-gym-${val}`} aria-pressed={form.gymStatus === val}
              onClick={() => set({ gymStatus: form.gymStatus === val ? '' : val })}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className="section-label mb-1">Routine</h3>
        {[['brushed', 'Brushed teeth'], ['bathed', 'Bathed'], ['meditated', 'Meditated']].map(([key, label]) => (
          <button
            key={key} type="button" id={`quicklog-${key}`} role="checkbox" aria-checked={form[key]}
            onClick={() => set({ [key]: !form[key] })}
            className="w-full flex items-center justify-between min-h-[48px] text-base text-left"
            style={{ color: 'var(--text-primary)' }}
          >
            {label} <CheckCircle checked={form[key]} size={28} />
          </button>
        ))}
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="quicklog-sleep" className="section-label block mb-1.5">Slept at</label>
          <input id="quicklog-sleep" type="time" value={form.sleepTime} onChange={e => set({ sleepTime: e.target.value })} className="glass-input" />
        </div>
        <div>
          <label htmlFor="quicklog-wake" className="section-label block mb-1.5">Woke up at</label>
          <input id="quicklog-wake" type="time" value={form.wakeTime} onChange={e => set({ wakeTime: e.target.value })} className="glass-input" />
        </div>
      </section>

      <section>
        <h3 className="section-label mb-2">Water</h3>
        <WaterGlasses idPrefix="quicklog-water" value={form.waterGlasses} goal={waterGoal} onChange={waterGlasses => set({ waterGlasses })} />
      </section>

      <section>
        <label htmlFor="quicklog-notes" className="section-label block mb-1.5">Notes</label>
        <textarea
          id="quicklog-notes" rows={3} placeholder="How was your day?"
          value={form.notes} onChange={e => set({ notes: e.target.value })}
          className="glass-input resize-none"
        />
      </section>
    </Modal>
  )
}
