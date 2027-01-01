/** Widgets.jsx — add the Android home screen widgets, or say what is needed for them. */
import { useEffect, useState } from 'react'
import { Download, Lock, Plus, Smartphone } from 'lucide-react'
import { SIZES, WIDGETS, addWidgetToHome, hasWidget } from '../hooks/useWidget'
import { hasExactAlarms, openExactAlarmSettings } from '../lib/notifications'
import { FREE_WIDGETS } from '../lib/plans'
import { useApp } from '../context/AppContext'
import { Link } from 'react-router-dom'
import { openInstall, useInstall } from '../lib/install'
import Section from '../components/ui/Section'
import Toast, { useToast } from '../components/ui/Toast'

const PICTURES = import.meta.glob('../assets/widgets/*.{png,webp}', { eager: true, import: 'default' })
const picture = (widget, size) => PICTURES[size === 'medium' ? `../assets/widgets/${widget}.png` : `../assets/widgets/${widget}-${size}.webp`]

const ABOUT = {
  today: {
    text: 'Tap a habit once for done, again for missed, and a third time to clear it.',
    small: 'The next tasks and habits.', medium: 'Tasks, habits and water.', large: 'Your next task, how far you are, and a longer list with water.',
  },
  tasks: { text: 'Tap a task to tick it off.', small: 'The first few tasks.', medium: 'Late, today’s and coming tasks.', large: 'A longer list of late, today’s and coming tasks.' },
  water: { text: 'One tap adds a glass.', small: 'A glass that fills up as you drink.', medium: 'The glass, and how much is left.', large: 'Also how much you drank each day this week.' },
  streak: { small: 'Your longest running streak.', medium: 'The longest one, and the next few.', large: 'All your running streaks that fit.' },
  week: { small: 'How full each day of this week was.', medium: 'How full each day was, with larger bars.', large: 'Also how often you did each habit this week.' },
  habits: { small: 'Only the month, with how full each day was.', medium: 'The month and your average.', large: 'The month, your average, this week, and how often you did each habit.' },
  gym: { small: 'Only the month, with your gym days in green.', medium: 'The month, with a button for today.', large: 'The month, this week, today’s plan and the button.' },
  study: { small: 'How long you studied today, and until when the timer runs.', medium: 'Also how long you studied each day this week.', large: 'Today, this week, and the time for each subject.' },
  focus: { text: 'Start, take a break or stop without opening the app. The length and the break come from the Study settings.', small: 'The time, and the buttons.', medium: 'The running clock, the subject and larger buttons.', large: 'Also how long you studied each day this week.' },
  goal: { small: 'A ring that fills up to your daily goal.', medium: 'The ring, and a little notebook that studies, rests and celebrates with you.', large: 'The same, larger.' },
  subjects: { small: 'How today’s study time is split, as a ring.', medium: 'The ring, with the time for each subject.', large: 'A larger ring, and more subjects below it.' },
  studymonth: { small: 'The month, with a ring for each day that fills up to your goal.', medium: 'The same with its name.', large: 'Also the hours this month, and on how many days you reached the goal.' },
  mistakes: { small: 'Only the month, with your mistake days in red.', medium: 'The month and how many, with a button to add one or undo it.', large: 'The month, the last six months, the days since the last one, and the buttons.' },
  life: { text: 'Set your birthday in More → Life calendar.', small: 'Your life in weeks, one dot for each.', medium: 'The same with larger dots.', large: 'The largest dots, with a title.' },
  year: { text: 'A new dot every night.', small: 'Every day of this year, one dot for each.', medium: 'The same with larger dots.', large: 'The largest dots, with the year.' },
  deadline: { text: 'It shows your next date in More → Countdowns.', small: 'Every day until your goal, one dot for each.', medium: 'The same with larger dots.', large: 'The largest dots.' },
  countdown: { text: 'Add the dates in More → Countdowns.', small: 'Days left until one date.', medium: 'One large, and the next ones beside it.', large: 'One large, and more dates below it.' },
}

