import { motion, AnimatePresence } from 'framer-motion'
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react'
import { useState, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'

const ICONS = {
  success: <CheckCircle size={18} className="text-emerald-400" />,
  error: <AlertCircle size={18} className="text-red-400" />,
  info: <Info size={18} className="text-cyan-400" />,
}

export default function Toast({ toasts, removeToast }) {
  return createPortal(
    <div className="fixed top-[calc(4rem+var(--inset-top))] right-4 left-4 sm:left-auto z-[100] flex flex-col gap-2 sm:w-80 pointer-events-none">
      <AnimatePresence>
        {toasts.map(toast => (
          <motion.div
            key={toast.id}
            layout="position"
            initial={{ opacity: 0, y: -24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            role="status"
            className="pointer-events-auto flex items-start gap-3 p-4 rounded-2xl"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-pop)' }}
          >
            <div className="flex-shrink-0 mt-0.5">{ICONS[toast.type] || ICONS.info}</div>
            <p className="flex-1 text-sm text-white leading-snug">{toast.message}</p>
            <button
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss"
              className="flex-shrink-0 w-10 h-10 -my-2.5 -mr-2 flex items-center justify-center text-muted hover:text-soft transition-colors"
            >
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  )
}

// Toast hook
export function useToast() {
  const [toasts, setToasts] = useState([])
  const timerRef = useRef({})

  const addToast = useCallback((message, type = 'info', duration = 3000) => {
    const id = Date.now().toString()
    setToasts(prev => [...prev, { id, message, type }])
    timerRef.current[id] = setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
      delete timerRef.current[id]
    }, duration)
    return id
  }, [])

  const removeToast = useCallback((id) => {
    clearTimeout(timerRef.current[id])
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  return { toasts, addToast, removeToast }
}
