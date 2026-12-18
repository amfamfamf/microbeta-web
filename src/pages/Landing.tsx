import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { DemoFeed } from '../components/DemoFeed'
import { FeedEnd } from '../components/FeedEnd'
import { PlanCard } from '../components/PlanCard'
import { Spinner } from '../components/Layout'
import { useAuth } from '../lib/auth'
import { fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { PLAN_CARD_AFTER, PLAN_CARD_ID } from '../lib/feedSlots'
import { useDarkHome } from '../lib/homeTheme'
import { cameFromQr } from '../lib/qr'
import { trackOnce } from '../lib/track'

/**
 * Eyebrow, title and subhead: above the first clip of the feed (and alone when there is no demo list). "Free AI
 * Coach" is the small ice eyebrow above the big "Send your project" title.
 */
export function HomeHead() {
  return (
    <div className="feed-head">
      <p className="home-eyebrow">Free AI Coach</p>
      <h1 className="home-title">Send your project</h1>
      <p className="home-sub">
        Built with V13 coaches. Get feedback on your beta, body position, footwork, and coordination.
      </p>
    </div>
  )
}

/**
 * The homepage is the demo, already open, as a vertical feed: one clip per screen, the title and subhead above the
 * first one, and the training-plan card after the 4th clip. `?clip=` follows the item on screen (replace; the card is
 * `plan`) so it can be shared. Calls to action: "Log in" in the top bar (Layout; "Get the app" instead on mobile browsers, see DownloadButton) and "Continue with Google" on the
 * feed's last item and the plan card ("Join waitlist" / "Already invited? Log in" instead while `WAITLIST_ON` is true).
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
  // A scan of the desktop "Get the app" QR lands with ?src=qr: counted on the same row (clip 'src_qr').
  useEffect(() => trackOnce('landing_view', cameFromQr(window.location.search) ? 'src_qr' : null), [])
  // Google sign-in ("Log in") returns here. Invited: the app. Not invited (waitlist on only): /waitlisted.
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
      end={<FeedEnd />}
      // The training-plan card after the 4th clip (or before the end item); ?clip=plan opens on it.
      card={{ id: PLAN_CARD_ID, after: PLAN_CARD_AFTER, labelId: 'plan-card-h', render: (active) => <PlanCard active={active} /> }}
      swipeHint
      intro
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
