/** NewPassword.jsx — where the link in a "forgot password" email leads. */
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import Logo from '../components/Logo'
import { PasswordForm } from '../components/profile/Account'

export default function NewPassword() {
  const { user, stopRecovering } = useAuth()
  const [busy, setBusy] = useState(false)
  return (
    <main className="min-h-dvh px-4 py-8 flex items-center justify-center" style={{ background: 'var(--bg-base)', color: 'var(--text-primary)' }}>
      <div className="glass-card p-5 sm:p-6 w-full max-w-[420px] space-y-4">
        <Logo size={48} className="rounded-2xl" />
        <div>
          <h1 className="page-title">Choose a new password</h1>
          <p className="text-[15px] mt-1" style={{ color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>For {user?.email}</p>
        </div>
        <PasswordForm id="new-password" email={user?.email} setBusy={setBusy} onDone={() => {}} />
        <button type="submit" form="new-password" id="new-password-save" disabled={busy} className="glass-btn glass-btn-accent w-full min-h-[52px] text-base font-bold">{busy ? 'Saving…' : 'Save password'}</button>
        <button type="button" onClick={stopRecovering} className="glass-btn w-full text-sm font-semibold">Keep my old password</button>
      </div>
    </main>
  )
}
