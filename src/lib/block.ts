import type { Plan, PlanSession, PlanWeek } from './plan.ts'

/** The 8-week block (contract v1.56): current week, phases, session sizes, the session log and the weekly load. Pure. */

export const BLOCK_WEEKS = 8
export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

/** A plan has a block when it carries `weeks` (v1.56). An older plan is one week: `plan.sessions`. */
export const hasBlock = (p: Pick<Plan, 'weeks'>): boolean => Array.isArray(p.weeks) && p.weeks.length > 0

const dayNumber = (iso: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000 : null
}
/** Local calendar date of `d` as YYYY-MM-DD. */
export const isoDate = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * The current week of the block: 1 + floor((today - started_on) / 7). `over` = the block is finished (week 9 or later): the
 * plan should be rebuilt (POST /plans). `week` is clamped to 1..8 for display. null without a usable `block.started_on`.
 */
export function currentWeek(block: Plan['block'] | undefined, today: Date): { week: number; over: boolean } | null {
  const a = block ? dayNumber(block.started_on) : null
  const b = dayNumber(isoDate(today))
  if (a === null || b === null) return null
  const w = 1 + Math.floor((b - a) / 7)
  return { week: Math.min(BLOCK_WEEKS, Math.max(1, w)), over: w > BLOCK_WEEKS }
}

/** The short phase name for "Week 3 of 8 · Base". */
export function phaseName(w: Pick<PlanWeek, 'phase'>): string {
  return w.phase === 'base' ? 'Base' : w.phase === 'build' ? 'Build' : w.phase === 'deload' ? 'Deload' : 'Retest'
}
/** A deload or retest week is a lighter week: same days, fewer sets. */
export const isLighter = (w: Pick<PlanWeek, 'phase'>): boolean => w.phase === 'deload' || w.phase === 'retest'
export const LIGHTER_NOTE = 'Lighter week: same days, fewer sets'

/** Consecutive weeks of one phase, for the bar's labels: Base W1–3, Deload W4, Build W5–7, Retest W8. */
export function phaseSpans(weeks: Pick<PlanWeek, 'week' | 'phase'>[]): { phase: PlanWeek['phase']; from: number; to: number }[] {
  const out: { phase: PlanWeek['phase']; from: number; to: number }[] = []
  for (const w of weeks) {
    const last = out[out.length - 1]
    if (last && last.phase === w.phase) last.to = w.week
    else out.push({ phase: w.phase, from: w.week, to: w.week })
  }
  return out
}

export const SIZE_LABEL = { big: 'Big', medium: 'Medium', light: 'Light' } as const
/** "Big session" etc.; null when the session has no size (a rest day, an older plan). */
export const sizeLabel = (s: Pick<PlanSession, 'size'>): string | null => (s.size ? `${SIZE_LABEL[s.size]} session` : null)
/** The weekday of a session: day 1 = Monday. */
export const weekdayOf = (s: Pick<PlanSession, 'day'>): string => WEEKDAYS_SHORT[(s.day - 1 + 7) % 7]
/** Today as 0 = Mon .. 6 = Sun. */
export const todayIndex = (d: Date): number => (d.getDay() + 6) % 7

/** Rest days of a week as "Tue, Thu" (empty when none). */
export function restDays(sessions: PlanSession[]): string {
  return sessions.filter((s) => s.kind === 'rest').sort((a, b) => a.day - b.day).map(weekdayOf).join(', ')
}

// ── Planned load by area (the block chart) ─────────────────────────────────────────────────────────────────────

export type LoadArea = 'finger' | 'pulling' | 'power' | 'endurance' | 'technique'
export const LOAD_AREAS: { key: LoadArea; label: string }[] = [
  { key: 'finger', label: 'Finger strength' },
  { key: 'pulling', label: 'Pulling strength' },
  { key: 'power', label: 'Power' },
  { key: 'endurance', label: 'Power endurance' },
  { key: 'technique', label: 'Technique + core' },
]
/** Which area an exercise trains (by id). Unknown ids count as technique + core. Prefer the backend's per-area load once it sends one. */
const AREA_OF: Record<string, LoadArea> = {
  hangboard: 'finger',
  dead_hangs: 'finger',
  board_climbing: 'finger',
  limit_crimp: 'finger',
  retest_finger: 'finger',
  weighted_pullups: 'pulling',
  light_weighted_pullups: 'pulling',
  pullups: 'pulling',
  lockoffs: 'pulling',
  scap_pulls: 'pulling',
  retest_pullup: 'pulling',
  retest_pullups_max: 'pulling',
  projecting: 'power',
  limit_moves: 'power',
  campus_ladders: 'power',
  dyno_practice: 'power',
  four_by_four: 'endurance',
  six_in_six: 'endurance',
  interval_boulders: 'endurance',
}
export const areaOfExercise = (id: string): LoadArea => AREA_OF[id] ?? 'technique'

