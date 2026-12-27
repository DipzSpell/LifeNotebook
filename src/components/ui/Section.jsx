/** A titled card — the building block of the form pages. */
export default function Section({ icon: Icon, title, note, children }) {
  return (
    <section className="glass-card p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-3">
        {Icon && <Icon size={20} className="flex-shrink-0" style={{ color: 'var(--accent)' }} aria-hidden="true" />}
        <h2 className="flex-1 text-lg font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>{title}</h2>
        {note && <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{note}</span>}
      </div>
      {children}
    </section>
  )
}
