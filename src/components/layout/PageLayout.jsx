/**
 * PageLayout.jsx — root app shell.
 *
 * Desktop (lg+): fixed 240px sidebar, content beside it.
 * Mobile:        TopBar on top, BottomNav below. Today brings its own header.
 * The quick log opened from either menu lives here, so it works on any page.
 */
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import QuickLogModal from '../QuickLogModal'
import InstallPrompt from '../InstallPrompt'
import ErrorBoundary from '../ErrorBoundary'
import OfflineBar from './OfflineBar'

const WIDE = ['/todo', '/dashboard'] // use all of a tablet's width: list names, and two columns

export default function PageLayout({ children }) {
  const { pathname } = useLocation()
  const [quickLogOpen, setQuickLogOpen] = useState(false)

  const wide = WIDE.includes(pathname)

  const openQuickLog = () => {
    // The Daily Log page is the same form in full. Opening both would let the
    // page save its older values over the quick log.
    if (pathname === '/log') window.scrollTo({ top: 0, behavior: 'smooth' })
    else setQuickLogOpen(true)
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col text-text">
      <Sidebar onQuickLog={openQuickLog} />

      {pathname !== '/dashboard' && (
        <div className="lg:hidden sticky top-0 z-30">
          <TopBar wide={wide} />
        </div>
      )}

      <main className="flex-1 relative z-10 pb-[calc(7rem+var(--inset-bottom))] lg:pt-[var(--inset-top)] lg:pb-[calc(2.5rem+var(--inset-bottom))] lg:ml-[240px]">
        {/* Keeps the page from scrolling through the clock */}
        <div aria-hidden="true" className="hidden lg:block fixed top-0 left-[240px] right-0 h-[var(--inset-top)] z-20" style={{ background: 'var(--bg-base)' }} />
        <OfflineBar />
        <div className={`${wide ? 'max-w-[1600px] lg:px-6' : 'max-w-3xl xl:max-w-5xl lg:px-8'} mx-auto px-4 py-4 lg:py-8`}>
          {/* No fading out first: that opened every page twice. The parts rise in styles/motion.css */}
          <div key={pathname} className="page">
            <ErrorBoundary>{children}</ErrorBoundary>
          </div>
        </div>
      </main>

      <div className="lg:hidden">
        <BottomNav onQuickLog={openQuickLog} />
      </div>

      <QuickLogModal isOpen={quickLogOpen} onClose={() => setQuickLogOpen(false)} />
      <InstallPrompt />
    </div>
  )
}
