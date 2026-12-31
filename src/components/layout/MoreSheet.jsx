/**
 * MoreSheet.jsx — bottom sheet with every page that isn't in the BottomNav.
 */
import { useNavigate } from 'react-router-dom'
import { BookOpen, BookMarked, Dumbbell, CalendarCheck, CheckSquare, CircleAlert, FileSpreadsheet, Hourglass, LayoutGrid, LineChart, Sparkles, Timer, Watch, User } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import Modal from '../ui/Modal'

const ITEMS = [
  { path: '/todo',            icon: CheckSquare, label: 'Tasks',     sub: 'To-dos and reminders', tint: 'var(--tint-tasks)' },
  { path: '/log',             icon: BookOpen,    label: 'Daily Log', sub: 'Your full day',        tint: 'var(--bg-glass)' },
  { path: '/journal',         icon: BookMarked,  label: 'Journal',   sub: 'Notes and thoughts',   tint: 'var(--tint-mood)' },
  { path: '/fitness',         icon: Dumbbell,    label: 'Fitness',   sub: 'Workouts and weight',  tint: 'var(--tint-steps)' },
  { path: '/trading-journal', icon: LineChart,   label: 'Trades',    sub: 'Trading journal',      tint: 'var(--tint-water)' },
  { path: '/health-sync',     icon: Watch,       label: 'Health',    sub: 'Watch and sync',       tint: 'var(--tint-sleep)' },
  { path: '/insights',        icon: Sparkles,    label: 'Insights',  sub: 'What goes together',   tint: 'var(--tint-water)' },
  { path: '/review',          icon: CalendarCheck, label: 'Weekly review', sub: 'Look back, pick a goal', tint: 'var(--tint-mood)' },
  { path: '/study',           icon: Timer,       label: 'Study',     sub: 'Timer and hours',      tint: 'var(--tint-tasks)' },
  { path: '/mistakes',        icon: CircleAlert, label: 'Mistakes',  sub: 'Your month and year',  tint: 'var(--tint-sleep)' },
  { path: '/countdowns',      icon: Hourglass,   label: 'Countdowns', sub: 'Days left until a date', tint: 'var(--tint-steps)' },
  { path: '/sheet',           icon: FileSpreadsheet, label: 'Sheet and Excel', sub: 'Sync, upload, download', tint: 'var(--tint-tasks)' },
  { path: '/widgets',         icon: LayoutGrid,  label: 'Widgets',   sub: 'For your home screen', tint: 'var(--tint-sleep)' },
  { path: '/profile',         icon: User,        label: 'Profile',   sub: 'Account and settings',  tint: 'var(--bg-glass)' },
]

// Pages that light up "More" in the bottom menu
export const MORE_PATHS = [...ITEMS.map(i => i.path), '/love', '/google-tasks', '/account', '/help', '/plans']

export default function MoreSheet({ isOpen, onClose }) {
  const navigate = useNavigate()
  const { settings } = useApp()
  const items = ITEMS.filter(i => i.path !== '/fitness' || settings?.fitnessTrackerEnabled !== false)

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="More">
      <div className="grid grid-cols-2 gap-3 !mt-0">
        {items.map(({ path, icon: Icon, label, sub, tint }) => (
          <button
            key={path}
            id={`more-sheet-${label.toLowerCase().replace(/\s+/g, '-')}`}
            onClick={() => { onClose(); navigate(path) }}
            className="flex flex-col items-start gap-3 p-4 text-left active:scale-[0.98] transition-transform"
            style={{ background: tint, borderRadius: 18, color: 'var(--text-primary)' }}
          >
            <Icon size={22} />
            <span>
              <span className="block text-base font-bold leading-tight">{label}</span>
              <span className="block text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>{sub}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
