/** Profile.jsx — who you are, your settings, your data, and help. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Award, Bell, CircleHelp, Crown, Download, Dumbbell, FileText, KeyRound, LogOut, MessageSquare, MonitorSmartphone,
  Moon, RefreshCw, Share2, Shield, Sliders, Sparkles, Table, Target, Trash2, UserX,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { hasWidget as isAndroidApp } from '../hooks/useWidget'
import { loadRecords } from '../lib/account'
import appVersion from '../lib/appVersion.json'
import { checkForUpdate, openInstall, useInstall } from '../lib/install'
import { csvRow, saveFile, shareApp } from '../lib/phone'
import { BADGES, checkBadges } from '../lib/points'
import { getLast7Days, todayKey } from '../lib/storage'
import { CHANGES, feedbackLink } from '../lib/support'
import Achievements from '../components/profile/Achievements'
import { ChangePassword, DeleteAccount, EditProfile } from '../components/profile/Account'
import { Goals, Notifications, THEMES, Theme, Trackers, WorkoutTypes } from '../components/profile/Settings'
import Avatar from '../components/ui/Avatar'
import Modal from '../components/ui/Modal'
import { Group, Row } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const DIALOGS = {
  edit: EditProfile, password: ChangePassword, goals: Goals, workouts: WorkoutTypes, theme: Theme, trackers: Trackers,
  notifications: Notifications, news: WhatsNew, clear: DeleteData, account: DeleteAccount,
}
const PROVIDERS = { google: 'Google', github: 'GitHub', email: 'email and password' }

function StatBox({ value, label, tint }) {
  return (
    <div className="p-3" style={{ background: tint, borderRadius: 16, color: 'var(--text-primary)' }}>
      <p className="text-xl font-extrabold leading-tight">{value.toLocaleString()}</p>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{label}</p>
    </div>
  )
}

function WhatsNew({ onClose }) {
  return (
    <Modal isOpen onClose={onClose} title="What’s new">
      {CHANGES.map(({ version, items }) => (
        <section key={version}>
          <h3 className="text-base font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Version {version}</h3>
          <ul className="list-disc pl-5 space-y-1 text-[15px]" style={{ color: 'var(--text-secondary)' }}>
            {items.map(item => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ))}
    </Modal>
  )
}

function DeleteData({ onClose, addToast }) {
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

export default function Profile() {
  const navigate = useNavigate()
  const { user, profile: account, logout, logoutOthers } = useAuth()
  const app = useApp()
  const { settings, dailyLogs, habits, todos, totalPoints, pointsHistory, profile, pro } = app
  const { way: installWay, newVersion } = useInstall()
  const { toasts, addToast, removeToast } = useToast()
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(null)

  const earned = checkBadges(dailyLogs, habits, todos, totalPoints)
  const logs = Object.values(dailyLogs)
  const Dialog = DIALOGS[open]
  const row = (name) => ({ id: `profile-${name}`, onClick: () => setOpen(name) })

  /** Runs something slow behind a row, and says so when it fails. */
  const run = (name, work, problem) => ({
    id: `profile-${name}`,
    disabled: busy === name,
    onClick: async () => {
      setBusy(name)
      try { await work() } catch (err) { console.error(`[Profile] ${name}:`, err); addToast(problem, 'error') }
      setBusy(null)
    },
  })

  const downloadAll = async () => {
    const { fitnessLogs, weekGoals, plan, loveTracker, notifications } = app
    const data = {
      exportedAt: new Date().toISOString(),
      appVersion: appVersion.name,
      user: { displayName: user.displayName, username: account?.username, email: user.email, provider: user.provider },
      profile, dailyLogs, habits, todos, fitnessLogs, pointsHistory, weekGoals, plan, settings,
      loveTracker: { ...loveTracker, pin: undefined }, // no PIN hash in exported files
      earnedBadges: earned,
      notifications,
      ...await loadRecords(user.uid),
    }
    if (await saveFile(`lnbook-${todayKey()}.json`, JSON.stringify(data, null, 2), 'application/json')) addToast('Your data was saved as a file', 'success')
  }

  const downloadLogs = async () => {
    const rows = Object.entries(dailyLogs).sort(([a], [b]) => a.localeCompare(b)).map(([day, log]) => [
      day, log.gymStatus, log.mood, log.waterGlasses || 0, log.steps || 0, log.wakeTime, log.sleepTime, pointsHistory[day] || 0,
    ])
    const csv = [['Date', 'Gym', 'Mood', 'Water', 'Steps', 'Wake', 'Sleep', 'Points'], ...rows].map(csvRow).join('\n')
    if (await saveFile(`lnbook-daily-logs-${todayKey()}.csv`, csv, 'text/csv')) addToast('Your daily logs were saved as a file', 'success')
  }

  const update = async () => {
    if (await checkForUpdate()) openInstall()
    else addToast('You have the newest version', 'success')
  }

  return (
    <div className="space-y-6">
      <section className="glass-card p-5">
        <h1 className="sr-only">Profile</h1>
        <div className="flex items-center gap-4">
          <Avatar size={80} />
          <div className="flex-1 min-w-0">
            <p className="text-xl font-extrabold leading-tight truncate" style={{ color: 'var(--text-primary)' }}>{profile?.displayName || user.displayName}</p>
            {account?.username && <p className="text-[15px] truncate" style={{ color: 'var(--text-secondary)' }}>@{account.username}</p>}
            <p className="text-sm truncate" style={{ color: 'var(--text-secondary)' }}>{user.email}</p>
          </div>
        </div>
        <button {...row('edit')} className="glass-btn w-full mt-4 text-sm font-semibold">Edit profile</button>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          <StatBox value={totalPoints} label="Total points" tint="var(--tint-steps)" />
          <StatBox value={getLast7Days().reduce((sum, day) => sum + (pointsHistory[day] || 0), 0)} label="Points this week" tint="var(--tint-water)" />
          <StatBox value={logs.filter(l => l.gymStatus === 'done').length} label="Gym days" tint="var(--tint-tasks)" />
          {/* Days that only hold watch data weren't logged by the user */}
          <StatBox value={logs.filter(l => l.loggedAt).length} label="Days logged" tint="var(--tint-mood)" />
        </div>
      </section>

      <Group>
        <Row id="profile-plans" onClick={() => navigate('/plans')} icon={Crown} tint="var(--tint-steps)" label="Plans" value={pro.active ? 'Pro' : 'Free'} />
        <Row {...row('badges')} icon={Award} tint="var(--tint-mood)" label="Achievements" value={`${earned.length} of ${Object.keys(BADGES).length}`} />
      </Group>

      <Group title="App">
        <Row {...row('goals')} icon={Target} tint="var(--tint-steps)" label="Goals" sub="Steps, water, sleep and gym days" />
        <Row {...row('notifications')} icon={Bell} tint="var(--tint-tasks)" label="Notifications" value={settings.notificationsEnabled ? 'On' : 'Off'} />
        <Row {...row('theme')} icon={Moon} tint="var(--tint-sleep)" label="Theme" value={THEMES.find(t => t.val === (settings.theme || 'light'))?.label} />
        <Row {...row('trackers')} icon={Sliders} tint="var(--tint-water)" label="Trackers and sounds" />
        {settings.fitnessTrackerEnabled !== false && <Row {...row('workouts')} icon={Dumbbell} tint="var(--tint-steps)" label="Workout types" />}
      </Group>

      <Group title="Account and security">
        <Row {...row('password')} icon={KeyRound} tint="var(--tint-tasks)" label={user.hasPassword ? 'Change password' : 'Add a password'} sub={`You sign in with ${PROVIDERS[user.provider] ?? user.provider}`} />
        <Row
          {...run('others', async () => { await logoutOthers(); addToast('Your other devices were logged out', 'success') }, 'Your other devices could not be logged out. Try again.')}
          icon={MonitorSmartphone} tint="var(--tint-water)" label="Log out other devices" sub="You stay logged in here"
        />
      </Group>

      <Group title="Your data">
        <Row {...run('export', downloadAll, 'Your data could not be saved. Check your internet and try again.')} icon={Download} tint="var(--tint-tasks)" label={busy === 'export' ? 'Getting your data…' : 'Download your data'} sub="Everything, as a backup file (JSON)" />
        <Row {...run('csv', downloadLogs, 'The file could not be saved. Try again.')} icon={Table} tint="var(--tint-steps)" label="Download daily logs" sub="Opens in Excel or Sheets (CSV)" />
        <Row {...row('clear')} icon={Trash2} label="Delete all data" sub="Your account stays" danger />
        <Row {...row('account')} icon={UserX} label="Delete account" danger />
      </Group>

      <Group title="Help and about">
        <Row id="profile-help" onClick={() => navigate('/help')} icon={CircleHelp} tint="var(--tint-water)" label="Help" sub="Answers to common questions" />
        <Row id="profile-feedback" href={feedbackLink} icon={MessageSquare} tint="var(--tint-mood)" label="Send feedback" sub="Report a problem or suggest something" />
        <Row {...row('news')} icon={Sparkles} tint="var(--tint-steps)" label="What’s new" />
        <Row {...run('share', async () => { if (await shareApp() === 'copied') addToast('Link copied', 'success') }, 'The link could not be shared.')} icon={Share2} tint="var(--tint-tasks)" label="Share LNbook" />
        {installWay ? (
          <Row id="about-install" onClick={openInstall} icon={Download} tint="var(--tint-water)" label={installWay === 'update' ? `Update to ${newVersion}` : installWay === 'android' ? 'Get the Android app' : 'Install LNbook'} />
        ) : isAndroidApp && (
          <Row {...run('update', update, 'Couldn’t check for updates. Try again.')} icon={RefreshCw} tint="var(--tint-water)" label={busy === 'update' ? 'Checking…' : 'Check for updates'} />
        )}
        <Row id="profile-privacy" onClick={() => navigate('/privacy')} icon={Shield} label="Privacy policy" />
        <Row id="profile-terms" onClick={() => navigate('/terms')} icon={FileText} label="Terms" />
      </Group>

      <button
        id="profile-logout" disabled={busy === 'logout'} className="glass-btn w-full text-[15px] font-bold" style={{ color: 'var(--danger)' }}
        onClick={async () => {
          setBusy('logout')
          try { await logout() } catch (err) { addToast(err.message || 'Could not log out. Try again.', 'error'); setBusy(null) }
        }}
      >
        <LogOut size={18} aria-hidden="true" /> Log out
      </button>
      <p className="text-center text-sm" style={{ color: 'var(--text-secondary)' }}>LNbook {appVersion.name}, {isAndroidApp ? 'Android app' : 'website'}</p>

      {open === 'badges' && <Achievements earned={earned} onClose={() => setOpen(null)} />}
      {Dialog && <Dialog onClose={() => setOpen(null)} addToast={addToast} />}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
