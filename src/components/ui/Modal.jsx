import { motion, AnimatePresence, useDragControls } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

const PHONE = window.matchMedia('(max-width: 639px)')
const SLIDE = { type: 'spring', stiffness: 380, damping: 38 }

const SIZES = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-xl', full: 'max-w-full mx-4' }

/** Bottom sheet on phones, which can be pulled down to close; centred dialog from `sm` up. */
export default function Modal({ isOpen, onClose, title, children, footer, size = 'md' }) {
  const titleId = useId()
  const drag = useDragControls()
  const phone = PHONE.matches
  const away = phone ? { y: '100%' } : { opacity: 0, scale: 0.96, y: 12 }
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    if (!isOpen) return
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current() }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', onKey)
    }
  }, [isOpen])

  // Portalled so the page's own stacking context can't put it under the bottom nav
  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50"
            style={{ background: 'rgba(20, 16, 40, 0.5)' }}
          />
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 pointer-events-none">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              initial={away}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ ...away, transition: { duration: 0.2, ease: 'easeIn' } }}
              transition={phone ? SLIDE : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              drag={phone && 'y'} dragControls={drag} dragListener={false}
              dragConstraints={{ top: 0 }} dragElastic={0} dragMomentum={false} dragSnapToOrigin
              onDragEnd={(_, { offset, velocity }) => { if (offset.y > 120 || velocity.y > 600) onClose() }}
              className={`pointer-events-auto relative flex flex-col max-h-[88vh] sm:max-h-[85vh] w-full ${SIZES[size] || SIZES.md}
                          rounded-t-3xl sm:rounded-3xl overflow-hidden`}
              style={{ background: 'var(--bg-elevated)', boxShadow: 'var(--shadow-pop)' }}
            >
              {/* Pulled by its top only, so the content below can still scroll */}
              <div
                onPointerDown={e => phone && drag.start(e)}
                className="relative flex-shrink-0 flex items-center justify-between gap-3 px-5 pt-5 pb-3 touch-none sm:touch-auto"
              >
                <span className="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full" style={{ background: 'var(--border-glass)' }} aria-hidden="true" />
                <h2 id={titleId} className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>{title}</h2>
                <button
                  onClick={onClose}
                  aria-label="Close"
                  className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: 'var(--bg-glass)', color: 'var(--text-secondary)' }}
                >
                  <X size={18} />
                </button>
              </div>
              <div className={`flex-1 overflow-y-auto px-5 pt-1 space-y-5 ${footer ? 'pb-5' : 'pb-safe sm:pb-5'}`}>
                {children}
              </div>
              {footer && (
                <div
                  className="flex-shrink-0 px-5 pt-3 pb-safe flex items-center gap-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  {footer}
                </div>
              )}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}
