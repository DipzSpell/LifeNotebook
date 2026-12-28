/** Grouped rows, the way phones show their settings. */
import { ChevronRight, ExternalLink } from 'lucide-react'

export function Group({ title, children }) {
  return (
    <section>
      {title && <h2 className="section-label px-1 mb-2">{title}</h2>}
      <div className="glass-card overflow-hidden divide-y divide-[var(--border-subtle)]">{children}</div>
    </section>
  )
}

const ROW = 'w-full flex items-center gap-3 px-4 py-2.5 min-h-[56px] text-left'

function RowText({ icon: Icon, tint = 'var(--bg-glass)', label, sub, danger }) {
  return (
    <>
      {Icon && (
        <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: tint, color: danger ? 'var(--danger)' : 'var(--text-primary)' }}>
          <Icon size={18} aria-hidden="true" />
        </span>
      )}
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold leading-snug" style={{ color: danger ? 'var(--danger)' : 'var(--text-primary)' }}>{label}</span>
        {sub && <span className="block text-sm leading-snug break-words" style={{ color: 'var(--text-secondary)' }}>{sub}</span>}
      </span>
    </>
  )
}

/** Only tells something. */
export function InfoRow({ id, value, ...text }) {
  return (
    <div id={id} className={ROW}>
      <RowText {...text} />
      {value && <span className="text-sm flex-shrink-0 max-w-[40%] truncate" style={{ color: 'var(--text-secondary)' }}>{value}</span>}
    </div>
  )
}

/** Opens something. `value` is the current choice, shown on the right. */
export function Row({ id, value, onClick, href, disabled, ...text }) {
  const inside = (
    <>
      <RowText {...text} />
      {value && <span className="text-sm flex-shrink-0 max-w-[40%] truncate" style={{ color: 'var(--text-secondary)' }}>{value}</span>}
      {href ? <ExternalLink size={16} aria-hidden="true" className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
        : <ChevronRight size={18} aria-hidden="true" className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} />}
    </>
  )
  return href
    ? <a id={id} href={href} className={ROW}>{inside}</a>
    : <button type="button" id={id} onClick={onClick} disabled={disabled} className={`${ROW} hover:bg-white/5 transition-colors`}>{inside}</button>
}

/** The whole row turns it on or off. */
export function SwitchRow({ id, value, onChange, ...text }) {
  return (
    <button type="button" id={id} role="switch" aria-checked={value} onClick={() => onChange(!value)} className={ROW}>
      <RowText {...text} />
      <span aria-hidden="true" className="relative w-12 h-7 rounded-full flex-shrink-0 transition-colors" style={{ background: value ? 'var(--accent)' : 'color-mix(in srgb, var(--text-muted) 65%, var(--bg-base))' }}>
        <span className="absolute top-1 left-1 w-5 h-5 rounded-full transition-transform" style={{ background: value ? 'var(--on-accent)' : 'var(--bg-elevated)', transform: value ? 'translateX(20px)' : 'none' }} />
      </span>
    </button>
  )
}
