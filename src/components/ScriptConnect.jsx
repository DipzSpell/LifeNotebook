/** ScriptConnect.jsx — connecting to a script in the user's own Google account; shared by the Sheet and Google Tasks pages. */
import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { AlertCircle, CheckCircle2, Copy } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { scriptKey } from '../lib/appsScript'
import Section from './ui/Section'

export const Muted = ({ children }) => <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{children}</p>

/** @param script makes the text to paste, from a key; @param opens what the key gives access to */
export function ScriptConnect({ id, icon, title, steps, keyName, script, sync, done, opens, addToast, children }) {
  const { uid } = useApp()
  const [url, setUrl] = useState('')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(script(scriptKey(uid, keyName)))
      addToast('Script copied', 'success')
    } catch {
      addToast('Copying was blocked. Open this page in a browser on a computer.', 'error')
    }
  }
  const submit = (e) => {
    e.preventDefault()
    sync.connect(url.trim()).then(() => addToast(done, 'success'), err => addToast(err.message, 'error'))
  }

  return (
    <Section icon={icon} title={title}>
      <Muted>{children}</Muted>
      <button id={`${id}-copy`} onClick={copy} className="glass-btn glass-btn-accent px-4 text-sm font-bold my-4">
        <Copy size={18} /> Copy the script
      </button>
      <ol className="space-y-3 text-sm list-decimal pl-5" style={{ color: 'var(--text-primary)' }}>
        {steps.map((step, i) => <li key={i} className="pl-1">{step}</li>)}
      </ol>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label htmlFor={`${id}-url`} className="section-label block">Web app URL</label>
        <input
          id={`${id}-url`} type="url" className="glass-input" autoComplete="off" value={url} onChange={e => setUrl(e.target.value)}
          placeholder="https://script.google.com/macros/s/…/exec"
        />
        <button id={`${id}-connect`} type="submit" disabled={!url.trim() || sync.syncing} className="glass-btn glass-btn-accent w-full font-bold">
          {sync.syncing ? 'Connecting…' : 'Connect'}
        </button>
      </form>
      <p className="text-xs mt-3" style={{ color: 'var(--text-secondary)' }}>
        The script has a private key in it. Don’t share it or the link: together they open {opens}.
      </p>
    </Section>
  )
}

export function SyncState({ syncing, error, lastSynced }) {
  return error ? (
    <p role="alert" className="flex items-start gap-2 text-sm" style={{ color: 'var(--danger)' }}>
      <AlertCircle size={18} className="flex-shrink-0 mt-0.5" /> {error}
    </p>
  ) : (
    <p className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-primary)' }}>
      <CheckCircle2 size={18} style={{ color: 'var(--success)' }} />
      {syncing ? 'Syncing…' : lastSynced ? `Synced ${formatDistanceToNow(lastSynced, { addSuffix: true })}` : 'Connected'}
    </p>
  )
}

/** Asks first; the children say what happens to the data. */
export function Disconnect({ id, label, onDisconnect, children }) {
  const [asking, setAsking] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {asking ? (
        <>
          <p className="text-sm w-full" style={{ color: 'var(--text-secondary)' }}>{children}</p>
          <button id={`${id}-disconnect-yes`} onClick={onDisconnect} className="glass-btn px-4 text-sm" style={{ color: 'var(--danger)' }}>Disconnect</button>
          <button onClick={() => setAsking(false)} className="glass-btn px-4 text-sm">Cancel</button>
        </>
      ) : <button id={`${id}-disconnect`} onClick={() => setAsking(true)} className="glass-btn px-4 text-sm">{label}</button>}
    </div>
  )
}
