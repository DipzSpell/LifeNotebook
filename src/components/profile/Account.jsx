/** The dialogs of the Account group on the Profile page. */
import { useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import { deleteAccount } from '../../lib/account'
import { SUPPORT_EMAIL } from '../../lib/support'
import { shrinkPhoto } from '../../lib/photo'
import { todayKey } from '../../lib/storage'
import Avatar from '../ui/Avatar'
import Field from '../ui/Field'
import Modal from '../ui/Modal'

function Buttons({ form, busy, save, disabled, onClose }) {
  return (
    <>
      <button type="button" onClick={onClose} className="glass-btn flex-1 text-sm font-semibold">Cancel</button>
      <button type="submit" form={form} disabled={busy || disabled} className="glass-btn glass-btn-accent flex-1 text-sm font-bold">{busy ? 'Saving…' : save}</button>
    </>
  )
}

export function EditProfile({ onClose, addToast }) {
  const { user, updateProfile } = useAuth()
  const { profile, dispatch } = useApp()
  const [form, setForm] = useState({
    displayName: profile?.displayName || user?.displayName || '', dob: profile?.dob || '', height: profile?.height || '', weight: profile?.weight || '',
  })
  const [photo, setPhoto] = useState(profile?.photo)
  const [busy, setBusy] = useState(false)
  const picker = useRef(null)
  const set = key => e => setForm({ ...form, [key]: e.target.value })
  const hasPhoto = !!(photo ?? user?.avatar)

  const choose = async (e) => {
    const file = e.target.files[0]
    e.target.value = '' // so the same picture can be chosen again
    if (!file) return
    try { setPhoto(await shrinkPhoto(file)) } catch { addToast('This picture could not be opened. Try another one.', 'error') }
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const details = { displayName: form.displayName.trim(), dob: form.dob || null, height: parseFloat(form.height) || null, weight: parseFloat(form.weight) || null }
      await updateProfile(details)
      dispatch({ type: 'UPDATE_PROFILE', payload: { ...details, ...(photo !== undefined && { photo }) } })
      addToast('Profile saved', 'success')
      onClose()
    } catch (err) {
      addToast(err.message || 'Could not save your profile. Try again.', 'error')
      setBusy(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Edit profile" footer={<Buttons form="edit-profile" busy={busy} save="Save" disabled={!form.displayName.trim()} onClose={onClose} />}>
      <form id="edit-profile" onSubmit={save} className="space-y-4">
        <div className="flex items-center gap-4">
          <Avatar size={80} photo={photo} />
          <div className="flex flex-wrap gap-2">
            <button type="button" id="photo-choose" onClick={() => picker.current.click()} className="glass-btn px-4 text-sm font-semibold">
              <Camera size={18} aria-hidden="true" /> {hasPhoto ? 'Change photo' : 'Add a photo'}
            </button>
            {hasPhoto && <button type="button" id="photo-remove" onClick={() => setPhoto('')} className="glass-btn px-4 text-sm font-semibold">Remove</button>}
          </div>
          <input ref={picker} id="photo-file" type="file" accept="image/*" onChange={choose} className="hidden" />
        </div>
        <Field id="edit-name" label="Name" required maxLength={40} autoComplete="name" value={form.displayName} onChange={set('displayName')} />
        <Field id="edit-dob" label="Date of birth" type="date" min="1900-01-01" max={todayKey()} value={form.dob} onChange={set('dob')} />
        <div className="grid grid-cols-2 gap-3">
          <Field id="edit-height" label="Height (cm)" type="number" inputMode="decimal" min="50" max="272" step="any" value={form.height} onChange={set('height')} />
          <Field id="edit-weight" label="Weight (kg)" type="number" inputMode="decimal" min="10" max="500" step="any" value={form.weight} onChange={set('weight')} />
        </div>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Your weight is used to work out calories on the Fitness page.</p>
      </form>
    </Modal>
  )
}

/** The two password fields, also used after a "forgot password" email. */
export function PasswordForm({ id, askCurrent, email, onDone, setBusy }) {
  const { changePassword } = useAuth()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState(null)
  const differs = again.length > 0 && password !== again

  const save = async (e) => {
    e.preventDefault()
    if (password !== again) return
    setError(null)
    setBusy(true)
    try {
      await changePassword(password, askCurrent ? current : undefined)
      onDone()
    } catch (err) {
      setError(err.message || 'Could not save the password. Try again.')
    }
    setBusy(false)
  }

  return (
    <form id={id} onSubmit={save} className="space-y-4">
      {/* Tells password managers which account this is */}
      <input type="text" autoComplete="username" value={email ?? ''} readOnly hidden />
      {askCurrent && <Field id="password-current" label="Current password" type="password" required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} />}
      <Field id="password-new" label="New password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} help="At least 8 characters" />
      <Field id="password-again" label="New password again" type="password" required autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} error={differs ? 'The passwords don’t match.' : undefined} />
      {error && <p role="alert" className="text-[15px]" style={{ color: 'var(--danger)' }}>{error}</p>}
    </form>
  )
}

export function ChangePassword({ onClose, addToast }) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  return (
    <Modal isOpen onClose={onClose} title={user.hasPassword ? 'Change password' : 'Add a password'} footer={<Buttons form="change-password" busy={busy} save="Save password" onClose={onClose} />}>
      {!user.hasPassword && (
        <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
          You sign in with {user.provider === 'github' ? 'GitHub' : 'Google'}. With a password you can also sign in with your email or username.
        </p>
      )}
      <PasswordForm id="change-password" askCurrent={user.hasPassword} email={user.email} setBusy={setBusy} onDone={() => { addToast('Password saved', 'success'); onClose() }} />
    </Modal>
  )
}

export function DeleteAccount({ onClose }) {
  const { user, logout } = useAuth()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const remove = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await deleteAccount()
    } catch (err) {
      setError(err.message || 'Your account could not be deleted. Try again.')
      setBusy(false)
      return
    }
    // The account is gone, so the server may refuse this; it still signs out here
    await logout().catch(() => {})
    Object.keys(localStorage).filter(key => key.includes(user.uid)).forEach(key => localStorage.removeItem(key))
  }

  return (
    <Modal
      isOpen onClose={onClose} title="Delete your account?"
      footer={
        <>
          <button type="button" onClick={onClose} className="glass-btn flex-1 text-sm font-semibold">Keep my account</button>
          <button type="submit" form="delete-account" id="delete-account-confirm" disabled={busy || typed.trim().toUpperCase() !== 'DELETE'} className="flex-1 min-h-[44px] rounded-2xl text-sm font-bold disabled:opacity-50" style={{ background: 'var(--danger)', color: 'var(--on-accent)' }}>
            {busy ? 'Deleting…' : 'Delete account'}
          </button>
        </>
      }
    >
      <form id="delete-account" onSubmit={remove} className="space-y-4">
        <p className="text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Your account and everything in it is deleted: habits, logs, tasks, journal, trades, health data and points. This can’t be undone.
          To keep a copy, close this and choose “Download your data” first.
        </p>
        <Field id="delete-account-word" label="Type DELETE to confirm" autoComplete="off" autoCapitalize="characters" value={typed} onChange={e => setTyped(e.target.value)} />
        {error && <p role="alert" className="text-[15px]" style={{ color: 'var(--danger)' }}>{error} <a className="underline" href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20LNbook%20account`}>{SUPPORT_EMAIL}</a></p>}
      </form>
    </Modal>
  )
}
