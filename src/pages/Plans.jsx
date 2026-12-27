/** Plans.jsx — what Pro is, buying it, and what was paid. */
import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Loader2, Sparkles } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { hasWidget as isAndroidApp } from '../hooks/useWidget'
import { buyPro, myPayments } from '../lib/pay'
import { PRICES } from '../lib/plans'
import { SUPPORT_EMAIL } from '../lib/support'
import PlanCards from '../components/PlanCards'
import Section from '../components/ui/Section'
import Toast, { useToast } from '../components/ui/Toast'

const day = (date) => format(new Date(date), 'd MMMM yyyy')

export default function Plans() {
  const { user } = useAuth()
  const { pro } = useApp()
  const { refresh } = pro
  const { toasts, addToast, removeToast } = useToast()
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [payments, setPayments] = useState([])

  const loadPayments = useCallback(() => myPayments().then(setPayments).catch(err => console.warn('[Plans] Payments:', err.message)), [])
  // Again when Pro's end date moves: a payment has just come in
  useEffect(() => { if (pro.onSale) loadPayments() }, [pro.onSale, pro.until, loadPayments])

  // Razorpay's message to our server usually takes seconds
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(refresh, 5000)
    return () => clearInterval(timer)
  }, [waiting, refresh])
  const [seenUntil, setSeenUntil] = useState(pro.until)
  if (seenUntil !== pro.until) {
    setSeenUntil(pro.until)
    setWaiting(false)
  }

  const buy = async (plan) => {
    setBusy(true)
    try {
      const result = await buyPro(plan, { email: user.email, name: user.displayName })
      if (result === 'paid') {
        await refresh()
        addToast('Thank you! Pro is on', 'success')
      } else if (result === 'waiting') setWaiting(true)
    } catch (err) {
      addToast(err.message, 'error')
    }
    setBusy(false)
  }

  const action = (plan) => {
    if (!pro.onSale) return <button id="pro-buy" disabled className="glass-btn w-full text-[15px] font-bold">Coming soon</button>
    const text = `${pro.active ? 'Add' : 'Get Pro for'} ${PRICES[plan].label}, ₹${PRICES[plan].rupees}`
    // Paying needs UPI apps and bank pages, which open from a browser and not from inside an app
    if (isAndroidApp) return <a id="pro-buy" href="https://lnbook.vercel.app/#/plans" target="_blank" rel="noreferrer" className="glass-btn glass-btn-accent w-full text-[15px] font-bold">Pay on the website</a>
    return (
      <button id="pro-buy" disabled={busy || waiting} onClick={() => buy(plan)} className="glass-btn glass-btn-accent w-full text-[15px] font-bold">
        {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />} {text}
      </button>
    )
  }

  const state = waiting ? ['Your payment is being checked', 'This usually takes a minute. You don’t need to pay again. Pro switches on by itself, also if you close this page.']
    : pro.active ? ['You have Pro', `Until ${day(pro.until)}. It doesn’t renew by itself.`]
      : !pro.onSale ? ['Everything is free for now', 'Pro isn’t on sale yet. Accounts made before it starts keep everything for free.']
        : pro.early ? ['You already have everything', 'You joined before Pro started, so all its features stay free for you. You can still buy it to support LNbook.']
          : null

  return (
    <div className="space-y-4">
      <h1 className="page-title">Plans</h1>
      {state && (
        <section id="pro-state" role="status" className="p-4 sm:p-5" style={{ background: 'var(--tint-tasks)', borderRadius: 20, color: 'var(--text-primary)' }}>
          <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={20} aria-hidden="true" /> {state[0]}</h2>
          <p className="text-[15px] mt-1">{state[1]}</p>
        </section>
      )}

      <PlanCards action={action} />

      {pro.onSale && (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          You pay once, by UPI, card or netbanking through Razorpay. Nothing is charged again by itself. When Pro ends, what you saved stays, and the Pro features stop until you buy more time.
          {isAndroidApp && ' On the website, sign in with this same account. Pro then switches on here too.'}
          {' '}Questions about a payment: <a className="underline" href={`mailto:${SUPPORT_EMAIL}?subject=LNbook%20payment`}>{SUPPORT_EMAIL}</a>
        </p>
      )}

      {payments.length > 0 && (
        <Section title="Your payments">
          <ul id="pro-payments" className="divide-y divide-[var(--border-subtle)]">
            {payments.map(p => (
              <li key={p.order_id} className="flex justify-between gap-3 py-3 text-[15px]" style={{ color: 'var(--text-primary)' }}>
                <span className="min-w-0">Pro for {PRICES[p.plan].label}<span className="block text-sm break-all" style={{ color: 'var(--text-secondary)' }}>{day(p.paid_at)}, {p.payment_id}</span></span>
                <span className="font-bold flex-shrink-0">₹{p.amount / 100}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  )
}
