import { useState } from 'react'

/** For settings rows that do something slow: one at a time, and it says so when it fails. */
export function useRowAction(prefix, addToast) {
  const [busy, setBusy] = useState(null)
  const run = (name, work, problem) => ({
    id: `${prefix}-${name}`,
    disabled: busy === name,
    onClick: async () => {
      setBusy(name)
      try { await work() } catch (err) { console.error(`[${prefix}] ${name}:`, err); addToast(problem, 'error') }
      setBusy(null)
    },
  })
  return { busy, run }
}
