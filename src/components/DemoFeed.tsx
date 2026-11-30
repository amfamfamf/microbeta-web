import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { fetchClip, thumbUrl, DemoNotFound, type DemoClip } from '../lib/demoClips'
import { trackOnce } from '../lib/track'
import type { FeaturesJson, ResultJson } from '../lib/types'
import { ErrorBox, Spinner } from './Layout'
import { ResultView } from './ResultView'
import { useSwipeHint } from '../lib/swipeHint'
import { SwipeHint } from './SwipeHint'
import { useFullscreen } from '../lib/fullscreen'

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
  /** Right end of each clip's control row (Share). */
  actions?: (id: string) => ReactNode
  /** Left end of each clip's control row (← Home on the demo deep link). */
  back?: { to: string; label: string }
  /** The last slot after the last clip (Want this for your climbs? Join waitlist; Already invited? Log in). */
  end?: ReactNode
  /** Homepage only: on the first visit, the swipe-up hint over the current clip until the first interaction. */
  swipeHint?: boolean
}

/** One wheel or trackpad gesture moves one clip: after a move, wheel events are ignored until they pause this long. */
const WHEEL_QUIET_MS = 220
/** A wheel gesture needs at least this much travel to move. */
const WHEEL_MIN = 24
/** The first this-many px of a drag decide its direction (up/down = feed, sideways = tips, handled by the clip). */
const LOCK_PX = 10
/** A release moves on when the drag went this share of the frame, or was this fast (px/ms). */
const DIST_SHARE = 0.2
const FLICK_SPEED = 0.5
/** Past the first or last slot the drag only follows the finger this much (rubber band). */
const EDGE_DRAG = 0.3

/**
 * The demo clips as a TikTok-style feed. The page never scrolls: the app bar and `header` stay put, and the clips sit
 * in a fixed frame (the rest of the screen, svh). A vertical drag moves the current clip with the finger; on release
 * it slides out and the next (or previous) one slides in (transform, 280 ms), one clip per gesture, by distance or
 * speed. Wheel (one clip per gesture) and ↑/↓, PageUp/PageDown do the same. No wrap; after the last clip, the `end`
 * slot. Sideways drags belong to the clip (next/previous tip). Only the current clip plays and draws its overlay;
 * its neighbors mount their video with preload="metadata"; other clips are not rendered.
 */
