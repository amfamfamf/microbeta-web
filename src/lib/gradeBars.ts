import type { GradeEstimate } from './plan.ts'
import { gradeRank } from './rankUp.ts'

/**
 * Profile bars: every area on ONE grade scale V1..VX, where X is the smallest max grade of the areas (so every bar can reach
 * the end). The bar says "how strong in grades"; the ring next to each test group says "how far to the next grade".
 */
type Area = GradeEstimate['areas'][number]
/** The scale used when the backend sends no per-area `max_grade`: the scale used before BE sends `scale_max_grade` (4x4 now tops at V13+, campus 30 mm at V12+). */
export const DEFAULT_MAX_GRADE = 10

/** The whole number of a grade label ("V13+" = 13); null for "below ..." or text it cannot read. */
export const gradeNumber = (g: unknown): number | null => {
  if (typeof g !== 'string') return null
  const m = /^V(\d+)\+?$/.exec(g.trim())
  return m ? Number(m[1]) : null
}

/** X of the shared scale V1..VX: the smallest `max_grade` among the areas; the default when none is sent. At least V3. */
export function sharedMax(areas: Pick<Area, 'max_grade'>[] | undefined | null, scaleMax?: string | null): number {
  const given = gradeNumber(scaleMax) // v1.81: the backend names it (the shortest rated area)
  if (given !== null) return Math.max(3, given)
  const tops = (areas ?? []).map((a) => gradeNumber(a.max_grade)).filter((n): n is number => n !== null)
  return Math.max(3, tops.length ? Math.min(...tops) : DEFAULT_MAX_GRADE)
}

/** Where an area sits in grades: its grade plus its progress to the next grade ("below V3" sits between V1 and V2). */
export function gradePosition(grade: string, progress: number | null): number | null {
  const p = Math.max(0, Math.min(1, progress ?? 0))
  if (grade.startsWith('below')) return 1 + p
  const r = gradeRank(grade)
  return r === null ? null : Math.floor(r) + p
}

/** Bar fill 0-1 on the shared scale V1..VX (V1 = empty, VX = full). */
export function barFill(grade: string, progress: number | null, max: number): number {
  const pos = gradePosition(grade, progress)
  return pos === null ? 0 : Math.max(0, Math.min(1, (pos - 1) / (max - 1)))
}

/** Lowest grade first; areas with no grade yet last. Stable: ties keep their order. */
export function sortByGrade<T>(items: T[], gradeOf: (t: T) => string | null | undefined): T[] {
  const key = (t: T) => {
    const g = gradeOf(t)
    const r = g ? (g.startsWith('below') ? 2 : gradeRank(g)) : null
    return r === null ? Infinity : r
  }
  return items.map((t, i) => ({ t, i, k: key(t) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.t)
}

export type Tone = 'success' | 'warning' | 'danger'
/** A grade as a whole number for comparing ("below V3" counts as 2, "V10+" as 10); null when unreadable. */
const whole = (g: string | null | undefined): number | null => {
  if (!g) return null
  if (g.startsWith('below')) return 2
  const r = gradeRank(g)
  return r === null ? null : Math.floor(r)
}
/**
 * Status colour of an area bar by its gap to the estimated boulder grade: at or above = success, one below = warning, two or
 * more below = danger. null (the accent) when either grade is unknown. `words` is the screen-reader text.
 */
export function gapTone(areaGrade: string | null | undefined, overall: string | null | undefined): { tone: Tone; words: string } | null {
  const a = whole(areaGrade)
  const o = whole(overall)
  if (a === null || o === null) return null
  const gap = o - a
  if (gap <= 0) return { tone: 'success', words: 'on target' }
  if (gap === 1) return { tone: 'warning', words: '1 grade below' }
  return { tone: 'danger', words: '2 or more grades below' }
}
