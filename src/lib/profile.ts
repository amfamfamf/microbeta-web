/**
 * Climber profile (contract v1.29 §1, table `profiles`): the form in the user's units, its checks, and the row.
 * Every field is optional. The database refuses out-of-range values too; these checks say why first.
 */
export const GRADES = ['VB', ...Array.from({ length: 18 }, (_, i) => `V${i}`)] as const
export const AREAS = ['finger', 'hand', 'wrist', 'elbow', 'shoulder', 'neck', 'back', 'hip', 'knee', 'ankle', 'foot', 'other'] as const
export const SIDES = ['left', 'right', 'both', 'none'] as const
export const STATUSES = ['current', 'past'] as const
export const SEVERITIES = ['mild', 'moderate', 'severe', 'unknown'] as const
export const MAX_INJURIES = 10
export const NOTE_MAX = 200

export type Area = (typeof AREAS)[number]
export type Side = (typeof SIDES)[number]
export type Status = (typeof STATUSES)[number]
export type Severity = (typeof SEVERITIES)[number]
export interface Injury {
  area: Area
  side: Side
  status: Status
  severity: Severity
  note: string | null
}
/** v1.31 strength tests (all optional). Keys are the contract's; the web sets `tested_at` itself. */
export interface StrengthTests {
  bar_hang_s?: number | null
  lsit_s?: number | null
  pullups_max?: number | null
  pullup_1rm_added_kg?: number | null
  finger_hang_s?: number | null
  finger_1rm_added_kg?: number | null
  /** v1.53: campus board max reach, ladder level 0–8. */
  campus_level?: number | null
  /** v1.53: the V grade you can finish 4x4s at, 0–12. */
  four_by_four_grade?: number | null
  /** v1.53: repeaters (7 s on, 3 s off, 20 mm) reps to failure. */
  repeaters_reps?: number | null
  tested_at?: string | null
}

export type TestField = 'pullup1rm' | 'pullupsMax' | 'hang1rm' | 'campus' | 'fourByFour' | 'repeaters'
/** The four areas the grade estimate uses (contract v1.53). Aerobic and rope tests are not asked. */
export type TestArea = 'general' | 'max' | 'power' | 'power_endurance'
export const TEST_AREAS: { area: TestArea; label: string }[] = [
  { area: 'general', label: 'General strength' },
  { area: 'max', label: 'Max strength' },
  { area: 'power', label: 'Power' },
  { area: 'power_endurance', label: 'Power endurance' },
]
/** Campus board ladder levels (v1.53); `campus_level` is the number. */
export const CAMPUS_LEVELS = ['Below the ladder', '1-2-3', '1-2-3-4', '1-3-5', '1-4-7', '1-5-7', '1-5-8', '1-5-8 small rungs', '1-6-9']
export interface TestDef {
  field: TestField
  key: Exclude<keyof StrengthTests, 'tested_at'>
  area: TestArea
  /** 'load' = added weight (kg or lb), scored as a % of body weight; 'count' = a whole number. */
  kind: 'seconds' | 'count' | 'load'
  lo: number
  hi: number
  label: string
  how: string
  /** A fixed list of answers (value, words) instead of a number box. */
  options?: [string, string][]
}
/**
 * The tests the form shows and writes (v1.53, 2026-12-17): six bouldering tests in four areas. A weighted test's value
 * is added kg (negative = assisted), scored against body weight: (weight + added) ÷ weight. The v1.31 keys the form no
 * longer asks (`LEGACY_TEST_KEYS`) are never written.
 */
