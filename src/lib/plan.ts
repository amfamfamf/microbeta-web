/** Training plan (contract v1.29 §2): the plan's shape and the words the page shows for it. */
export interface PlanBlock {
  exercise_id: string
  name: string
  sets: number
  reps: string
  rest_s: number
  /** v1.49: rest as a range without the word "rest" ("3-5 min"). Shown in place of `rest_s` when present. */
  rest_text?: string | null
  focus?: string | null
  /** Key into GET /drills (how-to); missing for exercises without one. */
  drill_id?: string
  /** v1.43: the detail moved out of the name ("Problems 2-3 grades below your max"). Null or missing on older plans. */
  note?: string | null
}
/** v1.71: one active injury's recovery exercises for a rest day (one plain line per exercise). */
export interface RestRecovery {
  injury_id?: string
  title?: string | null
  area?: string
  side?: 'left' | 'right' | 'both' | null
  phase?: number
  phase_name?: string | null
  exercises: string[]
}
export interface PlanSession {
  day: number
  /** v1.56 adds `open` (replaced by a real light session in v1.58; stored plans may still have it) and `test` (the week 8 retest). */
  kind: 'climb' | 'strength' | 'open' | 'test' | 'rest'
  /** v1.56: how big the session is; null on rest rows; missing on older plans. */
  size?: 'big' | 'medium' | 'light' | null
  title: string
  minutes: number
  blocks: PlanBlock[]
  note: string
  /** v1.71: on a rest session, the current-phase recovery exercises of each active injury. Absent = no active injury. */
  recovery?: RestRecovery[]
  /** v1.61: the calendar date of the session, YYYY-MM-DD (rest rows too). Missing on older plans: computed from `block.started_on`. */
  date?: string
  /** v1.39: the fixed safety lines only (48 h hangboard, warm-up per past injury, physio). [] on rest days. */
  rule_notes?: string[]
}
/** v1.39 `plan.strength`: one row per entered test. A 1RM `value` is the bodyweight ratio. */
export interface StrengthGrade {
  test: string
  value: number
  /** "V5" | "V12" | "V13+" | "below V3" (the top label depends on the test: V10+, V11+ or V13+) (then `percentile` is null). */
  grade: string
  percentile: number | null
  gap: boolean
  target_for_your_grade: number | null
  /** v1.55: the band above `grade` ("V3".."V13"), null at the top band; missing on stored plans. */
  next_grade?: string | null
  /** v1.55: its threshold. A 1RM test: the ratio (body + added) ÷ body; the others: the raw number. null at the top.
   * v1.70: on the campus row it is the MOVE TEXT ("1-2-3-4", "1-5-9 or a controlled double dyno"). */
  next_target?: number | string | null
  /** v1.70: the size the next target is on: the rung (campus row, 20 | 30) or the edge (finger row, 20); null at the top. */
  next_rung_mm?: number | null
  next_edge_mm?: number | null
  /** v1.70, campus row: "on" | "off" where the benchmark says so. */
  next_feet?: 'on' | 'off' | null
  /** v1.81, campus row: the whole next target in words ("1-5-8 on large rungs (30 mm), feet off"); null at the top. */
  next_label?: string | null
  /** v1.81: the max grade label of this test's ladder ("V13+") and its band count. */
  max_grade?: string | null
  bands?: number | null
  /** v1.60: the edge (finger row) or rung (campus row) the value was tested on, mm; missing = 20. `value` is the converted (20 mm scale) value, `raw_value` as tested. */
  edge_mm?: number | null
  rung_mm?: number | null
  raw_value?: number | null
  /** v1.60: the next thing to try (finger and pull-up rows): assisted → less help; added >= 0 on a wide edge → the next smaller edge. null = use `next_target`. */
  next_test?: { added_kg: number; edge_mm?: number } | null
  /** v1.73: the least `value` that earns the CURRENT grade (same unit as `value`; 0 below V3). Absent at the top band. Campus: the band number. */
  grade_floor?: number
  /** v2.01, Target tapping: the weaker leg's phase (2..4; 0-1 = below Beginner) and its name, and each leg's. Missing legs are null. */
  phase?: number | null
  phase_name?: string | null
  left_phase?: number | null
  right_phase?: number | null
  left_name?: string | null
  right_name?: string | null
  weaker_leg?: 'left' | 'right' | 'both' | null
  /** v2.01, Calf raises (one dropdown): the level 1..4 and its name ("1-leg step"). */
  level?: number | null
  level_name?: string | null
}
/** v1.53 `plan.grade_estimate`: the boulder grade the rated areas point to. null/missing = no area could be rated. */
export interface GradeEstimate {
  /** "V6" | "below V3" | "V10+". */
  grade: string
  score: number
  areas_rated: number
  areas_total: number
  areas: { area: 'general' | 'max' | 'power' | 'power_endurance' | 'tension' | 'board' | 'foot'; weight: number; grade: string; score: number; tests: string[]; /** When the backend sends it: 0-100, the share of climbers the user is stronger than in this area. */ percentile?: number | null; /** v1.78: progress to the NEXT grade of this area, 0-1 (0 at the floor of the current grade, 1 at the next; 1 at the top). */ progress?: number | null; /** The top grade of this area's ladder ("V13+"); the profile bars use the smallest as the end of the shared scale. */ max_grade?: string | null }[]
  /** v1.55: the lowest-scoring rated area; null unless 2+ areas are rated; missing on stored plans. */
  /** v1.81: the max grade and band count of the SHORTEST rated area: the end (X) of the shared scale V1..VX. */
  scale_max_grade?: string | null
  scale_bands?: number | null
  /** v1.82: the second-weakest rated area when close to the weakest; null otherwise. Same shape as `limiter`. */
  secondary_limiter?: { area: 'general' | 'max' | 'power' | 'power_endurance' | 'tension' | 'board' | 'foot'; grade: string; score: number; tests: string[] } | null
  limiter?: { area: 'general' | 'max' | 'power' | 'power_endurance' | 'tension' | 'board' | 'foot'; grade: string; score: number; tests: string[] } | null
}
/**
 * The weakest rated area of `plan.grade_estimate` (lowest area score; the first on a tie): the "limiter". null when fewer
 * than two areas are rated (one area has nothing to compare with).
 */
