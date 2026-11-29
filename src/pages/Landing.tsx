import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { DemoFeed } from '../components/DemoFeed'
import { FeedEnd } from '../components/FeedEnd'
import { GoogleButton } from '../components/GoogleButton'
import { Spinner } from '../components/Layout'
import { ShareLink } from '../components/ShareButton'
import { useAuth } from '../lib/auth'
import { fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { siteRoot } from '../lib/env'
import { trackOnce } from '../lib/track'

/** Title and subhead: above the first clip of the feed (and alone when there is no demo list). */
export function HomeHead() {
  return (
    <div className="feed-head">
      <h1 className="home-title">Fell off? See why.</h1>
      <p className="home-sub">Film your fall. microbeta tracks your body and gives you one clear cue to try next go.</p>
    </div>
  )
}

/**
 * The homepage is the demo, already open, as a vertical feed: one clip per screen, the title and subhead above the
 * first one. `?clip=` follows the clip on screen (replace) so it can be shared. The only call to action is
 * "Get started with Google" in the top bar (Layout) and on the feed's last item.
 */
export function Landing() {
  const { session, invite } = useAuth()
  const clips = useDemoClips()
  const [params, setParams] = useSearchParams()
  useEffect(() => trackOnce('landing_view'), [])
  // Google sign-in returns here. Invited: the app. Not invited: /waitlisted joins the list.
  if (session && invite === 'invited') return <Navigate to="/jobs" replace />
  if (session && invite === 'not_invited') return <Navigate to="/waitlisted" replace />

  if (clips === null) return <Spinner label="Loading demo…" />
  if (clips.length === 0)
    return (
      <div className="stack home page-pad">
        <HomeHead />
        <GoogleButton />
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
          title="microbeta: see why a climber fell"
        />
      )}
      end={<FeedEnd />}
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
