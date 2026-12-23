import { sentenceCase } from './sentence.ts'
import type { Plan, PlanSession, PlanWeek, SessionTypeKey } from './plan.ts'

/** The block: a 9-week cycle since contract v1.63 (8 weeks before): current week, phases, session sizes, the session log and the weekly load. Pure. */

type WeekLike = Pick<PlanWeek, 'phase'> & { kind?: PlanWeek['kind']; week_type?: PlanWeek['week_type'] }
/** The week type: `kind` (v1.64), else `week_type` (v1.63), else undefined (a plan from before: use `phase`). */
const weekKind = (w: WeekLike): PlanWeek['kind'] => w.kind ?? w.week_type

export const BLOCK_WEEKS = 9
/** The length of this plan's block: `cycle_length` (v1.64), `cycle_weeks` (v1.63), else `weeks`, else 8 (a plan stored before v1.63). */
export const blockLength = (block: Plan['block'] | undefined): number => block?.cycle_length ?? block?.cycle_weeks ?? block?.weeks ?? 8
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
 * The current week of the block: 1 + floor((today - started_on) / 7). `over` = the block is finished (past its last week): the
 * plan should be rebuilt (POST /plans). `week` is clamped to 1..length for display. null without a usable `block.started_on`.
 */
export function currentWeek(block: Plan['block'] | undefined, today: Date): { week: number; over: boolean } | null {
  const a = block ? dayNumber(block.started_on) : null
  const b = dayNumber(isoDate(today))
  if (a === null || b === null) return null
  const w = 1 + Math.floor((b - a) / 7)
  const n = blockLength(block)
  return { week: Math.min(n, Math.max(1, w)), over: w > n }
}

/**
 * The short phase name for "Week 3 of 9 · Train". v1.63: from `week_type` (Train / Deload / Breakthrough), never from the
 * week's position. A plan from before has no `week_type`: its old names (Base / Build / Deload / Retest). Both the v1.92 phases
 * (build / deload / retest / breakthrough) and the older 'base' work.
 */
export function phaseName(w: WeekLike): string {
  const k = weekKind(w)
  if (k) return k === 'train' ? 'Train' : k === 'deload' ? 'Deload' : 'Breakthrough'
  return w.phase === 'base' ? 'Base' : w.phase === 'build' ? 'Build' : w.phase === 'deload' ? 'Deload' : w.phase === 'breakthrough' ? 'Breakthrough' : 'Retest'
}
const isBreakthrough = (w: WeekLike): boolean => weekKind(w) === 'breakthrough' || w.phase === 'breakthrough'
/** A deload or retest week is a lighter week: same days, fewer sets. (Breakthrough has its own note.) */
export const isLighter = (w: WeekLike): boolean =>
  !isBreakthrough(w) && (weekKind(w) === 'deload' || w.phase === 'deload' || w.phase === 'retest')
export const BREAKTHROUGH_NOTE = 'Breakthrough week: fewer sessions, full effort on your attempts'
/** The one-line note under a week's heading: breakthrough week, or null (a lighter week has no note). */
export const weekNote = (w: WeekLike): string | null => (isBreakthrough(w) ? BREAKTHROUGH_NOTE : null)

/** Consecutive weeks of one phase, for the bar's labels: Train W1–3, Deload W4, Train W5–7, Deload W8, Breakthrough W9 (by phase). */
export function phaseSpans(weeks: Pick<PlanWeek, 'week' | 'phase'>[]): { phase: PlanWeek['phase']; from: number; to: number }[] {
  const out: { phase: PlanWeek['phase']; from: number; to: number }[] = []
  for (const w of weeks) {
    const last = out[out.length - 1]
    if (last && last.phase === w.phase) last.to = w.week
    else out.push({ phase: w.phase, from: w.week, to: w.week })
  }
  return out
}

/**
 * A stored v1.56 plan may still hold the old `open` session ("Climb with friends, no plan"). It is shown as a normal
 * light session with a prescription, never as "no plan". New plans (v1.58) have a real "Flash and volume" session.
 */
export const LEGACY_OPEN_LINE = 'Easy climbing: flash new problems below your max'
export function displaySession(s: PlanSession): PlanSession {
  return s.kind === 'open' ? { ...s, kind: 'climb', title: 'Easy climbing', size: 'light' } : s
}

/** The weekday of a session: day 1 = Monday. */
export const weekdayOf = (s: Pick<PlanSession, 'day'>): string => WEEKDAYS_SHORT[(s.day - 1 + 7) % 7]
/** Today as 0 = Mon .. 6 = Sun. */
export const todayIndex = (d: Date): number => (d.getDay() + 6) % 7

/**
 * The calendar date of a session: week `week` starts `7 × (week − 1)` days after `started_on`; the session's weekday
 * (0 = Mon .. 6 = Sun) is the first such weekday on or after that week start. null without a valid `started_on`.
 * (Until the backend sends a date per session.)
 */