export const TESTS: TestDef[] = [
  {
    field: 'pullup1rm',
    key: 'pullup_1rm_added_kg',
    area: 'general',
    kind: 'load',
    lo: -50,
    hi: 150,
    label: 'Weighted pull-up, 1 rep max: added weight',
    how: 'One strict pull-up with the most weight you can add. Enter the weight you added (use a minus number if you used assistance).',
  },
  {
    field: 'pullupsMax',
    key: 'pullups_max',
    area: 'general',
    kind: 'count',
    lo: 0,
    hi: 60,
    label: 'Max pull-ups, body weight only',
    how: 'The most strict pull-ups you can do in a row.',
  },
  {
    field: 'hang1rm',
    key: 'finger_1rm_added_kg',
    area: 'max',
    kind: 'load',
    lo: -50,
    hi: 150,
    label: 'Max hang (20mm edge, 7 seconds): added weight',
    how: 'Hang a 20 mm edge for 7 s with the most weight you can. Enter the weight you added (use a minus number if you used assistance).',
  },
  {
    field: 'campus',
    key: 'campus_level',
    area: 'power',
    kind: 'count',
    lo: 0,
    hi: 8,
    label: 'Campus board max reach',
    how: 'The hardest ladder you can reach on the campus board.',
    options: [['', 'Not tested'], ...CAMPUS_LEVELS.map((l, i) => [String(i), l] as [string, string])],
  },
  {
    field: 'fourByFour',
    key: 'four_by_four_grade',
    area: 'power_endurance',
    kind: 'count',
    lo: 0,
    hi: 12,
    label: '4x4: the V grade you can finish',
    how: 'Four problems, four times, with little rest. Enter the number of the V grade (7 for V7).',
  },
  {
    field: 'repeaters',
    key: 'repeaters_reps',
    area: 'power_endurance',
    kind: 'count',
    lo: 0,
    hi: 60,
    label: 'Repeaters, body weight only: reps to failure',
    how: 'Hang a 20 mm edge for 7 s, rest 3 s, and repeat. Enter how many hangs you finish.',
  },
]
/** v1.31 keys the form no longer asks: never written by the web (`pullups_max` counts again since v1.53). */
export const LEGACY_TEST_KEYS = ['bar_hang_s', 'lsit_s', 'finger_hang_s'] as const
/** v1.32: sets the strength targets. null = not set. */
export type Sex = 'male' | 'female'

export interface ProfileRow {
  user_id?: string
  height_cm: number | null
  weight_kg: number | null
  wingspan_cm: number | null
  max_grade: string | null
  days_per_week: number | null
  /** v1.32 (optional). */
  sex?: Sex | null
  injuries: Injury[]
  strength_tests: StrengthTests | null
  updated_at?: string
}

export type Units = 'metric' | 'imperial'

/** Words for the choices (the value stays the contract's). */
export const SEVERITY_LABEL: Record<Severity, string> = { mild: 'Mild', moderate: 'Moderate', severe: 'Severe', unknown: 'Not sure' }
export const SIDE_LABEL: Record<Side, string> = { left: 'Left', right: 'Right', both: 'Both', none: 'Not one side' }
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** The form: text as typed, in the chosen units. Imperial lengths are feet + inches. */
export interface ProfileForm {
  units: Units
  height: string
  heightIn: string
  weight: string
  wingspan: string
  wingspanIn: string
  grade: string
  days: string
  /** '' = not set. */
  sex: '' | Sex
  injuries: { area: Area; side: Side; status: Status; severity: Severity; note: string }[]
  /** The six tests, as typed, in the form's units. */
  tests: Record<TestField, string>
}

const CM_PER_IN = 2.54
const KG_PER_LB = 0.45359237

const num = (s: string): number | null | 'bad' => {
  const t = s.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : 'bad'
}
const r1 = (n: number) => Math.round(n * 10) / 10
const str = (n: number | null | undefined) => (n == null ? '' : String(n))

/** cm → the form's text for that length in `units`. */
function lengthText(cm: number | null, units: Units): [string, string] {
  if (cm == null) return ['', '']
  if (units === 'metric') return [String(cm), '']
  const total = Math.round(cm / CM_PER_IN)
  return [String(Math.floor(total / 12)), String(total % 12)]
}

/** The form's text → cm (whole), null when empty, 'bad' when not a number. */
function lengthCm(a: string, b: string, units: Units): number | null | 'bad' {
  const x = num(a)
  if (units === 'metric') return x === null || x === 'bad' ? x : Math.round(x)
  const y = num(b)
  if (x === 'bad' || y === 'bad') return 'bad'
  if (x === null && y === null) return null
  return Math.round(((x ?? 0) * 12 + (y ?? 0)) * CM_PER_IN)
}

const massKg = (s: string, units: Units): number | null | 'bad' => {
  const x = num(s)
  return x === null || x === 'bad' ? x : r1(units === 'metric' ? x : x * KG_PER_LB)
}
const massText = (kg: number | null | undefined, units: Units) => (kg == null ? '' : String(r1(units === 'metric' ? kg : kg / KG_PER_LB)))

