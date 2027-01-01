/** GoogleTasks.jsx — connect Google Tasks, and choose which lists to show. */
import { Copy, ListTodo, RefreshCw, Sparkles } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { canEdit } from '../lib/googleTasks'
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

const UPDATE_STEPS = [
  <>On a computer, open this page and press <b>Copy the new script</b>.</>,
  <>Open <a href="https://script.google.com/home" target="_blank" rel="noreferrer" className="font-semibold underline">your Google scripts</a> with the same Google account, and the script you made for LNbook.</>,
  <>Delete what is there, paste the new script, and press <b>Save</b>.</>,
  <>Press <b>Deploy → Manage deployments</b>, then the <b>pencil</b>. Under “Version” choose <b>New version</b>, and press <b>Deploy</b>. The link stays the same.</>,
  <>Press <b>Sync now</b> above. When this box is gone, it worked.</>,
]

/** For scripts from before names and dates could be changed here. */
function UpdateScript({ addToast }) {
  const { gtasks } = useApp()
  const copy = () => navigator.clipboard.writeText(tasksScript(gtasks.key)).then(
    () => addToast('Script copied', 'success'),
    () => addToast('Copying was blocked. Open this page in a browser on a computer.', 'error'),
  )
  return (
    <Section icon={Sparkles} title="Update your script, once">
      <Muted>Then you can also change names, details and dates here, and make lists. Everything else works without it.</Muted>
      <button id="gtasks-copy-new" onClick={copy} className="glass-btn glass-btn-accent px-4 text-sm font-bold my-4"><Copy size={18} /> Copy the new script</button>
      <ol className="space-y-3 text-sm list-decimal pl-5" style={{ color: 'var(--text-primary)' }}>
        {UPDATE_STEPS.map((step, i) => <li key={i} className="pl-1">{step}</li>)}
      </ol>
      <p className="text-xs mt-3" style={{ color: 'var(--text-secondary)' }}>The script has your private key in it. Don’t share it.</p>
    </Section>
  )
}

function Connected({ addToast }) {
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
          <Muted>Tick a task in either place and it is ticked in both. Deleting a Google task here deletes it in Google too.{canEdit(gtasks) ? ' You can change its name, details and date in both places.' : ' Change its name or date in Google Tasks.'}</Muted>
          <Muted>While LNbook is open, a change in Google shows up here within a minute. After it was closed, it syncs when you open it. Google shares only the date of a task, not its time or star.</Muted>
        </div>
      </Section>

      {!canEdit(gtasks) && lists.length > 0 && <UpdateScript addToast={addToast} />}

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
      ) : gtasks ? <Connected addToast={addToast} /> : (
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