export function limiterOf(e: GradeEstimate | null | undefined): GradeEstimate['areas'][number] | null {
  if (!e || e.areas.length < 2) return null
  return e.areas.reduce((lo, a) => (a.score < lo.score ? a : lo))
}
/** "below V3" → "Below V3"; other grades as they are. */
export const gradeLabel = (g: string) => g.charAt(0).toUpperCase() + g.slice(1)
/** The two tests that set the plan's gaps and training; the other four only show a level (v1.53). */
export const TRAINED_TESTS = ['pullup_1rm_added_kg', 'finger_1rm_added_kg']
export interface Plan {
  version: number
  status: 'full' | 'limited' | 'see_physio'
  days_per_week: number
  sessions: PlanSession[]
  focus: { category: string; count: number; why: string }[]
  gaps: { test: string; value: number; target: number; grade: string }[]
  /** v1.46: `injuries` names which injuries (and which recovery phase of each) keep the workout out. Older rows only have `reason`. */
  excluded: { exercise_id: string; name: string; reason?: string; injuries?: { title: string; phase: number | null; phases: number | null }[]; /** v1.56: one equipment id ("hangboard") on an equipment entry; absent on injury entries. `reason` says what stands in. */ equipment?: string[] | string | null }[]
  see_physio: { area: string; side: string; text: string }[]
  /** v1.49/1.50: the same week as if every injury had healed. Missing on older plans. */
  /** BE v1.74 (when sent): the structured reasons behind the plan. Missing on older plans. */
  why?: PlanWhy | null
  without_injuries?: { sessions: PlanSession[]; /** The weeks (9 since v1.63) with their load, for the healed view (when the backend sends them). */ weeks?: PlanWeek[] } | null
  /** v1.39: gone from new plans (older rows still have them; the page shows neither). */
  summary?: string
  disclaimer?: string
  text_source: 'llm' | 'template'
  /** v1.83, LLM plans only: the coach's summary of the plan. (`llm` provenance is also sent; it is never shown.) */
  coach_summary?: string | null
  /** v1.39. Missing on older rows. */
  strength?: StrengthGrade[]
  /** v1.53. Missing on older rows. */
  grade_estimate?: GradeEstimate | null
  /** v1.56: the 8-week block. Missing on older plans (they are one week: `sessions`). */
  weeks?: PlanWeek[]
  /** v1.61: `started_on` is the MONDAY of the week the block starts; `picked_on` the exact day the user chose (absent when derived; week 1 may hold days before it); `ends_on` the last Sunday. */
  /** v1.64 adds `cycle_length` (= cycle_weeks) and `cycle_number` (1-based, +1 when the next block starts). v1.63: `weeks` and `cycle_weeks` are 9 (a 9-week cycle). Older plans: `weeks` 8 and no `cycle_weeks`. */
  block?: { weeks: number; cycle_weeks?: number; cycle_length?: number; cycle_number?: number; started_on: string; picked_on?: string; ends_on?: string }
  /** v1.56: the profile as it was when the plan was made (the "before" of a retest). */
  baseline?: { strength_tests: Record<string, number | string | null> | null; weight_kg: number | null; grade_estimate: { grade: string; score: number } | null } | null
  train_days?: number[] | null
  /** v1.56: the equipment the plan was built for (sorted ids) or null (not answered). */
  equipment?: string[] | null
  /** v1.56: the no-gym line ("No gym: these are home sessions…"), else null. */
  equipment_note?: string | null
}
export type SessionTypeKey = 'projecting' | 'board' | 'hangboard' | 'drills' | 'strength' | 'endurance' | 'other'
/** v1.56 `plan.weeks[]`: one week of the block. Its `sessions` are 7 rows like `plan.sessions`. */
export interface PlanWeek {
  week: number
  /** v1.92: new plans use build | deload | retest | breakthrough ('base' is gone). Plans stored before v1.92 still say 'base' until rebuilt, so
   *  accept both. Colour and group by `kind` / `week_type` (+ `phase === 'retest'`), never by `phase` alone. */
  phase: 'base' | 'deload' | 'build' | 'retest' | 'breakthrough'
  /** v1.63: "train" | "deload" | "breakthrough". Missing on plans from before (use `phase`). */
  week_type?: 'train' | 'deload' | 'breakthrough'
  /** v1.64: the same as `week_type` (read this first) and `week_index` (1..9). */
  kind?: 'train' | 'deload' | 'breakthrough'
  week_in_cycle?: number
  /** v1.63: 1..9, and the cycle length. */
  week_index?: number
  cycle_weeks?: number
  /** Show as given. v1.92: "Build 1 of 6".."Build 3 of 6", "Deload", "Build 4 of 6".."Build 6 of 6", "Deload + retest", "Breakthrough". Older stored plans: "Base 1 of 3", "Build 2 of 3", "Retest + deload". */
  label: string
  /** Relative to a Base week (v1.63: 0.85 / 0.92 / 1.0, 0.55, 1.05 / 1.1 / 1.15, 0.55, 0.4; older plans 1.0, 0.6, 0.8, 0.48). The blocks already carry the scaled sets and minutes. */
  volume: number
  /** v1.57: planned load in effort-minutes, by area. Stored v1.56 plans have a plain number here (and no `load_change_pct`). */
  load: number | { total: number; by_area: Record<'finger' | 'pulling' | 'power' | 'power_endurance' | 'technique', number>; /** v1.65: effort-minutes by session type (all seven keys). Missing on the live API until v1.65 is deployed. */ by_type?: Partial<Record<SessionTypeKey, number>> }
  /** v1.65: the legend: the session types used this week, in the fixed order. Optional. */
  session_types?: { type: string; label: string }[]
  /** v1.57: % change of `load.total` vs the previous week (1 decimal); null in week 1. */
  load_change_pct?: number | null
  /** v1.57: the old numeric load (size points x volume). */
  size_load?: number
  sessions: PlanSession[]
  /** Week 8 only (null elsewhere, and null when an injury allows no test). */
  retest?: { session_index: number; tests: string[]; /** v1.82: the easy or rest days before the test (2). */ easy_days_before?: number } | null
  /** v1.82, week 9 only: whether the week 8 results are in, when, and the strength grade after them. */
  retest_data?: { entered: boolean; tested_at: string | null; grade: string | null } | null
}
/** `training_plans.inputs`: what the rebuild used (the profile, with its injuries, and the recent cue counts). */
/** `plan.why`: the limiters, the injuries and what was swapped for them. */
export interface PlanWhy {
  /** `added`: the plan's block names for that area (at most 4); left out when none. */
  limiters?: { area: string; label: string; /** v1.83, LLM plans: one written sentence for this area. */ text?: string; added?: string[]; /** v1.82: the second focus (about one session in three of its work). Absent on every other entry. */ secondary?: boolean }[]
  injuries?: { injury_id?: string; title: string }[]
  /** `to` is null when the block was only dropped. */
  swaps?: { from: string; to?: string | null; injury_id?: string }[]
}
export interface PlanInputs {
  profile?: { max_grade?: string | null; injuries?: { area?: string; side?: string | null; status?: string; title?: string }[] | null }
  cue_counts?: Record<string, number>
}
export interface PlanRow {
  id: string
  plan: Plan
  created_at: string
  /** Missing on rows read without it. */
  inputs?: PlanInputs | null
}

