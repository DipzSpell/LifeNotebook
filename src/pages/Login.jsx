import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { Loader2, AlertCircle, X, Mail, Check } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Logo from "../components/Logo";
import { FEATURE_INFO } from "../lib/featureInfo";

function GoogleIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.4 29.3 35 24 35c-6.1 0-11-4.9-11-11s4.9-11 11-11c2.8 0 5.3 1 7.3 2.7l5.7-5.7C33.6 6.5 29 4.5 24 4.5 13.2 4.5 4.5 13.2 4.5 24S13.2 43.5 24 43.5 43.5 34.8 43.5 24c0-1.2-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 18.9 13 24 13c2.8 0 5.3 1 7.3 2.7l5.7-5.7C33.6 6.5 29 4.5 24 4.5c-7.7 0-14.3 4.4-17.7 10.2z" />
      <path fill="#4CAF50" d="M24 43.5c5 0 9.5-1.9 12.9-5.1l-6-5c-1.9 1.3-4.3 2.1-6.9 2.1-5.3 0-9.7-2.6-11.4-7.1l-6.6 5.1C9.6 39.1 16.2 43.5 24 43.5z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.3 4.1-4.2 5.4l6 5c3.5-3.3 5.9-8.1 5.9-14.4 0-1.2-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GithubIcon({ size = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.479C19.138 20.162 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
    </svg>
  );
}

function FormField({ label, id, rightSlot, helperText, helperColor = "var(--text-secondary)", required = true, ...input }) {
  return (
    <div>
      <label htmlFor={id} className="section-label block mb-1.5">{label}</label>
      <div className="relative">
        <input
          id={id} required={required} className="glass-input" style={rightSlot ? { paddingRight: 44 } : undefined}
          aria-describedby={helperText ? `${id}-help` : undefined} {...input}
        />
        {rightSlot && <span className="absolute right-3.5 top-1/2 -translate-y-1/2">{rightSlot}</span>}
      </div>
      {helperText && <p id={`${id}-help`} className="text-xs mt-1.5" style={{ color: helperColor }}>{helperText}</p>}
    </div>
  );
}

function SubmitButton({ id, children, disabled, loading }) {
  return (
    <button id={id} type="submit" disabled={disabled} className="glass-btn glass-btn-accent w-full min-h-[52px] text-base font-bold">
      {loading && <Loader2 size={18} className="animate-spin" />}
      {children}
    </button>
  );
}

function ProviderButton({ id, icon: Icon, label, loading, disabled, onClick }) {
  return (
    <button
      id={id} type="button" onClick={onClick} disabled={disabled}
      className="glass-btn w-full min-h-[52px] text-base font-semibold"
      style={{ background: "var(--bg-base)", border: "1px solid var(--border-glass)", color: "var(--text-primary)" }}
    >
      {loading ? <Loader2 size={20} className="animate-spin" /> : <Icon />}
      {label}
    </button>
  );
}

const USERNAME_RE = /^[a-zA-Z0-9_.]{3,20}$/;

