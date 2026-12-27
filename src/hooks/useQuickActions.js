/**
 * useQuickActions.js — the one-tap actions shared by Today, Habits and Tasks,
 * so a tap means the same thing (points, sound, notification) on every page.
 */
import { useApp } from '../context/AppContext'
import { todayKey } from '../lib/storage'
import { habitStreak, isDone, streakText } from '../lib/habits'
import { playVictorySound } from '../lib/sounds'

export const PRIORITY_POINTS = { high: 20, medium: 10, low: 5 }

export function useQuickActions() {
  const {
    dispatch, habits, dailyLogs, fitnessLogs, settings,
    notify, recalcPoints,
  } = useApp()

  const waterGoal = settings?.waterGoal || 8
  const cheer = () => { if (settings?.soundEffectsEnabled !== false) playVictorySound() }
  // recalcPoints reads the state after the dispatches above it have landed
  const updatePoints = () => setTimeout(recalcPoints, 100)

  const logHabit = (habit, status) => {
    dispatch({ type: 'LOG_HABIT', payload: { habitId: habit.id, date: todayKey(), status } })
    updatePoints()
    const updated = { ...habit, entries: { ...habit.entries, [todayKey()]: { status } } }
    if (!isDone(updated, todayKey())) return
    cheer()
    const streak = habitStreak(updated)
    notify('Habit done', `${habit.icon} ${habit.name}${streak.count > 1 ? ` — ${streakText(streak)} in a row` : ' — nice start'}`, 'streak')
  }

  const toggleTask = (task) => {
    const done = task.status !== 'done'
    dispatch({
      type: 'UPDATE_TODO',
      payload: { id: task.id, status: done ? 'done' : 'pending', completedDate: done ? todayKey() : null },
    })
    updatePoints()
    if (!done) return
    cheer()
    notify('Task done', `+${PRIORITY_POINTS[task.priority] || 5} pts for “${task.title}”`, 'points')
  }

  // `loggedAt` is left alone here: it marks the full daily log as written, and
  // the morning reminder waits for that.
  const saveToday = (log) => {
    dispatch({ type: 'SAVE_DAILY_LOG', payload: { date: todayKey(), log } })
    updatePoints()
  }

  const addWater = (change) => {
    const today = todayKey()
    const before = fitnessLogs[today]?.waterGlasses || dailyLogs[today]?.waterGlasses || 0
    const after = Math.max(0, before + change)
    if (after === before) return
    saveToday({ waterGlasses: after, waterGoalMet: after >= waterGoal })
    if (before < waterGoal && after >= waterGoal) {
      cheer()
      if (habits.habit_water && habits.habit_water.entries?.[today]?.status !== 'done') {
        dispatch({ type: 'LOG_HABIT', payload: { habitId: 'habit_water', date: today, status: 'done' } })
      }
    }
  }

  const setMood = (mood) => saveToday({ mood })

  return { logHabit, toggleTask, addWater, setMood, waterGoal }
}
