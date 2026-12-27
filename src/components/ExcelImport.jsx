/** Upload an Excel file with a ready plan, look at what is in it, then add it. */
import { useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { FileSpreadsheet, Upload } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { planImport, readPlan } from '../lib/excelPlan'
import { gymSource } from '../lib/sheetSync'
import { todayKey } from '../lib/storage'
import { readXlsx } from '../lib/xlsx'
import Modal from './ui/Modal'
import Section from './ui/Section'

const MAX_SIZE = 10 * 1024 * 1024
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function Choice({ id, label, detail, checked, onChange }) {
  return (
    <label className="flex items-start gap-3 min-h-[44px] cursor-pointer" style={{ color: 'var(--text-primary)' }}>
      <input id={id} type="checkbox" className="w-5 h-5 mt-0.5 flex-shrink-0" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">{label}</span>
        <span className="block text-sm break-words" style={{ color: 'var(--text-secondary)' }}>{detail}</span>
      </span>
    </label>
  )
}

function names(list) {
  return list.length > 4 ? `${list.slice(0, 4).join(', ')} and ${list.length - 4} more` : list.join(', ')
}

function Preview({ file, plan, onClose, addToast }) {
  const app = useApp()
  const [use, setUse] = useState({ habits: true, gym: true, tasks: true })
  const { newHabits, ticks, tasks, gym } = planImport(app, plan, todayKey())
  const sheetHasGym = gymSource(app) === app.sheet && Boolean(app.sheet)

  const parts = [
    (newHabits.length > 0 || ticks.length > 0) && {
      key: 'habits', label: 'Habits',
      detail: [newHabits.length && `New: ${names(newHabits.map(h => h.name))}`, ticks.length && `${count(ticks.length, 'day')} to fill in`].filter(Boolean).join('. '),
    },
    gym && !sheetHasGym && {
      key: 'gym', label: 'Gym plan',
      detail: gym.gymWeek ? names(Object.values(gym.gymWeek).filter(w => w.items.length).map(w => w.title)) : count(Object.keys(gym.gymDays).length, 'planned day'),
    },
    tasks.length > 0 && { key: 'tasks', label: count(tasks.length, 'study task'), detail: names(tasks.map(t => t.title)) },
  ].filter(Boolean)
  const chosen = parts.filter(p => use[p.key]).map(p => p.key)

  const add = () => {
    const today = todayKey()
    app.dispatch({
      type: 'IMPORT_PLAN',
      payload: {
        newHabits: chosen.includes('habits') ? newHabits : [],
        ticks: chosen.includes('habits') ? ticks : [],
        tasks: chosen.includes('tasks') ? tasks : [],
        gym: chosen.includes('gym') ? gym : null,
        today,
      },
    })
    setTimeout(() => app.recalcPoints(today), 100)
    addToast('Added from your Excel file', 'success')
    onClose()
  }

  return (
    <Modal
      isOpen onClose={onClose} title="In this file"
      footer={parts.length > 0 && <button id="excel-add" onClick={add} disabled={!chosen.length} className="glass-btn glass-btn-accent w-full font-bold">Add to the app</button>}
    >
      <p className="text-sm break-words" style={{ color: 'var(--text-secondary)' }}>{file}</p>
      {parts.length > 0 ? (
        <>
          <div className="space-y-3">
            {parts.map(p => <Choice key={p.key} id={`excel-use-${p.key}`} label={p.label} detail={p.detail} checked={use[p.key]} onChange={v => setUse(u => ({ ...u, [p.key]: v }))} />)}
          </div>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Nothing you already have is changed or deleted.{chosen.includes('gym') && app.plan?.gymWeek && gym.gymWeek && ' Only the gym plan you uploaded before is replaced.'}
          </p>
        </>
      ) : <p id="excel-nothing" className="text-[15px]" style={{ color: 'var(--text-primary)' }}>There is nothing new to add. Everything this page can read is already in the app.</p>}
      {gym && sheetHasGym && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>The gym plan is left out, because yours comes from the connected Google Sheet.</p>}
      {plan.skipped > 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{count(plan.skipped, 'task')} left out: no date or day that could be read.</p>}
      {plan.ignored.length > 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Tabs not used: {names(plan.ignored)}.</p>}
    </Modal>
  )
}

export default function ExcelImport({ addToast }) {
  const inputRef = useRef(null)
  const [found, setFound] = useState(null)
  const [reading, setReading] = useState(false)

  const open = async (e) => {
    const file = e.target.files[0]
    e.target.value = '' // so that the same file can be picked again
    if (!file) return
    if (file.size > MAX_SIZE) return addToast('This file is larger than 10 MB.', 'error')
    setReading(true)
    try {
      const plan = readPlan(await readXlsx(await file.arrayBuffer()))
      if (!Object.keys(plan.months).length && !plan.gymWeek && !plan.tasks.length) {
        addToast(plan.skipped ? 'No date or day in this file could be read.' : 'No habits, gym plan or timetable found. Check the tab names and column titles below.', 'error')
      } else setFound({ file: file.name, plan })
    } catch (err) {
      console.warn('[Excel] Not read:', err)
      addToast(err.message.includes('.xlsx') ? err.message : 'This file could not be read. Save it again as .xlsx and retry.', 'error')
    }
    setReading(false)
  }

  return (
    <Section icon={FileSpreadsheet} title="Upload an Excel file">
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Add a plan you made in Excel. You see what is in it before anything is added.</p>
      <input ref={inputRef} id="excel-file" type="file" className="hidden" onChange={open}
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
      <div className="flex flex-wrap gap-2 my-4">
        <button id="excel-pick" onClick={() => inputRef.current.click()} disabled={reading} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
          <Upload size={18} /> {reading ? 'Reading…' : 'Choose a file'}
        </button>
        {/* The Android app can't save downloads from its own pages */}
        {!Capacitor.isNativePlatform() && <a id="excel-sample" href="/lnbook-plan.xlsx" download className="glass-btn px-4 text-sm">Get a sample file</a>}
      </div>
      <ul className="space-y-2 text-sm list-disc pl-5" style={{ color: 'var(--text-primary)' }}>
        <li><b>Timetable:</b> any tab with the columns Date, Time and Task. Use Day (Monday) instead of Date for something that repeats every week.</li>
        <li><b>Gym:</b> a tab named GYM PLAN with Day, Workout, Exercise, Sets and Note.</li>
        <li><b>Habits:</b> a tab named like Jan 2027. One row says Habit, then 1 to 31, with your habits below it.</li>
      </ul>
      {found && <Preview {...found} addToast={addToast} onClose={() => setFound(null)} />}
    </Section>
  )
}
