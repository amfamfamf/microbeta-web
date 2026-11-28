import { useEffect, useId, useState, type FormEvent } from 'react'
import { isConfigured } from '../lib/env'
import { supabase } from '../lib/supabase'
import { toE164 } from '../lib/phone'
import { track } from '../lib/track'

/** Remembered per browser, so every form on the page (and a return visit) shows the confirmation. */
const JOINED_KEY = 'mb.waitlist'
const JOINED_EVENT = 'mb-waitlist-joined'

function readJoined(): boolean {
  try {
    return localStorage.getItem(JOINED_KEY) === '1'
  } catch {
    return false
  }
}

function useJoined(): [boolean, () => void] {
  const [joined, setJoined] = useState(readJoined)
  useEffect(() => {
    const on = () => setJoined(true)
    window.addEventListener(JOINED_EVENT, on)
    return () => window.removeEventListener(JOINED_EVENT, on)
  }, [])
  const mark = () => {
    try {
      localStorage.setItem(JOINED_KEY, '1')
    } catch {
      // Private mode or blocked storage: the confirmation lasts for this page only.
    }
    window.dispatchEvent(new Event(JOINED_EVENT))
  }
  return [joined, mark]
}

interface Props {
  /** On a demo clip page: the clip id, stored with the join counts. */
  clip?: string
  /** Show the "Invite only for now" note under the form. */
  note?: boolean
  /** Show the phone field only once the email is valid (tight spaces: the demo banner above the video). */
  phoneAfterEmail?: boolean
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Email + Join (the page's one filled button), then an optional phone. Writes `{ email, phone?, sms_consent_at? }` to
 * the `waitlist` table; a repeat email counts as joined. Typing a phone number is the SMS consent (see the helper text).
 */
export function WaitlistForm({ clip, note = true, phoneAfterEmail = false }: Props) {
  const id = useId()
  const [joined, markJoined] = useJoined()
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [state, setState] = useState<'idle' | 'sending'>('idle')
  // One message per field, so each sits next to what it is about.
  const [emailErr, setEmailErr] = useState('')
  const [phoneErr, setPhoneErr] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const clean = email.trim().toLowerCase()
    const emailOk = EMAIL_RE.test(clean)
    const tel = phone.trim() ? toE164(phone) : null
    const phoneOk = !phone.trim() || tel != null
    setEmailErr(emailOk ? '' : 'That email does not look right. Check it and try again.')
    setPhoneErr(phoneOk ? '' : 'That phone number does not look right. Use 10 digits, or start with + and the country code.')
    if (!emailOk || !phoneOk) return
    if (!supabase) {
      setEmailErr('The waitlist is not connected yet. Try again later.')
      return
    }
    setState('sending')
    track('join_submit', clip)
    const row: { email: string; phone?: string; sms_consent_at?: string } = { email: clean }
    if (tel) {
      row.phone = tel
      row.sms_consent_at = new Date().toISOString()
    }
    const { error } = await supabase.from('waitlist').insert(row)
    setState('idle')
    // 23505 = unique violation: the email is already on the list. That is a success for the user.
    if (!error || error.code === '23505') {
      track('join_ok', clip)
      markJoined()
    } else {
      setEmailErr('We could not add you. Check your connection, then tap “Join” again.')
    }
  }

  if (joined) {
    return (
      <p className="waitlist-done" role="status">
        <strong>You’re on the list.</strong> We invite new climbers each week.
      </p>
    )
  }

  return (
    <form className="waitlist-form" onSubmit={submit} noValidate>
      <div className="form-row">
        <label className="sr-only" htmlFor={`${id}-email`}>Email</label>
        <input
          id={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={emailErr ? true : undefined}
          aria-describedby={emailErr ? `${id}-email-err` : undefined}
          required
        />
        <button className="btn" type="submit" disabled={state === 'sending' || !isConfigured}>
          {state === 'sending' ? 'Joining…' : 'Join'}
        </button>
      </div>
      {emailErr && <p id={`${id}-email-err`} className="err small" role="alert">{emailErr}</p>}
      {note && <p className="muted small">Invite only for now. Join and we’ll email you when there’s a spot.</p>}
      {(!phoneAfterEmail || phone !== '' || EMAIL_RE.test(email.trim())) && (
        <div className="waitlist-phone">
          <label className="field-label small" htmlFor={`${id}-phone`}>Phone (optional)</label>
          <input
            id={`${id}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={phoneErr ? true : undefined}
            aria-describedby={`${id}-phone-help${phoneErr ? ` ${id}-phone-err` : ''}`}
          />
          {phoneErr && <p id={`${id}-phone-err`} className="err small" role="alert">{phoneErr}</p>}
          <p id={`${id}-phone-help`} className="muted small">
            We’ll text you once when your invite is ready. Msg &amp; data rates may apply. Reply STOP to opt out.
          </p>
        </div>
      )}
      {!isConfigured && <p className="muted small">Waitlist is offline in this build.</p>}
    </form>
  )
}