export function sessionDate(startedOn: string | undefined, week: number, dayIndex: number): Date | null {
  const m = startedOn ? /^(\d{4})-(\d{2})-(\d{2})/.exec(startedOn) : null
  if (!m) return null
  const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 7 * (week - 1))
  const offset = (dayIndex - todayIndex(start) + 7) % 7
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset)
}

/** A session's date: the backend's `date` (v1.61), else computed from the block start (stored plans from before). */
export function sessionDateOf(s: { date?: string; day: number }, startedOn: string | undefined, week: number): Date | null {
  const m = s.date ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s.date) : null
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : sessionDate(startedOn, week, s.day - 1)
}

/** "Started Dec 23" (a day in the past or today) or "Starts Dec 23" (ahead): the exact day picked, else the block's Monday. null without a block. */
export function startLabel(block: Plan['block'] | undefined, today: Date, locale?: string): string | null {
  const iso = block?.picked_on ?? block?.started_on
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${isoDate(d) <= isoDate(today) ? 'Started' : 'Starts'} ${d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}`
}

/** The start dates the backend accepts: today − 63 days .. today + 28 days, as YYYY-MM-DD (for `<input type="date" min max>`). */
export function startBounds(today: Date): { min: string; max: string } {
  const at = (n: number) => isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n))
  return { min: at(-63), max: at(28) }
}

/**
 * The order of a week's days, rest days included: by date (then weekday). In the current week today's day is open (`openDay`);
 * when today has no row (before the block starts) the next upcoming day opens. Any other week: nothing open.
 */
export function orderDays(items: { day: number; iso: string }[], isCurrentWeek: boolean, todayIso: string): { order: number[]; openDay: number | null } {
  const byDate = [...items].sort((a, b) => a.iso.localeCompare(b.iso) || a.day - b.day)
  const order = byDate.map((i) => i.day)
  if (!isCurrentWeek) return { order, openDay: null }
  const open = byDate.find((i) => i.iso === todayIso) ?? byDate.find((i) => i.iso > todayIso)
  return { order, openDay: open?.day ?? null }
}

/** One recovery exercise line "Name: cue, 3 x 12, tempo, daily" as a row: the name, then the rest as the detail line. */
export function splitExercise(line: string): { name: string; detail: string } {
  const i = line.indexOf(':')
  return i > 0 ? { name: sentenceCase(line.slice(0, i).trim()), detail: sentenceCase(line.slice(i + 1).trim()) } : { name: sentenceCase(line.trim()), detail: '' }
}

/** "Monday, Dec 14" (weekday first); today: "Today, Thursday, Dec 18". Without a date: the short weekday ("Mon"), as before. */
export function dayLabel(date: Date | null, dayIndex: number, today: Date, locale?: string): string {
  if (!date) return WEEKDAYS_SHORT[dayIndex]
  const text = `${date.toLocaleDateString(locale, { weekday: 'long' })}, ${date.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}`
  return isoDate(date) === isoDate(today) ? `Today, ${text}` : text
}

/** Rest days of a week as "Tue, Thu" (empty when none). */
export function restDays(sessions: PlanSession[]): string {
  return sessions.filter((s) => s.kind === 'rest').sort((a, b) => a.day - b.day).map(weekdayOf).join(', ')
}

/** v1.71: a rest day's recovery, one group per injury title and phase ("Left ring finger · Protect"), exercises de-duplicated. [] when none. */
export function recoveryGroups(rec: PlanSession['recovery']): { heading: string; exercises: string[] }[] {
  const out: { heading: string; exercises: string[] }[] = []
  for (const r of rec ?? []) {
    const exercises = (r.exercises ?? []).filter((e) => typeof e === 'string' && e.trim() !== '')
    if (exercises.length === 0) continue
    const name = r.title?.trim() || [r.side && r.side !== 'both' ? r.side[0].toUpperCase() + r.side.slice(1) : '', r.area ?? 'Injury'].filter(Boolean).join(' ')
    const heading = r.phase_name ? `${name} · ${r.phase_name}` : name
    const g = out.find((x) => x.heading === heading)
    if (g) g.exercises.push(...exercises.filter((e) => !g.exercises.includes(e)))
    else out.push({ heading, exercises: [...new Set(exercises)] })
  }
  return out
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
/** `areas` is null for a stored v1.56 plan: only a total is known, so the bar has one neutral colour. */
export type WeekLoad = { total: number; areas: Record<LoadArea, number> | null }
/**
 * A week's planned load (v1.57): `load.by_area` in effort-minutes from the backend (planned, not from logs). A stored v1.56
 * plan has a plain number in `load` (size points x volume): one neutral bar. Nothing is derived in the web.
 */
export function weekLoad(w: Pick<PlanWeek, 'load'>): WeekLoad {
  if (w.load && typeof w.load === 'object') {
    const b = w.load.by_area ?? ({} as Record<string, number>)
    return { total: w.load.total, areas: { finger: b.finger ?? 0, pulling: b.pulling ?? 0, power: b.power ?? 0, endurance: b.power_endurance ?? 0, technique: b.technique ?? 0 } }
  }
  return { total: typeof w.load === 'number' ? w.load : 0, areas: null }
}
/** v1.65: the session types of the chart, in the contract's fixed order. Labels are the web's own (plain words). */
export const SESSION_TYPES: { key: SessionTypeKey; label: string }[] = [
  // The ramp order (--c1 strongest .. --c6), ranked by effort-minutes in the plan builder's output; keep fixed (DESIGN.md "Bar chart ramp").
  { key: 'projecting', label: 'Projecting' },
  { key: 'endurance', label: 'Endurance' },
  { key: 'drills', label: 'Drills' },
  { key: 'strength', label: 'Strength' },
  { key: 'hangboard', label: 'Hangboard' },
  { key: 'board', label: 'Board climbing' },
  { key: 'other', label: 'Other' },
]
/** A week's load by session type (v1.65), or null when the API does not send it (or sends nothing above 0): keep the old colours. */
export function weekTypeLoad(w: Pick<PlanWeek, 'load'>): Record<SessionTypeKey, number> | null {
  const bt = w.load && typeof w.load === 'object' ? w.load.by_type : undefined
  if (!bt || typeof bt !== 'object') return null
  const out = {} as Record<SessionTypeKey, number>
  let sum = 0
  for (const t of SESSION_TYPES) {
    const v = bt[t.key]
    out[t.key] = typeof v === 'number' && v > 0 ? v : 0
    sum += out[t.key]
  }
  return sum > 0 ? out : null
}
/**
 * The types of a chart's bars: types with load in any shown week, in the fixed order. Empty without by_type. The labels are the
 * web's own plain words (the API's longer labels, "Finger training (hangboard)", "Strength and core", are not used).
 */
export function typeLegend(weeks: Pick<PlanWeek, 'load'>[]): { key: SessionTypeKey; label: string }[] {
  const used = new Set<SessionTypeKey>()
  for (const w of weeks) {
    const t = weekTypeLoad(w)
    if (!t) continue
    for (const s of SESSION_TYPES) if (t[s.key] > 0) used.add(s.key)
  }
  return SESSION_TYPES.filter((s) => used.has(s.key))
}
/** What the legend lists: the bar types without "Other" (warm-up and the rest). Their load stays in the bars. */
export const legendTypes = (types: { key: SessionTypeKey; label: string }[]) => types.filter((t) => t.key !== 'other')
/**
 * Load change of each week against the previous one, in whole percent: the backend's `load_change_pct` when it sends one
 * (null in week 1); otherwise computed from the totals (null for week 1 or when the previous load is 0).
 */
export function loadChanges(weeks: Pick<PlanWeek, 'load' | 'load_change_pct'>[]): (number | null)[] {
  const totals = weeks.map((w) => weekLoad(w).total)
  return weeks.map((w, i) => {
    if (typeof w.load_change_pct === 'number') return Math.round(w.load_change_pct)
    if (i === 0 || w.load_change_pct === null || totals[i - 1] <= 0) return null
    return Math.round(((totals[i] - totals[i - 1]) / totals[i - 1]) * 100)
  })
}
/**
 * Each week's load against the HIGHEST load of any earlier week, in whole percent (+15 = 15% above your earlier peak).
 * null for week 1 (nothing before it) or when no earlier week has load.
 */
export function loadVsPeak(weeks: Pick<PlanWeek, 'load'>[]): (number | null)[] {
  let peak = 0
  return weeks.map((w) => {
    const t = weekLoad(w).total
    const out = peak > 0 ? Math.round(((t - peak) / peak) * 100) : null
    peak = Math.max(peak, t)
    return out
  })
}
/** "+12%", "−40%", "0%". */
export const changeText = (pct: number): string => (pct > 0 ? `+${pct}%` : pct < 0 ? `−${Math.abs(pct)}%` : '0%')
/** Direction of the change, for a neutral colour (never red or green: a lighter week is not bad). */
export const changeDir = (pct: number): 'up' | 'flat' | 'down' => (pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat')
// ── Retest: before vs after ─────────────────────────────────────────────────────────────────────────────────────

const KG_PER_LB = 0.45359237
/** One strength test value for display: a weighted test is ADDED weight ("+20 lb"), the others the plain number. */
export function testValueText(key: string, kg: number | null | undefined, units: 'metric' | 'imperial', sizeMm?: number | null): string {
  if (typeof kg !== 'number') return 'Not tested'
  if (key === 'finger_1rm_added_kg' || key === 'pullup_1rm_added_kg') {
    const v = Math.round(units === 'imperial' ? kg / KG_PER_LB : kg)
    const text = `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} ${units === 'imperial' ? 'lb' : 'kg'}`
    return key === 'finger_1rm_added_kg' ? `${text} · ${sizeMm ?? 20} mm edge` : text
  }
  if (key === 'campus_level' && sizeMm && sizeMm !== 20) return `${Math.round(kg)} · ${sizeMm} mm rungs`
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
