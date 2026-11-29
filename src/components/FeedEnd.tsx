import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { GoogleButton } from './GoogleButton'

/** The small last item of the demo feed: one call to action (by sign-in state), then "How it works". */
export function FeedEnd({ clip }: { clip?: string | null }) {
  const { session, invite } = useAuth()
  return (
    <>
      <div className="banner info demo-banner">
        {!session ? (
          <>
            <p className="demo-cta">Want this for your climbs?</p>
            <GoogleButton clip={clip ?? undefined} />
          </>
        ) : invite === 'invited' ? (
          <p className="demo-cta">
            Want this for your climbs? <Link to="/upload">Upload a video</Link>
          </p>
        ) : (
          <p>
            <Link to="/waitlisted">You’re on the list.</Link> We invite new climbers each week.
          </p>
        )}
      </div>
      <section className="card">
        <h2>How it works</h2>
        <ol className="steps">
          <li>Film your attempt from a steady spot.</li>
          <li>Upload the clip.</li>
          <li>Get one cue, marked on the video.</li>
        </ol>
      </section>
    </>
  )
}