const emptyTests = (): Record<TestField, string> => Object.fromEntries(TESTS.map((t) => [t.field, ''])) as Record<TestField, string>

export function emptyForm(units: Units = 'metric'): ProfileForm {
  return { units, height: '', heightIn: '', weight: '', wingspan: '', wingspanIn: '', grade: '', days: '', sex: '', injuries: [], tests: emptyTests() }
}

export function formFromRow(row: ProfileRow | null, units: Units): ProfileForm {
  if (!row) return emptyForm(units)
  const [h, hi] = lengthText(row.height_cm, units)
  const [w, wi] = lengthText(row.wingspan_cm, units)
  const s = row.strength_tests ?? {}
  return {
    units,
    height: h,
    heightIn: hi,
    weight: massText(row.weight_kg, units),
    wingspan: w,
    wingspanIn: wi,
    grade: row.max_grade ?? '',
    days: str(row.days_per_week),
    sex: row.sex === 'male' || row.sex === 'female' ? row.sex : '',
    injuries: (row.injuries ?? []).map((j) => ({ ...j, note: j.note ?? '' })),
    tests: Object.fromEntries(TESTS.map((t) => [t.field, t.kind === 'load' ? massText(s[t.key], units) : str(s[t.key])])) as Record<TestField, string>,
  }
}

/** Same values in the other units (what the units toggle does). */
export function switchUnits(f: ProfileForm, units: Units): ProfileForm {
  if (units === f.units) return f
  const h = lengthCm(f.height, f.heightIn, f.units)
  const w = lengthCm(f.wingspan, f.wingspanIn, f.units)
  const kg = massKg(f.weight, f.units)
  const tests = { ...f.tests }
  for (const t of TESTS) {
    if (t.kind !== 'load') continue
    const v = massKg(f.tests[t.field], f.units)
    if (typeof v === 'number') tests[t.field] = massText(v, units)
  }
  const [hh, hi] = typeof h === 'number' ? lengthText(h, units) : [f.height, f.heightIn]
  const [ww, wi] = typeof w === 'number' ? lengthText(w, units) : [f.wingspan, f.wingspanIn]
  return {
    ...f,
    units,
    height: hh,
    heightIn: hi,
    wingspan: ww,
    wingspanIn: wi,
    weight: typeof kg === 'number' ? massText(kg, units) : f.weight,
    tests,
  }
}

export type FieldKey = 'height' | 'weight' | 'wingspan' | 'grade' | 'days' | TestField | `note${number}`

/**
 * Checks the form and builds the row. `errors` says what to fix, per field, in plain words. `prev` = the tests as
 * last saved: `tested_at` becomes `today` when any test value differs from them, else it stays as it was.
 */
