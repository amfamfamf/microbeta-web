import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useFeedNav } from '../lib/feedNav'
import { fetchClip, posterUrl, thumbUrl, DemoNotFound, type DemoClip } from '../lib/demoClips'
import { trackOnce } from '../lib/track'
import type { FeaturesJson, ResultJson } from '../lib/types'
import { ErrorBox, Spinner } from './Layout'
import { ResultView } from './ResultView'
import { useSwipeHint } from '../lib/swipeHint'
import { SwipeHint } from './SwipeHint'
import { HomeIntro } from './HomeIntro'
import { takeIntro } from '../lib/homeIntro'
import { reducedMotion } from './sensei/runtime'

type Loaded = { result: ResultJson; features: FeaturesJson; videoUrl: string }
type Entry = { state: 'ok'; data: Loaded } | { state: 'error'; message: string; gone: boolean }

interface Props {
  /** All demo clips, in feed order (index.json). */
  list: DemoClip[]
  /** The clip to open on (read on mount only). */
  startId: string | null
  /** Called when another clip becomes the current one. */
  onActive: (id: string) => void
  /** Above the frame, on every clip (homepage title and subhead). It never moves. */
  header?: ReactNode
  /** Left end of each clip's control row (← Home on the demo deep link). */
  back?: { to: string; label: string }
  /** The last slot after the last clip (Want this for your climbs? Join waitlist; Already invited? Log in). */
  end?: ReactNode
  /** Homepage only: on the first visit, the swipe-up hint over the current clip until the first interaction. */
  swipeHint?: boolean
  /** Homepage only: the sensei intro over the frame first (once per session; the clips load underneath). */
  intro?: boolean
}

/**
 * The demo clips as a TikTok-style feed. The page never scrolls: the app bar and `header` stay put, and the clips sit
 * in a fixed frame (the rest of the screen, svh). A vertical drag moves the current clip with the finger; on release
 * it slides out and the next (or previous) one slides in (transform, 280 ms), one clip per gesture, by distance or
 * speed. Wheel (one clip per gesture) and ↑/↓, PageUp/PageDown do the same. No wrap; after the last clip, the `end`
 * slot. Sideways drags belong to the clip (next/previous tip). Only the current clip plays and draws its overlay;
 * its neighbors mount their video with preload="metadata"; other clips are not rendered.
 */
