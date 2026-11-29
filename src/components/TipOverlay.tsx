import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { climberBox, placeTip, type Box, type Placement } from '../lib/tipPlacement'
import { fmtClock } from '../lib/time'
import type { Cue, FeaturesJson } from '../lib/types'

interface Props {
  boxRef: RefObject<HTMLDivElement | null>
  features: FeaturesJson
  time: number
  cue: Cue
  index: number
  count: number
  /** Show another cue (swipe on the card). */
  onPick: (index: number) => void
  /** Seek to the cue's moment and play. */
  onPlay: () => void
  /** True while the card is on the video (the page then hides the card under the video). */
  onPlaced?: (placed: boolean) => void
}

const SWIPE_PX = 40

/** Local rect of `el` inside `box` (CSS px). */
function local(el: Element, box: DOMRect) {
  const r = el.getBoundingClientRect()
  return { top: r.top - box.top, bottom: r.bottom - box.top }
}

/**
 * `?tips=overlay` variant: the open cue on the video, in a dark glass card placed below or above the climber, never
 * over them (see `placeTip`). Falls back to the normal card under the video when it does not fit or the frame is
 * untracked. The card is always rendered (hidden in fallback) so its height can be measured.
 */
export function TipOverlay({ boxRef, features, time, cue, index, count, onPick, onPlay, onPlaced }: Props) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<Placement>({ mode: 'fallback' })
  const [climber, setClimber] = useState<Box | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const [size, setSize] = useState(0)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize((n) => n + 1))
    ro.observe(el)
    return () => ro.disconnect()
  }, [boxRef])

  // Recompute on time (playback, seek), cue (card height) and size. placeTip keeps the old place while it still
  // fits, so nothing jitters.
  useLayoutEffect(() => {
    const boxEl = boxRef.current
    const card = cardRef.current
    if (!boxEl || !card) return
    const br = boxEl.getBoundingClientRect()
    const box = climberBox(features, time, br.width, br.height)
    const topEl = boxEl.querySelector('.vc-top-group')
    const barTops = Array.from(boxEl.querySelectorAll('.vc-bar > *')).map((e) => local(e, br).top)
    const avoid = Array.from(boxEl.querySelectorAll('.vc-nav, .vc-center')).map((e) => {
      const r = local(e, br)
      return [r.top, r.bottom] as [number, number]
    })
    const next: Placement = box
      ? placeTip(place, {
          box,
          avoid,
          // The event chip may cover the card's top edge for ~0.4 s (it sits above the card); no row is reserved for it.
          top: topEl ? local(topEl, br).bottom : 0,
          bottom: barTops.length ? Math.min(...barTops) : br.height,
          cardH: card.offsetHeight,
          gap: parseFloat(getComputedStyle(boxEl).getPropertyValue('--space-stack')) || 0,
        })
      : { mode: 'fallback' }
    if (next.mode !== place.mode || (next.mode !== 'fallback' && place.mode !== 'fallback' && next.y !== place.y)) {
      setPlace(next)
      if ((next.mode === 'fallback') !== (place.mode === 'fallback')) onPlaced?.(next.mode !== 'fallback')
    }
    if (import.meta.env.DEV) setClimber((c) => (c && box && c.top === box.top && c.bottom === box.bottom ? c : box))
  }, [boxRef, features, time, index, cue.text, size, place, onPlaced])

  const onDown = (e: PointerEvent) => {
    e.stopPropagation() // not a clip swipe on the video
    down.current = { x: e.clientX, y: e.clientY }
  }
  const onUp = (e: PointerEvent) => {
    e.stopPropagation()
    const d = down.current
    down.current = null
    if (!d) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(e.clientY - d.y)) return
    const to = index + (dx < 0 ? 1 : -1)
    if (to >= 0 && to < count) onPick(to)
  }

  const shown = place.mode !== 'fallback'
  return (
    <>
      <div
        ref={cardRef}
        className={'tip-card' + (shown ? ' on' : '')}
        style={{ transform: `translateY(${shown ? place.y : 0}px)` }}
        aria-hidden={shown ? undefined : true}
        data-placement={place.mode}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tip-head">
          <h3 className="tip-title">{cue.title}</h3>
          <button
            type="button"
            className="tip-time"
            tabIndex={shown ? undefined : -1}
            aria-label={`Play cue ${index + 1} of ${count}: ${cue.title}, at ${fmtClock(cue.time)}`}
            onClick={onPlay}
          >
            ▶ {fmtClock(cue.time)}
          </button>
        </div>
        <p className="tip-text">{cue.text}</p>
      </div>
      {import.meta.env.DEV && climber && new URLSearchParams(location.hash.split('?')[1]).has('tipdebug') && (
        <div
          className="tip-debug"
          style={{ left: climber.left, top: climber.top, width: climber.right - climber.left, height: climber.bottom - climber.top }}
        />
      )}
    </>
  )
}
