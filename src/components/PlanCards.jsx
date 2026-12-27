/** Free and Pro side by side: on the start page, /pricing and /plans. */
import { useState } from 'react'
import { Check } from 'lucide-react'
import { FREE_FEATURES, PRICES, PRO_FEATURES, yearlySaving } from '../lib/plans'

function Card({ id, name, price, per, features, highlight, children }) {
  return (
    <section id={id} className="glass-card p-5 flex flex-col text-left" style={highlight ? { border: '2px solid var(--accent)' } : undefined}>
      <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>{name}</h2>
      <p className="mt-1 mb-4" style={{ color: 'var(--text-secondary)' }}>
        <span className="text-3xl font-extrabold" style={{ color: 'var(--text-primary)' }}>₹{price}</span> {per}
      </p>
      <ul className="space-y-2.5 flex-1">
        {features.map(feature => (
          <li key={feature} className="flex items-start gap-2.5 text-[15px]" style={{ color: 'var(--text-primary)' }}>
            <Check size={18} aria-hidden="true" className="flex-shrink-0 mt-0.5" style={{ color: 'var(--success)' }} /> {feature}
          </li>
        ))}
      </ul>
      {children && <div className="mt-5">{children}</div>}
    </section>
  )
}

/** `action(plan)` draws what goes under the Pro card. */
export default function PlanCards({ action }) {
  const [plan, setPlan] = useState('year')
  return (
    <div className="space-y-4">
      <div role="group" aria-label="How long" className="segmented max-w-sm mx-auto">
        {[['month', 'Monthly'], ['year', `Yearly, save ${yearlySaving}%`]].map(([key, label]) => (
          <button key={key} id={`plan-${key}`} type="button" aria-pressed={plan === key} onClick={() => setPlan(key)}>{label}</button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Card id="plan-pro" name="Pro" price={PRICES[plan].rupees} per={PRICES[plan].per} features={PRO_FEATURES} highlight>{action?.(plan)}</Card>
        <Card id="plan-free" name="Free" price={0} per="for as long as you like" features={FREE_FEATURES} />
      </div>
    </div>
  )
}
