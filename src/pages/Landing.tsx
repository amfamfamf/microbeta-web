import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { WaitlistForm } from '../components/WaitlistForm'
import { track } from '../lib/track'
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
  useEffect(() => track('landing_view'), [])
  if (session && invite === 'invited') return <Navigate to="/jobs" replace />

  return (
    <div className="stack">
      <section className="hero-block">
        <h1>Fell off? Find out why.</h1>
        <p className="lead">
          Film your fall. Micro-Beta tracks your body and gives you one clear cue to try next go.
        </p>
        <WaitlistForm source="hero" />
        <p className="small hero-signin">
          Have an invite? <Link to="/login">Sign in</Link>
        </p>
      </section>

      {clips && clips.length > 0 && <DemoRow clips={clips} />}

      <section className="card">
        <h2>How it works</h2>
        <ol className="steps">
          <li>Film your attempt from a steady spot.</li>
          <li>Upload the clip.</li>
          <li>Get one cue, marked on the video.</li>
        </ol>
      </section>

      <section className="card" id="waitlist">
        <h2>Get an invite</h2>
        <WaitlistForm source="footer" />
      </section>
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
