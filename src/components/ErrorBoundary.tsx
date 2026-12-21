import { Component, type ReactNode } from 'react'
import { reportError } from '../lib/analytics'
import { LazyFallButton } from './sensei/lazy'

/** A render error anywhere in the routes: the sensei fall, "Something went wrong", and Reload. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    reportError(error, { kind: 'react' })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="fill-center">
      <div className="card center-text empty-card" role="alert">
        <LazyFallButton className="ss-page" />
        <h2>Something went wrong</h2>
        <p className="muted">Reload the page to try again.</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
      </div>
    )
  }
}