/** The clock of the Focus timer needs an alarm at the exact end; without it the widget shows until when. */
function ExactAlarmHint() {
  const [allowed, setAllowed] = useState(true)
  useEffect(() => {
    const check = () => { hasExactAlarms().then(setAllowed).catch(() => {}) }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])
  if (allowed) return null
  return (
    <p id="focus-exact" className="text-sm" style={{ color: 'var(--text-secondary)' }}>
      For a running clock on the widget, <button type="button" className="font-semibold underline" onClick={openExactAlarmSettings}>allow “Alarms &amp; reminders”</button>. Until then it shows when the time is up.
    </p>
  )
}

function WidgetCard({ widget, name, locked, onAdd }) {
  const [size, setSize] = useState('medium')
  const { text } = ABOUT[widget]

  return (
    <Section title={name}>
      <div className="segmented max-w-sm" role="group" aria-label={`Size of the ${name} widget`}>
        {SIZES.map(([id, label]) => (
          <button key={id} id={`size-${widget}-${id}`} type="button" aria-pressed={size === id} onClick={() => setSize(id)}>{label}</button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <div className="w-[220px] max-w-full h-[200px] flex items-center">
          <img src={picture(widget, size)} alt="" className={size === 'small' ? 'w-[130px]' : 'max-w-full max-h-full'} />
        </div>
        <div className="flex-1 min-w-[180px] space-y-3">
          <p className="text-[15px]" aria-live="polite" style={{ color: 'var(--text-primary)' }}>{ABOUT[widget][size]}{text && ` ${text}`}</p>
          {locked ? (
            <Link id={`pro-widget-${widget}`} to="/plans" className="glass-btn px-4 text-sm font-bold"><Lock size={16} aria-hidden="true" /> Part of Pro</Link>
          ) : hasWidget && (
            <button id={`add-widget-${widget}`} onClick={() => onAdd(widget, size)} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
              <Plus size={18} aria-hidden="true" /> Add to home screen
            </button>
          )}
          {widget === 'focus' && !locked && hasWidget && <ExactAlarmHint />}
        </div>
      </div>
    </Section>
  )
}

export default function Widgets() {
  const { toasts, addToast, removeToast } = useToast()
  const { way } = useInstall()
  const { pro } = useApp()
  const add = async (widget, size) => {
    const asked = await addWidgetToHome(widget, size).catch(() => false)
    if (!asked) addToast('Your home screen doesn’t allow this. Add it by hand, as explained below.', 'info')
  }

  return (
    <div className="space-y-4">
      <h1 className="page-title">Widgets</h1>
      <p className="text-base" style={{ color: 'var(--text-secondary)' }}>Tick things off from your home screen, without opening the app.</p>

      {!hasWidget && (
        <section id="widgets-need-app" className="p-4 sm:p-5" style={{ background: 'var(--tint-tasks)', borderRadius: 20, color: 'var(--text-primary)' }}>
          <h2 className="flex items-center gap-2 text-lg font-bold mb-2"><Smartphone size={20} aria-hidden="true" /> You are on the website</h2>
          <p className="text-[15px]">
            Widgets need the LNbook Android app. “Add to Home screen” or “Install app” in the browser only makes a shortcut to the website, and that can’t have widgets.
          </p>
          <p className="text-[15px] mt-2">{way === 'android' ? 'Install the app' : 'On your Android phone or tablet, open this page and install the app'}, sign in with the same account, and open Widgets there. There are no widgets for iPhone or iPad.</p>
          {way === 'android' && (
            <button id="widgets-install" onClick={openInstall} className="glass-btn glass-btn-accent px-4 mt-3 text-sm font-bold">
              <Download size={18} aria-hidden="true" /> Get the Android app
            </button>
          )}
        </section>
      )}

      {WIDGETS.map(([widget, name]) => (
        <WidgetCard key={widget} widget={widget} name={name} locked={pro.locked && !FREE_WIDGETS.includes(widget)} onAdd={add} />
      ))}

      {hasWidget && (
        <Section title="Add one by hand">
          <p className="text-[15px]" style={{ color: 'var(--text-primary)' }}>Hold an empty spot on your home screen, tap Widgets, and look for LNbook. If there is no room, use an empty home screen page.</p>
          <p className="text-[15px] mt-2" style={{ color: 'var(--text-primary)' }}>To change the size later, hold the widget and drag its edges. A smaller one shows less, a larger one shows more.</p>
        </Section>
      )}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
