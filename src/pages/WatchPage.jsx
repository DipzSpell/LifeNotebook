/** WatchPage.jsx — a Fastrack watch that is connected straight to LNbook. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity, AlarmClock, Battery, BatteryCharging, Bell, BellOff, Bluetooth, BluetoothConnected, CalendarClock, CloudSun, Contact, Copy, Droplets, Flame, Footprints, GlassWater,
  Hand, HeartPulse, Link2Off, MessageSquareReply, Moon, Palette, Phone, PhoneCall, RefreshCw, Ruler, Siren, Sun, Timer, TriangleAlert, Vibrate, Watch, Wind, Armchair, LayoutGrid,
} from 'lucide-react'
import { useBand } from '../hooks/useBand'
import { useWatch } from '../hooks/useWatch'
import { connectBand } from '../lib/band'
import { dateKey } from '../lib/storage'
import {
  allowAnswer, disconnectWatch, goLive, isWatchSupported, measure, openBluetoothSettings, openNoticeSettings, pairForCalls, setOnPhone, syncWatch, tellWatch,
} from '../lib/watchLink'
import { SITE, WATCH_APK } from '../lib/install'
import { workoutName } from '../lib/watchRecords'
import { SETTINGS, stateText } from '../lib/watchSettings'
import { ContactsSheet, RemindersSheet, RepliesSheet, SettingSheet, WeatherSheet } from '../components/watch/WatchForms'
import FaceSheet from '../components/watch/FaceSheet'
import WatchSearch from '../components/watch/WatchSearch'
import Modal from '../components/ui/Modal'
import Section from '../components/ui/Section'
import { Group, InfoRow, Row, SwitchRow } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const TEXT = { color: 'var(--text-secondary)' }
const ICONS = {
  heart: HeartPulse, oxygen: Droplets, stress: Wind, highHeart: TriangleAlert, sit: Armchair, drink: GlassWater, quiet: BellOff, raise: Hand,
  buzz: Vibrate, bright: Sun, screenTime: Timer, units: Ruler, sos: Siren,
}
const FIND = 10
const STOP_FINDING = 11

// Before it is clear which kind of watch it is, band.js is in charge of it
const FIRST_LOOK = {
  connecting: 'Connecting…', failed: stateText({ state: 'failed' }),
  noHeart: 'This watch answers only its own app. See Health for what it can share.', connected: 'This watch shares only its heart rate. See Health.',
}

function Head({ watch, attempt, onSearch }) {
  const band = useBand()
  const looking = watch.state === 'off' && FIRST_LOOK[band.state]
  const { state, name, battery, charging, syncing } = watch
  const on = state === 'connected'
  const active = on || state === 'waiting' || state === 'connecting' || state === 'confirm'
  const [finding, setFinding] = useState(false)
  const find = () => attempt(async () => {
    await tellWatch('device', { value: finding ? STOP_FINDING : FIND })
    setFinding(!finding)
  })

  return (
    <section className="p-4 sm:p-5" style={{ background: 'var(--tint-tasks)', borderRadius: 20, color: 'var(--text-primary)' }}>
      <div className="flex items-center gap-3">
        <span className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--bg-elevated)' }}>{on ? <BluetoothConnected size={24} /> : <Watch size={24} />}</span>
        <div className="flex-1 min-w-0" role="status">
          <h2 className="text-lg font-bold truncate">{(active && name) || 'Connect your watch'}</h2>
          <p id="watch-state" className="text-[15px] leading-snug">{looking || stateText(watch)}</p>
        </div>
        {on && battery >= 0 && <span className="flex items-center gap-1 text-[15px] font-bold flex-shrink-0">{charging ? <BatteryCharging size={20} /> : <Battery size={20} />}{battery}%</span>}
      </div>
      {!active && band.state !== 'connecting' && (
        <>
          <p className="text-[15px] mt-3">First disconnect the watch in the Fastrack app, or turn that app off: a watch talks to one app at a time.</p>
          <button id="watch-search" onClick={onSearch} className="glass-btn glass-btn-accent w-full mt-3 text-[15px] font-bold"><Bluetooth size={18} /> Search for my watch</button>
        </>
      )}
      {on && (
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button id="watch-sync" disabled={syncing} onClick={() => attempt(syncWatch)} className="glass-btn glass-btn-accent text-sm font-bold"><RefreshCw size={18} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Syncing…' : 'Sync now'}</button>
          <button id="watch-find" aria-pressed={finding} onClick={find} className="glass-btn text-sm font-bold"><Vibrate size={18} /> {finding ? 'Stop' : 'Find watch'}</button>
        </div>
      )}
    </section>
  )
}

const hours = (h) => `${Math.floor(h)}h ${Math.round(h % 1 * 60)}m`

function Numbers({ watch, attempt }) {
  const { records, live, state } = watch
  const [measuring, setMeasuring] = useState(null)
  const day = records.days[dateKey(new Date())] || {}
  const on = state === 'connected'
  const most = (k) => Math.max(day[k] || 0, live?.[k] || 0)
  const sensors = [
    ['heart', HeartPulse, 'Heart rate', 'bpm', 'var(--tint-sleep)', live?.heart || day.heart?.last, day.heart && `${day.heart.min} to ${day.heart.max} today`],
    ['oxygen', Droplets, 'Blood oxygen', '%', 'var(--tint-water)', day.oxygen?.last, day.oxygen && `${day.oxygen.average}% on average`],
    ['stress', Wind, 'Stress', '', 'var(--tint-mood)', day.stress?.last, day.stress && `${day.stress.average} on average`],
  ]
  const start = (kind) => attempt(async () => {
    setMeasuring(kind)
    try { await measure(kind) } finally { setMeasuring(null) }
  })

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[[Footprints, 'Steps', most('steps').toLocaleString(), 'var(--tint-steps)'], [Flame, 'Calories', `${most('calories').toLocaleString()} kcal`, 'var(--tint-sleep)'],
          [Activity, 'Distance', `${(most('distance') / 1000).toFixed(2)} km`, 'var(--tint-tasks)'], [Moon, 'Sleep', day.sleep ? hours(day.sleep.hours) : '–', 'var(--tint-water)']].map(([Icon, label, value, tint]) => (
          <div key={label} className="p-4" style={{ background: tint, borderRadius: 18, color: 'var(--text-primary)' }}>
            <Icon size={20} aria-hidden="true" /><p className="text-xl font-bold mt-2">{value}</p><p className="text-sm">{label}</p>
          </div>
        ))}
      </div>
      <Group title="Measured on your wrist">
        {sensors.map(([kind, Icon, label, unit, tint, value, sub]) => (
          <div key={kind} className="flex items-center gap-3 px-4 py-2.5 min-h-[64px]">
            <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: tint }}><Icon size={18} aria-hidden="true" /></span>
            <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold">{label}</span><span className="block text-sm" style={TEXT}>{measuring === kind ? 'Keep your arm still…' : sub || 'Nothing today'}</span></span>
            {value > 0 && <b className="text-lg flex-shrink-0">{value}{unit && <small className="text-sm font-normal"> {unit}</small>}</b>}
            {on && <button id={`measure-${kind}`} aria-label={`Measure ${label.toLowerCase()}`} disabled={measuring !== null} onClick={() => start(kind)} className="glass-btn px-3 text-sm flex-shrink-0">{measuring === kind ? <RefreshCw size={16} className="animate-spin" /> : 'Measure'}</button>}
          </div>
        ))}
        {day.resting > 0 && <InfoRow icon={HeartPulse} label="Resting heart rate" value={`${day.resting} bpm`} />}
      </Group>
      {day.sleep && (
        <Section icon={Moon} title="Last night" note={`${day.sleep.sleepTime} to ${day.sleep.wakeTime}`}>
          <dl className="grid grid-cols-4 gap-2 text-center">
            {[['Deep', 'deep'], ['Light', 'light'], ['REM', 'rem'], ['Awake', 'awake']].map(([label, k]) => <div key={k}><dd className="text-[15px] font-bold">{hours(day.sleep[k] / 60)}</dd><dt className="text-sm" style={TEXT}>{label}</dt></div>)}
          </dl>
        </Section>
      )}
      {day.workouts && (
        <Group title="Workouts today">
          {day.workouts.map(w => <InfoRow key={w.at} icon={Activity} label={workoutName(w.type)} value={`${w.minutes} min`}
            sub={[w.distance > 0 && `${(w.distance / 1000).toFixed(2)} km`, w.calories > 0 && `${w.calories} kcal`, w.heart > 0 && `${w.heart} bpm`].filter(Boolean).join(', ')} />)}
        </Group>
      )}
      <p className="text-sm px-1" style={TEXT}>A watch is not a medical device. Ask a doctor about numbers that worry you.</p>
    </>
  )
}

/** Android opens its own list for this; nobody finds the way back without being told. */
function AccessSheet({ onClose, attempt }) {
  return (
    <Modal isOpen onClose={onClose} title="Allow notifications" size="sm">
      <ol className="list-decimal pl-5 space-y-2 text-[15px]">
        <li>Android opens a list. Choose <b>LNbook</b> and turn it on.</li>
        <li>Come back here. New notifications then show on your watch.</li>
      </ol>
      <p className="text-sm" style={TEXT}>Is it grey, or does it say “Restricted setting”? Open your phone’s Settings, Apps, LNbook, tap the three dots at the top and choose “Allow restricted settings”. Then try again.</p>
      <p className="text-sm" style={TEXT}>LNbook passes notifications only to your watch. It doesn’t save them or send them anywhere else.</p>
      <button id="notices-open" onClick={() => attempt(async () => { await openNoticeSettings(); onClose() })} className="glass-btn glass-btn-accent w-full text-[15px] font-bold">Open settings</button>
    </Modal>
  )
}