/** The fixed disclaimer, shown when a plan somehow lacks it (every plan view shows one). */
export const DISCLAIMER =
  'This plan is general training information, not medical advice. It does not diagnose or treat injuries. Stop any exercise that causes pain, and see a physiotherapist or doctor about pain or an injury.'

const TEST_LABEL: Record<string, { name: string; unit: string }> = {
  // v1.31 (the profile's six tests)
  bar_hang_s: { name: 'Bar hang', unit: 's' },
  lsit_s: { name: 'L-sit', unit: 's' },
  pullups_max: { name: 'Pull-ups in a row', unit: '' },
  pullup_1rm_added_kg: { name: '1-rep-max pull-up', unit: '× bodyweight' },
  finger_hang_s: { name: 'Finger hang endurance, 20 mm, half crimp', unit: 's' },
  finger_1rm_added_kg: { name: '1-rep-max finger hang, 20 mm, half crimp, 7 s', unit: '× bodyweight' },
  // Older plans (v1.29)
  hang_20mm_10s_kg: { name: 'Hang, 20 mm, 10 s', unit: 'kg added' },
  lockoff_90_s: { name: 'Lock-off at 90°', unit: 's' },
}

/** "Pull-ups in a row: 6 (target 10 for V4)". */
export function gapText(g: Plan['gaps'][number]): string {
  const t = TEST_LABEL[g.test] ?? { name: g.test, unit: '' }
  const u = t.unit ? ` ${t.unit}` : ''
  // v1.31: a 1RM gap's value and target are bodyweight ratios (1.2 = 20% added): two decimals.
  const n = (x: number) => (t.unit.startsWith('×') ? x.toFixed(2) : String(x))
  return `${t.name}: ${n(g.value)}${u} (target ${n(g.target)}${u} for ${g.grade})`
}

