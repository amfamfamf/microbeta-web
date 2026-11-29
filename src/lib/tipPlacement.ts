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
  /** Free area: from the bottom of the top controls to the top of the bottom controls (no margin). */
  top: number
  bottom: number
  cardH: number
  /** Design gap (`--space-stack`) between the card and the controls it is anchored to. */
  gap: number
}

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1

/** Extra room needed to come back from the fallback, so a borderline fit does not flicker. */
const FALLBACK_SLACK = 8

/** True when a card at `y` stays inside the free area and clear of the climber and the other bands. */
function fits(y: number, s: Space, slack = 0): boolean {
  const y1 = y + s.cardH
  if (y < s.top + slack || y1 > s.bottom - slack) return false
  if (overlaps(y, y1, s.box.top, s.box.bottom)) return false
  return !s.avoid.some(([a, b]) => overlaps(y, y1, a, b))
}

/**
 * Pick the card's place. Keeps `prev` while it still fits (hysteresis: no slide while the climber or the band
 * changes). Else below the climber, else above, else the normal card. The card is anchored away from the climber:
 * below = at the bottom of its free band, `gap` above the controls (or band) under it; above = at the top of its
 * band, `gap` under the controls over it. A band too short for the full gap gives the card all the room it has.
 */
export function placeTip(prev: Placement | null, s: Space): Placement {
  if (prev && prev.mode !== 'fallback' && fits(prev.y, s)) return prev
  const slack = prev?.mode === 'fallback' ? FALLBACK_SLACK : 0
  const bands = [...s.avoid].sort((p, q) => p[0] - q[0])

  // Below: the free band starts under the climber (past any band in the way) and ends at the next band or the
  // bottom controls.
  let start = s.box.bottom
  for (const [a, b] of bands) if (overlaps(start, start + s.cardH, a, b)) start = b
  let end = s.bottom
  for (const [a] of bands) if (a >= start) end = Math.min(end, a)
  const below = Math.max(start, end - s.gap - s.cardH)
  if (fits(below, s, slack)) return { mode: 'below', y: Math.round(below) }

  // Above: the free band ends over the climber (past any band in the way) and starts at the band or the top
  // controls before it.
  let stop = s.box.top
  for (const [a, b] of [...bands].reverse()) if (overlaps(stop - s.cardH, stop, a, b)) stop = a
  let from = s.top
  for (const [, b] of bands) if (b <= stop) from = Math.max(from, b)
  const above = Math.min(from + s.gap, stop - s.cardH)
  if (fits(above, s, slack)) return { mode: 'above', y: Math.round(above) }
  return { mode: 'fallback' }
}
