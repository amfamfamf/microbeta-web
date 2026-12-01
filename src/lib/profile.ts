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
export interface StrengthTests {
  hang_20mm_10s_kg?: number | null
  pullups_max?: number | null
  lockoff_90_s?: number | null
  tested_at?: string | null
}
export interface ProfileRow {
  user_id?: string
  height_cm: number | null
  weight_kg: number | null
  wingspan_cm: number | null
  max_grade: string | null
  days_per_week: number | null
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
  injuries: { area: Area; side: Side; status: Status; severity: Severity; note: string }[]
  hang: string
  pullups: string
  lockoff: string
  testedAt: string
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

export function emptyForm(units: Units = 'metric'): ProfileForm {
  return { units, height: '', heightIn: '', weight: '', wingspan: '', wingspanIn: '', grade: '', days: '', injuries: [], hang: '', pullups: '', lockoff: '', testedAt: '' }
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
    injuries: (row.injuries ?? []).map((j) => ({ ...j, note: j.note ?? '' })),
    hang: massText(s.hang_20mm_10s_kg, units),
    pullups: str(s.pullups_max),
    lockoff: str(s.lockoff_90_s),
    testedAt: s.tested_at ?? '',
  }
}

/** Same values in the other units (what the units toggle does). */
export function switchUnits(f: ProfileForm, units: Units): ProfileForm {
  if (units === f.units) return f
  const h = lengthCm(f.height, f.heightIn, f.units)
  const w = lengthCm(f.wingspan, f.wingspanIn, f.units)
  const kg = massKg(f.weight, f.units)
  const hang = massKg(f.hang, f.units)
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
    hang: typeof hang === 'number' ? massText(hang, units) : f.hang,
  }
}

export type FieldKey = 'height' | 'weight' | 'wingspan' | 'grade' | 'days' | 'hang' | 'pullups' | 'lockoff' | 'testedAt' | `note${number}`

/** Checks the form and builds the row. `errors` says what to fix, per field, in plain words. */
export function toRow(f: ProfileForm, today = new Date().toISOString().slice(0, 10)): { row: ProfileRow | null; errors: Partial<Record<FieldKey, string>> } {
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

  const hang = inRange('hang', massKg(f.hang, u), -50, 150, kgRange(-50, 150).replace('Enter', 'Enter added load of'))
  const pulls = num(f.pullups)
  if (pulls !== null && (pulls === 'bad' || !Number.isInteger(pulls) || pulls < 0 || pulls > 60)) errors.pullups = 'Enter a whole number, 0–60.'
  const lockoff = inRange('lockoff', num(f.lockoff), 0, 120, 'Enter 0–120 seconds.')
  const tested = f.testedAt.trim()
  if (tested && (!/^\d{4}-\d{2}-\d{2}$/.test(tested) || tested > today)) errors.testedAt = 'Pick a date that is not in the future.'
  const tests: StrengthTests = {}
  if (hang !== null) tests.hang_20mm_10s_kg = hang
  if (typeof pulls === 'number' && !errors.pullups) tests.pullups_max = pulls
  if (lockoff !== null) tests.lockoff_90_s = r1(lockoff)
  if (tested && !errors.testedAt) tests.tested_at = tested

  if (Object.keys(errors).length) return { row: null, errors }
  return {
    row: { height_cm, weight_kg, wingspan_cm, max_grade, days_per_week, injuries, strength_tests: Object.keys(tests).length ? tests : null },
    errors,
  }
}

/** A new injury row, with the most common answers preselected. */
export const newInjury = (): ProfileForm['injuries'][number] => ({ area: 'finger', side: 'none', status: 'current', severity: 'unknown', note: '' })
