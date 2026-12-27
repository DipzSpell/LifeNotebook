/** Lifetime points, shown in the mobile headers. */
import { Flame } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import AnimatedNumber from '../ui/AnimatedNumber'

export default function PointsPill({ id }) {
  const { totalPoints } = useApp()
  return (
    <div
      id={id}
      className="flex items-center gap-1.5 rounded-full px-3 h-10 text-sm font-bold"
      style={{ background: 'var(--tint-steps)', color: 'var(--text-primary)' }}
    >
      <Flame size={16} aria-hidden="true" />
      <AnimatedNumber value={totalPoints} duration={800} />
      <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>pts</span>
    </div>
  )
}
