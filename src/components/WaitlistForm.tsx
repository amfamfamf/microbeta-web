import { useEffect, useId, useState, type FormEvent } from 'react'
import { isConfigured } from '../lib/env'
import { supabase } from '../lib/supabase'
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
}

/** Email + Join (the page's one filled button). Writes to the `waitlist` table; a repeat email counts as joined. */
export function WaitlistForm({ clip, note = true }: Props) {
  const id = useId()
  const [joined, markJoined] = useJoined()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle')
  const [msg, setMsg] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const clean = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setState('error')
      setMsg('That email does not look right. Check it and try again.')
      return
    }
    if (!supabase) {
      setState('error')
      setMsg('The waitlist is not connected yet. Try again later.')
      return
    }
    setState('sending')
    track('join_submit', clip)
    const { error } = await supabase.from('waitlist').insert({ email: clean })
    // 23505 = unique violation: the email is already on the list. That is a success for the user.
    if (!error || error.code === '23505') {
      setState('idle')
      track('join_ok', clip)
      markJoined()
    } else {
      setState('error')
      setMsg('We could not add you. Check your connection, then tap “Join” again.')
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
    <div className="waitlist-form">
      <form className="form-row" onSubmit={submit} noValidate>
        <label className="sr-only" htmlFor={`${id}-email`}>Email</label>
        <input
          id={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button className="btn" type="submit" disabled={state === 'sending' || !isConfigured}>
          {state === 'sending' ? 'Joining…' : 'Join'}
        </button>
      </form>
      {state === 'error' && <p className="err small" role="alert">{msg}</p>}
      {note && <p className="muted small">Invite only for now. Join and we’ll email you when there’s a spot.</p>}
      {!isConfigured && <p className="muted small">Waitlist is offline in this build.</p>}
    </div>
  )
}
