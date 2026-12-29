/** FirstDay.jsx — the guide a new account sees once: habits, reminders, a widget. Help opens it again. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChartColumn, CircleCheck, Download, Flame, Menu, Moon, Plus, Sun } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useNotificationSetup } from '../hooks/useNotificationSetup'
import { addWidgetToHome, hasWidget } from '../hooks/useWidget'
import { habitActions, habitChoices } from '../lib/firstDay'
import { isSnoozed, openInstall, snooze, useInstall } from '../lib/install'
import { isNative } from '../lib/notifications'
import widgetPicture from '../assets/widgets/today.png'
import CheckCircle from './ui/CheckCircle'
import { Group, InfoRow, SwitchRow } from './ui/SettingsList'
import Toast, { useToast } from './ui/Toast'
import Logo from './Logo'

const MAIN = 'glass-btn glass-btn-accent flex-1 min-h-[52px] text-base font-bold'
const SIDE = 'glass-btn flex-1 min-h-[52px] text-base font-semibold'

function Screen({ title, text, buttons, children }) {
  const heading = useRef(null)
  // A new step starts at its top, also for screen readers
  useEffect(() => { window.scrollTo(0, 0); heading.current.focus({ preventScroll: true }) }, [])
  return (
    <>
      <div className="flex-1 space-y-5 pb-6">
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-[28px] font-extrabold leading-tight outline-none">{title}</h1>
          <p className="text-base mt-1.5" style={{ color: 'var(--text-secondary)' }}>{text}</p>
        </div>
        {children}
      </div>
      <div className="sticky bottom-0 flex gap-3 pt-3 pb-safe" style={{ background: 'var(--bg-base)' }}>{buttons}</div>
    </>
  )
}

function HabitsStep({ guide, onNext, onEnd }) {
  const { habits, dispatch } = useApp()
  const choices = habitChoices(habits, guide.again)
  // A new account already has a few habits; they count as chosen only once this step is done
  const [picked, setPicked] = useState(() => new Set(choices.filter(c => c.fixed || (guide.picked && habits[c.id])).map(c => c.id)))
  const [own, setOwn] = useState('')

  const toggle = (id) => setPicked(old => {
    const next = new Set(old)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const next = (e) => {
    e.preventDefault()
    habitActions(habits, guide.again, picked, own).forEach(dispatch)
    onNext({ picked: true })
  }

  return (
    <form onSubmit={next} className="flex-1 flex flex-col">
      <Screen
        title="What do you want to do every day?" text="Two or three are enough to start with. You can change them any time."
        buttons={<>
          <button type="button" id="guide-skip" onClick={onEnd} className={SIDE}>{guide.again ? 'Close' : 'Skip guide'}</button>
          <button type="submit" id="guide-habits-next" disabled={!picked.size && !own.trim()} className={MAIN}>Next</button>
        </>}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {choices.map(({ id, name, icon, fixed }) => {
            const on = picked.has(id)
            return (
              <button
                key={id} type="button" id={`guide-${id}`} role="checkbox" aria-checked={on} disabled={fixed} onClick={() => toggle(id)}
                className="glass-card scroll-mb-28 flex flex-col gap-2 p-3 text-left"
                style={{ boxShadow: on ? 'inset 0 0 0 2px var(--accent)' : undefined }}
              >
                <span className="w-full flex items-center justify-between" aria-hidden="true">
                  <span className="text-2xl leading-none">{icon}</span>
                  <CheckCircle checked={on} size={24} />
                </span>
                <span className="w-full text-[15px] font-semibold leading-snug break-words">{name}</span>
                {fixed && <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>You have this</span>}
              </button>
            )
          })}
        </div>
        <div>
          <label htmlFor="guide-own" className="section-label block mb-1.5">Something else</label>
          <input id="guide-own" type="text" maxLength={60} autoComplete="off" placeholder="e.g. Practise guitar" value={own} onChange={e => setOwn(e.target.value)} className="glass-input scroll-mb-28" />
        </div>
      </Screen>
    </form>
  )
}

const REMINDERS = [
  { key: 'morningReminder', icon: Sun, tint: 'var(--tint-steps)', label: 'Morning', sub: 'At 8 AM, to start your day' },
  { key: 'eveningReminder', icon: Moon, tint: 'var(--tint-sleep)', label: 'Evening', sub: 'At 9 PM, to fill in your day' },
  { key: 'streakAlert', icon: Flame, tint: 'var(--tint-mood)', label: 'Streaks', sub: 'At 8 PM, when one is about to break' },
]

function RemindersStep({ onNext, addToast }) {
  const { settings } = useApp()
  const { permission, enable, problem } = useNotificationSetup(addToast)
  const [on, setOn] = useState(() => settings.notificationsEnabled
    ? Object.fromEntries(REMINDERS.map(({ key }) => [key, !!settings[key]]))
    : { morningReminder: false, eveningReminder: true, streakAlert: true })
  const [asking, setAsking] = useState(false)
  const blocked = permission === 'denied' || permission === 'unsupported'

  const turnOn = async () => {
    setAsking(true)
    const done = await enable('Reminders are on', on)
    if (done) onNext()
    else setAsking(false)
  }

  return (
    <Screen
      title="Shall we remind you?" text={isNative ? 'Reminders arrive even when the app is closed.' : 'In a browser, reminders arrive only while LNbook is open. The Android app sends them even when it is closed.'}
      buttons={blocked ? <button id="guide-reminders-next" onClick={() => onNext()} className={MAIN}>Next</button> : <>
        <button id="guide-reminders-skip" onClick={() => onNext()} className={SIDE}>Not now</button>
        <button id="guide-reminders-on" onClick={turnOn} disabled={asking || !Object.values(on).some(Boolean)} className={MAIN}>Turn on</button>
      </>}
    >
      {blocked ? <p id="guide-reminders-blocked" className="glass-card p-4 text-[15px]">{problem}</p> : (
        <Group>
          {REMINDERS.map(({ key, ...row }) => (
            <SwitchRow key={key} id={`guide-${key}`} {...row} value={on[key]} onChange={value => setOn(old => ({ ...old, [key]: value }))} />
          ))}
        </Group>
      )}
    </Screen>
  )
}

function WidgetStep({ onNext, onGetApp, addToast }) {
  const [asked, setAsked] = useState(false)
  const add = async () => {
    if (await addWidgetToHome('today').catch(() => false)) setAsked(true)
    else addToast('Your home screen doesn’t allow this. Hold an empty spot on it, tap Widgets and look for LNbook.', 'info', 8000)
  }
  return (
    <Screen
      title="Put today on your home screen" text="Tick off habits, tasks and water without opening the app."
      buttons={asked ? <button id="guide-widget-next" onClick={() => onNext()} className={MAIN}>Next</button> : <>
        <button id="guide-widget-skip" onClick={() => onNext()} className={SIDE}>Not now</button>
        {hasWidget
          ? <button id="guide-widget-add" onClick={add} className={MAIN}><Plus size={20} aria-hidden="true" /> Add widget</button>
          : <button id="guide-widget-app" onClick={onGetApp} className={MAIN}><Download size={20} aria-hidden="true" /> Get the app</button>}
      </>}
    >
      <img src={widgetPicture} alt="The Today widget, with tasks, habits and water" className="w-[300px] max-w-full mx-auto" />
      <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
        {hasWidget ? 'There are more to choose from in More → Widgets.' : 'Widgets need the LNbook Android app. Sign in there with the same account, and you can add this widget right away.'}
      </p>
    </Screen>
  )
}

function ReadyStep({ onEnd }) {
  return (
    <Screen title="You’re ready" text="This is all there is to do each day." buttons={<button id="guide-start" onClick={onEnd} className={MAIN}>Start my day</button>}>
      <Group>
        <InfoRow icon={CircleCheck} tint="var(--tint-tasks)" label="Tap a habit when it’s done" sub="Everything for the day is on Today, one tap each" />
        <InfoRow icon={Flame} tint="var(--tint-mood)" label="Missed a day? No problem" sub="Each habit has two streak freezes a month" />
        <InfoRow icon={ChartColumn} tint="var(--tint-water)" label="Look back on Sunday" sub="Your weekly review shows how it went" />
        <InfoRow icon={Menu} tint="var(--tint-sleep)" label="Find the rest in the menu" sub="Tasks, fitness, journal, watch and more" />
      </Group>
    </Screen>
  )
}

function Guide({ guide }) {
  const { dispatch } = useApp()
  const navigate = useNavigate()
  const { way } = useInstall()
  const { toasts, addToast, removeToast } = useToast()

  const steps = ['habits', 'reminders', ...(hasWidget || way === 'android' ? ['widget'] : []), 'ready']
  // The step may have been saved on a device that has one more
  const at = steps.includes(guide.step) ? steps.indexOf(guide.step) : steps.length - 1
  const step = steps[at]

  const save = (payload) => dispatch({ type: 'SET_GUIDE', payload })
  const go = (index, extra) => save({ ...guide, ...extra, app: false, step: steps[index] })
  const next = (extra) => go(at + 1, extra)
  const end = () => {
    // Not straight on to the question about installing
    if (!hasWidget && !isSnoozed()) snooze(1)
    navigate('/dashboard', { replace: true })
    save(null)
  }
  const getApp = () => {
    navigate('/dashboard', { replace: true })
    save({ ...guide, app: true })
    openInstall()
  }

  // Also the phone's back button; see lnBack in phone.js
  const backRef = useRef(null)
  useEffect(() => { backRef.current = () => { if (at > 0) go(at - 1); else if (guide.again) end() } })
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') backRef.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div id="first-day" role="dialog" aria-modal="true" aria-label="Getting started" data-first={(at === 0 && !guide.again) || undefined} style={{ background: 'var(--bg-base)', color: 'var(--text-primary)' }}>
      <div className="min-h-dvh max-w-xl mx-auto px-4 pt-safe flex flex-col">
        <div className="flex items-center gap-3 py-4">
          {at > 0
            ? <button id="guide-back" onClick={() => go(at - 1)} aria-label="Back" className="glass-btn w-11 flex-shrink-0"><ArrowLeft size={20} /></button>
            : <Logo size={44} className="rounded-2xl flex-shrink-0" />}
          <div role="img" aria-label={`Step ${at + 1} of ${steps.length}`} className="flex-1 flex gap-1.5">
            {steps.map((name, i) => <span key={name} className="flex-1 h-1.5 rounded-full" style={{ background: i <= at ? 'var(--accent)' : 'var(--bg-glass)' }} />)}
          </div>
        </div>
        {step === 'habits' && <HabitsStep guide={guide} onNext={next} onEnd={end} />}
        {step === 'reminders' && <RemindersStep onNext={next} addToast={addToast} />}
        {step === 'widget' && <WidgetStep onNext={next} onGetApp={getApp} addToast={addToast} />}
        {step === 'ready' && <ReadyStep onEnd={end} />}
      </div>
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}

/** The guide in place of the pages while there is one to show. */
export default function FirstDay({ children }) {
  const { guide } = useApp()
  return guide && (hasWidget || !guide.app) ? <Guide guide={guide} /> : children
}
