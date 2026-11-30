import { useEffect, useRef, useState } from 'react'
import { isConfigured } from '../lib/env'
import { toE164 } from '../lib/phone'
import { track } from '../lib/track'
import { emailOk, joinWaitlist, JoinError, phoneOk, type WaitlistSource } from '../lib/waitlist'
import { Sheet } from './Sheet'

const EMAIL_ERR = 'Enter an email like name@example.com.'
const PHONE_ERR = 'Enter a phone number: 10 digits, or + and the country code.'
const NETWORK_ERR = 'We could not reach the waitlist just now. Check your connection, then try again.'
const RATE_ERR = 'Too many signups right now. Try again in a minute.'

/**
 * "Join waitlist" as a button that opens the waitlist sheet (no sign-in). Counted on tap as waitlist_click (with the
 * demo clip id when there is one). Used in the top bar (`homepage`), the feed's end item (`feed_end`) and the
 * not-invited screen after "Log in" (`not_invited`).
 */
export function JoinWaitlistButton({
  source,
  clip,
  className,
  email,
}: {
  source: WaitlistSource
  clip?: string | null
  className?: string
  /** Prefill (the signed-in Google email on the not-invited screen). */
  email?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className={'btn' + (className ? ` ${className}` : '')}
        disabled={!isConfigured}
        aria-haspopup="dialog"
        onClick={() => {
          track('waitlist_click', clip)
          setOpen(true)
        }}
      >
        Join waitlist
      </button>
      {open && <WaitlistSheet source={source} initialEmail={email} onClose={() => setOpen(false)} />}
    </>
  )
}

/**
 * Bottom sheet with Email and Phone, both required, checked in the browser (same rules as the server) and again by
 * `join_waitlist`; a server field error shows under its field. Success replaces the form. While a phone keyboard is
 * open, the panel sits above it (visualViewport), so Join waitlist stays visible.
 */
function WaitlistSheet({
  source,
  initialEmail = '',
  onClose,
}: {
  source: WaitlistSource
  initialEmail?: string
  onClose: () => void
}) {
  const [email, setEmail] = useState(initialEmail)
  const [phone, setPhone] = useState('')
  const [errs, setErrs] = useState<{ email?: string; phone?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<'joined' | 'already' | null>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const kb = useKeyboardInset()

  const submit = async () => {
    const next: typeof errs = {}
    if (!emailOk(email)) next.email = EMAIL_ERR
    if (!phoneOk(phone)) next.phone = PHONE_ERR
    setErrs(next)
    if (next.email) return emailRef.current?.focus()
    if (next.phone) return phoneRef.current?.focus()
    setBusy(true)
    try {
      const r = await joinWaitlist(email.trim(), toE164(phone) ?? phone, source)
      setDone(r.status)
    } catch (e) {
      const kind = e instanceof JoinError ? e.kind : 'network'
      if (kind === 'invalid_email') {
        setErrs({ email: EMAIL_ERR })
        emailRef.current?.focus()
      } else if (kind === 'invalid_phone') {
        setErrs({ phone: PHONE_ERR })
        phoneRef.current?.focus()
      } else setErrs({ form: kind === 'rate_limited' ? RATE_ERR : NETWORK_ERR })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="Join the waitlist" onClose={onClose} className={'waitlist-sheet' + (kb > 0 ? ' kb' : '')} style={{ '--kb-inset': `${kb}px` }}>
      {done ? (
        <div className="waitlist-done" role="status">
          <p className="sheet-done">{done === 'already' ? 'You’re already on the list.' : 'You’re on the list.'}</p>
          <p className="muted">
            {done === 'already' ? 'We’ll text you when your invite is ready.' : 'We’ll text or email you when you’re invited.'}
          </p>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form
          className="waitlist-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy) void submit()
          }}
        >
          <p className="muted small sheet-lead">microbeta is invite-only for now. We invite new climbers each week.</p>
          <div className="field">
            <label className="field-label" htmlFor="wl-email">
              Email
            </label>
            <input
              ref={emailRef}
              id="wl-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={errs.email ? true : undefined}
              aria-describedby={errs.email ? 'wl-email-err' : undefined}
            />
            {errs.email && (
              <p id="wl-email-err" className="err small field-err">
                {errs.email}
              </p>
            )}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="wl-phone">
              Phone
            </label>
            <input
              ref={phoneRef}
              id="wl-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={errs.phone ? true : undefined}
              aria-describedby={'wl-phone-help' + (errs.phone ? ' wl-phone-err' : '')}
            />
            {errs.phone && (
              <p id="wl-phone-err" className="err small field-err">
                {errs.phone}
              </p>
            )}
            <p id="wl-phone-help" className="muted small field-help">
              We’ll text you once when your invite is ready. Msg &amp; data rates may apply. Reply STOP to opt out.
            </p>
          </div>
          {errs.form && (
            <p className="err small" role="alert">
              {errs.form}
            </p>
          )}
          <button type="submit" className="btn waitlist-submit" aria-busy={busy || undefined} aria-disabled={busy || undefined}>
            {busy ? 'Joining…' : 'Join waitlist'}
          </button>
        </form>
      )}
    </Sheet>
  )
}

/** Height of the on-screen keyboard over the layout viewport (0 when closed or unknown). */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return inset
}
