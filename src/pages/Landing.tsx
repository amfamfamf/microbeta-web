import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { DemoPlayer } from '../components/DemoPlayer'
import { GoogleButton } from '../components/GoogleButton'
import { ShareLink } from '../components/ShareButton'
import { useAuth } from '../lib/auth'
import { fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { siteRoot } from '../lib/env'
import { trackOnce } from '../lib/track'

/**
 * The homepage is the demo, already open: a one-line headline, then the first demo clip in the full result view
 * (video, cues, ghost). Arrows and swipes change the clip; `?clip=` keeps the shown clip in the URL so it can be shared.
 * The only call to action is "Get started with Google" in the top bar (Layout).
 */
export function Landing() {
  const { session, invite } = useAuth()
  const clips = useDemoClips()
  const [params, setParams] = useSearchParams()
  useEffect(() => trackOnce('landing_view'), [])
  // Google sign-in returns here. Invited: the app. Not invited: /waitlisted joins the list.
  if (session && invite === 'invited') return <Navigate to="/jobs" replace />
  if (session && invite === 'not_invited') return <Navigate to="/waitlisted" replace />

  const id = params.get('clip') ?? clips?.[0]?.id ?? null
  const about = (
    <section className="home-about">
      <p className="lead">Film your fall. Micro-Beta tracks your body and gives you one clear cue to try next go.</p>
    </section>
  )

  return (
    <div className="stack home">
      <h1 className="home-title">Fell off? See why.</h1>
      {clips === null ? null : id ? (
        <DemoPlayer
          list={clips}
          id={id}
          home
          onGo={(next) =>
            setParams(
              (p) => {
                p.set('clip', next)
                return p
              },
              { replace: true },
            )
          }
          navExtra={
            <ShareLink
              getLink={async () => `${siteRoot()}#/?clip=${encodeURIComponent(id)}`}
              title="Micro-Beta: see why a climber fell"
            />
          }
          afterCues={about}
        />
      ) : (
        <>
          {about}
          <GoogleButton />
        </>
      )}

      <section className="card">
        <h2>How it works</h2>
        <ol className="steps">
          <li>Film your attempt from a steady spot.</li>
          <li>Upload the clip.</li>
          <li>Get one cue, marked on the video.</li>
        </ol>
      </section>
    </div>
  )
}

/** The demo clip list: null while loading, [] when it is missing (then the homepage shows text only). */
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
