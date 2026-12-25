/**
 * Recovery (contract v1.38): free-text injuries, confirmed fields, and a phased recovery plan per injury. Pure (no
 * supabase, no env), node-tested: labels, the confirm-step draft, the phase stepper state and the check logic. The
 * server is the judge (it refuses "next" with 409 checks_not_done); the web mirrors the rule so the button is honest.
 */

/** v1.45: injuries are free text (the title is the body part). `area` is only read from old rows; the web never sends it. */
export type Area = string
export const SIDES = ['left', 'right', 'both'] as const
export type Side = (typeof SIDES)[number]
export const SEVERITIES = ['mild', 'moderate', 'severe', 'unknown'] as const
export type Severity = (typeof SEVERITIES)[number]
export const STATUSES = ['current', 'past'] as const
export type InjuryStatus = (typeof STATUSES)[number]

export const SIDE_LABEL: Record<Side, string> = { left: 'Left', right: 'Right', both: 'Both' }
export const SEVERITY_LABEL: Record<Severity, string> = { mild: 'Mild', moderate: 'Moderate', severe: 'Severe', unknown: 'Not sure' }
export const STATUS_LABEL: Record<InjuryStatus, string> = { current: 'Hurts now', past: 'Healed' }

export const TEXT_MAX = 1000
export const TITLE_MAX = 40
export const STORY_MAX = 160
export const MOVEMENTS_MAX = 200
export const RED_FLAG_TEXT = 'Do not train this yet.'

export interface Injury {
  id: string
  text: string
  title: string
  story: string | null
  area: Area
  side: Side | null
  severity: Severity
  movements: string | null
  status: InjuryStatus
  confirmed_at: string
  created_at: string
  updated_at: string
}

export interface Phase {
  name: string
  weeks: string
  do: string[]
  /** Free text from the LLM (general advice). Never shown: the UI lists `avoid_exercises` instead. */
  avoid: string[]
  /** v1.93: the training exercises held back in this phase, most demanding first (also on old stored plans). Missing or empty: hide the block. */
  avoid_exercises?: { exercise_id: string; text: string }[]
  prevention: string[]
  checks: string[]
  /** v1.65: days parsed from `weeks` (week N = days 7(N-1)..7N); `max_days` null = open end ("Weeks 5–6+"). Both null/missing = unknown. */
  /** v1.80: the shortest and longest this phase usually takes, whole weeks 1-12 (min <= max). New plans only; absent on stored plans. */
  min_weeks?: number | null
  max_weeks?: number | null
  min_days?: number | null
  max_days?: number | null
}

/** v1.65: days left in the current phase. `max` null = open-ended. */
export interface DaysToNext {
  min: number
  max: number | null
}

export interface RecoveryPlanRow {
  id: string
  injury_id: string
  plan: { title: string; story: string | null; phases: Phase[] }
  phase_index: number
  checks_done: number[][]
  red_flag: boolean
  red_flag_text: string | null
  disclaimer: string
  text_source: 'llm' | 'template'
  /** v1.65: when the current phase began (ISO), null = unknown (older plans, red-flag plans). Missing until the migration is applied. */
  phase_started_at?: string | null
  /** v1.65: in the POST/PATCH response only (not a column). */
  days_to_next_phase?: DaysToNext | null
  created_at: string
  updated_at: string
}

/** POST /injuries/extract → 200. Every field may be null (unsure, or source "none" when the model failed). */
/** One injury read from the user's words (POST /injuries/extract, v1.43: a list; v1.45: one per body part, `complete` = title is set). */
export interface ExtractedItem {
  /** Deprecated (v1.45): always "other". Ignored. */
  area?: Area | null
  side: Side | null
  severity: Severity | null
  movements: string | null
  status: InjuryStatus | null
  title: string | null
  story: string | null
  red_flag?: boolean
  complete?: boolean
}

