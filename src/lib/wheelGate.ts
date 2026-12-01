/**
 * One wheel or trackpad gesture = one feed item (pure; useFeedNav feeds it every wheel event).
 *
 * A trackpad flick keeps sending wheel events for 1–2 s after the fingers lift (inertia, slowly shrinking deltas). The
 * old rule "ignore events until they pause 220 ms" swallowed a second flick made during that tail, and every further
 * flick kept the stream alive, so the feed moved once and then seemed stuck until the user stopped scrolling
 * (2026-12-01). Now a new gesture also starts inside the tail when the deltas jump up again (a fresh flick ramps up;
 * inertia only decays), or reverse direction, at least NEW_MS after the last move.
 */
export const WHEEL_QUIET_MS = 220
export const WHEEL_MIN = 24
/** Within this long after a move, rising deltas are still the same flick ramping up. */
export const NEW_MS = 300
/** A delta this many times the largest of the last few counts as a new flick. */
export const RISE = 1.5

export interface WheelGate {
  locked: boolean
  acc: number
  lastT: number
  moveT: number
  /** Last few |delta| values (px). */
  recent: number[]
  dir: number
}

export const newWheelGate = (): WheelGate => ({ locked: false, acc: 0, lastT: -Infinity, moveT: -Infinity, recent: [], dir: 0 })

/** One wheel event (`dy` in px, `t` in ms). Returns the new state and the move: 1 = next, -1 = previous, 0 = none. */
export function wheelStep(s: WheelGate, dy: number, t: number): { gate: WheelGate; move: -1 | 0 | 1 } {
  const { moveT, dir } = s
  let { locked, acc, recent } = s
  if (t - s.lastT > WHEEL_QUIET_MS) {
    locked = false
    acc = 0
    recent = []
  }
  const abs = Math.abs(dy)
  if (locked && abs >= WHEEL_MIN && t - moveT >= NEW_MS) {
    const prev = recent.slice(-3)
    const rising = prev.length >= 2 && abs > RISE * Math.max(...prev)
    const reversed = dir !== 0 && Math.sign(dy) === -dir
    if (rising || reversed) {
      locked = false
      acc = 0
    }
  }
  recent = [...recent, abs].slice(-4)
  if (locked) return { gate: { locked, acc, lastT: t, moveT, recent, dir }, move: 0 }
  acc += dy
  if (Math.abs(acc) < WHEEL_MIN) return { gate: { locked, acc, lastT: t, moveT, recent, dir }, move: 0 }
  const move = acc > 0 ? 1 : -1
  return { gate: { locked: true, acc: 0, lastT: t, moveT: t, recent, dir: move }, move }
}
