/**
 * Dashboard.jsx — "Today": the few things done every day, each in one tap.
 * Trends, streaks and history live on Stats.
 */
import { useMemo, useState } from 'react'
import { format, isValid } from 'date-fns'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarCheck, ChevronRight, CircleAlert, Download, Droplets, Footprints, Gift, Minus, Moon, PenLine, Plus, Target, Timer } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useQuickActions } from '../hooks/useQuickActions'
import { mondayOf, todayKey } from '../lib/storage'
import { findInsights, insightForToday } from '../lib/insights'
import { hoursText, pendingReview } from '../lib/weeklyReview'
import { endedMonth, monthName } from '../lib/sheetSync'
import { sleepMinutes } from '../lib/dayRules'
import { daysText, sortCountdowns } from '../lib/countdowns'
import { daysSince } from '../lib/mistakes'
import { isUsed, minutesOn, minutesText, subjectName } from '../lib/study'
import { dayProgress, isRestDay } from '../lib/habits'
import CheckCircle from '../components/ui/CheckCircle'
import { MotionList, MotionRow } from '../components/ui/MotionList'
import ProgressRing from '../components/bevel/ProgressRing'
import HabitNote from '../components/HabitNote'
import NotificationBell from '../components/layout/NotificationBell'
import PointsPill from '../components/layout/PointsPill'
import ProfileSetupModal from '../components/ProfileSetupModal'
import QuickLogModal from '../components/QuickLogModal'
import Toast, { useToast } from '../components/ui/Toast'

const HABITS_SHOWN = 6
const TASKS_SHOWN = 3

// Mood is stored 1–10; five faces cover it in steps of two
const MOODS = [
  { value: 2, emoji: '😢', label: 'Bad' },
  { value: 4, emoji: '😐', label: 'Meh' },
  { value: 6, emoji: '🙂', label: 'Okay' },
  { value: 8, emoji: '😄', label: 'Good' },
  { value: 10, emoji: '🤩', label: 'Great' },
]

