import { useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { CloudOff } from 'lucide-react'

const watch = (changed) => {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

export default function OfflineBar() {
  const online = useSyncExternalStore(watch, () => navigator.onLine)
  const { pathname } = useLocation()
  if (online) return null
  // Trades go straight to the account; everything else is kept on the device first
  const text = pathname === '/trading-journal' ? 'You’re offline. Trades can’t be saved right now.' : 'You’re offline. Changes are kept on this device for now.'
  return (
    <div role="status" className={`max-w-3xl mx-auto px-4 lg:px-8 ${pathname === '/dashboard' ? 'pt-[calc(0.75rem+env(safe-area-inset-top))]' : 'pt-3'}`}>
      <p className="flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm font-medium" style={{ background: 'var(--tint-steps)', color: 'var(--text-primary)' }}>
        <CloudOff size={18} aria-hidden="true" className="flex-shrink-0" /> {text}
      </p>
    </div>
  )
}
