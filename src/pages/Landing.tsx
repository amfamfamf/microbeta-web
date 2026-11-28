import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { supabase } from '../lib/supabase'
import { fetchClipIndex, thumbUrl, type DemoClip } from '../lib/demoClips'
import { FALL_KIND } from '../lib/fall'
import { fmtLength } from '../lib/time'
import type { FallKind } from '../lib/types'

export function Landing() {
  const { session, invite } = useAuth()
  const { hash } = useLocation()
  const clips = useDemoClips()
  useEffect(() => {
    if (hash === '#waitlist') document.getElementById('waitlist')?.scrollIntoView()
  }, [hash])
  if (session && invite === 'invited') return <Navigate to="/jobs" replace />

  return (
    <div className="stack">
      <section className="hero-block">
        <h1>Fell off? Find out why.</h1>
        <p className="lead">
          Upload a phone video of your fall. Micro-Beta tracks your body and gives you one clear body-position cue to
          try next go.
        </p>
        <div className="row">
          <Link className="btn" to="/login">Sign in with Google</Link>
          {clips && clips.length > 0 && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => document.getElementById('try-demo')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              Try a demo
            </button>
          )}
        </div>
        <p className="muted small">Private test, invite only. Free.</p>
      </section>

      {clips && clips.length > 0 && <DemoRow clips={clips} />}

      <section className="card">
        <h2>How it works</h2>
        <ol className="steps">
          <li>Film your attempt from a steady spot. Keep filming for 2 seconds after you land.</li>
          <li>Upload the clip (up to 60 seconds).</li>
          <li>Get your top cue, with the moment marked on the video.</li>
        </ol>
      </section>

      <Waitlist />
    </div>
  )
}

/** The demo clip list, or null while loading or when it is missing (then the row is not shown). */
function useDemoClips(): DemoClip[] | null {
  const [clips, setClips] = useState<DemoClip[] | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchClipIndex()
      .then((l) => !cancelled && setClips(l))
      .catch(() => !cancelled && setClips([]))
    return () => {
      cancelled = true
    }
  }, [])
  return clips
}

/** "Try a demo": a swipeable row of real clips. Each card opens #/demo/:clip; no sign-in needed. */
function DemoRow({ clips }: { clips: DemoClip[] }) {
  return (
    <section id="try-demo" className="demo-section" aria-labelledby="try-demo-title">
      <h2 id="try-demo-title">Try a demo</h2>
      <p className="muted small">Real falls, analyzed. Tap one to see the cues on the video.</p>
      <ul className="demo-row">
        {clips.map((c) => {
          const kind = c.fall_kind && c.fall_kind in FALL_KIND ? FALL_KIND[c.fall_kind as FallKind] : null
          const title = c.top_cue_title ?? kind ?? 'Demo clip'
          return (
            <li key={c.id}>
              <Link className="demo-card" to={`/demo/${encodeURIComponent(c.id)}`} aria-label={`${title}, ${fmtLength(c.duration_s)}`}>
                <span className="demo-thumb">
                  <img
                    src={thumbUrl(c)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    // A missing thumb leaves the plain placeholder, not a broken-image icon.
                    onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
                  />
                  {c.duration_s > 0 && <span className="tile-dur">{fmtLength(c.duration_s)}</span>}
                </span>
                <span className="demo-title">{title}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Waitlist() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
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
    const { error } = await supabase.from('waitlist').insert({ email: clean })
    // 23505 = unique violation: the email is already on the list. That is a success for the user.
    if (!error || error.code === '23505') {
      setState('done')
      setMsg('You are on the waitlist. We will email you when a spot opens.')
    } else {
      setState('error')
      setMsg('We could not add you. Check your connection, then tap “Join” again.')
    }
  }

  return (
    <section className="card" id="waitlist">
      <h2>Join the waitlist</h2>
      <p className="muted">Not invited yet? Leave your email.</p>
      {state === 'done' ? (
        <p className="ok" role="status">{msg}</p>
      ) : (
        <form className="form-row" onSubmit={submit} noValidate>
          <label className="sr-only" htmlFor="wl-email">Email</label>
          <input
            id="wl-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button className="btn ghost" type="submit" disabled={state === 'sending' || !isConfigured}>
            {state === 'sending' ? 'Joining…' : 'Join'}
          </button>
        </form>
      )}
      {state === 'error' && <p className="err" role="alert">{msg}</p>}
      {!isConfigured && <p className="muted small">Waitlist is offline in this build.</p>}
    </section>
  )
}
