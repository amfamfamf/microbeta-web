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
  summary: string
  disclaimer: string
  text_source: 'llm' | 'template'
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
