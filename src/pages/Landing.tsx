import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { DemoFeed } from '../components/DemoFeed'
import { FeedEnd } from '../components/FeedEnd'
import { Spinner } from '../components/Layout'
import { ShareLink } from '../components/ShareButton'
import { useAuth } from '../lib/auth'
import { fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { siteRoot } from '../lib/env'
import { useDarkHome } from '../lib/homeTheme'
import { trackOnce } from '../lib/track'

/**
 * Eyebrow, title and subhead: above the first clip of the feed (and alone when there is no demo list). "Free AI
 * coaching" is the small ice eyebrow above the big "Send your project" title.
 */
export function HomeHead() {
  return (
    <div className="feed-head">
      <p className="home-eyebrow">Free AI coaching</p>
      <h1 className="home-title">Send your project</h1>
      <p className="home-sub">
        Built with V13 coaches. Upload your attempt and get feedback on your beta, body position, footwork, and
        coordination timing.
      </p>
    </div>
  )
}

/**
 * The homepage is the demo, already open, as a vertical feed: one clip per screen, the title and subhead above the
 * first one. `?clip=` follows the clip on screen (replace) so it can be shared. Calls to action: "Log in" and
 * "Join waitlist" in the top bar (Layout); "Join waitlist" with "Already invited? Log in" on the feed's last item.
 */
export function Landing() {
  const { session, invite, signedOut, clearSignedOut } = useAuth()
  const clips = useDemoClips()
  // Arrived here from "Sign out": done; a later guarded page asks to sign in again.
  useEffect(() => {
    if (signedOut && !session) clearSignedOut()
  }, [signedOut, session, clearSignedOut])
  const [params, setParams] = useSearchParams()
  // The signed-out homepage is always dark (Night ice). An old ?hero= link param is ignored.
  useDarkHome(!session)
  useEffect(() => trackOnce('landing_view'), [])
  // Google sign-in ("Log in") returns here. Invited: the app. Not invited: /waitlisted ("You're not on the list yet.").
  if (session && invite === 'invited') return <Navigate to="/jobs" replace />
  if (session && invite === 'not_invited') return <Navigate to="/waitlisted" replace />

  if (clips === null) return <Spinner label="Loading demo…" />
  if (clips.length === 0)
    return (
      <div className="stack home page-pad">
        <HomeHead />
        <FeedEnd />
      </div>
    )
  return (
    <DemoFeed
      list={clips}
      startId={params.get('clip')}
      header={<HomeHead />}
      onActive={(id) => {
        // The first clip on a fresh visit keeps the plain URL; any other clip goes into ?clip= (replace).
        if (!params.get('clip') && id === clips[0].id) return
        setParams(
          (p) => {
            p.set('clip', id)
            return p
          },
          { replace: true },
        )
      }}
      actions={(id) => (
        <ShareLink
          className="vc-icon"
          getLink={async () => `${siteRoot()}#/?clip=${encodeURIComponent(id)}`}
          title="Sendsei: see why a climber fell"
        />
      )}
      end={<FeedEnd />}
      swipeHint
    />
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
