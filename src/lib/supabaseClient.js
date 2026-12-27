/**
 * supabaseClient.js — Canonical Supabase client
 *
 * Credentials go in .env at project root:
 *   VITE_SUPABASE_URL=https://<project-id>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<your-anon-key>
 *
 * IMPORTANT — HashRouter + OAuth:
 *   Supabase's detectSessionInUrl looks for the `#access_token` fragment
 *   that Google redirects back to your app with. With HashRouter, the
 *   URL looks like:  http://localhost:5173/#access_token=...
 *   The Supabase client parses this automatically ONLY when
 *   detectSessionInUrl is true (which is the default). No extra work needed.
 */
import { Capacitor } from '@capacitor/core'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes('your-project-id')) {
  console.error(
    '[Supabase] ⚠️  Missing credentials!\n' +
    'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.\n' +
    'Get them from: Supabase Dashboard → Settings → API'
  )
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder',
  {
    auth: {
      /**
       * autoRefreshToken — automatically refreshes the JWT before it expires.
       * persistSession  — stores session in localStorage so user stays logged in.
       * detectSessionInUrl — parses the OAuth redirect token from the URL hash.
       *   This is essential for Google OAuth to work with HashRouter.
       */
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      // Website: 'implicit' works with the redirect that Google sends back.
      // Keep it as-is. Android app: the answer comes back through a link that
      // another app could catch, so it carries only a one-time code (PKCE).
      flowType: Capacitor.getPlatform() === 'android' ? 'pkce' : 'implicit',
    },
  }
)

/**
 * Emails a link for choosing a new password. The link opens the website, also when
 * asked for in the Android app: it must work wherever the email is opened, and a
 * PKCE link works only on the device that asked. So this uses its own client.
 */
export async function requestPasswordReset(email) {
  const mailer = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'password-reset' },
  })
  const redirectTo = Capacitor.isNativePlatform() ? 'https://lnbook.vercel.app' : window.location.origin
  const { error } = await mailer.auth.resetPasswordForEmail(email, { redirectTo })
  if (error) throw error
}

export default supabase
