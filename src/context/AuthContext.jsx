/**
 * AuthContext.jsx — Authentication provider using Supabase
 *
 * ── Why we removed getSession() ──────────────────────────────────────────────
 *
 * The original code called BOTH getSession() and onAuthStateChange(). This
 * caused a race condition on Google OAuth redirect:
 *
 *   1. Google redirects back → URL is: http://localhost:5173/#access_token=TOKEN
 *   2. React mounts, getSession() fires immediately
 *   3. Supabase hasn't parsed the #access_token from the URL yet
 *   4. getSession() returns null → setLoading(false) with user=null
 *   5. ProtectedRoute sees user=null + loading=false → Navigate to /login
 *   6. Redirect loop! The token is in the URL but we've already redirected away.
 *
 * ── The correct approach (Supabase JS v2) ────────────────────────────────────
 *
 * In Supabase JS v2, onAuthStateChange() fires an INITIAL_SESSION event on
 * first mount. This event fires AFTER Supabase has:
 *   a) Checked localStorage for an existing session, AND
 *   b) Parsed any #access_token fragment from the URL (OAuth redirect token)
 *
 * So onAuthStateChange is the SINGLE source of truth. We set loading=false
 * ONLY when the INITIAL_SESSION event arrives. This guarantees we never
 * redirect to /login before the OAuth token has been processed.
 *
 * Reference: https://supabase.com/docs/reference/javascript/auth-onauthstatechange
 */
import { createContext, useCallback, useContext, useState, useEffect } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { removeLocks } from '../lib/appLock'
import { supabase } from '../lib/supabase'
import { requestPasswordReset } from '../lib/supabaseClient'

const AuthContext = createContext(null)

// Android app: Supabase sends the browser to this page of the website, which opens
// the app again (LoginLinkPlugin.java). Supabase already allows the website's pages.
const isApp = Capacitor.getPlatform() === 'android'
const SITE = isApp ? 'https://lnbook.vercel.app' : window.location.origin
const APP_RETURN = `${SITE}/app-login.html`
const LoginLink = registerPlugin('LoginLink')

// Supabase puts a failed email link's reason in the hash, where the router would drop it
const linkProblem = window.location.hash.startsWith('#error')
  ? new URLSearchParams(window.location.hash.slice(1)).get('error_description')
  : null

/** "+91 98765-43210" → "+919876543210", so that both sign in. Usernames stay as they are. */
const cleanPhone = (text) => (/^\+?[\d\s()-]+$/.test(text ?? '') ? text.replace(/[\s()-]/g, '') : text)

