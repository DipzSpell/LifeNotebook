/**
 * PageLayout.jsx — root app shell.
 *
 * Desktop (lg+): fixed 240px sidebar, content beside it.
 * Mobile:        TopBar on top, BottomNav below. Today brings its own header.
 * The quick log opened from either menu lives here, so it works on any page.
 */
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import QuickLogModal from '../QuickLogModal'
import InstallPrompt from '../InstallPrompt'
import ErrorBoundary from '../ErrorBoundary'
import OfflineBar from './OfflineBar'

export default function PageLayout({ children }) {
  const { pathname } = useLocation()
  const [quickLogOpen, setQuickLogOpen] = useState(false)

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
          <TopBar />
        </div>
      )}

      <main className="flex-1 relative z-10 pb-28 lg:pb-10 lg:ml-[240px]">
        <OfflineBar />
        <div className="max-w-3xl mx-auto px-4 py-4 lg:px-8 lg:py-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              <ErrorBoundary>{children}</ErrorBoundary>
            </motion.div>
          </AnimatePresence>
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
