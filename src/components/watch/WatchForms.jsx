/** The sheets on the watch page. Each asks the watch what it has, and sends back what was changed. */
import { useEffect, useState } from 'react'
import { Plus, Trash2, UserPlus } from 'lucide-react'
import { askWatch, getWatch, pickContact, setTown, tellWatch } from '../../lib/watchLink'
import { storage } from '../../lib/storage'
import { DAYS, fromTime, isAlarm, isOn, QUICK_REPLIES, SETTINGS, toForm, toReminder, toTime, whenText } from '../../lib/watchSettings'
import Field from '../ui/Field'
import Modal from '../ui/Modal'
import { Group, Row, SwitchRow } from '../ui/SettingsList'

const Note = ({ children }) => <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{children}</p>
const Problem = ({ children }) => children && <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{children}</p>

/** Runs something for a sheet: one at a time, with its error shown in the sheet. */
function useWork() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work) => {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return { busy, error, run }
}

function Save({ busy, children = 'Save', ...button }) {
  return <button {...button} disabled={busy || button.disabled} className="glass-btn glass-btn-accent w-full text-[15px] font-bold">{busy ? 'Sending…' : children}</button>
}

const Choice = ({ id, label, value, options, onChange }) => (
  <div>
    <label htmlFor={id} className="section-label block mb-1.5">{label}</label>
    <select id={id} className="glass-input" value={value} onChange={e => onChange(Number(e.target.value))}>
      {options.every(([v]) => v !== value) && <option value={value}>{value}</option>}
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  </div>
)

function Hours({ form, change }) {
  const field = (label, hour, minute) => (
    <Field label={label} type="time" required value={toTime(form[hour], form[minute])}
      onChange={e => { if (e.target.value) { const [h, m] = fromTime(e.target.value); change({ [hour]: h, [minute]: m }) } }} />
  )
  return <div className="grid grid-cols-2 gap-3">{field('From', 'beginHour', 'beginMinute')}{field('To', 'endHour', 'endMinute')}</div>
}

/** One of SETTINGS. */
export function SettingSheet({ id, onClose, done }) {
  const setting = SETTINGS[id]
  const [form, setForm] = useState(null)
  const [unread, setUnread] = useState('')
  const { busy, error, run } = useWork()
  const change = (more) => setForm(f => ({ ...f, ...more }))

  useEffect(() => {
    let closed = false
    askWatch(setting.command).then(said => { if (!closed) setForm(toForm(setting, said)) }, err => { if (!closed) setUnread(err.message) })
    return () => { closed = true }
  }, [setting])

  const save = (e) => {
    e.preventDefault()
    run(async () => {
      await tellWatch(setting.command, setting.fix ? setting.fix(form) : form)
      done(`${setting.label} saved on the watch`)
    })
  }
  const pick = () => run(async () => { const chosen = await pickContact(); if (chosen?.number) change(chosen) })

  return (
    <Modal isOpen onClose={onClose} title={setting.label} size="sm">
      {unread ? <Problem>{unread}</Problem> : !form ? <p role="status" className="text-[15px]">Asking the watch…</p> : (
        <form onSubmit={save} className="space-y-4">
          {setting.contact && <button type="button" onClick={pick} disabled={busy} className="glass-btn w-full text-sm"><UserPlus size={18} /> Choose from contacts</button>}
          {setting.fields.map(({ name = 'hours', type, label, options, when, ...limits }) => {
            if (typeof when === 'function' ? !when(form) : when && !form[when]) return null
            if (type === 'hours') return <Hours key={name} form={form} change={change} />
            if (type === 'switch') return <Group key={name}><SwitchRow id={`watch-${name}`} label={label} value={Boolean(form[name])} onChange={on => change({ [name]: on ? 1 : 0 })} /></Group>
            if (type === 'choice') return <Choice key={name} id={`watch-${name}`} label={label} value={form[name]} options={options} onChange={v => change({ [name]: v })} />
            return <Field key={name} label={label} type={type} {...limits} required={type === 'number'} value={form[name] || ''}
              onChange={e => change({ [name]: type === 'number' ? Number(e.target.value) : e.target.value })} />
          })}
          {setting.note && <Note>{setting.note}</Note>}
          <Problem>{error}</Problem>
          <Save id="watch-save" type="submit" busy={busy} />
        </form>
      )}
    </Modal>
  )
}

const two = (n) => String(n).padStart(2, '0')
const MOST_TEXT = 40

