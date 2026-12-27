import { createContext, useContext, useState, useEffect } from 'react'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

const ThemeContext = createContext(null)

// Not the old 'theme' key: that one remembers the look from before the redesign
const STORAGE_KEY = 'theme-v2'
const LIGHT_THEMES = ['light', 'frost']

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem(STORAGE_KEY) || 'light')

  useEffect(() => {
    const root = document.documentElement
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = () => {
      const resolved = theme === 'system' ? (mediaQuery.matches ? 'dark' : 'light') : theme
      const isLight = LIGHT_THEMES.includes(resolved)

      root.setAttribute('data-theme', resolved)
      root.classList.toggle('dark', !isLight)

      // Browser bar and phone status bar follow the page, or their icons
      // disappear into it
      const pageColor = getComputedStyle(root).getPropertyValue('--bg-base').trim()
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pageColor)
      if (Capacitor.isNativePlatform()) {
        SystemBars.setStyle({ style: isLight ? SystemBarsStyle.Light : SystemBarsStyle.Dark })
          .catch(err => console.debug('Status bar style not applied:', err))
      }
    }

    applyTheme()
    localStorage.setItem(STORAGE_KEY, theme)

    mediaQuery.addEventListener('change', applyTheme)
    return () => mediaQuery.removeEventListener('change', applyTheme)
  }, [theme])

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}