/** "4 × 3 a side · rest 2 min". */
export function blockText(b: PlanBlock): string {
  const rest = b.rest_s >= 60 ? `${Math.round((b.rest_s / 60) * 10) / 10} min` : `${b.rest_s} s`
  const text = b.rest_text?.trim()
  return `${b.sets} × ${b.reps}${text ? ` · rest ${text}` : b.rest_s ? ` · rest ${rest}` : ''}`
}

/** "75 min" / "Rest". */
export const sessionLength = (s: PlanSession) => (s.kind === 'rest' || !s.minutes ? 'Rest' : `${s.minutes} min`)

/** The short pill name for a session title ("Climbing + footwork drills" -> "Footwork drills"). */
export function sessionPill(s: Pick<PlanSession, 'title' | 'kind'>): string {
  const t = s.title.toLowerCase()
  if (s.kind === 'strength' || t.startsWith('strength')) return 'Strength'
  if (t.startsWith('project')) return 'Project'
  if (t.startsWith('board')) return 'Kilter'
  if (t.startsWith('4x4')) return '4x4s'
  if (t.includes('drill')) {
    const m = /\+\s*(.+?)\s+drills/i.exec(s.title)
    return m ? `${m[1].charAt(0).toUpperCase()}${m[1].slice(1).toLowerCase()} drills` : 'Drills'
  }
  return s.title
}

/**
 * The main session type of a day, for its colour bar (the same colours as the chart legend). Read from the title and kind;
 * a rest day or a title we do not know is null (neutral). Mixed days use the first match (their main type).
 */
