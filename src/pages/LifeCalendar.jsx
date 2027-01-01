/** LifeCalendar.jsx — life in weeks, the year in days, and the days until a goal; also shown by three widgets. */
import { useEffect, useRef, useState } from 'react'
import { LayoutGrid, Lock, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { hasWidget, lockWallpaper } from '../hooks/useWidget'
import { columnsFor, DOT_COLOURS, goalDays, LIFE_YEARS, lifeWeeks, MOST_YEARS, yearDays } from '../lib/lifeCalendar'
import { daysText } from '../lib/countdowns'
import { dayText, keyToDate, todayKey } from '../lib/storage'
import { Group, InfoRow, SwitchRow } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const KINDS = [['life', 'Life'], ['year', 'Year'], ['goal', 'Goal']]
const LINK = 'font-semibold underline'

/** Dark in both themes, like the widgets. */
function Dots({ total, now, columns, colour, label }) {
  const canvas = useRef(null)
  const box = useRef(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    watcher.observe(box.current)
    return () => watcher.disconnect()
  }, [])

  const across = columns || columnsFor(total, width, width * 0.8)
  const cell = Math.min(width / across, 26)
  const rows = Math.ceil(total / across)

  useEffect(() => {
    if (!width) return
    const sharp = window.devicePixelRatio || 1
    canvas.current.width = Math.round(cell * across * sharp)
    canvas.current.height = Math.round(cell * rows * sharp)
    const c = canvas.current.getContext('2d')
    c.scale(sharp, sharp)
    for (let i = 0; i < total; i++) {
      c.beginPath()
      c.arc((i % across + 0.5) * cell, (Math.floor(i / across) + 0.5) * cell, cell * (i === now ? 0.42 : 0.34), 0, Math.PI * 2)
      c.fillStyle = i < now ? '#FFFFFF' : i === now ? colour : '#4A4551'
      c.fill()
    }
  }, [width, total, now, across, rows, cell, colour])

  return (
    <div ref={box}>
      <canvas ref={canvas} id="life-dots" role="img" aria-label={label} className="block mx-auto" style={{ width: cell * across, height: cell * rows }} />
    </div>
  )
}

function Birthday({ years, addToast }) {
  const { profile, settings, dispatch } = useApp()
  const { updateProfile } = useAuth()
  const [born, setBorn] = useState(profile?.dob || '')
  const [until, setUntil] = useState(String(years))
  const [busy, setBusy] = useState(false)
  const age = Number(until)
  const valid = born >= '1900-01-01' && Boolean(lifeWeeks(born)) && Number.isInteger(age) && age >= 1 && age <= MOST_YEARS
  const changed = born !== (profile?.dob || '') || age !== (settings?.lifeYears || LIFE_YEARS)

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      if (born !== profile?.dob) {
        await updateProfile({ dob: born })
        dispatch({ type: 'UPDATE_PROFILE', payload: { dob: born } })
      }
      dispatch({ type: 'UPDATE_SETTINGS', payload: { lifeYears: age } })
    } catch (err) {
      addToast(err.message || 'Could not save your birthday. Try again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form id="life-form" onSubmit={save} className="glass-card p-4 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="life-born" className="section-label block mb-1.5">Your birthday</label>
          <input id="life-born" type="date" min="1900-01-01" max={todayKey()} value={born} onChange={e => setBorn(e.target.value)} className="glass-input" />
        </div>
        <div className="min-w-0">
          <label htmlFor="life-years" className="section-label block mb-1.5">Show up to age</label>
          <input id="life-years" type="number" inputMode="numeric" min="1" max={MOST_YEARS} value={until} onChange={e => setUntil(e.target.value)} className="glass-input" />
        </div>
      </div>
      {changed && <button type="submit" id="life-save" disabled={!valid || busy} className="glass-btn glass-btn-accent w-full text-sm font-bold">{busy ? 'Saving…' : 'Save'}</button>}
    </form>
  )
}

