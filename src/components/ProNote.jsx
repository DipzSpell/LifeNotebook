/** In place of a feature that is part of Pro. */
import { Link } from 'react-router-dom'
import { Sparkles } from 'lucide-react'

export default function ProNote({ id, title, children }) {
  return (
    <section id={id} className="p-4 sm:p-5" style={{ background: 'var(--tint-mood)', borderRadius: 20, color: 'var(--text-primary)' }}>
      <h2 className="flex items-center gap-2 text-lg font-bold mb-1"><Sparkles size={20} aria-hidden="true" /> {title}</h2>
      <p className="text-[15px]">{children}</p>
      <Link to="/plans" className="glass-btn glass-btn-accent inline-flex px-5 mt-3 text-sm font-bold">See Pro</Link>
    </section>
  )
}
