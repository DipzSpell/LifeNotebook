/** Profile.jsx — the Settings page: you, what is connected, your settings, and help. Account.jsx has the rest of the account. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Award, Bell, Camera, CircleHelp, Crown, Download, Dumbbell, FileSpreadsheet, FileText, HeartPulse, ListTodo, LogOut, MessageSquare, Moon, RefreshCw, Share2, Shield, Sliders, Sparkles, Target, UserCog, Watch,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { hasWidget as isAndroidApp } from '../hooks/useWidget'
import { useRowAction } from '../hooks/useRowAction'
import { useWatch } from '../hooks/useWatch'
import appVersion from '../lib/appVersion.json'
import { checkForUpdate, openInstall, useInstall } from '../lib/install'
import { shareApp } from '../lib/phone'
import { BADGES, checkBadges } from '../lib/points'
import { getLast7Days } from '../lib/storage'
import { CHANGES, feedbackLink } from '../lib/support'
import Achievements from '../components/profile/Achievements'
import { EditProfile } from '../components/profile/Account'
import { Goals, Notifications, THEMES, Theme, Trackers, WorkoutTypes } from '../components/profile/Settings'
import Avatar from '../components/ui/Avatar'
import Modal from '../components/ui/Modal'
import { Group, Row } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const DIALOGS = { edit: EditProfile, goals: Goals, workouts: WorkoutTypes, theme: Theme, trackers: Trackers, notifications: Notifications, news: WhatsNew }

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

export default function Profile() {
  const navigate = useNavigate()
  const { user, profile: account, logout } = useAuth()
  const { settings, dailyLogs, habits, todos, totalPoints, pointsHistory, profile, pro, saved, gtasks, tasksSync, sheet, sheetSync, watch } = useApp()
  const fastrack = useWatch()
  const { way: installWay, newVersion } = useInstall()
  const { toasts, addToast, removeToast } = useToast()
  const [open, setOpen] = useState(null)
  const { busy, run } = useRowAction('profile', addToast)

  const earned = checkBadges(dailyLogs, habits, todos, totalPoints)
  const logs = Object.values(dailyLogs)
  const Dialog = DIALOGS[open]
  const row = (name) => ({ id: `profile-${name}`, onClick: () => setOpen(name) })

  const synced = (connected, sync) => (!connected ? 'Not connected' : pro.locked ? 'Needs Pro' : sync.error ? 'Didn’t sync' : 'Connected')

  const update = async () => {
    if (await checkForUpdate()) openInstall()
    else addToast('You have the newest version', 'success')
  }

  return (
    <div className="space-y-6">
      <section className="glass-card p-5">
        <h1 className="sr-only">Settings</h1>
        <div className="flex items-center gap-4">
          <button id="profile-photo" onClick={() => setOpen('edit')} aria-label="Change your photo" className="relative flex-shrink-0 rounded-full">
            <Avatar size={84} />
            <span aria-hidden="true" className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'var(--accent)', color: 'var(--on-accent)', border: '3px solid var(--bg-card)' }}><Camera size={14} /></span>
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-xl font-extrabold leading-tight truncate" style={{ color: 'var(--text-primary)' }}>{profile?.displayName || user.displayName}</p>
            {account?.username && <p className="text-[15px] truncate" style={{ color: 'var(--text-secondary)' }}>@{account.username}</p>}
            {user.createdAt && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Member since {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>}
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
        <Row id="profile-account" onClick={() => navigate('/account')} icon={UserCog} tint="var(--tint-water)" label="Account" sub={saved ? 'Email, password, devices and backup' : 'Saving your latest changes…'} />
        <Row id="profile-plans" onClick={() => navigate('/plans')} icon={Crown} tint="var(--tint-steps)" label="Plans" value={pro.active ? 'Pro' : 'Free'} />
        <Row {...row('badges')} icon={Award} tint="var(--tint-mood)" label="Achievements" value={`${earned.length} of ${Object.keys(BADGES).length}`} />
      </Group>

      <Group title="Connections">
        <Row id="connect-google-tasks" onClick={() => navigate('/google-tasks')} icon={ListTodo} tint="var(--tint-tasks)" label="Google Tasks" value={synced(gtasks, tasksSync)} />
        <Row id="connect-sheet" onClick={() => navigate('/sheet')} icon={FileSpreadsheet} tint="var(--tint-steps)" label="Google Sheet" sub="Also upload and download Excel" value={synced(sheet, sheetSync)} />
        <Row id="connect-watch" onClick={() => navigate('/watch')} icon={Watch} tint="var(--tint-sleep)" label="Fastrack watch" value={!isAndroidApp ? 'In the Android app' : fastrack.state === 'connected' ? 'Connected' : 'Not connected'} />
        <Row id="connect-health" onClick={() => navigate('/health-sync')} icon={HeartPulse} tint="var(--tint-mood)" label="Health data" sub="Health Connect and Bluetooth" value={watch.connected ? 'Connected' : 'Not connected'} />
      </Group>

      <Group title="App">
        <Row {...row('goals')} icon={Target} tint="var(--tint-steps)" label="Goals" sub="Steps, water, sleep and gym days" />
        <Row {...row('notifications')} icon={Bell} tint="var(--tint-tasks)" label="Notifications" value={settings.notificationsEnabled ? 'On' : 'Off'} />
        <Row {...row('theme')} icon={Moon} tint="var(--tint-sleep)" label="Theme" value={THEMES.find(t => t.val === (settings.theme || 'light'))?.label} />
        <Row {...row('trackers')} icon={Sliders} tint="var(--tint-water)" label="Trackers and sounds" />
        {settings.fitnessTrackerEnabled !== false && <Row {...row('workouts')} icon={Dumbbell} tint="var(--tint-steps)" label="Workout types" />}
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

      <button {...run('logout', logout, 'Could not log out. Try again.')} className="glass-btn w-full text-[15px] font-bold" style={{ color: 'var(--danger)' }}>
        <LogOut size={18} aria-hidden="true" /> Log out
      </button>
      <p className="text-center text-sm" style={{ color: 'var(--text-secondary)' }}>LNbook {appVersion.name}, {isAndroidApp ? 'Android app' : 'website'}</p>

      {open === 'badges' && <Achievements earned={earned} onClose={() => setOpen(null)} />}
      {Dialog && <Dialog onClose={() => setOpen(null)} addToast={addToast} />}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
