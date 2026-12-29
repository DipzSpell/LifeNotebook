/** Stands in front of the whole app until the PIN or fingerprint is given. Inside AppProvider, so saving goes on behind it. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Fingerprint } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { getLock, lastActive, markActive, PIN_GUARD, shouldLock, watchLock } from '../lib/appLock'
import { askFingerprint, hideInRecents } from '../lib/phone'
import Logo from './Logo'
import PinLock from './PinLock'

const TEXTS = { enter: ['LNbook is locked', 'Enter your PIN'] }

function LockScreen({ lock, visible, onOpen, askingRef, onAsked }) {
  const { logout } = useAuth()
  const { saved } = useApp()
  const [forgot, setForgot] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const ask = useCallback(async () => {
    if (askingRef.current) return
    askingRef.current = true
    const ok = await askFingerprint()
    askingRef.current = false
    if (ok) onOpen()
    else onAsked()
  }, [askingRef, onOpen, onAsked])

  // By itself once each time the app comes to the front; after that there is a button
  useEffect(() => { if (visible && lock.fingerprint) ask() }, [visible, lock.fingerprint, ask])

  const leave = async () => {
    setBusy(true)
    try { await logout() } catch {
      setError('Could not log out. Check your internet and try again.')
      setBusy(false)
    }
  }

  if (forgot) return (
    <div className="max-w-sm text-center space-y-4" style={{ color: 'var(--text-primary)' }}>
      <h2 className="text-xl font-extrabold">Forgot your PIN?</h2>
      <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
        Log out, then sign in again the way you always do. The lock is off after that, and you can choose a new PIN. What is saved in your account stays.
      </p>
      {!saved && <p className="text-[15px] font-semibold">Your latest changes aren’t in your account yet. Connect to the internet and wait a moment first.</p>}
      <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>{error}</p>
      <div className="flex gap-3">
        <button type="button" onClick={() => setForgot(false)} className="glass-btn flex-1 text-sm font-semibold">Back</button>
        <button type="button" id="lock-logout" onClick={leave} disabled={busy} className="glass-btn glass-btn-accent flex-1 text-sm font-bold">{busy ? 'Logging out…' : 'Log out'}</button>
      </div>
    </div>
  )

  return (
    <PinLock mode="unlock" savedPin={lock.pin} guard={PIN_GUARD} texts={TEXTS} onUnlock={onOpen}>
      <div className="mt-5 flex flex-col items-center gap-1">
        {lock.fingerprint && (
          <button type="button" id="lock-fingerprint" onClick={ask} className="glass-btn px-5 text-sm font-semibold"><Fingerprint size={20} aria-hidden="true" /> Use fingerprint</button>
        )}
        <button type="button" id="lock-forgot" onClick={() => setForgot(true)} className="min-h-[44px] px-4 text-sm font-semibold underline" style={{ color: 'var(--text-secondary)' }}>Forgot PIN?</button>
      </div>
    </PinLock>
  )
}

export default function AppLock({ children }) {
  const { uid } = useAuth().user
  const lock = useSyncExternalStore(watchLock, () => getLock(uid))
  const [locked, setLocked] = useState(() => shouldLock(getLock(uid), lastActive(uid)))
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const [opened, setOpened] = useState(!locked) // the pages stay as they are when it locks again later
  const askingRef = useRef(false)
  const screen = useRef(null)
  const lockedRef = useRef(locked)
  const look = useCallback(() => setVisible(document.visibilityState === 'visible'), [])

  const open = useCallback(() => {
    markActive(uid)
    setOpened(true)
    setLocked(false)
  }, [uid])

  useEffect(() => { hideInRecents(!!lock) }, [lock])

  // The terms and privacy pages are outside the lock: coming back from there is not a new start
  useEffect(() => { lockedRef.current = locked }, [locked])
  useEffect(() => () => { if (!lockedRef.current) markActive(uid) }, [uid])

  useEffect(() => {
    if (!lock) return
    if (!locked) markActive(uid)
    const onChange = () => {
      const now = document.visibilityState === 'visible'
      if (askingRef.current) return // the phone's own fingerprint screen can cover the app
      if (now && !locked && shouldLock(lock, lastActive(uid))) setLocked(true)
      if (!now && !locked) markActive(uid)
      look()
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [lock, locked, uid, look])

  // Also covered while it is in the background, so that nothing flashes by on coming back
  const covered = !!lock && (locked || !visible)
  useEffect(() => {
    if (!covered) return
    const behind = [...document.body.children].filter(el => el !== screen.current && !el.inert)
    behind.forEach(el => { el.inert = true })
    const before = document.activeElement
    before?.blur?.()
    // Escape would close a dialog behind the lock
    const stop = (e) => { if (e.key === 'Escape') e.stopImmediatePropagation() }
    window.addEventListener('keydown', stop, true)
    return () => {
      behind.forEach(el => { el.inert = false })
      window.removeEventListener('keydown', stop, true)
      if (before?.isConnected) before.focus?.({ preventScroll: true })
    }
  }, [covered])

  return (
    <>
      {opened && children}
      {covered && createPortal(
        <div
          ref={screen} id="app-lock" role="dialog" aria-modal="true" aria-label="LNbook is locked"
          className="fixed inset-0 overflow-y-auto flex flex-col items-center justify-center p-6" style={{ background: 'var(--bg-base)', zIndex: 9999 }}
        >
          {locked ? <LockScreen lock={lock} visible={visible} onOpen={open} askingRef={askingRef} onAsked={look} /> : <Logo size={64} />}
        </div>,
        document.body,
      )}
    </>
  )
}