export function sessionTypeOf(s: Pick<PlanSession, 'title' | 'kind'>): SessionTypeKey | null {
  if (s.kind === 'rest') return null
  const t = s.title.toLowerCase()
  if (s.kind === 'strength' || t.startsWith('strength')) return 'strength'
  if (t.startsWith('project')) return 'projecting'
  if (t.startsWith('board')) return 'board'
  if (t.includes('hang')) return 'hangboard'
  if (t.includes('drill') || t.startsWith('flash')) return 'drills'
  if (t.startsWith('4x4') || t.includes('endurance') || t.includes('sub-max') || t.includes('volume')) return 'endurance'
  if (t.startsWith('core')) return 'strength'
  return null
}

/** One kind of session and how many times a week to do it. */
export interface SessionGroup {
  key: string
  pill: string
  times: number
  session: PlanSession
}

/** The healed view exists only when the backend sent sessions for it. */
export const hasHealedView = (p: Pick<Plan, 'without_injuries'>): boolean => Array.isArray(p.without_injuries?.sessions) && p.without_injuries!.sessions.length > 0

/** The plan to show: as if healed (its sessions, no exclusions) when asked and available, else the plan itself. */
export function planView(p: Plan, healed: boolean): Plan {
  if (!(healed && hasHealedView(p))) return p
  const wi = p.without_injuries!
  // The block chart and the week's sessions read the same variant; without healed weeks the plan's own weeks stay.
  return { ...p, sessions: wi.sessions, excluded: [], ...(Array.isArray(wi.weeks) && wi.weeks.length > 0 ? { weeks: wi.weeks } : {}) }
}

/** Tab order: 0 hard climbing, 1 drills, 2 strength (same title rules as `sessionPill`). */
const sessionRank = (s: Pick<PlanSession, 'title' | 'kind'>): number => {
  const t = s.title.toLowerCase()
  if (s.kind === 'strength' || t.startsWith('strength')) return 2
  return t.includes('drill') ? 1 : 0
}

/**
 * The week's training sessions as pills (v1.42): the same session done twice is one pill, "2× a week". Two
 * drill sessions are named by focus ("Footwork drills", "Reach drills"); other clashes get a number ("Strength 1",
 * "Strength 2"). Order: hard climbing, then drills, then strength; first day within each.
 */
export function sessionGroups(sessions: PlanSession[]): SessionGroup[] {
  const sig = (s: PlanSession) => JSON.stringify([s.title, s.blocks.map((b) => [b.name, b.sets, b.reps])])
  const groups: SessionGroup[] = []
  const bySig = new Map<string, SessionGroup>()
  for (const s of [...sessions].filter((x) => x.kind !== 'rest').sort((a, b) => a.day - b.day)) {
    const k = sig(s)
    const g = bySig.get(k)
    if (g) g.times++
    else {
      const ng = { key: String(s.day), pill: sessionPill(s), times: 1, session: s }
      bySig.set(k, ng)
      groups.push(ng)
    }
  }
  const counts = new Map<string, number>()
  for (const g of groups) counts.set(g.pill, (counts.get(g.pill) ?? 0) + 1)
  const seen = new Map<string, number>()
  for (const g of groups)
    if ((counts.get(g.pill) ?? 0) > 1) {
      const n = (seen.get(g.pill) ?? 0) + 1
      seen.set(g.pill, n)
      g.pill = `${g.pill} ${n}`
    }
  return groups.map((g, i) => ({ g, i })).sort((a, b) => sessionRank(a.g.session) - sessionRank(b.g.session) || a.i - b.i).map((x) => x.g)
}

/** Pill label: "1 · Footwork drills · 2×/wk". */
export const pillLabel = (n: number, g: Pick<SessionGroup, 'pill' | 'times'>) => `${n} · ${g.pill} · ${g.times}×/wk`

/** Tab label: the short session name ("Footwork drills" → "Footwork"; a bare "Drills" stays). */
export const tabLabel = (g: Pick<SessionGroup, 'pill'>) => g.pill.replace(/^(.+?)\s+drills$/i, '$1')

/** Up to this many sessions fit as equal-width tabs; more fall back to scrolling pills. */
/** Smooth scrolling unless the user asked for reduced motion (then it jumps). */
export const scrollBehavior = (reducedMotion: boolean): 'auto' | 'smooth' => (reducedMotion ? 'auto' : 'smooth')

export const MAX_TABS = 4

/** "Once a week", "2× a week". */
export const timesLabel = (n: number) => (n === 1 ? 'Once a week' : `${n}× a week`)

