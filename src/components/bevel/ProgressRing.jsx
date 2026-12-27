/** Circular progress. `center` is drawn in the middle; without it the percentage is. */
import { motion } from 'framer-motion'

export default function ProgressRing({
  pct = 0, size = 84, stroke = 9, from = 'var(--accent)', trackColor = 'var(--border-subtle)',
  center, mini = false, animate = true,
}) {
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const value = Math.min(Math.max(pct, 0), 100)
  const offset = circ - (value / 100) * circ
  const circle = { cx: size / 2, cy: size / 2, r, fill: 'none', strokeWidth: stroke }
  const middle = center ?? (mini ? null : `${Math.round(pct)}%`)

  return (
    <div className="relative flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle {...circle} stroke={trackColor} />
        {value > 0 && (
          <motion.circle
            {...circle} stroke={from} strokeLinecap="round" strokeDasharray={circ}
            initial={animate ? { strokeDashoffset: circ } : false}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        )}
      </svg>
      {middle !== null && (
        <div className="absolute inset-0 flex items-center justify-center font-bold" style={{ color: 'var(--text-primary)' }}>
          {middle}
        </div>
      )}
    </div>
  )
}
