import type { StrengthGrade } from './plan.ts'
import { CAMPUS_LEVELS, type Units } from './profile.ts'

/**
 * "Hit X to get V8 strength": formatting only. The grades, bands and targets come from the backend (v1.55
 * `POST /strength/score`: `next_grade` and `next_target` on each strength row); this file holds no benchmark tables.
 * For the two 1RM tests `next_target` is the ratio (body + added) ÷ body, so it is turned into ADDED weight here.
 */
const WEIGHTED = ['finger_1rm_added_kg', 'pullup_1rm_added_kg']
const KG_PER_LB = 0.45359237

export interface Goal {
  /** "Hit +49 lb" */
  action: string
  /** "to get V6 strength" */
  result: string
}

const whole = (n: number) => String(Math.round(n))

/** The ADDED weight a ratio target needs for this body weight, rounded UP in the user's unit (so hitting it reaches the grade). */
export function addedFromRatio(ratio: number, weightKg: number, units: Units): number {
  const addedKg = (ratio - 1) * weightKg
  const eps = 1e-6 // float noise: (1.30 - 1) × 70 is 21.000000000000004, which must stay 21
  return units === 'imperial' ? Math.ceil(addedKg / KG_PER_LB - eps) : Math.ceil(addedKg - eps)
}

/**
 * The goal line for one scored test, or null when there is nothing to say: no scored row (no value, or a weighted test
 * with no weight), a stored row from before v1.55 (no `next_grade`), or a weighted test without a body weight. At the top
 * band (`next_grade` null): "You're at the top of our benchmarks".
 */
export function goalFor(s: StrengthGrade | undefined, weightKg: number | null | undefined, units: Units): Goal | null {
  if (!s || s.next_grade === undefined) return null
  // v1.60: the backend names the next thing to try (less assistance, or the next smaller edge), on the user's own edge.
  if (s.next_test) {
    const unit = units === 'imperial' ? 'lb' : 'kg'
    const v = Math.round(units === 'imperial' ? s.next_test.added_kg / KG_PER_LB : s.next_test.added_kg)
    const load = v === 0 ? 'body weight only' : `${v < 0 ? '−' : '+'}${Math.abs(v)} ${unit}`
    return { action: `Next: ${load}${s.next_test.edge_mm ? ` on a ${s.next_test.edge_mm} mm edge` : ''}`, result: s.next_grade ? `toward ${s.next_grade} strength` : '' }
  }
  if (s.next_grade === null || s.next_target == null) return { action: "You're at the top", result: 'of our benchmarks' }
  const result = `to get ${s.next_grade} strength`
  // v1.70: the campus target is the move text; name the rung and the feet when the backend does.
  if (s.test === 'campus_level' && typeof s.next_target === 'string') {
    const rung = s.next_rung_mm ? ` on ${s.next_rung_mm} mm rungs` : ''
    const feet = s.next_feet ? `, feet ${s.next_feet}` : ''
    return { action: `Reach ${s.next_target}${rung}${feet}`, result }
  }
  if (typeof s.next_target !== 'number') return null
  const need = s.next_target
  if (WEIGHTED.includes(s.test)) {
    if (typeof weightKg !== 'number' || weightKg <= 0) return null
    const edge = s.test === 'finger_1rm_added_kg' && s.next_edge_mm ? ` on a ${s.next_edge_mm} mm edge` : ''
    return { action: `Hit +${addedFromRatio(need, weightKg, units)} ${units === 'imperial' ? 'lb' : 'kg'}${edge}`, result }
  }
  switch (s.test) {
    case 'pullups_max':
      return { action: `Hit ${whole(need)} in a row`, result }
    case 'campus_level':
      return { action: `Reach ${CAMPUS_LEVELS[Math.round(need)] ?? whole(need)}`, result }
    case 'four_by_four_grade':
      return { action: `Finish a V${whole(need)} 4x4`, result }
    default:
      return { action: `Hit ${whole(need)} reps`, result }
  }
}

/** What the XP bar under a strength input shows. */
export interface Xp {
  /** Left end: the current grade ("V6", "Below V3"). */
  from: string
  /** Right end: the next grade, or null at the top. */
  to: string | null
  /** 0..1. */
  fill: number
  /** ONE caption line: "36% BW · +71 lb to go", "+2 reps to go", "Top grade". */
  caption: string
  top: boolean
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0)
const gl = (g: string) => (g.startsWith('below') ? 'Below ' + g.slice(6) : g)

/**
 * The XP bar for one scored test. The API sends the CURRENT grade and the NEXT band's threshold, but no floor for the current
 * band, so the fill is measured from the bottom of the scale, not from the band floor: a 1RM from 0 added to the needed
 * added weight, the others from 0 to `next_target`. (If the backend adds a band floor, use it here:
 * `(value - floor) / (next_target - floor)`.) `pct` is the "36% BW" part for a weighted test (from `pctOfBodyweight`).
 */
export function xpFor(s: StrengthGrade | undefined, weightKg: number | null | undefined, units: Units, pct: string | null = null): Xp | null {
  if (!s || s.next_grade === undefined) return null
  const from = gl(s.grade)
  if (s.next_grade === null) return { from, to: null, fill: 1, caption: 'Top grade', top: true }
  const goal = goalFor(s, weightKg, units)
  if (!goal) return null
  const to = s.next_grade
  let fill = 0
  let toGo: string
  const next = s.next_target
  const floor = typeof s.grade_floor === 'number' ? s.grade_floor : null // v1.73: the bottom of the current band
  const within = (target: number, base: number) => (target > base ? clamp01((s.value - base) / (target - base)) : 0)
  if (s.next_test) {
    // The next thing to try (less assistance, a smaller edge): no number to divide by, so the bar shows the grade's position by value.
    fill = typeof next === 'number' ? within(next, floor ?? 1) : 0
    toGo = goal.action.replace(/^Next: /, '')
  } else if (typeof next === 'number' && WEIGHTED.includes(s.test)) {
    fill = within(next, floor ?? 1) // value and target are (body + added) / body; from the band floor, else from 0 added
    toGo = `${goal.action.replace(/^Hit /, '')} to go`
  } else if (s.test === 'campus_level') {
    // A campus level is a whole band: with a floor the bar is a step (empty until the next band), without one it is value / level.
    const idx = typeof next === 'string' ? CAMPUS_LEVELS.indexOf(next.split(' or ')[0]) : typeof next === 'number' ? Math.round(next) : -1
    fill = floor !== null ? 0 : idx > 0 ? clamp01(s.value / idx) : 0
    toGo = `${goal.action.replace(/^Reach /, '').split(',')[0].replace(/ rungs$/, '')} to go`
  } else if (typeof next === 'number') {
    fill = floor !== null ? within(next, floor) : next > 0 ? clamp01(s.value / next) : 0
    const d = Math.max(1, Math.ceil(next - s.value))
    toGo = s.test === 'four_by_four_grade' ? `${goal.action.replace(/^Finish a /, '')} to go` : `+${d} ${s.test === 'pullups_max' && d === 1 ? 'rep' : 'reps'} to go`
  } else {
    toGo = `${goal.action} to go`
  }
  return { from, to, fill, caption: [pct, toGo].filter(Boolean).join(' · '), top: false }
}