export function DemoFeed({ list, startId, onActive, header, back, end, swipeHint, intro = false }: Props) {
  // Decided once on mount: first visit this session, no reduced motion, not a ?clip= deep link.
  const [showIntro, setShowIntro] = useState(() => intro && takeIntro(sessionStore(), reducedMotion(), !!startId))
  const frameRef = useRef<HTMLDivElement>(null)
  const n = list.length
  const slots = n + (end ? 1 : 0)
  const { active, goTo, dragging, slotStyle, handlers } = useFeedNav(
    slots,
    Math.max(0, list.findIndex((c) => c.id === startId)),
    frameRef,
  )
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const hint = useSwipeHint(!!swipeHint && n > 1)

  // Load the current clip and its neighbors (data only; the neighbors' videos load their metadata).
  const requested = useRef(new Set<string>())
  const fetchOne = useCallback((id: string) => {
    fetchClip(id)
      .then((data) => setEntries((x) => ({ ...x, [id]: { state: 'ok', data } })))
      .catch((err: Error) =>
        setEntries((x) => ({ ...x, [id]: { state: 'error', message: err.message, gone: err instanceof DemoNotFound } })),
      )
  }, [])
  useEffect(() => {
    for (const i of [active, active + 1, active - 1]) {
      const id = list[i]?.id
      if (id && !requested.current.has(id)) {
        requested.current.add(id)
        fetchOne(id)
      }
    }
  }, [active, list, fetchOne])
  const retry = (id: string) => {
    setEntries((x) => {
      const rest = { ...x }
      delete rest[id]
      return rest
    })
    fetchOne(id)
  }

  // The current clip changed: count it and tell the page (it updates the URL). The end slot is not a clip.
  const onActiveRef = useRef(onActive)
  useEffect(() => {
    onActiveRef.current = onActive
  })
  useEffect(() => {
    const id = list[active]?.id
    if (!id) return
    trackOnce('demo_open', id)
    onActiveRef.current(id)
  }, [active, list])

  const slot = (i: number, body: ReactNode, key: string, cls = 'feed-item') => (
    <section
      key={key}
      className={cls}
      data-index={i}
      aria-hidden={i === active ? undefined : true}
      inert={i !== active}
      style={slotStyle(i)}
    >
      {body}
    </section>
  )

  return (
    <div className="feed-shell">
      {header}
      <div
        className={'feed' + (dragging ? ' dragging' : '') }
        ref={frameRef}
        {...handlers}
      >
        {list.map((c, i) => {
          if (Math.abs(i - active) > 1) return null // not rendered: no <video>
          const entry = entries[c.id]
          return slot(
            i,
            <>
              {!entry ? (
                <FeedPlaceholder clip={c} />
              ) : entry.state === 'error' ? (
                <ErrorBox message={entry.message} onRetry={entry.gone ? undefined : () => retry(c.id)} />
              ) : (
                <ResultView
                  result={entry.data.result}
                  features={entry.data.features}
                  videoUrl={entry.data.videoUrl}
                  // iPhone Safari loads no frame with preload="metadata" and no poster, so the box stayed black
                  // under the overlay until Play (2026-12-01): the current clip loads data, and every clip has its
                  // first frame as the poster (public/demo/clips/<id>/poster.jpg).
                  poster={posterUrl(c)}
                  preload={i === active ? 'auto' : 'metadata'}
                  onPlay={() => trackOnce('demo_play', c.id)}
                  compact
                  fill
                  topBar={false}
                  active={i === active}
                  videoNav={{
                    label: `${i + 1} of ${n}`,
                    hint: i < n - 1 ? 'Swipe up for more' : undefined,
                    hintFine: i < n - 1 ? 'Scroll for more' : undefined,
                  }}
                  clipSteps={<ClipSteps first={i === 0} last={i === n - 1} onStep={(d) => goTo(i + d)} />}
                  back={back}
                  overlay={i === active && hint !== 'off' ? <SwipeHint fading={hint === 'fading'} /> : undefined}
                />
              )}
            </>,
            c.id,
          )
        })}
        {end && Math.abs(n - active) <= 1 && slot(n, end, 'end', 'feed-item feed-end')}
        {showIntro && <HomeIntro onDone={() => setShowIntro(false)} />}
      </div>
    </div>
  )
}

/** sessionStorage, or null when the browser blocks it. */
function sessionStore(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/** Not loaded yet: the thumbnail and a spinner, in the player's place. */
function FeedPlaceholder({ clip }: { clip: DemoClip }) {
  return (
    <div className="feed-placeholder" style={{ backgroundImage: `url("${thumbUrl(clip)}")` }}>
      <Spinner label="Loading clip…" />
    </div>
  )
}

/**
 * Mouse/trackpad screens only (CSS hides it on touch): ↑ previous and ↓ next clip, beside the video's right edge.
 * Disabled at the first and last clip (the end slot is still reached by wheel and keys).
 */
function ClipSteps({ first, last, onStep }: { first: boolean; last: boolean; onStep: (d: -1 | 1) => void }) {
  const chev = (d: string) => (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
  return (
    <div className="clip-steps" role="group" aria-label="Clips">
      <button type="button" className="clip-step" aria-label="Previous clip" title="Previous clip" disabled={first} onClick={() => onStep(-1)}>
        {chev('M6 15l6-6 6 6')}
      </button>
      <button type="button" className="clip-step" aria-label="Next clip" title="Next clip" disabled={last} onClick={() => onStep(1)}>
        {chev('M6 9l6 6 6-6')}
      </button>
    </div>
  )
}
