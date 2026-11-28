import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../components/Layout'
import { ResultView } from '../components/ResultView'
import { WaitlistForm } from '../components/WaitlistForm'
import { DemoNotFound, fetchClip, fetchClipIndex, type DemoClip } from '../lib/demoClips'
import { track } from '../lib/track'
import type { FeaturesJson, ResultJson } from '../lib/types'

type Loaded = { id: string; result: ResultJson; features: FeaturesJson; videoUrl: string }

/** Public page for one real demo clip (`#/demo/:clip`), from public/demo/clips/. Read-only: no feedback, no share. */
export function DemoClipPage() {
  const { clip = '' } = useParams()
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<{ id: string; message: string; gone: boolean } | null>(null)
  const [list, setList] = useState<DemoClip[]>([])
  const [nonce, setNonce] = useState(0)
  // One demo_play count per clip view, not one per play/pause.
  const played = useRef<string | null>(null)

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
      .then((d) => !cancelled && setData({ id: clip, ...d }))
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
        <p className="demo-cta">Want this for your climbs? Join the waitlist.</p>
        <WaitlistForm source="demo" note={false} />
        <p className="small">
          Have an invite? <Link to="/login">Sign in</Link>
        </p>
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
          onPlay={() => {
            if (played.current === shown.id) return
            played.current = shown.id
            track('demo_play', { clip: shown.id })
          }}
        />
      ) : (
        <Spinner label="Loading demo…" />
      )}
    </div>
  )
}
