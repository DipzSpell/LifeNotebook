/** TopBar.jsx — mobile header on every page except Today, which has its own. */
import NotificationBell from './NotificationBell'
import PointsPill from './PointsPill'
import Logo from '../Logo'

export default function TopBar() {
  return (
    <header className="sticky top-0 z-30 pt-safe" style={{ background: 'var(--bg-base)' }}>
      <div className="flex items-center justify-between px-4 py-2.5 max-w-3xl mx-auto">
        <div className="flex items-center gap-2.5">
          <Logo size={30} className="rounded-lg" />
          <span className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>LifeNotebook</span>
        </div>
        <div className="flex items-center gap-2">
          <PointsPill id="topbar-points" />
          <NotificationBell id="topbar-notifications" />
        </div>
      </div>
    </header>
  )
}