/** Puts the calendar on show on the phone's lock screen; LockWallpaper.java draws it. */
function LockScreen({ kind, name, addToast }) {
  const { pro } = useApp()
  const [wallpaper, setWallpaper] = useState(null)
  const [busy, setBusy] = useState(false)

  // Another wallpaper may have been chosen in the phone's settings meanwhile
  useEffect(() => {
    if (!hasWidget) return
    const check = () => { if (document.visibilityState === 'visible') lockWallpaper().then(setWallpaper).catch(() => {}) }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  const change = async (on) => {
    if (busy) return
    setBusy(true)
    try {
      const now = await lockWallpaper(on ? kind : '')
      setWallpaper(now)
      if (on && now.kind !== kind) addToast('Your phone did not let LNbook change the lock screen.', 'error')
      else addToast(on ? `${name} is on your lock screen` : 'Removed from your lock screen', 'success')
    } catch {
      addToast('Could not change the lock screen. Try again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!hasWidget) return <Group><InfoRow id="life-lock-app" icon={Smartphone} label="On your lock screen" sub="The Android app can show this calendar as your lock screen wallpaper." /></Group>
  if (pro.locked) return <Link id="life-lock-pro" to="/plans" className="glass-btn w-full text-sm font-semibold"><Lock size={18} aria-hidden="true" /> Lock screen wallpaper is part of Pro</Link>
  if (!wallpaper?.supported) return null
  return (
    <Group>
      <SwitchRow id="life-lock" icon={Smartphone} label="Lock screen wallpaper" value={wallpaper.kind === kind} onChange={change}
        sub={wallpaper.kind === kind ? 'Gets its new dot every night. Your home screen stays as it is.' : 'Shows this calendar on your lock screen, in place of the wallpaper you have there now.'} />
    </Group>
  )
}

export default function LifeCalendar() {
  const { profile, settings, countdowns, dispatch } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const [kind, setKind] = useState('life')
  const today = todayKey()
  const years = settings?.lifeYears || LIFE_YEARS
  const colour = settings?.dotColour || DOT_COLOURS[0][1]
  const shown = { life: () => lifeWeeks(profile?.dob, years, today), year: () => yearDays(today), goal: () => goalDays(countdowns, today) }[kind]()

  const title = { life: 'My life in weeks', year: today.slice(0, 4), goal: shown?.name && `${shown.icon || ''} ${shown.name}`.trim() }[kind]
  const left = shown && (kind === 'life' ? `${shown.left.toLocaleString()} weeks left` : `${daysText(kind === 'goal' ? shown.days : shown.left).replace('Today', '0 days')} left`)
  const about = {
    life: `Each dot is a week, each row about a year, up to the age of ${years}.`,
    year: 'Each dot is a day of this year.',
    goal: shown?.day && `Each dot is a ${shown.weeks ? 'week' : 'day'} until ${dayText(keyToDate(shown.day))}.`,
  }[kind]

  return (
    <div className="space-y-4 max-w-xl">
      <h1 className="page-title">Life calendar</h1>
      <div className="segmented" role="group" aria-label="Calendar">
        {KINDS.map(([id, label]) => <button key={id} id={`life-${id}`} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}
      </div>

      {shown ? (
        <section className="p-5 space-y-4 text-center" style={{ background: '#141216', borderRadius: 24, color: '#FFFFFF' }}>
          <h2 className="text-lg font-bold break-words">{title}</h2>
          <Dots key={kind} {...shown} columns={{ life: 52, year: 19 }[kind]} colour={colour} label={`${left}, ${shown.percent}% is over`} />
          <p id="life-left" className="text-base font-bold" style={{ color: colour }}>{left} <span style={{ color: '#C9B9D8' }}>· {shown.percent}%</span></p>
          <p className="text-sm" style={{ color: '#C9B9D8' }}>{about}</p>
        </section>
      ) : (
        <p className="glass-card p-8 text-center text-base" style={{ color: 'var(--text-secondary)' }}>
          {kind === 'life' ? 'Add your birthday below to see your life in weeks.' : <>Add a date under <Link className={LINK} to="/countdowns">Countdowns</Link>, such as an exam, and it shows here.</>}
        </p>
      )}

      {kind === 'life' && <Birthday years={years} addToast={addToast} />}
      {kind === 'goal' && shown && (
        <p className="text-sm px-1" style={{ color: 'var(--text-secondary)' }}>
          This is your nearest date, or the one with “Show first”. Change it, or the day it starts, under <Link className={LINK} to="/countdowns">Countdowns</Link>.
        </p>
      )}

      <div>
        <h2 className="section-label px-1 mb-2">Colour of today</h2>
        <div role="group" aria-label="Colour of today" className="flex gap-3">
          {DOT_COLOURS.map(([name, hex]) => (
            <button key={hex} type="button" aria-label={name} aria-pressed={colour === hex} onClick={() => dispatch({ type: 'UPDATE_SETTINGS', payload: { dotColour: hex } })}
              className="w-11 h-11 rounded-full flex items-center justify-center" style={{ border: `2px solid ${colour === hex ? 'var(--text-primary)' : 'transparent'}` }}>
              <span className="w-8 h-8 rounded-full" style={{ background: hex, border: '1px solid var(--text-muted)' }} />
            </button>
          ))}
        </div>
      </div>

      {shown && <LockScreen kind={kind} name={{ life: 'Life calendar', year: 'Year calendar', goal: 'Goal calendar' }[kind]} addToast={addToast} />}

      <Link id="life-widget" to="/widgets" className="glass-btn w-full text-sm font-semibold">
        <LayoutGrid size={18} aria-hidden="true" /> Put it on your home screen
      </Link>
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
