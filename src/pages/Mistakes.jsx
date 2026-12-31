/** Mistakes.jsx — mark the days a mistake was made, and see each month and year. */
import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, LayoutGrid, ListPlus, Plus, Trash2, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { dayText, keyToDate, todayKey } from '../lib/storage'
import {
  addMonths, countIn, daysIn, daysSince, isUsed, missing, monthOf, percent, readDates, textRows, yearIn, yearStats,
} from '../lib/mistakes'
import { readXlsx } from '../lib/xlsx'
import Modal from '../components/ui/Modal'
import Section from '../components/ui/Section'
import Toast, { useToast } from '../components/ui/Toast'

const SOFT = { color: 'var(--text-secondary)' }
const MAX_SIZE = 10 * 1024 * 1024
const FIRST_YEAR = 2000
const count = (n, word = 'mistake') => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`
const monthName = (month, style = 'long') => keyToDate(`${month}-01`).toLocaleDateString(undefined, { month: style })
const newMistake = (day) => ({ type: 'ADD_MISTAKE', payload: { day, id: `mistake_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` } })

function Stepper({ label, onBack, onNext, unit, id }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-3">
      <button id={`${id}-back`} onClick={onBack} disabled={!onBack} aria-label={`Previous ${unit}`} className="glass-btn w-11 h-11 !p-0"><ChevronLeft size={18} /></button>
      <h2 id={id} aria-live="polite" className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>{label}</h2>
      <button id={`${id}-next`} onClick={onNext} disabled={!onNext} aria-label={`Next ${unit}`} className="glass-btn w-11 h-11 !p-0"><ChevronRight size={18} /></button>
    </div>
  )
}

function MonthCard({ month, setMonth, today, onDay }) {
  const { mistakes } = useApp()
  const total = countIn(mistakes, month)
  const blanks = (keyToDate(`${month}-01`).getDay() + 6) % 7
  const days = Array.from({ length: daysIn(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)

  return (
    <section id="mistakes-calendar" className="glass-card p-4 sm:p-5 scroll-mt-20 lg:scroll-mt-4">
      <Stepper
        id="mistakes-month" unit="month" label={`${monthName(month)} ${month.slice(0, 4)}`}
        onBack={month > `${FIRST_YEAR}-01` ? () => setMonth(addMonths(month, -1)) : null}
        onNext={month < monthOf(today) ? () => setMonth(addMonths(month, 1)) : null}
      />
      <div className="mx-auto max-w-[460px]">
        <div className="grid grid-cols-7 gap-1.5 mb-1.5 text-center text-[13px]" style={SOFT} aria-hidden="true">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: blanks }, (_, i) => <span key={i} aria-hidden="true" />)}
          {days.map(day => {
            const n = mistakes[day]?.length || 0
            return (
              <button
                key={day} id={`day-${day}`} disabled={day > today} onClick={() => onDay(day)}
                aria-label={`${dayText(keyToDate(day))}, ${n ? count(n) : 'no mistakes'}`}
                className="aspect-square min-h-[40px] w-full rounded-xl flex flex-col items-center justify-center leading-none text-[15px]"
                style={{
                  background: n ? `rgb(var(--danger-rgb) / ${n > 1 ? 0.42 : 0.22})` : 'var(--bg-glass)',
                  color: 'var(--text-primary)', fontWeight: n ? 800 : 500, opacity: day > today ? 0.4 : 1,
                  boxShadow: day === today ? 'inset 0 0 0 2px var(--accent)' : 'none',
                }}
              >
                {Number(day.slice(8))}
                {n > 1 && <span className="text-[11px] mt-0.5 font-bold">×{n}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <p id="mistakes-month-total" className="mt-4 text-[15px]" style={SOFT}>
        {total ? <><b style={{ color: 'var(--text-primary)' }}>{count(total)}</b>, {percent(total / daysIn(month))} of the month.</> : 'No mistakes in this month.'} Tap a day to add or change one.
      </p>
      <Notes month={month} onDay={onDay} />
    </section>
  )
}

function Notes({ month, onDay }) {
  const { mistakes } = useApp()
  const notes = Object.keys(mistakes).filter(day => monthOf(day) === month).sort().reverse()
    .flatMap(day => mistakes[day].filter(m => m.note.trim()).map(m => ({ ...m, day })))
  if (!notes.length) return null
  return (
    <ul id="mistakes-notes" className="mt-3 divide-y divide-[var(--border-subtle)]">
      {notes.map(m => (
        <li key={m.id}>
          <button onClick={() => onDay(m.day)} className="w-full flex items-start gap-3 py-2.5 min-h-[44px] text-left text-[15px]">
            <span className="w-14 flex-shrink-0" style={SOFT}>{keyToDate(m.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            <span className="flex-1 min-w-0 break-words" style={{ color: 'var(--text-primary)' }}>{m.note}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Fact({ id, label, value, note, wide }) {
  return (
    <div id={id} className={`p-3 rounded-2xl ${wide ? 'col-span-2' : ''}`} style={{ background: 'var(--bg-glass)' }}>
      <p className="text-sm" style={SOFT}>{label}</p>
      <p className="text-xl font-extrabold break-words" style={{ color: 'var(--text-primary)' }}>{value}</p>
      {note && <p className="text-sm" style={SOFT}>{note}</p>}
    </div>
  )
}

function YearCard({ month, setMonth, today }) {
  const { mistakes } = useApp()
  const year = Number(month.slice(0, 4))
  const now = monthOf(today)
  const { months, total, average, best, worst, free } = yearStats(mistakes, year, today)
  const most = Math.max(...months.map(m => m.share)) || 1
  const go = (y) => {
    const same = `${y}-${month.slice(5)}`
    setMonth(same > now ? now : same)
  }
  const open = (m) => {
    setMonth(m)
    document.getElementById('mistakes-calendar').scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section className="glass-card p-4 sm:p-5">
      <Stepper
        id="mistakes-year" unit="year" label={year}
        onBack={year > FIRST_YEAR ? () => go(year - 1) : null} onNext={year < Number(now.slice(0, 4)) ? () => go(year + 1) : null}
      />
      <div className="grid grid-cols-2 gap-2 mb-4">
        <Fact id="year-total" label="Mistakes" value={total.toLocaleString()} />
        <Fact id="year-free" label="Days without one" value={free.toLocaleString()} />
        {average !== null && <Fact wide id="year-average" label="Monthly average" value={percent(average)} note={year === Number(now.slice(0, 4)) ? 'Finished months' : null} />}
        {best && <Fact id="year-best" label="Best month" value={monthName(best.month)} note={percent(best.share)} />}
        {worst && <Fact id="year-worst" label="Worst month" value={monthName(worst.month)} note={percent(worst.share)} />}
      </div>
      <ul>
        {months.map(m => (
          <li key={m.month}>
            <button
              id={`bar-${m.month}`} disabled={m.month > now} onClick={() => open(m.month)} aria-label={`${monthName(m.month)}, ${count(m.count)}, ${percent(m.share)}`}
              className="w-full flex items-center gap-3 min-h-[44px] text-[15px]" style={{ opacity: m.month > now ? 0.45 : 1 }}
            >
              <span className="w-9 flex-shrink-0 text-left" style={{ color: 'var(--text-primary)', fontWeight: m.month === month ? 800 : 500 }}>{monthName(m.month, 'short')}</span>
              <span className="flex-1 h-3 rounded overflow-hidden" style={{ background: 'var(--border-subtle)' }}>
                <span className="block h-full rounded" style={{ width: `${m.share / most * 100}%`, background: 'var(--danger)' }} />
              </span>
              <span className="w-6 flex-shrink-0 text-right font-bold" style={{ color: 'var(--text-primary)' }}>{m.tracked ? m.count : ''}</span>
              <span className="w-14 flex-shrink-0 text-right" style={SOFT}>{m.tracked ? percent(m.share) : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm" style={SOFT}>The % is mistakes ÷ days in the month. Two on one day count twice.</p>
    </section>
  )
}

function DayModal({ day, today, onClose }) {
  const { mistakes, dispatch } = useApp()
  const list = mistakes[day] || []
  const remove = (m) => {
    if (m.note.trim() && !confirm('Delete this mistake and its note?')) return
    dispatch({ type: 'DELETE_MISTAKE', payload: { day, id: m.id } })
  }
  return (
    <Modal
      isOpen onClose={onClose} title={day === today ? 'Today' : dayText(keyToDate(day))}
      footer={<button id="mistake-done" onClick={onClose} className="glass-btn glass-btn-accent flex-1 font-bold">Done</button>}
    >
      {list.length === 0 && <p className="text-[15px]" style={SOFT}>No mistakes on this day.</p>}
      {list.length > 0 && (
        <ul className="space-y-3">
          {list.map((m, i) => (
            <li key={m.id}>
              <label htmlFor={`note-${m.id}`} className="section-label block mb-1.5">Mistake{list.length > 1 && ` ${i + 1}`}</label>
              <div className="flex items-center gap-1">
                <input
                  id={`note-${m.id}`} type="text" maxLength={200} autoComplete="off" placeholder="What happened? (optional)" value={m.note} className="glass-input flex-1 min-w-0"
                  onChange={e => dispatch({ type: 'NOTE_MISTAKE', payload: { day, id: m.id, note: e.target.value } })}
                />
                <button onClick={() => remove(m)} aria-label={`Delete mistake ${i + 1}`} className="w-11 h-11 flex-shrink-0 flex items-center justify-center" style={{ color: 'var(--text-muted)' }}><Trash2 size={18} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button id="mistake-add" onClick={() => dispatch(newMistake(day))} className="glass-btn w-full text-sm font-semibold">
        <Plus size={17} aria-hidden="true" /> {list.length ? 'Add another' : 'Add a mistake'}
      </button>
    </Modal>
  )
}

function ManyModal({ startYear, today, onClose, onAdded, addToast }) {
  const { mistakes, dispatch } = useApp()
  const fileRef = useRef(null)
  const [text, setText] = useState('')
  const [year, setYear] = useState(String(startYear))
  const yearOk = /^20\d\d$/.test(year) && Number(year) <= Number(today.slice(0, 4))
  const { counts, skipped } = yearOk ? readDates(textRows(text), Number(year), today) : { counts: {}, skipped: [] }
  const found = Object.values(counts).reduce((sum, n) => sum + n, 0)
  const fresh = missing(mistakes, counts)
  const byMonth = {}
  for (const [day, n] of Object.entries(counts)) byMonth[monthOf(day)] = (byMonth[monthOf(day)] || 0) + n

  const change = (value) => {
    setText(value)
    const written = yearIn(textRows(value))
    if (written) setYear(String(written))
  }
  const pick = async (e) => {
    const file = e.target.files[0]
    e.target.value = '' // so that the same file can be picked again
    if (!file) return
    if (file.size > MAX_SIZE) return addToast('This file is larger than 10 MB.', 'error')
    try {
      const tabs = await readXlsx(await file.arrayBuffer())
      // The year is only for reading; what counts is that months with dates are there
      const tab = tabs.find(({ rows }) => Object.keys(readDates(rows, FIRST_YEAR, today).counts).length)
      if (!tab) return addToast('No months with dates found in this file.', 'error')
      change(tab.rows.map(cells => cells.slice(0, 2).join('\t')).join('\n'))
    } catch (err) {
      console.warn('[Mistakes] File not read:', err)
      addToast(err.message.includes('.xlsx') ? err.message : 'This file could not be read. Save it again as .xlsx and retry.', 'error')
    }
  }
  const add = () => {
    dispatch({ type: 'FILL_MISTAKES', payload: counts })
    addToast(`${count(fresh)} added`, 'success')
    onAdded(Object.keys(byMonth).sort().at(-1))
  }

  return (
    <Modal
      isOpen onClose={onClose} title="Add many dates"
      footer={<>
        <button onClick={onClose} className="glass-btn flex-1 font-semibold">Cancel</button>
        <button id="many-add" onClick={add} disabled={!fresh} className="glass-btn glass-btn-accent flex-1 font-bold">{fresh ? `Add ${fresh}` : 'Add'}</button>
      </>}
    >
      <p className="text-[15px]" style={SOFT}>Write one month on each line, or paste the rows from your sheet. For two mistakes on one day, write the date twice.</p>
      <div>
        <label htmlFor="many-year" className="section-label block mb-1.5">Year</label>
        <input id="many-year" type="number" inputMode="numeric" min={FIRST_YEAR} max={today.slice(0, 4)} value={year} onChange={e => setYear(e.target.value)} aria-invalid={!yearOk} aria-describedby={yearOk ? undefined : 'many-year-note'} className="glass-input" />
        {!yearOk && <p id="many-year-note" className="text-sm mt-1.5" style={{ color: 'var(--danger)' }}>From {FIRST_YEAR} to {today.slice(0, 4)}</p>}
      </div>
      <div>
        <label htmlFor="many-text" className="section-label block mb-1.5">Dates</label>
        <textarea id="many-text" rows={6} value={text} onChange={e => change(e.target.value)} placeholder={'January 3,9,11\nFebruary 5,12,12'} className="glass-input" />
        <input ref={fileRef} id="many-file" type="file" className="hidden" onChange={pick} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
        <button onClick={() => fileRef.current.click()} className="glass-btn w-full mt-2 text-sm font-semibold"><Upload size={17} aria-hidden="true" /> Read an Excel file</button>
      </div>
      <div id="many-found" aria-live="polite" className="space-y-2 text-[15px]" style={{ color: 'var(--text-primary)' }}>
        {found > 0 && (
          <>
            <p className="font-semibold">{count(found)} on {count(Object.keys(counts).length, 'day')}{fresh < found && `, ${fresh ? `${found - fresh} of them` : 'all'} already here`}</p>
            <p style={SOFT}>{Object.keys(byMonth).sort().map(m => `${monthName(m, 'short')} ${byMonth[m]}`).join(', ')}</p>
          </>
        )}
        {text.trim() && yearOk && !found && !skipped.length && <p>No dates found. Start each line with the month’s name.</p>}
        {skipped.length > 0 && <p style={{ color: 'var(--danger)' }}>Left out, because they don’t exist or are still to come: {skipped.slice(0, 8).join(', ')}{skipped.length > 8 && ` and ${skipped.length - 8} more`}</p>}
      </div>
    </Modal>
  )
}

export default function Mistakes() {
  const { mistakes, dispatch } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const today = todayKey()
  const [month, setMonth] = useState(monthOf(today))
  const [open, setOpen] = useState(null) // a day, or 'many'
  const since = daysSince(mistakes, today)

  const addToday = () => {
    dispatch(newMistake(today))
    setMonth(monthOf(today))
    setOpen(today)
  }

  return (
    <div className="space-y-4">
      <h1 className="page-title">Mistakes</h1>

      <Section title={since === null ? 'Learn from your mistakes' : 'Since the last mistake'}>
        {since === null
          ? <p className="text-[15px]" style={SOFT}>Mark each day you made one, and see your months get better.</p>
          : <p id="mistakes-since" className="text-[40px] leading-tight font-extrabold" style={{ color: 'var(--text-primary)' }}>{count(since, 'day')}</p>}
        <button id="mistakes-today" onClick={addToday} className="glass-btn glass-btn-accent w-full mt-4 font-bold">
          <Plus size={18} strokeWidth={2.5} aria-hidden="true" /> I made a mistake today
        </button>
      </Section>

      <MonthCard month={month} setMonth={setMonth} today={today} onDay={setOpen} />
      {isUsed(mistakes) && <YearCard month={month} setMonth={setMonth} today={today} />}

      <button id="mistakes-many" onClick={() => setOpen('many')} className="glass-btn w-full text-sm font-semibold">
        <ListPlus size={18} aria-hidden="true" /> Add many dates, or an Excel file
      </button>

      <Link id="mistakes-widget" to="/widgets" className="glass-btn w-full text-sm font-semibold">
        <LayoutGrid size={18} aria-hidden="true" /> Put it on your home screen
      </Link>

      {open === 'many' && (
        <ManyModal
          startYear={Number(month.slice(0, 4))} today={today} addToast={addToast} onClose={() => setOpen(null)}
          onAdded={(last) => { setMonth(last); setOpen(null) }}
        />
      )}
      {open && open !== 'many' && <DayModal day={open} today={today} onClose={() => setOpen(null)} />}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
