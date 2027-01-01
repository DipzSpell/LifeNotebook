/**
 * plans.js — what is free, what is in Pro, and what Pro costs. Also used by the
 * server (api/), which decides the amount to pay. Prices are in rupees.
 */
export const PRICES = {
  month: { rupees: 99, label: '1 month', per: 'a month' },
  year: { rupees: 799, label: '1 year', per: 'a year' },
}
export const yearlySaving = Math.floor((1 - PRICES.year.rupees / (PRICES.month.rupees * 12)) * 100)

// Also in android/…/LnWidget.java
export const FREE_WIDGETS = ['today', 'water']
export const PRO_THEMES = ['midnight', 'matrix', 'cyberpunk']

export const FREE_FEATURES = [
  'Habits, streaks and tasks', 'Daily log and journal', 'Fitness, sleep and stats', 'Trading journal', 'Study timer', 'Mistake tracker', 'Reminders and weekly review',
  'Today and Water widgets', 'Your data on all your devices',
]
export const PRO_FEATURES = [
  'Everything in Free', 'Google Sheet and Google Tasks sync, Excel upload', 'All 17 home screen widgets', 'Life calendar on your lock screen', 'Sync with your watch', 'Extra themes',
]
