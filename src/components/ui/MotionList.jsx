/** MotionList.jsx — a list whose rows glide to their new place, and fade when they come or go. */
import { AnimatePresence, motion } from 'framer-motion'

const MANY = 60 // more rows than this are measured too slowly on a phone

export function MotionList({ children, ...props }) {
  return <ul {...props}><AnimatePresence initial={false} mode="popLayout">{children}</AnimatePresence></ul>
}

/** @param count how many rows the list has */
export function MotionRow({ count = 0, children, ...props }) {
  if (count > MANY) return <li {...props}>{children}</li>
  return (
    <motion.li
      layout="position" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, x: 40 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} {...props}
    >
      {children}
    </motion.li>
  )
}
