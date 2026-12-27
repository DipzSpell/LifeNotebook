/** pay.js — buying Pro on the website, with Razorpay's own payment window. */
import { supabase } from './supabase'

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.onload = resolve
    script.onerror = () => { script.remove(); reject(new Error('The payment window could not be opened. Check your internet, or turn off your ad blocker for this page.')) }
    document.head.appendChild(script)
  })
}

async function ask(path, body, token) {
  let res
  try {
    res = await fetch(`/api/${path}`, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    })
  } catch {
    throw new Error('No connection. Check your internet and try again.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw new Error(data?.error || 'Something went wrong. Try again in a moment.')
  return data
}

/**
 * Resolves to 'paid', 'closed' (nothing paid), or 'waiting' when the money went
 * out but Pro isn't on yet: then Razorpay tells our server a little later.
 */
export async function buyPro(plan, { email, name }) {
  const { data } = await supabase.auth.getSession()
  const [order] = await Promise.all([ask('pro-order', { plan }, data.session?.access_token), loadRazorpay()])
  return new Promise((resolve) => {
    new window.Razorpay({
      key: order.key, order_id: order.order, amount: order.amount, currency: order.currency,
      name: 'LNbook', description: plan === 'year' ? 'Pro for 1 year' : 'Pro for 1 month',
      prefill: { email, name },
      theme: { color: '#5B45E0' },
      handler: answer => ask('pro-confirm', answer).then(() => resolve('paid'), (err) => { console.error('[Pay]', err); resolve('waiting') }),
      modal: { ondismiss: () => resolve('closed') },
    }).open()
  })
}

/** Newest first. */
export async function myPayments() {
  const { data, error } = await supabase.from('pro_payments').select('*').not('paid_at', 'is', null).order('paid_at', { ascending: false })
  if (error) throw error
  return data
}
