/**
 * v1.30 send-vs-fall alignment (experimental): which pairs have one, the sender's centre-of-gravity line at a time,
 * and the words for the hint. Missing `align` = no data. Only `aligned` has data.
 */
import { fmtClock } from './time.ts'
import type { AlignDiverge, AlignStatus, FallAlign, FallVsSend, ResultJson } from './types'

/** The align status as the web reads it: unknown values count as `unavailable`. */
export function alignStatus(a: FallAlign | undefined): AlignStatus | null {
  if (!a) return null
  return a.status === 'aligned' || a.status === 'walls_differ' || a.status === 'no_fall' || a.status === 'too_short' ? a.status : 'unavailable'
}

/** The align to use, or null (missing, not aligned, or nothing to draw or say). */
export function alignedOf(p: FallVsSend): FallAlign | null {
  const a = p.align
  if (alignStatus(a) !== 'aligned' || !a) return null
  const hasCog = (a.cog?.send?.length ?? 0) > 1
  return hasCog || a.diverge ? a : null
}

/** The align for attempt `attempt`: the chosen send's, else the first aligned one. */
export function alignFor(r: ResultJson, attempt: number, sendJobId?: string | null): FallAlign | null {
  const pairs = (r.fall_vs_send ?? []).filter((p) => p.attempt === attempt && alignedOf(p))
  const pick = (sendJobId && pairs.find((p) => p.send_job_id === sendJobId)) || pairs[0]
  return pick ? alignedOf(pick) : null
}

/** True when the clip has an aligned pair with something to draw. */
export const hasAlign = (r: ResultJson) => (r.fall_vs_send ?? []).some((p) => !!alignedOf(p))

/**
 * The sender's COG line up to time `t`, over the last `span` seconds: samples inside the window plus a point
 * interpolated at `t` (the moving end). [] before the line starts or after it ends.
 */
export function trailAt(samples: [number, number, number][], t: number, span = 1.5): [number, number][] {
  if (samples.length < 2 || t < samples[0][0] || t > samples[samples.length - 1][0]) return []
  const out: [number, number][] = []
  let i = 0
  while (i < samples.length && samples[i][0] <= t) {
    if (samples[i][0] >= t - span) out.push([samples[i][1], samples[i][2]])
    i++
  }
  const a = samples[i - 1]
  const b = samples[i]
  if (b && b[0] > a[0]) {
    const k = (t - a[0]) / (b[0] - a[0])
    out.push([a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k])
  }
  return out
}

const LIMB: Record<string, string> = { LH: 'left hand', RH: 'right hand', LF: 'left foot', RF: 'right foot' }

/** One plain sentence for the hint. It never says who was right. */
export function divergeText(d: AlignDiverge): string {
  const at = fmtClock(d.fall_t)
  if (d.kind === 'fall') return 'You moved like the sender right up to the fall.'
  if (d.kind === 'hold' && d.move) return `At ${at}, your ${LIMB[d.move.limb] ?? 'hand or foot'} went to a different hold than the sender’s.`
  if (d.kind === 'path') return `At ${at}, your body moved off the sender’s line.`
  return `You and the sender part at ${at}.`
}

/** "The sender is a bit smaller than you." Only when the difference is clear (over 8%); else null. */
export function scaleText(ratio: number | null | undefined): string | null {
  if (ratio == null || !Number.isFinite(ratio)) return null
  if (ratio < 0.8) return 'The sender is smaller than you.'
  if (ratio < 0.92) return 'The sender is a bit smaller than you.'
  if (ratio > 1.25) return 'The sender is bigger than you.'
  if (ratio > 1.08) return 'The sender is a bit bigger than you.'
  return null
}

/** True while the parting touch is near `t` (±0.75 s), to mark the two holds on the video. */
export const nearMove = (d: AlignDiverge | null | undefined, t: number) => !!d?.move && Math.abs(t - d.move.t) <= 0.75
