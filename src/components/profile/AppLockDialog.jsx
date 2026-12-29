/** Account → App lock: turn it on, choose when it asks, change the PIN, turn it off. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Fingerprint, KeyRound, LockOpen } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getLock, LOCK_AFTER, markActive, PIN_GUARD, removeLock, saveLock, watchLock } from '../../lib/appLock'
import { askFingerprint, canFingerprint } from '../../lib/phone'
import PinLock from '../PinLock'
import Modal from '../ui/Modal'
import { Row, SwitchRow } from '../ui/SettingsList'

const TEXTS = {
  enter: ['Enter your PIN', 'Then you can change the app lock'],
  create: ['Choose a PIN', '4 digits, asked for when LNbook opens'],
  confirm: ['Same PIN again', 'To be sure you know it'],
}

export default function AppLockDialog({ onClose, addToast }) {
  const { uid } = useAuth().user
  const lock = useSyncExternalStore(watchLock, () => getLock(uid))
  const [step, setStep] = useState(lock ? 'unlock' : 'setup') // then 'settings'
  const [canUse, setCanUse] = useState(false)
  useEffect(() => { canFingerprint().then(setCanUse) }, [])

  const save = (pin) => {
    const isNew = !lock
    markActive(uid)
    if (!saveLock(uid, { pin })) {
      addToast('This device could not save the lock. Free up some space and try again.', 'error')
      return onClose()
    }
    addToast(isNew ? 'App lock is on' : 'PIN changed', 'success')
    setStep('settings')
  }

  const setFingerprint = async (on) => {
    // Shows right away that it works
    if (on && !await askFingerprint()) return addToast('Your fingerprint wasn’t recognised. Try again.', 'error')
    saveLock(uid, { fingerprint: on })
  }

  const turnOff = () => {
    removeLock(uid)
    addToast('App lock is off', 'info')
    onClose()
  }

  return (
    <Modal isOpen onClose={onClose} title="App lock" size="sm">
      {step !== 'settings' ? (
        <PinLock key={step} mode={step} savedPin={lock?.pin} guard={PIN_GUARD} texts={TEXTS} onUnlock={() => setStep('settings')} onSave={save} />
      ) : lock && (
        <div className="space-y-5">
          <div>
            <p id="lock-after" className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Lock after leaving the app</p>
            <div className="segmented" role="group" aria-labelledby="lock-after">
              {LOCK_AFTER.map(([after, label]) => (
                <button key={after} type="button" aria-pressed={lock.after === after} onClick={() => saveLock(uid, { after })}>{label}</button>
              ))}
            </div>
            <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>Closing the app always locks it.</p>
          </div>
          <div className="glass-card overflow-hidden divide-y divide-[var(--border-subtle)]">
            {canUse && <SwitchRow id="lock-use-fingerprint" icon={Fingerprint} tint="var(--tint-tasks)" label="Fingerprint or face" sub="Your PIN keeps working too" value={lock.fingerprint} onChange={setFingerprint} />}
            <Row id="lock-change" icon={KeyRound} tint="var(--tint-water)" label="Change PIN" onClick={() => setStep('setup')} />
            <Row id="lock-off" icon={LockOpen} label="Turn off" onClick={turnOff} danger />
          </div>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Only for this device. Logging out turns it off. Home screen widgets and reminders can still be seen without the PIN.
          </p>
        </div>
      )}
    </Modal>
  )
}
