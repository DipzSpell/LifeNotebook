/** POST what Razorpay's window answered → switches Pro on. razorpay-webhook.js does the same if the page was closed. */
import { Refusal, confirm, endpoint, isSignedBy, needKeys, razorpay } from './_lib/pay.js'

export const POST = endpoint(async (request) => {
  needKeys('RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_URL')
  const { razorpay_order_id: order, razorpay_payment_id: id, razorpay_signature: signature } = await request.json().catch(() => ({}))
  if (!isSignedBy(process.env.RAZORPAY_KEY_SECRET, `${order}|${id}`, signature)) throw new Refusal('This payment could not be checked.')

  let payment = await razorpay(`payments/${encodeURIComponent(id)}`)
  if (payment.order_id !== order) throw new Refusal('This payment could not be checked.')
  // Only reserved so far, when the Razorpay account doesn't collect by itself
  if (payment.status === 'authorized') payment = await razorpay(`payments/${encodeURIComponent(id)}/capture`, { amount: payment.amount, currency: payment.currency })
  if (payment.status !== 'captured') throw new Refusal('The payment isn’t complete yet.', 409)
  return { until: await confirm(order, payment) }
})
