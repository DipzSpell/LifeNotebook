import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SpeedInsights } from '@vercel/speed-insights/react'
import './index.css'
import './lib/crash' // first, so that it also hears what goes wrong below
import './lib/phone' // the phone's back button must work on every page
import App from './App.jsx'

// After an update, a page that was still open asks for files that are gone
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('reloaded-for-update'))
  if (!navigator.onLine || Date.now() - last < 60_000) return
  sessionStorage.setItem('reloaded-for-update', String(Date.now()))
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <SpeedInsights />
  </StrictMode>,
)