/** Maps a raw Supabase user → stable app user shape */
const normalizeUser = (sbUser) => {
  if (!sbUser) return null
  return {
    uid: sbUser.id,                               // UUID used in all DB tables
    email: sbUser.email,
    displayName:
      sbUser.user_metadata?.display_name ||
      sbUser.user_metadata?.full_name ||
      sbUser.user_metadata?.name ||               // Google sends `name`
      sbUser.email?.split('@')[0] ||
      'User',
    avatar:
      sbUser.user_metadata?.avatar_url ||
      sbUser.user_metadata?.picture ||            // Google sends `picture`
      null,
    newEmail: sbUser.new_email || null,           // asked for, not confirmed yet
    provider: sbUser.app_metadata?.provider || 'email',
    providers: sbUser.app_metadata?.providers ?? [sbUser.app_metadata?.provider ?? 'email'],
    // Someone who joined with Google may have added a password later
    hasPassword: (sbUser.app_metadata?.providers ?? [sbUser.app_metadata?.provider ?? 'email']).includes('email')
      || !!sbUser.user_metadata?.password_set,
    createdAt: sbUser.created_at,
    lastSignInAt: sbUser.last_sign_in_at,
  }
}

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [loading, setLoading] = useState(true)   // MUST start as true — never flip to false early
  const [profile, setProfile] = useState(null)         // row from public.profiles, or null
  const [profileCheckedFor, setProfileCheckedFor] = useState(null) // uid whose lookup succeeded
  const [recovering, setRecovering] = useState(false) // opened the link from a "forgot password" email
  const [linkError, setLinkError] = useState(linkProblem)     // sign-in in the browser failed

  useEffect(() => {
    /**
     * onAuthStateChange is the ONLY place we set user + flip loading=false.
     *
     * Events fired on first mount (in order):
     *   INITIAL_SESSION — fires once after Supabase has checked localStorage
     *                     AND parsed any #access_token from the URL.
     *                     This is the signal that "auth check is complete."
     *
     * Events fired later:
     *   SIGNED_IN       — user logs in (email or OAuth)
     *   SIGNED_OUT      — user logs out
     *   TOKEN_REFRESHED — JWT auto-refreshed (transparent to the UI)
     *   USER_UPDATED    — profile metadata changed
     */
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        console.debug('[Auth] event:', event)

        setUser(normalizeUser(session?.user ?? null))
        if (event === 'PASSWORD_RECOVERY') setRecovering(true)
        if (event === 'SIGNED_OUT') removeLocks()

        // If a session is established, clear any error queries from the URL history
        if (session) {
          try {
            const url = new URL(window.location.href)
            if (
              url.searchParams.has('error') ||
              url.searchParams.has('error_description') ||
              window.location.hash.includes('error=')
            ) {
              url.searchParams.delete('error')
              url.searchParams.delete('error_code')
              url.searchParams.delete('error_description')
              
              // Clean hash parameters too
              let cleanHash = url.hash
              if (cleanHash.includes('?')) {
                const hashParts = cleanHash.split('?')
                const hashParams = new URLSearchParams(hashParts[1])
                hashParams.delete('error')
                hashParams.delete('error_code')
                hashParams.delete('error_description')
                const searchStr = hashParams.toString()
                cleanHash = hashParts[0] + (searchStr ? '?' + searchStr : '')
              }
              window.history.replaceState({}, document.title, url.pathname + cleanHash)
            }
          } catch (err) {
            console.warn('[Auth] Error clearing URL parameters:', err)
          }
        }

        // Only set loading=false once the initial check is complete.
        // All subsequent events (SIGNED_IN, SIGNED_OUT, etc.) also set it false,
        // which is a no-op after the first time — safe and correct.
        if (
          event === 'INITIAL_SESSION' ||
          event === 'SIGNED_IN'       ||
          event === 'SIGNED_OUT'      ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED'
        ) {
          setLoading(false)
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  // Android app: back from the browser with a one-time code
  useEffect(() => {
    if (!isApp) return
    const listening = LoginLink.addListener('link', async ({ url }) => {
      const answer = new URL(url).searchParams
      const code = answer.get('code')
      const { error } = code
        ? await supabase.auth.exchangeCodeForSession(code)
        : { error: { message: answer.get('error_description') || 'The browser sent no answer.' } }
      if (error) setLinkError(`Sign-in didn’t finish: ${error.message}`)
    })
    return () => { listening.then(l => l.remove()) }
  }, [])

  /**
   * Fetch/refresh the profiles row whenever `user` changes. Deliberately a
   * separate effect from the auth-state one above — it must never gate the
   * `loading` flag, or it would reintroduce the OAuth-redirect race
   * condition documented at the top of this file (ProtectedRoute already
   * shows a spinner while `loading` is true; this just runs alongside it).
   */
  useEffect(() => {
    if (!user) { setProfile(null); return }
    let cancelled = false
    supabase.from('profiles').select('*').eq('user_id', user.uid).maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) { console.warn('[Auth] Profile lookup failed:', error.message); return }
        setProfile(data ?? null)
        setProfileCheckedFor(user.uid)
      })
    return () => { cancelled = true }
    // Deliberately keyed on user?.uid, not `user` — normalizeUser() returns
    // a new object on every auth event (incl. TOKEN_REFRESHED), which would
    // otherwise re-fetch the profile on a timer for no reason.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid])

  // True only once we're SURE there's a signed-in user with no profiles row
  // yet (e.g. a Google/GitHub sign-in that never went through the signup
  // form) — gates the one-time "choose your userid" screen in App.jsx.
  // A failed lookup (offline, server error) must not lock existing users out.
  const needsUsername = !!user && profileCheckedFor === user.uid && profile === null

  const signInWith = async (provider) => {
    setLinkError(null)
    // In the app this opens the browser; LoginLink brings the answer back
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: isApp ? APP_RETURN : window.location.origin },
    })
    if (error) throw error
    return data
  }
  const signInWithGoogle = () => signInWith('google')
  const signInWithGithub = () => signInWith('github')

  // ── Password login — identifier is an email, username, or phone number ─────────
  // A bare email is used directly; anything else is resolved to its real
  // email server-side first (public.resolve_login_email RPC), since
  // Supabase's own signInWithPassword only accepts an email or phone. The RPC
  // checks the password too, so it can't be used to look up other people's email.
  const login = async (identifier, password) => {
    let email = identifier
    if (!identifier.includes('@')) {
      const ask = (name) => supabase.rpc('resolve_login_email', { identifier: name, password })
      let { data: resolved, error: rpcError } = await ask(cleanPhone(identifier))
      // Numbers from before cleanPhone() are saved the way they were typed
      if (!resolved && !rpcError && cleanPhone(identifier) !== identifier) ({ data: resolved, error: rpcError } = await ask(identifier))
      if (rpcError) {
        console.error('[Auth] resolve_login_email failed:', rpcError.message)
        throw new Error('Username/mobile login is not available right now. Please sign in with your email.')
      }
      if ( !resolved) throw new Error('Invalid username/mobile number or password. After too many tries, wait 15 minutes or use your email.')
      email = resolved
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error('Invalid email/username/mobile number or password.')
    return normalizeUser(data.user)
  }

  // ── New-user sign up — email is always the real Supabase Auth identifier;
  //    username/name/phone ride along as user_metadata and get copied into
  //    public.profiles by the handle_new_user() DB trigger. ─────────────────────
  const signUpWithDetails = async ({ name, username, email, phone, password }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: name, username, phone: cleanPhone(phone) || null },
        emailRedirectTo: isApp ? undefined : window.location.origin,
      },
    })
    if (error) {
      if (/profiles_username_lower_idx|duplicate key/i.test(error.message)) {
        throw new Error('That username was just taken — please choose another.')
      }
      throw error
    }
    // data.session is null when "Confirm email" is required — the caller
    // uses this to decide between "you're in" vs "check your inbox".
    return { user: normalizeUser(data.user), sessionEstablished: !!data.session }
  }

  // ── Live username-availability check (signup form + ChooseUsername gate) ───────
  const checkUsernameAvailable = async (username) => {
    const { data, error } = await supabase.rpc('is_username_available', { check_username: username })
    if (error) throw error
    return data
  }

  // ── One-time claim for OAuth users who signed up without a username ────────────
  const claimUsername = async (username) => {
    if (!user) throw new Error('Not signed in.')
    const { error } = await supabase.from('profiles').upsert({
      user_id: user.uid,
      username,
      name: user.displayName,
    })
    if (error) {
      if (/profiles_username_lower_idx|duplicate key/i.test(error.message)) {
        throw new Error('That username is already taken.')
      }
      throw error
    }
    const { data } = await supabase.from('profiles').select('*').eq('user_id', user.uid).maybeSingle()
    setProfile(data ?? null)
  }

  // ── Account details ─────────────────────────────────────────────────────────
  /** `changes`: username and/or phone. */
  const updateAccount = async (changes) => {
    const row = { ...changes, ...('phone' in changes && { phone: cleanPhone(changes.phone) || null }) }
    const { data, error } = await supabase.from('profiles').update(row).eq('user_id', user.uid).select().single()
    if (error?.code === '23505') throw new Error('phone' in changes ? 'Another account already uses this number.' : 'That username is already taken.')
    if (error) throw error
    setProfile(data)
  }

  const checkPassword = async (password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: user.email, password })
    if (error) throw new Error(error.code === 'invalid_credentials' ? 'That isn’t your current password.' : error.message)
  }

  /** Sends the confirmation emails. The address changes once their links are opened. */
  const changeEmail = async (email, password) => {
    await checkPassword(password)
    const { data, error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${SITE}/email-changed.html` })
    if (error?.code === 'email_exists') throw new Error('Another account already uses this email.')
    if (error?.status === 429) throw new Error('Too many emails were sent. Wait a few minutes and try again.')
    if (error) throw error
    setUser(normalizeUser(data.user))
  }

  /** Picks up what changed elsewhere, such as an email address confirmed in the browser. */
  const refreshUser = useCallback(async () => {
    const { data } = await supabase.auth.getUser()
    if (data?.user) setUser(current => (current?.uid === data.user.id ? normalizeUser(data.user) : current))
  }, [])

  // ── Sign Out ──────────────────────────────────────────────────────────────────
  // 'local' is this device; Supabase's own default signs out everywhere
  const logout = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) throw error
  }
  const logoutOthers = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    if (error) throw error
  }

  // ── Password ──────────────────────────────────────────────────────────────────
  /** `current` is needed when the account has a password already. */
  const changePassword = async (password, current) => {
    if (current !== undefined) await checkPassword(current)
    const { error } = await supabase.auth.updateUser({ password, data: { password_set: true } })
    if (error) throw error
    setRecovering(false)
  }

  // ── Update profile display name ───────────────────────────────────────────────
  const updateProfile = async (updates) => {
    const data = {}
    if (updates.displayName !== undefined) data.display_name = updates.displayName
    if (updates.avatarUrl !== undefined) data.avatar_url = updates.avatarUrl
    if (updates.dob !== undefined) data.dob = updates.dob
    if (updates.height !== undefined) data.height = updates.height
    if (updates.weight !== undefined) data.weight = updates.weight
    if (updates.onboarding_completed !== undefined) data.onboarding_completed = updates.onboarding_completed

    const { data: resData, error } = await supabase.auth.updateUser({
      data
    })
    if (error) throw error
    const updatedUser = normalizeUser(resData.user)
    setUser(updatedUser)
    return updatedUser
  }

  return (
    <AuthContext.Provider
      value={{
        user, loading, profile, needsUsername,
        login, signUpWithDetails, checkUsernameAvailable, claimUsername,
        signInWithGoogle, signInWithGithub, linkError, logout, logoutOthers, updateProfile,
        updateAccount, changeEmail, refreshUser,
        changePassword, requestPasswordReset, recovering, stopRecovering: () => setRecovering(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
