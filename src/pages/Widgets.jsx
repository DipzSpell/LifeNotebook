/** Widgets.jsx — add the Android home screen widgets, or say what is needed for them. */
import { Download, Lock, Plus, Smartphone } from 'lucide-react'
import { WIDGETS, addWidgetToHome, hasWidget } from '../hooks/useWidget'
import { FREE_WIDGETS } from '../lib/plans'
import { useApp } from '../context/AppContext'
import { Link } from 'react-router-dom'
import { openInstall, useInstall } from '../lib/install'
import Section from '../components/ui/Section'
import Toast, { useToast } from '../components/ui/Toast'
import today from '../assets/widgets/today.png'
import habits from '../assets/widgets/habits.png'
import gym from '../assets/widgets/gym.png'
import water from '../assets/widgets/water.png'
import tasks from '../assets/widgets/tasks.png'
import streak from '../assets/widgets/streak.png'
import countdown from '../assets/widgets/countdown.png'
import week from '../assets/widgets/week.png'

const ABOUT = {
  today: { image: today, text: 'Today’s tasks, habits and water. Tap a habit once for done, again for missed, and a third time to clear it.' },
  habits: { image: habits, text: 'Your habits for the month.' },
  gym: { image: gym, text: 'Gym days, with a button for today.' },
  water: { image: water, text: 'Fills up as you drink. One tap adds a glass.' },
  tasks: { image: tasks, text: 'Late, today’s and coming tasks. Tap one to tick it off.' },
  streak: { image: streak, text: 'Your longest running streaks.' },
  countdown: { image: countdown, text: 'Days left until your exam, trip or a birthday. Add the dates in More → Countdowns.' },
  week: { image: week, text: 'How full each day of this week was.' },
}

export default function Widgets() {
  const { toasts, addToast, removeToast } = useToast()
  const { way } = useInstall()
  const { pro } = useApp()
  const add = async (widget) => {
    const asked = await addWidgetToHome(widget).catch(() => false)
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
        <Section key={widget} title={name}>
          <div className="flex flex-wrap items-center gap-4">
            <img src={ABOUT[widget].image} alt="" className="w-[220px] max-w-full" />
            <div className="flex-1 min-w-[180px] space-y-3">
              <p className="text-[15px]" style={{ color: 'var(--text-primary)' }}>{ABOUT[widget].text}</p>
              {pro.locked && !FREE_WIDGETS.includes(widget) ? (
                <Link id={`pro-widget-${widget}`} to="/plans" className="glass-btn px-4 text-sm font-bold"><Lock size={16} aria-hidden="true" /> Part of Pro</Link>
              ) : hasWidget && (
                <button id={`add-widget-${widget}`} onClick={() => add(widget)} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
                  <Plus size={18} aria-hidden="true" /> Add to home screen
                </button>
              )}
            </div>
          </div>
        </Section>
      ))}

      {hasWidget && (
        <Section title="Add one by hand">
          <p className="text-[15px]" style={{ color: 'var(--text-primary)' }}>Hold an empty spot on your home screen, tap Widgets, and look for LNbook. If there is no room, use an empty home screen page.</p>
        </Section>
      )}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
