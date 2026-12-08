import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { climberBox, placeTip, type Box, type Placement } from '../lib/tipPlacement'
import { fmtClock } from '../lib/time'
import { happenedParts, tipPartList } from '../lib/tipCard'
import type { FeaturesJson } from '../lib/types'

/** What the card shows: a tip with its time. */
export interface TipCardData {
  title: string
  text: string
  /** The cue's moment (the m:ss link). */
  time: number | null
  /** 4-part card: what happened, the rule (`why` on the cue) and the check. Missing → the plain card. */
  issue?: string
  whyRule?: string
  check?: string
}

interface Props {
  boxRef: RefObject<HTMLDivElement | null>
  features: FeaturesJson
  time: number
  card: TipCardData
  /** Position of this tip (0 = the first) and how many there are. */
  pos: number
  total: number
  /** "1 of 3"; null when there is one tip. */
  counter: string | null
  /** Show another card (arrows, swipe, keys). */
  onPick: (pos: number) => void
  /** Jump to the cue's moment and pause there (never starts playback; the tip stays open). */
  onSeek: () => void
  /** A swipe on the video went past the first or last tip: bounce the tip toward `d` (n changes each time). */
  bounce?: { d: number; n: number }
  /** Phones: open the tips list. A tap anywhere on the card (not the arrows, the time link or a swipe) opens it
   *  (2026-12-08); a visually hidden button with `label` ("See all N tips") makes it reachable by keyboard.
   *  Absent where the list is always open (from 768 px). */
  all?: { label: string; open: () => void }
}

const SWIPE_PX = 40

/** Local rect of `el` inside `box` (CSS px). */
function local(el: Element, box: DOMRect) {
  const r = el.getBoundingClientRect()
  return { top: r.top - box.top, bottom: r.bottom - box.top }
}

/**
 * The open cue on the video (every result view), placed below or above the climber, clear of them when it fits (see
 * `placeTip`). Always the full glass card (2026-12-01); with no room clear of the climber it covers the climber least.
 * On an untracked frame there is no climber to avoid, so the card goes to the bottom of the free band.
 */
