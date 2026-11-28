import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { DemoPlayer } from '../components/DemoPlayer'
import { FloatBar } from '../components/FloatBar'
import { GoogleButton } from '../components/GoogleButton'
import { ShareLink } from '../components/ShareButton'
import { useAuth } from '../lib/auth'
import { fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { siteRoot } from '../lib/env'

/** Deep link to one demo clip (`#/demo/:clip`): the same player as the homepage, with floating back and share. */
export function DemoClipPage() {
  const { clip = '' } = useParams()
  const nav = useNavigate()
  const { search } = useLocation()
  const { session, invite } = useAuth()
  const [list, setList] = useState<DemoClip[]>([])

  useEffect(() => {
    let cancelled = false
    fetchClipIndex()
      .then((l) => !cancelled && setList(l))
      .catch(() => {}) // Arrows only; the clip itself still loads.
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="stack">
      <FloatBar back={{ to: '/', label: 'Home' }}>
        <ShareLink
          getLink={async () => `${siteRoot()}#/demo/${encodeURIComponent(clip)}`}
          title="Micro-Beta: see why a climber fell"
        />
      </FloatBar>
      <DemoPlayer
        list={list}
        id={clip}
        onGo={(next) => nav(`/demo/${encodeURIComponent(next)}${search}`, { replace: true })}
        afterCues={
          <div className="banner info demo-banner">
            {!session ? (
              <>
                <p className="demo-cta">Want this for your climbs?</p>
                <GoogleButton clip={clip} />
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
        }
      />
    </div>
  )
}
