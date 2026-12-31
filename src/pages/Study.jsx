/** Study.jsx — the study timer, today's goal, and the hours of the week by subject. */
import { useEffect, useState } from 'react'
import { ChevronRight, Coffee, LayoutGrid, Minus, Pause, Play, Plus, Settings, Square, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useNotificationSetup } from '../hooks/useNotificationSetup'
import { isNative, openExactAlarmSettings } from '../lib/notifications'
import { keyToDate, mondayOf, todayKey } from '../lib/storage'
import { daysText, sortCountdowns } from '../lib/countdowns'
import { LIMITS, bySubject, clockText, endsAt, lastSubject, minutesOn, minutesText, sessionOf, studyHabit, studyWeek, subjectName, timeLeft } from '../lib/study'
import Modal from '../components/ui/Modal'
import Section from '../components/ui/Section'
import { Group, SwitchRow } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const RING = 220
const STROKE = 12
const SOFT = { color: 'var(--text-secondary)' }

function Ring({ share, children }) {
  const r = (RING - STROKE) / 2
  const around = 2 * Math.PI * r
  const circle = { cx: RING / 2, cy: RING / 2, r, fill: 'none', strokeWidth: STROKE }
  return (
    <div className="relative mx-auto" style={{ width: RING, height: RING }}>
      <svg width={RING} height={RING} className="-rotate-90" aria-hidden="true">
        <circle {...circle} stroke="var(--border-subtle)" />
        {share > 0 && <circle {...circle} stroke="var(--accent)" strokeLinecap="round" strokeDasharray={around} strokeDashoffset={around * (1 - share)} />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">{children}</div>
    </div>
  )
}

function SubjectPicker({ value, onChange }) {
  const { subjects, add } = useSubjects()
  const [name, setName] = useState(null) // null = not adding one

  const save = (e) => {
    e.preventDefault()
    if (name.trim()) onChange(add(name))
    setName(null)
  }
  return (
    <div>
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Subject">
        {subjects.map(s => (
          <button key={s.id} id={s.id} type="button" aria-pressed={value === s.id} onClick={() => onChange(value === s.id ? null : s.id)} className="choice max-w-full">
            <span className="truncate">{s.name}</span>
          </button>
        ))}
        {name === null && <button id="study-subject-new" type="button" onClick={() => setName('')} className="choice"><Plus size={16} aria-hidden="true" /> Subject</button>}
      </div>
      {name !== null && (
        <form onSubmit={save} className="flex gap-2 mt-3">
          <input id="study-subject-name" autoFocus aria-label="Name of the subject" placeholder="e.g. Maths" maxLength={40} autoComplete="off" value={name} onChange={e => setName(e.target.value)} className="glass-input flex-1 min-w-0" />
          <button id="study-subject-save" type="submit" className="glass-btn glass-btn-accent px-4 font-bold">{name.trim() ? 'Add' : 'Cancel'}</button>
        </form>
      )}
    </div>
  )
}

function useSubjects() {
  const { study, dispatch } = useApp()
  const set = (subjects) => dispatch({ type: 'SET_STUDY', payload: { subjects } })
  /** Returns its id. One that was deleted comes back with its hours. */
  const add = (text) => {
    const name = text.trim()
    const known = study.subjects.find(s => s.name.toLowerCase() === name.toLowerCase())
    if (known) {
      if (known.gone) set(study.subjects.map(s => (s === known ? { id: s.id, name } : s)))
      return known.id
    }
    const id = `subject_${Date.now()}`
    set([...study.subjects, { id, name }])
    return id
  }
  const remove = (id) => set(study.subjects.map(s => (s.id === id ? { ...s, gone: true } : s)))
  return { subjects: study.subjects.filter(s => !s.gone), add, remove }
}

function TimerCard({ subject, setSubject, addToast }) {
  const { study, studyTimer, dispatch } = useApp()
  const { timer, over, start, pause, resume, stop } = studyTimer
  const [now, setNow] = useState(() => Date.now())
  const running = timer !== null && timer.from !== null

  useEffect(() => {
    if (!running) return
    const tick = () => setNow(Date.now())
    const timerId = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timerId)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [running])

  const [min, max] = LIMITS.focus
  const change = (by) => {
    // To the next full five minutes
    const next = by > 0 ? Math.floor(study.focus / 5) * 5 + 5 : Math.ceil(study.focus / 5) * 5 - 5
    dispatch({ type: 'SET_STUDY', payload: { focus: Math.min(max, Math.max(min, next)) } })
  }
  const finish = () => {
    const session = sessionOf(timer)
    if (timer.kind === 'focus' && !session && !confirm('Less than a minute so far, so nothing is saved. Stop?')) return
    stop()
    if (session) addToast(`${minutesText(session.minutes)} of ${subjectName(study, session.subject)} saved`, 'success')
  }

  const rest = () => {
    const session = sessionOf(timer)
    setNow(Date.now())
    start('break', null)
    if (session) addToast(`${minutesText(session.minutes)} of ${subjectName(study, session.subject)} saved`, 'success')
  }

  if (timer) {
    const left = timeLeft(timer, now)
    const isFocus = timer.kind === 'focus'
    return (
      <section id="study-timer" className="glass-card p-5 space-y-5">
        <Ring share={left / (timer.minutes * 60_000)}>
          <span className="text-base font-semibold line-clamp-2 break-words max-w-full" style={{ color: 'var(--text-primary)' }}>{isFocus ? subjectName(study, timer.subject) : 'Break'}</span>
          <span id="study-clock" role="timer" className="text-[44px] leading-tight font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>{clockText(left)}</span>
          <span className="text-sm" style={SOFT}>
            {running ? `Until ${new Date(endsAt(timer)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : 'Paused'}
          </span>
        </Ring>
        <div className="flex gap-3">
          <button id="study-pause" onClick={running ? pause : () => { setNow(Date.now()); resume() }} className={`glass-btn flex-1 min-h-[52px] font-bold ${running ? '' : 'glass-btn-accent'}`}>
            {running ? <><Pause size={18} aria-hidden="true" /> Pause</> : <><Play size={18} aria-hidden="true" /> Go on</>}
          </button>
          <button id="study-stop" onClick={finish} className="glass-btn flex-1 min-h-[52px] font-bold"><Square size={16} aria-hidden="true" /> {isFocus ? 'Finish now' : 'End break'}</button>
        </div>
        {isFocus && (
          <button id="study-rest-now" onClick={rest} className="glass-btn w-full min-h-[48px] font-semibold"><Coffee size={18} aria-hidden="true" /> Take a break, {minutesText(study.rest)}</button>
        )}
      </section>
    )
  }

  const begin = (kind) => {
    setNow(Date.now())
    start(kind, kind === 'focus' ? subject : null)
  }
  const studied = over?.kind === 'focus'
  return (
    <section id="study-timer" className="glass-card p-5 space-y-5">
      {over && (
        <p id="study-over" role="status" className="text-center text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
          {studied ? `Well done! ${minutesText(over.minutes)} of ${subjectName(study, over.subject)} saved.` : 'The break is over. Ready for the next one?'}
        </p>
      )}
      <div className="flex items-center justify-center gap-4">
        <button id="study-less" onClick={() => change(-5)} disabled={study.focus <= min} aria-label="Shorter session" className="glass-btn w-12 h-12 !p-0 flex-shrink-0"><Minus size={20} /></button>
        <p className="text-center min-w-[120px]" aria-live="polite">
          <span id="study-length" className="block text-[44px] leading-tight font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>{study.focus}</span>
          <span className="block text-sm" style={SOFT}>{study.focus === 1 ? 'minute' : 'minutes'}</span>
        </p>
        <button id="study-more" onClick={() => change(5)} disabled={study.focus >= max} aria-label="Longer session" className="glass-btn w-12 h-12 !p-0 flex-shrink-0"><Plus size={20} /></button>
      </div>
      <SubjectPicker value={subject} onChange={setSubject} />
      <div className="flex gap-3">
        {studied && (
          <button id="study-break" onClick={() => begin('break')} className="glass-btn glass-btn-accent flex-1 min-h-[52px] font-bold"><Coffee size={18} aria-hidden="true" /> Break, {minutesText(study.rest)}</button>
        )}
        <button id="study-start" onClick={() => begin('focus')} className={`glass-btn flex-1 min-h-[52px] font-bold ${studied ? '' : 'glass-btn-accent'}`}>
          <Play size={18} aria-hidden="true" /> {studied ? 'Next session' : 'Start'}
        </button>
      </div>
    </section>
  )
}

function Bar({ share }) {
  return (
    <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--border-subtle)' }}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(1, share) * 100}%`, background: 'var(--accent)' }} />
    </div>
  )
}

function TodayCard({ today, onAdd }) {
  const { study, studyTimer, habits } = useApp()
  const minutes = minutesOn(study, today)
  const sessions = study.sessions[today] || []
  const habit = studyHabit(study, habits)
  const remove = (s) => {
    if (confirm(`Delete ${minutesText(s.minutes)} of ${subjectName(study, s.subject)}?`)) studyTimer.remove(today, s.id)
  }
  return (
    <Section title="Today">
      <p id="study-today" className="mb-2 text-base" style={SOFT}>
        <span className="text-2xl font-extrabold" style={{ color: 'var(--text-primary)' }}>{minutesText(minutes)}</span> of {minutesText(study.goal)}
      </p>
      <Bar share={minutes / study.goal} />
      <p className="mt-2 text-sm" style={SOFT}>
        {minutes >= study.goal ? 'Goal reached 🎉' : habit ? `At ${minutesText(study.goal)}, your habit “${habit.name}” is ticked for you.` : `${minutesText(study.goal - minutes)} to go.`}
      </p>
      {sessions.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
          {sessions.map(s => (
            <li key={s.id} className="flex items-center gap-3 min-h-[48px]">
              <span className="flex-1 min-w-0 text-[15px] font-semibold break-words" style={{ color: 'var(--text-primary)' }}>{subjectName(study, s.subject)}</span>
              <span className="text-[15px]" style={SOFT}>{minutesText(s.minutes)}</span>
              <button onClick={() => remove(s)} aria-label={`Delete ${minutesText(s.minutes)} of ${subjectName(study, s.subject)}`} className="w-11 h-11 -mr-2 flex items-center justify-center" style={{ color: 'var(--text-muted)' }}><Trash2 size={17} /></button>
            </li>
          ))}
        </ul>
      )}
      <button id="study-add" onClick={onAdd} className="glass-btn w-full mt-3 text-sm font-semibold"><Plus size={17} aria-hidden="true" /> Add time by hand</button>
    </Section>
  )
}

