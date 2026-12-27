/** A row of glasses: tap the third to log three, tap it again for two. */
import { Droplet } from 'lucide-react'

export default function WaterGlasses({ value, goal, onChange, idPrefix }) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: Math.max(10, goal, value) }, (_, i) => {
          const full = i < value
          return (
            <button
              key={i}
              type="button"
              id={`${idPrefix}-${i + 1}`}
              aria-label={`${i + 1} ${i === 0 ? 'glass' : 'glasses'} of water`}
              onClick={() => onChange(value === i + 1 ? i : i + 1)}
              className="w-11 h-11 rounded-xl flex items-center justify-center transition-colors"
              style={full
                ? { background: 'var(--accent)', color: 'var(--on-accent)' }
                : { background: 'var(--tint-water)', color: 'var(--text-secondary)' }}
            >
              <Droplet size={18} fill={full ? 'currentColor' : 'none'} />
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-sm font-semibold" style={{ color: value >= goal ? 'var(--success)' : 'var(--text-secondary)' }}>
        {value} of {goal} glasses{value >= goal && ' — goal reached'}
      </p>
    </div>
  )
}
