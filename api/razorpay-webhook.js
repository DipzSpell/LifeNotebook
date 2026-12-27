/**
 * Razorpay calls this when an order is paid, also when the person closed the
 * page too early. Razorpay Dashboard → Webhooks: this address, the secret
 * RAZORPAY_WEBHOOK_SECRET, and the event order.paid.
 */
import { Refusal, confirm, endpoint, isSignedBy, needKeys, supabase } from './_lib/pay.js'

export const POST = endpoint(async (request) => {
  needKeys('RAZORPAY_WEBHOOK_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_URL')
  const text = await request.text() // the signature is over the exact text
  if (!isSignedBy(process.env.RAZORPAY_WEBHOOK_SECRET, text, request.headers.get('x-razorpay-signature'))) throw new Refusal('Bad signature.', 401)

  const { event, payload } = JSON.parse(text)
  if (event !== 'order.paid') return { ignored: true }
  const payment = payload.payment.entity
  // The same Razorpay account may sell other things
  const ours = await supabase(`rest/v1/pro_payments?select=order_id&order_id=eq.${encodeURIComponent(payment.order_id)}`)
  if (!ours.length) return { ignored: true }
  await confirm(payment.order_id, payment)
  return { ok: true }
})
