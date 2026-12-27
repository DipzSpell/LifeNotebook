/**
 * SheetSync.jsx — connect the habit sheet, see what is in sync, download it, or
 * upload an Excel file.
 */
import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { AlertCircle, BookOpen, CheckCircle2, Copy, Download, FileSpreadsheet, ListChecks, Plus, RefreshCw } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { scriptKey } from '../hooks/useSheetSync'
import { sheetScript } from '../lib/sheetScript'
import { downloadUrl, monthName, monthOf } from '../lib/sheetSync'
import { todayKey } from '../lib/storage'
import ExcelImport from '../components/ExcelImport'
import ProNote from '../components/ProNote'
import Section from '../components/ui/Section'
import Toast, { useToast } from '../components/ui/Toast'

const STEPS = [
  <>Open your habit sheet on a computer. Choose <b>Extensions → Apps Script</b>.</>,
  <>Delete what is there, paste the script, and press <b>Save</b>.</>,
  <>Press <b>Deploy → New deployment</b>, and pick the type <b>Web app</b>.</>,
  <>Set “Execute as” to <b>Me</b> and “Who has access” to <b>Anyone</b>. Press <b>Deploy</b> and allow access. Google warns that the app isn’t verified, because the script is your own: choose <b>Advanced</b>, then go on.</>,
  <>Copy the <b>Web app URL</b> and paste it below.</>,
]

const Muted = ({ children }) => <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{children}</p>

function ErrorNote({ children }) {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm" style={{ color: 'var(--danger)' }}>
      <AlertCircle size={18} className="flex-shrink-0 mt-0.5" /> {children}
    </p>
  )
}

function Connect({ addToast }) {
  const { uid, sheetSync } = useApp()
  const [url, setUrl] = useState('')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sheetScript(scriptKey(uid)))
      addToast('Script copied', 'success')
    } catch {
      addToast('Copying was blocked. Open this page in a browser on a computer.', 'error')
    }
  }
  const submit = (e) => {
    e.preventDefault()
    sheetSync.connect(url.trim()).then(() => addToast('Sheet connected', 'success'), err => addToast(err.message, 'error'))
  }

  return (
    <Section icon={FileSpreadsheet} title="Connect your sheet">
      <Muted>You do this once. After that, a tick in the app, on a widget or in the sheet shows up in all three.</Muted>
      <button id="sheet-copy" onClick={copy} className="glass-btn glass-btn-accent px-4 text-sm font-bold my-4">
        <Copy size={18} /> Copy the script
      </button>
      <ol className="space-y-3 text-sm list-decimal pl-5" style={{ color: 'var(--text-primary)' }}>
        {STEPS.map((step, i) => <li key={i} className="pl-1">{step}</li>)}
      </ol>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label htmlFor="sheet-url" className="section-label block">Web app URL</label>
        <input
          id="sheet-url" type="url" className="glass-input" autoComplete="off" value={url} onChange={e => setUrl(e.target.value)}
          placeholder="https://script.google.com/macros/s/…/exec"
        />
        <button id="sheet-connect" type="submit" disabled={!url.trim() || sheetSync.syncing} className="glass-btn glass-btn-accent w-full font-bold">
          {sheetSync.syncing ? 'Connecting…' : 'Connect'}
        </button>
      </form>
      <p className="text-xs mt-3" style={{ color: 'var(--text-secondary)' }}>
        The script has a private key in it. Don’t share it or the link: together they open your sheet.
      </p>
    </Section>
  )
}

function Status() {
  const { sheet, sheetSync } = useApp()
  const { syncing, error, lastSynced } = sheetSync
  return (
    <Section icon={FileSpreadsheet} title={sheet.name || 'Your sheet'}>
      {error ? <ErrorNote>{error}</ErrorNote> : (
        <p className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-primary)' }}>
          <CheckCircle2 size={18} style={{ color: 'var(--success)' }} />
          {syncing ? 'Syncing…' : lastSynced ? `Synced ${formatDistanceToNow(lastSynced, { addSuffix: true })}` : 'Connected'}
        </p>
      )}
      <div className="flex flex-wrap gap-2 mt-4">
        <button id="sheet-sync" disabled={syncing} onClick={() => sheetSync.sync().catch(() => {})} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
          <RefreshCw size={18} className={syncing ? 'animate-spin' : ''} /> Sync now
        </button>
        <a href={`https://docs.google.com/spreadsheets/d/${sheet.id}/edit`} target="_blank" rel="noreferrer" className="glass-btn px-4 text-sm">Open the sheet</a>
      </div>
    </Section>
  )
}

function Downloads() {
  const { sheet } = useApp()
  const now = monthOf(todayKey())
  const months = Object.keys(sheet.gids || {}).filter(m => m <= now).sort().reverse()
  const [month, setMonth] = useState(months[0])
  if (!months.length) return null
  return (
    <Section icon={Download} title="Download">
      <Muted>Downloads open in your browser. Sign in there with the Google account that owns the sheet.</Muted>
      <label htmlFor="sheet-month" className="section-label block mt-4 mb-1.5">Month</label>
      <select id="sheet-month" className="glass-input" value={month} onChange={e => setMonth(e.target.value)}>
        {months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}
      </select>
      <div className="flex flex-wrap gap-2 mt-3">
        <a id="sheet-pdf" href={downloadUrl(sheet, month)} target="_blank" rel="noreferrer" className="glass-btn glass-btn-accent px-4 text-sm font-bold">This month as PDF</a>
        <a id="sheet-xlsx" href={downloadUrl(sheet)} target="_blank" rel="noreferrer" className="glass-btn px-4 text-sm">Whole file as Excel</a>
      </div>
    </Section>
  )
}

