/** Four digits: to get in (mode "unlock"), or to choose a new PIN (mode "setup"). */
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Delete, Lock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { clearFailures, hashPin, lockedUntil, recordFailure, verifyPin } from '../lib/pinLock'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']
const LENGTH = 4

/**
 * `texts`: { enter, create, confirm }, each [title, subtitle]. `guard` names the
 * counter of wrong tries. Children go under the keys.
 */
export default function PinLock({ mode, savedPin, texts, guard, icon: Icon = Lock, onUnlock, onSave, children }) {
  const { user } = useAuth()
  const uid = user?.uid
  const [pin, setPin] = useState('')
  const [firstPin, setFirstPin] = useState(null) // setup: the PIN awaiting confirmation
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [until, setUntil] = useState(() => (mode === 'unlock' ? lockedUntil(uid, guard) : 0))
  const [now, setNow] = useState(() => Date.now())

  const waitSeconds = Math.max(0, Math.ceil((until - now) / 1000))
  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= until) setUntil(0)
    }, 500)
    return () => clearInterval(timer)
  }, [until])

  const fail = (message) => {
    setError(message)
    setTimeout(() => { setPin(''); setBusy(false) }, 700)
  }

  const submit = async (entered) => {
    setBusy(true)
    try {
      if (mode === 'unlock') {
        if (await verifyPin(entered, savedPin)) {
          clearFailures(uid, guard)
          return onUnlock()
        }
        const lock = recordFailure(uid, guard)
        setNow(Date.now())
        setUntil(lock)
        return fail('Wrong PIN')
      }
      if (firstPin === null) {
        setFirstPin(entered)
        setPin('')
        return setBusy(false)
      }
      if (entered !== firstPin) {
        setFirstPin(null)
        return fail('The PINs didn’t match. Start again.')
      }
      const hashed = await hashPin(entered)
      clearFailures(uid, guard)
      onSave(hashed)
    } catch (err) {
      // Web Crypto only exists on https:// and localhost
      console.error('[PinLock] PIN check failed:', err)
      fail('A PIN needs a secure (https) connection')
    }
  }

  const disabled = busy || waitSeconds > 0
  const press = (key) => {
    if (disabled) return
    if (key === 'del') return setPin(p => p.slice(0, -1))
    if (pin.length >= LENGTH) return
    const next = pin + key
    setError('')
    setPin(next)
    if (next.length === LENGTH) submit(next)
  }

  // On a computer the number keys work too
  const pressRef = useRef(press)
  const root = useRef(null)
  useEffect(() => { pressRef.current = press })
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || root.current.closest('[inert]')) return // inert: behind the app lock
      if (/^\d$/.test(e.key)) pressRef.current(e.key)
      else if (e.key === 'Backspace') pressRef.current('del')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const [title, subtitle] = texts[mode === 'unlock' ? 'enter' : firstPin === null ? 'create' : 'confirm']
  const message = waitSeconds > 0 ? `Too many wrong tries. Wait ${waitSeconds} seconds.` : error

  return (
    <div ref={root} className="flex flex-col items-center text-center" style={{ color: 'var(--text-primary)' }}>
      <div className="w-16 h-16 rounded-2xl mb-3 flex items-center justify-center" style={{ background: 'var(--tint-sleep)' }}>
        <Icon size={28} aria-hidden="true" />
      </div>
      <h2 className="text-xl font-extrabold">{title}</h2>
      <p className="text-[15px] mt-1" style={{ color: 'var(--text-secondary)' }}>{subtitle}</p>
      <p role="alert" className="text-sm font-semibold mt-2 min-h-[1.25rem]" style={{ color: 'var(--danger)' }}>{message}</p>

      <motion.div
        role="img" aria-label={`${pin.length} of ${LENGTH} digits entered`} className="flex gap-4 my-5"
        animate={error ? { x: [0, -6, 6, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.4 }}
      >
        {Array.from({ length: LENGTH }, (_, i) => {
          const color = error ? 'var(--danger)' : i < pin.length ? 'var(--accent)' : 'var(--text-muted)'
          return <span key={i} className="w-4 h-4 rounded-full border-2" style={{ borderColor: color, background: i < pin.length ? color : 'transparent' }} />
        })}
      </motion.div>

      <div className="grid grid-cols-3 gap-3 w-64 max-w-full">
        {KEYS.map((key, i) => (key ? (
          <button
            key={i} type="button" aria-label={key === 'del' ? 'Delete digit' : key} disabled={waitSeconds > 0} onClick={() => press(key)}
            className="h-14 rounded-2xl text-xl font-bold flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40"
            style={{ background: key === 'del' ? 'transparent' : 'var(--bg-glass)', color: 'var(--text-primary)' }}
          >
            {key === 'del' ? <Delete size={22} aria-hidden="true" /> : key}
          </button>
        ) : <span key={i} />))}
      </div>
      {children}
    </div>
  )
}
