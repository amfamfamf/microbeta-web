import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { GetAppCta } from '../components/DownloadButton'
import { HomeCarousel, type Slide } from '../components/HomeCarousel'
import { PhoneShot } from '../components/PhoneShot'
import { useAuth } from '../lib/auth'
import { ResultView } from '../components/ResultView'
import { clipBase, fetchClip, posterOf } from '../lib/demoClips'
import type { FeaturesJson, ResultJson } from '../lib/types'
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

/** Real screenshots of the app (public/landing, made by scripts/landing-shots.mjs from invented demo data), in a plain phone frame. The first loads at once, the rest lazily. */
const SHOT = (file: string, alt: string, first = false, height?: number, focus?: 'top' | 'center') => <PhoneShot src={`${import.meta.env.BASE_URL}landing/${file}.webp`} alt={alt} eager={first} height={height} focus={focus} />
const SLIDES: Slide[] = [
  {
    id: 'weakness',
    title: 'Find your weakness',
    sub: "Take strength tests and see what's holding you back from the next grade.",
    preview: SHOT('profile', 'The Profile screen: an estimated V5 boulder grade, finger strength marked as your limiter, and a bar for each strength area.', true, 1680),
  },
  {
    id: 'rehab',
    title: 'Rehab injuries faster',
    sub: 'See how you can keep climbing without making your injury worse.',
    preview: SHOT('recovery', 'The Recovery screen: injury tabs, the phases of a recovery plan, the daily recovery exercises and what to avoid.'),
  },
  {
    id: 'plan',
    title: 'Train with intention',
    sub: 'Get a professional training plan based on your injuries, weaknesses, and technique.',
    preview: SHOT('plan', "The Plan screen: a bar chart of nine training weeks with week 5 selected, and today's project session below it."),
  },
  {
    id: 'video',
    title: 'Technique analysis',
    sub: 'Get feedback on your beta, body position, footwork, and coordination.',
    preview: SHOT('video', 'A video analysis: a climber on a bouldering wall with a skeleton overlay and a tip about weighting the toe on the edge.', false, undefined, 'center'),
  },
]

/**
 * The signed-out homepage: one hero video, a swipeable carousel of app screenshots in phone frames, and a final "Get the app". Short on purpose. The old demo feed and plan card are no longer on `/`.
 */
export function Landing() {
  const [clip, setClip] = useState<{ result: ResultJson; features: FeaturesJson; videoUrl: string } | null>(null)
  // The hero is the real result player on a public, analysed demo clip (public/demo/clips/<id>/result.json + features.json: the tips and
  // the skeleton overlay). No login, no user data. While it loads, or if it fails, the plain video shows.
  useEffect(() => {
    let live = true
    fetchClip(HERO_CLIP).then((c) => live && setClip(c), () => undefined)
    return () => {
      live = false
    }
  }, [])
  const { session, signedOut, clearSignedOut } = useAuth()
  // Arrived here from "Sign out": done; a later guarded page asks to sign in again.
  useEffect(() => {
    if (signedOut && !session) clearSignedOut()
  }, [signedOut, session, clearSignedOut])
  // The signed-out homepage is always dark (Night ice).
  useDarkHome(!session)
  // A scan of the desktop "Get the app" QR lands with ?src=qr: counted on the same row (clip 'src_qr').
  useEffect(() => trackOnce('landing_view', cameFromQr(window.location.search) ? 'src_qr' : null), [])
  // Google sign-in ("Log in") returns here: signed in, go to the app.
  if (session) return <Navigate to="/jobs" replace />

  const base = clipBase(HERO_CLIP)
  return (
    <div className="home">
      <section className="home-hero">
        <HomeHead />
        {clip ? (
          <div className="home-clip">
            <ResultView result={clip.result} features={clip.features} videoUrl={clip.videoUrl} poster={posterOf(HERO_CLIP)} preload="metadata" compact fill topBar={false} />
          </div>
        ) : (
          <video className="home-video" src={`${base}video.mp4`} poster={`${base}poster.jpg`} controls playsInline preload="none" aria-label="Demo: the AI coach reviews a climb" />
        )}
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
