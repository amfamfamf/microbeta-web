import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ErrorBox, NotConfigured, Spinner } from '../components/Layout'
import { LazyClimb } from '../components/sensei/lazy'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { track } from '../lib/track'

/**
 * "Log in" (also where protected pages send a signed-out visitor): Google sign-in only, "Continue with Google". Every account gets in.
 */
export function Login() {
  const { ready, session, signIn } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!isConfigured) return <NotConfigured />
  if (!ready) return <Spinner />
  if (session) return <Navigate to="/jobs" replace />

  return (
    <div className="stack narrow">
      <LazyClimb className="ss-hero" />
      <h1>Log in</h1>
      <p className="muted">Use your Google account.</p>
      <button
        type="button"
        className="btn google"
        disabled={busy}
        onClick={async () => {
          track('signin_click')
          setBusy(true)
          setError(null)
          try {
            await signIn()
          } catch (e) {
            setError((e as Error).message)
            setBusy(false)
          }
        }}
      >
        <span className="g" aria-hidden>G</span> {busy ? 'Opening Google…' : 'Continue with Google'}
      </button>
      {error && <ErrorBox message={error} />}
    </div>
  )
}
