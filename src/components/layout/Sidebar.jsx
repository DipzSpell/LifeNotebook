/** Sidebar.jsx — desktop menu (lg and up). BottomNav covers smaller screens. */
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Sun, ListChecks, CheckSquare, BookOpen, BookMarked, Dumbbell,
  CalendarCheck, CircleAlert, Grip, Hourglass, LayoutGrid, LineChart, Settings, Sparkles, Timer, BarChart2, Flame, Plus,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import Logo from '../Logo'
import Avatar from '../ui/Avatar'
import NotificationBell from './NotificationBell'

const ITEMS = [
  { path: '/dashboard',       Icon: Sun,         label: 'Today' },
  { path: '/habits',          Icon: ListChecks,  label: 'Habits' },
  { path: '/todo',            Icon: CheckSquare, label: 'Tasks' },
  { path: '/log',             Icon: BookOpen,    label: 'Daily Log' },
  { path: '/journal',         Icon: BookMarked,  label: 'Journal' },
  { path: '/fitness',         Icon: Dumbbell,    label: 'Fitness' },
  { path: '/trading-journal', Icon: LineChart,   label: 'Trades' },
  { path: '/stats',           Icon: BarChart2,   label: 'Stats' },
  { path: '/insights',        Icon: Sparkles,    label: 'Insights' },
  { path: '/review',          Icon: CalendarCheck, label: 'Weekly review' },
  { path: '/study',           Icon: Timer,       label: 'Study' },
  { path: '/mistakes',        Icon: CircleAlert, label: 'Mistakes' },
  { path: '/countdowns',      Icon: Hourglass,   label: 'Countdowns' },
  { path: '/life',            Icon: Grip,        label: 'Life calendar' },
  { path: '/widgets',         Icon: LayoutGrid,  label: 'Widgets' },
  { path: '/profile',         Icon: Settings,    label: 'Settings' },
]

export default function Sidebar({ onQuickLog }) {
  const { settings, totalPoints, profile } = useApp()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const settingsOpen = ['/google-tasks', '/sheet', '/health-sync', '/watch', '/account', '/plans', '/help'].includes(pathname)
  const items = ITEMS.filter(i => i.path !== '/fitness' || settings?.fitnessTrackerEnabled !== false)
  const displayName = profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'You'

  return (
    <aside
      className="hidden lg:flex flex-col fixed top-0 left-0 bottom-0 w-[240px] z-30 px-4 pt-[calc(1.25rem+var(--inset-top))] pb-[calc(1.25rem+var(--inset-bottom))] gap-4"
      style={{ background: 'var(--bg-card)' }}
    >
      <div className="flex items-center gap-2.5 px-1">
        <Logo size={32} className="rounded-lg" />
        <span className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>LifeNotebook</span>
        <div className="ml-auto">
          <NotificationBell id="sidebar-notifications" align="left" />
        </div>
      </div>

      <button id="sidebar-quick-log" onClick={onQuickLog} className="glass-btn glass-btn-accent w-full flex-shrink-0 text-[15px] font-bold">
        <Plus size={18} strokeWidth={2.5} /> Quick log
      </button>

      <nav aria-label="Main" className="flex-1 -mx-1 px-1 space-y-0.5 overflow-y-auto no-scrollbar">
        {items.map(({ path, Icon, label }) => {
          const active = pathname === path || (path === '/profile' && settingsOpen)
          return (
            <button
              key={path}
              id={`sidebar-nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
              onClick={() => navigate(path)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] transition-colors ${active ? 'font-bold' : 'font-medium hover:bg-white/5'}`}
              style={active
                ? { background: 'rgb(var(--accent-rgb) / 0.14)', color: 'var(--accent)' }
                : { color: 'var(--text-secondary)' }}
            >
              <Icon size={19} />
              {label}
            </button>
          )
        })}
      </nav>

      <button
        onClick={() => navigate('/profile')}
        className="flex items-center gap-3 p-2 rounded-xl text-left hover:bg-white/5 transition-colors"
      >
        <Avatar />
        <span className="min-w-0">
          <span className="block text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>{displayName}</span>
          <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <Flame size={13} /> {totalPoints.toLocaleString()} points
          </span>
        </span>
      </button>
    </aside>
  )
}
