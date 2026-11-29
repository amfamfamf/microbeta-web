import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { setIntent, type SignInIntent } from '../lib/intent'
import { track } from '../lib/track'

/**
 * Starts Google sign-in with an intent that survives the redirect (`lib/intent`). After it, an invited account goes
 * to the app either way. Not invited: "Log in" shows "You're not on the list yet." (with a Join waitlist button);
 * "Join waitlist" joins right away. Both land on /waitlisted, which reads the intent. Counted on tap: "Log in" =
 * signin_click, "Join waitlist" = waitlist_click (with the demo clip id when there is one).
 */
function useStartSignIn(intent: SignInIntent, clip?: string) {
  const { signIn } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = async () => {
    track(intent === 'login' ? 'signin_click' : 'waitlist_click', clip)
    setIntent(intent)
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

interface Props {
  /** "login" = "Log in" (quiet `.btn.ghost`); "waitlist" = "Join waitlist" (the filled primary). */
  intent: SignInIntent
  /** On a demo clip page: the clip id, stored with the signin_click / waitlist_click count. */
  clip?: string
  /** Extra classes, e.g. 'small'. */
  className?: string
}

/** "Log in" or "Join waitlist" as a button. The label never changes while Google opens (no layout shift). */
export function GoogleButton({ intent, clip, className }: Props) {
  const { start, busy, error } = useStartSignIn(intent, clip)
  const primary = intent === 'waitlist'
  return (
    <div className="google-start">
      <button
        type="button"
        className={'btn' + (primary ? '' : ' ghost') + (className ? ` ${className}` : '')}
        disabled={busy || !isConfigured}
        aria-busy={busy || undefined}
        onClick={start}
      >
        {primary ? 'Join waitlist' : 'Log in'}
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
  const { start, busy, error } = useStartSignIn('login', clip)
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
