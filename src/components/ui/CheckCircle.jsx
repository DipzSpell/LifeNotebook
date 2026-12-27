/** Round tick used for anything that can be done. Visual only — the button
 *  around it carries the click and the label. */
import { Check, X } from 'lucide-react'

export default function CheckCircle({ checked, missed = false, size = 32 }) {
  const fill = missed ? 'var(--danger)' : 'var(--accent)'
  const on = checked || missed
  return (
    <span
      aria-hidden="true"
      className="flex items-center justify-center flex-shrink-0 rounded-full transition-colors duration-150"
      style={{
        width: size, height: size,
        background: on ? fill : 'transparent',
        border: `2px solid ${on ? fill : 'var(--border-glass)'}`,
        color: missed ? 'var(--bg-base)' : 'var(--on-accent)',
      }}
    >
      {checked && <Check size={size * 0.55} strokeWidth={3} />}
      {missed && <X size={size * 0.55} strokeWidth={3} />}
    </span>
  )
}
