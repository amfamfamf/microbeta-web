import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { GetAppCta } from '../components/DownloadButton'
import { HomeCarousel, type Slide } from '../components/HomeCarousel'
import { PlanPreview, RecoveryPreview, StrengthPreview } from '../components/HomePreviews'
import { useAuth } from '../lib/auth'
import { clipBase } from '../lib/demoClips'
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

/** The hero clip: an existing demo clip (public/demo/clips), muted, no autoplay. */
const HERO_CLIP = 'blue-v6-vertcity_1'

const SLIDES: Slide[] = [
  {
    id: 'weakness',
    title: 'Find your physical weakness',
    sub: 'Test your strength. See which area holds your grade back.',
    preview: <StrengthPreview />,
  },
  {
    id: 'recovery',
    title: 'Recover faster with a recovery plan',
    sub: 'Hurt a finger or a shoulder? Get a phase-by-phase plan to climb again.',
    preview: <RecoveryPreview />,
  },
  {
    id: 'plan',
    title: 'A personalized plan to break through your grade',
    sub: 'Nine weeks built around your injuries, strength and technique.',
    preview: <PlanPreview />,
  },
]

/**
 * The signed-out homepage (2026-12-18): one hero video, a swipeable carousel of three value props with sample
 * screens, and a final "Get the app". Short on purpose. The old demo feed and plan card are no longer on `/`.
 */
export function Landing() {
  const { session, invite, signedOut, clearSignedOut } = useAuth()
  // Arrived here from "Sign out": done; a later guarded page asks to sign in again.
  useEffect(() => {
    if (signedOut && !session) clearSignedOut()
  }, [signedOut, session, clearSignedOut])
  // The signed-out homepage is always dark (Night ice).
  useDarkHome(!session)
  // A scan of the desktop "Get the app" QR lands with ?src=qr: counted on the same row (clip 'src_qr').
  useEffect(() => trackOnce('landing_view', cameFromQr(window.location.search) ? 'src_qr' : null), [])
  // Google sign-in ("Log in") returns here. Invited: the app. Not invited (waitlist on only): /waitlisted.
  if (session && invite === 'invited') return <Navigate to="/jobs" replace />
  if (session && invite === 'not_invited') return <Navigate to="/waitlisted" replace />

  const base = clipBase(HERO_CLIP)
  return (
    <div className="home">
      <section className="home-hero">
        <HomeHead />
        <video className="home-video" src={`${base}video.mp4`} poster={`${base}poster.jpg`} controls playsInline preload="none" aria-label="Demo: the AI coach reviews a climb" />
      </section>
      <div className="home-snap">
        <HomeCarousel slides={SLIDES} label="What Sendsei does" />
      </div>
      <section className="home-final">
        <h2 className="home-final-title">Climb your next grade</h2>
        <GetAppCta />
      </section>
    </div>
  )
}
