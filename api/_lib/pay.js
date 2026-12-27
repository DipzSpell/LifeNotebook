/** What the payment endpoints share. Files under _lib aren't endpoints. */
import { createHmac, timingSafeEqual } from 'node:crypto'

const { env } = process

export const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

/** An error whose text the person may read. */
export class Refusal extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

/** Turns errors into answers, without telling the visitor anything internal. */
export const endpoint = (work) => async (request) => {
  try {
    return json(await work(request))
  } catch (err) {
    if (err instanceof Refusal) return json({ error: err.message }, err.status)
    console.error('[pay]', err)
    return json({ error: 'Something went wrong. Try again in a moment.' }, 500)
  }
}

export function needKeys(...names) {
  const missing = names.filter(name => !env[name])
  if (!missing.length) return
  console.error('[pay] Not set in Vercel:', missing.join(', '))
  throw new Refusal('Payments aren’t set up yet.', 503)
}

export function isSignedBy(secret, text, signature) {
  const expected = Buffer.from(createHmac('sha256', secret).update(text).digest('hex'))
  const given = Buffer.from(String(signature ?? ''))
  return expected.length === given.length && timingSafeEqual(expected, given)
}

export async function razorpay(path, body) {
  const res = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(`Razorpay ${path.split('/')[0]} ${res.status}: ${data?.error?.description}`)
  return data
}

/** `token` is a person's own; without it this acts as the server. */
export async function supabase(path, { token, body } = {}) {
  const key = token ? env.VITE_SUPABASE_ANON_KEY : env.SUPABASE_SERVICE_ROLE_KEY
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal' }
  // Supabase's newer secret keys (sb_secret_…) go in `apikey` only
  if (token || key.startsWith('eyJ')) headers.Authorization = `Bearer ${token ?? key}`
  const res = await fetch(`${env.VITE_SUPABASE_URL}/${path}`, {
    method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000),
  })
  if (token && res.status === 401) throw new Refusal('Sign in again, then try once more.', 401)
  const text = await res.text()
  if (!res.ok) throw new Error(`Supabase ${path} ${res.status}: ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : null
}

/** Switches Pro on for an order. Does nothing the second time. */
export const confirm = (order, payment) =>
  supabase('rest/v1/rpc/confirm_pro_payment', { body: { p_order: order, p_payment: payment.id, p_amount: payment.amount } })
