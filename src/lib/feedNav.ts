import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

/** One wheel or trackpad gesture moves one item: after a move, wheel events are ignored until they pause this long. */
const WHEEL_QUIET_MS = 220
/** A wheel gesture needs at least this much travel to move. */
const WHEEL_MIN = 24
/** The first this-many px of a drag decide its direction (up/down = feed, sideways = tips, handled by the item). */
const LOCK_PX = 10
/** A release moves on when the drag went this share of the frame, or was this fast (px/ms). */
const DIST_SHARE = 0.2
const FLICK_SPEED = 0.5
/** Past the first or last slot the drag only follows the finger this much (rubber band). */
const EDGE_DRAG = 0.3
/** A pointer down on these does not start a feed drag (controls keep their own gestures). */
const NO_DRAG = '.vc-bar, [role="slider"], .feed-end a, .feed-end button, .clip-steps, .climb-steps'

/**
 * The vertical feed's movement (demo feed, climb player): one item per screen in a fixed frame. A vertical drag moves
 * the current item with the finger; on release it slides out and the next (or previous) one slides in, one per
 * gesture, by distance or speed. Wheel (one per gesture), ↑/↓ and PageUp/PageDown do the same. No wrap.
 * `slotStyle(i)` places slot i; `handlers` go on the frame.
 */
export function useFeedNav(slots: number, start: number, frameRef: RefObject<HTMLDivElement | null>) {
  const [active, setActive] = useState(start)
  const [drag, setDrag] = useState<number | null>(null)
  const activeRef = useRef(active)
  useEffect(() => {
    activeRef.current = active
  })
  // Fewer slots than before (a deleted item): stay in range.
  if (slots > 0 && active > slots - 1) setActive(slots - 1)

  const goTo = useCallback((i: number) => setActive(Math.max(0, Math.min(slots - 1, i))), [slots])

  const g = useRef<{ id: number; y0: number; x0: number; lock: 'v' | 'h' | null; last: { y: number; t: number } } | null>(null)
  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest(NO_DRAG)) return
    g.current = { id: e.pointerId, y0: e.clientY, x0: e.clientX, lock: null, last: { y: e.clientY, t: e.timeStamp } }
  }
  const onPointerMove = (e: ReactPointerEvent) => {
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
  const onPointerUp = (e: ReactPointerEvent) => {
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
    if (dir) goTo(activeRef.current - dir) // drag up (negative) = next item
  }
  const onPointerCancel = () => {
    g.current = null
    setDrag(null)
  }

  // Wheel and trackpad: one item per gesture.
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
  }, [goTo, frameRef])

  // Keys: ↑/↓ and PageUp/PageDown move one item (not while typing, on the scrubber, or with a sheet open).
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

  const slotStyle = (i: number) => ({ transform: `translate3d(0, calc(${(i - active) * 100}% + ${drag ?? 0}px), 0)` })
  return {
    active,
    activeRef,
    goTo,
    dragging: drag !== null,
    slotStyle,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
  }
}
