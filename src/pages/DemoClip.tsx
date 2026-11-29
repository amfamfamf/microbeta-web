import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { DemoFeed } from '../components/DemoFeed'
import { FeedEnd } from '../components/FeedEnd'
import { ErrorBox, Spinner } from '../components/Layout'
import { ShareLink } from '../components/ShareButton'
import { fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { siteRoot } from '../lib/env'
import { HomeHead } from './Landing'

/**
 * Deep link to one demo clip (`#/demo/:clip`): the same feed as the homepage, opened on that clip, with floating
 * ← Home and Share. The route follows the clip on screen (replace).
 */
export function DemoClipPage() {
  const { clip = '' } = useParams()
  const nav = useNavigate()
  const { search } = useLocation()
  const [list, setList] = useState<DemoClip[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchClipIndex()
      .then((l) => !cancelled && setList(l))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [])

  const home = (
    <Link to="/" className="btn ghost small">
      ← Home
    </Link>
  )
  if (error)
    return (
      <div className="stack page-pad">
        {home}
        <ErrorBox message={error} />
      </div>
    )
  if (!list) return <Spinner label="Loading demo…" />
  if (!list.some((c) => c.id === clip))
    return (
      <div className="stack page-pad">
        {home}
        <ErrorBox message="This demo clip does not exist." />
        <Link to="/">See the demo clips</Link>
      </div>
    )
  return (
    <DemoFeed
        list={list}
        startId={clip}
        header={<HomeHead />}
        back={{ to: '/', label: 'Home' }}
        actions={(id) => (
          <ShareLink
            className="vc-icon"
            getLink={async () => `${siteRoot()}#/demo/${encodeURIComponent(id)}`}
            title="microbeta: see why a climber fell"
          />
        )}
        onActive={(id) => id !== clip && nav(`/demo/${encodeURIComponent(id)}${search}`, { replace: true })}
        end={<FeedEnd clip={clip} />}
      />
  )
}
