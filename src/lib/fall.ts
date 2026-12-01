import type { DynoCause, Fall, FallEvidence, FallKind, LimbName, WallClass } from './types'
import { fmtClock } from './time.ts'

/**
 * Contract v1.28: at or above this kind_confidence the reason shows as is; below it (a close call between two
 * reasons, or an older 0.5–0.6 reason) it shows as "Probably …". Replaces the v1.8 rule (hidden below 0.5).
 */
export const FIRM_REASON_AT = 0.6

export const FALL_KIND: Record<FallKind, string> = {
  hand_off: 'Hand came off',
  foot_cut_then_off: 'Feet cut, then hands came off',
  swing_off: 'Swung off',
  barn_door: 'Barn-door',
  short_reach: 'Came up short on the reach',
  dyno: 'Missed the dyno',
  unclear: 'Reason unclear',
}

/**
 * Coaching call: a foot cut (feet swing off) happens on steep walls when the climber loses tension; on slab the feet
 * slip. So on slab, foot_cut_then_off reads "Feet slipped". Every other wall class keeps FALL_KIND.
 */
const SLAB_KIND: Partial<Record<FallKind, string>> = {
  foot_cut_then_off: 'Feet slipped, then hands came off',
}

/** Plain name of a fall kind on this wall (no dyno cause). */
export function kindName(k: FallKind, wall?: WallClass): string {
  return (wall === 'slab' ? SLAB_KIND[k] : undefined) ?? FALL_KIND[k] ?? k
}

/** After "Probably": a noun label that reads wrong as a verb phrase gets its verb form. */
const HEDGED_KIND: Partial<Record<FallKind, string>> = {
  barn_door: 'barn-doored',
}

/** "Probably " + the label with its first letter lowercased ("Probably swung off"). */
function hedge(f: Pick<Fall, 'kind' | 'dyno'>, wall?: WallClass): string {
  const label = kindLabel(f, wall)
  const verb = HEDGED_KIND[f.kind]
  const rest = verb ? verb + label.slice(kindName(f.kind, wall).length) : label[0].toLowerCase() + label.slice(1)
  return `Probably ${rest}`
}

const DYNO_CAUSE: Record<DynoCause, string | null> = {
  undercommit: "didn't commit to the jump",
  short: 'came up short',
  overshoot: 'overshot',
  off_line: 'off line',
  swing_after_catch: 'caught it, then swung off',
  unclear: null,
}

/** Plain label for a fall kind on this wall (`result.wall.class`), with the dyno cause when there is one. */
export function kindLabel(f: Pick<Fall, 'kind' | 'dyno'>, wall?: WallClass): string {
  const base = kindName(f.kind, wall)
  const cause = f.kind === 'dyno' && f.dyno ? DYNO_CAUSE[f.dyno.cause] : null
  return cause ? `${base}: ${cause}` : base
}

export interface Reason {
  /** v1.8 data present (kind_confidence). Older results: false, keep the old display. */
  v18: boolean
  /** A reason is shown (not "Reason unclear"). */
  shown: boolean
  /** v1.28: shown as "Probably …" (kind_confidence under 0.6). */
  hedged: boolean
  label: string
  /** Confidence in the reason (v1.8 only). */
  confidence: number | null
}

/** `wall`: `result.wall.class` (slab changes the foot-cut wording). */
export function fallReason(f: Fall, wall?: WallClass): Reason {
  const c = f.kind_confidence
  if (c == null) return { v18: false, shown: true, hedged: false, label: kindLabel(f, wall), confidence: null }
  if (f.kind === 'unclear') return { v18: true, shown: false, hedged: false, label: FALL_KIND.unclear, confidence: c }
  const hedged = c < FIRM_REASON_AT
  return { v18: true, shown: true, hedged, label: hedged ? hedge(f, wall) : kindLabel(f, wall), confidence: c }
}

const LIMB: Record<LimbName, string> = { l_hand: 'left hand', r_hand: 'right hand', l_foot: 'left foot', r_foot: 'right foot' }

function phrase(e: FallEvidence, times: boolean, wall?: WallClass): string {
  const at = times ? ` at ${fmtClock(e.time)}` : ''
  const limb = e.limb ? `your ${LIMB[e.limb]}` : null
  const deg = e.extra?.degrees
  switch (e.kind) {
    case 'foot_off':
      return `${limb ?? 'your feet'} left the wall${at}`
    case 'feet_slide':
      // extra.foot_drop (how far the feet dropped) is not shown: no numbers here.
      return `${limb ?? 'your feet'} ${wall === 'slab' ? 'slipped' : 'slid down'}${at}`
    case 'hand_off':
      return `${limb ?? 'your hands'} came off${at}`
    case 'reach_short':
      return `${limb ?? 'your reaching hand'} stopped short of the hold${at}`
    case 'rotate':
      return `your body turned away from the wall${deg != null ? ` by ${Math.round(deg)}°` : ''}${at}`
    case 'swing_out':
      return `your body swung out${at}`
    case 'launch':
      return `you jumped${at}`
    case 'apex':
      return `you reached the top of the jump${at}`
    default:
      return `${(e as FallEvidence).kind}${at}`
  }
}

/**
 * One sentence from the evidence, e.g. "Your left foot left the wall at 9.6 s, then your left hand came off at 10.0 s."
 * `times: false` drops the "at m:ss" parts (the why card on the video). `wall`: `result.wall.class`.
 */
export function evidenceLine(f: Fall, max = 3, times = true, wall?: WallClass): string | null {
  const ev = [...(f.evidence ?? [])].sort((a, b) => a.time - b.time).slice(0, max)
  if (!ev.length) return null
  const s = ev.map((e) => phrase(e, times, wall)).join(', then ')
  return s[0].toUpperCase() + s.slice(1) + '.'
}

/** kind_scores, best first, without 'unclear'. */
export function rankedScores(f: Fall): [FallKind, number][] {
  return (Object.entries(f.kind_scores ?? {}) as [FallKind, number][])
    .filter(([k]) => k !== 'unclear')
    .sort((a, b) => b[1] - a[1])
}
