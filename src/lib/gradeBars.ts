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

/** The whole grade of an area as a number ("V4" = 4, "V13+" = 13, "below V3" = 2); null when unreadable. */
export function gradeSections(grade: string): number | null {
  if (grade.startsWith('below')) return 2
  const r = gradeRank(grade)
  return r === null ? null : Math.floor(r)
}

/** Bar fill 0-1 on the shared scale: VX sections, one per grade. A grade fills exactly its own whole sections (V5 = 5 of 13). Progress to the next grade is NOT shown here (only in the rings). */
export function barFill(grade: string, max: number): number {
  const n = gradeSections(grade)
  return n === null ? 0 : Math.max(0, Math.min(1, n / max))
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

/**
 * THE area order, shared by the profile bars and the Edit strength data sections: lowest grade first, unrated last, ties keep the
 * `keys` order (TEST_AREAS). One function so the two pages cannot differ.
 */
export function areaOrder<K extends string>(keys: readonly K[], rated: readonly { area: string; grade: string }[] | undefined | null): K[] {
  return sortByGrade([...keys], (k) => rated?.find((x) => x.area === k)?.grade)
}

/**
 * The section order of Edit strength data, FROZEN for the visit (the page must not re-sort under the user's fingers). Pass the order so far
 * (null at mount): once set it never changes. With nothing set: the user has touched a field -> the standard order (the first score came
 * too late to apply); else the first estimate with areas -> `areaOrder` (a cached one at mount, or the first fresh score); else null (wait).
 */
export function nextFrozenOrder<K extends string>(frozen: readonly K[] | null, keys: readonly K[], rated: readonly { area: string; grade: string }[] | undefined | null, touched: boolean): K[] | null {
  if (frozen) return [...frozen]
  if (touched) return [...keys]
  if (rated && rated.length > 0) return areaOrder(keys, rated)
  return null
}

export interface OrderState<K extends string> { visit: string | undefined; order: K[] | null; touched: boolean }
/**
 * One step of the frozen order for a render: the state to keep (same object when nothing changes). A new `visit` (the route's section
 * changed, the page mounted again) starts over from the current estimate; within a visit the order, once set, never changes.
 */
export function stepOrder<K extends string>(state: OrderState<K> | null, visit: string | undefined, keys: readonly K[], rated: readonly { area: string; grade: string }[] | undefined | null): OrderState<K> {
  if (!state || state.visit !== visit) return { visit, order: nextFrozenOrder(null, keys, rated, false), touched: false }
  if (state.order) return state
  const first = nextFrozenOrder(null, keys, rated, state.touched)
  return first ? { ...state, order: first } : state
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
