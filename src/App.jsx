/**
 * App.jsx — Root router with protected routes
 *
 * ── Redirect loop fix ────────────────────────────────────────────────────────
 *
 * The loop was caused by two issues:
 *
 * 1. AuthContext set loading=false too early (via getSession) before Supabase
 *    had a chance to parse the #access_token from the OAuth redirect URL.
 *    → Fixed in AuthContext.jsx (now uses INITIAL_SESSION event only)
 *
 * 2. The /login route redirect (`user ? <Navigate to="/" /> : <Login />`) did
 *    NOT check `loading`. So if user was briefly null while loading, the login
 *    page would render, then immediately redirect to /, which then checked the
 *    protected route, saw no user, and went back to /login.
 *    → Fixed below: /login shows a loading spinner while loading=true.
 *
 * 3. HashRouter + OAuth token: When Google redirects to
 *    http://localhost:5173/#access_token=TOKEN, HashRouter interprets the hash
 *    as a route. If any navigation happens before Supabase parses the token,
 *    the token is lost. We guard against this by blocking ALL navigation
 *    (returning the global spinner) while loading=true.
 */
import { Suspense, lazy, useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AuthProvider, useAuth } from './context/AuthContext'
import { AppProvider } from './context/AppContext'
import { ThemeProvider } from './context/ThemeContext'
import { isInstalled } from './lib/install'
import Login from './pages/Login'
import AppLock from './components/AppLock'
import ChooseUsername from './components/ChooseUsername'
import Dashboard from './pages/Dashboard'
import FirstDay from './components/FirstDay'
import ErrorBoundary from './components/ErrorBoundary'
import PageLayout from './components/layout/PageLayout'
import ScrollMemory from './components/layout/ScrollMemory'
import PageLoader from './components/ui/PageLoader'

// Each page is loaded when it is first opened, so the app itself starts fast.
// The most used ones are fetched as soon as the phone has nothing else to do
const pages = {
  DailyLog: () => import('./pages/DailyLog'),
  Habits: () => import('./pages/Habits'),
  Todo: () => import('./pages/Todo'),
  Stats: () => import('./pages/Stats'),
}
const whenIdle = window.requestIdleCallback || (run => setTimeout(run, 1500))
const fetchPages = () => whenIdle(() => Object.values(pages).forEach(get => get().catch(() => {}))) // offline: tried again on opening
const LandingPage = lazy(() => import('./pages/LandingPage'))
const FeatureAbout = lazy(() => import('./pages/public/FeatureAbout'))
const Terms = lazy(() => import('./pages/public/Terms'))
const Privacy = lazy(() => import('./pages/public/Privacy'))
const DailyLog = lazy(pages.DailyLog)
const Fitness = lazy(() => import('./pages/Fitness'))
const Habits = lazy(pages.Habits)
const Todo = lazy(pages.Todo)
const Stats = lazy(pages.Stats)
const Profile = lazy(() => import('./pages/Profile'))
const LoveTracker = lazy(() => import('./pages/LoveTracker'))
const Journal = lazy(() => import('./pages/Journal'))
const TradingJournal = lazy(() => import('./pages/TradingJournal'))
const HealthSync = lazy(() => import('./pages/HealthSync'))
const Insights = lazy(() => import('./pages/Insights'))
const WeeklyReview = lazy(() => import('./pages/WeeklyReview'))
const SheetSync = lazy(() => import('./pages/SheetSync'))
const WatchPage = lazy(() => import('./pages/WatchPage'))
const GoogleTasks = lazy(() => import('./pages/GoogleTasks'))
const Study = lazy(() => import('./pages/Study'))
const Mistakes = lazy(() => import('./pages/Mistakes'))
const Countdowns = lazy(() => import('./pages/Countdowns'))
const LifeCalendar = lazy(() => import('./pages/LifeCalendar'))
const Widgets = lazy(() => import('./pages/Widgets'))
const Help = lazy(() => import('./pages/Help'))
const Plans = lazy(() => import('./pages/Plans'))
const Pricing = lazy(() => import('./pages/public/Pricing'))
const NewPassword = lazy(() => import('./pages/NewPassword'))
const Account = lazy(() => import('./pages/Account'))

