import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'

const RULES = '3 to 20 characters: letters, numbers, dot or underscore.'
export const USERNAME_NOTES = {
  idle: RULES, invalid: RULES, checking: 'Checking…', available: 'Available', taken: 'That username is already taken.',
  error: 'Could not check this name. Try again in a moment.',
}

/** Is this username free? → idle | checking | available | taken | invalid | error */
export function useUsernameCheck(username, current = '') {
  const { checkUsernameAvailable } = useAuth()
  const [answer, setAnswer] = useState({}) // { username, status } of the last name asked about

  const known = !username || username === current ? 'idle' : /^[a-zA-Z0-9_.]{3,20}$/.test(username) ? null : 'invalid'
  // Only capitals changed: it is taken, but by the same person
  const own = !known && username.toLowerCase() === current.toLowerCase()

  useEffect(() => {
    if (known || own) return
    let latest = true
    const timer = setTimeout(async () => {
      let status
      try { status = await checkUsernameAvailable(username) ? 'available' : 'taken' } catch (err) {
        console.error('[Username] Could not check:', err)
        status = 'error'
      }
      if (latest) setAnswer({ username, status })
    }, 400)
    return () => { latest = false; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- checkUsernameAvailable is new on every render
  }, [username, known, own])

  return known ?? (own ? 'available' : answer.username === username ? answer.status : 'checking')
}
