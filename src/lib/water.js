/** water.js — reading and changing a day's glasses of water. */

export const waterOn = ({ fitnessLogs, dailyLogs }, date) =>
  Number(fitnessLogs[date]?.waterGlasses || dailyLogs[date]?.waterGlasses) || 0

/** The reducer actions for `change` glasses, and whether that reached the goal. */
export function waterActions(state, date, change) {
  const goal = state.settings?.waterGoal || 8
  const before = waterOn(state, date)
  const after = Math.max(0, before + change)
  if (after === before) return { actions: [], reachedGoal: false }

  const actions = [{ type: 'SAVE_DAILY_LOG', payload: { date, log: { waterGlasses: after, waterGoalMet: after >= goal } } }]
  const reachedGoal = before < goal && after >= goal
  if (reachedGoal && state.habits.habit_water && state.habits.habit_water.entries?.[date]?.status !== 'done') {
    actions.push({ type: 'LOG_HABIT', payload: { habitId: 'habit_water', date, status: 'done' } })
  }
  return { actions, reachedGoal }
}