export interface Extracted {
  /** v1.43: every injury found, in order. Absent in the old shape: the top-level fields are one injury. */
  injuries?: ExtractedItem[]
  area?: Area | null
  side: Side | null
  severity: Severity | null
  movements: string | null
  status: InjuryStatus | null
  title: string | null
  story: string | null
  red_flag: boolean
  source: 'llm' | 'none'
}

/** The confirm step's editable fields. `null` = not picked yet. */
export interface Draft {
  text: string
  title: string
  story: string | null
  side: Side | null
  severity: Severity | null
  movements: string
  status: InjuryStatus | null
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null

/** The draft from the user's words and the extract answer. Unknown values become "not picked"; text is clipped. */
export function draftFromExtract(text: string, x: Partial<Extracted> | null): Draft {
  const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  return {
    text: text.trim().slice(0, TEXT_MAX),
    title: s(x?.title, TITLE_MAX),
    story: s(x?.story, STORY_MAX) || null,
    side: oneOf(SIDES, x?.side),
    severity: oneOf(SEVERITIES, x?.severity),
    movements: s(x?.movements, MOVEMENTS_MAX),
    status: oneOf(STATUSES, x?.status) ?? 'current',
  }
}

export function draftFromInjury(i: Injury): Draft {
  return { text: i.text, title: i.title, story: i.story, side: i.side, severity: i.severity, movements: i.movements ?? '', status: i.status }
}

/** The extract response as drafts: the new list, or (old shape) the top-level fields as a list of one. */
export interface ReadExtract {
  drafts: Draft[]
  redFlag: boolean
  /** Nothing could be read: Confirm shows the "could not read" line. */
  unread: boolean
  /** Confident and complete: save them and go straight to the plans, no Confirm. */
  auto: boolean
}

export function readExtract(text: string, x: Extracted): ReadExtract {
  const top: ExtractedItem = { ...x, complete: !!x.title?.trim() }
  const items: ExtractedItem[] = Array.isArray(x.injuries) ? x.injuries : x.source === 'none' && !x.title ? [] : [top]
  const drafts = items.map((i) => draftFromExtract(text, i))
  const redFlag = x.red_flag === true || items.some((i) => i.red_flag === true)
  const auto =
    x.source === 'llm' && !redFlag && drafts.length > 0 && items.every((i, n) => i.complete === true && draftMissing(drafts[n]).length === 0)
  return { drafts: drafts.length ? drafts : [draftFromExtract(text, null)], redFlag, unread: items.length === 0 || x.source === 'none', auto }
}

/** The words are the same as the ones the plans were made from (a resave would do nothing). */
export const sameWords = (a: string, b: string) => a.trim() !== '' && a.trim() === b.trim()

/** What the confirm step still needs before "Make my recovery plan" (in screen order); empty = ready. */
export function draftMissing(d: Draft): string[] {
  const out: string[] = []
  if (!d.title.trim()) out.push('the body part')
  if (!d.severity) out.push('how bad it is')
  if (!d.status) out.push('now or healed')
  return out
}

/** The POST /injuries body. Call only when `draftMissing` is empty. */
export function injuryBody(d: Draft) {
  return {
    text: d.text,
    title: d.title.trim().slice(0, TITLE_MAX),
    story: d.story,
    side: d.side,
    severity: d.severity as Severity,
    movements: d.movements.trim() ? d.movements.trim().slice(0, MOVEMENTS_MAX) : null,
    status: d.status as InjuryStatus,
  }
}

/** The fields that changed (the PATCH body); empty object = nothing to send. */
export function injuryPatch(before: Injury, d: Draft): Partial<ReturnType<typeof injuryBody>> {
  const after = injuryBody(d)
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(after) as (keyof typeof after)[]) if ((before[k] ?? null) !== (after[k] ?? null)) out[k] = after[k]
  return out
}