function ReminderForm({ alarm, item, onSave, onDelete, busy, error }) {
  const [form, setForm] = useState(() => (item
    ? { ...item, alarm, time: toTime(item.hour, item.minute), date: item.year && !item.week ? `${item.year}-${two(item.month)}-${two(item.day)}` : '' }
    : { alarm, time: alarm ? '07:00' : '18:00', week: 0, on: 1, text: '', date: '' }))
  const change = (more) => setForm(f => ({ ...f, ...more }))
  return (
    <form onSubmit={e => { e.preventDefault(); onSave(toReminder(alarm ? { ...form, date: '' } : form)) }} className="space-y-4">
      {!alarm && <Field label="What" required maxLength={MOST_TEXT} value={form.text} onChange={e => change({ text: e.target.value })} />}
      <div className={alarm ? '' : 'grid grid-cols-2 gap-3'}>
        <Field label="Time" type="time" required value={form.time} onChange={e => change({ time: e.target.value })} />
        {!alarm && <Field label="Date" type="date" required={!form.week} disabled={Boolean(form.week)} value={form.week ? '' : form.date} onChange={e => change({ date: e.target.value })} />}
      </div>
      <div role="group" aria-label="Repeat on">
        <p className="section-label mb-1.5">Repeat</p>
        <div className="grid grid-cols-7 gap-1">
          {DAYS.map((day, d) => (
            <button key={day} type="button" aria-pressed={isOn(form.week, d)} onClick={() => change({ week: form.week ^ (1 << d) })} className="rounded-xl text-[13px] font-semibold"
              style={{ minHeight: 44, background: isOn(form.week, d) ? 'var(--accent)' : 'var(--bg-glass)', color: isOn(form.week, d) ? 'var(--on-accent)' : 'var(--text-primary)' }}>{day}</button>
          ))}
        </div>
      </div>
      {item && <Group><SwitchRow label="On" value={Boolean(form.on)} onChange={on => change({ on: on ? 1 : 0 })} /></Group>}
      <Problem>{error}</Problem>
      <Save id="reminder-save" type="submit" busy={busy} />
      {item && <button type="button" disabled={busy} onClick={() => onDelete(item)} className="glass-btn w-full text-sm" style={{ color: 'var(--danger)' }}><Trash2 size={18} /> Delete</button>}
    </form>
  )
}

