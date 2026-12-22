import type { GradeEstimate, StrengthGrade } from './plan.ts'
import { CAMPUS_KEYS, CAMPUS_LEVELS } from './profile.ts'

/**
 * Area ring progress: 0 at the floor of the current grade, 1 when the next grade is reached; full at the max grade.
 * The backend sends `progress` (0-1) on each `grade_estimate.areas[]` entry; without it, the mean over the area's tests
 * that have a value of the band progress (value - grade_floor) / (next_target - grade_floor).
 */
const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const WEIGHTED = ['finger_1rm_added_kg', 'pullup_1rm_added_kg']

/** Band progress of one scored test, or null when it cannot be told (no next target, nothing to measure). */
export function bandProgress(s: StrengthGrade): number | null {
  if (s.next_grade === undefined) return null
  if (s.next_grade === null) return 1
  const floor = typeof s.grade_floor === 'number' ? s.grade_floor : null
  const next = s.next_target
  if (CAMPUS_KEYS.includes(s.test)) {
    // A whole band is a step: empty until the next band when a floor is known, else value / level index.
    if (floor !== null) return 0
    const idx = typeof next === 'string' ? CAMPUS_LEVELS.indexOf(next.split(' or ')[0]) : typeof next === 'number' ? Math.round(next) : -1
    return idx > 0 ? clamp01(s.value / idx) : null
  }
  if (typeof next !== 'number') return null
  const base = floor ?? (WEIGHTED.includes(s.test) ? 1 : 0)
  return next > base ? clamp01((s.value - base) / (next - base)) : null
}

/** The ring fill for one area (0-1), or null when nothing can be told. */
export function areaProgress(a: GradeEstimate['areas'][number], strength: StrengthGrade[] | undefined | null): number | null {
  if (typeof a.progress === 'number' && Number.isFinite(a.progress)) return clamp01(a.progress)
  const ps = (strength ?? []).filter((s) => a.tests.includes(s.test)).map(bandProgress).filter((p): p is number => p !== null)
  return ps.length ? ps.reduce((x, y) => x + y, 0) / ps.length : null
}

/** Ring fills by area key (areas with no answer are left out). */
export function areaProgresses(e: GradeEstimate | null | undefined, strength: StrengthGrade[] | undefined | null): Record<string, number> {
  const out: Record<string, number> = {}
  for (const a of e?.areas ?? []) {
    const p = areaProgress(a, strength)
    if (p !== null) out[a.area] = p
  }
  return out
}
