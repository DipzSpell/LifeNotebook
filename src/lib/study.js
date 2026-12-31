/**
 * study.js — the study timer and what was studied.
 *
 * state.study: {
 *   goal, focus, rest: minutes a day, a session and a break
 *   alert: send a notification when the time is up
 *   habit: id of the habit ticked at the daily goal, '' for none, null = one named Study
 *   subjects: [{ id, name, gone }]   gone: deleted, kept for the name of old sessions
 *   sessions: { [day it began]: [{ id, subject, minutes }] }
 * }
 * The running timer belongs to the device and isn't in the state; see hooks/useStudyTimer.js:
 *   { id, kind: 'focus' | 'break', subject, minutes, day, left: ms when last started, from: time of that, null = paused }
 */
import { addDays, dateKey, mondayOf, todayKey } from './storage.js'
import { isDone } from './habits.js'
import { reminderId } from './reminders.js'

const MINUTE = 60_000
export const LIMITS = { focus: [1, 180], rest: [1, 60], goal: [10, 960] }
export const NEW_STUDY = { goal: 120, focus: 25, rest: 5, alert: true, habit: null, subjects: [], sessions: {} }

// ── Timer ──
export const newTimer = (kind, subject, minutes, now = Date.now()) => ({
  id: `study_${now}_${Math.random().toString(36).slice(2, 7)}`, kind, subject, minutes, day: dateKey(now), left: minutes * MINUTE, from: now,
})
export const timeLeft = (timer, now = Date.now()) =>
  Math.max(0, timer.from === null ? timer.left : Math.min(timer.left, timer.left - (now - timer.from)))
/** null while paused */
export const endsAt = (timer) => (timer.from === null ? null : timer.from + timer.left)
export const paused = (timer, now = Date.now()) => ({ ...timer, left: timeLeft(timer, now), from: null })
export const resumed = (timer, now = Date.now()) => ({ ...timer, from: now })

/** What it adds to the day when it ends now; null for a break or less than a minute. */
export function sessionOf(timer, now = Date.now()) {
  const minutes = Math.floor((timer.minutes * MINUTE - timeLeft(timer, now)) / MINUTE)
  return timer.kind === 'focus' && minutes > 0 ? { id: timer.id, day: timer.day, subject: timer.subject, minutes } : null
}

/**
 * Buttons of the home screen widgets, pressed while the app was closed: oldest first,
 * each { id, at, do: 'focus' | 'break' | 'resume' | 'stop' }, the first two with minutes and subject.
 * StudyData.java does the same, to show it at once.
 */
export function pressTimer(timer, taps) {
  const sessions = []
  const close = (at) => {
    const session = timer && sessionOf(timer, at)
    if (session) sessions.push(session)
    timer = null
  }
  for (const { id, at, do: what, minutes, subject } of taps) {
    if (timer && timer.from !== null && timeLeft(timer, at) <= 0) close(at)
    if (what === 'resume') {
      if (timer?.from === null) timer = resumed(timer, at)
    } else {
      close(at)
      if (what !== 'stop') timer = { ...newTimer(what, what === 'focus' ? subject ?? null : null, minutes, at), id: `study_${id}` }
    }
  }
  return { timer, sessions }
}

/** "24:59", or "1:29:59" */
export function clockText(ms) {
  const s = Math.ceil(ms / 1000)
  const two = (n) => String(n).padStart(2, '0')
  const hours = Math.floor(s / 3600)
  return `${hours ? `${hours}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`
}

/** For notifications.js, which hands it to the phone in advance. */
export function studyReminder(timer, study) {
  const end = timer && endsAt(timer)
  if (!end || !study.alert) return null
  const focus = timer.kind === 'focus'
  return {
    key: `${timer.id}_${end}`, kind: 'study', at: new Date(end), path: '/study',
    title: focus ? 'Study time is up ✍️' : 'Break is over ☕',
    body: focus ? `${minutesText(timer.minutes)} of ${subjectName(study, timer.subject)} done. Take a break.` : 'Ready for the next one?',
  }
}

// ── What was studied ──
export function minutesText(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`
}
export const subjectName = (study, id) => study.subjects.find(s => s.id === id)?.name || 'Study'

