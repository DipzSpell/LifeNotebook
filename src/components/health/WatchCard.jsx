/** Steps, sleep, heart rate and calories from any watch, through its own app and Health Connect. */
import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { CheckCircle2, Link2Off, RefreshCw, Watch } from 'lucide-react'
import { BRANDS } from '../../lib/bandData'
import { isWatchSyncSupported } from '../../lib/healthConnectService'
import { storage } from '../../lib/storage'
import { sourceLabel } from '../../lib/watchData'

const BUTTON = { padding: '0.65rem', fontSize: 13, fontWeight: 700 }
const TEXT = { fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }

export default function WatchCard({ watch, onConnect, onSync, onDisconnect, onOpenSettings }) {
  const { connected, syncing, lastSynced, sources = [] } = watch
  const [brandId, setBrandId] = useState(() => storage.get('watchBrand') ?? 'fastrack')
  const brand = BRANDS.find(b => b.id === brandId) ?? BRANDS[0]
  const missing = brand.source ? !sources.includes(brand.source) : !sources.length

  const choose = (id) => { setBrandId(id); storage.set('watchBrand', id) }

  return (
    <div className="glass-card" style={{ padding: '1.2rem' }}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center" style={{ width: 34, height: 34, borderRadius: 12, background: 'rgb(var(--accent-rgb)/0.12)', color: 'var(--accent)' }}>
            <Watch size={17} />
          </div>
          <h2 className="section-label">Steps, sleep and more</h2>
        </div>
        {connected && <CheckCircle2 size={16} style={{ color: 'var(--success)' }} />}
      </div>

      <div role="group" aria-label="Your watch" className="flex flex-wrap gap-2 mb-3">
        {BRANDS.map(b => (
          <button key={b.id} aria-pressed={b.id === brand.id} onClick={() => choose(b.id)} className="px-3 rounded-full text-[13px] font-semibold"
            style={{ minHeight: 36, background: b.id === brand.id ? 'var(--accent)' : 'var(--border-subtle)', color: b.id === brand.id ? 'var(--on-accent)' : 'var(--text-primary)' }}>
            {b.name}
          </button>
        ))}
      </div>

      {connected && (
        <p style={{ ...TEXT, marginBottom: 12 }}>
          Last synced: <strong style={{ color: 'var(--text-primary)' }}>{lastSynced ? formatDistanceToNow(lastSynced, { addSuffix: true }) : 'never'}</strong>
          <br />
          Data from: <strong style={{ color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{sources.length ? sources.map(sourceLabel).join(', ') : 'no app yet'}</strong>
        </p>
      )}

      {(!connected || missing) && (
        <div style={{ marginBottom: 12 }}>
          {connected && <p style={{ ...TEXT, color: 'var(--text-primary)', fontWeight: 600 }}>Nothing from {brand.app} yet. Check these steps:</p>}
          <ol style={{ ...TEXT, paddingLeft: 18, listStyle: 'decimal' }}>
            <li>Connect the watch in {brand.app}, and let it sync there.</li>
            <li>In that app’s settings, turn on Health Connect and allow all data.</li>
            <li>Come back here and tap {connected ? 'Sync now' : 'Connect watch'}. After that it syncs by itself.</li>
          </ol>
          {!brand.shares && (
            <p style={{ ...TEXT, marginTop: 6 }}>No Health Connect in that app? Then it doesn’t share with other apps, and LNbook can’t get its steps and sleep.</p>
          )}
        </div>
      )}

      {!isWatchSyncSupported ? <p style={TEXT}>Do this in the LNbook Android app. Your watch data then shows up here too.</p> : connected ? (
        <div className="flex gap-2 flex-wrap">
          <button id="watch-sync-btn" onClick={onSync} disabled={syncing} className="glass-btn glass-btn-accent flex-1 disabled:opacity-60" style={BUTTON}>
            <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Syncing…' : 'Sync now'}
          </button>
          <button onClick={onOpenSettings} className="glass-btn" style={{ ...BUTTON, color: 'var(--text-secondary)' }}>Health Connect</button>
          <button onClick={onDisconnect} aria-label="Stop watch sync" title="Stop watch sync" className="glass-btn" style={{ ...BUTTON, color: 'var(--danger)' }}>
            <Link2Off size={13} />
          </button>
        </div>
      ) : (
        <button id="watch-connect-btn" onClick={onConnect} disabled={syncing} className="glass-btn glass-btn-accent w-full disabled:opacity-60" style={BUTTON}>
          {syncing ? <RefreshCw size={14} className="animate-spin" /> : <Watch size={14} />} {syncing ? 'Connecting…' : 'Connect watch'}
        </button>
      )}
    </div>
  )
}
