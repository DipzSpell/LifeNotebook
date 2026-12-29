/** What goes together in someone's days, each with its two sides next to each other. */
export default function InsightList({ insights }) {
  return (
    <ul className="space-y-5">
      {insights.map(({ id, title, name, clear, sides }) => (
        <li key={id}>
          <h3 className="text-[16px] font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>{title}</h3>
          <p className="text-sm mb-2" style={{ color: 'var(--text-secondary)' }}>{name} · {clear ? 'Clear link' : 'Early sign'}</p>
          <div className="space-y-2">
            {sides.map(({ label, value, part, days }, i) => (
              <div key={label}>
                <p className="flex items-baseline justify-between gap-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  <span>{label} <span className="whitespace-nowrap">({days} days)</span></span>
                  <span className="font-bold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>{value}</span>
                </p>
                <div aria-hidden="true" className="h-2 mt-1 rounded-full overflow-hidden" style={{ background: 'var(--border-subtle)' }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.round(part * 100)}%`, background: i ? 'var(--text-muted)' : 'var(--accent)' }} />
                </div>
              </div>
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}
