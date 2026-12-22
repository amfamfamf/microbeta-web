import { gradeRank } from './rankUp.ts'

/**
 * Profile bars: every area on ONE grade scale V1..VX, where X is the smallest max grade of the areas (so every bar can reach
 * the end). The bar says "how strong in grades"; the ring next to each test group says "how far to the next grade".
 */
/** The scale used when the backend sends no per-area `max_grade`: the scale used before BE sends `scale_max_grade` (4x4 now tops at V13+, campus 30 mm at V12+). */
export const DEFAULT_MAX_GRADE = 10

/** The whole number of a grade label ("V13+" = 13); null for "below ..." or text it cannot read. */
export const gradeNumber = (g: unknown): number | null => {
  if (typeof g !== 'string') return null
  const m = /^V(\d+)\+?$/.exec(g.trim())
  return m ? Number(m[1]) : null
}

/** Test key whose own ladder ends at V12+ (30 mm rungs). */
const CAMPUS_30 = 'campus_30_level'
/** The top grade of one area. Until BE v1.85, a Power area with campus 30 mm entered reports V12+; campus 20 mm reaches V13+, so Power counts as V13+ then. */
const areaTop = (a: { area?: string; max_grade?: string | null; tests?: string[] }): number | null => {
  if (a.area === 'power' && a.tests?.includes(CAMPUS_30)) return 13
  return gradeNumber(a.max_grade)
}

/**
 * X of the shared scale V1..VX: the smallest top grade among the areas (every bar can reach the end). Without areas, the
 * backend's `scale_max_grade`; else the default. At least V3. The scale is read from the areas first, so a 30 mm campus
 * result alone does not shorten it (V13+ = 13, 12 sections).
 */
export function sharedMax(areas: { area?: string; max_grade?: string | null; tests?: string[] }[] | undefined | null, scaleMax?: string | null): number {
  const tops = (areas ?? []).map(areaTop).filter((n): n is number => n !== null)
  if (tops.length) return Math.max(3, Math.min(...tops))
  const given = gradeNumber(scaleMax)
  return Math.max(3, given ?? DEFAULT_MAX_GRADE)
}

/** Where an area sits in grades: its grade plus its progress to the next grade ("below V3" sits between V1 and V2). */
export function gradePosition(grade: string, progress: number | null): number | null {
  const p = Math.max(0, Math.min(1, progress ?? 0))
  if (grade.startsWith('below')) return 1 + p
  const r = gradeRank(grade)
  return r === null ? null : Math.floor(r) + p
}

/** Bar fill 0-1 on the shared scale: VX sections, one per grade V1..VX. A grade fills its own section (V5 = 5 of 13), progress fills part of the next. */
export function barFill(grade: string, progress: number | null, max: number): number {
  const pos = gradePosition(grade, progress)
  return pos === null ? 0 : Math.max(0, Math.min(1, pos / max))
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
