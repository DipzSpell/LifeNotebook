/** Live heart rate straight from a watch over Bluetooth. */
import { useEffect, useRef, useState } from 'react'
import { Battery, Bluetooth, BluetoothConnected, Check, Copy, HeartPulse, Link2Off, RefreshCw, Watch } from 'lucide-react'
import { useBand } from '../../hooks/useBand'
import { chooseBand, connectBand, disconnectBand, isApp, isBandSupported, searchBands } from '../../lib/band'
import { watchKind, watchReport } from '../../lib/bandData'
import Modal from '../ui/Modal'

const BUTTON = { padding: '0.65rem', fontSize: 13, fontWeight: 700 }
const TEXT = { fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }

/** The watches nearby. The website doesn't need it: the browser has its own list. */
function Search({ onClose, onChoose }) {
  const [found, setFound] = useState([])
  const [searching, setSearching] = useState(true)
  const [error, setError] = useState('')
  const [round, setRound] = useState(0)

  useEffect(() => {
    let stop, closed = false
    const add = (one) => setFound(list => (list.some(d => d.id === one.id) ? list : [...list, one]))
    searchBands(add, () => setSearching(false))
      .then(end => { if (closed) end(); else stop = end })
      .catch(err => { if (!closed) { setError(err.message); setSearching(false) } })
    return () => { closed = true; stop?.() }
  }, [round])

  const again = () => { setFound([]); setError(''); setSearching(true); setRound(n => n + 1) }

  return (
    <Modal isOpen onClose={onClose} title="Choose your watch" size="sm">
      <div className="space-y-3">
        {error ? <p role="alert" style={{ ...TEXT, color: 'var(--danger)' }}>{error}</p>
          : <p role="status" style={TEXT}>
              {searching ? 'Looking for watches. Keep yours close and its screen on.'
                : found.length ? 'Not in the list? Close the watch’s own app and search again.'
                  : 'Nothing found. Close the watch’s own app, wake the watch, and search again.'}
            </p>}
        <ul className="space-y-2">
          {found.map(d => (
            <li key={d.id}>
              <button onClick={() => onChoose(d)} className="glass-btn w-full justify-start" style={{ padding: '0.8rem', fontSize: 15, fontWeight: 600 }}>
                <Watch size={18} className="flex-shrink-0" />
                <span className="truncate">{d.name}</span>
                {d.known && <span className="ml-auto text-[13px] font-normal flex-shrink-0" style={{ color: 'var(--text-secondary)' }}>Paired</span>}
              </button>
            </li>
          ))}
        </ul>
        {searching ? <RefreshCw size={20} className="animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
          : <button onClick={again} className="glass-btn glass-btn-accent w-full" style={BUTTON}>Search again</button>}
      </div>
    </Modal>
  )
}

/** What the watch said about itself, to copy and send to us. */
function WatchDetails({ band }) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const { model, maker, firmware, services } = band.about
  const kind = watchKind(services)
  const report = watchReport(band)
  const copy = () => navigator.clipboard.writeText(report).then(() => setCopied(true)).catch(() => setFailed(true))
  const rows = [['Model', [maker, model].filter(Boolean).join(' ')], ['Firmware', firmware], ['Watch type', kind || 'Not known yet']].filter(([, value]) => value)

  return (
    <div id="watch-details" className="flex flex-col gap-3 rounded-2xl p-3" style={{ background: 'var(--bg-base)' }}>
      <dl className="space-y-1" style={{ fontSize: 14 }}>
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt style={{ color: 'var(--text-secondary)' }}>{label}</dt>
            <dd className="font-semibold text-right" style={{ color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{value}</dd>
          </div>
        ))}
      </dl>
      {failed && <textarea readOnly value={report} rows={4} onFocus={e => e.target.select()} aria-label="Watch details" className="glass-input w-full text-sm" />}
      <button id="watch-details-copy" onClick={copy} className="glass-btn w-full" style={BUTTON}>
        {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy watch details'}
      </button>
      <p style={TEXT}>Has no serial number or health data. Nothing is sent until you share it yourself.</p>
    </div>
  )
}

