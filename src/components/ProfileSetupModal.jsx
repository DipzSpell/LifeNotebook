/** Asks once for the details the calorie estimate needs, for 15 points. */
import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { playVictorySound } from '../lib/sounds'
import Modal from './ui/Modal'

function SetupForm({ onDone, addToast, setSubmitting }) {
  const { user } = useAuth()
  const { profile, settings, completeProfileOnboarding } = useApp()
  const [form, setForm] = useState({
    displayName: user?.displayName || '',
    dob: profile?.dob || '',
    height: profile?.height || '',
    weight: profile?.weight || '',
  })

  const submit = async (e) => {
    e.preventDefault()
    if (!form.displayName.trim()) return
    setSubmitting(true)
    try {
      await completeProfileOnboarding(form.displayName, form.dob, parseFloat(form.height), parseFloat(form.weight))
      if (settings?.soundEffectsEnabled !== false) playVictorySound()
      addToast('Profile saved. +15 points', 'success')
      onDone()
    } catch (err) {
      console.error('Failed to update profile:', err)
      addToast(err.message || 'Could not save your profile', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const fields = [
    { key: 'displayName', id: 'display-name-input', label: 'Name', type: 'text' },
    { key: 'dob', id: 'dob-input', label: 'Date of birth', type: 'date' },
    { key: 'height', id: 'height-input', label: 'Height (cm)', type: 'number', placeholder: 'e.g. 175', min: 50, max: 300, step: 'any' },
    { key: 'weight', id: 'weight-input', label: 'Weight (kg)', type: 'number', placeholder: 'e.g. 72.5', min: 10, max: 500, step: 'any' },
  ]

  return (
    <form id="profile-setup" onSubmit={submit} className="space-y-4">
      {fields.map(({ key, label, ...input }) => (
        <div key={key}>
          <label htmlFor={input.id} className="section-label block mb-1.5">{label}</label>
          <input
            {...input} required className="glass-input"
            value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
          />
        </div>
      ))}
    </form>
  )
}

export default function ProfileSetupModal({ isOpen, onClose, addToast }) {
  const [submitting, setSubmitting] = useState(false)
  return (
    <Modal
      isOpen={isOpen} onClose={onClose} title="Finish your profile"
      footer={<>
        <button type="button" onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
        <button type="submit" form="profile-setup" disabled={submitting} className="glass-btn glass-btn-accent flex-1 font-bold">
          {submitting ? 'Saving…' : 'Save'}
        </button>
      </>}
    >
      <SetupForm onDone={onClose} addToast={addToast} setSubmitting={setSubmitting} />
    </Modal>
  )
}
