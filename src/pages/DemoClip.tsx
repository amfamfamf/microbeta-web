import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../components/Layout'
import { ResultView } from '../components/ResultView'
import { GoogleButton } from '../components/GoogleButton'
import { useAuth } from '../lib/auth'
import { DemoNotFound, fetchClip, fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { trackOnce } from '../lib/track'
import type { FeaturesJson, ResultJson } from '../lib/types'

type Loaded = { id: string; result: ResultJson; features: FeaturesJson; videoUrl: string }

/** Public page for one real demo clip (`#/demo/:clip`), from public/demo/clips/. Read-only: no feedback, no share. */
export function DemoClipPage() {
  const { clip = '' } = useParams()
  const { session, invite } = useAuth()
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<{ id: string; message: string; gone: boolean } | null>(null)
  const [list, setList] = useState<DemoClip[]>([])
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchClipIndex()
      .then((l) => !cancelled && setList(l))
      .catch(() => {}) // Prev/next only; the clip itself still loads.
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchClip(clip)
      .then((d) => {
        if (cancelled) return
        setData({ id: clip, ...d })
        trackOnce('demo_open', clip)
      })
      .catch((e: Error) => !cancelled && setError({ id: clip, message: e.message, gone: e instanceof DemoNotFound }))
    return () => {
      cancelled = true
    }
  }, [clip, nonce])

  const pos = list.findIndex((c) => c.id === clip)
  const prev = pos > 0 ? list[pos - 1] : null
  const next = pos >= 0 && pos < list.length - 1 ? list[pos + 1] : null
  const failed = error?.id === clip ? error : null
  const shown = data?.id === clip ? data : null

  return (
    <div className="stack">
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
        {(prev || next || pos >= 0) && (
          <nav className="demo-nav" aria-label="Demo clips">
            {prev ? <Link to={`/demo/${encodeURIComponent(prev.id)}`}>← Previous</Link> : <span />}
            {pos >= 0 && <span className="muted">{pos + 1} of {list.length}</span>}
            {next ? <Link to={`/demo/${encodeURIComponent(next.id)}`}>Next →</Link> : <span />}
          </nav>
        )}
      </div>
      {failed ? (
        <ErrorBox
          message={failed.message}
          onRetry={
            failed.gone
              ? undefined
              : () => {
                  setError(null)
                  setNonce((n) => n + 1)
                }
          }
        />
      ) : shown ? (
        // key: a new clip starts a fresh player (time, open cue, attempt).
        <ResultView
          key={shown.id}
          result={shown.result}
          features={shown.features}
          videoUrl={shown.videoUrl}
          preload="metadata"
          // One count per clip per visit, not one per play or pause.
          onPlay={() => trackOnce('demo_play', shown.id)}
        />
      ) : (
        <Spinner label="Loading demo…" />
      )}
    </div>
  )
}
