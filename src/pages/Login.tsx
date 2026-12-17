import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ErrorBox, NotConfigured, Spinner } from '../components/Layout'
import { LazyClimb } from '../components/sensei/lazy'
import { JoinWaitlistButton } from '../components/WaitlistSheet'
import { WAITLIST_ON } from '../lib/flags'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { track } from '../lib/track'

/**
 * "Log in" (also where protected pages send a signed-out visitor): Google sign-in only, "Continue with Google". With
 * the waitlist off (`WAITLIST_ON`) every account gets in. With it on: invited accounts get in; others see /waitlisted.
 */
export function Login() {
  const { ready, session, invite, inviteError, recheckInvite, signIn } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!isConfigured) return <NotConfigured />
  if (!ready) return <Spinner />
  if (session) {
    if (invite === 'invited') return <Navigate to="/jobs" replace />
    if (invite === 'not_invited') return <Navigate to="/waitlisted" replace />
    if (invite === 'error') return <ErrorBox message={inviteError ?? 'Could not check your invite.'} onRetry={recheckInvite} />
    return <Spinner label="Checking your invite…" />
  }

  return (
    <div className="stack narrow">
      <LazyClimb className="ss-hero" />
      <h1>Log in</h1>
      <p className="muted">{WAITLIST_ON ? 'Use your Google account. If you have an invite, use the account it was sent to.' : 'Use your Google account.'}</p>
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

/**
 * Signed in with Google, not invited (after "Log in"). Joining needs no sign-in now: "Join waitlist" opens the same
 * email + phone sheet as the homepage (`not_invited`), with the Google email filled in.
 */
export function Waitlisted() {
  const { session, invite, signOut } = useAuth()
  if (!WAITLIST_ON) return <Navigate to={session ? '/jobs' : '/'} replace />
  if (!isConfigured) return <NotConfigured />
  if (!session) return <Navigate to="/" replace />
  if (invite === 'invited') return <Navigate to="/jobs" replace />
  if (invite !== 'not_invited') return <Spinner label="Checking your invite…" />

  return (
    <div className="stack narrow">
      <h1>You’re not on the list yet.</h1>
      <p>Sendsei is invite-only for now. Join the waitlist and we’ll text or email you when it’s your turn.</p>
      <div>
        <JoinWaitlistButton source="not_invited" email={session.user.email ?? undefined} />
      </div>
      <p className="muted small">
        Got an invite on a different Google account?{' '}
        <button type="button" className="link-btn inline" onClick={() => signOut()}>
          Sign out
        </button>
      </p>
    </div>
  )
}