// ── Global loading screen ─────────────────────────────────────────────────────
// Shown while Supabase resolves the initial session / OAuth token.
// MUST render before any <Navigate> to prevent the redirect loop.
function GlobalLoader() {
  return (
    <div className="min-h-dvh bg-background flex items-center justify-center transition-colors duration-300">
      <div className="flex flex-col items-center gap-4">
        {/* Spinning ring */}
        <div className="relative w-14 h-14">
          <div className="absolute inset-0 rounded-full border-2 border-white/10" />
          <div className="absolute inset-0 rounded-full border-2 border-t-cyan-400
                          border-r-transparent border-b-transparent border-l-transparent
                          animate-spin" />
        </div>
        <p className="text-muted text-sm font-medium tracking-wide">
          Loading your life...
        </p>
      </div>
    </div>
  )
}

// ── Protected route wrapper ───────────────────────────────────────────────────
// Guards all authenticated pages. Renders nothing (global loader) while
// loading=true so we never redirect prematurely.
function ProtectedRoute({ children }) {
  const { user, loading, needsUsername } = useAuth()
  const signedIn = Boolean(user)
  useEffect(() => { if (signedIn) fetchPages() }, [signedIn])

  // ✅ While loading: show spinner. NEVER navigate to /login here.
  if (loading) return <GlobalLoader />

  // ✅ Only redirect when we're CERTAIN there is no user.
  if (!user) return <Navigate to="/login" replace />

  // ✅ OAuth sign-ins never collect a userid — make them choose one before
  //    the app (and its data layer) mounts. One-time; never reappears once
  //    a public.profiles row exists for this user.
  if (needsUsername) return <ChooseUsername />

  // ✅ User confirmed — mount the app data layer and render.
  return <AppProvider key={user.uid}><AppLock><FirstDay>{children}</FirstDay></AppLock></AppProvider>
}

// ── Route definitions ─────────────────────────────────────────────────────────
function AppRoutes() {
  const { user, loading, recovering } = useAuth()

  // ✅ While Supabase is resolving the session (incl. OAuth token in URL),
  //    show the global loader rather than letting any route render.
  //    This is the HashRouter guard — prevents HashRouter from processing
  //    "#access_token=..." as a route before Supabase can parse it.
  if (loading) return <GlobalLoader />
  if (user && recovering) return <NewPassword />

  return (
    <Routes>
      {/* Landing page for visitors in a browser. The app itself starts at signing in */}
      <Route
        path="/"
        element={user ? <Navigate to="/dashboard" replace /> : isInstalled ? <Navigate to="/login" replace /> : <LandingPage />}
      />

      {/* Login route — only render Login once loading is done */}
      <Route
        path="/login"
        element={user ? <Navigate to="/dashboard" replace /> : <Login />}
      />

      {/* Public, no-auth-required pages linked from the login screen */}
      <Route path="/about/:slug" element={<FeatureAbout />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/pricing" element={<Pricing />} />

      {/* All authenticated routes go through ProtectedRoute */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <PageLayout>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/log"     element={<DailyLog />} />
                  <Route path="/fitness" element={<Fitness />} />
                  <Route path="/habits"  element={<Habits />} />
                  <Route path="/todo"    element={<Todo />} />
                  <Route path="/stats"   element={<Stats />} />
                  <Route path="/insights" element={<Insights />} />
                  <Route path="/review"  element={<WeeklyReview />} />
                  <Route path="/sheet"   element={<SheetSync />} />
                  <Route path="/google-tasks" element={<GoogleTasks />} />
                  <Route path="/study" element={<Study />} />
                  <Route path="/mistakes" element={<Mistakes />} />
                  <Route path="/countdowns" element={<Countdowns />} />
                  <Route path="/life" element={<LifeCalendar />} />
                  <Route path="/widgets" element={<Widgets />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/account" element={<Account />} />
                  <Route path="/help"    element={<Help />} />
                  <Route path="/plans"   element={<Plans />} />
                  <Route path="/love"    element={<LoveTracker />} />
                  <Route path="/journal"          element={<Journal />} />
                  <Route path="/trading-journal" element={<TradingJournal />} />
                  <Route path="/watch"           element={<WatchPage />} />
                  <Route path="/health-sync"     element={<HealthSync />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </Suspense>
            </PageLayout>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

// ── Root ──────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <HashRouter>
      <ScrollMemory />
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <ErrorBoundary>
              <Suspense fallback={<GlobalLoader />}>
                <AppRoutes />
              </Suspense>
            </ErrorBoundary>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    </HashRouter>
  )
}
