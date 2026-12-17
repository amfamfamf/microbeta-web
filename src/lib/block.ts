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

// ── Session log (table `session_logs`) ──────────────────────────────────────────────────────────────────────────

export type LogStatus = 'done' | 'skipped'
export type Felt = 'easy' | 'ok' | 'hard'
export interface SessionLogRow {
  plan_id?: string
  week: number
  session_index: number
  status: LogStatus
  rpe?: number | null
  felt: Felt | null
  logged_at?: string
}
export const FELT_LABEL: Record<Felt, string> = { easy: 'Easy', ok: 'OK', hard: 'Hard' }
export const logKey = (week: number, sessionIndex: number) => `${week}:${sessionIndex}`

/** The newest log per (week, session) wins (logs of earlier plans in the same block count). */
export function latestLogs(rows: SessionLogRow[]): Map<string, SessionLogRow> {
  const out = new Map<string, SessionLogRow>()
  for (const r of [...rows].sort((a, b) => (a.logged_at ?? '').localeCompare(b.logged_at ?? ''))) out.set(logKey(r.week, r.session_index), r)
  return out
}

/** Done / Skipped taps: tapping the status that is already on keeps it (use Undo to take it back). Skipped drops the feeling. */
export function applyStatus(prev: SessionLogRow | undefined, week: number, sessionIndex: number, status: LogStatus): SessionLogRow {
  return { ...prev, week, session_index: sessionIndex, status, felt: status === 'done' ? (prev?.felt ?? null) : null }
}
export const applyFelt = (prev: SessionLogRow, felt: Felt): SessionLogRow => ({ ...prev, status: 'done', felt })

// ── Weekly load (GET /plans/load) ───────────────────────────────────────────────────────────────────────────────

export interface LoadWeek {
  week: number
  planned: number
  done: number
  skipped: number
  load: number
  spike: boolean
}
export const SPIKE_NOTE = 'This week is much harder than the last two. Keep the next one lighter.'

/** Bar heights as 0..1 of the tallest planned or actual load (so planned and done share one scale). */
export function loadScale(weeks: LoadWeek[]): { week: number; planned: number; load: number; spike: boolean }[] {
  const max = Math.max(0.0001, ...weeks.map((w) => Math.max(w.planned, w.load)))
  return weeks.map((w) => ({ week: w.week, planned: w.planned / max, load: w.load / max, spike: w.spike }))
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
