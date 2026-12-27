/**
 * WeeklyReview.jsx — one week on one screen: how it went, what tends to go
 * together, and a single goal for the week after.
 */
import { useState } from 'react'
import { format } from 'date-fns'
import { BarChart2, Check, ChevronLeft, ChevronRight, Lightbulb, Target, ThumbsUp, TrendingUp } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { addDays, keyToDate, mondayOf, todayKey } from '../lib/storage'
import { findPatterns, hasActivity, hoursText, reviewWeek, weekToReview } from '../lib/weeklyReview'
import Section from '../components/ui/Section'
import Toast, { useToast } from '../components/ui/Toast'

const RESULTS = [['yes', 'Yes'], ['partly', 'Partly'], ['no', 'Not this time']]

function weekLabel(monday) {
  const from = keyToDate(monday)
  const to = keyToDate(addDays(monday, 6))
  return `${format(from, from.getMonth() === to.getMonth() ? 'd' : 'd MMM')} – ${format(to, 'd MMM')}`
}

/** How a number moved since the week before: "Up 8%". */
function change(now, before, show = n => Math.round(n)) {
  if (now === null || before === null) return 'No week to compare'
  const text = show(Math.abs(now - before))
  if (text === show(0)) return 'Same as before'
  return `${now > before ? 'Up' : 'Down'} ${text}`
}

function Tile({ tint, label, value, note }) {
  return (
    <div className="p-4 min-w-0" style={{ background: tint, borderRadius: 20, color: 'var(--text-primary)' }}>
      <p className="text-sm font-semibold">{label}</p>
      <p className="mt-2 text-2xl font-extrabold leading-tight">{value}</p>
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{note}</p>
    </div>
  )
}

function Lines({ items }) {
  return (
    <ul className="space-y-2.5">
      {items.map(text => <li key={text} className="text-[15px] leading-snug" style={{ color: 'var(--text-primary)' }}>{text}</li>)}
    </ul>
  )
}

function Muted({ children }) {
  return <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>{children}</p>
}

/** Mounted per week, so the text box starts from that week's saved goal. */
function GoalForm({ week, saved, ideas, onSave }) {
  const [text, setText] = useState(saved || '')
  const value = text.trim()

  return (
    <Section icon={Target} title={`Goal for ${weekLabel(week)}`}>
      <form onSubmit={e => { e.preventDefault(); if (value) onSave(value) }}>
        <label htmlFor="review-goal" className="block text-[15px] mb-2" style={{ color: 'var(--text-secondary)' }}>
          Pick one thing. One is easier to keep than five.
        </label>
        <input
          id="review-goal" className="glass-input" maxLength={80} autoComplete="off"
          placeholder="e.g. Gym on 4 days" value={text} onChange={e => setText(e.target.value)}
        />
        <div className="flex flex-wrap gap-2 mt-3">
          {ideas.map((idea, i) => (
            <button key={idea} id={`review-idea-${i}`} type="button" className="choice" aria-pressed={value === idea} onClick={() => setText(idea)}>
              {idea}
            </button>
          ))}
        </div>
        <button id="review-goal-save" type="submit" disabled={!value || value === saved} className="glass-btn glass-btn-accent w-full mt-4 font-bold">
          {value && value === saved ? <><Check size={18} /> Saved</> : 'Save goal'}
        </button>
      </form>
    </Section>
  )
}