/** Adds sessions ({ day, … }), leaving out those already there. */
export function withSessions(study, added) {
  const sessions = { ...study.sessions }
  for (const { day, ...session } of added) {
    if (!sessions[day]?.some(s => s.id === session.id)) sessions[day] = [...(sessions[day] || []), session]
  }
  return { ...study, sessions }
}
export function withoutSession(study, day, id) {
  const left = (study.sessions[day] || []).filter(s => s.id !== id)
  const { [day]: _day, ...others } = study.sessions
  return { ...study, sessions: left.length ? { ...others, [day]: left } : others }
}

export const minutesOn = (study, day) => (study.sessions[day] || []).reduce((sum, s) => sum + s.minutes, 0)

/** Monday to Sunday: [{ day, minutes }] */
export const studyWeek = (study, today = todayKey()) =>
  Array.from({ length: 7 }, (_, i) => addDays(mondayOf(today), i)).map(day => ({ day, minutes: minutesOn(study, day) }))

/** Minutes of each subject over those days, most first. */
export function bySubject(study, days) {
  const totals = {}
  for (const day of days) for (const s of study.sessions[day] || []) totals[s.subject || ''] = (totals[s.subject || ''] || 0) + s.minutes
  return Object.entries(totals).map(([id, minutes]) => ({ id, name: subjectName(study, id), minutes })).sort((a, b) => b.minutes - a.minutes)
}

/** The one studied last, to go on with; null when it was removed since. */
export function lastSubject(study) {
  const day = Object.keys(study.sessions).sort().at(-1)
  const id = day ? study.sessions[day].at(-1).subject : study.subjects.find(s => !s.gone)?.id
  return study.subjects.some(s => s.id === id && !s.gone) ? id : null
}

export const isUsed = (study) => study.subjects.length > 0 || Object.keys(study.sessions).length > 0

/** The habit that the daily goal ticks. */
export function studyHabit(study, habits) {
  if (study.habit !== null) return habits[study.habit]
  return habits.habit_study || Object.values(habits).find(h => h.type === 'good' && h.name.trim().toLowerCase() === 'study')
}

/** The changes for new sessions: the sessions, and the habit on days that now reach the goal. */
export function sessionActions({ study, habits }, added) {
  const after = withSessions(study, added)
  const habit = studyHabit(study, habits)
  const reached = [...new Set(added.map(s => s.day))]
    .filter(day => minutesOn(study, day) < study.goal && minutesOn(after, day) >= study.goal)
  return [
    { type: 'ADD_STUDY', payload: added },
    ...(habit ? reached.filter(day => !isDone(habit, day)).map(date => ({ type: 'LOG_HABIT', payload: { habitId: habit.id, date, status: 'done' } })) : []),
  ]
}

/** For StudyData.java, which adds a finished timer itself until the app has counted it. */
export function studySnapshot(study, timer, today) {
  const week = studyWeek(study, today)
  const monthStart = `${today.slice(0, 7)}-01`
  const from = week[0].day < monthStart ? week[0].day : monthStart
  const next = timer?.kind === 'focus' ? timer.subject : lastSubject(study)
  const notice = timer && studyReminder(timer, study)
  return {
    goal: study.goal, focus: study.focus, rest: study.rest, alert: study.alert,
    next: { id: next, name: subjectName(study, next) },
    // This month and this week
    days: Object.fromEntries(Object.keys(study.sessions).filter(day => day >= from).map(day => [day, minutesOn(study, day)])),
    today,
    todaySubjects: bySubject(study, [today]).map(({ name, minutes }) => ({ name, minutes })),
    monday: week[0].day,
    subjects: bySubject(study, week.map(d => d.day)).map(({ name, minutes }) => ({ name, minutes })),
    timer: timer && {
      focus: timer.kind === 'focus', name: subjectName(study, timer.subject), minutes: timer.minutes, day: timer.day,
      ends: endsAt(timer) ?? 0, left: timer.left,
      notice: notice ? reminderId(notice.key) : 0, // to take it back when stopped on the widget
    },
  }
}
