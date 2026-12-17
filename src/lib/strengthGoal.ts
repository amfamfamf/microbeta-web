import type { GradeEstimate } from './plan.ts'
import { CAMPUS_LEVELS, type ProfileRow, type StrengthTests, type Units } from './profile.ts'

/**
 * "Hit X to get V8 strength" (2026-12-17): the next band above the user's current level in one strength test. Display
 * only. The tables are the contract's v1.53 benchmarks (V3..V10, ratios = (body + added) ÷ body for the weighted tests,
 * lowest value that reaches the grade, the highest met band wins). The height factor is the plan rules': ±1% per 5 cm
 * from 175 cm (men) or 163 cm (women), at most ±4%, on the two weighted tests only. If the backend tables change, change
 * these (CONTRACT.md v1.53 "Targets" and `height_factor`).
 */
export const FIRST_GRADE = 3 // column 0 = V3
export const LAST_GRADE = 10 // column 7 = V10

type Key = Exclude<keyof StrengthTests, 'tested_at' | 'bar_hang_s' | 'lsit_s' | 'finger_hang_s'>
const TABLE: Record<Key, { men: number[]; women?: number[] }> = {
  finger_1rm_added_kg: { men: [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.75], women: [1.01, 1.08, 1.15, 1.23, 1.3, 1.38, 1.46, 1.57] },
  pullup_1rm_added_kg: { men: [1.05, 1.15, 1.25, 1.35, 1.45, 1.55, 1.7, 1.85], women: [1.04, 1.11, 1.18, 1.25, 1.32, 1.39, 1.5, 1.61] },
  pullups_max: { men: [8, 10, 12, 15, 17, 20, 22, 25] },
  campus_level: { men: [1, 2, 3, 4, 5, 6, 7, 8] },
  four_by_four_grade: { men: [1, 2, 3, 4, 5, 6, 7, 8] },
  repeaters_reps: { men: [3, 4, 6, 8, 10, 12, 14, 16] },
}
const WEIGHTED: Key[] = ['finger_1rm_added_kg', 'pullup_1rm_added_kg']
const KG_PER_LB = 0.45359237

export function heightFactor(heightCm: number | null | undefined, sex: 'male' | 'female' | null | undefined): number {
  if (typeof heightCm !== 'number' || heightCm < 100 || heightCm > 230) return 1
  const base = sex === 'female' ? 163 : 175
  return Math.min(1.04, Math.max(0.96, 1 + (0.01 * (base - heightCm)) / 5))
}

/** The value a test needs for each of V3..V10 for this climber (the weighted ones height-scaled). */
export function targets(key: Key, sex: 'male' | 'female' | null | undefined, heightCm: number | null | undefined): number[] {
  const t = TABLE[key]
  const base = sex === 'female' && t.women ? t.women : t.men
  const f = WEIGHTED.includes(key) ? heightFactor(heightCm, sex) : 1
  return base.map((v) => v * f)
}

/** The user's value as the table compares it: the bodyweight ratio for a weighted test, the raw number otherwise. null = cannot score (no value, or no weight). */
function measure(key: Key, row: Pick<ProfileRow, 'weight_kg' | 'strength_tests'>): number | null {
  const v = row.strength_tests?.[key]
  if (typeof v !== 'number') return null
  if (!WEIGHTED.includes(key)) return v
  const w = row.weight_kg
  return typeof w === 'number' && w > 0 ? (w + v) / w : null
}

/** -1 = below V3, 0..7 = V3..V10; null = not scored. */
export function bandIndex(key: Key, row: Pick<ProfileRow, 'weight_kg' | 'height_cm' | 'sex' | 'strength_tests'>): number | null {
  const m = measure(key, row)
  if (m === null) return null
  const t = targets(key, row.sex, row.height_cm)
  let best = -1
  t.forEach((need, i) => {
    if (m >= need - 1e-9) best = i
  })
  return best
}

export interface Goal {
  /** "Hit +49 lb" */
  action: string
  /** "to get V6 strength" */
  result: string
}

const whole = (n: number) => String(Math.round(n))

/**
 * The goal for the next band, or null when the test has no value (or cannot be scored without a weight). At the top band:
 * a "top of our benchmarks" line. A weighted goal is the ADDED weight in the user's unit, rounded up so hitting it
 * reaches the grade; without a weight it is shown as +N% of body weight.
 */