/** What the API's errors mean for the user (POST /plans). */
export function planError(status: number, detail: string | undefined): string {
  if (status === 0) return 'Could not reach the server. Check your connection, then tap “Make my plan” again.'
  if (status === 401) return 'Your sign-in expired. Sign out, sign in again, then try again.'
  if (status === 403) return 'Your account is not on the invite list yet. Ask the owner for an invite.'
  if (detail === 'date_out_of_range') return 'Pick a start date between 9 weeks ago and 4 weeks from now.'
  if (detail === 'bad_date') return 'That date is not valid. Pick it again.'
  if (status === 409 || detail === 'no_profile') return 'Save your climber profile first. The plan uses it.'
  if (status === 429 || detail === 'plan_limit') return 'You made 5 plans today. Try again tomorrow.'
  return `The server had a problem (${status}). Wait a minute, then try again.`
}

// ── v1.39 page helpers ──────────────────────────────────────────────────────────────────────────────────────────

/** The training days for the summary ("Day 1 – Feet and climbing"), in day order; rest days left out. */
export function trainingDays(p: Pick<Plan, 'sessions'>): { day: number; title: string }[] {
  return p.sessions
    .filter((s) => s.kind !== 'rest')
    .sort((a, b) => a.day - b.day)
    .map((s) => ({ day: s.day, title: s.title }))
}

/** "3 rest days" / "1 rest day" / null when none: the 7-day week minus the training days. */
export function restDaysLabel(p: Pick<Plan, 'sessions'>): string | null {
  const days = new Set(p.sessions.filter((s) => s.kind !== 'rest').map((s) => s.day))
  const n = 7 - days.size
  if (n <= 0) return null
  return `${n} rest day${n === 1 ? '' : 's'}`
}

/** The session card's small safety note lines (never the description). Missing field = none. */
export const ruleNotes = (s: PlanSession): string[] => (Array.isArray(s.rule_notes) ? s.rule_notes.filter((x) => typeof x === 'string' && x.trim()) : [])

const STRENGTH_NAME: Record<string, string> = {
  bar_hang_s: 'bar hang',
  lsit_s: 'L-sit',
  pullups_max: 'max pull-ups',
  campus_level: 'campus',
  campus_20_level: 'campus (20 mm)',
  campus_30_level: 'campus (30 mm)',
  four_by_four_grade: '4x4',
  repeaters_reps: 'repeaters',
  pullup_1rm_added_kg: '1RM pull-up',
  finger_hang_s: 'finger endurance',
  finger_1rm_added_kg: '1RM finger',
}

/** A weighted test's ratio ((body + added) ÷ body) as the added % of body weight: 1.20 → "+20%", 0.9 → "-10%". */
export const addedPctFromRatio = (ratio: number): string => {
  const p = Math.sign(ratio - 1) * Math.round(Math.abs(ratio - 1) * 100)
  return `${p < 0 ? '-' : '+'}${Math.abs(p)}%`
}

/** A test's target in its own unit: "20 s", "10 in a row", "+20%" (added weight as % of body weight). */
export function strengthTarget(test: string, target: number): string {
  if (test === 'campus_level' || test === 'campus_20_level' || test === 'campus_30_level') return `campus level ${Math.round(target)}`
  if (test === 'four_by_four_grade') return `4x4 at V${Math.round(target)}`
  if (test === 'repeaters_reps') return `${Math.round(target)} reps`
  if (test.endsWith('_s')) return `${Math.round(target)} s`
  if (test === 'pullups_max') return `${Math.round(target)} in a row`
  return addedPctFromRatio(target)
}

/**
 * The small win for one test: "V8 1RM pull-up strength" + "Stronger than about 90% of climbers". "below V3" shows
 * the grade text only. A gap adds a quiet "Target for your grade: 20 s".
 */
export function strengthChip(s: StrengthGrade): { title: string; percentile: string | null; target: string | null } {
  const name = STRENGTH_NAME[s.test] ?? s.test
  const below = /^below\b/i.test(s.grade)
  const cap = name.charAt(0).toUpperCase() + name.slice(1)
  const where = s.test === 'finger_1rm_added_kg' ? ` (${s.edge_mm ?? 20} mm edge)` : s.test === 'campus_level' && s.rung_mm && s.rung_mm !== 20 ? ` (${s.rung_mm} mm rungs)` : ''
  return {
    title: below ? `${cap}: ${s.grade}${where}` : `${s.grade} ${name} strength${where}`,
    percentile: !below && s.percentile != null ? `Stronger than about ${Math.round(s.percentile)}% of climbers` : null,
    target: s.gap && s.target_for_your_grade != null ? `Target for your grade: ${strengthTarget(s.test, s.target_for_your_grade)}` : null,
  }
}

