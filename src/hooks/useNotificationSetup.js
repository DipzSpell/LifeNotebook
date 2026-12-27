/**
 * useNotificationSetup.js — permission status and the turn-on flow, shared by
 * Profile and Tasks. The on/off setting syncs between devices but permission
 * doesn't, so each device has to be checked separately.
 */
import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../context/AppContext'
import { getPermission, hasExactAlarms, isNative, requestPermission } from '../lib/notifications'

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)

const PROBLEMS = {
  unsupported: isIOS
    ? 'On iPhone, first add this app to your Home Screen, then open it from there.'
    : 'This browser does not support notifications.',
  denied: isNative
    ? 'Notifications are blocked. Allow them in phone Settings → Apps → LNbook.'
    : "Notifications are blocked. Allow them in your browser's settings for this site.",
  default: 'Permission was not given, so notifications are still off.',
}

export function useNotificationSetup(addToast) {
  const { dispatch } = useApp()
  const [permission, setPermission] = useState(null) // null until checked
  const [exact, setExact] = useState(true)

  const refresh = useCallback(async () => {
    try {
      setPermission(await getPermission())
      setExact(await hasExactAlarms())
    } catch (err) {
      console.warn('[Notifications] Status check failed:', err)
    }
  }, [])

  // Re-check on return: the user may have just changed it in system settings
  useEffect(() => {
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [refresh])

  /** Ask for permission and switch on. `extra` = further settings to turn on. */
  const enable = useCallback(async (message, extra = {}) => {
    let result = 'unsupported'
    try { result = await requestPermission() } catch (err) { console.warn('[Notifications] Request failed:', err) }
    setPermission(result)
    if (result !== 'granted') {
      addToast(PROBLEMS[result], 'error')
      return false
    }
    dispatch({ type: 'UPDATE_SETTINGS', payload: { notificationsEnabled: true, ...extra } })
    addToast(message, 'success')
    return true
  }, [addToast, dispatch])

  return { permission, exact, enable, problem: PROBLEMS[permission] }
}