export function goalFor(key: Key, row: Pick<ProfileRow, 'weight_kg' | 'height_cm' | 'sex' | 'strength_tests'>, units: Units): Goal | null {
  const cur = bandIndex(key, row)
  if (cur === null) {
    // A weighted test with a value but no weight: say what is missing in the form's own words (the caller shows its note).
    return null
  }
  if (cur >= 7) return { action: "You're at the top", result: 'of our benchmarks' }
  const next = cur + 1
  const need = targets(key, row.sex, row.height_cm)[next]
  const grade = `V${FIRST_GRADE + next}`
  const result = `to get ${grade} strength`
  switch (key) {
    case 'finger_1rm_added_kg':
    case 'pullup_1rm_added_kg': {
      const w = row.weight_kg!
      const addedKg = (need - 1) * w
      const eps = 1e-6 // float noise: (1.30 - 1) × 70 is 21.000000000000004, which must stay 21
      const shown = units === 'imperial' ? Math.ceil(addedKg / KG_PER_LB - eps) : Math.ceil(addedKg - eps)
      return { action: `Hit +${shown} ${units === 'imperial' ? 'lb' : 'kg'}`, result }
    }
    case 'pullups_max':
      return { action: `Hit ${whole(need)} in a row`, result }
    case 'campus_level':
      return { action: `Reach ${CAMPUS_LEVELS[Math.round(need)]}`, result }
    case 'four_by_four_grade':
      return { action: `Finish a V${whole(need)} 4x4`, result }
    default:
      return { action: `Hit ${whole(need)} reps`, result }
  }
}

// ── The estimated boulder grade, computed here so it follows the form live (the plan is rebuilt only when the user leaves) ──
type Area = GradeEstimate['areas'][number]['area']
/** CONTRACT v1.53: area weights 20/35/25/15; test weights inside an area (the usable tests only). */
const AREAS: { area: Area; weight: number; tests: { key: Key; weight: number }[] }[] = [
  { area: 'general', weight: 20, tests: [{ key: 'pullup_1rm_added_kg', weight: 60 }, { key: 'pullups_max', weight: 40 }] },
  { area: 'max', weight: 35, tests: [{ key: 'finger_1rm_added_kg', weight: 100 }] },
  { area: 'power', weight: 25, tests: [{ key: 'campus_level', weight: 100 }] },
  { area: 'power_endurance', weight: 15, tests: [{ key: 'four_by_four_grade', weight: 45 }, { key: 'repeaters_reps', weight: 55 }] },
]
/** Score → grade label: rounded half up, -1 = "below V3", 7 = "V10+". */
function gradeOf(score: number): string {
  const i = Math.min(7, Math.max(-1, Math.floor(score + 0.5)))
  return i < 0 ? 'below V3' : i >= 7 ? 'V10+' : `V${FIRST_GRADE + i}`
}
/**
 * The same method as the backend's `plan.grade_estimate`: each scored test → an index (-1 = below V3, 0..7 = V3..V10); an
 * area's score is its tests' weighted average; the overall score is the area-weighted average of the RATED areas only.
 * null when no area can be rated. Keep in step with CONTRACT.md v1.53.
 */
export function estimateFrom(row: Pick<ProfileRow, 'weight_kg' | 'height_cm' | 'sex' | 'strength_tests'>): GradeEstimate | null {
  const rated: Area[] = []
  const areas: GradeEstimate['areas'] = []
  let num = 0
  let den = 0
  for (const a of AREAS) {
    let n = 0
    let d = 0
    const used: string[] = []
    for (const t of a.tests) {
      const i = bandIndex(t.key, row)
      if (i === null) continue
      n += t.weight * i
      d += t.weight
      used.push(t.key)
    }
    if (d === 0) continue
    const score = n / d
    rated.push(a.area)
    num += a.weight * score
    den += a.weight
    areas.push({ area: a.area, weight: a.weight, grade: gradeOf(score), score: Math.round(score * 100) / 100, tests: used })
  }
  if (den === 0) return null
  const score = num / den
  return { grade: gradeOf(score), score: Math.round(score * 100) / 100, areas_rated: rated.length, areas_total: 4, areas }
}
