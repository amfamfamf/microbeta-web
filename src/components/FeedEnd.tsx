import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { LoginLink } from './GoogleButton'
import { JoinWaitlistButton } from './WaitlistSheet'

/**
 * The small last item of the demo feed: one call to action (by sign-in state). Signed out: "Join waitlist" (opens
 * the email + phone sheet) with "Already invited? Log in" under it.
 */
export function FeedEnd({ clip }: { clip?: string | null }) {
  const { session, invite } = useAuth()
  return (
    <div className="banner info demo-banner">
      {!session ? (
        <>
          <p className="demo-cta">Want this for your climbs?</p>
          <div className="google-start">
            <JoinWaitlistButton source="feed_end" clip={clip} />
          </div>
          <LoginLink clip={clip ?? undefined} />
        </>
      ) : invite === 'invited' ? (
        <p className="demo-cta">
          Want this for your climbs? <Link to="/groups/new">Upload a video</Link>
        </p>
      ) : (
        <p>
          This Google account is not invited yet. <Link to="/waitlisted">Join the waitlist</Link>.
        </p>
      )}
    </div>
  )
}
