/**
 * "Rank up!": an area's grade went UP between the grades before editing the strength data and after saving. Pure and
 * node-tested. Grades are the backend's strings: "below V3", "V3".."V12", then the top label of the longest band table ("V10+", "V11+", "V13+"). Nothing sensitive is stored.
 */
export const gradeRank = (g: string): number | null => {
  if (g.startsWith('below')) return 2
  const m = /^V(\d+)(\+?)$/.exec(g)
  return m ? Number(m[1]) + (m[2] ? 0.5 : 0) : null
}

export interface RankUp {
  area: string
  from: string
  to: string
  /** 0-100 (share of climbers the user is stronger than) when the backend sent one for the new grade; else absent. */
  percentile?: number
  /** Ring fill (0-1) before and after, when known: the sweep starts at `fromFill`, and after the roll the ring restarts at `toFill`. */
  fromFill?: number
  toFill?: number
}

/**
 * The areas whose grade INCREASED. Skipped: a decrease, no change, a first-ever entry (the area had no grade before), and
 * a grade it cannot read. Order = the order of `next`.
 */
export function rankUps(prev: Record<string, string> | null | undefined, next: Record<string, string> | null | undefined, percentiles?: Record<string, number> | null, fills?: { before?: Record<string, number> | null; after?: Record<string, number> | null }): RankUp[] {
  if (!prev || !next) return []
  const out: RankUp[] = []
  for (const [area, to] of Object.entries(next)) {
    const from = prev[area]
    if (from === undefined) continue // first entry: nothing to rank up from
    const a = gradeRank(from)
    const b = gradeRank(to)
    if (a !== null && b !== null && b > a) out.push({ area, from, to, ...(validPct(percentiles?.[area]) ? { percentile: percentiles![area] } : {}), ...(fills?.before?.[area] !== undefined ? { fromFill: fills.before[area] } : {}), ...(fills?.after?.[area] !== undefined ? { toFill: fills.after[area] } : {}) })
  }
  return out
}

/** A usable percentile: a finite number from 0 to 100. Nothing else is ever shown. */
export const validPct = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100

/** The area percentiles of a score response, by area key (only valid numbers). */
export const areaPercentiles = (e: { areas: { area: string; percentile?: number | null }[] } | null | undefined): Record<string, number> =>
  Object.fromEntries((e?.areas ?? []).filter((a) => validPct(a.percentile)).map((a) => [a.area, a.percentile as number]))

/** The rank-up headline line: the percentile line only with a real number, else the grade line. */
export const rankLine = (areaLabel: string, grade: string, pct?: number | null): string => (validPct(pct) ? `You're now mogging ${Math.round(pct)}% of climbers.` : `${areaLabel} is now ${grade}`)

/** The area grades of a score response, by area key. */
export const areaGrades = (e: { areas: { area: string; grade: string }[] } | null | undefined): Record<string, string> =>
  Object.fromEntries((e?.areas ?? []).map((a) => [a.area, a.grade]))

/** The key of the overall estimated boulder grade in the grades maps (an area key can never be this). */
export const OVERALL = 'overall'

/** Area grades plus the overall estimated boulder grade last, so its rank-up page comes after the areas'. */
export const gradesWithOverall = (e: { grade?: string | null; areas: { area: string; grade: string }[] } | null | undefined): Record<string, string> => ({
  ...areaGrades(e),
  ...(e && typeof e.grade === 'string' && e.grade ? { [OVERALL]: e.grade } : {}),
})

// The queue the overlay shows (one store for the whole app; set when the user leaves the strength data).
let queue: RankUp[] = []
const subs = new Set<() => void>()
export const rankStore = {
  get: () => queue,
  subscribe(f: () => void) {
    subs.add(f)
    return () => void subs.delete(f)
  },
  push(ups: RankUp[]) {
    if (ups.length === 0) return
    queue = ups
    subs.forEach((f) => f())
  },
  clear() {
    if (queue.length === 0) return
    queue = []
    subs.forEach((f) => f())
  },
}
