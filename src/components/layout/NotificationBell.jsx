/**
 * NotificationBell.jsx — self-contained bell button + dropdown, extracted
 * out of TopBar.jsx so Dashboard's own consolidated mobile header can reuse
 * it without duplicating the open/close-on-outside-click logic.
 */
import { useState, useRef, useEffect } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { Bell, CheckCircle2, Flame, X, Zap } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useApp } from '../../context/AppContext'

const TYPE_CONFIG = {
  points: { icon: Zap,   tint: 'var(--tint-mood)' },
  streak: { icon: Flame, tint: 'var(--tint-steps)' },
  system: { icon: Bell,  tint: 'var(--tint-water)' },
}

function NotifItem({ notif }) {
  const { icon: Icon, tint } = TYPE_CONFIG[notif.type] || TYPE_CONFIG.system
  const ago = formatDistanceToNow(new Date(notif.time), { addSuffix: true })

  return (
    <div className={`flex items-start gap-3 px-4 py-3 border-b border-white/5 last:border-0 ${!notif.read ? 'bg-white/[0.03]' : ''}`}>
      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: tint, color: 'var(--text-primary)' }}>
        <Icon size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-semibold leading-tight ${notif.read ? 'text-soft' : 'text-white'}`}>
          {notif.title}
        </p>
        {notif.description && (
          <p className="text-xs text-muted mt-0.5 leading-relaxed">{notif.description}</p>
        )}
        <p className="text-xs text-muted mt-1">{ago}</p>
      </div>
      {!notif.read && (
        <div className="w-2 h-2 rounded-full bg-[var(--primary)] flex-shrink-0 mt-1.5" />
      )}
    </div>
  )
}

function NotifDropdown({ onClose, align }) {
  const { notifications, markAllNotificationsRead } = useApp()

  return (
    <motion.div
      key="notif-panel"
      initial={{ opacity: 0, y: -8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-full mt-2 w-80 max-w-[calc(100vw-2.5rem)] rounded-2xl z-50 overflow-hidden transform-gpu`}
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-pop)' }}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
        <div className="flex items-center gap-2">
          <Bell size={14} className="text-[var(--primary)]" />
          <span className="text-sm font-bold text-white">Notifications</span>
          {notifications.filter(n => !n.read).length > 0 && (
            <span className="text-xs font-bold bg-cyan-400/15 text-cyan-400 px-1.5 py-0.5 rounded-full">
              {notifications.filter(n => !n.read).length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {notifications.some(n => !n.read) && (
            <button onClick={markAllNotificationsRead} className="flex items-center gap-1 text-xs text-muted hover:text-[var(--primary)] transition-colors">
              <CheckCircle2 size={13} />
              Mark all read
            </button>
          )}
          <button onClick={onClose} aria-label="Close notifications" className="text-muted hover:text-soft transition-colors p-1.5">
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="max-h-72 overflow-y-auto overscroll-contain">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 px-4 text-center">
            <CheckCircle2 size={26} className="text-cyan-400" />
            <p className="text-xs text-muted font-medium">You&apos;re all caught up!</p>
            <p className="text-xs text-muted">Notifications from tasks, habits & streaks will appear here.</p>
          </div>
        ) : (
          notifications.map(n => <NotifItem key={n.id} notif={n} />)
        )}
      </div>
    </motion.div>
  )
}

export default function NotificationBell({ id = 'notification-bell', align = 'right' }) {
  const { notifications } = useApp()
  const [bellOpen, setBellOpen] = useState(false)
  const bellRef = useRef(null)
  const unreadCount = notifications.filter(n => !n.read).length

  useEffect(() => {
    if (!bellOpen) return
    const handler = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false)
    }
    const id = setTimeout(() => document.addEventListener('mousedown', handler), 50)
    return () => {
      clearTimeout(id)
      document.removeEventListener('mousedown', handler)
    }
  }, [bellOpen])

  return (
    <div ref={bellRef} className="relative">
      <button
        id={id}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        onClick={() => setBellOpen(o => !o)}
        className="relative w-10 h-10 rounded-full flex items-center justify-center"
        style={{ background: 'var(--bg-glass)', color: 'var(--text-primary)' }}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full
                           bg-accent text-on-accent text-xs font-bold leading-none
                           flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {bellOpen && <NotifDropdown align={align} onClose={() => setBellOpen(false)} />}
      </AnimatePresence>
    </div>
  )
}