function HabitRows({ addToast }) {
  const { sheet, habits, dispatch, sheetSync } = useApp()
  const month = monthOf(todayKey())
  const rows = Object.keys(sheet.cells?.[month] || {})
  const linked = new Set(Object.values(sheet.links))
  const appOnly = Object.values(habits).filter(h => h.type === 'good' && !linked.has(h.id))
  const run = (ask, done) => sheetSync.sync(ask).then(ok => addToast(ok ? done : 'A sync is running. Try again in a moment.', ok ? 'success' : 'info'), err => addToast(err.message, 'error'))

  return (
    <Section icon={ListChecks} title="Habits">
      <Muted>Rename, schedule or delete a habit on the Habits page. The sheet keeps its own row names.</Muted>
      <ul className="mt-3">
        {rows.map(name => {
          const habit = habits[sheet.links[name]]
          return (
            <li key={name} className="flex items-center justify-between gap-3 min-h-[44px] text-[15px]" style={{ color: 'var(--text-primary)' }}>
              <span className="min-w-0 break-words">{name}{habit && habit.name !== name && <span style={{ color: 'var(--text-secondary)' }}> = {habit.name}</span>}</span>
              {habit ? <CheckCircle2 size={18} className="flex-shrink-0" style={{ color: 'var(--success)' }} aria-label="In sync" /> : (
                <button className="glass-btn px-3 text-sm flex-shrink-0" disabled={sheetSync.syncing} onClick={() => {
                  dispatch({ type: 'UNLINK_SHEET_HABIT', payload: name })
                  setTimeout(() => run({}, `${name} is back in the app`), 100)
                }}>Add to app</button>
              )}
            </li>
          )
        })}
      </ul>
      {appOnly.length > 0 && (
        <>
          <h3 className="section-label mt-4 mb-2">Only in the app</h3>
          <div className="flex flex-wrap gap-2">
            {appOnly.map(h => (
              <button key={h.id} id={`sheet-add-${h.id}`} className="glass-btn px-3 text-sm" disabled={sheetSync.syncing}
                onClick={() => run({ addHabit: { name: h.name, from: month } }, `${h.name} added to the sheet`)}>
                <Plus size={16} /> {h.name}
              </button>
            ))}
          </div>
          <p className="text-xs mt-2" style={{ color: 'var(--text-secondary)' }}>Tap one to add a row for it, in this month’s tab and all later ones.</p>
        </>
      )}
    </Section>
  )
}

function StudyPlan({ addToast }) {
  const { sheet, sheetSync } = useApp()
  const create = () => sheetSync.sync({ createStudy: true }).then(ok => ok && addToast('STUDY PLAN tab added', 'success'), err => addToast(err.message, 'error'))
  const rows = Object.values(sheet.study || {}).filter(r => !r.gone)
  return (
    <Section icon={BookOpen} title="Study timetable">
      {sheet.study ? (
        <Muted>{rows.length} {rows.length === 1 ? 'line' : 'lines'} in the STUDY PLAN tab, {rows.filter(r => r.done).length} done. Fill in date, time and task there, or add a task here with the category Study.</Muted>
      ) : (
        <>
          <Muted>Your sheet has no timetable yet. This adds a STUDY PLAN tab with Date, Time, Task and Done. Its lines become tasks in the app and on the Today widget.</Muted>
          <button id="sheet-study" onClick={create} disabled={sheetSync.syncing} className="glass-btn glass-btn-accent px-4 text-sm font-bold mt-3"><Plus size={18} /> Add the tab</button>
        </>
      )}
    </Section>
  )
}

export default function SheetSync() {
  const { initialized, sheet, sheetSync } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  const [asking, setAsking] = useState(false)
  const { pro } = useApp()
  if (!initialized) return null

  return (
    <div className="space-y-4">
      <h1 className="page-title">Sheet and Excel</h1>
      {pro.locked ? (
        <ProNote id="sheet-locked" title="Part of Pro">
          {sheet?.id ? 'Your sheet stays connected, but it doesn’t update until you have Pro. Everything you saved is still in the app and in the sheet.' : 'Tick a habit in Google Sheets, in the app or on a widget, and all three show it. You can also upload your plan as an Excel file.'}
        </ProNote>
      ) : !sheet?.id ? <Connect addToast={addToast} /> : (
        <>
          <Status />
          <Downloads />
          <HabitRows addToast={addToast} />
          <StudyPlan addToast={addToast} />
          <div className="flex flex-wrap items-center gap-2">
            {asking ? (
              <>
                <p className="text-sm w-full" style={{ color: 'var(--text-secondary)' }}>Nothing is deleted in the app or the sheet. They just stop updating each other.</p>
                <button id="sheet-disconnect-yes" onClick={() => { setAsking(false); sheetSync.disconnect() }} className="glass-btn px-4 text-sm" style={{ color: 'var(--danger)' }}>Disconnect</button>
                <button onClick={() => setAsking(false)} className="glass-btn px-4 text-sm">Cancel</button>
              </>
            ) : <button id="sheet-disconnect" onClick={() => setAsking(true)} className="glass-btn px-4 text-sm">Disconnect sheet</button>}
          </div>
        </>
      )}
      {!pro.locked && <ExcelImport addToast={addToast} />}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