const HEADINGS = { connecting: 'Connecting…', waiting: 'Waiting for the watch to come near', connected: 'Connected' }

export default function BandCard({ onError }) {
  const band = useBand()
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  const on = band.state in HEADINGS

  const start = () => (isApp ? setOpen(true) : chooseBand().catch(err => onError(err.message)))
  const choose = (one) => {
    setOpen(false)
    connectBand(one).catch(err => onError(err.message))
  }

  return (
    <div className="glass-card" style={{ padding: '1.2rem' }}>
      <div className="flex items-center gap-2 mb-3">
        <div className="flex items-center justify-center flex-shrink-0" style={{ width: 34, height: 34, borderRadius: 12, background: 'rgb(var(--accent-rgb)/0.12)', color: 'var(--accent)' }}>
          {band.state === 'connected' ? <BluetoothConnected size={17} /> : <Bluetooth size={17} />}
        </div>
        <h2 className="section-label">Watch over Bluetooth</h2>
      </div>

      {!isBandSupported ? <p style={TEXT}>This browser can’t use Bluetooth. Use the LNbook Android app, or Chrome or Edge on a computer.</p> : on ? (
        <div className="space-y-3">
          <div role="status">
            <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0, overflowWrap: 'anywhere' }}>{band.name}</p>
            <p style={TEXT}>{HEADINGS[band.state]}</p>
          </div>
          {band.state === 'connected' && (
            <div className="flex items-center gap-4" style={{ color: 'var(--text-primary)', fontSize: 15 }}>
              <span className="flex items-center gap-2">
                <HeartPulse size={20} className={band.bpm ? 'bevel-heartbeat' : ''} style={{ color: 'var(--danger)' }} />
                {band.bpm ? <span><strong style={{ fontSize: 22 }}>{band.bpm}</strong> bpm</span> : 'Wear the watch to measure'}
              </span>
              {band.battery != null && <span className="flex items-center gap-1"><Battery size={18} style={{ color: 'var(--success)' }} />{band.battery}%</span>}
            </div>
          )}
          {band.about && <WatchDetails band={band} />}
          <button onClick={disconnectBand} className="glass-btn w-full" style={{ ...BUTTON, color: 'var(--danger)' }}>
            <Link2Off size={14} /> {band.state === 'connected' ? 'Disconnect' : 'Stop'}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {band.state === 'noHeart' ? (
            <p role="alert" style={{ ...TEXT, color: 'var(--text-primary)' }}>
              <strong>{band.name}</strong> answered, but it gives its data only to its own app. Some watches have a setting such as
              “Share heart rate” or “Broadcast heart rate”: turn it on and try again. For steps and sleep, use the watch card above.
            </p>
          ) : band.state === 'failed' ? (
            <p role="alert" style={{ ...TEXT, color: 'var(--text-primary)' }}>
              Could not connect to <strong>{band.name}</strong>. Close the watch’s own app or turn off its Bluetooth connection, keep the watch close, and try again.
            </p>
          ) : (
            <p style={TEXT}>
              See which watch you have, and your pulse straight from it if it shares that over Bluetooth.
              {isApp && ' After the first time it connects by itself.'}
            </p>
          )}
          {band.state === 'noHeart' && band.about && <WatchDetails key={band.id || band.name} band={band} />}
          <button id="ble-connect-btn" ref={button} onClick={start} className="glass-btn glass-btn-accent w-full" style={BUTTON}>
            <Bluetooth size={14} /> {band.state === 'off' ? 'Check my watch' : 'Try again'}
          </button>
        </div>
      )}
      {open && <Search onClose={() => { setOpen(false); button.current?.focus() }} onChoose={choose} />}
    </div>
  )
}
