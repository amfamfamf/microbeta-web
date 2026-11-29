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
 * `?tips=overlay` variant: the open cue on the video, placed below or above the climber, never over them (see
 * `placeTip`). Tiers: the full glass card; else a one-line pill (title + ▶ m:ss) whose title opens the text in a
 * popover; else the normal card under the video (also when the frame is untracked). The card and the pill are always
 * rendered (hidden when not in use) so their heights can be measured.
 */
export function TipOverlay({ boxRef, features, time, cue, index, count, onPick, onPlay, onPlaced }: Props) {
  const cardRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  // The popover is open for one cue: changing the cue closes it.
  const [openFor, setOpenFor] = useState<number | null>(null)
  const open = openFor === index
  // Box and pill heights from the last layout pass (for the popover's anchor; refs are not read while rendering).
  const [dims, setDims] = useState({ boxH: 0, pillH: 0 })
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
    const pill = pillRef.current
    if (!boxEl || !card || !pill) return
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
          pillH: pill.offsetHeight,
          gap: parseFloat(getComputedStyle(boxEl).getPropertyValue('--space-stack')) || 0,
        })
      : { mode: 'fallback' }
    const same =
      next.mode === place.mode &&
      (next.mode === 'fallback' || (place.mode !== 'fallback' && next.y === place.y && next.size === place.size))
    if (!same) {
      setPlace(next)
      if ((next.mode === 'fallback') !== (place.mode === 'fallback')) onPlaced?.(next.mode !== 'fallback')
    }
    setDims((d) => (d.boxH === Math.round(br.height) && d.pillH === pill.offsetHeight ? d : { boxH: Math.round(br.height), pillH: pill.offsetHeight }))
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

  const placed = place.mode !== 'fallback' ? place : null
  const full = placed?.size === 'full'
  const asPill = placed?.size === 'pill'
  const popOpen = open && asPill

  // The popover closes on Escape, a tap outside it (and outside the pill), a new cue, or when the pill goes away.
  useEffect(() => {
    if (!popOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenFor(null)
    const onDown = (e: globalThis.PointerEvent) => {
      const t = e.target as Node
      if (!popRef.current?.contains(t) && !pillRef.current?.contains(t)) setOpenFor(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [popOpen])

  const timeBtn = (on: boolean) => (
    <button
      type="button"
      className="tip-time"
      tabIndex={on ? undefined : -1}
      aria-label={`Play cue ${index + 1} of ${count}: ${cue.title}, at ${fmtClock(cue.time)}`}
      onClick={onPlay}
    >
      ▶ {fmtClock(cue.time)}
    </button>
  )
  return (
    <>
      <div
        ref={cardRef}
        className={'tip-card' + (full ? ' on' : '')}
        style={{ transform: `translateY(${full ? placed.y : 0}px)` }}
        aria-hidden={full ? undefined : true}
        data-placement={place.mode}
        data-size={placed?.size ?? ''}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tip-head">
          <h3 className="tip-title">{cue.title}</h3>
          {timeBtn(full)}
        </div>
        <p className="tip-text">{cue.text}</p>
      </div>
      <div
        ref={pillRef}
        className={'tip-card tip-pill' + (asPill ? ' on' : '')}
        style={{ transform: `translateY(${asPill ? placed.y : 0}px)` }}
        aria-hidden={asPill ? undefined : true}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="tip-pill-title"
          tabIndex={asPill ? undefined : -1}
          aria-expanded={popOpen}
          aria-haspopup="dialog"
          onClick={() => setOpenFor(open ? null : index)}
        >
          {cue.title}
        </button>
        {timeBtn(asPill)}
      </div>
      {popOpen && placed && (
        // Grows from the pill toward the climber; it may cover the video (the viewer asked for the text).
        <div
          ref={popRef}
          className="tip-card tip-pop on"
          role="dialog"
          aria-label={cue.title}
          style={placed.mode === 'below' ? { bottom: dims.boxH - placed.y - dims.pillH } : { top: placed.y }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tip-head">
            <h3 className="tip-title">{cue.title}</h3>
            {timeBtn(true)}
          </div>
          <p className="tip-text">{cue.text}</p>
        </div>
      )}
      {import.meta.env.DEV && climber && new URLSearchParams(location.hash.split('?')[1]).has('tipdebug') && (
        <div
          className="tip-debug"
          style={{ left: climber.left, top: climber.top, width: climber.right - climber.left, height: climber.bottom - climber.top }}
        />
      )}
    </>
  )
}
