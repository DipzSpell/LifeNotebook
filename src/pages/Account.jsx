/** Account.jsx — who you are to LNbook, how you sign in, and your data. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, AtSign, CloudCheck, CloudUpload, Download, KeyRound, Lock, LogOut, Mail, MonitorSmartphone, Phone, RotateCcw, Smartphone, Table, Trash2, User, UserX,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { hasWidget as isAndroidApp } from '../hooks/useWidget'
import { useRowAction } from '../hooks/useRowAction'
import { getLock, watchLock } from '../lib/appLock'
import { buildBackup } from '../lib/backup'
import { deviceName } from '../lib/device'
import { csvRow, saveFile } from '../lib/phone'
import { dayText, todayKey } from '../lib/storage'
import {
  ChangeEmail, ChangePassword, ChangePhone, ChangeUsername, DeleteAccount, DeleteData, EditProfile, RestoreBackup,
} from '../components/profile/Account'
import AppLockDialog from '../components/profile/AppLockDialog'
import { Group, InfoRow, Row } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const DIALOGS = {
  edit: EditProfile, username: ChangeUsername, email: ChangeEmail, phone: ChangePhone, password: ChangePassword, lock: AppLockDialog,
  restore: RestoreBackup, clear: DeleteData, delete: DeleteAccount,
}
const PROVIDERS = { google: 'Google', github: 'GitHub' }

export default function Account() {
  const navigate = useNavigate()
  const { user, profile: account, logout, logoutOthers, refreshUser } = useAuth()
  const app = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const { busy, run } = useRowAction('account', addToast)
  const [open, setOpen] = useState(null)
  const lock = useSyncExternalStore(watchLock, () => getLock(user.uid))

  // An email change is finished in the inbox, so look again on coming back
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') refreshUser().catch(() => {}) }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [refreshUser])

  const Dialog = DIALOGS[open]
  const row = (name) => ({ id: `account-${name}`, onClick: () => setOpen(name) })
  const { profile, dailyLogs, pointsHistory, saved } = app
  const social = user.providers.filter(name => PROVIDERS[name])

  const downloadAll = async () => {
    const backup = await buildBackup(app, user, account?.username)
    if (await saveFile(`lnbook-${todayKey()}.json`, JSON.stringify(backup, null, 2), 'application/json')) addToast('Your data was saved as a file', 'success')
  }

  const downloadLogs = async () => {
    const rows = Object.entries(dailyLogs).sort(([a], [b]) => a.localeCompare(b)).map(([day, log]) => [
      day, log.gymStatus, log.mood, log.waterGlasses || 0, log.steps || 0, log.wakeTime, log.sleepTime, pointsHistory[day] || 0,
    ])
    const csv = [['Date', 'Gym', 'Mood', 'Water', 'Steps', 'Wake', 'Sleep', 'Points'], ...rows].map(csvRow).join('\n')
    if (await saveFile(`lnbook-daily-logs-${todayKey()}.csv`, csv, 'text/csv')) addToast('Your daily logs were saved as a file', 'success')
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-2">
        <button id="account-back" onClick={() => navigate('/profile')} aria-label="Back to Profile" className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center flex-shrink-0" style={{ color: 'var(--text-primary)' }}>
          <ArrowLeft size={22} />
        </button>
        <h1 className="page-title">Account</h1>
      </header>

      <Group>
        {saved ? (
          <InfoRow id="account-sync" icon={CloudCheck} tint="var(--tint-tasks)" label="Everything is saved" sub="Sign in on any device to see it there" />
        ) : (
          <InfoRow id="account-sync" icon={CloudUpload} tint="var(--tint-steps)" label="Saving to your account…" sub="Your changes are safe on this device. Without internet, this waits until you’re online." />
        )}
      </Group>

      <Group title="Your details">
        <Row {...row('edit')} icon={User} tint="var(--tint-sleep)" label="Name, photo and body details" sub={profile?.displayName || user.displayName} />
        <Row {...row('username')} icon={AtSign} tint="var(--tint-mood)" label="Username" sub={account?.username ? `@${account.username}` : 'Not set'} />
        {user.hasPassword ? (
          <Row {...row('email')} icon={Mail} tint="var(--tint-water)" label="Email" sub={user.newEmail ? `${user.email}. Open the link we sent to change it to ${user.newEmail}.` : user.email} />
        ) : (
          <InfoRow id="account-email" icon={Mail} tint="var(--tint-water)" label="Email" sub={`${user.email}, from ${PROVIDERS[user.provider] ?? user.provider}`} />
        )}
        <Row {...row('phone')} icon={Phone} tint="var(--tint-tasks)" label="Mobile number" sub={account?.phone || 'Not added'} />
      </Group>

      <Group title="Signing in">
        <Row {...row('password')} icon={KeyRound} tint="var(--tint-steps)" label={user.hasPassword ? 'Change password' : 'Add a password'} sub={user.hasPassword ? 'Sign in with your email, username or number' : 'Then you can also sign in without Google or GitHub'} />
        <Row {...row('lock')} icon={Lock} tint="var(--tint-sleep)" label="App lock" sub={isAndroidApp ? 'Ask for a PIN or fingerprint when LNbook opens' : 'Ask for a PIN when LNbook opens'} value={lock ? 'On' : 'Off'} />
        {social.map(name => <InfoRow key={name} id={`account-${name}`} icon={User} tint="var(--tint-water)" label={PROVIDERS[name]} value="Connected" />)}
        <InfoRow id="account-device" icon={Smartphone} tint="var(--tint-mood)" label="This device" sub={`${deviceName()}${user.lastSignInAt ? `, signed in ${dayText(user.lastSignInAt)}` : ''}`} />
        <Row
          {...run('others', async () => { await logoutOthers(); addToast('Your other devices were logged out', 'success') }, 'Your other devices could not be logged out. Try again.')}
          icon={MonitorSmartphone} tint="var(--tint-tasks)" label="Log out other devices" sub="You stay logged in here"
        />
        <Row {...run('logout', logout, 'Could not log out. Try again.')} icon={LogOut} label="Log out" />
      </Group>

      <Group title="Your data">
        <Row {...run('export', downloadAll, 'Your data could not be saved. Check your internet and try again.')} icon={Download} tint="var(--tint-tasks)" label={busy === 'export' ? 'Getting your data…' : 'Download your data'} sub="Everything, as a backup file (JSON)" />
        <Row {...row('restore')} icon={RotateCcw} tint="var(--tint-water)" label="Restore a backup" sub="Put a downloaded file back" />
        <Row {...run('csv', downloadLogs, 'The file could not be saved. Try again.')} icon={Table} tint="var(--tint-steps)" label="Download daily logs" sub="Opens in Excel or Sheets (CSV)" />
      </Group>

      <Group title="Delete">
        <Row {...row('clear')} icon={Trash2} label="Delete all data" sub="Your account stays" danger />
        <Row {...row('delete')} icon={UserX} label="Delete account" sub="Your account and everything in it" danger />
      </Group>

      {Dialog && <Dialog onClose={() => setOpen(null)} addToast={addToast} />}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