/** A PATCH of these fields leaves the plan as it was: the web offers a new plan. */
export const PLAN_FIELDS = ['text', 'title', 'side', 'severity', 'movements'] as const
export const changesPlan = (patch: object) => PLAN_FIELDS.some((k) => k in patch)

// ── The phase stepper ────────────────────────────────────────────────────────────────────────────────────────────

export type StepState = 'done' | 'current' | 'future'

export const isDone = (r: RecoveryPlanRow) => !r.red_flag && r.plan.phases.length > 0 && r.phase_index >= r.plan.phases.length

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * ONE source for a phase's length, in days: the backend's `min_weeks` / `max_weeks` (v1.80) first, else the free-text `weeks`
 * ("Weeks 4–6" = 3 weeks long, "Weeks 5–6+" = 2+ weeks, open end `max` null). null when neither can be read. `min_days` / `max_days`
 * (v1.65) are NOT used: they are the phase's position on the plan's calendar (week N = days 7(N-1)..7N), not its length.
 */
export function phaseSpanDays(phase: { weeks?: string; min_weeks?: number | null; max_weeks?: number | null }): { min: number; max: number | null } | null {
  const lo = phase.min_weeks
  const hi = phase.max_weeks
  if (Number.isInteger(lo) && Number.isInteger(hi) && lo! >= 1 && hi! >= lo!) return { min: lo! * 7, max: hi! * 7 }
  const m = /^\s*weeks?\s+(\d+)(?:\s*[–—-]\s*(\d+))?\s*(\+)?\s*$/i.exec(phase.weeks ?? '')
  if (!m) return null
  const from = Number(m[1])
  const to = m[2] === undefined ? undefined : Number(m[2])
  if (to !== undefined && to < from) return null
  const n = to === undefined ? (m[3] ? from : 1) : to - from + 1
  return { min: n * 7, max: m[3] ? null : n * 7 }
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
/**
 * A span of days as text, in WEEKS ("2 weeks", "2-5 weeks", "6-8 weeks", "2+ weeks"); in days only under one week ("5 days",
 * "3-5 days"). Weeks are rounded and never 0 in a range. `max` null = open end ("2+ weeks"). null when `min` is unusable.
 */
export function spanText(min: number | null | undefined, max: number | null | undefined): string | null {
  if (!isInt(min) || min < 0) return null
  if (max === null || max === undefined) return min < 7 ? `${plural(Math.max(1, Math.round(min)), 'day')}+` : `${Math.max(1, Math.round(min / 7))}+ weeks`
  if (!isInt(max) || max < min) return null
  if (max < 7) {
    const lo = Math.max(1, Math.round(min))
    const hi = Math.max(lo, Math.round(max))
    return lo === hi ? plural(hi, 'day') : `${lo}-${hi} days`
  }
  const hi = Math.max(1, Math.round(max / 7))
  const lo = Math.min(hi, Math.max(1, Math.round(min / 7)))
  return lo === hi ? plural(hi, 'week') : `${lo}-${hi} weeks`
}

/**
 * v1.65: days left in the current phase, or null when unknown (nothing is guessed). Counted from `phase_started_at` against the SAME
 * span as the phase length (`phaseSpanDays`: min/max weeks, else the weeks text), so "usually takes" and "next phase in about" agree; if
 * that is unreadable, against `min_days` / `max_days`; else the API's own `days_to_next_phase`. null for Done and red flag.
 */
export function daysToNextPhase(r: RecoveryPlanRow, now: Date = new Date()): DaysToNext | null {
  if (r.red_flag || isDone(r)) return null
  const phase = r.plan.phases[r.phase_index]
  const started = r.phase_started_at ? Date.parse(r.phase_started_at) : NaN
  if (phase && Number.isFinite(started)) {
    const spent = Math.max(0, Math.floor((now.getTime() - started) / 86_400_000))
    const span = phaseSpanDays(phase)
    if (span) return { min: Math.max(0, span.min - spent), max: span.max === null ? null : Math.max(0, span.max - spent) }
    if (isInt(phase.min_days)) return { min: Math.max(0, phase.min_days - spent), max: isInt(phase.max_days) ? Math.max(0, phase.max_days - spent) : null }
  }
  const d = r.days_to_next_phase
  return d && isInt(d.min) ? { min: d.min, max: isInt(d.max) ? d.max : null } : null
}

/** "About 2-5 weeks to next phase" (weeks; days only under a week). null (show nothing) when the estimate is unknown. */
export function nextPhaseText(d: DaysToNext | null): string | null {
  if (!d) return null
  const UP = 'The usual time for this phase is up'
  if (d.max === null) return d.min > 0 ? `About ${spanText(d.min, null)} to next phase` : UP
  if (d.max <= 0) return UP
  if (d.min <= 0) return `Up to ${spanText(d.max, d.max)} to next phase`
  return `About ${spanText(d.min, d.max)} to next phase`
}

/** The length of a phase for a card and the phase header: "2 weeks", "2-5 weeks", "2+ weeks", "5 days". Text it cannot read is returned as it came. */
export function phaseLength(weeks: string, range?: { min_weeks?: number | null; max_weeks?: number | null }): string {
  const span = phaseSpanDays({ weeks, ...range })
  return (span && spanText(span.min, span.max)) ?? weeks
}

/** One step per phase, then "Done". Steps before `phase_index` are done; the one at it is current. */
export function steps(r: RecoveryPlanRow): { name: string; weeks: string; state: StepState }[] {
  const list = r.plan.phases.map((p) => ({ name: p.name, weeks: phaseLength(p.weeks, p) }))
  list.push({ name: 'Done', weeks: 'Full climbing' })
  return list.map((s, i) => ({ ...s, state: i < r.phase_index ? 'done' : i === r.phase_index ? 'current' : 'future' }))
}

/** "Phase 2 of 4 · Load it slowly", or "Done · Full climbing". */
export function stepLabel(r: RecoveryPlanRow, i = r.phase_index): string {
  const n = r.plan.phases.length
  if (i >= n) return 'Done · Full climbing'
  return `Phase ${i + 1} of ${n} · ${r.plan.phases[i].name}`
}

/** The toast after a tap on a phase card: "Moved to phase 2 of 4", or "Moved to Done" past the last phase. */
export function movedText(r: RecoveryPlanRow, to: number): string {
  const n = r.plan.phases.length
  return to >= n ? 'Moved to Done · Full climbing' : `Moved to phase ${to + 1} of ${n}`
}

/** The phase a tap on card `i` moves to, or null when nothing should happen (the current card, a red flag, no phases). */
export function tapTarget(r: RecoveryPlanRow, i: number): number | null {
  const n = r.plan.phases.length
  if (r.red_flag || n === 0 || i < 0 || i > n) return null
  return i === Math.min(r.phase_index, n) ? null : i
}

/** The ticked checks of phase `i` (missing or bad entries count as none). */
export function ticked(r: RecoveryPlanRow, i: number): number[] {
  const a = r.checks_done?.[i]
  return Array.isArray(a) ? a.filter((x) => Number.isInteger(x)) : []
}

/** "Move to next phase" is always on while there is a phase (checks are optional; a red flag turns it off). */
export function canAdvance(r: RecoveryPlanRow): boolean {
  if (r.red_flag || isDone(r)) return false
  const phase = r.plan.phases[r.phase_index]
  if (!phase) return false
  return true
}

export const canGoBack = (r: RecoveryPlanRow) => !r.red_flag && r.phase_index > 0

/** checks_done with check `k` of phase `i` flipped: one sorted array per phase, only indexes that exist. */
export function toggleCheck(r: RecoveryPlanRow, i: number, k: number): number[][] {
  return r.plan.phases.map((p, j) => {
    const set = new Set(ticked(r, j).filter((x) => x >= 0 && x < p.checks.length))
    if (j === i) {
      if (set.has(k)) set.delete(k)
      else if (k >= 0 && k < p.checks.length) set.add(k)
    }
    return [...set].sort((a, b) => a - b)
  })
}

/** How a card is drawn: the red-flag card, the done view, or a phase (read-only when it is not the current one). */
export function viewOf(r: RecoveryPlanRow, picked: number | null): { kind: 'red_flag' } | { kind: 'done'; readOnly: boolean } | { kind: 'phase'; index: number; readOnly: boolean } {
  if (r.red_flag || r.plan.phases.length === 0) return { kind: 'red_flag' }
  const n = r.plan.phases.length
  const i = picked === null ? Math.min(r.phase_index, n) : Math.max(0, Math.min(picked, n))
  const readOnly = i !== Math.min(r.phase_index, n)
  return i >= n ? { kind: 'done', readOnly } : { kind: 'phase', index: i, readOnly }
}

// ── Errors (every message says what to do next) ─────────────────────────────────────────────────────────────────

export function recoveryError(status: number, detail: string | undefined): string {
  if (status === 0) return 'Could not reach the server. Check your connection, then try again.'
  if (status === 401) return 'Your sign-in expired. Sign out, sign in again, then try again.'
  if (status === 403) return 'Your account is not on the invite list yet. Ask the owner for an invite.'
  if (detail === 'plan_limit' || status === 429) return 'You reached today’s limit for recovery plans. Try again tomorrow.'
  if (detail === 'too_many_injuries') return 'You have 20 injuries saved. Delete one you no longer need, then try again.'
  if (detail === 'checks_not_done') return 'Tick every check for this phase first.'
  if (detail === 'changed_meanwhile') return 'This plan changed on another screen. We loaded the latest version.'
  if (detail === 'injury_not_found' || detail === 'plan_not_found') return 'We could not find this injury. Reload the page.'
  if (detail === 'bad_text') return 'Write between 1 and 1,000 characters.'
  if (detail?.startsWith('bad_')) return 'Some details were not accepted. Check them, then try again.'
  return `The server had a problem (${status}). Wait a minute, then try again.`
}

/**
 * How healed an injury is, 0..1: finished phases / phases (the checks are plain bullets now, nothing is ticked). 1 = healed
 * (status `past`, or every phase done). null = no plan yet (nothing to measure), so the tab shows no bar.
 */
export function healProgress(injury: Pick<Injury, 'status'>, plan: RecoveryPlanRow | undefined): number | null {
  if (injury.status === 'past') return 1
  if (!plan || plan.red_flag || plan.plan.phases.length === 0) return null
  const n = plan.plan.phases.length
  if (plan.phase_index >= n) return 1
  return plan.phase_index / n
}

/**
 * The status colour of the healing bar and its words. Phase p of n: p = 1 is danger; the last two phases are success; any
 * phase between is warning (with 2 phases or fewer: the first is danger, the last success). Healed (status `past`, or every
 * phase done) is success. null = no plan, so no bar.
 */
export function healTone(injury: Pick<Injury, 'status'>, plan: RecoveryPlanRow | undefined): { tone: 'success' | 'warning' | 'danger'; words: string } | null {
  if (injury.status === 'past') return { tone: 'success', words: 'healed' }
  if (!plan || plan.red_flag || plan.plan.phases.length === 0) return null
  const n = plan.plan.phases.length
  if (plan.phase_index >= n) return { tone: 'success', words: 'healed' }
  const p = plan.phase_index + 1
  const words = `phase ${p} of ${n}`
  if (p === 1) return { tone: 'danger', words }
  if (n <= 2 || p >= n - 1) return { tone: 'success', words }
  return { tone: 'warning', words }
}

/** "Right ankle, 75% healed, phase 3 of 4" (healed: "Right ankle, healed"); just the title without a plan. */
export function healLabel(injury: Pick<Injury, 'status' | 'title'>, plan: RecoveryPlanRow | undefined): string {
  const p = healProgress(injury, plan)
  if (p === null) return injury.title
  if (p >= 1) return `${injury.title}, healed`
  return `${injury.title}, ${Math.round(p * 100)}% healed, phase ${(plan?.phase_index ?? 0) + 1} of ${plan?.plan.phases.length ?? 0}`
}


/** What an injury looked like before an edit: enough to find it again and put its phase back. */
export interface PhaseMemo {
  title: string
  area: Area
  side: Side | null
  phase: number
  phases: number
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

/** Remember each old injury's phase (red-flag plans, missing plans and phase 0 have nothing to restore). */
export function phaseMemos(old: Pick<Injury, 'id' | 'title' | 'area' | 'side'>[], plans: Record<string, RecoveryPlanRow | undefined>): PhaseMemo[] {
  return old.flatMap((i) => {
    const p = plans[i.id]
    if (!p || p.red_flag || p.phase_index <= 0) return []
    return [{ title: i.title, area: i.area, side: i.side, phase: p.phase_index, phases: p.plan.phases.length }]
  })
}

/**
 * Which phase a new injury should start at after an edit. The same body part (title, else area) on the same side
 * keeps its old phase; each memo is used once. Returns the phase and the memos left, or null for a new injury.
 * A finished plan (Done) stays Done; otherwise the phase is capped at the new plan's last phase.
 */
export function carryPhase(memos: PhaseMemo[], injury: Pick<Injury, 'title' | 'area' | 'side'>, newPhases: number): { phase: number; rest: PhaseMemo[] } | null {
  const sameSide = (m: PhaseMemo) => (m.side ?? 'both') === (injury.side ?? 'both')
  const byTitle = memos.findIndex((m) => sameSide(m) && norm(m.title) === norm(injury.title))
  const at = byTitle >= 0 ? byTitle : memos.findIndex((m) => sameSide(m) && m.area !== '' && m.area !== 'other' && m.area === injury.area)
  if (at < 0) return null
  const m = memos[at]
  const phase = m.phase >= m.phases ? newPhases : Math.min(m.phase, Math.max(newPhases - 1, 0))
  return { phase, rest: memos.filter((_, n) => n !== at) }
}

/** How many "What to avoid" lines show before "Show all" (a first phase can have about 24). */
export const AVOID_PREVIEW = 6
/** The "What to avoid" lines of a phase (v1.93 `avoid_exercises`): the texts, the first AVOID_PREVIEW unless `all`; `hidden` = how many "Show all" reveals. Empty when none. */
export function avoidLines(phase: Pick<Phase, 'avoid_exercises'>, all: boolean): { lines: string[]; hidden: number } {
  const texts = (phase.avoid_exercises ?? []).map((e) => e?.text?.trim()).filter((t): t is string => !!t)
  if (all || texts.length <= AVOID_PREVIEW + 1) return { lines: texts, hidden: 0 } // one extra line is not worth a toggle
  return { lines: texts.slice(0, AVOID_PREVIEW), hidden: texts.length - AVOID_PREVIEW }
}

/** Active injuries: healed ones (status `past`, set by "Mark healed") left out. Used for what a re-save replaces and the text in the edit sheet. */
export const visibleInjuries = <T extends { status: InjuryStatus }>(list: readonly T[]): T[] => list.filter((i) => i.status !== 'past')
/** The ids of the injuries already healed when the page loads: those stay hidden for the whole visit. */
export const healedIds = (list: readonly { id: string; status: InjuryStatus }[]): Set<string> => new Set(list.filter((i) => i.status === 'past').map((i) => i.id))
/** What the page lists: everything except the injuries that were healed at load. An injury healed during the visit stays (in its Done view) until the next visit. */
export const shownInjuries = <T extends { id: string }>(list: readonly T[], hidden: ReadonlySet<string> | null): T[] => (hidden ? list.filter((i) => !hidden.has(i.id)) : [...list])