export function TipOverlay({ boxRef, features, time, card, pos, total, counter: count, onPick, onSeek, bounce, all }: Props) {
  const index = pos
  const cardRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<Placement | null>(null)
  const [climber, setClimber] = useState<Box | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  // The cue the last placement was for: a new cue re-anchors (new card height, same far-edge rule).
  const placedFor = useRef(index)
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
    const avoid = Array.from(boxEl.querySelectorAll('.vc-center')).map((e) => {
      const r = local(e, br)
      return [r.top, r.bottom] as [number, number]
    })
    const reanchor = placedFor.current !== index
    placedFor.current = index
    const top = topEl ? Math.round(local(topEl, br).bottom) : 0
    const next = placeTip(
      place,
      {
        box,
        avoid,
        top,
        bottom: barTops.length ? Math.min(...barTops) : br.height,
        cardH: card.offsetHeight,
        gap: parseFloat(getComputedStyle(boxEl).getPropertyValue('--space-stack')) || 0,
      },
      reanchor,
    )
    if (!place || next.mode !== place.mode || next.y !== place.y) setPlace(next)
    if (import.meta.env.DEV) setClimber((c) => (c && box && c.top === box.top && c.bottom === box.bottom ? c : box))
  }, [boxRef, features, time, index, card.title, card.text, card.issue, card.whyRule, card.check, size, place])

  const onDown = (e: PointerEvent) => {
    e.stopPropagation() // not a clip swipe on the video
    down.current = { x: e.clientX, y: e.clientY }
  }
  // Past the first or last tip: a small sideways bounce of whatever shows the tip (no wrap).
  const nudge = (d: number) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    cardRef.current?.animate([{ translate: '0 0' }, { translate: `${-d * 12}px 0` }, { translate: '0 0' }], {
      duration: 260,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    })
  }
  const nudgeRef = useRef(nudge)
  useEffect(() => {
    nudgeRef.current = nudge
  })
  useEffect(() => {
    if (bounce) nudgeRef.current(bounce.d)
  }, [bounce])
  const go = (d: number) => {
    const to = index + d
    if (to < 0 || to >= total) {
      nudge(d)
      return
    }
    onPick(to)
  }
  // ←/→ while focus is in the card = previous/next tip. Stops here (no clip change).
  const onKey = (e: KeyboardEvent) => {
    if (total < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    e.stopPropagation()
    go(e.key === 'ArrowLeft' ? -1 : 1)
  }
  const onUp = (e: PointerEvent) => {
    e.stopPropagation()
    const d = down.current
    down.current = null
    if (!d) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(e.clientY - d.y)) {
      // Not a swipe. A small move is a tap: it opens the See all sheet (not on the arrows, the time link or the button).
      const small = Math.abs(dx) < 10 && Math.abs(e.clientY - d.y) < 10
      if (small && all && total > 1 && !(e.target as Element).closest('button')) all.open()
      return
    }
    go(dx < 0 ? 1 : -1)
  }

  const full = place !== null

  // "(1 of 3)" after a tip's title, lighter weight; none on the why card or for a single tip.
  const counter = count && (
    <span className="tip-count">
      {' '}
      ({count})
    </span>
  )
  const label = `Tip${count ? ` ${count}` : ''}`
  // Small in-card chevrons (44 px hit areas) at the two ends of the title row.
  // Disabled at the ends; none (and no gap) for one tip.
  const step = (d: -1 | 1, on: boolean) =>
    total > 1 && (
      <button
        type="button"
        className={'tip-step ' + (d < 0 ? 'prev' : 'next')}
        aria-label={d < 0 ? 'Previous tip' : 'Next tip'}
        tabIndex={on ? undefined : -1}
        disabled={index + d < 0 || index + d >= total}
        onClick={() => go(d)}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d={d < 0 ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    )
  const head = (on: boolean) => (
    <div className="tip-head">
      {step(-1, on)}
      <h3 className="tip-title">
        {card.title}
        {counter}
      </h3>
      {step(1, on)}
    </div>
  )
  // Four parts, in reading order (lib/tipCard `tipPartList`): What happened (with the m:ss link), Do this, Why, Check.
  // Old results without the rule or the check keep the one paragraph, which ends with its time "m:ss" as a link.
  const cut = card.text.trimEnd().lastIndexOf(' ')
  const parts = tipPartList(card)
  const happened = card.time != null ? happenedParts(card.time, card.issue) : null
  const jump = (on: boolean, time: number, body: string) => (
    <button
      type="button"
      className="tip-time"
      tabIndex={on ? undefined : -1}
      aria-label={`Jump to ${fmtClock(time)} (${label}: ${card.title})`}
      onClick={onSeek}
    >
      {body}
    </button>
  )
  const text = (on: boolean) =>
    parts && card.time != null ? (
      <div className="tip-parts">
        {parts.map((p) => (
          <p key={p.key} className={'tip-row' + (p.key === 'check' ? ' tip-check' : '')}>
            <span className="tip-label">{p.label}</span>
            {p.key === 'happened' && happened ? (
              <>
                {jump(on, card.time as number, happened.lead)}
                {happened.rest}
              </>
            ) : p.key === 'why' ? (
              <strong className="tip-rule">{p.text}</strong>
            ) : (
              p.text
            )}
          </p>
        ))}
        {!happened && (
          <p className="tip-row">{jump(on, card.time, fmtClock(card.time))}</p>
        )}
      </div>
    ) : (
      <p className="tip-text">
        {card.text.slice(0, cut + 1)}
        <span className="tip-end">
          {card.text.trimEnd().slice(cut + 1)}
          {'\u00a0'}
          {card.time != null && jump(on, card.time, fmtClock(card.time))}
        </span>
      </p>
    )
  return (
    <>
      <div
        ref={cardRef}
        className={'tip-card' + (full ? ' on' : '')}
        style={{ transform: `translateY(${place ? place.y : 0}px)` }}
        aria-hidden={full ? undefined : true}
        role="group"
        aria-label={label}
        tabIndex={full ? 0 : -1}
        onKeyDown={onKey}
        data-placement={place?.mode ?? ''}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onClick={(e) => e.stopPropagation()}
      >
        {head(full)}
        {text(full)}
        {all && total > 1 && (
          <button type="button" className="tip-open" tabIndex={full ? undefined : -1} aria-haspopup="dialog" onClick={all.open}>
            {all.label}
          </button>
        )}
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
