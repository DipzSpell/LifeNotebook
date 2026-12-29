import { useState } from 'react'
import { motion } from 'framer-motion'
import { format, differenceInDays } from 'date-fns'
import { Navigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import Toast, { useToast } from '../components/ui/Toast'
import { supabase } from '../lib/supabase'
import { signedInRecently } from '../lib/pinLock'
import PinLock from '../components/PinLock'
import Modal from '../components/ui/Modal'
import EmojiMoodPicker from '../components/ui/EmojiMoodPicker'
import { Heart, KeyRound, Plus, Trash2 } from 'lucide-react'

const PIN_GUARD = 'lovePinGuard'
const PIN_TEXTS = {
  enter:   ['Private Space', 'Enter your 4-digit PIN'],
  create:  ['Set your PIN', 'Choose a 4-digit PIN for your private space'],
  confirm: ['Confirm your PIN', 'Enter the same PIN again'],
}

const PinPage = ({ children }) => <div className="min-h-[calc(100vh-8rem)] flex flex-col items-center justify-center">{children}</div>
const PinLink = (props) => <button type="button" className="mt-5 min-h-[44px] px-4 text-sm font-semibold underline text-soft" {...props} />

function AddEntryModal({ isOpen, onClose }) {
  const { dispatch } = useApp()
  const [form, setForm] = useState({ title: '', body: '', mood: 0, date: format(new Date(), 'yyyy-MM-dd') })

  const handleSave = () => {
    if (!form.body.trim() && !form.title.trim()) return
    dispatch({
      type: 'ADD_LOVE_ENTRY',
      payload: { id: Date.now().toString(), ...form, createdAt: new Date().toISOString() },
    })
    setForm({ title: '', body: '', mood: 0, date: format(new Date(), 'yyyy-MM-dd') })
    onClose()
  }

  const footer = (
    <>
      <button
        type="button"
        onClick={onClose}
        className="glass-btn w-1/2 text-sm font-semibold"
      >
        Cancel
      </button>
      <button
        id="love-add-entry-confirm"
        onClick={handleSave}
        disabled={!form.body.trim() && !form.title.trim()}
        className="glass-btn glass-btn-accent w-1/2" style={{ padding: '0.65rem 1rem', fontSize: 13, fontWeight: 700 }}
      >
        Save Entry
      </button>
    </>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="New entry" footer={footer}>
      <div>
        <label className="text-xs text-muted block mb-1">Date</label>
        <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
          className="glass-input text-sm" />
      </div>
      <div>
        <label className="text-xs text-muted block mb-1">Title (optional)</label>
        <input type="text" placeholder="e.g. A wonderful evening"
          value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
          className="glass-input text-sm" />
      </div>
      <div>
        <label className="text-xs text-muted block mb-1">Journal</label>
        <textarea rows={5} placeholder="Write your thoughts..."
          value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))}
          className="glass-input resize-none text-sm" />
      </div>
      <div>
        <label className="text-xs text-muted block mb-2">Mood</label>
        <EmojiMoodPicker value={form.mood} onChange={v => setForm(f => ({ ...f, mood: v }))} />
      </div>
    </Modal>
  )
}

