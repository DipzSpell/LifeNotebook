/** Insights.jsx — links between sleep, mood, habits, gym and trades, from the person's own last 6 months. */
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Lightbulb, ListChecks, Moon, Sparkles } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useClosedTrades } from '../hooks/useClosedTrades'
import { DAYS, findInsights, insightData, insightForToday } from '../lib/insights'
import { addDays, todayKey } from '../lib/storage'
import { hoursText } from '../lib/weeklyReview'
import InsightList from '../components/InsightList'
import PageLoader from '../components/ui/PageLoader'
import Section from '../components/ui/Section'

const ENOUGH = 21 // days logged after which links usually can be seen

export default function Insights() {
  const { uid, initialized, habits, dailyLogs, fitnessLogs, pointsHistory, settings } = useApp()
  const today = todayKey()
  const { trades, loading, failed } = useClosedTrades(uid, addDays(today, -DAYS))

  const { insights, data, now } = useMemo(() => {
    const state = { habits, dailyLogs, fitnessLogs, pointsHistory, settings }
    const found = findInsights(state, today, trades)
    return { insights: found, data: insightData(state, today, trades), now: insightForToday(found, state, today) }
  }, [habits, dailyLogs, fitnessLogs, pointsHistory, settings, today, trades])

  if (!initialized || loading) return <PageLoader />

  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Insights</h1>
        <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>What goes together in your last 6 months</p>
      </div>

      {now && (
        <section id="insight-today" className="p-4 sm:p-5 flex gap-3" style={{ background: 'var(--tint-sleep)', borderRadius: 20, color: 'var(--text-primary)' }}>
          <Moon size={20} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">You slept {hoursText(now.sleep)} last night</h2>
            <p className="text-[15px]">{now.text}</p>
          </div>
        </section>
      )}

      <Section icon={Sparkles} title="Your links">
        {insights.length ? (
          <>
            <InsightList insights={insights} />
            <p className="flex items-start gap-2 text-sm mt-5" style={{ color: 'var(--text-secondary)' }}>
              <Lightbulb size={16} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
              These happen together. It doesn’t prove that one causes the other, and it says nothing sure about tomorrow.
            </p>
          </>
        ) : (
          <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
            No clear links yet. Small differences can be chance, so only clear ones show up here. Most need about 3 weeks of logging, with good days and less good ones.
          </p>
        )}
        {failed && <p role="alert" className="text-sm mt-3" style={{ color: 'var(--danger)' }}>Your trades could not be loaded, so they aren’t included. Check your internet and open this page again.</p>}
      </Section>

      <Section icon={ListChecks} title="What it’s based on" note="Days logged">
        <ul className="space-y-1">
          {data.map(({ id, label, days, path }) => (
            <li key={id}>
              <Link to={path} className="flex items-center gap-3 min-h-[44px] text-[15px]" style={{ color: 'var(--text-primary)' }}>
                <span className="w-28 flex-shrink-0">{label}</span>
                <span aria-hidden="true" className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'var(--border-subtle)' }}>
                  <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (days / ENOUGH) * 100)}%`, background: 'var(--accent)' }} />
                </span>
                <span className="w-8 text-right font-semibold">{days}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>The more you log, the more it can find. It’s worked out on your device.</p>
      </Section>
    </div>
  )
}
