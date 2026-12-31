import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { useApp } from '../context/AppContext'
import { csvRow, saveFile } from '../lib/phone'
import { dateKey, getLast30Days, getLast7Days } from '../lib/storage'
import { sleepMinutes } from '../lib/dayRules'
import { dayProgress, habitStreak } from '../lib/habits'
import { generateDailyInsight } from '../lib/dailyInsight'
import HabitWeek from '../components/HabitWeek'
import Section from '../components/ui/Section'
import WhenSeen from '../components/ui/WhenSeen'
import { BarChart2, CalendarCheck, Sparkles, CalendarDays, ChevronLeft, ChevronRight, Download, Check, Droplets, Dumbbell, Flame, Footprints, Lightbulb, Moon, Smile, Trophy, X } from 'lucide-react'

/* ── Design-system palette (mirrors src/styles/theme.css) — CSS-var strings
   so they re-resolve live on theme switch ──────────────────────────────── */
const CYAN = 'var(--accent)'
const MUTED = 'var(--text-muted)'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl p-3 text-xs min-w-[120px]"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-pop)' }}>
      <p className="text-sm font-bold mb-1" style={{ color: 'var(--text-muted)' }}>{label}</p>
      <div className="space-y-1.5">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>{p.name}:</span>
            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
              {p.value?.toLocaleString() ?? '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

const AXIS = { tick: { fill: MUTED, fontSize: 13 }, axisLine: false, tickLine: false }

/** One measure on one scale. `line` suits ratings; amounts are bars from zero. */
function DayChart({ data, dataKey, name, line = false, ...yAxis }) {
  const Chart = line ? LineChart : BarChart
  return (
    <WhenSeen className="h-[170px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <Chart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border-subtle)" />
          <XAxis dataKey="day" {...AXIS} />
          <YAxis {...AXIS} width={40} allowDecimals={false} tickFormatter={v => (v >= 1000 ? `${v / 1000}k` : v)} {...yAxis} />
          <Tooltip content={<CustomTooltip />} cursor={line ? { stroke: MUTED } : { fill: 'var(--border-subtle)', opacity: 0.6 }} />
          {line
            ? <Line type="linear" dataKey={dataKey} name={name} stroke={CYAN} strokeWidth={2} connectNulls isAnimationActive={false}
                dot={data.length > 7 ? false : { r: 4, fill: CYAN, strokeWidth: 0 }} activeDot={{ r: 5, fill: CYAN }} />
            : <Bar dataKey={dataKey} name={name} fill={CYAN} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />}
        </Chart>
      </ResponsiveContainer>
    </WhenSeen>
  )
}

const GYM_DAY = {
  done: { label: 'Done', bg: 'var(--accent)', color: 'var(--on-accent)', Icon: Check },
  skipped: { label: 'Skipped', bg: 'var(--tint-sleep)', color: 'var(--text-primary)', Icon: X },
  rest: { label: 'Rest day', bg: 'var(--tint-steps)', color: 'var(--text-primary)', Icon: Moon },
}

/** One cell per day: did you train, skip or rest? */
function GymDays({ days, dailyLogs }) {
  return (
    <>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map(d => {
          const day = GYM_DAY[dailyLogs[d]?.gymStatus]
          return (
            <div key={d} className="text-center" title={`${format(parseISO(d), 'EEE d MMM')}: ${day?.label || 'Not logged'}`}>
              <div className="h-10 rounded-xl flex items-center justify-center" style={{ background: day?.bg || 'var(--border-subtle)', color: day?.color }}>
                {day && <day.Icon size={18} aria-label={day.label} />}
              </div>
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{format(parseISO(d), days.length > 7 ? 'd' : 'EEE')}</span>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
        {Object.values(GYM_DAY).map(({ label, bg, color, Icon }) => (
          <span key={label} className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span className="w-5 h-5 rounded-md flex items-center justify-center" style={{ background: bg, color }}><Icon size={12} /></span>
            {label}
          </span>
        ))}
      </div>
    </>
  )
}

function HabitHeatmap({ habitsData, logHabit }) {
  const todayDate = new Date()
  const todayStr = format(todayDate, 'yyyy-MM-dd')

  const [currentMonth, setCurrentMonth] = useState(todayDate.getMonth())
  const [currentYear, setCurrentYear] = useState(todayDate.getFullYear())
  const [selectedFilter, setSelectedFilter] = useState('all')
  const [selectedDate, setSelectedDate] = useState(todayStr)

  const habitList = Object.values(habitsData)
  const goodHabits = habitList.filter(h => h.type === 'good')

  // Calculate dynamic monthly calendar grid details
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate()
  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay()
  const offset = (firstDayIndex + 6) % 7

  // Generate date strings YYYY-MM-DD for this month
  const monthDays = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1
    const monthStr = String(currentMonth + 1).padStart(2, '0')
    const dayStr = String(dayNum).padStart(2, '0')
    return `${currentYear}-${monthStr}-${dayStr}`
  })

  const parseLocalDate = (dateStr) => {
    if (!dateStr) return new Date()
    const [y, m, d] = dateStr.split('-').map(Number)
    return new Date(y, m - 1, d)
  }

  const getCellColor = (date) => {
    if (selectedFilter === 'all') {
      if (!goodHabits.length) return 'bg-white/5'
      const { done, total } = dayProgress(goodHabits, date)
      const pct = total ? done / total : 0
      if (pct === 0) return 'bg-white/5'
      if (pct < 0.33) return 'bg-lime-400/15'
      if (pct < 0.66) return 'bg-lime-400/30'
      if (pct < 1) return 'bg-lime-400/50'
      return 'bg-lime-400 text-on-accent'
    } else {
      const habit = habitsData[selectedFilter]
      if (!habit) return 'bg-white/5'
      const status = habit.entries?.[date]?.status
      if (habit.type === 'good') {
        if (status === 'done') return 'bg-lime-400 text-on-accent'
        if (status === 'skipped' && !habitStreak(habit).frozen.has(date)) return 'bg-[rgb(var(--warning-rgb)/0.3)]'
        if (habitStreak(habit).frozen.has(date)) return 'bg-cyan-400/30'
        if (status === 'failed') return 'bg-red-400 text-on-accent'
        return 'bg-white/5'
      } else {
        if (status === 'clean') return 'bg-cyan-400 text-on-accent'
        if (status === 'done') return 'bg-red-400 text-on-accent'
        return 'bg-white/5'
      }
    }
  }

  const selectedHabit = selectedFilter !== 'all' ? habitsData[selectedFilter] : null
  const selectedDateObj = parseLocalDate(selectedDate)
  const selectedDay = dayProgress(goodHabits, selectedDate)

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11)
      setCurrentYear(y => y - 1)
    } else {
      setCurrentMonth(m => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0)
      setCurrentYear(y => y + 1)
    } else {
      setCurrentMonth(m => m + 1)
    }
  }

  return (
    <div className="space-y-4">
      {/* Filters and Month Header */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className="text-xs text-muted font-medium">Show</label>
          <select
            id="heatmap-filter"
            value={selectedFilter}
            onChange={(e) => setSelectedFilter(e.target.value)}
            className="rounded-xl px-2.5 py-1.5 text-xs outline-none transition-all cursor-pointer font-semibold"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', borderRadius: 12, width: 'auto', minHeight: 44, maxWidth: '75%', minWidth: 0 }}
          >
            <option value="all">All good habits</option>
            {habitList.map((h) => (
              <option key={h.id} value={h.id}>
                {h.icon} {h.name}
              </option>
            ))}
          </select>
        </div>

        {/* Month Selector bar */}
        <div className="flex items-center justify-between px-1 bg-white/5 border border-white/5 rounded-xl py-1">
          <button
            onClick={handlePrevMonth}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-soft hover:text-white hover:bg-white/5 transition-all active:scale-90"
            aria-label="Previous Month"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white tracking-wide">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </span>
          </div>
          <button
            onClick={handleNextMonth}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-soft hover:text-white hover:bg-white/5 transition-all active:scale-90"
            aria-label="Next Month"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="">
        <div className="grid grid-cols-7 gap-1 text-center mb-1">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, idx) => (
            <span key={idx} className="text-xs font-semibold text-muted">
              {label}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: offset }).map((_, i) => (
            <div key={`spacer-${i}`} className="w-full aspect-square  pointer-events-none" />
          ))}

          {monthDays.map((d) => {
            const isSelected = selectedDate === d
            const cellColorClass = getCellColor(d)
            const dayNum = parseInt(d.split('-')[2])
            return (
              <button
                key={d}
                id={`heatmap-cell-${d}`}
                title={format(parseLocalDate(d), 'MMM d, yyyy')}
                onClick={() => setSelectedDate(d)}
                className={`w-full aspect-square rounded-lg transition-all duration-200 flex items-center justify-center text-xs font-bold ${cellColorClass} ${
                  isSelected
                    ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-[var(--bg-base)] scale-105 z-10'
                    : 'hover:scale-105'
                }`}
              >
                {dayNum}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted px-1 font-medium">
        {selectedFilter === 'all' ? (
          <>
            <span>Fewer done</span>
            <div className="flex items-center gap-1">
              {['bg-white/5', 'bg-lime-400/15', 'bg-lime-400/30', 'bg-lime-400/50', 'bg-lime-400'].map((c, i) => (
                <div key={i} className={`w-2.5 h-2.5 rounded-sm ${c}`} />
              ))}
            </div>
            <span>More done</span>
          </>
        ) : selectedHabit?.type === 'good' ? (
          <div className="flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-white/5" /> Not logged
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-lime-400" /> Done
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[rgb(var(--warning-rgb)/0.3)]" /> Skipped
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-red-400" /> Missed
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400/30" /> Freeze used
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-white/5" /> Not logged
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" /> Avoided
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-red-400" /> Slipped
            </span>
          </div>
        )}
      </div>

      <div className="pt-4 mt-2 border-t border-white/5" key={selectedDate}>
        <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-3">
          <div>
            <h4 className="text-xs font-bold text-cyan-400">Selected day</h4>
            <p className="text-xs text-soft font-semibold mt-0.5">
              {format(selectedDateObj, 'EEEE, MMM d, yyyy')}
            </p>
          </div>
          {selectedFilter === 'all' && selectedDay.total > 0 && (
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-lime-400/20 text-white border border-lime-400/20 font-bold">
              {selectedDay.done} / {selectedDay.total} Done
            </span>
          )}
        </div>

        {selectedFilter !== 'all' && selectedHabit ? (
          (() => {
            const status = selectedHabit.entries?.[selectedDate]?.status
            const isBad = selectedHabit.type === 'bad'
            return (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg ${
                    isBad ? 'bg-red-400/20 text-white' : 'bg-cyan-400/20 text-white'
                  }`}>
                    {selectedHabit.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white truncate">{selectedHabit.name}</p>
                    <p className="text-xs capitalize text-muted font-semibold">{selectedHabit.category}</p>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    status === 'done' ? (isBad ? 'bg-red-400/20 text-white border border-red-400/20' : 'bg-lime-400/20 text-white border border-lime-400/20') :
                    status === 'clean' ? 'bg-cyan-400/20 text-white border border-cyan-400/20' :
                    status === 'skipped' ? 'bg-[rgb(var(--warning-rgb)/0.1)] text-white border border-[rgb(var(--warning-rgb)/0.2)]' :
                    status === 'failed' ? 'bg-red-400/20 text-white border border-red-400/20' :
                    'bg-white/5 text-muted border border-white/5'
                  }`}>
                    {status ? (status === 'clean' ? 'Avoided' : status === 'done' ? (isBad ? 'Slipped' : 'Done') : status) : 'Not logged'}
                  </span>
                </div>

                <div className="flex gap-1.5 mt-1">
                  {isBad ? (
                    <>
                      <button
                        id="heatmap-action-clean"
                        onClick={() => logHabit(selectedHabit.id, selectedDate, status === 'clean' ? null : 'clean')}
                        className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border transition-all active:scale-[0.98] ${
                          status === 'clean'
                            ? 'border-lime-400/50 bg-lime-400/20 text-white'
                            : 'border-white/5 bg-white/5 text-muted hover:bg-white/10'
                        }`}
                      >
                        Avoided
                      </button>
                      <button
                        id="heatmap-action-done"
                        onClick={() => logHabit(selectedHabit.id, selectedDate, status === 'done' ? null : 'done')}
                        className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border transition-all active:scale-[0.98] ${
                          status === 'done'
                            ? 'border-red-400/50 bg-red-400/20 text-white'
                            : 'border-white/5 bg-white/5 text-muted hover:bg-white/10'
                        }`}
                      >
                        Slipped
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        id="heatmap-action-done"
                        onClick={() => logHabit(selectedHabit.id, selectedDate, status === 'done' ? null : 'done')}
                        className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border transition-all active:scale-[0.98] ${
                          status === 'done'
                            ? 'border-lime-400/50 bg-lime-400/20 text-white'
                            : 'border-white/5 bg-white/5 text-muted hover:bg-white/10'
                        }`}
                      >
                        Done
                      </button>
                      <button
                        id="heatmap-action-skip"
                        onClick={() => logHabit(selectedHabit.id, selectedDate, status === 'skipped' ? null : 'skipped')}
                        className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border transition-all active:scale-[0.98] ${
                          status === 'skipped'
                            ? 'border-[rgb(var(--warning-rgb)/0.5)] bg-[rgb(var(--warning-rgb)/0.15)] text-white'
                            : 'border-white/5 bg-white/5 text-muted hover:bg-white/10'
                        }`}
                      >
                        Skip
                      </button>
                      <button
                        id="heatmap-action-fail"
                        onClick={() => logHabit(selectedHabit.id, selectedDate, status === 'failed' ? null : 'failed')}
                        className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border transition-all active:scale-[0.98] ${
                          status === 'failed'
                            ? 'border-red-400/50 bg-red-400/20 text-white'
                            : 'border-white/5 bg-white/5 text-muted hover:bg-white/10'
                        }`}
                      >
                        Missed
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })()
        ) : (
          <div className="space-y-2">
            {habitList.length === 0 ? (
              <p className="text-center text-xs text-muted py-4 font-semibold">No habits configured yet.</p>
            ) : (
              habitList.map((h) => {
                const status = h.entries?.[selectedDate]?.status
                const isBad = h.type === 'bad'
                return (
                  <div key={h.id} className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-white/5 transition-all">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base flex-shrink-0">{h.icon}</span>
                      <span className="text-xs font-semibold text-soft truncate">{h.name}</span>
                    </div>
                    
                    <div className="flex items-center gap-1">
                      {isBad ? (
                        <>
                          <button
                            id={`heatmap-list-${h.id}-clean`}
                            onClick={() => logHabit(h.id, selectedDate, status === 'clean' ? null : 'clean')}
                            className={`px-2.5 min-h-[40px] rounded-lg text-xs font-bold transition-all border ${
                              status === 'clean'
                                ? 'bg-lime-400/20 text-white border-lime-400/30'
                                : 'bg-transparent text-muted border-transparent hover:bg-white/5'
                            }`}
                          >
                            Avoided
                          </button>
                          <button
                            id={`heatmap-list-${h.id}-done`}
                            onClick={() => logHabit(h.id, selectedDate, status === 'done' ? null : 'done')}
                            className={`px-2.5 min-h-[40px] rounded-lg text-xs font-bold transition-all border ${
                              status === 'done'
                                ? 'bg-red-400/20 text-white border-red-400/30'
                                : 'bg-transparent text-muted border-transparent hover:bg-white/5'
                            }`}
                          >
                            Slipped
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            id={`heatmap-list-${h.id}-done`}
                            onClick={() => logHabit(h.id, selectedDate, status === 'done' ? null : 'done')}
                            className={`px-2.5 min-h-[40px] rounded-lg text-xs font-bold transition-all border ${
                              status === 'done'
                                ? 'bg-lime-400/20 text-white border-lime-400/30'
                                : 'bg-transparent text-muted border-transparent hover:bg-white/5'
                            }`}
                          >
                            Done
                          </button>
                          <button
                            id={`heatmap-list-${h.id}-skip`}
                            onClick={() => logHabit(h.id, selectedDate, status === 'skipped' ? null : 'skipped')}
                            className={`px-2.5 min-h-[40px] rounded-lg text-xs font-bold transition-all border ${
                              status === 'skipped'
                                ? 'bg-[rgb(var(--warning-rgb)/0.15)] text-white border-[rgb(var(--warning-rgb)/0.3)]'
                                : 'bg-transparent text-muted border-transparent hover:bg-white/5'
                            }`}
                          >
                            Skip
                          </button>
                          <button
                            id={`heatmap-list-${h.id}-fail`}
                            onClick={() => logHabit(h.id, selectedDate, status === 'failed' ? null : 'failed')}
                            className={`px-2.5 min-h-[40px] rounded-lg text-xs font-bold transition-all border ${
                              status === 'failed'
                                ? 'bg-red-400/20 text-white border-red-400/30'
                                : 'bg-transparent text-muted border-transparent hover:bg-white/5'
                            }`}
                          >
                            Fail
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Insight() {
  const { dailyLogs, fitnessLogs, habits, todos } = useApp()
  // Picked once per visit, or it would change while you read it
  const [insight] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    const yesterday = dateKey(d)
    const goodHabits = Object.values(habits).filter(h => h.type === 'good')
    const waiting = (priority) => todos.filter(t => t.status === 'pending' && t.priority === priority)
    return generateDailyInsight(
      dailyLogs[yesterday] || {}, fitnessLogs[yesterday] || {}, goodHabits, yesterday, waiting('high'), waiting('medium'),
    )
  })

  return (
    <div className="p-4 sm:p-5 flex gap-3" style={{ background: 'var(--tint-mood)', borderRadius: 20, color: 'var(--text-primary)' }}>
      <Lightbulb size={20} className="flex-shrink-0 mt-0.5" />
      <div>
        <h2 className="text-base font-bold">{insight.title}</h2>
        <p className="text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{insight.body}</p>
      </div>
    </div>
  )
}

export default function Stats() {
  const navigate = useNavigate()
  // Live app state, so entries show up here the moment they are saved
  const {
    dispatch, recalcPoints, initialized,
    dailyLogs, fitnessLogs, pointsHistory, habits: habitsData,
  } = useApp()

  const [range, setRange] = useState('week') // 'week' | 'month'

  const logHabit = (habitId, date, status) => {
    dispatch({ type: 'LOG_HABIT', payload: { habitId, date, status } })
    setTimeout(recalcPoints, 100)
  }

  const days = range === 'week' ? getLast7Days() : getLast30Days()

  const hasLogs = Object.values(dailyLogs).some(log => log.loggedAt || log.steps || log.sleepTime || log.mood || log.waterGlasses) ||
    Object.values(pointsHistory).some(Boolean)

  // Nothing logged stays empty instead of showing as zero
  const chartData = days.map(d => {
    const log = dailyLogs[d] || {}
    const fit = fitnessLogs[d] || {}
    const slept = sleepMinutes(log)
    return {
      day: format(parseISO(d), range === 'week' ? 'EEE' : 'd'),
      sleep: slept ? Number((slept / 60).toFixed(1)) : null,
      steps: Number(fit.steps || log.steps) || null,
      mood: log.mood || null,
      water: fit.waterGlasses || log.waterGlasses || null,
      points: pointsHistory[d] || 0,
    }
  })

  const goodHabits = Object.values(habitsData).filter(h => h.type === 'good')
  const badHabits = Object.values(habitsData).filter(h => h.type === 'bad')
  const today = days[days.length - 1]
  const buildingToday = dayProgress(goodHabits, today)
  const stoppingToday = dayProgress(badHabits, today)
  const todayRows = [
    { label: 'Building', total: buildingToday.total, value: buildingToday.done, unit: 'done' },
    { label: 'Stopping', total: stoppingToday.total, value: stoppingToday.done, unit: 'avoided' },
  ].filter(r => r.total > 0)

  // Export CSV
  const exportCSV = () => {
    const rows = [['Date', 'Gym', 'Steps', 'Mood', 'Water', 'Weight', 'Points']]
    days.forEach(d => {
      rows.push([
        d,
        dailyLogs[d]?.gymStatus || '',
        fitnessLogs[d]?.steps || dailyLogs[d]?.steps || 0,
        dailyLogs[d]?.mood || '',
        dailyLogs[d]?.waterGlasses || fitnessLogs[d]?.waterGlasses || 0,
        fitnessLogs[d]?.weight || '',
        pointsHistory[d] || 0,
      ])
    })
    saveFile(`lnbook-${range}-${today}.csv`, rows.map(csvRow).join('\n'), 'text/csv').catch(err => console.error('[Stats] Export failed:', err))
  }

  if (!initialized) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 rounded-full border-2 border-white/5" />
          <div className="absolute inset-0 rounded-full border-2 border-t-cyan-400 border-r-transparent border-b-transparent border-l-transparent animate-spin" />
        </div>
        <p className="text-xs font-semibold tracking-wide" style={{ color: 'var(--text-muted)' }}>Loading your data…</p>
      </div>
    )
  }

  if (!hasLogs) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="page-title" style={{ color: 'var(--text-primary)' }}>Stats</h1>
        </div>

        <div className="glass-card p-8 text-center">
          <p className="text-base mb-4" style={{ color: 'var(--text-secondary)' }}>
            Your charts start with the first thing you log.
          </p>
          <button onClick={() => navigate('/dashboard')} className="glass-btn glass-btn-accent px-5 text-sm font-bold">Go to Today</button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title" style={{ color: 'var(--text-primary)' }}>Stats</h1>
        </div>
        <button id="analytics-export" onClick={exportCSV}
          className="glass-btn"
          style={{ padding: '0.5rem 0.85rem', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
          <Download size={13} /> CSV
        </button>
      </div>

      <div className="segmented">
        {[{ val: 'week', label: '7 days' }, { val: 'month', label: '30 days' }].map(r => (
          <button key={r.val} id={`analytics-range-${r.val}`} aria-pressed={range === r.val} onClick={() => setRange(r.val)}>{r.label}</button>
        ))}
      </div>

      <Insight />

      <div className="grid grid-cols-2 gap-3">
        <button id="stats-insights" onClick={() => navigate('/insights')} className="glass-btn min-h-[48px] font-semibold">
          <Sparkles size={18} /> Insights
        </button>
        <button id="stats-review" onClick={() => navigate('/review')} className="glass-btn min-h-[48px] font-semibold">
          <CalendarCheck size={18} /> Weekly review
        </button>
      </div>

      {/* This Week vs Last Week comparison */}
      {range === 'week' && (() => {
        const thisWeekPts = getLast7Days().reduce((s, d) => s + (pointsHistory[d] || 0), 0)
        const lastWeekDays = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(); d.setDate(d.getDate() - 7 - i); return dateKey(d)
        })
        const lastWeekPts = lastWeekDays.reduce((s, d) => s + (pointsHistory[d] || 0), 0)
        const diff = thisWeekPts - lastWeekPts
        return (
          <div className="grid grid-cols-3 gap-3">
            {[
              ['This week', thisWeekPts, 'var(--tint-water)'],
              ['Last week', lastWeekPts, 'var(--tint-steps)'],
              ['Change', `${diff > 0 ? '+' : ''}${diff}`, diff >= 0 ? 'var(--tint-tasks)' : 'var(--tint-sleep)'],
            ].map(([label, value, tint]) => (
              <div key={label} className="p-4" style={{ background: tint, borderRadius: 20, color: 'var(--text-primary)' }}>
                <p className="text-sm font-semibold">{label}</p>
                <p className="mt-2 text-2xl font-extrabold leading-tight">{value}</p>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>points</p>
              </div>
            ))}
          </div>
        )
      })()}

      <Section icon={Trophy} title="Points">
        <DayChart data={chartData} dataKey="points" name="Points" />
      </Section>

      <Section icon={Flame} title="Habits and streaks" note="Last 7 days">
        <HabitWeek />
      </Section>

      <div className="grid gap-4 md:grid-cols-2">
        <Section icon={Moon} title="Sleep" note="Hours"><DayChart data={chartData} dataKey="sleep" name="Hours" /></Section>
        <Section icon={Footprints} title="Steps"><DayChart data={chartData} dataKey="steps" name="Steps" /></Section>
        <Section icon={Smile} title="Mood" note="Out of 10"><DayChart data={chartData} dataKey="mood" name="Mood" line domain={[0, 10]} ticks={[0, 5, 10]} /></Section>
        <Section icon={Droplets} title="Water" note="Glasses"><DayChart data={chartData} dataKey="water" name="Glasses" /></Section>
      </div>

      <Section icon={Dumbbell} title="Gym">
        <GymDays days={days} dailyLogs={dailyLogs} />
      </Section>

      {/* Habit Heatmap */}
      <Section icon={CalendarDays} title="Habit calendar">
        <WhenSeen className="min-h-[320px]"><HabitHeatmap habitsData={habitsData} logHabit={logHabit} /></WhenSeen>
      </Section>

      {todayRows.length > 0 && (
        <Section icon={BarChart2} title="Habits today">
          <div className="space-y-4">
            {todayRows.map(({ label, total, value, unit }) => (
              <div key={label}>
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{label}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{value} of {total} {unit}</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--border-subtle)' }}>
                  <div className="h-full rounded-full" style={{ width: `${(value / total) * 100}%`, background: 'var(--accent)' }} />
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}