function AddSpecialDateModal({ isOpen, onClose }) {
  const { dispatch } = useApp()
  const [form, setForm] = useState({ label: '', date: '', emoji: '💍' })
  const EMOJIS = ['💍','🎂','💕','🌹','✈️','🎉','💏','🌙','⭐','🏠']

  const handleSave = () => {
    if (!form.label || !form.date) return
    dispatch({
      type: 'ADD_SPECIAL_DATE',
      payload: { id: Date.now().toString(), ...form },
    })
    setForm({ label: '', date: '', emoji: '💍' })
    onClose()
  }

  const footer = (
    <>
      <button
        type="button"
        onClick={onClose}
        className="glass-btn w-1/2 text-sm font-semibold"
      >
        Cancel
      </button>
      <button
        id="love-add-date-confirm"
        onClick={handleSave}
        disabled={!form.label.trim() || !form.date}
        className="glass-btn glass-btn-accent w-1/2" style={{ padding: '0.65rem 1rem', fontSize: 13, fontWeight: 700 }}
      >
        Add Special Date
      </button>
    </>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Special Date" footer={footer}>
      <div>
        <label className="text-xs text-muted block mb-2">Pick an emoji</label>
        <div className="flex flex-wrap gap-2">
          {EMOJIS.map(e => (
            <button key={e} onClick={() => setForm(f => ({ ...f, emoji: e }))}
              className={`w-11 h-11 rounded-xl text-xl transition-all ${form.emoji === e ? 'bg-[var(--bg-base)] border-2 border-cyan-400' : 'bg-white/5'}`}>
              {e}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="text-xs text-muted block mb-1">Date Name</label>
        <input type="text" placeholder="e.g. Anniversary"
          value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
          className="glass-input text-sm" />
      </div>
      <div>
        <label className="text-xs text-muted block mb-1">Date</label>
        <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
          className="glass-input text-sm" />
      </div>
    </Modal>
  )
}

export default function LoveTracker() {
  const { loveTracker, settings, dispatch, initialized } = useApp()
  const { logout } = useAuth()
  const { toasts, addToast, removeToast } = useToast()
  const [unlocked, setUnlocked] = useState(false)
  const [settingPin, setSettingPin] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [addEntry, setAddEntry] = useState(false)
  const [addDate, setAddDate] = useState(false)
  const [tab, setTab] = useState('journal')

  if (settings?.loveTrackerEnabled === false) {
    return <Navigate to="/dashboard" replace />
  }

  // Until the saved state is here we can't tell "no PIN yet" from "not loaded"
  if (!initialized) return null

  const savedPin = loveTracker.pin
  if (settingPin || !savedPin) {
    return (
      <PinPage>
        <PinLock key="setup" mode="setup" texts={PIN_TEXTS} guard={PIN_GUARD}
          onSave={(pin) => {
            dispatch({ type: 'SET_LOVE_PIN', payload: pin })
            setSettingPin(false)
            setUnlocked(true)
            addToast('PIN saved', 'success')
          }}>
          {savedPin && <PinLink onClick={() => setSettingPin(false)}>Cancel</PinLink>}
        </PinLock>
      </PinPage>
    )
  }

  // A forgotten PIN needs proof of account ownership: a fresh sign-in
  const handleForgot = async () => {
    const { data } = await supabase.auth.getSession()
    if (signedInRecently(data?.session?.user?.last_sign_in_at)) setSettingPin(true)
    else setForgot(true)
  }

  if (!unlocked) {
    return (
      <>
        <PinPage>
          <PinLock key="unlock" mode="unlock" savedPin={savedPin} texts={PIN_TEXTS} guard={PIN_GUARD} onUnlock={() => setUnlocked(true)}>
            <PinLink onClick={handleForgot}>Forgot PIN?</PinLink>
          </PinLock>
        </PinPage>
        <Toast toasts={toasts} removeToast={removeToast} />
        <Modal isOpen={forgot} onClose={() => setForgot(false)} title="Forgot PIN?" footer={
          <button type="button"
            onClick={() => logout().catch(err => addToast(err.message || 'Could not log out', 'error'))}
            className="glass-btn glass-btn-accent w-full text-sm font-bold">
            Log out
          </button>
        }>
          <p className="text-sm text-soft leading-relaxed">
            Log out and sign in again, then open Love Tracker and tap “Forgot PIN?” within
            10 minutes to set a new one. Your entries are kept.
          </p>
        </Modal>
      </>
    )
  }

  const daysUntil = (dateStr) => {
    const now = new Date()
    const target = new Date(dateStr)
    target.setFullYear(now.getFullYear())
    if (target < now) target.setFullYear(now.getFullYear() + 1)
    return differenceInDays(target, now)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title text-white flex items-center gap-2">
            <Heart size={18} className="text-red-400" fill="currentColor" />Love Tracker
          </h1>
          <p className="text-xs text-muted">Your private space</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setSettingPin(true)} aria-label="Change PIN" title="Change PIN"
            className="w-11 h-11 rounded-full bg-white/5 flex items-center justify-center">
            <KeyRound size={16} className="text-soft" />
          </button>
          <button onClick={() => tab === 'journal' ? setAddEntry(true) : setAddDate(true)}
            aria-label={tab === 'journal' ? 'New entry' : 'Add special date'}
            className="w-11 h-11 rounded-full bg-cyan-400 text-on-accent flex items-center justify-center">
            <Plus size={20} />
          </button>
        </div>
      </div>

      {/* Tab toggle */}
      <div className="segmented">
        {[['journal', 'Journal'], ['dates', 'Special dates']].map(([val, label]) => (
          <button key={val} id={`love-tab-${val}`} aria-pressed={tab === val} onClick={() => setTab(val)}>{label}</button>
        ))}
      </div>

      {/* Journal Entries */}
      {tab === 'journal' && (
        <div className="space-y-3">
          {loveTracker.entries.length === 0 ? (
            <div className="glass-card p-10 text-center">
              <p className="text-4xl mb-2">💕</p>
              <p className="text-soft text-sm">No journal entries yet</p>
              <p className="text-muted text-xs mt-1">Tap + to add your first entry</p>
            </div>
          ) : (
            loveTracker.entries.map(entry => (
              <motion.div key={entry.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="glass-card p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-xs text-muted">{format(new Date(entry.date), 'MMMM d, yyyy')}</p>
                    {entry.title && <p className="text-sm font-bold text-white mt-0.5">{entry.title}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {entry.mood > 0 && (
                      <span className="text-xl">
                        {['','😭','😢','😟','😐','🙂','😊','😄','😁','🤩','🥳'][entry.mood]}
                      </span>
                    )}
                    <button onClick={() => dispatch({ type: 'DELETE_LOVE_ENTRY', payload: entry.id })}
                    className="w-10 h-10 flex items-center justify-center text-muted hover:text-red-400" aria-label="Delete">
                    <Trash2 size={18} />
                  </button>
                  </div>
                </div>
                <p className="text-sm text-soft leading-relaxed whitespace-pre-wrap">{entry.body}</p>
              </motion.div>
            ))
          )}
        </div>
      )}

      {/* Special Dates */}
      {tab === 'dates' && (
        <div className="space-y-3">
          {loveTracker.specialDates.length === 0 ? (
            <div className="glass-card p-10 text-center">
              <p className="text-4xl mb-2">📅</p>
              <p className="text-soft text-sm">No special dates added yet</p>
            </div>
          ) : (
            loveTracker.specialDates.map(d => {
              const days = daysUntil(d.date)
              return (
                <motion.div key={d.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  className="glass-card p-4 flex items-center gap-4">
                  <span className="text-3xl">{d.emoji}</span>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-white">{d.label}</p>
                    <p className="text-xs text-muted">{format(new Date(d.date), 'MMM d')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-red-400">{days}d</p>
                    <p className="text-xs text-muted">away</p>
                  </div>
                  <button onClick={() => dispatch({ type: 'DELETE_SPECIAL_DATE', payload: d.id })}
                    className="w-10 h-10 flex items-center justify-center text-muted hover:text-red-400" aria-label="Delete">
                    <Trash2 size={18} />
                  </button>
                </motion.div>
              )
            })
          )}
        </div>
      )}

      <Toast toasts={toasts} removeToast={removeToast} />
      <AddEntryModal isOpen={addEntry} onClose={() => setAddEntry(false)} />
      <AddSpecialDateModal isOpen={addDate} onClose={() => setAddDate(false)} />
    </div>
  )
}
