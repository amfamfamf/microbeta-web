import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ErrorBox, NotConfigured, Spinner } from '../components/Layout'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { toE164 } from '../lib/phone'
import { track } from '../lib/track'
import { joinWaitlist, myWaitlistPhone, setWaitlistPhone } from '../lib/waitlist'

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
      <h1>Sign in</h1>
      <p className="muted">Use your Google account. If you have an invite, use the account it was sent to.</p>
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

/** join_ok is counted once per user per browser (the user id stays in this browser; it is never sent to track). */
function joinCounted(userId: string): boolean {
  try {
    if (localStorage.getItem(`mb.join_ok:${userId}`) === '1') return true
    localStorage.setItem(`mb.join_ok:${userId}`, '1')
  } catch {
    // Blocked storage: count it (at worst once per visit).
  }
  return false
}

/**
 * Signed in, not invited. Joining happens here: one join_waitlist call per visit (the server ignores a repeat), then
 * "You're on the list." with an optional phone for one text when the invite is ready.
 */
export function Waitlisted() {
  const { session, invite, signOut } = useAuth()
  const userId = session?.user.id
  const [joinState, setJoinState] = useState<'joining' | 'joined' | 'error'>('joining')
  const [nonce, setNonce] = useState(0)
  const started = useRef<string | null>(null)

  useEffect(() => {
    if (!userId || invite !== 'not_invited') return
    const k = `${userId}:${nonce}`
    if (started.current === k) return // StrictMode runs effects twice in dev; call the RPC once.
    started.current = k
    joinWaitlist()
      .then(() => {
        setJoinState('joined')
        if (!joinCounted(userId)) track('join_ok')
      })
      .catch(() => setJoinState('error'))
  }, [userId, invite, nonce])

  if (!isConfigured) return <NotConfigured />
  if (!session) return <Navigate to="/" replace />
  if (invite === 'invited') return <Navigate to="/jobs" replace />
  if (invite !== 'not_invited') return <Spinner label="Checking your invite…" />

  const email = session.user.email
  return (
    <div className="stack narrow">
      {joinState === 'joining' && <Spinner label="Adding you to the list…" />}
      {joinState === 'error' && (
        <div className="banner info" role="status">
          <p>We could not add you to the list just now. Check your connection, then try again.</p>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setJoinState('joining')
              setNonce((n) => n + 1)
            }}
          >
            Try again
          </button>
        </div>
      )}
      {joinState === 'joined' && (
        <>
          <h1>You’re on the list.</h1>
          <p>
            We invite new climbers each week. We’ll email {email ? <strong>{email}</strong> : 'you'}.
          </p>
          <PhoneOptIn />
        </>
      )}
      <p className="muted small">
        Got an invite on a different Google account?{' '}
        <button type="button" className="link-btn inline" onClick={() => signOut()}>
          Sign out
        </button>
      </p>
    </div>
  )
}

/** Optional phone: one text when the invite is ready. Saved with set_waitlist_phone; null removes it. */
function PhoneOptIn() {
  const [saved, setSaved] = useState<string | null | undefined>(undefined) // undefined = loading
  const [loadErr, setLoadErr] = useState(false)
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    myWaitlistPhone()
      .then((p) => !cancelled && setSaved(p))
      .catch(() => !cancelled && setLoadErr(true))
    return () => {
      cancelled = true
    }
  }, [nonce])

  if (loadErr)
    return (
      <div className="banner info" role="status">
        <p>We could not load your text settings just now.</p>
        <button
          type="button"
          className="btn small ghost"
          onClick={() => {
            setLoadErr(false)
            setNonce((n) => n + 1)
          }}
        >
          Try again
        </button>
      </div>
    )
  if (saved === undefined) return null

  const save = async (value: string | null) => {
    setBusy(true)
    setErr('')
    try {
      await setWaitlistPhone(value)
      setSaved(value)
      setPhone('')
      if (value) track('phone_added')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (saved)
    return (
      <div className="card phone-card">
        <p className="ok" role="status">
          Phone added: {saved}
        </p>
        <button type="button" className="link-btn" disabled={busy} onClick={() => save(null)}>
          {busy ? 'Removing…' : 'Remove phone'}
        </button>
        {err && <p className="err small" role="alert">{err}</p>}
      </div>
    )

  return (
    <form
      className="card phone-card"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const tel = toE164(phone)
        if (!tel) {
          setErr('That phone number does not look right. Use 10 digits, or start with + and the country code.')
          return
        }
        void save(tel)
      }}
    >
      <label className="field-label" htmlFor="wl-phone">Get a text instead (optional)</label>
      <div className="form-row">
        <input
          id="wl-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={err ? true : undefined}
          aria-describedby={`wl-phone-help${err ? ' wl-phone-err' : ''}`}
        />
        <button className="btn" type="submit" disabled={busy || !phone.trim()}>
          {busy ? 'Saving…' : 'Add'}
        </button>
      </div>
      {err && <p id="wl-phone-err" className="err small" role="alert">{err}</p>}
      <p id="wl-phone-help" className="muted small">
        We’ll text you once when your invite is ready. Msg &amp; data rates may apply. Reply STOP to opt out.
      </p>
    </form>
  )
}
