import { frameAt, MIN_SCORE } from './overlay'
import type { FeaturesJson } from './types'

/** A box in the video box's CSS pixels. */
export interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

/** Where the on-video tip card sits: just below or above the climber (y = card top), or the normal card below. */
export type Placement = { mode: 'below' | 'above'; y: number } | { mode: 'fallback' }

/**
 * The climber's box at time `t`: the union of every keypoint above the overlay threshold over t ± 1 s, plus a margin,
 * in the video box's CSS pixels (same mapping as the skeleton: the video fills the box). Null when the current frame
 * has no tracked keypoint (untracked frame, camera moved), so the caller falls back to the normal card.
 */
export function climberBox(f: FeaturesJson, t: number, boxW: number, boxH: number, margin = 12): Box | null {
  const now = f.keypoints[frameAt(t, f)]
  if (!now || !now.some((p) => p && p[2] >= MIN_SCORE)) return null
  const sx = boxW / f.width
  const sy = boxH / f.height
  const a = frameAt(Math.max(0, t - 1), f)
  const b = frameAt(t + 1, f)
  let l = Infinity
  let r = -Infinity
  let top = Infinity
  let bot = -Infinity
  for (let i = a; i <= b; i++) {
    for (const p of f.keypoints[i] ?? []) {
      if (!p || p[2] < MIN_SCORE) continue
      l = Math.min(l, p[0])
      r = Math.max(r, p[0])
      top = Math.min(top, p[1])
      bot = Math.max(bot, p[1])
    }
  }
  if (!Number.isFinite(l)) return null
  return {
    left: Math.max(0, l * sx - margin),
    right: Math.min(boxW, r * sx + margin),
    top: Math.max(0, top * sy - margin),
    bottom: Math.min(boxH, bot * sy + margin),
  }
}

interface Space {
  /** The climber box. */
  box: Box
  /** Other bands the full-width card must not cover (clip arrows, the big play button), as [top, bottom]. */
  avoid: [number, number][]
  /** Free area: under the top chips, above the scrubber bar. */
  top: number
  bottom: number
  cardH: number
}

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1

/** True when a card at `y` stays inside the free area and clear of the climber and the other bands. */
function fits(y: number, s: Space, slack = 0): boolean {
  const y1 = y + s.cardH
  if (y < s.top + slack || y1 > s.bottom - slack) return false
  if (overlaps(y, y1, s.box.top, s.box.bottom)) return false
  return !s.avoid.some(([a, b]) => overlaps(y, y1, a, b))
}

/**
 * Pick the card's place. Keeps `prev` while it still fits (hysteresis: no jumps while the climber moves a little).
 * Else below the climber, else above, else the normal card. Coming back from the fallback needs 8 px to spare, so a
 * borderline fit does not flicker.
 */
export function placeTip(prev: Placement | null, s: Space): Placement {
  if (prev && prev.mode !== 'fallback' && fits(prev.y, s)) return prev
  const slack = prev?.mode === 'fallback' ? 8 : 0
  // Below: right under the climber, pushed past any band in the way.
  let y = s.box.bottom
  for (const [a, b] of [...s.avoid].sort((p, q) => p[0] - q[0])) if (overlaps(y, y + s.cardH, a, b)) y = b
  if (fits(y, s, slack)) return { mode: 'below', y: Math.round(y) }
  // Above: right over the climber, pulled up past any band in the way.
  let end = s.box.top
  for (const [a, b] of [...s.avoid].sort((p, q) => q[1] - p[1])) if (overlaps(end - s.cardH, end, a, b)) end = a
  const up = end - s.cardH
  if (fits(up, s, slack)) return { mode: 'above', y: Math.round(up) }
  return { mode: 'fallback' }
}