function SectionHead({ title, note, action, onAction }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-2">
      <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
        {title}
        {note && <span className="ml-2 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>{note}</span>}
      </h2>
      {action && (
        <button onClick={onAction} className="flex items-center gap-0.5 h-10 text-sm font-semibold" style={{ color: 'var(--accent)' }}>
          {action} <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
}

function EmptyNote({ children, action, onAction }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>{children}</p>
      <button onClick={onAction} className="glass-btn px-4 text-sm font-semibold flex-shrink-0">{action}</button>
    </div>
  )
}

/** The day at a glance. Filled with the accent, so it is the first thing seen. */
function DayCard({ greeting, habits, todos, today }) {
  const { done, total } = dayProgress(habits, today)
  const tasks = todos.filter(t => t.status !== 'done' && t.dueDate && t.dueDate.split('T')[0] <= today).length
  const left = [
    total > done && `${total - done} ${total - done === 1 ? 'habit' : 'habits'}`,
    tasks > 0 && `${tasks} ${tasks === 1 ? 'task' : 'tasks'}`,
  ].filter(Boolean).join(' and ')
  const complete = total > 0 && done >= total

  return (
    <section id="today-progress" className="flex items-center gap-4 p-4 sm:p-5" style={{ background: 'var(--accent)', color: 'var(--on-accent)', borderRadius: 24 }}>
      <div className="flex-1 min-w-0">
        <h2 className="text-xl font-extrabold leading-snug">{greeting}</h2>
        <p key={left} className="bump text-[15px] mt-1">
          {left ? `${left} left today` : complete ? 'Everything is done today 🎉' : 'Tap anything below to log it'}
        </p>
      </div>
      {total > 0 && (
        <ProgressRing
          pct={(done / total) * 100} size={76} stroke={8} from="var(--on-accent)" trackColor="color-mix(in srgb, var(--on-accent) 28%, transparent)"
          center={<span className="text-lg font-extrabold" style={{ color: 'var(--on-accent)' }}>{done}<span className="text-sm font-semibold">/{total}</span><span className="sr-only"> habits done</span></span>}
        />
      )}
    </section>
  )
}

function HabitsCard({ habits, today, onToggle, onOpen }) {
  const { done, total } = dayProgress(habits, today)
  const planned = habits.filter(h => !isRestDay(h, today))
  const more = planned.length - HABITS_SHOWN

  return (
    <section className="glass-card p-4 sm:p-5">
      <SectionHead title="Habits" note={total > 0 && `${done} of ${total}`} action={habits.length > 0 && 'All'} onAction={onOpen} />
      {habits.length === 0 ? (
        <EmptyNote action="Add a habit" onAction={onOpen}>No habits yet.</EmptyNote>
      ) : planned.length === 0 ? (
        <p className="text-[15px] py-1" style={{ color: 'var(--text-secondary)' }}>Nothing planned today. Enjoy the rest.</p>
      ) : (
        <>
          <ul>
            {planned.slice(0, HABITS_SHOWN).map(h => {
              const checked = h.entries?.[today]?.status === 'done'
              return (
                <li key={h.id}>
                  <button
                    id={`today-habit-${h.id}`}
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => onToggle(h, checked ? null : 'done')}
                    className="w-full flex items-center gap-3 min-h-[56px] text-left"
                  >
                    <span className="w-8 text-center text-2xl leading-none" aria-hidden="true">{h.icon}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{h.name}</span>
                      <HabitNote habit={h} />
                    </span>
                    <CheckCircle checked={checked} />
                  </button>
                </li>
              )
            })}
          </ul>
          {more > 0 && (
            <button onClick={onOpen} className="w-full h-11 text-sm font-semibold" style={{ color: 'var(--accent)' }}>
              {more} more {more === 1 ? 'habit' : 'habits'}
            </button>
          )}
        </>
      )}
    </section>
  )
}

function Tile({ tint, icon: Icon, label, value, note, onClick, id, share }) {
  return (
    <button
      id={id}
      onClick={onClick}
      className="pressable flex flex-col items-start p-4 text-left min-w-0"
      style={{ background: tint, borderRadius: 20, color: 'var(--text-primary)' }}
    >
      <span className="flex items-center gap-2 text-sm font-semibold"><Icon size={18} /> {label}</span>
      <span className="mt-auto pt-3 text-2xl font-extrabold leading-tight">{value}</span>
      <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{note}</span>
      {share !== undefined && (
        <span className="block w-full h-1.5 mt-2 rounded-full overflow-hidden" style={{ background: 'color-mix(in srgb, var(--text-primary) 14%, transparent)' }}>
          <span className="block h-full rounded-full fill-x" style={{ '--fill': Math.min(share, 1), background: 'var(--text-primary)' }} />
        </span>
      )}
    </button>
  )
}

function WaterTile({ glasses, goal, onChange }) {
  const round = 'w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 active:scale-95 transition-transform'
  return (
    <div
      className="relative overflow-hidden col-span-2 sm:col-span-1 flex items-center sm:items-stretch sm:flex-col justify-between gap-3 p-4"
      style={{ background: 'var(--tint-water)', borderRadius: 20, color: 'var(--text-primary)' }}
    >
      {/* The tile fills up with every glass */}
      <span aria-hidden="true" className="fill-y absolute inset-0" style={{ '--fill': Math.min(glasses / goal, 1), background: 'color-mix(in srgb, #38A3F5 22%, transparent)' }} />
      <div className="relative">
        <p className="flex items-center gap-2 text-sm font-semibold"><Droplets size={18} /> Water</p>
        <p className="mt-1 text-2xl font-extrabold leading-tight" aria-live="polite">
          <span key={glasses} className="bump">{glasses}</span> <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>of {goal} glasses</span>
        </p>
      </div>
      <div className="relative flex gap-2">
        <button
          id="today-water-minus" aria-label="Remove a glass of water" disabled={glasses === 0}
          onClick={() => onChange(-1)} className={`${round} disabled:opacity-40`}
          style={{ border: '2px solid currentColor' }}
        >
          <Minus size={20} />
        </button>
        <button
          id="today-water-plus" aria-label="Add a glass of water"
          onClick={() => onChange(1)} className={round}
          style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  )
}

function MoodCard({ mood, onPick }) {
  const picked = mood ? Math.ceil(mood / 2) * 2 : 0
  return (
    <section className="p-4 sm:p-5" style={{ background: 'var(--tint-mood)', borderRadius: 20 }}>
      <h2 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>How are you feeling?</h2>
      <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Mood">
        {MOODS.map(({ value, emoji, label }) => {
          const on = picked === value
          return (
            <button
              key={value}
              id={`today-mood-${value}`}
              role="radio"
              aria-checked={on}
              onClick={() => onPick(value)}
              className="flex flex-col items-center gap-1 py-2 rounded-2xl transition-[background,box-shadow] duration-200"
              style={{ background: on ? 'var(--bg-elevated)' : 'transparent', boxShadow: on ? 'inset 0 0 0 2px var(--accent)' : 'none' }}
            >
              <span className="mood-face text-3xl leading-none" aria-hidden="true">{emoji}</span>
              <span className="text-xs" style={{ color: 'var(--text-primary)', fontWeight: on ? 700 : 500 }}>{label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

const dueDate = (task) => {
  const due = task.dueDate ? new Date(task.dueDate) : null
  return due && isValid(due) ? due : null
}

// Soonest first (overdue ones lead), then tasks without a date by priority:
// Infinity - Infinity is NaN, which falls through to the second comparison
const RANK = { high: 0, medium: 1, low: 2 }
const byUrgency = (a, b) =>
  (dueDate(a)?.getTime() ?? Infinity) - (dueDate(b)?.getTime() ?? Infinity) ||
  (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2)

function dueLabel(due) {
  if (due < new Date()) return `Overdue, ${format(due, 'd MMM')}`
  return format(due, format(due, 'yyyy-MM-dd') === todayKey() ? (format(due, 'HH:mm') === '23:59' ? "'Today'" : "'Today,' h:mm a") : 'EEE d MMM')
}

function TasksCard({ todos, onToggle, onOpen }) {
  // A task just ticked stays for a moment, so that the tick can be seen
  const [ticked, setTicked] = useState([])
  const next = todos.filter(t => t.status !== 'done' || ticked.includes(t.id)).sort(byUrgency)
  const toggle = (task) => {
    onToggle(task)
    if (task.status === 'done') return
    setTicked(ids => [...ids, task.id])
    setTimeout(() => setTicked(ids => ids.filter(id => id !== task.id)), 650)
  }

  return (
    <section className="glass-card p-4 sm:p-5">
      <SectionHead title="Next tasks" action={next.length > 0 && 'All'} onAction={onOpen} />
      {next.length === 0 ? (
        <EmptyNote action="Add a task" onAction={onOpen}>Nothing waiting.</EmptyNote>
      ) : (
        <MotionList className="relative">
          {next.slice(0, TASKS_SHOWN).map(t => {
            const due = dueDate(t)
            const overdue = due && due < new Date()
            return (
              <MotionRow key={t.id}>
                <button
                  id={`today-task-${t.id}`}
                  role="checkbox"
                  aria-checked={t.status === 'done'}
                  onClick={() => toggle(t)}
                  className="w-full flex items-center gap-3 min-h-[56px] text-left"
                >
                  <CheckCircle checked={t.status === 'done'} size={28} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{t.title}</span>
                    {due && (
                      <span className="block text-xs" style={{ color: overdue ? 'var(--danger)' : 'var(--text-secondary)' }}>{dueLabel(due)}</span>
                    )}
                  </span>
                </button>
              </MotionRow>
            )
          })}
        </MotionList>
      )}
    </section>
  )
}

/** After a short night: what such days are usually like, once the insights know. */
function SleepNote() {
  const { dailyLogs, fitnessLogs, pointsHistory, habits, settings } = useApp()
  const today = todayKey()
  const note = useMemo(() => {
    const state = { dailyLogs, fitnessLogs, pointsHistory, habits, settings }
    return insightForToday(findInsights(state, today), state, today)
  }, [dailyLogs, fitnessLogs, pointsHistory, habits, settings, today])
  if (!note) return null
  return (
    <Link
      id="today-insight" to="/insights"
      className="flex items-center gap-3 p-4" style={{ background: 'var(--tint-sleep)', borderRadius: 20, color: 'var(--text-primary)' }}
    >
      <Moon size={22} className="flex-shrink-0" aria-hidden="true" />
      <span className="flex-1 text-sm font-medium">You slept {hoursText(note.sleep)}. {note.text} Go easy on yourself today.</span>
      <ChevronRight size={18} className="flex-shrink-0" aria-hidden="true" />
    </Link>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { todos, habits, dailyLogs, fitnessLogs, pointsHistory, settings, profile, weekGoals, sheet, countdowns, study, studyTimer, mistakes } = useApp()
  const { logHabit, toggleTask, addWater, setMood, waterGoal } = useQuickActions()
  const { toasts, addToast, removeToast } = useToast()
  const [quickLogOpen, setQuickLogOpen] = useState(false)
  const [setupOpen, setSetupOpen] = useState(false)

  const today = todayKey()
  const log = dailyLogs[today] || {}
  const fitness = fitnessLogs[today] || {}
  const goodHabits = Object.values(habits).filter(h => h.type === 'good')

  const steps = fitness.steps || log.steps || 0
  const stepGoal = settings?.stepGoal || 8000
  const slept = sleepMinutes(log)
  const showSteps = settings?.fitnessTrackerEnabled !== false
  const showSleep = settings?.sleepTrackerEnabled !== false

  const weekGoal = weekGoals[mondayOf(today)]
  const countdown = sortCountdowns(countdowns, today).coming[0]
  const sinceMistake = daysSince(mistakes, today)
  const monthReady = endedMonth(sheet, today)
  const reviewDue = pendingReview({ dailyLogs, pointsHistory, habits, weekGoals }, today)

  const name = (profile?.displayName || user?.displayName || '').split(' ')[0]
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const needsSetup = !profile?.onboarding_completed && (!profile?.dob || !profile?.height || !profile?.weight)

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3 pt-safe lg:pt-0">
        <div className="min-w-0">
          <h1 className="text-[32px] font-extrabold leading-tight" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>Today</h1>
          <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
            {format(new Date(), 'EEEE, d MMMM')}
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1 lg:hidden">
          <PointsPill />
          <NotificationBell id="dashboard-notifications" />
        </div>
      </header>

      <DayCard greeting={`${greeting}${name && `, ${name}`}`} habits={goodHabits} todos={todos} today={today} />

      {needsSetup && (
        <div className="flex items-center gap-3 p-4" style={{ background: 'var(--tint-tasks)', borderRadius: 20, color: 'var(--text-primary)' }}>
          <Gift size={22} className="flex-shrink-0" />
          <p className="flex-1 text-sm font-medium">Finish your profile and get 15 points.</p>
          <button onClick={() => setSetupOpen(true)} className="glass-btn glass-btn-accent px-4 text-sm font-bold flex-shrink-0">Set up</button>
        </div>
      )}

      {reviewDue && (
        <div className="flex items-center gap-3 p-4" style={{ background: 'var(--tint-water)', borderRadius: 20, color: 'var(--text-primary)' }}>
          <CalendarCheck size={22} className="flex-shrink-0" />
          <p className="flex-1 text-sm font-medium">Your weekly review is ready.</p>
          <button id="today-review" onClick={() => navigate('/review')} className="glass-btn glass-btn-accent px-4 text-sm font-bold flex-shrink-0">Review</button>
        </div>
      )}

      {monthReady && (
        <div className="flex items-center gap-3 p-4" style={{ background: 'var(--tint-tasks)', borderRadius: 20, color: 'var(--text-primary)' }}>
          <Download size={22} className="flex-shrink-0" />
          <p className="flex-1 text-sm font-medium">{monthName(monthReady)} is over. Save a copy of your tracker.</p>
          <button id="today-month" onClick={() => navigate('/sheet')} className="glass-btn glass-btn-accent px-4 text-sm font-bold flex-shrink-0">Download</button>
        </div>
      )}

      <SleepNote />

      {weekGoal && !weekGoal.result && (
        <button
          id="today-week-goal" onClick={() => navigate('/review')}
          className="glass-card w-full flex items-center gap-3 p-4 text-left" style={{ color: 'var(--text-primary)' }}
        >
          <Target size={22} className="flex-shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="flex-1 min-w-0">
            <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>This week’s goal</span>
            <span className="block text-[15px] font-semibold break-words">{weekGoal.text}</span>
          </span>
          <ChevronRight size={18} className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
        </button>
      )}

      <div className="space-y-4 xl:space-y-0 xl:grid xl:grid-cols-2 xl:gap-4 xl:items-start">
        <div className="space-y-4 min-w-0">
          {countdown && (
            <Link id="today-countdown" to="/countdowns" className="glass-card flex items-center gap-3 p-4" style={{ color: 'var(--text-primary)' }}>
              <span className="text-2xl leading-none flex-shrink-0" aria-hidden="true">{countdown.icon}</span>
              <span className="flex-1 min-w-0 text-[15px] font-semibold break-words">{countdown.name}</span>
              <span className="text-lg font-extrabold flex-shrink-0" style={{ color: 'var(--accent)' }}>{daysText(countdown.days)}</span>
              <ChevronRight size={18} className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </Link>
          )}

          {(studyTimer.timer || isUsed(study)) && (
            <Link id="today-study" to="/study" className="glass-card flex items-center gap-3 p-4" style={{ color: 'var(--text-primary)' }}>
              <Timer size={22} className="flex-shrink-0" style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold">Study</span>
                {studyTimer.timer && (
                  <span className="block text-sm break-words" style={{ color: 'var(--text-secondary)' }}>
                    {studyTimer.timer.kind === 'break' ? 'Break' : subjectName(study, studyTimer.timer.subject)}{studyTimer.timer.from === null ? ', paused' : ', running now'}
                  </span>
                )}
              </span>
              <span className="flex-shrink-0 text-sm" style={{ color: 'var(--text-secondary)' }}>
                <span className="text-lg font-extrabold" style={{ color: 'var(--accent)' }}>{minutesText(minutesOn(study, today))}</span> of {minutesText(study.goal)}
              </span>
              <ChevronRight size={18} className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </Link>
          )}

          {sinceMistake !== null && (
            <Link id="today-mistakes" to="/mistakes" className="glass-card flex items-center gap-3 p-4" style={{ color: 'var(--text-primary)' }}>
              <CircleAlert size={22} className="flex-shrink-0" style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span className="flex-1 min-w-0 text-[15px] font-semibold">Since the last mistake</span>
              <span className="text-lg font-extrabold flex-shrink-0" style={{ color: 'var(--accent)' }}>{sinceMistake} {sinceMistake === 1 ? 'day' : 'days'}</span>
              <ChevronRight size={18} className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </Link>
          )}

          <HabitsCard
            habits={goodHabits} today={today}
            onToggle={logHabit} onOpen={() => navigate('/habits')}
          />
        </div>

        <div className="space-y-4 min-w-0">
          <div className={`grid grid-cols-2 gap-3 ${showSteps && showSleep ? 'sm:grid-cols-3' : ''}`}>
            <WaterTile glasses={fitness.waterGlasses || log.waterGlasses || 0} goal={waterGoal} onChange={addWater} />
            {showSteps && (
              <Tile
                id="today-steps" tint="var(--tint-steps)" icon={Footprints} label="Steps"
                share={steps / stepGoal}
                value={steps.toLocaleString()} note={`Goal ${stepGoal.toLocaleString()}`}
                onClick={() => navigate('/fitness')}
              />
            )}
            {showSleep && (
              <Tile
                id="today-sleep" tint="var(--tint-sleep)" icon={Moon} label="Sleep"
                value={slept === null ? 'Add' : `${Math.floor(slept / 60)}h ${slept % 60}m`}
                note={slept === null ? 'Not logged yet' : `${log.sleepTime} to ${log.wakeTime}`}
                onClick={() => navigate('/log')}
              />
            )}
          </div>

          <MoodCard mood={log.mood} onPick={setMood} />

          <TasksCard todos={todos} onToggle={toggleTask} onOpen={() => navigate('/todo')} />

          {!log.loggedAt && (
            <button id="dashboard-quick-log" onClick={() => setQuickLogOpen(true)} className="glass-btn w-full min-h-[52px] text-base font-semibold">
              <PenLine size={18} /> Log the rest of your day
            </button>
          )}
        </div>
      </div>

      <QuickLogModal isOpen={quickLogOpen} onClose={() => setQuickLogOpen(false)} />
      <ProfileSetupModal isOpen={setupOpen} onClose={() => setSetupOpen(false)} addToast={addToast} />
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