export function DemoFeed({ list, startId, onActive, header, actions, back, end, swipeHint }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const n = list.length
  const slots = n + (end ? 1 : 0)
  const [active, setActive] = useState(() => Math.max(0, list.findIndex((c) => c.id === startId)))
  const [drag, setDrag] = useState<number | null>(null)
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const hint = useSwipeHint(!!swipeHint && n > 1)
  const activeRef = useRef(active)
  useEffect(() => {
    activeRef.current = active
  })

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
  // Full screen (button on each clip's bar): the frame, with the same swipes. Leaving the iPhone fallback goes back
  // one history entry, which can carry an older ?clip=, so the page is told the current clip again.
  const fs = useFullscreen(frameRef, () => {
    const id = list[activeRef.current]?.id
    if (id) onActiveRef.current(id)
  })
  useEffect(() => {
    const id = list[active]?.id
    if (!id) return
    trackOnce('demo_open', id)
    onActiveRef.current(id)
  }, [active, list])

  const goTo = useCallback(
    (i: number) => {
      const to = Math.max(0, Math.min(slots - 1, i))
      setActive(to)
    },
    [slots],
  )

  // Vertical drag on the frame. Sideways drags are left to the clip (tips); controls keep their own gestures.
  const g = useRef<{ id: number; y0: number; x0: number; lock: 'v' | 'h' | null; last: { y: number; t: number } } | null>(null)
  const onDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('.vc-bar, [role="slider"], .feed-end a, .feed-end button, .clip-steps'))
      return
    g.current = { id: e.pointerId, y0: e.clientY, x0: e.clientX, lock: null, last: { y: e.clientY, t: e.timeStamp } }
  }
  const onMove = (e: ReactPointerEvent) => {
    const s = g.current
    if (!s || s.id !== e.pointerId) return
    const dy = e.clientY - s.y0
    if (!s.lock) {
      if (Math.hypot(dy, e.clientX - s.x0) < LOCK_PX) return
      s.lock = Math.abs(dy) > Math.abs(e.clientX - s.x0) ? 'v' : 'h'
      // Vertical: the frame takes the pointer, so the tap under the finger (play, a button) does not fire.
      if (s.lock === 'v') {
        try {
          frameRef.current?.setPointerCapture(e.pointerId)
        } catch {
          // Synthetic or already released pointer: dragging still works without capture.
        }
      }
    }
    if (s.lock !== 'v') return
    s.last = { y: e.clientY, t: e.timeStamp }
    const a = activeRef.current
    const atEdge = (dy > 0 && a === 0) || (dy < 0 && a === slots - 1)
    setDrag(atEdge ? dy * EDGE_DRAG : dy)
  }
  const onUp = (e: ReactPointerEvent) => {
    const s = g.current
    g.current = null
    if (!s || s.id !== e.pointerId || s.lock !== 'v') return
    const h = frameRef.current?.clientHeight ?? 1
    const dy = e.clientY - s.y0
    const speed = (e.clientY - s.last.y) / Math.max(1, e.timeStamp - s.last.t)
    setDrag(null)
    const flick = Math.abs(speed) >= FLICK_SPEED ? Math.sign(speed) : 0
    const far = Math.abs(dy) >= h * DIST_SHARE ? Math.sign(dy) : 0
    const dir = flick || far
    if (dir) goTo(activeRef.current - dir) // drag up (negative) = next clip
  }
  const onCancel = () => {
    g.current = null
    setDrag(null)
  }

  // Wheel and trackpad: one clip per gesture.
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    let lockedUntilQuiet = false
    let quiet = 0
    let acc = 0
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return // pinch zoom
      e.preventDefault()
      window.clearTimeout(quiet)
      quiet = window.setTimeout(() => {
        lockedUntilQuiet = false
        acc = 0
      }, WHEEL_QUIET_MS)
      if (lockedUntilQuiet) return
      acc += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      if (Math.abs(acc) < WHEEL_MIN) return
      lockedUntilQuiet = true
      goTo(activeRef.current + (acc > 0 ? 1 : -1))
      acc = 0
    }
    frame.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      frame.removeEventListener('wheel', onWheel)
      window.clearTimeout(quiet)
    }
  }, [goTo])

  // Keys: ↑/↓ and PageUp/PageDown move one clip (not while typing, on the scrubber, or with a sheet open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const d = e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' ? -1 : 0
      if (!d) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable], [role="slider"], dialog') || document.querySelector('dialog[open]'))
        return
      e.preventDefault()
      goTo(activeRef.current + d)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo])

  const slot = (i: number, body: ReactNode, key: string, cls = 'feed-item') => (
    <section
      key={key}
      className={cls}
      data-index={i}
      aria-hidden={i === active ? undefined : true}
      inert={i !== active}
      style={{ transform: `translate3d(0, calc(${(i - active) * 100}% + ${drag ?? 0}px), 0)` }}
    >
      {body}
    </section>
  )

  return (
    <div className="feed-shell">
      {header}
      <div
        className={'feed' + (drag !== null ? ' dragging' : '') + (fs.on ? ' fs' : '')}
        ref={frameRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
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
                  preload="metadata"
                  onPlay={() => trackOnce('demo_play', c.id)}
                  compact
                  fill
                  active={i === active}
                  videoNav={{
                    label: `${i + 1} of ${n}`,
                    hint: i < n - 1 ? 'Swipe up for more' : undefined,
                    hintFine: i < n - 1 ? 'Scroll for more' : undefined,
                  }}
                  clipSteps={<ClipSteps first={i === 0} last={i === n - 1} onStep={(d) => goTo(i + d)} />}
                  back={back}
                  actions={actions?.(c.id)}
                  overlay={i === active && hint !== 'off' ? <SwipeHint fading={hint === 'fading'} /> : undefined}
                  fullscreen={fs}
                />
              )}
            </>,
            c.id,
          )
        })}
        {end && Math.abs(n - active) <= 1 && slot(n, end, 'end', 'feed-item feed-end')}
      </div>
    </div>
  )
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
