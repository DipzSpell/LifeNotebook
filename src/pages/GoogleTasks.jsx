/** GoogleTasks.jsx — connect Google Tasks, and choose which lists to show. */
import { ListTodo, RefreshCw } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { tasksScript } from '../lib/tasksScript'
import ProNote from '../components/ProNote'
import { Disconnect, Muted, ScriptConnect, SyncState } from '../components/ScriptConnect'
import Section from '../components/ui/Section'
import { Group, SwitchRow } from '../components/ui/SettingsList'
import Toast, { useToast } from '../components/ui/Toast'

const STEPS = [
  <>On a computer, sign in to LNbook and open this page there. Do every step in that browser.</>,
  <>Open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer" className="font-semibold underline">a new Google script</a>, with the Google account that has your tasks.</>,
  <>Delete what is there, paste the script, and press <b>Save</b>.</>,
  <>On the left, press <b>+</b> next to <b>Services</b>. Choose <b>Google Tasks API</b> and press <b>Add</b>.</>,
  <>Press <b>Deploy → New deployment</b>, and pick the type <b>Web app</b>.</>,
  <>Set “Execute as” to <b>Me</b> and “Who has access” to <b>Anyone</b>. Press <b>Deploy</b> and allow access. Google warns that the app isn’t verified, because the script is your own: choose <b>Advanced</b>, then go on.</>,
  <>Copy the <b>Web app URL</b> and paste it below. Your phone and tablet are then connected too.</>,
]

function Connected() {
  const { gtasks, tasksSync, dispatch } = useApp()
  const { lists, off, send } = gtasks
  const shown = lists.filter(l => !off.includes(l.id))
  const setSend = (id) => dispatch({ type: 'SET_GTASKS_SEND', payload: id })

  const setList = (id, on) => {
    dispatch({ type: 'SET_GTASKS_LIST', payload: { id, on } })
    if (on) setTimeout(() => tasksSync.sync().catch(() => {}), 100) // its error is on the page
  }

  return (
    <>
      <Section icon={ListTodo} title="Google Tasks">
        <SyncState {...tasksSync} />
        <div className="flex flex-wrap gap-2 mt-4">
          <button id="gtasks-sync" disabled={tasksSync.syncing} onClick={() => tasksSync.sync().catch(() => {})} className="glass-btn glass-btn-accent px-4 text-sm font-bold">
            <RefreshCw size={18} className={tasksSync.syncing ? 'animate-spin' : ''} /> Sync now
          </button>
          <a href="https://tasks.google.com" target="_blank" rel="noreferrer" className="glass-btn px-4 text-sm">Open Google Tasks</a>
        </div>
        <div className="mt-4 space-y-2">
          <Muted>Tick a task in either place and it is ticked in both. Deleting a Google task here deletes it in Google too. Change its text or date in Google Tasks.</Muted>
          <Muted>It syncs while LNbook is open. Google shares only the date of a task, not its time.</Muted>
        </div>
      </Section>

      {lists.length > 0 && (
        <Group title="Lists to show">
          {lists.map((l, i) => (
            <SwitchRow
              key={l.id} id={`gtasks-list-${i}`} label={l.title} value={!off.includes(l.id)} onChange={on => setList(l.id, on)}
              sub={send === l.id ? 'New tasks go here' : undefined}
            />
          ))}
        </Group>
      )}

      {shown.length > 0 && (
        <Group title="Tasks you make in LNbook">
          <SwitchRow
            id="gtasks-send" label="Add them to Google Tasks too" sub="Also the open ones you already have"
            value={Boolean(send)} onChange={on => setSend(on ? shown[0].id : null)}
          />
          {send && shown.length > 1 && (
            <div className="px-4 py-3">
              <label htmlFor="gtasks-to" className="section-label block mb-1.5">Add to the list</label>
              <select id="gtasks-to" className="glass-input" value={send} onChange={e => setSend(e.target.value)}>
                {shown.map(l => <option key={l.id} value={l.id}>{l.title}</option>)}
              </select>
            </div>
          )}
        </Group>
      )}

      <Disconnect id="gtasks" label="Disconnect Google Tasks" onDisconnect={tasksSync.disconnect}>
        Nothing is deleted. The tasks stay here and in Google; they just stop updating each other.
      </Disconnect>
    </>
  )
}

export default function GoogleTasks() {
  const { initialized, gtasks, tasksSync, pro } = useApp()
  const { toasts, addToast, removeToast } = useToast()
  if (!initialized) return null

  return (
    <div className="space-y-4">
      <h1 className="page-title">Google Tasks</h1>
      {pro.locked ? (
        <ProNote id="gtasks-locked" title="Part of Pro">
          {gtasks ? 'Your Google Tasks stay connected, but they don’t update until you have Pro. The tasks you have are still here.' : 'See your Google Tasks next to your own, and tick them off in either place.'}
        </ProNote>
      ) : gtasks ? <Connected /> : (
        <ScriptConnect
          id="gtasks" icon={ListTodo} title="Connect Google Tasks" steps={STEPS} keyName="gtasksKey" script={tasksScript}
          sync={tasksSync} done="Google Tasks connected" opens="your Google Tasks" addToast={addToast}
        >
          You do this once. After that your Google Tasks show up under Tasks, on Today and in your widgets.
        </ScriptConnect>
      )}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
