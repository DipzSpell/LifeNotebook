/** The dialogs of the Account page. */
import { useRef, useState } from 'react'
import { Camera, FileUp } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import { USERNAME_NOTES, useUsernameCheck } from '../../hooks/useUsernameCheck'
import { deleteAccount } from '../../lib/account'
import { readBackup, restoreRecords } from '../../lib/backup'
import { SUPPORT_EMAIL } from '../../lib/support'
import { shrinkPhoto } from '../../lib/photo'
import { dayText, todayKey } from '../../lib/storage'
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

/** A dialog with one form: `work` saves it, and its error is shown under the fields. */
function FormDialog({ id, title, save, disabled, work, onClose, children }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await work()
      onClose()
    } catch (err) {
      setError(err.message || 'That didn’t work. Try again.')
      setBusy(false)
    }
  }
  return (
    <Modal isOpen onClose={onClose} title={title} footer={<Buttons form={id} busy={busy} save={save} disabled={disabled} onClose={onClose} />}>
      <form id={id} onSubmit={submit} className="space-y-4">
        {children}
        {error && <p role="alert" className="text-[15px]" style={{ color: 'var(--danger)' }}>{error}</p>}
      </form>
    </Modal>
  )
}

const Text = ({ children }) => <p className="text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{children}</p>

export function ChangeUsername({ onClose, addToast }) {
  const { profile, updateAccount } = useAuth()
  const [name, setName] = useState(profile?.username ?? '')
  const status = useUsernameCheck(name, profile?.username)
  const bad = ['taken', 'invalid', 'error'].includes(status)
  return (
    <FormDialog
      id="change-username" title="Change username" save="Save" disabled={status !== 'available'} onClose={onClose}
      work={async () => { await updateAccount({ username: name }); addToast('Username saved', 'success') }}
    >
      <Field
        id="username-new" label="Username" required maxLength={20} autoComplete="username" autoCapitalize="none" spellCheck={false}
        value={name} onChange={e => setName(e.target.value.trim())} help={USERNAME_NOTES[status]} error={bad ? USERNAME_NOTES[status] : undefined}
      />
      <Text>You can sign in with it. Your old username becomes free for others.</Text>
    </FormDialog>
  )
}

export function ChangePhone({ onClose, addToast }) {
  const { profile, updateAccount } = useAuth()
  const [phone, setPhone] = useState(profile?.phone ?? '')
  return (
    <FormDialog
      id="change-phone" title="Mobile number" save="Save" onClose={onClose}
      work={async () => {
        const digits = phone.replace(/\D/g, '').length
        if (phone && (!/^\+?[\d\s()-]+$/.test(phone.trim()) || digits < 7 || digits > 15)) throw new Error('Check the number. It can have 7 to 15 digits.')
        await updateAccount({ phone: phone.trim() })
        addToast(phone.trim() ? 'Mobile number saved' : 'Mobile number removed', 'success')
      }}
    >
      <Field id="phone-new" label="Mobile number" type="tel" autoComplete="tel" placeholder="+91 98765 43210" value={phone} onChange={e => setPhone(e.target.value)} help="Leave empty to remove it" />
      <Text>You can sign in with this number and your password. We don’t call or text it.</Text>
    </FormDialog>
  )
}

export function ChangeEmail({ onClose, addToast }) {
  const { user, changeEmail } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const same = email.trim().toLowerCase() === user.email.toLowerCase()
  return (
    <FormDialog
      id="change-email" title="Change email" save="Send link" disabled={same} onClose={onClose}
      work={async () => { await changeEmail(email.trim(), password); addToast('Check your email to finish', 'success') }}
    >
      <Text>Your email is {user.email}. We send a link to the new address, and it changes when you open that link. If your old address gets a link too, open both.</Text>
      <Field id="email-new" label="New email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} error={same ? 'This is your email already.' : undefined} />
      <Field id="email-password" label="Your password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
    </FormDialog>
  )
}

export function RestoreBackup({ onClose, addToast }) {
  const { user } = useAuth()
  const { uid, dispatch } = useApp()
  const [backup, setBackup] = useState(null)
  const [problem, setProblem] = useState(null)
  const picker = useRef(null)

  const choose = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setBackup(null)
    setProblem(null)
    try { setBackup(readBackup(await file.text())) } catch (err) { setProblem(err.message) }
  }

  const count = (what) => Object.keys(backup.state[what] ?? {}).length
  return (
    <FormDialog
      id="restore-backup" title="Restore a backup" save="Replace my data" disabled={!backup} onClose={onClose}
      work={async () => {
        // The records first: if that fails, nothing on screen has changed and it can be tried again
        try { await restoreRecords(uid, backup) } catch (cause) {
          console.error('[Restore]', cause)
          throw new Error('The backup could not be restored. Check your internet and try again.', { cause })
        }
        dispatch({ type: 'RESTORE', payload: backup.state })
        addToast('Your backup is back', 'success')
      }}
    >
      <Text>Choose the .json file you got from “Download your data”.</Text>
      <button type="button" id="restore-choose" onClick={() => picker.current.click()} className="glass-btn w-full text-sm font-semibold">
        <FileUp size={18} aria-hidden="true" /> {backup ? 'Choose another file' : 'Choose a file'}
      </button>
      <input ref={picker} id="restore-file" type="file" accept="application/json,.json" onChange={choose} className="hidden" />
      {problem && <p role="alert" className="text-[15px]" style={{ color: 'var(--danger)' }}>{problem}</p>}
      {backup && (
        <>
          <div id="restore-summary" className="p-4 rounded-2xl text-[15px]" style={{ background: 'var(--tint-water)', color: 'var(--text-primary)' }}>
            <p className="font-bold">{backup.exportedAt ? `Backup from ${dayText(backup.exportedAt)}` : 'Backup'}</p>
            <p>{count('dailyLogs')} days logged, {count('habits')} habits, {count('todos')} tasks</p>
            {backup.email && backup.email !== user.email && <p>Made by another account: {backup.email}</p>}
          </div>
          <Text>
            Your logs, habits, tasks, points and settings are replaced by the ones in this file. Journal entries, trades and health data are added to what you have.
            To keep a copy of what you have now, download it first.
          </Text>
        </>
      )}
    </FormDialog>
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

export function DeleteData({ onClose, addToast }) {
  const { resetAppState } = useApp()
  const [busy, setBusy] = useState(false)
  const remove = async () => {
    setBusy(true)
    try {
      await resetAppState()
      addToast('All your data was deleted', 'success')
      onClose()
    } catch {
      addToast('Some of your data could not be deleted. Try again.', 'error')
      setBusy(false)
    }
  }
  return (
    <Modal
      isOpen onClose={onClose} title="Delete all your data?"
      footer={
        <>
          <button onClick={onClose} className="glass-btn flex-1 text-sm font-semibold">Cancel</button>
          <button id="delete-data-confirm" onClick={remove} disabled={busy} className="flex-1 min-h-[44px] rounded-2xl text-sm font-bold disabled:opacity-50" style={{ background: 'var(--danger)', color: 'var(--on-accent)' }}>
            {busy ? 'Deleting…' : 'Delete everything'}
          </button>
        </>
      }
    >
      <p className="text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        Your logs, habits, tasks, journal, trades, health data, settings and points are deleted from this device and from your account.
        You stay signed in and start fresh. This can’t be undone.
      </p>
    </Modal>
  )
}
