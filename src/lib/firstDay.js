/**
 * firstDay.js — the guide a new account sees once, and the habits it offers.
 *
 * state.guide: null, or { step, again, picked, app }
 *   again   opened from Help, so nothing the person already has may go
 *   picked  the habits were already chosen in this guide
 *   app     waits at the widget step until the Android app is opened
 */
export const SUGGESTED = [
  ['habit_walk', 'Walk / Run', '🚶', 'fitness', 'morning'],
  ['habit_water', 'Drink Water Goal', '💧', 'health', 'morning'],
  ['habit_sleep', 'Sleep on Time', '😴', 'health', 'evening'],
  ['habit_gym', 'Gym', '🏋️', 'fitness', 'morning'],
  ['habit_read', 'Read', '📚', 'mind', 'evening'],
  ['habit_meditate', 'Meditate', '🧘', 'mind', 'evening'],
  ['habit_study', 'Study', '✍️', 'productivity', 'afternoon'],
  ['habit_early', 'Wake up early', '☀️', 'health', 'morning'],
  ['habit_food', 'Eat healthy', '🥗', 'health', 'afternoon'],
  ['habit_plan', 'Plan the day', '🎯', 'productivity', 'morning'],
  ['habit_medicine', 'Take medicine', '💊', 'health', 'morning'],
  ['habit_nophone', 'No phone in bed', '🌙', 'mind', 'evening'],
].map(([id, name, icon, category, timeOfDay]) => ({ id, name, icon, category, timeOfDay }))

const STARTING = 6 // what an account begins with when the guide is skipped

const newHabit = (fields) => ({ type: 'good', ...fields, entries: {}, createdAt: new Date().toISOString() })
const isUsed = (habit) => Object.keys(habit.entries || {}).length > 0

export const startingHabits = () => Object.fromEntries(SUGGESTED.slice(0, STARTING).map(h => [h.id, newHabit(h)]))

/** What the first step lists. `fixed` ones are there already and stay. */
export function habitChoices(habits, again) {
  const own = Object.values(habits).filter(h => h.type === 'good')
  const names = new Set(own.map(h => h.name.trim().toLowerCase()))
  const suggested = SUGGESTED
    .filter(s => habits[s.id] || !names.has(s.name.toLowerCase()))
    .map(s => {
      const mine = habits[s.id]
      return { ...s, name: mine?.name || s.name, icon: mine?.icon || s.icon, fixed: !!mine && (!!again || isUsed(mine)) }
    })
  const others = own.filter(h => !SUGGESTED.some(s => s.id === h.id)).map(h => ({ ...h, fixed: true }))
  return [...others, ...suggested]
}

/** The changes that leave exactly the chosen habits, plus one in the person's own words. */
export function habitActions(habits, again, picked, ownName) {
  const actions = []
  for (const { id, fixed } of habitChoices(habits, again)) {
    if (fixed) continue
    if (picked.has(id) && !habits[id]) actions.push({ type: 'ADD_HABIT', payload: newHabit(SUGGESTED.find(s => s.id === id)) })
    if (!picked.has(id) && habits[id]) actions.push({ type: 'DELETE_HABIT', payload: id })
  }
  const name = ownName.trim()
  if (name) actions.push({ type: 'ADD_HABIT', payload: newHabit({ id: `habit_${Date.now()}`, name, icon: '🎯', category: 'other', timeOfDay: 'morning' }) })
  return actions
}

/** Nothing was ever saved here: only an empty copy from a first start without internet. */
export const isBlank = (state) => !state.updatedAt && !Object.keys(state.habits || {}).length && !state.todos?.length && !Object.keys(state.dailyLogs || {}).length
