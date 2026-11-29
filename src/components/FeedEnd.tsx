import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { GoogleButton, LoginLink } from './GoogleButton'

/**
 * The small last item of the demo feed: one call to action (by sign-in state). Signed out: "Join waitlist" with
 * "Already invited? Log in" under it.
 */
export function FeedEnd({ clip }: { clip?: string | null }) {
  const { session, invite } = useAuth()
  return (
    <div className="banner info demo-banner">
      {!session ? (
        <>
          <p className="demo-cta">Want this for your climbs?</p>
          <GoogleButton intent="waitlist" clip={clip ?? undefined} />
          <LoginLink clip={clip ?? undefined} />
        </>
      ) : invite === 'invited' ? (
        <p className="demo-cta">
          Want this for your climbs? <Link to="/upload">Upload a video</Link>
        </p>
      ) : (
        <p>
          <Link to="/waitlisted">Your waitlist status</Link>. We invite new climbers each week.
        </p>
      )}
    </div>
  )
}
