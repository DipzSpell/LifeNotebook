import { useEffect, useState } from 'react'
import { RefreshCw, Watch } from 'lucide-react'
import { searchBands } from '../../lib/band'
import Modal from '../ui/Modal'

const BUTTON = { padding: '0.65rem', fontSize: 13, fontWeight: 700 }
const TEXT = { fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }

/** The watches nearby. The website doesn't need it: the browser has its own list. */
export default function WatchSearch({ onClose, onChoose }) {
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