// ── "Why this plan fits you" ─────────────────────────────────────────────────────────────────────────────────────

export interface WhyItem {
  key: 'grade' | 'attempts' | 'strength' | 'injuries' | 'equipment'
  title: string
  text: string
  /** One line per workout the plan leaves out because of an injury (only on 'injuries'). */
  bullets?: string[]
}

export const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** "left wrist" from an injury row: its own title when it has one; nothing for the vague area "other". */
export function injuryName(i: { area?: string; side?: string | null; title?: string }): string | null {
  if (!i) return null
  if (typeof i.title === 'string' && i.title.trim()) return i.title.trim().toLowerCase()
  if (typeof i.area !== 'string' || !i.area || i.area === 'other') return null
  const side = i.side === 'left' || i.side === 'right' ? `${i.side} ` : ''
  return `${side}${i.area.replace(/_/g, ' ')}`
}

/** "Hangboard: 20 mm, 10 s hangs" → "Hangboard". */
const plainName = (n: string) => n.split(':')[0].trim()

const EQUIPMENT_WORDS: Record<string, string> = { gym: 'a climbing gym', hangboard: 'a hangboard', board: 'a training board', campus: 'a campus board', weights: 'weights' }
/** The equipment ids an excluded exercise needs. */
const equipmentNeeded = (x: Plan['excluded'][number]): string[] => (Array.isArray(x.equipment) ? x.equipment : typeof x.equipment === 'string' && x.equipment ? [x.equipment] : [])
/**
 * One line per workout swapped out for missing equipment (v1.56): the entry's `reason` as the backend wrote it ("No
 * hangboard: board climbing on small holds instead"). Without a `reason`: "Hangboard excluded: you do not have a hangboard".
 * `skip` = lines already shown elsewhere (the no-gym note).
 */
