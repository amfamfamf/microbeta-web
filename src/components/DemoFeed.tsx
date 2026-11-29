import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fetchClip, thumbUrl, DemoNotFound, type DemoClip } from '../lib/demoClips'
import { trackOnce } from '../lib/track'
import type { FeaturesJson, ResultJson } from '../lib/types'
import { ErrorBox, Spinner } from './Layout'
import { ResultView } from './ResultView'

type Loaded = { result: ResultJson; features: FeaturesJson; videoUrl: string }
type Entry = { state: 'loading' } | { state: 'ok'; data: Loaded } | { state: 'error'; message: string; gone: boolean }

interface Props {
  /** All demo clips, in feed order (index.json). */
  list: DemoClip[]
  /** The clip to open on (scrolled to on mount only). */
  startId: string | null
  /** Called when another clip becomes the active one (≥ 60% visible). */
  onActive: (id: string) => void
  /** On the first item only, above its video (homepage title and subhead). */
  header?: ReactNode
  /** Under the "n of 11" line of each item (homepage Share). */
  navExtra?: (id: string) => ReactNode
  /** The small last item after the last clip (Get started with Google, How it works). */
  end?: ReactNode
  /** Room at the top of each item for the floating back/share bar (demo deep link). */
  float?: boolean
}

/** One wheel or trackpad gesture moves one clip: after a move, wheel events are ignored until they pause this long. */
const WHEEL_QUIET_MS = 220
/** A wheel gesture needs at least this much travel to move. */
const WHEEL_MIN = 24

/**
 * The demo clips as a vertical feed: one full-height item per clip (100svh minus the app bar), CSS scroll snap
 * (y mandatory, one clip per swipe), wheel and keys (↑/↓, PageUp/PageDown) move one clip, no wrap. Only the active
 * item (≥ 60% visible) plays and draws its overlay; its neighbors mount their video with preload="metadata"; items
 * further away show only the thumbnail (no <video>).
 */
export function DemoFeed({ list, startId, onActive, header, navExtra, end, float }: Props) {
  const feedRef = useRef<HTMLDivElement>(null)
  const startIndex = Math.max(0, list.findIndex((c) => c.id === startId))
  const [active, setActive] = useState(startIndex)
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const [scrolled, setScrolled] = useState(false)
  const activeRef = useRef(active)
  useEffect(() => {
    activeRef.current = active
  })

  // Load the active clip and its neighbors (data only; the neighbors' videos load their metadata).
  const requested = useRef(new Set<string>())
  const fetchOne = useCallback((id: string) => {
    fetchClip(id)
      .then((data) => setEntries((x) => ({ ...x, [id]: { state: 'ok', data } })))
      .catch((err: Error) =>
        setEntries((x) => ({ ...x, [id]: { state: 'error', message: err.message, gone: err instanceof DemoNotFound } })),
      )
  }, [])
  const load = useCallback(
    (id: string) => {
      if (requested.current.has(id)) return
      requested.current.add(id)
      fetchOne(id)
    },
    [fetchOne],
  )
  const retry = (id: string) => {
    setEntries((x) => ({ ...x, [id]: { state: 'loading' } }))
    fetchOne(id)
  }
  useEffect(() => {
    for (const i of [active, active + 1, active - 1]) if (list[i]) load(list[i].id)
  }, [active, list, load])

  // The active clip changed: count it and tell the page (it updates the URL).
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

  // Open on the start clip (once, before paint).
  useLayoutEffect(() => {
    const feed = feedRef.current
    const item = feed?.children[startIndex] as HTMLElement | undefined
    if (feed && item) feed.scrollTop = item.offsetTop
    // Mount only: later start ids come from this feed's own URL updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Active item = the one at least 60% visible.
  useEffect(() => {
    const feed = feedRef.current
    if (!feed) return
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          const i = Number((e.target as HTMLElement).dataset.index)
          if (e.isIntersecting && e.intersectionRatio >= 0.6 && !Number.isNaN(i)) setActive(i)
        }
      },
      { root: feed, threshold: [0.6] },
    )
    for (const el of feed.querySelectorAll('.feed-item[data-index]')) io.observe(el)
    return () => io.disconnect()
  }, [list.length])

  const goTo = useCallback((i: number) => {
    const feed = feedRef.current
    if (!feed) return
    const items = feed.children
    const to = Math.max(0, Math.min(items.length - 1, i))
    const el = items[to] as HTMLElement
    const top = to === items.length - 1 ? feed.scrollHeight - feed.clientHeight : el.offsetTop
    feed.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [])
  // The item the feed is on now (the end card counts as the last one).
  const current = () => {
    const feed = feedRef.current
    if (!feed) return activeRef.current
    if (feed.scrollTop >= feed.scrollHeight - feed.clientHeight - 2) return feed.children.length - 1
    return activeRef.current
  }

  // Wheel and trackpad: one clip per gesture (the snap alone lets a long trackpad fling skip clips).
  useEffect(() => {
    const feed = feedRef.current
    if (!feed) return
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
      goTo(current() + (acc > 0 ? 1 : -1))
      acc = 0
    }
    feed.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      feed.removeEventListener('wheel', onWheel)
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
      goTo(current() + d)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo])

  const n = list.length
  return (
    <div
      className={'feed' + (float ? ' float' : '')}
      ref={feedRef}
      onScroll={() => !scrolled && feedRef.current && feedRef.current.scrollTop > 8 && setScrolled(true)}
    >
      {list.map((c, i) => {
        const dist = Math.abs(i - active)
        const entry = entries[c.id]
        return (
          <section key={c.id} className="feed-item" data-index={i} aria-label={`Clip ${i + 1} of ${n}`}>
            {i === 0 && header}
            {dist > 1 || !entry || entry.state === 'loading' ? (
              <FeedPlaceholder clip={c} busy={dist <= 1} />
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
                feed
                active={i === active}
                videoNav={{ label: `${i + 1} of ${n}`, extra: navExtra?.(c.id) }}
              />
            )}
            {i === 0 && !scrolled && n > 1 && (
              <p className="feed-hint" aria-hidden>
                Swipe up for more
              </p>
            )}
          </section>
        )
      })}
      {end && <section className="feed-end">{end}</section>}
    </div>
  )
}

/** Far from the active item: the thumbnail only, no <video>. Same box as the player, so nothing shifts. */
function FeedPlaceholder({ clip, busy }: { clip: DemoClip; busy: boolean }) {
  return (
    <div className="feed-placeholder" style={{ backgroundImage: `url("${thumbUrl(clip)}")` }}>
      {busy && <Spinner label="Loading clip…" />}
    </div>
  )
}
