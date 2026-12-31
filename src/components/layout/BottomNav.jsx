/**
 * BottomNav.jsx — mobile bottom menu (below the lg breakpoint).
 * Today · Habits · + (quick log) · Stats · More (everything else).
 */
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sun, ListChecks, Plus, BarChart2, LayoutGrid } from 'lucide-react'
import MoreSheet, { MORE_PATHS } from './MoreSheet'

function NavButton({ id, icon: Icon, label, active, ...props }) {
  return (
    <button
      id={id}
      aria-current={active ? 'page' : undefined}
      className="flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-full"
      style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
      {...props}
    >
      <span className="nav-icon"><Icon size={22} strokeWidth={active ? 2.5 : 2} /></span>
      <span className="text-xs leading-none" style={{ fontWeight: active ? 700 : 500 }}>{label}</span>
    </button>
  )
}

export default function BottomNav({ onQuickLog }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed bottom-0 left-0 right-0 z-40 pb-inset"
        style={{ background: 'var(--bg-elevated)', borderTop: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center h-16 max-w-lg mx-auto px-2">
          <NavButton id="nav-today" icon={Sun} label="Today" active={pathname === '/dashboard'} onClick={() => navigate('/dashboard')} />
          <NavButton id="nav-habits" icon={ListChecks} label="Habits" active={pathname === '/habits'} onClick={() => navigate('/habits')} />
          <div className="flex-1 flex justify-center">
            <button
              id="nav-quick-log"
              onClick={onQuickLog}
              aria-label="Quick log"
              className="w-14 h-14 rounded-full flex items-center justify-center active:scale-90 transition-transform duration-200"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <Plus size={28} strokeWidth={2.5} />
            </button>
          </div>
          <NavButton id="nav-stats" icon={BarChart2} label="Stats" active={pathname === '/stats'} onClick={() => navigate('/stats')} />
          <NavButton
            id="nav-more" icon={LayoutGrid} label="More" active={MORE_PATHS.includes(pathname)}
            aria-haspopup="dialog" onClick={() => setMoreOpen(true)}
          />
        </div>
      </nav>

      <MoreSheet isOpen={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  )
}
