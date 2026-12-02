/** Training plan (contract v1.29 §2): the plan's shape and the words the page shows for it. */
export interface PlanBlock {
  exercise_id: string
  name: string
  sets: number
  reps: string
  rest_s: number
  focus?: string | null
}
export interface PlanSession {
  day: number
  kind: 'climb' | 'strength' | 'rest'
  title: string
  minutes: number
  blocks: PlanBlock[]
  note: string
  /** v1.39: the fixed safety lines only (48 h hangboard, warm-up per past injury, physio). [] on rest days. */
  rule_notes?: string[]
}
/** v1.39 `plan.strength`: one row per entered test. A 1RM `value` is the bodyweight ratio. */
export interface StrengthGrade {
  test: string
  value: number
  /** "V5" | "V8+" | "below V3" (then `percentile` is null). */
  grade: string
  percentile: number | null
  gap: boolean
  target_for_your_grade: number | null
}
export interface Plan {
  version: number
  status: 'full' | 'limited' | 'see_physio'
  days_per_week: number
  sessions: PlanSession[]
  focus: { category: string; count: number; why: string }[]
  gaps: { test: string; value: number; target: number; grade: string }[]
  excluded: { exercise_id: string; name: string; reason: string }[]
  see_physio: { area: string; side: string; text: string }[]
  /** v1.39: gone from new plans (older rows still have them; the page shows neither). */
  summary?: string
  disclaimer?: string
  text_source: 'llm' | 'template'
  /** v1.39. Missing on older rows. */
  strength?: StrengthGrade[]
}
export interface PlanRow {
  id: string
  plan: Plan
  created_at: string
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
  return `${b.sets} × ${b.reps}${b.rest_s ? ` · rest ${rest}` : ''}`
}

/** "75 min" / "Rest". */
export const sessionLength = (s: PlanSession) => (s.kind === 'rest' || !s.minutes ? 'Rest' : `${s.minutes} min`)

/** What the API's errors mean for the user (POST /plans). */
export function planError(status: number, detail: string | undefined): string {
  if (status === 0) return 'Could not reach the server. Check your connection, then tap “Make my plan” again.'
  if (status === 401) return 'Your sign-in expired. Sign out, sign in again, then try again.'
  if (status === 403) return 'Your account is not on the invite list yet. Ask the owner for an invite.'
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
  pullups_max: 'pull-up',
  pullup_1rm_added_kg: '1RM pull-up',
  finger_hang_s: 'finger endurance',
  finger_1rm_added_kg: '1RM finger',
}

/** A test's target in its own unit: "20 s", "10 in a row", "1.20 × bodyweight". */
export function strengthTarget(test: string, target: number): string {
  if (test.endsWith('_s')) return `${Math.round(target)} s`
  if (test === 'pullups_max') return `${Math.round(target)} in a row`
  return `${target.toFixed(2)} × bodyweight`
}

/**
 * The small win for one test: "V8 1RM pull-up strength" + "Stronger than about 90% of climbers". "below V3" shows
 * the grade text only. A gap adds a quiet "Target for your grade: 20 s".
 */
export function strengthChip(s: StrengthGrade): { title: string; percentile: string | null; target: string | null } {
  const name = STRENGTH_NAME[s.test] ?? s.test
  const below = /^below\b/i.test(s.grade)
  const cap = name.charAt(0).toUpperCase() + name.slice(1)
  return {
    title: below ? `${cap}: ${s.grade}` : `${s.grade} ${name} strength`,
    percentile: !below && s.percentile != null ? `Stronger than about ${Math.round(s.percentile)}% of climbers` : null,
    target: s.gap && s.target_for_your_grade != null ? `Target for your grade: ${strengthTarget(s.test, s.target_for_your_grade)}` : null,
  }
}
