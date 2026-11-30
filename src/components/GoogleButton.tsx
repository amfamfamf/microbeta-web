import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { track } from '../lib/track'

/**
 * "Log in": Google sign-in, for invited climbers (counted on tap as signin_click, with the demo clip id when there is
 * one). After it, an invited account goes to the app; a not-invited one to /waitlisted ("You're not on the list
 * yet."). Joining the waitlist needs no sign-in: see `JoinWaitlistButton`.
 */
function useStartSignIn(clip?: string) {
  const { signIn } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = async () => {
    track('signin_click', clip)
    setBusy(true)
    setError(null)
    try {
      await signIn()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return { start, busy, error }
}

/** "Log in" as a quiet `.btn.ghost`. The label never changes while Google opens (no layout shift). */
export function GoogleButton({ clip, className }: { clip?: string; className?: string }) {
  const { start, busy, error } = useStartSignIn(clip)
  return (
    <div className="google-start">
      <button
        type="button"
        className={'btn ghost' + (className ? ` ${className}` : '')}
        disabled={busy || !isConfigured}
        aria-busy={busy || undefined}
        onClick={start}
      >
        Log in
      </button>
      {error && (
        <p className="err small" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** "Already invited? Log in" under a Join waitlist button (inline link style). */
export function LoginLink({ clip }: { clip?: string }) {
  const { start, busy, error } = useStartSignIn(clip)
  return (
    <p className="muted small login-link">
      Already invited?{' '}
      <button type="button" className="link-btn inline" disabled={busy || !isConfigured} onClick={start}>
        Log in
      </button>
      {error && (
        <span className="err" role="alert">
          {' '}
          {error}
        </span>
      )}
    </p>
  )
}