function AppsSheet({ apps, onClose, attempt }) {
  return (
    <Modal isOpen onClose={onClose} title="Apps" size="sm">
      {apps.length ? <Group>{[...apps].sort((a, b) => a.name.localeCompare(b.name)).map(a => <SwitchRow key={a.id} label={a.name} value={a.on} onChange={on => attempt(() => setOnPhone({ app: a.id, on }))} />)}</Group>
        : <p className="text-[15px]">An app shows up here after its first notification. You can then turn it off for the watch.</p>}
    </Modal>
  )
}

export default function WatchPage() {
  const watch = useWatch()
  const { state, notices, callerNames, canRead, mayRead, mayAnswer, calls, callNotes, stay, town, apps } = watch
  const { toasts, addToast, removeToast } = useToast()
  const [sheet, setSheet] = useState(null)
  const on = state === 'connected'
  const close = () => setSheet(null)
  const done = (text) => { close(); addToast(text, 'success') }
  const attempt = (work) => work().catch(err => addToast(err.message, 'error', 5000))

  // The sensor runs only while someone looks
  useEffect(() => {
    if (!on) return
    const look = () => goLive(document.visibilityState === 'visible')
    look()
    document.addEventListener('visibilitychange', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
      goLive(false)
    }
  }, [on])

  if (!isWatchSupported) {
    return (
      <div className="space-y-4">
        <h1 className="page-title">My watch</h1>
        <Section icon={Watch} title="Only in the Android app">
          <p className="text-[15px]">A website can’t stay connected to a watch. Install LNbook on your Android phone and open this page there. What it syncs shows up here too.</p>
          <Link to="/health-sync" className="glass-btn inline-flex px-4 mt-3 text-sm">Back to Health</Link>
        </Section>
      </div>
    )
  }

  const setNotices = (name) => (value) => attempt(async () => {
    await setOnPhone({ [name]: value })
    if (value && !mayRead) setSheet('access')
  })
  const pair = () => attempt(async () => {
    await pairForCalls()
    addToast('Agree to pairing on your phone and watch', 'info', 6000)
  })
  const copyCalls = () => attempt(async () => {
    await navigator.clipboard.writeText(callNotes)
    addToast('Copied. Paste it in a message to us.', 'success')
  })
  const setting = (id) => <Row key={id} id={`watch-set-${id}`} icon={ICONS[id]} label={SETTINGS[id].label} sub={SETTINGS[id].sub} onClick={() => setSheet(id)} />

  return (
    <div className="space-y-5">
      <h1 className="page-title">My watch</h1>
      <Head watch={watch} attempt={attempt} onSearch={() => setSheet('search')} />
      {(state !== 'off' || watch.lastSync) && <Numbers watch={watch} attempt={attempt} />}

      {on && (
        <>
          <Group title="Notifications and calls">
            {canRead === false ? (
              <div className="px-4 py-3 text-[15px]">
                <p>This version of LNbook can’t show notifications and calls on the watch. The watch version can. Your data stays as it is.</p>
                <a id="watch-version" href={`${SITE}/${WATCH_APK}`} className="glass-btn inline-flex px-4 mt-3 text-sm">Get the watch version</a>
                <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>Play Protect may block it, because it can read notifications.</p>
              </div>
            ) : <>
            <SwitchRow id="watch-notices" icon={Bell} label="Notifications on the watch" sub={notices && !mayRead ? 'Not allowed yet' : undefined} value={Boolean(notices)} onChange={setNotices('notices')} />
            <SwitchRow id="watch-callers" icon={Phone} label="Show who is calling" sub={callerNames && !mayRead ? 'Not allowed yet' : undefined} value={Boolean(callerNames)} onChange={setNotices('callerNames')} />
            {(notices || callerNames) && !mayRead && <Row id="watch-allow" icon={TriangleAlert} tint="var(--tint-mood)" label="Allow notifications" sub="Android needs your OK once" onClick={() => setSheet('access')} />}
            {callerNames && (mayAnswer ? null : <Row id="watch-answer" icon={PhoneCall} label="Answer and end calls from the watch" sub="Allow phone calls" onClick={() => attempt(allowAnswer)} />)}
            </>}
            <Row id="watch-pair" icon={BluetoothConnected} label="Talk on the watch" sub={calls ? 'Paired. Turn calls on or off in Bluetooth settings.' : 'Pair its speaker and microphone'} value={calls ? 'On' : undefined} onClick={calls ? () => attempt(openBluetoothSettings) : pair} />
            {canRead !== false && callerNames && callNotes && <Row id="watch-call-notes" icon={Copy} label="A call went wrong?" sub="Copy what happened, without names or numbers" onClick={copyCalls} />}
            {canRead !== false && notices && <Row icon={LayoutGrid} label="Apps" value={`${apps.filter(a => a.on).length} on`} onClick={() => setSheet('apps')} />}
            <Row id="watch-replies" icon={MessageSquareReply} label="Quick replies" onClick={() => setSheet('replies')} />
            <Row id="watch-contacts" icon={Contact} label="Contacts" onClick={() => setSheet('contacts')} />
            {setting('sos')}
          </Group>

          <Group title="Reminders">
            <Row id="watch-alarms" icon={AlarmClock} label="Alarms" onClick={() => setSheet('alarms')} />
            <Row id="watch-events" icon={CalendarClock} label="Event reminders" onClick={() => setSheet('events')} />
            {['drink', 'sit'].map(setting)}
          </Group>
          <Group title="Health">{['heart', 'oxygen', 'stress', 'highHeart'].map(setting)}</Group>
          <Group title="Watch">
            <Row id="watch-face" icon={Palette} label="Watch face" sub="Make your own, with a photo if you like" onClick={() => setSheet('face')} />
            <Row id="watch-weather" icon={CloudSun} label="Weather" value={town?.name || 'Off'} onClick={() => setSheet('weather')} />
            {['quiet', 'raise', 'buzz', 'bright', 'screenTime', 'units'].map(setting)}
          </Group>
          <p className="text-sm px-1" style={TEXT}>Watch updates are only in the Fastrack app.</p>
        </>
      )}

      {state !== 'off' && state !== 'failed' && state !== 'declined' && state !== 'unsupported' && (
        <Group title="Connection">
          <SwitchRow id="watch-stay" icon={Bluetooth} label="Stay connected" sub="Also while LNbook is closed, for notifications and calls" value={stay !== false} onChange={value => attempt(() => setOnPhone({ stay: value }))} />
          <Row id="watch-disconnect" icon={Link2Off} danger label="Disconnect" sub="Your synced data stays" onClick={() => attempt(disconnectWatch)} />
        </Group>
      )}

      {sheet === 'search' && <WatchSearch onClose={close} onChoose={one => { close(); attempt(() => connectBand(one)) }} />}
      {sheet === 'access' && <AccessSheet onClose={close} attempt={attempt} />}
      {sheet === 'apps' && <AppsSheet apps={apps} onClose={close} attempt={attempt} />}
      {sheet === 'face' && <FaceSheet onClose={close} done={done} />}
      {sheet === 'replies' && <RepliesSheet onClose={close} done={done} />}
      {sheet === 'contacts' && <ContactsSheet onClose={close} done={done} />}
      {sheet === 'weather' && <WeatherSheet town={town} onClose={close} done={done} />}
      {(sheet === 'alarms' || sheet === 'events') && <RemindersSheet key={sheet} alarm={sheet === 'alarms'} onClose={close} />}
      {SETTINGS[sheet] && <SettingSheet key={sheet} id={sheet} onClose={close} done={done} />}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