export function toRow(f: ProfileForm, today = new Date().toISOString().slice(0, 10), prev: StrengthTests | null = null): { row: ProfileRow | null; errors: Partial<Record<FieldKey, string>> } {
  const errors: Partial<Record<FieldKey, string>> = {}
  const u = f.units
  const inRange = (key: FieldKey, v: number | null | 'bad', lo: number, hi: number, what: string) => {
    if (v === 'bad') errors[key] = 'Enter a number.'
    else if (v !== null && (v < lo || v > hi)) errors[key] = what
    return v === 'bad' ? null : v
  }
  const cmRange = (lo: number, hi: number) =>
    u === 'metric' ? `Enter ${lo}–${hi} cm.` : `Enter ${lengthText(lo, u).join(' ft ')} in to ${lengthText(hi, u).join(' ft ')} in.`
  const kgRange = (lo: number, hi: number) => (u === 'metric' ? `Enter ${lo}–${hi} kg.` : `Enter ${Math.round(lo / KG_PER_LB)}–${Math.round(hi / KG_PER_LB)} lb.`)

  const height_cm = inRange('height', lengthCm(f.height, f.heightIn, u), 100, 230, cmRange(100, 230))
  const weight_kg = inRange('weight', massKg(f.weight, u), 25, 200, kgRange(25, 200))
  const wingspan_cm = inRange('wingspan', lengthCm(f.wingspan, f.wingspanIn, u), 100, 250, cmRange(100, 250))
  const max_grade = f.grade && (GRADES as readonly string[]).includes(f.grade) ? f.grade : null
  const days = num(f.days)
  const days_per_week = days === 'bad' || days === null || !Number.isInteger(days) || days < 1 || days > 7 ? null : days

  f.injuries.forEach((j, i) => {
    if (j.note.length > NOTE_MAX) errors[`note${i}`] = `Keep the note under ${NOTE_MAX} characters.`
  })
  const injuries: Injury[] = f.injuries.slice(0, MAX_INJURIES).map((j) => ({ area: j.area, side: j.side, status: j.status, severity: j.severity, note: j.note.trim() || null }))

  const tests: StrengthTests = {}
  for (const t of TESTS) {
    const raw = f.tests[t.field]
    if (t.kind === 'count') {
      const n = num(raw)
      if (n !== null && (n === 'bad' || !Number.isInteger(n) || n < t.lo || n > t.hi)) errors[t.field] = `Enter a whole number, ${t.lo}–${t.hi}.`
      else if (n !== null) tests[t.key] = n
    } else if (t.kind === 'seconds') {
      const v = inRange(t.field, num(raw), t.lo, t.hi, `Enter ${t.lo}–${t.hi} seconds.`)
      if (v !== null && !errors[t.field]) tests[t.key] = r1(v)
    } else {
      const v = inRange(t.field, massKg(raw, u), t.lo, t.hi, kgRange(t.lo, t.hi).replace('Enter', 'Enter added load of'))
      if (v !== null && !errors[t.field]) tests[t.key] = v
    }
  }
  const changed = TESTS.some((t) => (tests[t.key] ?? null) !== (prev?.[t.key] ?? null))
  const hasAny = Object.keys(tests).length > 0
  if (hasAny) tests.tested_at = changed || !prev?.tested_at ? today : prev.tested_at

  if (Object.keys(errors).length) return { row: null, errors }
  return {
    row: { height_cm, weight_kg, wingspan_cm, max_grade, days_per_week, sex: f.sex || null, injuries, strength_tests: hasAny ? tests : null },
    errors,
  }
}

/** A new injury row, with the most common answers preselected. */
export const newInjury = (): ProfileForm['injuries'][number] => ({ area: 'finger', side: 'none', status: 'current', severity: 'unknown', note: '' })

/**
 * A 1RM as % of bodyweight: (bodyweight + added) ÷ bodyweight, e.g. +20 kg at 70 kg → "129% of bodyweight".
 * null when either is missing or not a number. Both are read in the form's units.
 */
export function pctOfBodyweight(f: ProfileForm, field: TestField): string | null {
  const w = massKg(f.weight, f.units)
  const add = massKg(f.tests[field], f.units)
  if (typeof w !== 'number' || typeof add !== 'number' || w <= 0) return null
  return `${Math.round(((w + add) / w) * 100)}% of bodyweight`
}

/**
 * The columns the web writes to `profiles` (2026-12-01): everything but `injuries`. Injuries live in Recovery (the
 * backend's injuries table feeds the plan rules), so a profile save never touches profiles.injuries.
 */
export function profileUpsert(row: ProfileRow): Omit<ProfileRow, 'injuries' | 'wingspan_cm'> {
  // Injuries live in Recovery (never sent). Height is saved again since 2026-12-17 (the plan targets scale with it);
  // wingspan is still not asked, so its column stays untouched. strength_tests is one jsonb value: an upsert replaces
  // it, so keys left out here (the legacy tests) are gone from it after the user's next save.
  const { injuries: _i, wingspan_cm: _w, ...rest } = row
  void _i
  void _w
  // Only the six current keys (and tested_at) go out, whatever the row holds.
  if (rest.strength_tests) {
    const t: StrengthTests = { ...rest.strength_tests }
    for (const k of LEGACY_TEST_KEYS) delete t[k]
    rest.strength_tests = Object.keys(t).some((k) => k !== 'tested_at') ? t : null
  }
  return rest
}

/** The profile is enough for a plan once it has a grade or training days (the rest is optional). */
export const profileReady = (row: Pick<ProfileRow, 'max_grade' | 'days_per_week'> | null) => !!row && (row.max_grade != null || row.days_per_week != null)
