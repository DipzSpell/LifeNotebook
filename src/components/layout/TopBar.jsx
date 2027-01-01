/** TopBar.jsx — mobile header on every page except Today, which has its own. */
import NotificationBell from './NotificationBell'
import PointsPill from './PointsPill'
import Logo from '../Logo'

export default function TopBar({ wide }) {
  return (
    <header className="sticky top-0 z-30 pt-safe" style={{ background: 'var(--bg-base)' }}>
      <div className={`flex items-center justify-between px-4 py-2.5 mx-auto ${wide ? 'max-w-[1600px]' : 'max-w-3xl'}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <Logo size={30} className="rounded-lg flex-shrink-0" />
          <span className="text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>LifeNotebook</span>
        </div>
        <div className="flex items-center gap-2 pl-2 flex-shrink-0">
          <PointsPill id="topbar-points" />
          <NotificationBell id="topbar-notifications" />
        </div>
      </div>
    </header>
  )
}