export default function Login() {
  const { login, signUpWithDetails, checkUsernameAvailable, signInWithGoogle, signInWithGithub, linkError, requestPasswordReset } = useAuth();

  const [loadingProvider, setLoadingProvider] = useState(null); // null|'google'|'github'|'signin'|'signup'
  const [error, setError] = useState(null);
  const [mode, setMode] = useState("signin"); // 'signin' | 'signup' | 'forgot'
  const [confirmEmailSent, setConfirmEmailSent] = useState(false);

  // Sign-in fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Forgot password
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);

  // Sign-up fields
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState("idle"); // idle|checking|available|taken|invalid
  const [suEmail, setSuEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [suPassword, setSuPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  /* Android app: the browser came back without a sign-in */
  const [shownLinkError, setShownLinkError] = useState(null);
  if (linkError !== shownLinkError) {
    setShownLinkError(linkError);
    setError(linkError);
  }

  /* Parse OAuth redirect errors */
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      let oauthError =
        url.searchParams.get("error_description") || url.searchParams.get("error");
      if (!oauthError && window.location.hash) {
        const hq = window.location.hash.split("?")[1];
        if (hq) {
          const p = new URLSearchParams(hq);
          oauthError = p.get("error_description") || p.get("error");
        } else if (window.location.hash.startsWith("#error=")) {
          const p = new URLSearchParams(window.location.hash.substring(1));
          oauthError = p.get("error_description") || p.get("error");
        }
      }
      if (oauthError) {
        setError(decodeURIComponent(oauthError).replace(/\+/g, " "));
        window.history.replaceState(
          {},
          document.title,
          window.location.origin + window.location.pathname
        );
      }
    } catch { /* non-critical */ }
  }, []);

  /* Debounced live username-availability check for the signup form */
  useEffect(() => {
    if (mode !== "signup" || !username) { setUsernameStatus("idle"); return; }
    if (!USERNAME_RE.test(username)) { setUsernameStatus("invalid"); return; }
    setUsernameStatus("checking");
    const t = setTimeout(async () => {
      try {
        const ok = await checkUsernameAvailable(username);
        setUsernameStatus(ok ? "available" : "taken");
      } catch (err) {
        // Surface the failure — silently going idle left the submit button
        // disabled with no explanation (e.g. when profiles_migration.sql
        // hasn't been run in Supabase yet).
        console.error("[Login] username availability check failed:", err);
        setUsernameStatus("error");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [username, mode, checkUsernameAvailable]);

  const handleOAuth = async (provider) => {
    setError(null);
    setLoadingProvider(provider);
    try {
      if (provider === "google") await signInWithGoogle();
      else await signInWithGithub();
      // The app stays open behind the browser, so its buttons must work again
      if (Capacitor.isNativePlatform()) setLoadingProvider(null);
    } catch (err) {
      setError(err.message || `Couldn't sign in with ${provider}.`);
      setLoadingProvider(null);
    }
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return;
    setError(null);
    setLoadingProvider("signin");
    try {
      await login(identifier.trim(), password);
      // App.jsx routes away once `user` is set — nothing else to do here.
    } catch (err) {
      setError(err.message || "Couldn't sign in.");
    } finally {
      setLoadingProvider(null);
    }
  };

  const openForgot = () => {
    setError(null);
    setResetSent(false);
    if (identifier.includes("@")) setResetEmail(identifier.trim());
    setMode("forgot");
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setError(null);
    setLoadingProvider("forgot");
    try {
      await requestPasswordReset(resetEmail.trim());
      setResetSent(true);
    } catch (err) {
      setError(err.status === 429 ? "Too many emails were asked for. Wait a while, then try again." : "The email could not be sent. Check your internet and try again.");
    } finally {
      setLoadingProvider(null);
    }
  };

  const passwordsMismatch = confirmPassword.length > 0 && suPassword !== confirmPassword;
  const signupDisabled =
    !name.trim() ||
    usernameStatus !== "available" ||
    !suEmail.trim() ||
    suPassword.length < 8 ||
    suPassword !== confirmPassword;

  const handleSignUp = async (e) => {
    e.preventDefault();
    if (signupDisabled) return;
    setError(null);
    setLoadingProvider("signup");
    try {
      const { sessionEstablished } = await signUpWithDetails({
        name: name.trim(),
        username,
        email: suEmail.trim(),
        phone: phone.trim() || null,
        password: suPassword,
      });
      if (!sessionEstablished) setConfirmEmailSent(true);
      // else: App.jsx routes away once `user` is set.
    } catch (err) {
      setError(err.message || "Couldn't create your account.");
    } finally {
      setLoadingProvider(null);
    }
  };

  const isLoading = loadingProvider !== null;

  const usernameBad = ["taken", "invalid", "error"].includes(usernameStatus);
  const usernameStatusIcon =
    usernameStatus === "checking" ? <Loader2 size={18} className="animate-spin" style={{ color: "var(--text-muted)" }} />
    : usernameStatus === "available" ? <Check size={18} style={{ color: "var(--success)" }} />
    : usernameBad ? <X size={18} style={{ color: "var(--danger)" }} />
    : null;

  const usernameHelper = {
    idle: "3-20 characters: letters, numbers, dot or underscore.",
    checking: "Checking availability...",
    available: "Available!",
    taken: "That userid is already taken.",
    invalid: "3-20 characters: letters, numbers, dot or underscore.",
    error: "Could not check this right now. Please try again in a moment.",
  }[usernameStatus];

  return (
    <main className="min-h-dvh px-4 pb-8 flex flex-col items-center justify-center" style={{ background: "var(--bg-base)", color: "var(--text-primary)", paddingTop: "calc(2rem + env(safe-area-inset-top))" }}>
      <div className="w-full max-w-[420px]">
        <div className="text-center mb-6">
          <Logo size={64} className="rounded-2xl mx-auto mb-4" />
          <h1 className="text-3xl font-extrabold tracking-tight">LifeNotebook</h1>
          <p className="text-base mt-1" style={{ color: "var(--text-secondary)" }}>Habits, fitness, sleep and tasks in one place</p>
        </div>

        <div className="glass-card p-5 sm:p-6">
          {error && (
            <div role="alert" className="flex items-start gap-2.5 p-3 mb-4 rounded-2xl text-sm" style={{ background: "var(--tint-sleep)" }}>
              <AlertCircle size={18} className="flex-shrink-0 mt-0.5" style={{ color: "var(--danger)" }} />
              <p className="flex-1">{error}</p>
              <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="w-9 h-9 -m-2 flex items-center justify-center">
                <X size={18} />
              </button>
            </div>
          )}

          {confirmEmailSent ? (
            <div className="text-center py-4">
              <span className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: "var(--tint-tasks)" }}>
                <Mail size={28} />
              </span>
              <h2 className="text-xl font-bold mb-2">Check your inbox</h2>
              <p className="text-[15px] leading-relaxed mb-5" style={{ color: "var(--text-secondary)" }}>
                We sent a link to <strong style={{ color: "var(--text-primary)", overflowWrap: "anywhere" }}>{suEmail}</strong>.
                Open it to activate your account, then come back and sign in.
              </p>
              <button type="button" onClick={() => { setConfirmEmailSent(false); setMode("signin"); }} className="glass-btn glass-btn-accent w-full text-base font-bold">
                Back to sign in
              </button>
            </div>
          ) : mode === "forgot" ? (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold mb-1">{resetSent ? "Check your inbox" : "Forgot your password?"}</h2>
                <p className="text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)", overflowWrap: "anywhere" }}>
                  {resetSent
                    ? `If ${resetEmail.trim()} has an account, a link is on its way. Open it to choose a new password, then sign in here. It can take a few minutes; look in your spam folder too.`
                    : "Enter your email and we’ll send you a link for choosing a new one."}
                </p>
              </div>
              {!resetSent && (
                <>
                  <FormField id="forgot-email" label="Email" type="email" autoComplete="email" autoFocus value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} placeholder="you@example.com" />
                  <SubmitButton id="forgot-submit" disabled={isLoading || !resetEmail.trim()} loading={loadingProvider === "forgot"}>Send the link</SubmitButton>
                </>
              )}
              <button type="button" id="forgot-back" onClick={() => { setError(null); setMode("signin"); }} className="glass-btn w-full text-sm font-semibold">Back to sign in</button>
            </form>
          ) : (
            <>
              <div className="space-y-3">
                <ProviderButton id="login-google" icon={GoogleIcon} label="Continue with Google" loading={loadingProvider === "google"} disabled={isLoading} onClick={() => handleOAuth("google")} />
                <ProviderButton id="login-github" icon={GithubIcon} label="Continue with GitHub" loading={loadingProvider === "github"} disabled={isLoading} onClick={() => handleOAuth("github")} />
              </div>

              <p className="text-center text-sm my-4" style={{ color: "var(--text-secondary)" }}>or use your email</p>

              <div className="segmented mb-5" style={{ background: "var(--bg-base)" }}>
                {[["signin", "Sign in"], ["signup", "Create account"]].map(([key, label]) => (
                  <button key={key} id={`login-tab-${key}`} type="button" aria-pressed={mode === key} onClick={() => { setError(null); setMode(key); }}>
                    {label}
                  </button>
                ))}
              </div>

              {mode === "signin" ? (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <FormField
                    id="login-identifier" label="Email, username or mobile number" autoComplete="username" autoCapitalize="none"
                    value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@example.com"
                  />
                  <FormField
                    id="login-password" label="Password" type="password" autoComplete="current-password"
                    value={password} onChange={(e) => setPassword(e.target.value)}
                  />
                  <SubmitButton id="login-signin-submit" disabled={isLoading || !identifier.trim() || !password} loading={loadingProvider === "signin"}>
                    Sign in
                  </SubmitButton>
                  <button type="button" id="login-forgot" onClick={openForgot} className="w-full min-h-[44px] text-[15px] font-semibold" style={{ color: "var(--accent)" }}>
                    Forgot password?
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSignUp} className="space-y-4">
                  <FormField id="signup-name" label="Name" autoComplete="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
                  <FormField
                    id="signup-username" label="Username" autoComplete="username" autoCapitalize="none"
                    value={username} onChange={(e) => setUsername(e.target.value.trim())} placeholder="yourname"
                    rightSlot={usernameStatusIcon} helperText={usernameHelper} helperColor={usernameBad ? "var(--danger)" : undefined}
                  />
                  <FormField id="signup-email" label="Email" type="email" autoComplete="email" value={suEmail} onChange={(e) => setSuEmail(e.target.value)} placeholder="you@example.com" />
                  <FormField
                    id="signup-phone" label="Mobile number (optional)" type="tel" autoComplete="tel" required={false}
                    value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210"
                  />
                  <FormField
                    id="signup-password" label="Password" type="password" autoComplete="new-password"
                    value={suPassword} onChange={(e) => setSuPassword(e.target.value)} placeholder="At least 8 characters"
                  />
                  <FormField
                    id="signup-confirm-password" label="Password again" type="password" autoComplete="new-password"
                    value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                    helperText={passwordsMismatch ? "The passwords don’t match." : undefined} helperColor="var(--danger)"
                  />
                  <SubmitButton id="signup-submit" disabled={isLoading || signupDisabled} loading={loadingProvider === "signup"}>
                    Create account
                  </SubmitButton>
                </form>
              )}
            </>
          )}
        </div>

        <nav aria-label="What you can track" className="flex flex-wrap justify-center gap-2 mt-6">
          {FEATURE_INFO.map(({ slug, icon, label }) => (
            <Link key={slug} to={`/about/${slug}`} className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-full text-sm font-medium" style={{ background: "var(--bg-card)", color: "var(--text-secondary)" }}>
              <span aria-hidden="true">{icon}</span> {label}
            </Link>
          ))}
        </nav>

        <p className="text-center text-sm mt-6" style={{ color: "var(--text-secondary)" }}>
          By continuing, you agree to our <Link to="/terms" className="underline inline-block py-2">Terms</Link> and <Link to="/privacy" className="underline inline-block py-2">Privacy Policy</Link>.
        </p>
      </div>
    </main>
  );
}
