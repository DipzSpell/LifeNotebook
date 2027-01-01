/** Help.jsx — answers to common questions. */
import { ChevronDown, MessageSquare, Sparkles } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Link } from 'react-router-dom'
import { hasWidget as isAndroidApp } from '../hooks/useWidget'
import { feedbackLink } from '../lib/support'

const LINK = 'font-semibold underline'

const TOPICS = [
  ['Getting started', [
    ['How do I earn points?', 'You get points for good habits, workouts, steps, water, sleep and finished tasks. Your total is at the top of the page, and Stats shows how each day went.'],
    ['What is a streak freeze?', 'It keeps a habit’s streak alive when you miss a day. Every habit has two a month, and they are used on their own.'],
    ['Can I plan a habit for certain days only?', <>Yes. Open <Link className={LINK} to="/habits">Habits</Link>, edit the habit and choose certain days, or a number of times a week. Other days then don’t break the streak.</>],
  ]],
  ['Your phone', [
    ['Does the study timer run with the phone locked?', <>Yes. <Link className={LINK} to="/study">Study</Link> goes by the clock, so the time is right even when the app was closed. {isAndroidApp ? 'A notification tells you when the time is up.' : 'In a browser you are told when the time is up only while LNbook is open. The Android app tells you even when it is closed.'}</>],
    ['How do I add a widget to my home screen?', isAndroidApp
      ? <>Open <Link className={LINK} to="/widgets">Widgets</Link>, choose one and tap “Add to home screen”.</>
      : 'Widgets are part of the Android app. The website can’t add them. You can get the app from Settings on an Android phone.'],
    ['Can my calendar be on the lock screen?', isAndroidApp
      ? <>Yes. Open <Link className={LINK} to="/life">Life calendar</Link>, choose Life, Year or Goal and turn on “Lock screen wallpaper”. To take it off, turn it off there or choose another wallpaper in the phone’s settings. If the dot doesn’t move on at night, allow LNbook “No restrictions” under Battery.</>
      : 'Yes, with the Android app. The website can’t change your wallpaper.'],
    ['Why don’t I get reminders?', isAndroidApp
      ? 'Check that Notifications are on in Settings and tap “Send test”. If nothing arrives, allow notifications in the phone’s own settings → Apps → LNbook. Some phones also need “No restrictions” under Battery.'
      : 'Check that Notifications are on in Settings. In a browser they arrive only while LNbook is open. The Android app sends them even when it is closed.'],
    ['Where do insights come from?', <><Link className={LINK} to="/insights">Insights</Link> compares your own days from the last 6 months, on your device. It shows a link only when the difference is clear, with at least a week of days on each side.</>],
    ['How do I connect my watch?', <>Open <Link className={LINK} to="/health-sync">Health</Link>. The Android app reads steps, sleep, heart rate and calories from Health Connect, where your watch’s own app puts them. Watches that share their pulse over Bluetooth can also show it live there.</>],
    ['How do I connect a Fastrack watch directly?', <>Disconnect it in the Fastrack app first. Then open <Link className={LINK} to="/watch">My watch</Link> in the Android app, search, choose the watch, and tap the tick on its screen. After that it connects by itself. Alarms and the other settings are on the same page, and with the watch version of the app also notifications and calls. This works for Fastrack watches of the type “EA”.</>],
    ['Why does Android block the app?', 'Play Protect stops apps from a browser that can read notifications. Download the normal version from this website: it leaves that out, and installs over the one you have. The watch version needs it to show calls and messages on a Fastrack watch.'],
    ['How do I make my own watch face?', <>Connect the watch, open <Link className={LINK} to="/watch">My watch</Link> and tap Watch face. Choose a design or your own photo and a colour, and which face it replaces. Sending it takes a few minutes, so keep the watch near.</>],
    ['How do I update the Android app?', 'The app tells you when a newer version is ready. You can also tap “Check for updates” in Settings. Your data stays as it is.'],
  ]],
  ['Your data', [
    ['Is my data on all my devices?', 'Yes, when you sign in with the same account. Without internet, changes are kept on the device and saved to your account once you’re back online.'],
    ['Can I use Excel or Google Sheets?', <>Yes. On the <Link className={LINK} to="/sheet">Sheet and Excel</Link> page you can connect a Google Sheet, or upload an Excel file with your plan.</>],
    ['Can I see my Google Tasks here?', <>Yes. Connect them once on the <Link className={LINK} to="/google-tasks">Google Tasks</Link> page. Your lists then show up under Tasks. While LNbook is open, a change in Google shows up within a minute.</>],
    ['Where do I connect things?', <>In <Link className={LINK} to="/profile">Settings</Link>, under Connections: Google Tasks, Google Sheet, your Fastrack watch and your health data.</>],
    ['How do I get a copy of my data?', 'In Settings → Account, tap “Download your data”. “Restore a backup” puts that file back.'],
    ['Can I lock the app?', <>Yes. In <Link className={LINK} to="/account">Settings → Account</Link>, tap “App lock” and choose a PIN. {isAndroidApp && 'You can also use your fingerprint. '}It is for this device only, and widgets and reminders can still be seen. If you forget the PIN, log out on the lock screen and sign in again.</>],
    ['How do I delete my account?', 'In Settings → Account, tap “Delete account”. Everything is deleted and can’t be brought back, so download your data first if you want to keep it.'],
  ]],
  ['Pro', [
    ['What is in Pro?', <>The <Link className={LINK} to="/plans">Plans</Link> page shows what is free and what is in Pro.</>],
    ['Does Pro renew by itself?', 'No. You pay once for a month or a year, and nothing is charged again. If you pay before it ends, the new time is added to what is left.'],
    ['I paid, but Pro isn’t on', 'Wait a few minutes and open Plans again. If it still isn’t on, write to us with the payment ID from Razorpay’s email or message.'],
  ]],
  ['Signing in', [
    ['I forgot my password', 'On the sign-in page, tap “Forgot password?” and enter your email. You get a link for choosing a new one.'],
    ['I sign in with Google. Can I have a password too?', 'Yes. In Settings → Account, tap “Add a password”. After that both ways work.'],
  ]],
]

export default function Help() {
  const { dispatch } = useApp()
  return (
    <div className="space-y-6" style={{ color: 'var(--text-primary)' }}>
      <h1 className="page-title">Help</h1>
      <button id="help-guide" onClick={() => dispatch({ type: 'SET_GUIDE', payload: { step: 'habits', again: true } })} className="glass-btn w-full text-sm font-semibold">
        <Sparkles size={18} aria-hidden="true" /> Show the first-day guide
      </button>
      {TOPICS.map(([title, questions]) => (
        <section key={title}>
          <h2 className="section-label px-1 mb-2">{title}</h2>
          <div className="glass-card overflow-hidden divide-y divide-[var(--border-subtle)]">
            {questions.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="flex items-center gap-3 px-4 py-3 min-h-[56px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="flex-1 text-[15px] font-semibold">{question}</span>
                  <ChevronDown size={18} aria-hidden="true" className="flex-shrink-0 transition-transform group-open:rotate-180" style={{ color: 'var(--text-muted)' }} />
                </summary>
                <p className="px-4 pb-4 text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <a id="help-feedback" href={feedbackLink} className="glass-btn glass-btn-accent w-full text-sm font-bold">
        <MessageSquare size={18} aria-hidden="true" /> Still stuck? Write to us
      </a>
    </div>
  )
}
