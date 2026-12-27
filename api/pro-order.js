/** POST { plan } → a Razorpay order for the signed-in person. The price is decided here, not by the page. */
import { PRICES } from '../src/lib/plans.js'
import { Refusal, endpoint, needKeys, razorpay, supabase } from './_lib/pay.js'

export const POST = endpoint(async (request) => {
  needKeys('RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY')
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token) throw new Refusal('Sign in first.', 401)
  const { plan } = await request.json().catch(() => ({}))
  if (!Object.hasOwn(PRICES, plan)) throw new Refusal('Unknown plan.')

  const user = await supabase('auth/v1/user', { token })
  const pro = await supabase('rest/v1/rpc/my_pro', { token, body: {} })
  if (!pro?.on_sale) throw new Refusal('Pro isn’t on sale yet.', 403)

  const amount = PRICES[plan].rupees * 100
  const order = await razorpay('orders', { amount, currency: 'INR', notes: { plan } })
  await supabase('rest/v1/pro_payments', { body: { order_id: order.id, user_id: user.id, plan, amount } })
  return { order: order.id, amount, currency: 'INR', key: process.env.RAZORPAY_KEY_ID }
})