function WeekCard({ today }) {
  const { study } = useApp()
  const [picked, setPicked] = useState(null) // a day, or null for the whole week
  const week = studyWeek(study, today)
  const total = week.reduce((sum, d) => sum + d.minutes, 0)
  const most = Math.max(study.goal, ...week.map(d => d.minutes))
  const shown = week.find(d => d.day === picked)
  const subjects = bySubject(study, shown ? [shown.day] : week.map(d => d.day))
  const name = (day, weekday) => keyToDate(day).toLocaleDateString(undefined, { weekday })

  return (
    <Section title={shown ? name(shown.day, 'long') : 'This week'} note={shown && <button className="font-semibold underline min-h-[24px]" onClick={() => setPicked(null)}>Whole week</button>}>
      <p id="study-week" className="mb-3 text-2xl font-extrabold" aria-live="polite" style={{ color: 'var(--text-primary)' }}>{minutesText(shown ? shown.minutes : total)}</p>
      <div className="flex gap-1.5">
        {week.map(({ day, minutes }) => (
          <button
            key={day} type="button" aria-pressed={picked === day} aria-label={`${name(day, 'long')}, ${minutesText(minutes)}`} title={minutesText(minutes)}
            onClick={() => setPicked(picked === day ? null : day)} className="flex-1 min-w-0 flex flex-col items-center gap-1.5"
          >
            <span className="w-full max-w-[36px] h-[110px] flex items-end rounded-lg overflow-hidden" style={{ background: 'var(--border-subtle)', outline: picked === day ? '2px solid var(--accent)' : 'none', outlineOffset: 2 }}>
              <span className="w-full rounded-lg" style={{ height: `${minutes / most * 100}%`, minHeight: minutes ? 6 : 0, background: 'var(--accent)' }} />
            </span>
            <span className="text-[13px]" style={{ color: day === today ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: day === today ? 700 : 400 }}>{name(day, 'short')}</span>
          </button>
        ))}
      </div>
      {subjects.length > 0 ? (
        <ul id="study-subjects" className="mt-4 space-y-3">
          {subjects.map(s => (
            <li key={s.id}>
              <p className="flex justify-between gap-3 mb-1 text-[15px]">
                <span className="min-w-0 break-words font-semibold" style={{ color: 'var(--text-primary)' }}>{s.name}</span>
                <span className="flex-shrink-0" style={SOFT}>{minutesText(s.minutes)}</span>
              </p>
              <Bar share={s.minutes / subjects[0].minutes} />
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-[15px]" style={SOFT}>{shown ? 'Nothing on this day.' : 'Nothing yet this week.'}</p>}
    </Section>
  )
}

const within = ([min, max], text) => /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max

function Minutes({ id, label, value, onChange, limits }) {
  const bad = !within(limits, value)
  return (
    <div>
      <label htmlFor={id} className="section-label block mb-1.5">{label}</label>
      <input id={id} type="number" inputMode="numeric" min={limits[0]} max={limits[1]} value={value} onChange={e => onChange(e.target.value)} aria-invalid={bad} aria-describedby={bad ? `${id}-note` : undefined} className="glass-input" />
      {bad && <p id={`${id}-note`} className="text-sm mt-1.5" style={{ color: 'var(--danger)' }}>From {limits[0]} to {limits[1]} minutes</p>}
    </div>
  )
}

function AddTime({ today, subject, onClose }) {
  const { studyTimer } = useApp()
  const [picked, setPicked] = useState(subject)
  const [minutes, setMinutes] = useState('30')
  const limits = [1, 960]
  const save = () => {
    studyTimer.add({ id: `study_${Date.now()}`, day: today, subject: picked, minutes: Number(minutes) })
    onClose()
  }
  return (
    <Modal
      isOpen onClose={onClose} title="Add study time"
      footer={<>
        <button onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
        <button id="study-add-save" onClick={save} disabled={!within(limits, minutes)} className="glass-btn glass-btn-accent flex-1 font-bold">Add</button>
      </>}
    >
      <p className="text-[15px]" style={SOFT}>For what you studied today without the timer.</p>
      <Minutes id="study-add-minutes" label="Minutes" value={minutes} onChange={setMinutes} limits={limits} />
      <SubjectPicker value={picked} onChange={setPicked} />
    </Modal>
  )
}

function StudySettings({ onClose }) {
  const { study, habits, dispatch } = useApp()
  const { subjects, remove } = useSubjects()
  const ticked = studyHabit(study, habits)
  const [form, setForm] = useState({ goal: String(study.goal), focus: String(study.focus), rest: String(study.rest), alert: study.alert, habit: ticked?.id ?? '' })
  const set = (key) => (value) => setForm(f => ({ ...f, [key]: value }))
  const valid = Object.keys(LIMITS).every(key => within(LIMITS[key], form[key]))
  const save = () => {
    dispatch({
      type: 'SET_STUDY',
      payload: {
        goal: Number(form.goal), focus: Number(form.focus), rest: Number(form.rest), alert: form.alert,
        ...(form.habit !== (ticked?.id ?? '') && { habit: form.habit }),
      },
    })
    onClose()
  }
  return (
    <Modal
      isOpen onClose={onClose} title="Study settings"
      footer={<>
        <button onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
        <button id="study-settings-save" onClick={save} disabled={!valid} className="glass-btn glass-btn-accent flex-1 font-bold">Save</button>
      </>}
    >
      <Minutes id="study-goal" label="Goal for a day, in minutes" value={form.goal} onChange={set('goal')} limits={LIMITS.goal} />
      <div className="grid grid-cols-2 gap-3">
        <Minutes id="study-focus" label="Session" value={form.focus} onChange={set('focus')} limits={LIMITS.focus} />
        <Minutes id="study-rest" label="Break" value={form.rest} onChange={set('rest')} limits={LIMITS.rest} />
      </div>
      <div>
        <label htmlFor="study-habit" className="section-label block mb-1.5">Habit to tick at the goal</label>
        <select id="study-habit" value={form.habit} onChange={e => set('habit')(e.target.value)} className="glass-input">
          <option value="">None</option>
          {Object.values(habits).filter(h => h.type === 'good').map(h => <option key={h.id} value={h.id}>{h.icon} {h.name}</option>)}
        </select>
      </div>
      <Group>
        <SwitchRow id="study-alert" label="Tell me when the time is up" sub={isNative ? 'With a notification' : 'While LNbook is open in the browser'} value={form.alert} onChange={set('alert')} />
      </Group>
      {subjects.length > 0 && (
        <div>
          <h3 className="section-label mb-2">Subjects</h3>
          <ul className="glass-card divide-y divide-[var(--border-subtle)]">
            {subjects.map(s => (
              <li key={s.id} className="flex items-center gap-3 pl-4 pr-1 min-h-[52px]" style={{ color: 'var(--text-primary)' }}>
                <span className="flex-1 min-w-0 break-words text-[15px]">{s.name}</span>
                <button onClick={() => confirm(`Remove “${s.name}”? Its hours stay.`) && remove(s.id)} aria-label={`Remove ${s.name}`} className="w-11 h-11 flex items-center justify-center" style={{ color: 'var(--text-muted)' }}><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  )
}

function ExamLine({ today }) {
  const { countdowns } = useApp()
  const next = sortCountdowns(countdowns, today).coming[0]
  if (!next) return null
  return (
    <Link id="study-countdown" to="/countdowns" className="glass-card flex items-center gap-3 p-4" style={{ color: 'var(--text-primary)' }}>
      <span className="text-2xl leading-none flex-shrink-0" aria-hidden="true">{next.icon}</span>
      <span className="flex-1 min-w-0 text-[15px] font-semibold break-words">{next.name}</span>
      <span className="text-lg font-extrabold flex-shrink-0" style={{ color: 'var(--accent)' }}>{daysText(next.days)}</span>
      <ChevronRight size={18} aria-hidden="true" className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
    </Link>
  )
}

export default function Study() {
  const { study } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const { permission, exact, problem } = useNotificationSetup(addToast)
  const [picked, setSubject] = useState() // undefined = not touched yet
  const subject = picked === undefined ? lastSubject(study) : picked
  const [open, setOpen] = useState(null) // 'add' or 'settings'
  const today = todayKey()
  // One that was removed since can't be chosen any more
  const chosen = study.subjects.some(s => s.id === subject && !s.gone) ? subject : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Study</h1>
        <button id="study-settings" onClick={() => setOpen('settings')} aria-label="Study settings" className="glass-btn w-11 h-11 !p-0"><Settings size={20} /></button>
      </div>

      <TimerCard subject={chosen} setSubject={setSubject} addToast={addToast} />
      {study.alert && permission === 'denied' && <p className="text-sm px-1" style={SOFT}>{problem}</p>}
      {study.alert && permission === 'granted' && !exact && (
        <p className="text-sm px-1" style={SOFT}>
          The notification may come a few minutes late. <button className="font-semibold underline" onClick={openExactAlarmSettings}>Allow “Alarms &amp; reminders”</button> for the exact time.
        </p>
      )}
      <ExamLine today={today} />
      <TodayCard today={today} onAdd={() => setOpen('add')} />
      <WeekCard key={mondayOf(today)} today={today} />
      <Link id="study-widget" to="/widgets" className="glass-btn w-full text-sm font-semibold"><LayoutGrid size={18} aria-hidden="true" /> Put it on your home screen</Link>

      {open === 'add' && <AddTime today={today} subject={chosen} onClose={() => setOpen(null)} />}
      {open === 'settings' && <StudySettings onClose={() => setOpen(null)} />}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