export function equipmentBullets(excluded: Plan['excluded'], skip?: string | null): string[] {
  const out: string[] = []
  for (const x of excluded) {
    const need = equipmentNeeded(x)
    if (!need.length) continue
    const words = need.map((id) => EQUIPMENT_WORDS[id] ?? id)
    const line = x.reason?.trim() || `${plainName(x.name)} excluded: you do not have ${words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}` : words[0]}`
    if (line !== skip?.trim() && !out.includes(line)) out.push(line)
  }
  return out
}

/**
 * One bullet per workout left out: "Hangboard excluded: Right wrist injury, phase 1 of 3 and Left hamstring injury, phase 2 of 4".
 * Same workout (e.g. two hangboard variants) once. Plans from before v1.46 have no `injuries`: the old `reason`, or just "excluded".
 */
export function excludedBullets(excluded: Plan['excluded']): string[] {
  const out: string[] = []
  for (const x of excluded) {
    if (equipmentNeeded(x).length) continue // equipment swaps have their own list
    const name = plainName(x.name)
    const inj = (x.injuries ?? []).filter((i) => i && i.title)
    const part = (i: { title: string; phase: number | null; phases: number | null }) =>
      `${i.title}${/injury$/i.test(i.title.trim()) ? '' : ' injury'}${i.phase ? `, phase ${i.phase}${i.phases ? ` of ${i.phases}` : ''}` : ''}`
    // Older plans only have `reason` ("current wrist injury, recovery phase 1 of 3"): say it the same short way.
    const old = x.reason ? x.reason.replace(/\b(current|recovery)\s+/gi, '').trim() : ''
    const why = inj.length ? `: ${inj.map(part).join(' and ')}` : old ? `: ${old}` : ''
    const line = `${name} excluded${why}`
    if (!out.includes(line)) out.push(line)
  }
  return out
}

/** Per injury: the exercises this plan leaves out because of it ("Right wrist injury" → ["Hangboard", "Pull-ups"]). Equipment swaps are not here. */
export function excludedByInjury(excluded: Plan['excluded']): { title: string; exercises: string[] }[] {
  const out: { title: string; exercises: string[] }[] = []
  for (const x of excluded) {
    if (equipmentNeeded(x).length) continue
    const name = plainName(x.name)
    for (const i of x.injuries ?? []) {
      if (!i || !i.title) continue
      let g = out.find((o) => o.title === i.title)
      if (!g) out.push((g = { title: i.title, exercises: [] }))
      if (!g.exercises.includes(name)) g.exercises.push(name)
    }
  }
  return out
}

/**
 * Why the plan fits this climber, from what the plan and its inputs actually say: the grade and days, the cue
 * categories of the last 30 days of attempts (and whether a session has drills for them), the strength tests, and the
 * injuries on file. Nothing is said that the data does not back; no safety lines (Recovery owns those).
 */
export function whyPlan(plan: Plan, inputs?: PlanInputs | null): WhyItem[] {
  const out: WhyItem[] = []
  const grade = inputs?.profile?.max_grade
  const n = plan.sessions.filter((s) => s.kind !== 'rest').length
  const days = `${n} training day${n === 1 ? '' : 's'}`
  // The plan can have fewer sessions than the days the user asked for (injuries): say what the plan really has.
  if (grade) out.push({ key: 'grade', title: 'Your grade', text: n === plan.days_per_week ? `The plan is built for ${grade} and ${days} a week, within your gym days.` : `The plan is built for ${grade}. This week has ${days}.` })

  if (plan.focus.length > 0) {
    const cats = plan.focus.map((f) => f.category.toLowerCase())
    const drills = plan.focus.filter((f) => plan.sessions.some((s) => s.title.toLowerCase().includes(f.category.toLowerCase()))).map((f) => f.category.toLowerCase())
    const about = list(plan.focus.map((f) => `${f.category.toLowerCase()} (${f.count})`))
    out.push({
      key: 'attempts',
      title: 'Your recent attempts',
      text: `Most coaching tips from your last 30 days of attempts were about ${about}. ${drills.length ? `Your sessions have ${list(drills)} drills for that.` : `That points the plan at ${list(cats)}.`}`,
    })
  } else {
    out.push({ key: 'attempts', title: 'Your recent attempts', text: 'There are no coaching tips from your recent attempts yet. Upload attempts and your plan will adjust.' })
  }

  const all = plan.strength ?? []
  // Only the two weighted tests set gaps and train (v1.53); the others show a level and change nothing in the plan.
  const st = all.filter((g) => TRAINED_TESTS.includes(g.test))
  if (st.length > 0) {
    const gaps = st.filter((g) => g.gap).length
    out.push({
      key: 'strength',
      title: 'Your strength',
      text: gaps > 0 ? `${gaps === st.length ? (gaps === 1 ? 'Your test is' : 'Your tests are') : `${gaps} of your ${st.length} tests ${gaps === 1 ? 'is' : 'are'}`} below the target for your grade, so the plan trains ${gaps === 1 ? 'it' : 'them'}.` : 'Your tests meet the target for your grade.',
    })
  } else if (all.length > 0) {
    out.push({ key: 'strength', title: 'Your strength', text: 'Your tests show your level but do not change the plan. Add a weighted pull-up or max hang and the plan will train your weak spots.' })
  } else {
    out.push({ key: 'strength', title: 'Your strength', text: 'Add your strength tests in your profile and the plan will use them.' })
  }

  // Workouts swapped out because the user lacks the equipment (shown like the injury exclusions).
  const note = plan.equipment_note?.trim() || null
  const gear = equipmentBullets(plan.excluded, note)
  if (note || gear.length) out.push({ key: 'equipment', title: 'Your equipment', text: note ?? 'Swapped for the equipment you have:', ...(gear.length ? { bullets: gear } : {}) })

  // Current injuries only: a past injury counts as no injury. The item is always shown.
  const current = (inputs?.profile?.injuries ?? []).filter((i) => i && i.status !== 'past')
  const names = [...new Set(current.map(injuryName).filter((x): x is string => !!x))]
  const bullets = excludedBullets(plan.excluded)
  out.push({
    key: 'injuries',
    title: 'Your injuries',
    text: current.length
      ? `The plan avoids some exercises and lowers the intensity so your ${names.length ? list(names) : 'injuries'} can heal. Once you fully recover, you can truly try hard and push your limits.`
      : 'The first rule of climbing progress is to not get injured. A rest day sets you back one day. An injury can set you back months.',
    ...(current.length && bullets.length ? { bullets } : {}),
  })
  return out
}
