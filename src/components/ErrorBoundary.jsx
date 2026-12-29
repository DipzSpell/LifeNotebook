/** Shown instead of a blank page when a page crashes. */
import { Component } from 'react'
import { reportError } from '../lib/crash'
import { SUPPORT_EMAIL } from '../lib/support'

export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('[LNbook] A page crashed:', error, info.componentStack)
    reportError(error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="flex flex-col items-center justify-center text-center gap-3 min-h-[60vh] px-6" style={{ color: 'var(--text-primary)' }}>
        <h1 className="page-title">Something went wrong</h1>
        <p className="text-[15px] max-w-sm" style={{ color: 'var(--text-secondary)' }}>
          This page stopped working. What you saved is still there. We get a report of the error, without your data. If it keeps happening, write to {SUPPORT_EMAIL}.
        </p>
        <div className="flex gap-3 mt-2">
          <button onClick={() => { window.location.hash = '#/'; window.location.reload() }} className="glass-btn px-5 text-sm font-semibold">Go to Today</button>
          <button onClick={() => window.location.reload()} className="glass-btn glass-btn-accent px-5 text-sm font-bold">Try again</button>
        </div>
      </div>
    )
  }
}
