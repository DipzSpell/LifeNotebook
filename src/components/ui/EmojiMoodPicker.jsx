const MOODS = [
  { val: 1, emoji: '😭', label: 'Awful' },
  { val: 2, emoji: '😢', label: 'Bad' },
  { val: 3, emoji: '😟', label: 'Low' },
  { val: 4, emoji: '😐', label: 'Meh' },
  { val: 5, emoji: '🙂', label: 'OK' },
  { val: 6, emoji: '😊', label: 'Good' },
  { val: 7, emoji: '😄', label: 'Great' },
  { val: 8, emoji: '😁', label: 'Awesome' },
  { val: 9, emoji: '🤩', label: 'Amazing' },
  { val: 10, emoji: '🥳', label: 'Perfect' },
]

export default function EmojiMoodPicker({ value, onChange }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Mood from 1 to 10">
        {MOODS.map(({ val, emoji, label }) => (
          <button
            key={val}
            type="button"
            id={`mood-${val}`}
            role="radio"
            aria-checked={value === val}
            aria-label={`${label}, ${val} of 10`}
            onClick={() => onChange(val)}
            className="h-12 rounded-2xl text-2xl leading-none transition-colors"
            style={{
              background: value === val ? 'var(--bg-elevated)' : 'var(--tint-mood)',
              boxShadow: value === val ? 'inset 0 0 0 2px var(--accent)' : 'none',
            }}
          >
            {emoji}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
        {value ? `${MOODS[value - 1]?.label}, ${value} of 10` : 'Pick a face'}
      </p>
    </div>
  )
}