/** Alarms, or events: both are in one list on the watch. */
export function RemindersSheet({ alarm, onClose }) {
  const [items, setItems] = useState(null)
  const [open, setOpen] = useState(null) // an item, or 'new'
  const { busy, error, run } = useWork()
  const word = alarm ? 'alarm' : 'event'

  const load = async () => setItems((await askWatch('reminders')).items.filter(i => isAlarm(i) === alarm))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  useEffect(() => { run(load) }, [])

  const save = (item) => run(async () => {
    await tellWatch('reminders', { what: item.id ? 1 : 0, id: item.id, type: item.type, items: [item] })
    await load()
    setOpen(null)
  })
  const remove = (item) => run(async () => {
    await tellWatch('reminders', { what: 2, id: item.id, type: item.type })
    await load()
    setOpen(null)
  })

  return (
    <Modal isOpen onClose={open ? () => setOpen(null) : onClose} size="sm" title={open === 'new' ? `New ${word}` : open ? `Change ${word}` : alarm ? 'Alarms' : 'Event reminders'}>
      {open ? <ReminderForm alarm={alarm} item={open === 'new' ? null : open} onSave={save} onDelete={remove} busy={busy} error={error} /> : (
        <div className="space-y-4">
          <Problem>{error}</Problem>
          {!items ? !error && <p role="status" className="text-[15px]">Asking the watch…</p> : (
            <>
              {items.length ? (
                <Group>
                  {items.map(i => (
                    <Row key={i.id} onClick={() => setOpen(i)} label={alarm ? toTime(i.hour, i.minute) : i.text || 'Event'}
                      sub={alarm ? whenText(i) : `${whenText(i)}, ${toTime(i.hour, i.minute)}`} value={i.on ? 'On' : 'Off'} />
                  ))}
                </Group>
              ) : <Note>{alarm ? 'No alarms on the watch. It buzzes even when your phone is away.' : 'Nothing yet. The watch buzzes and shows your text at that time.'}</Note>}
              <button id="reminder-new" onClick={() => setOpen('new')} className="glass-btn glass-btn-accent w-full text-[15px] font-bold"><Plus size={18} /> New {word}</button>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}

const MOST_CONTACTS = 20
const AT_ONCE = 5
const ownList = (key, otherwise) => storage.get(key, getWatch().account) || otherwise

export function ContactsSheet({ onClose, done }) {
  const [list, setList] = useState(() => ownList('watchContacts', []))
  const [typed, setTyped] = useState({ name: '', number: '' })
  const { busy, error, run } = useWork()
  const add = ({ name, number }) => setList(l => (l.some(c => c.number === number) ? l : [...l, { name: name.trim(), number: number.trim() }]))
  const pick = () => run(async () => { const chosen = await pickContact(); if (chosen?.number) add(chosen) })
  const save = () => run(async () => {
    await tellWatch('contacts', { part: 0, items: [] }) // empties the list
    for (let i = 0; i < list.length; i += AT_ONCE) await tellWatch('contacts', { part: 1, items: list.slice(i, i + AT_ONCE) })
    storage.set('watchContacts', list, getWatch().account)
    done('Contacts are on the watch')
  })
  const full = list.length >= MOST_CONTACTS

  return (
    <Modal isOpen onClose={onClose} title="Contacts on the watch" size="sm" footer={<Save id="contacts-save" busy={busy} onClick={save}>Send to the watch</Save>}>
      <Note>Call these people from your wrist. This list replaces the contacts that are on the watch now.</Note>
      <ul className="space-y-2">
        {list.map(c => (
          <li key={c.number} className="flex items-center gap-2 rounded-2xl pl-4" style={{ background: 'var(--bg-glass)' }}>
            <span className="flex-1 min-w-0 py-2"><b className="block truncate text-[15px]">{c.name}</b><span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{c.number}</span></span>
            <button aria-label={`Remove ${c.name}`} onClick={() => setList(l => l.filter(o => o !== c))} className="w-11 h-11 flex items-center justify-center flex-shrink-0" style={{ color: 'var(--danger)' }}><Trash2 size={18} /></button>
          </li>
        ))}
      </ul>
      {full ? <Note>That is the most: {MOST_CONTACTS}.</Note> : (
        <>
          <button onClick={pick} disabled={busy} className="glass-btn w-full text-sm"><UserPlus size={18} /> Choose from contacts</button>
          <form className="space-y-3" onSubmit={e => { e.preventDefault(); add(typed); setTyped({ name: '', number: '' }) }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name" required maxLength={30} value={typed.name} onChange={e => setTyped(t => ({ ...t, name: e.target.value }))} />
              <Field label="Number" type="tel" required pattern="[+0-9 \-]{3,20}" title="A phone number" value={typed.number} onChange={e => setTyped(t => ({ ...t, number: e.target.value }))} />
            </div>
            <button className="glass-btn w-full text-sm"><Plus size={18} /> Add</button>
          </form>
        </>
      )}
      <Problem>{error}</Problem>
    </Modal>
  )
}

const MESSAGES_ON = 15
export function RepliesSheet({ onClose, done }) {
  const [list, setList] = useState(() => ownList('watchReplies', QUICK_REPLIES))
  const { busy, error, run } = useWork()
  const save = (e) => {
    e.preventDefault()
    run(async () => {
      const texts = list.map(t => t.trim()).filter(Boolean)
      await tellWatch('replies', { items: texts.map(text => ({ text })) })
      await tellWatch('device', { value: MESSAGES_ON })
      storage.set('watchReplies', texts, getWatch().account)
      done('Quick replies are on the watch')
    })
  }
  return (
    <Modal isOpen onClose={onClose} title="Quick replies" size="sm">
      <form onSubmit={save} className="space-y-3">
        <Note>Answer a message from your wrist, in apps that allow a reply from the notification, such as WhatsApp.</Note>
        {QUICK_REPLIES.map((_, i) => <Field key={i} label={`Reply ${i + 1}`} maxLength={MOST_TEXT} value={list[i] || ''} onChange={e => setList(l => QUICK_REPLIES.map((__, j) => (j === i ? e.target.value : l[j] || '')))} />)}
        <Problem>{error}</Problem>
        <Save id="replies-save" type="submit" busy={busy} disabled={!list.some(t => t?.trim())}>Send to the watch</Save>
      </form>
    </Modal>
  )
}

export function WeatherSheet({ town, onClose, done }) {
  const [name, setName] = useState(town?.name || '')
  const { busy, error, run } = useWork()
  return (
    <Modal isOpen onClose={onClose} title="Weather on the watch" size="sm">
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); run(async () => { await setTown(name.trim()); done('The weather is on the watch') }) }}>
        <Field label="Your town" required value={name} onChange={e => setName(e.target.value)}
          help="Only the town goes to Open-Meteo, a free weather service. It is updated while LNbook is open." />
        <Problem>{error}</Problem>
        <Save id="weather-save" type="submit" busy={busy} />
        {town && <button type="button" onClick={() => run(async () => { await setTown(null); done('Weather is off') })} className="glass-btn w-full text-sm">Turn weather off</button>}
      </form>
    </Modal>
  )
}