export default function WeeklyReview() {
  const { dispatch, initialized, dailyLogs, fitnessLogs, pointsHistory, habits, todos, settings, weekGoals } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const today = todayKey()
  const thisWeek = mondayOf(today)
  const [monday, setMonday] = useState(() => weekToReview(today))
  const nextWeek = addDays(monday, 7)

  if (!initialized) return null

  const state = { dailyLogs, fitnessLogs, pointsHistory, habits, todos, settings }
  const { now, before, wins, misses, ideas } = reviewWeek(state, monday, today)
  const patterns = findPatterns(state, today)

  const setGoal = (week, updates) => dispatch({ type: 'SET_WEEK_GOAL', payload: { week, updates } })
  const goal = weekGoals[monday]
  const showSleep = settings?.sleepTrackerEnabled !== false
  const showFitness = settings?.fitnessTrackerEnabled !== false

  return (
    <div className="space-y-4">
      <h1 className="page-title">Weekly review</h1>

      <div className="glass-card p-2 flex items-center justify-between">
        <button id="review-prev" aria-label="Previous week" onClick={() => setMonday(addDays(monday, -7))} className="glass-btn w-11">
          <ChevronLeft size={20} />
        </button>
        <div className="text-center" aria-live="polite">
          <p className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>{weekLabel(monday)}</p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {monday === thisWeek ? 'This week so far' : monday === addDays(thisWeek, -7) ? 'Last week' : format(keyToDate(monday), 'yyyy')}
          </p>
        </div>
        <button id="review-next" aria-label="Next week" disabled={monday === thisWeek} onClick={() => setMonday(nextWeek)} className="glass-btn w-11 disabled:opacity-40">
          <ChevronRight size={20} />
        </button>
      </div>

      {goal && (
        <section className="p-4 sm:p-5" style={{ background: 'var(--tint-mood)', borderRadius: 20, color: 'var(--text-primary)' }}>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Goal for this week</p>
          <h2 className="text-lg font-bold break-words">{goal.text}</h2>
          <p className="text-sm mt-3 mb-2">Did you do it?</p>
          <div className="flex flex-wrap gap-2">
            {RESULTS.map(([id, label]) => (
              <button
                key={id} id={`review-result-${id}`} className="choice" aria-pressed={goal.result === id}
                style={goal.result === id ? undefined : { background: 'var(--bg-elevated)' }}
                onClick={() => setGoal(monday, { result: goal.result === id ? null : id })}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      )}

      {!hasActivity(state, monday) ? (
        <div className="glass-card p-8 text-center"><Muted>Nothing was logged this week.</Muted></div>
      ) : (
        <>
          <section aria-label="This week in numbers" className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Tile tint="var(--tint-tasks)" label="Habits done" value={now.habitsPct === null ? '—' : `${now.habitsPct}%`} note={change(now.habitsPct, before.habitsPct, n => `${Math.round(n)}%`)} />
            <Tile tint="var(--tint-mood)" label="Mood" value={now.mood === null ? '—' : now.mood.toFixed(1)} note={change(now.mood, before.mood, n => n.toFixed(1))} />
            {showSleep && <Tile tint="var(--tint-sleep)" label="Sleep a night" value={now.sleep === null ? '—' : hoursText(now.sleep)} note={change(now.sleep, before.sleep, hoursText)} />}
            {showFitness && <Tile tint="var(--tint-steps)" label="Steps a day" value={now.steps === null ? '—' : Math.round(now.steps).toLocaleString()} note={change(now.steps, before.steps, n => Math.round(n).toLocaleString())} />}
            {showFitness && <Tile tint="var(--tint-water)" label="Gym days" value={now.gymDays} note={change(now.gymDays, before.gymDays)} />}
            <Tile tint="var(--bg-card)" label="Points" value={now.points.toLocaleString()} note={change(now.points, before.points)} />
          </section>
          <p className="text-xs px-1" style={{ color: 'var(--text-secondary)' }}>Up and down are compared with the week before.</p>

          <Section icon={ThumbsUp} title="Went well">
            {wins.length ? <Lines items={wins} /> : <Muted>A quiet week. Showing up to look at it counts too.</Muted>}
          </Section>

          <Section icon={TrendingUp} title="Can be better">
            {misses.length ? <Lines items={misses} /> : <Muted>Nothing stands out. Keep going the same way.</Muted>}
          </Section>
        </>
      )}

      <Section icon={BarChart2} title="What goes together" note="Last 60 days">
        {patterns.length === 0 ? (
          <Muted>Log your sleep, mood and gym for a few weeks. Links between them will show up here.</Muted>
        ) : (
          <>
            <ul className="space-y-4">
              {patterns.map(p => (
                <li key={p.id}>
                  <h3 className="text-[15px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>{p.title}</h3>
                  {[[p.yes, p.yesValue, p.yesDays], [p.no, p.noValue, p.noDays]].map(([label, value, days]) => (
                    <p key={label} className="flex items-baseline justify-between gap-3 text-[15px]" style={{ color: 'var(--text-secondary)' }}>
                      <span>{label} <span className="text-xs">({days} days)</span></span>
                      <span className="font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>{p.measure} {value}</span>
                    </p>
                  ))}
                </li>
              ))}
            </ul>
            <p className="flex items-start gap-2 text-sm mt-4" style={{ color: 'var(--text-secondary)' }}>
              <Lightbulb size={16} className="flex-shrink-0 mt-0.5" /> These happen together. It doesn’t prove one causes the other.
            </p>
          </>
        )}
      </Section>

      {/* A goal for a week that is already over would be of no use */}
      {nextWeek >= thisWeek && (
        <GoalForm
          key={nextWeek} week={nextWeek} saved={weekGoals[nextWeek]?.text} ideas={ideas}
          onSave={text => { setGoal(nextWeek, { text, result: null }); addToast('Goal saved. You’ll see it on Today.', 'success') }}
        />
      )}

      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
