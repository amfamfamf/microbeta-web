import { useEffect, useState, type ReactNode } from 'react'
import { DemoNotFound, fetchClip, type DemoClip } from '../lib/demoClips'
import { trackOnce } from '../lib/track'
import type { FeaturesJson, ResultJson } from '../lib/types'
import { ErrorBox, Spinner } from './Layout'
import { ResultView } from './ResultView'

type Loaded = { id: string; result: ResultJson; features: FeaturesJson; videoUrl: string }

interface Props {
  /** All demo clips, in order (index.json). May be empty while loading or when the list failed. */
  list: DemoClip[]
  /** The clip to show. */
  id: string
  /** Go to another clip (arrows and swipes wrap around the list). */
  onGo: (id: string) => void
  /** Homepage: compact result view, video capped to half the screen height. */
  home?: boolean
  /** Next to the "3 of 11" line (homepage share button). */
  navExtra?: ReactNode
  /** Under the cue cards. */
  afterCues?: ReactNode
}

/** One demo clip in the full result view, with clip arrows, swipe and a "3 of 11" line. Read-only. */
export function DemoPlayer({ list, id, onGo, home, navExtra, afterCues }: Props) {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<{ id: string; message: string; gone: boolean } | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchClip(id)
      .then((d) => {
        if (cancelled) return
        setData({ id, ...d })
        trackOnce('demo_open', id)
      })
      .catch((e: Error) => !cancelled && setError({ id, message: e.message, gone: e instanceof DemoNotFound }))
    return () => {
      cancelled = true
    }
  }, [id, nonce])

  const n = list.length
  const pos = list.findIndex((c) => c.id === id)
  const step = (d: number) => {
    if (n === 0) return
    const from = pos === -1 ? 0 : pos
    onGo(list[(from + d + n) % n].id)
  }
  const videoNav =
    n > 1
      ? { label: pos >= 0 ? `${pos + 1} of ${n}` : `${n} clips`, onPrev: () => step(-1), onNext: () => step(1), extra: navExtra }
      : undefined

  const failed = error?.id === id ? error : null
  const shown = data?.id === id ? data : null
  if (failed)
    return (
      <ErrorBox
        message={failed.message}
        onRetry={
          failed.gone
            ? undefined
            : () => {
                setError(null)
                setNonce((k) => k + 1)
              }
        }
      />
    )
  if (!shown) return <Spinner label="Loading demo…" />
  return (
    // key: a new clip starts a fresh player (time, open cue, attempt).
    <ResultView
      key={shown.id}
      result={shown.result}
      features={shown.features}
      videoUrl={shown.videoUrl}
      preload="metadata"
      onPlay={() => trackOnce('demo_play', shown.id)}
      stageVh={home ? 0.5 : undefined}
      compact={home}
      videoNav={videoNav}
      afterCues={afterCues}
    />
  )
}
