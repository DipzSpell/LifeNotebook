import { useId } from 'react'

export default function Field({ label, help, error, ...input }) {
  const fallbackId = useId()
  const id = input.id ?? fallbackId
  const note = error || help
  return (
    <div>
      <label htmlFor={id} className="section-label block mb-1.5">{label}</label>
      <input {...input} id={id} className="glass-input" aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} />
      {note && <p id={`${id}-note`} className="text-sm mt-1.5" style={{ color: error ? 'var(--danger)' : 'var(--text-secondary)' }}>{note}</p>}
    </div>
  )
}