const SIZE_POINTS = { big: 3, medium: 2, light: 1 } as const
export type WeekLoad = { total: number; areas: Record<LoadArea, number> }
/**
 * A week's planned load split by area. Each session weighs its size points (big 3, medium 2, light 1) times the week's
 * volume (the backend's own `week.load`, so the bar heights match it); the session's share goes to the areas of its
 * exercises in proportion to their sets. A session without exercises (the open session) counts as technique.
 */
export function weekLoad(w: Pick<PlanWeek, 'volume' | 'sessions'>): WeekLoad {
  const areas: Record<LoadArea, number> = { finger: 0, pulling: 0, power: 0, endurance: 0, technique: 0 }
  let total = 0
  for (const s of w.sessions) {
    if (s.kind === 'rest') continue
    const pts = (s.size ? SIZE_POINTS[s.size] : 2) * (w.volume || 1)
    total += pts
    const weights = s.blocks.map((b) => ({ a: areaOfExercise(b.exercise_id), n: Math.max(1, Number(b.sets) || 1) }))
    const sum = weights.reduce((t, x) => t + x.n, 0)
    if (sum === 0) areas.technique += pts
    else for (const x of weights) areas[x.a] += (pts * x.n) / sum
  }
  return { total, areas }
}
/** Load change of each week against the previous one, in whole percent (null for week 1 or when the previous load is 0). */
export function loadChanges(loads: { total: number }[]): (number | null)[] {
  return loads.map((l, i) => (i === 0 || loads[i - 1].total <= 0 ? null : Math.round(((l.total - loads[i - 1].total) / loads[i - 1].total) * 100)))
}
/** "+12%", "−40%", "0%". */
export const changeText = (pct: number): string => (pct > 0 ? `+${pct}%` : pct < 0 ? `−${Math.abs(pct)}%` : '0%')
/** Green when the load grows by 10% or less (or drops), pink above. */
export const changeIsHigh = (pct: number): boolean => pct > 10
/** "Dec 14": the Monday of week `n` of a block that started on `startedOn` (YYYY-MM-DD); null without a usable date. */
export function weekStartLabel(startedOn: string | undefined, n: number, locale?: string): string | null {
  const m = startedOn ? /^(\d{4})-(\d{2})-(\d{2})/.exec(startedOn) : null
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 7 * (n - 1))
  return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })
}

// ── Retest: before vs after ─────────────────────────────────────────────────────────────────────────────────────

const KG_PER_LB = 0.45359237
/** One strength test value for display: a weighted test is ADDED weight ("+20 lb"), the others the plain number. */
export function testValueText(key: string, kg: number | null | undefined, units: 'metric' | 'imperial'): string {
  if (typeof kg !== 'number') return 'Not tested'
  if (key === 'finger_1rm_added_kg' || key === 'pullup_1rm_added_kg') {
    const v = Math.round(units === 'imperial' ? kg / KG_PER_LB : kg)
    return `${v > 0 ? '+' : ''}${v} ${units === 'imperial' ? 'lb' : 'kg'}`
  }
  if (key === 'pullups_max') return String(Math.round(kg))
  return String(Math.round(kg))
}
/** Which retest tests changed: for each key, before and after, and whether it moved (null = not comparable). */
export function retestRows(
  tests: string[],
  before: Record<string, number | string | null> | null | undefined,
  after: Record<string, number | string | null> | null | undefined,
): { key: string; before: number | null; after: number | null; delta: number | null }[] {
  const n = (v: unknown) => (typeof v === 'number' ? v : null)
  return tests.map((key) => {
    const b = n(before?.[key])
    const a = n(after?.[key])
    return { key, before: b, after: a, delta: a !== null && b !== null ? a - b : null }
  })
}
/** True once the profile was tested after the baseline (a newer `tested_at`), even when the numbers did not change. */
export const retestDone = (before: Record<string, number | string | null> | null | undefined, after: Record<string, number | string | null> | null | undefined): boolean => {
  const a = typeof after?.tested_at === 'string' ? after.tested_at : null
  const b = typeof before?.tested_at === 'string' ? before.tested_at : null
  return a !== null && a !== b
}
