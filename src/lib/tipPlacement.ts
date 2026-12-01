import { frameAt, MIN_SCORE } from './overlay'
import type { FeaturesJson } from './types'

/** A box in the video box's CSS pixels. */
export interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * Where the on-video tip sits: the full card or the one-line pill, below or above the climber (y = its top), or
 * hidden behind a "Tip" button in the top control row when neither fits.
 */
export type Placement = { mode: 'below' | 'above'; size: 'full' | 'pill'; y: number } | { mode: 'button' }

/**
 * The climber's box at time `t`: the union of every keypoint above the overlay threshold over t ± 1 s, plus a margin,
 * in the video box's CSS pixels (same mapping as the skeleton: the video fills the box). Null when the current frame
 * has no tracked keypoint (untracked frame, camera moved): then there are no limbs to avoid.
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
  /** The climber box; null on an untracked frame (nothing to avoid but the controls). */
  box: Box | null
  /** Other bands the full-width tip must not cover (the big play button), as [top, bottom]. */
  avoid: [number, number][]
  /** Free area: from the bottom of the top controls to the top of the bottom controls (no margin). */
  top: number
  bottom: number
  /** Heights of the full card and of the one-line pill. */
  cardH: number
  pillH: number
  /** Design gap (`--space-stack`) between the tip and the controls it is anchored to. */
  gap: number
}

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1

/** Extra room needed to step up a tier (button → pill → full), so a borderline fit does not flicker. */
const TIER_SLACK = 8

/** True when a tip `h` tall at `y` stays inside the free area and clear of the climber and the other bands. */
function fits(y: number, h: number, s: Space, slack = 0): boolean {
  const y1 = y + h
  if (y < s.top + slack || y1 > s.bottom - slack) return false
  if (s.box && overlaps(y, y1, s.box.top, s.box.bottom)) return false
  return !s.avoid.some(([a, b]) => overlaps(y, y1, a, b))
}

/**
 * Anchor a tip `h` tall away from the climber: below = at the bottom of its free band, `gap` above the controls
 * (or band) under it; above = at the top of its band, `gap` under the controls over it. A band too short for the full
 * gap gives the tip all the room it has. Null when it fits on neither side.
 */
function anchor(h: number, s: Space, slack: number): { mode: 'below' | 'above'; y: number } | null {
  const bands = [...s.avoid].sort((p, q) => p[0] - q[0])
  if (!s.box) return anchorLow(h, s, slack, bands)
  let start = s.box.bottom
  for (const [a, b] of bands) if (overlaps(start, start + h, a, b)) start = b
  let end = s.bottom
  for (const [a] of bands) if (a >= start) end = Math.min(end, a)
  // Whole pixels, rounded away from the climber (a rounded y must still clear the box).
  const below = Math.ceil(Math.max(start, end - s.gap - h))
  if (fits(below, h, s, slack)) return { mode: 'below', y: below }

  let stop = s.box.top
  for (const [a, b] of [...bands].reverse()) if (overlaps(stop - h, stop, a, b)) stop = a
  let from = s.top
  for (const [, b] of bands) if (b <= stop) from = Math.max(from, b)
  const above = Math.floor(Math.min(from + s.gap, stop - h))
  if (fits(above, h, s, slack)) return { mode: 'above', y: above }
  return null
}

/**
 * No climber box: the lowest free band that holds the tip, with the tip at its bottom, `gap` above the controls
 * (or band) under it.
 */
function anchorLow(h: number, s: Space, slack: number, bands: [number, number][]): { mode: 'below'; y: number } | null {
  const edges = [s.top, ...bands.flat(), s.bottom]
  for (let i = edges.length - 2; i >= 0; i -= 2) {
    const [a, b] = [edges[i], edges[i + 1]]
    const y = Math.max(Math.ceil(a), Math.floor(b - s.gap - h))
    if (fits(y, h, s, slack)) return { mode: 'below', y }
  }
  return null
}

/**
 * No room clear of the climber: the full card anyway (2026-12-01, the user wants tips always expanded), at the bottom
 * or top of the free area, whichever covers less of the climber (bottom on a tie). It may cover part of the climber.
 */
function overlapFull(s: Space): { mode: 'below' | 'above'; y: number } {
  const h = s.cardH
  const below = Math.max(s.top, Math.floor(s.bottom - s.gap - h))
  const above = Math.min(below, Math.ceil(s.top + s.gap))
  const cover = (y: number) => (s.box ? Math.max(0, Math.min(y + h, s.box.bottom) - Math.max(y, s.box.top)) : 0)
  return cover(above) < cover(below) ? { mode: 'above', y: above } : { mode: 'below', y: below }
}

/**
 * Pick the tip's place: always the full card. Clear of the climber when it fits (hysteresis: the current place is kept
 * while it still fits), else over part of the climber (`overlapFull`). The tip re-anchors only when it re-places, or
 * when the tip changes (`reanchor`). The pill and the "Tip" button are no longer used (2026-12-01).
 */
export function placeTip(prev: Placement | null, s: Space, reanchor = false): Placement {
  const keep = !reanchor && prev && prev.mode !== 'button' && prev.size === 'full' ? prev : null
  if (keep && fits(keep.y, s.cardH, s)) return keep
  const full = anchor(s.cardH, s, keep ? 0 : TIER_SLACK)
  if (full) return { ...full, size: 'full' }
  const over = overlapFull(s)
  // Same side as before: stay put (no jitter while the climber moves under it).
  if (keep && keep.mode === over.mode && keep.y === over.y) return keep
  return { ...over, size: 'full' }
}
