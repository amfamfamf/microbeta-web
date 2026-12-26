import { CAMPUS_V2_ON, CAMPUS_FEET_ON } from './flags.ts'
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
  /** v1.97: 90° lock-off hold, whole seconds 0-120 (Pulling). */
  lockoff_90_s?: number | null
  /** v1.97: hanging leg raise, strict reps 0-60 (Tension = core). */
  hanging_leg_raise_reps?: number | null
  /** v1.99: phase tests, one phase per leg, whole 0..4 (Elderly, Beginner, Intermediate, Advanced, Pro). Foot placement and Ankle & calf. */
  target_tap_left?: number | null
  target_tap_right?: number | null
  calf_raise_left?: number | null
  calf_raise_right?: number | null
  /** v1.99: the optional finer numbers (placing a Pro leg inside V10..V13+). */
  target_tap_hits_pro?: number | null
  calf_raise_reps_1leg?: number | null
  calf_raise_added_kg?: number | null
  /** v1.53: campus board max reach, ladder level 0–8. */
  campus_level?: number | null
  /** v1.60: the edge the max hang was tested on, 20 | 25 | 30 | 35 mm (null/missing = 20). */
  finger_edge_mm?: number | null
  /** v1.84 (`CAMPUS_V2_ON`): the furthest move done on the 20 mm and the 30 mm campus rungs, whole 0-10 (an index of `CAMPUS_MOVES`). */
  campus_20_level?: number | null
  campus_30_level?: number | null
  /** v1.60: the rung size of the campus test, 20 | 30 mm (null/missing = 20). */
  campus_rung_mm?: number | null
  /** v1.77: the repeaters edge (20, 25, 30, 35; missing = 20). Needs the DB migration (`REPEATERS_EDGE_ON`). */
  repeaters_edge_mm?: number | null
  /** v1.53: the V grade you can finish 4x4s at, 0–12. */
  four_by_four_grade?: number | null
  /** v1.81 (since v1.97 the Board climbing area): the V grade of the hardest benchmark problem done on each board, whole 0-17. */
  moon_board_v?: number | null
  kilter_board_v?: number | null
  board_other_v?: number | null
  /** v1.81: the campus test done with feet on (1); null/missing = feet off. */
  campus_feet?: number | null
  /** v1.53: repeaters (7 s on, 3 s off, 20 mm) reps to failure. */
  repeaters_reps?: number | null
  tested_at?: string | null
}

export type TestField = 'pullup1rm' | 'pullupsMax' | 'lockoff' | 'hang1rm' | 'legRaise' | 'lsit' | 'campus' | 'campus20' | 'campus30' | 'fourByFour' | 'repeaters' | 'moonBoard' | 'kilterBoard' | 'otherBoard' | 'tapLeft' | 'tapRight' | 'tapHits' | 'calfLeft' | 'calfRight' | 'calfReps' | 'calfAdded'
/**
 * The six areas of the grade estimate (contract v1.97), in display order (`GET /strength/options` `areas[].order`): Fingers (`max`),
 * Pulling (`general`), Power, Endurance (`power_endurance`), Tension (`tension` = CORE since v1.97: leg raise, L-sit) and Board
 * climbing (`board`: MoonBoard, Kilter, Tension Board; before v1.97 these were `tension`). Aerobic and rope tests are not asked.
 */
export type TestArea = 'general' | 'max' | 'power' | 'power_endurance' | 'tension' | 'board' | 'foot' | 'ankle'
export const TEST_AREAS: { area: TestArea; label: string }[] = [
  { area: 'max', label: 'Fingers' },
  { area: 'general', label: 'Pulling' },
  { area: 'power', label: 'Power' },
  { area: 'power_endurance', label: 'Power endurance' },
  { area: 'tension', label: 'Tension' },
  { area: 'board', label: 'Board climbing' },
  { area: 'foot', label: 'Foot placement' },
  { area: 'ankle', label: 'Ankle & calf' },
]
/** THE area names (one map for the bars, editor titles, limiter text and plan why; the backend's own labels never override it). */
export const AREA_LABEL: Record<string, string> = Object.fromEntries(TEST_AREAS.map((a) => [a.area, a.label]))
/** v1.60: the edge sizes of the max hang, and the campus rung sizes, in mm. 20 is the scale every score is converted to. */
/** The areas every climber has tests for. Tension and Board climbing are optional: never "missing", never needed for "all rated", and their bar shows once rated. */
/** The areas every climber is asked about at first; the other four are optional (never "missing"). */
export const OPTIONAL_AREAS: TestArea[] = ['tension', 'board', 'foot', 'ankle']
export const CORE_AREAS = TEST_AREAS.filter((a) => !OPTIONAL_AREAS.includes(a.area))
export const EDGES = [35, 30, 25, 20]
export const RUNGS = [20, 30]
/** The lowest added weight a test may hold: its own floor, and never below minus body weight (a DB check on writes). */
export const loadFloor = (t: { lo: number }, weightKg: number | null) => (weightKg != null && t.lo < 0 ? Math.max(t.lo, -weightKg) : t.lo)

/**
 * v1.84 campus moves (index = the stored level 0-10) with the strength grade each earns on the 20 mm and the 30 mm rungs.
 * A move is the rung numbers counted from the bottom: 1-5-8 = start on rung 1, reach rung 5, then rung 8. Mirrors the backend (a test checks the list).
 */
export const CAMPUS_MOVES: { label: string; v20: string; v30: string }[] = [
  { label: '1-2-3, feet on', v20: 'V3', v30: 'V2' },
  { label: '1-2-3, feet off', v20: 'V4', v30: 'V3' },
  { label: '1-2-3-4', v20: 'V5', v30: 'V4' },
  { label: '1-3-5', v20: 'V6', v30: 'V5' },
  { label: '1-3-5-7', v20: 'V7', v30: 'V6' },
  { label: '1-4-7', v20: 'V8', v30: 'V7' },
  { label: '1-5-7', v20: 'V9', v30: 'V8' },
  { label: '1-5-8', v20: 'V10', v30: 'V9' },
  { label: '1-6-9', v20: 'V11', v30: 'V10' },
  { label: '1-6-10', v20: 'V12', v30: 'V11' },
  { label: '1-5-9', v20: 'V13', v30: 'V12' },
]
/** The dropdown of one campus field: "Not tested", then each move with the grade it earns on that rung ("1-2-3-4 · V5"). */
const campusDropdown = (): [string, string][] => [['', 'Not tested'], ...CAMPUS_MOVES.map((m, i) => [String(i), m.label] as [string, string])]
export const CAMPUS_KEYS = ['campus_level', 'campus_20_level', 'campus_30_level']

/** Campus board ladder levels (v1.53); `campus_level` is the number. */
export const CAMPUS_LEVELS = ['Not yet 1-2-3', '1-2-3', '1-2-3-4', '1-3-5', '1-4-7', '1-5-7', '1-5-8', '1-5-8', '1-6-9']
/** Level 7 grades the same as level 6 on both rungs, so it is not offered again (an already saved 7 still shows, as 1-5-8). */
export const campusOptions = (current: string): [string, string][] => CAMPUS_LEVELS.map((l, i) => [String(i), l] as [string, string]).filter(([v]) => v !== '7' || current === '7')
export interface TestDef {
  field: TestField
  key: Exclude<keyof StrengthTests, 'tested_at' | 'bar_hang_s' | 'finger_hang_s'>
  area: TestArea
  /** 'load' = added weight (kg or lb), scored as a % of body weight; 'count' = a whole number. */
  kind: 'seconds' | 'count' | 'load'
  lo: number
  hi: number
  label: string
  how: string
  /** A fixed list of answers (value, words) instead of a number box. */
  options?: [string, string][]
  /** The word after a number box ('reps', 's'); a V grade shows a 'V' before it instead (`vGrade`). */
  unit?: 'reps' | 's'
  /** One decimal allowed (the L-sit seconds). */
  decimal?: boolean
  /** v1.99: one leg of a phase test (the picker shows the 5 phases). */
  phase?: { test: PhaseTestKey; leg: 'left' | 'right' }
  /** v1.99: an optional finer number of a phase test (placing a Pro leg inside V10..V13+). */
  finerOf?: PhaseTestKey
}
export type PhaseTestKey = 'target_tap' | 'calf_raise'
export interface PhaseInfo {
  test: PhaseTestKey
  area: TestArea
  label: string
  help: string
  steps: string[]
  cue: string
  phases: { value: number; name: string; description: string }[]
}
/**
 * v1.99 phase tests, built in as the fallback (a copy of `GET /strength/options` `tests[]` of the two `kind: "phase"` tests); the page
 * shows the backend's own words when the fetch works (`phaseInfo` in strengthOptions.ts). Keys, limits and area stay the web's.
 */
export const PHASE_TESTS: Record<PhaseTestKey, PhaseInfo> = {
  target_tap: {
    test: 'target_tap',
    area: 'foot',
    label: 'Target tapping and reaching',
    help: 'Tap targets on the floor with your free foot while you stand on the other leg. Pick the highest phase where you finish every round with clean form and no pain, for each leg. Do the left and the right leg separately.',
    steps: ['Place targets on the floor using the distances for your phase.', 'Stand or sit as your phase says.', 'Stay tall on your standing leg.', 'Reach your free foot out and tap the first target with your toe.', 'Keep your eyes on the target until your toe lands.', 'Return to the start, then tap the next target.'],
    cue: 'This trains aim and reach together: your foot goes to a chosen spot while the standing ankle stays steady.',
    phases: [
      { value: 0, name: 'Elderly', description: 'Sit in a sturdy chair. 4 large targets (9-inch paper plates) in front, within easy reach (6-10 in), none to the side or behind, flat floor. 5 taps per foot.' },
      { value: 1, name: 'Beginner', description: 'Stand beside a counter with one hand on it. 4 saucer-size (6 in) targets in front (10-14 in) and to the side (8-10 in). 2 rounds per leg.' },
      { value: 2, name: 'Intermediate', description: 'Stand on one leg, no hand support. 6 coin-size (about 1 in) targets: front 12-18 in, side 10-14 in, behind 8-12 in. 2 rounds per leg.' },
      { value: 3, name: 'Advanced', description: 'Stand on a folded towel. 6 targets farther apart (front 18-24 in, side 14-20 in, behind 12-16 in); a friend calls the order. 3 rounds per leg.' },
      { value: 4, name: 'Pro', description: 'Stand on a foam pad. Small coin targets (under 1 in), 6 of them: front 24-30 in, side 20-24 in, behind 16-20 in, height 0-6 in (books or a step); a friend calls a random order at one tap per second; hold the last tap 2 s. 3 rounds per leg.' },
    ],
  },
  calf_raise: {
    test: 'calf_raise',
    area: 'ankle',
    label: 'Calf raises',
    help: 'Rise onto your toes. Pick the highest phase where you finish every set with clean form and no pain, for each leg. Do the left and the right leg separately where the phase is one-leg.',
    steps: ['Stand with your heels at the edge of a step, or on flat ground in early phases.', 'Rise onto your toes.', 'Pause at the top for 1 second.', 'Lower slowly.'],
    cue: 'The calf muscle lifts your heel. It drives you onto small footholds.',
    phases: [
      { value: 0, name: 'Elderly', description: 'Flat ground, hold a counter with both hands. Rise on both feet, lower over 2 s. 2 sets of 8.' },
      { value: 1, name: 'Beginner', description: 'Flat ground, touch the counter lightly. Both feet, lower over 3 s. 3 sets of 10.' },
      { value: 2, name: 'Intermediate', description: 'Both feet on the edge of a step, lower over 3 s. 3 sets of 8-12.' },
      { value: 3, name: 'Advanced', description: 'One leg on a step, touch a wall for balance only. 3 sets of 8-12 per leg.' },
      { value: 4, name: 'Pro', description: 'One leg holding a dumbbell, pause 1 s at the top, lower over 3 s. 4 sets of 6-8 per leg.' },
    ],
  },
}
const phaseOptions = (t: PhaseTestKey): [string, string][] => [['', 'Not tested'], ...PHASE_TESTS[t].phases.map((p) => [String(p.value), p.name] as [string, string])]

/**
 * The tests the form shows and writes (v1.53, 2026-12-17): six bouldering tests in four areas. A weighted test's value
 * is added kg (negative = assisted), scored against body weight: (weight + added) ÷ weight. The v1.31 keys the form no
 * longer asks (`LEGACY_TEST_KEYS`) are never written.
 */
export const ALL_TESTS: TestDef[] = [
  {
    field: 'pullup1rm',
    key: 'pullup_1rm_added_kg',
    area: 'general',
    kind: 'load',
    lo: -50,
    hi: 150,
    label: 'Weighted pull-up',
    how: '1 rep max: one strict pull-up with the most weight you can add. Enter the weight you added. If you used assistance, switch to − (minus) and enter how much.',
  },
  {
    field: 'pullupsMax',
    key: 'pullups_max',
    area: 'general',
    kind: 'count',
    lo: 0,
    hi: 60,
    label: 'Max pull-ups',
    unit: 'reps',
    how: 'Body weight only. The most strict pull-ups you can do in a row.',
  },
  {
    field: 'lockoff',
    key: 'lockoff_90_s',
    area: 'general',
    kind: 'count',
    lo: 0,
    hi: 120,
    unit: 's',
    label: '90° lock-off hold',
    how: '90° lock-off hold. Body weight only. Pull up until your elbows are bent 90°, then hold as long as you can. Enter the seconds.',
  },
  {
    field: 'hang1rm',
    key: 'finger_1rm_added_kg',
    area: 'max',
    kind: 'load',
    lo: -50,
    hi: 150,
    label: 'Max hang',
    how: '7 s hang. Hang an edge for 7 s with the most weight you can. Pick the edge size, then enter the weight you added. If you need help to hold your body weight, switch to − (minus) and enter how much.',
  },
  {
    field: 'campus',
    key: 'campus_level',
    area: 'power',
    kind: 'count',
    lo: 0,
    hi: 8,
    label: 'Campus board',
    how: 'The furthest ladder you can finish. A ladder is the rungs you move your hands to, counted from the bottom: 1-5-8 means start on rung 1, reach to rung 5, then to rung 8. Pick the rung size you used.',
    options: [['', 'Not tested'], ...CAMPUS_LEVELS.map((l, i) => [String(i), l] as [string, string])], // the page hides level 7 (`campusOptions`)
  },
  {
    field: 'campus20',
    key: 'campus_20_level',
    area: 'power',
    kind: 'count',
    lo: 0,
    hi: 10,
    label: 'Campus board, 20 mm',
    how: 'The furthest move you can finish on 20 mm rungs. A move is the rungs you reach to, counted from the bottom: 1-5-8 means start on rung 1, reach to rung 5, then to rung 8. Leave it empty if you have not tried.',
    options: campusDropdown(),
  },
  {
    field: 'campus30',
    key: 'campus_30_level',
    area: 'power',
    kind: 'count',
    lo: 0,
    hi: 10,
    label: 'Campus board, 30 mm',
    how: 'The furthest move you can finish on 30 mm rungs (bigger, easier rungs). A move is the rungs you reach to, counted from the bottom: 1-5-8 means start on rung 1, reach to rung 5, then to rung 8. Leave it empty if you have not tried.',
    options: campusDropdown(),
  },
  {
    field: 'fourByFour',
    key: 'four_by_four_grade',
    area: 'power_endurance',
    kind: 'count',
    lo: 0,
    hi: 12,
    label: '4x4',
    how: 'The V grade you can finish. Four problems, four times, with little rest. Enter the number of the V grade (7 for V7). V11 or higher is the max grade.',
  },
  {
    field: 'repeaters',
    key: 'repeaters_reps',
    area: 'power_endurance',
    kind: 'count',
    lo: 0,
    hi: 60,
    unit: 'reps',
    label: 'Bodyweight repeaters',
    how: 'Reps to failure, body weight only. Hang an edge for 7 s, rest 3 s, and repeat (20 mm unless you pick another edge). Enter how many hangs you finish.',
  },
  {
    field: 'legRaise',
    key: 'hanging_leg_raise_reps',
    area: 'tension',
    kind: 'count',
    lo: 0,
    hi: 60,
    unit: 'reps',
    label: 'Hanging leg raise',
    how: 'Hanging leg raise. Hang from a bar and lift your straight legs until your toes touch the bar. No swinging. Enter how many strict reps you can do.',
  },
  {
    field: 'lsit',
    key: 'lsit_s',
    area: 'tension',
    kind: 'seconds',
    lo: 0,
    hi: 300,
    unit: 's',
    decimal: true,
    label: 'L-sit',
    how: 'Hold your body up on two parallel bars or the floor with your legs straight out in front of you. Enter how many seconds you can hold it.',
  },
  {
    field: 'moonBoard',
    key: 'moon_board_v',
    area: 'board',
    kind: 'count',
    lo: 0,
    hi: 17,
    label: 'MoonBoard',
    how: 'The V grade of the hardest benchmark problem you can finish on a MoonBoard. Enter the number (6 for V6).',
  },
  {
    field: 'kilterBoard',
    key: 'kilter_board_v',
    area: 'board',
    kind: 'count',
    lo: 0,
    hi: 17,
    label: 'Kilter Board',
    how: 'The V grade of the hardest benchmark problem you can finish on a Kilter Board. Enter the number (6 for V6).',
  },
  {
    field: 'otherBoard',
    key: 'board_other_v',
    area: 'board',
    kind: 'count',
    lo: 0,
    hi: 17,
    label: 'Tension Board',
    how: 'Tension Board, or any other board with benchmark problems (Decoy, a home board). Enter the V grade of the hardest one you can finish.',
  },
  {
    field: 'tapLeft',
    key: 'target_tap_left',
    area: 'foot',
    kind: 'count',
    lo: 0,
    hi: 4,
    label: 'Left leg',
    how: PHASE_TESTS.target_tap.help,
    options: phaseOptions('target_tap'),
    phase: { test: 'target_tap', leg: 'left' },
  },
  {
    field: 'tapRight',
    key: 'target_tap_right',
    area: 'foot',
    kind: 'count',
    lo: 0,
    hi: 4,
    label: 'Right leg',
    how: PHASE_TESTS.target_tap.help,
    options: phaseOptions('target_tap'),
    phase: { test: 'target_tap', leg: 'right' },
  },
  {
    field: 'tapHits',
    key: 'target_tap_hits_pro',
    area: 'foot',
    kind: 'count',
    lo: 0,
    hi: 10,
    label: 'Taps hit out of 10 at the Pro layout',
    how: 'Optional. Only used when you reached Pro on your weaker leg: how many of 10 taps landed on the target. 0-3 = V10, 4-6 = V11, 7-9 = V12, 10 = V13+.',
    finerOf: 'target_tap',
  },
  {
    field: 'calfLeft',
    key: 'calf_raise_left',
    area: 'ankle',
    kind: 'count',
    lo: 0,
    hi: 4,
    label: 'Left leg',
    how: PHASE_TESTS.calf_raise.help,
    options: phaseOptions('calf_raise'),
    phase: { test: 'calf_raise', leg: 'left' },
  },
  {
    field: 'calfRight',
    key: 'calf_raise_right',
    area: 'ankle',
    kind: 'count',
    lo: 0,
    hi: 4,
    label: 'Right leg',
    how: PHASE_TESTS.calf_raise.help,
    options: phaseOptions('calf_raise'),
    phase: { test: 'calf_raise', leg: 'right' },
  },
  {
    field: 'calfReps',
    key: 'calf_raise_reps_1leg',
    area: 'ankle',
    kind: 'count',
    lo: 0,
    hi: 60,
    unit: 'reps',
    label: 'One-leg calf raise reps',
    how: 'Optional. Only used when you reached Pro on your weaker leg: clean one-leg reps with a 1 s pause at the top.',
    finerOf: 'calf_raise',
  },
  {
    field: 'calfAdded',
    key: 'calf_raise_added_kg',
    area: 'ankle',
    kind: 'load',
    lo: 0,
    hi: 100,
    label: 'Added load on the one-leg calf raise',
    how: 'Optional, with the reps above. Reps x (body weight + added) / body weight places you: under 10 = V10, 10 = V11, 14 = V12, 18 or more = V13+.',
    finerOf: 'calf_raise',
  },
]
/**
 * How wide a test's row is in the Edit strength data grid (a 6-column grid): short whole numbers (reps, seconds) sit two per row
 * ('half'), the three boards three per row ('third'), everything else (weights, dropdowns, chips, 4x4, repeaters) is 'full'.
 */
export const testLayout = (t: Pick<TestDef, 'field'>): 'full' | 'half' | 'third' =>
  t.field === 'moonBoard' || t.field === 'kilterBoard' || t.field === 'otherBoard' ? 'third' : t.field === 'pullupsMax' || t.field === 'lockoff' || t.field === 'legRaise' || t.field === 'lsit' ? 'half' : 'full'
/** The short labels of the tests that sit two or three per row (so no label wraps); the full names are in the "?" help. */
export const BOARD_SHORT: Partial<Record<TestField, string>> = { moonBoard: 'Moon', kilterBoard: 'Kilter', otherBoard: 'Tension', lockoff: 'Lock-off 90°', legRaise: 'Leg raise' }
/** The value of the Pro phase (the top of the 0..4 pickers). */
export const PRO_PHASE = 4
/** v1.99: the finer numbers of a phase test count only when a leg is on Pro (they place a Pro leg inside V10..V13+); otherwise they are hidden and not sent (the typed text stays in the form). */
export const finerShown = (f: Pick<ProfileForm, 'tests'>, test: PhaseTestKey): boolean => {
  const legs = ALL_TESTS.filter((t) => t.phase?.test === test).map((t) => f.tests[t.field].trim()).filter((v) => v !== '')
  return legs.length > 0 && legs.every((v) => v === String(PRO_PHASE))
}
/** One leg on Pro and the other below it: the finer numbers are hidden (the backend scores them only when the weaker entered leg is Pro). */
export const finerMixed = (f: Pick<ProfileForm, 'tests'>, test: PhaseTestKey): boolean => {
  const legs = ALL_TESTS.filter((t) => t.phase?.test === test).map((t) => f.tests[t.field].trim()).filter((v) => v !== '')
  return legs.includes(String(PRO_PHASE)) && !legs.every((v) => v === String(PRO_PHASE))
}
export const TESTS: TestDef[] = ALL_TESTS.filter((t) => (t.field === 'campus' ? !CAMPUS_V2_ON : t.field === 'campus20' || t.field === 'campus30' ? CAMPUS_V2_ON : true))
/** v1.31 keys the form no longer asks: never written by the web (`pullups_max` counts again since v1.53). */
export const LEGACY_TEST_KEYS = ['bar_hang_s', 'finger_hang_s'] as const
/** v1.32: sets the strength targets. null = not set. */
export type Sex = 'male' | 'female'

export interface ProfileRow {
  user_id?: string
  height_cm: number | null
  weight_kg: number | null
  wingspan_cm: number | null
  max_grade: string | null
  days_per_week: number | null
  /** v1.56 (optional): the weekdays the user can train, 0 = Mon .. 6 = Sun, sorted. null/missing = not set. */
  train_days?: number[] | null
  /** The equipment the user has access to (ids of `EQUIPMENT`). null/missing = not set. */
  equipment?: string[] | null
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
  /** The weekdays the user can train (0 = Mon .. 6 = Sun, sorted). [] = not set. */
  trainDays: number[]
  /** Ids of `EQUIPMENT`, in list order. [] = not set. */
  equipment: string[]
  /** '' = not set. */
  sex: '' | Sex
  injuries: { area: Area; side: Side; status: Status; severity: Severity; note: string }[]
  /** The six tests, as typed, in the form's units. */
  tests: Record<TestField, string>
  /** v1.60: the edge of the max hang (20, 25, 30, 35 mm) and the campus rung (20, 30 mm). 20 = the default. */
  fingerEdge: number
  /** Repeaters edge (20 default). UI only until the backend takes it (`REPEATERS_EDGE_ON`). */
  repeatersEdge: number
  campusRung: number
  /** v1.81: the campus test done with feet on. */
  campusFeet: boolean
}

const CM_PER_IN = 2.54
const KG_PER_LB = 0.45359237

const num = (s: string): number | null | 'bad' => {
  const t = s.trim().replace(',', '.').replace(/\u2212/g, '-') // U+2212 (a typed or pasted minus sign) is a minus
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

/** Whole numbers only (2026-12-17): the typed number is rounded in the user's unit first (160.4 lb → 160 lb), then converted. */
const massKg = (s: string, units: Units): number | null | 'bad' => {
  const x = num(s)
  if (x === null || x === 'bad') return x
  const whole = Math.round(x)
  return r1(units === 'metric' ? whole : whole * KG_PER_LB)
}
/** kg → whole kg or whole lb, as text. */
const massText = (kg: number | null | undefined, units: Units) => (kg == null ? '' : String(Math.round(units === 'metric' ? kg : kg / KG_PER_LB)))

const emptyTests = (): Record<TestField, string> => Object.fromEntries(TESTS.map((t) => [t.field, ''])) as Record<TestField, string>

/** What the user can use (ids are the backend's). */
export const EQUIPMENT = [
  { id: 'gym', label: 'Climbing gym' },
  { id: 'hangboard', label: 'Hangboard' },
  { id: 'board', label: 'Board (Kilter, Moon, Tension)' },
  { id: 'campus', label: 'Campus board' },
  { id: 'weights', label: 'Weights' },
] as const
/** Known ids only, no repeats, in list order. */
export function cleanEquipment(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return EQUIPMENT.map((e) => e.id).filter((id) => v.includes(id))
}
export const toggleEquipment = (list: string[], id: string): string[] => cleanEquipment(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
/** The short words for the collapsed summary ("Climbing gym, Hangboard"). */
export const equipmentSummary = (list: string[]): string => EQUIPMENT.filter((e) => list.includes(e.id)).map((e) => (e.id === 'board' ? 'Board' : e.label)).join(', ')

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

/** Whole weekday numbers 0..6, no repeats, sorted; anything else is dropped. */
export function cleanTrainDays(v: unknown): number[] {
  if (!Array.isArray(v)) return []
  return [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b)
}
/** Add the weekday if it is off, remove it if it is on. */
export const toggleTrainDay = (days: number[], d: number, keepOne = false): number[] => {
  if (keepOne && days.length === 1 && days[0] === d) return days // the last chosen day stays on
  return cleanTrainDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])
}
/** With the weekday picker the max days IS the number of chosen days (the slider is gone). No day chosen: keep what was there. */
export const daysFromPicker = (trainDays: number[], current: string): string => (trainDays.length > 0 ? String(trainDays.length) : current)

/**
 * "Max days in the gym" cannot exceed the number of days the user can train: when weekdays are chosen and the max is more,
 * the max drops to the count, quietly. No weekdays chosen (or no max): unchanged.
 */
export function clampMaxDays(days: string, trainDays: number[]): string {
  const n = Number(days)
  return trainDays.length > 0 && days !== '' && Number.isFinite(n) && n > trainDays.length ? String(trainDays.length) : days
}

export function emptyForm(units: Units = 'metric'): ProfileForm {
  return { units, height: '', heightIn: '', weight: '', wingspan: '', wingspanIn: '', grade: '', days: '', trainDays: [], equipment: [], sex: '', injuries: [], tests: emptyTests(), fingerEdge: 20, repeatersEdge: 20, campusRung: 20, campusFeet: false }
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
    trainDays: cleanTrainDays(row.train_days),
    equipment: cleanEquipment(row.equipment),
    sex: row.sex === 'male' || row.sex === 'female' ? row.sex : '',
    injuries: (row.injuries ?? []).map((j) => ({ ...j, note: j.note ?? '' })),
    tests: Object.fromEntries(TESTS.map((t) => [t.field, t.kind === 'load' ? massText(s[t.key], units) : str(s[t.key])])) as Record<TestField, string>,
    fingerEdge: EDGES.includes(s.finger_edge_mm ?? 20) ? (s.finger_edge_mm ?? 20) : 20,
    repeatersEdge: EDGES.includes(s.repeaters_edge_mm ?? 20) ? (s.repeaters_edge_mm ?? 20) : 20,
    campusRung: RUNGS.includes(s.campus_rung_mm ?? 20) ? (s.campus_rung_mm ?? 20) : 20,
    campusFeet: s.campus_feet === 1,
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
  // Whole numbers only: a decimal is rounded, an out-of-range number is clamped to the field's range, text that is not a
  // number counts as empty. No number errors (the form shows the rounded or clamped value on blur: `normalizeForm`).
  const clampTo = (v: number | null | 'bad', lo: number, hi: number) => (v === 'bad' || v === null ? null : Math.min(hi, Math.max(lo, v)))
  const height_cm = clampTo(lengthCm(f.height, f.heightIn, u), 100, 230)
  const weight_kg = clampTo(massKg(f.weight, u), 25, 200)
  const wingspan_cm = clampTo(lengthCm(f.wingspan, f.wingspanIn, u), 100, 250)
  const max_grade = f.grade && (GRADES as readonly string[]).includes(f.grade) ? f.grade : null
  const days = num(f.days)
  const train_days = cleanTrainDays(f.trainDays)
  const equipment = cleanEquipment(f.equipment)
  const maxDays = train_days.length > 0 ? train_days.length : 7
  const days_per_week = days === 'bad' || days === null ? null : Math.min(maxDays, Math.max(1, Math.round(days)))

  f.injuries.forEach((j, i) => {
    if (j.note.length > NOTE_MAX) errors[`note${i}`] = `Keep the note under ${NOTE_MAX} characters.`
  })
  const injuries: Injury[] = f.injuries.slice(0, MAX_INJURIES).map((j) => ({ area: j.area, side: j.side, status: j.status, severity: j.severity, note: j.note.trim() || null }))

  const tests: StrengthTests = {}
  for (const t of TESTS) {
    if (t.finerOf && !finerShown(f, t.finerOf)) continue // typed but hidden (no leg on Pro): kept in the form, never sent
    const raw = f.tests[t.field]
    if (t.kind === 'load') {
      const v = clampTo(massKg(raw, u), loadFloor(t, weight_kg), t.hi)
      if (v !== null) tests[t.key] = v
    } else {
      const n = num(raw)
      if (n !== null && n !== 'bad') tests[t.key] = Math.min(t.hi, Math.max(t.lo, t.decimal ? r1(n) : Math.round(n)))
    }
  }
  // v1.60: the edge and rung are sent only when they differ from the default (null = 20) and their test has a value.
  if (tests.finger_1rm_added_kg != null && f.fingerEdge !== 20) tests.finger_edge_mm = f.fingerEdge
  if (tests.campus_level != null && f.campusRung !== 20) tests.campus_rung_mm = f.campusRung
  if (tests.repeaters_reps != null && f.repeatersEdge !== 20) tests.repeaters_edge_mm = f.repeatersEdge
  if (CAMPUS_FEET_ON && tests.campus_level != null && f.campusFeet) tests.campus_feet = 1
  // v1.84: with the two new campus fields, clear the old single campus values once (BE keeps mapping a stored old key until the new one is set).
  if (CAMPUS_V2_ON && prev) {
    if (prev.campus_level != null) tests.campus_level = null
    if (prev.campus_rung_mm != null) tests.campus_rung_mm = null
    if (prev.campus_feet != null) tests.campus_feet = null
  }
  const changed = TESTS.some((t) => (tests[t.key] ?? null) !== (prev?.[t.key] ?? null)) || (tests.finger_edge_mm ?? 20) !== (prev?.finger_edge_mm ?? 20) || (tests.campus_rung_mm ?? 20) !== (prev?.campus_rung_mm ?? 20) || (tests.repeaters_edge_mm ?? 20) !== (prev?.repeaters_edge_mm ?? 20) || (tests.campus_feet ?? 0) !== (prev?.campus_feet ?? 0)
  const hasAny = Object.keys(tests).length > 0
  if (hasAny) tests.tested_at = changed || !prev?.tested_at ? today : prev.tested_at

  if (Object.keys(errors).length) return { row: null, errors }
  return {
    row: { height_cm, weight_kg, wingspan_cm, max_grade, days_per_week, ...(train_days.length ? { train_days } : {}), ...(equipment.length ? { equipment } : {}), sex: f.sex || null, injuries, strength_tests: hasAny ? tests : null },
    errors,
  }
}

/** A new injury row, with the most common answers preselected. */
export const newInjury = (): ProfileForm['injuries'][number] => ({ area: 'finger', side: 'none', status: 'current', severity: 'unknown', note: '' })

/** The grade slider runs V1..V12 (a stored VB, V0 or V13+ still reads and saves; the thumb sits at the nearest end). */
export const GRADE_SLIDER = { min: 1, max: 12 } as const
/** "V5" → 5; a grade outside the slider → the nearest end; '' or junk → null (not set). */
export function gradeToSlider(g: string): number | null {
  if (g === 'VB') return GRADE_SLIDER.min
  const m = /^V(\d+)$/.exec(g)
  if (!m) return null
  return Math.min(GRADE_SLIDER.max, Math.max(GRADE_SLIDER.min, Number(m[1])))
}
export const gradeFromSlider = (n: number): string => `V${Math.min(GRADE_SLIDER.max, Math.max(GRADE_SLIDER.min, Math.round(n)))}`

/** One line for the collapsed About you card: "V5 · up to 3 days/wk · 5'10" · 161 lb · Female". */
/** The training days in few words: all seven → "Every day"; Mon–Fri exactly → "Weekdays"; Sat + Sun exactly → "Weekends"; else "Mon Wed Fri". */
export function daysLabel(days: number[]): string {
  const d = cleanTrainDays(days)
  const is = (want: number[]) => d.length === want.length && want.every((x, i) => d[i] === x)
  if (is([0, 1, 2, 3, 4, 5, 6])) return 'Every day'
  if (is([0, 1, 2, 3, 4])) return 'Weekdays'
  if (is([5, 6])) return 'Weekends'
  return d.map((x) => WEEKDAYS[x]).join(' ')
}

export function aboutSummary(f: ProfileForm, showDays = false, showEquipment = false): string {
  const parts: string[] = []
  if (f.grade) parts.push(f.grade)
  if (showDays && f.trainDays.length > 0) parts.push(daysLabel(f.trainDays))
  else if (f.days) parts.push(`up to ${f.days} days/wk`)
  if (f.height.trim()) parts.push(f.units === 'imperial' ? `${f.height}'${f.heightIn.trim() || 0}"` : `${f.height} cm`)
  if (f.weight.trim()) parts.push(`${f.weight} ${f.units === 'imperial' ? 'lb' : 'kg'}`)
  if (f.sex) parts.push(f.sex === 'male' ? 'Male' : 'Female')
  if (showEquipment && f.equipment.length > 0) parts.push(equipmentSummary(f.equipment))
  return parts.length ? parts.join(' · ') : 'Not filled in yet'
}

/** Added weight as a whole % of body weight, rounded away from zero at .5 so assisted (negative) mirrors added. 100 on 160 → 63. */
export function addedPct(addedKg: number, weightKg: number): number {
  const p = (addedKg / weightKg) * 100
  return Math.sign(p) * Math.round(Math.abs(p))
}
/** "63%", "-30%". */
export const pctLabel = (p: number) => `${p < 0 ? '-' : ''}${Math.abs(p)}%`

/**
 * A weighted test as % of body weight, from the added weight only: 100 lb added on a 160 lb climber → "63% of body weight"
 * (not 163%). Assisted (negative) shows a minus. null when either is missing or not a number. Both are read in the form's units.
 * Display only: the plan scores (body weight + added) ÷ body weight.
 */
export function pctOfBodyweight(f: ProfileForm, field: TestField): string | null {
  const w = massKg(f.weight, f.units)
  const add = massKg(f.tests[field], f.units)
  if (typeof w !== 'number' || typeof add !== 'number' || w <= 0) return null
  return `${pctLabel(addedPct(add, w))} of body weight`
}

/**
 * The form with every number shown the way it will be saved: decimals rounded, out-of-range values clamped to the field's
 * range, text that is not a number cleared. Imperial height carries inches (6 ft 14 in → 7 ft 2 in). Runs on blur.
 */
export function normalizeForm(f: ProfileForm): ProfileForm {
  const u = f.units
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  const len = (a: string, b: string, lo: number, hi: number): [string, string] => {
    const cm = lengthCm(a, b, u)
    return cm === null || cm === 'bad' ? ['', ''] : lengthText(clamp(cm, lo, hi), u)
  }
  const [height, heightIn] = len(f.height, f.heightIn, 100, 230)
  const [wingspan, wingspanIn] = len(f.wingspan, f.wingspanIn, 100, 250)
  const kg = massKg(f.weight, u)
  const tests = { ...f.tests }
  for (const t of TESTS) {
    const raw = f.tests[t.field]
    if (t.kind === 'load') {
      const v = massKg(raw, u)
      tests[t.field] = typeof v === 'number' ? massText(clamp(v, loadFloor(t, typeof kg === 'number' ? clamp(kg, 25, 200) : null), t.hi), u) : ''
    } else {
      const n = num(raw)
      tests[t.field] = n === null || n === 'bad' ? '' : String(clamp(t.decimal ? r1(n) : Math.round(n), t.lo, t.hi))
    }
  }
  return { ...f, days: clampMaxDays(f.days, f.trainDays), height, heightIn, wingspan, wingspanIn, weight: typeof kg === 'number' ? massText(clamp(kg, 25, 200), u) : '', tests }
}

/**
 * A short message when `normalizeForm` will pull a typed value to its range end ("Height: set to 7 ft 7 in max."), else null.
 * Call it with the form BEFORE normalizing. Only the first clamped field is named. Rounding alone is not a clamp.
 */
export function clampNote(f: ProfileForm): string | null {
  const u = f.units
  const lenText = (cm: number) => {
    const [a, b] = lengthText(cm, u)
    return u === 'metric' ? `${a} cm` : `${a} ft ${b} in`
  }
  const massLabel = (kg: number) => `${massText(kg, u)} ${u === 'metric' ? 'kg' : 'lb'}`
  const side = (v: number | null | 'bad', lo: number, hi: number, tol: number): 'min' | 'max' | null =>
    typeof v !== 'number' ? null : v < lo - tol ? 'min' : v > hi + tol ? 'max' : null
  const say = (label: string, which: 'min' | 'max' | null, lo: string, hi: string) => (which ? `${label}: set to ${which === 'min' ? lo : hi} ${which}.` : null)
  const h = side(lengthCm(f.height, f.heightIn, u), 100, 230, 1)
  const w = side(lengthCm(f.wingspan, f.wingspanIn, u), 100, 250, 1)
  const m = side(massKg(f.weight, u), 25, 200, 0.5)
  const first =
    say('Height', h, lenText(100), lenText(230)) ?? say('Wingspan', w, lenText(100), lenText(250)) ?? say('Weight', m, massLabel(25), massLabel(200))
  if (first) return first
  for (const t of TESTS) {
    const raw = f.tests[t.field]
    if (t.kind === 'load') {
      const wkg = massKg(f.weight, u)
      const lo = loadFloor(t, typeof wkg === 'number' ? Math.min(200, Math.max(25, wkg)) : null)
      const x = side(massKg(raw, u), lo, t.hi, 0.5)
      const n = say(t.label, x, massLabel(lo), massLabel(t.hi))
      if (n) return n
    } else {
      const n = num(raw)
      if (typeof n === 'number') {
        const r = t.decimal ? r1(n) : Math.round(n)
        const x = r < t.lo ? 'min' : r > t.hi ? 'max' : null
        const msg = say(t.label, x, String(t.lo), String(t.hi))
        if (msg) return msg
      }
    }
  }
  return null
}

/**
 * True when every number the user typed is inside its field's range (after rounding). Autosave waits while it is false:
 * half-typed "1" in Height would otherwise be clamped to 100 cm and saved. Blur normalizes, then it is settled.
 */
export function isSettled(f: ProfileForm): boolean {
  const u = f.units
  // A little slack: whole ft/in and whole lb cannot hit the range ends exactly (3 ft 3 in is 99 cm, 55 lb is 24.9 kg).
  const inside = (v: number | null | 'bad', lo: number, hi: number, tol: number) => v === null || v === 'bad' || (v >= lo - tol && v <= hi + tol)
  if (!inside(lengthCm(f.height, f.heightIn, u), 100, 230, 1)) return false
  if (!inside(massKg(f.weight, u), 25, 200, 0.5)) return false
  for (const t of TESTS) {
    const raw = f.tests[t.field]
    if (t.kind === 'load') {
      const wkg = massKg(f.weight, u)
      if (!inside(massKg(raw, u), loadFloor(t, typeof wkg === 'number' ? Math.min(200, Math.max(25, wkg)) : null), t.hi, 0.5)) return false
    } else {
      const n = num(raw)
      if (typeof n === 'number' && ((t.decimal ? r1(n) : Math.round(n)) < t.lo || (t.decimal ? r1(n) : Math.round(n)) > t.hi)) return false
    }
  }
  return true
}

/**
 * What the plan is built from: grade, days, height, weight, sex and the six test values. `tested_at`, wingspan and
 * injuries are not inputs. The page rebuilds the plan only when this changes.
 */
export function planInputsKey(row: ProfileRow): string {
  const t = row.strength_tests ?? {}
  return JSON.stringify([row.max_grade, row.days_per_week, cleanTrainDays(row.train_days), cleanEquipment(row.equipment), row.height_cm, row.weight_kg, row.sex ?? null, ...TESTS.map((x) => t[x.key] ?? null), t.finger_edge_mm ?? 20, t.campus_rung_mm ?? 20, t.repeaters_edge_mm ?? 20, t.campus_feet ?? 0])
}

/**
 * The columns the web writes to `profiles` (2026-12-01): everything but `injuries`. Injuries live in Recovery (the
 * backend's injuries table feeds the plan rules), so a profile save never touches profiles.injuries.
 */
export function profileUpsert(row: ProfileRow, trainDaysOn = false, equipmentOn = false, edgeOn = false, repeatersEdgeOn = false): Omit<ProfileRow, 'injuries' | 'wingspan_cm'> {
  // Injuries live in Recovery (never sent). Height is saved again since 2026-12-17 (the plan targets scale with it);
  // wingspan is still not asked, so its column stays untouched. strength_tests is one jsonb value: an upsert replaces
  // it, so keys left out here (the legacy tests) are gone from it after the user's next save.
  const { injuries: _i, wingspan_cm: _w, ...rest } = row
  void _i
  void _w
  // `train_days` (v1.56) goes out only once the backend column is live (`TRAIN_DAYS_ON` in flags.ts, passed by the caller; flags.ts is not imported here so node tests can load this file): an unknown column fails the whole save.
  if (!trainDaysOn) delete rest.train_days
  else rest.train_days = rest.train_days ?? null // none chosen: clear the column
  if (!equipmentOn) delete rest.equipment // same for `equipment` (EQUIPMENT_ON)
  else rest.equipment = rest.equipment ?? null
  // Only the six current keys (and tested_at) go out, whatever the row holds.
  if (rest.strength_tests) {
    const t: StrengthTests = { ...rest.strength_tests }
    for (const k of LEGACY_TEST_KEYS) delete t[k]
    // `finger_edge_mm` and `campus_rung_mm` (v1.60) go out only once the DB check allows them (`EDGE_ON`): before that a save with them fails.
    if (!edgeOn) {
      delete t.finger_edge_mm
      delete t.campus_rung_mm
    }
    // v1.77: `repeaters_edge_mm` goes out only once the DB migration is live (`REPEATERS_EDGE_ON`).
    if (!repeatersEdgeOn) delete t.repeaters_edge_mm
    rest.strength_tests = Object.keys(t).some((k) => k !== 'tested_at') ? t : null
  }
  return rest
}

/**
 * The Profile sections that have an empty field, in page order (the index marks each with "Missing info"; nothing opens by
 * itself). About you: grade, training days (the weekday picker when it is on, else the max days), height, weight, sex.
 * Equipment does not count (empty is a valid answer). Each Strength area: any of its tests blank.
 */
export function emptySections(f: ProfileForm, trainDaysOn: boolean): ('about' | TestArea)[] {
  const out: ('about' | TestArea)[] = []
  const daysEmpty = trainDaysOn ? f.trainDays.length === 0 : f.days.trim() === ''
  if (!f.grade || daysEmpty || !f.height.trim() || !f.weight.trim() || !f.sex) out.push('about')
  for (const { area } of TEST_AREAS) {
    if (OPTIONAL_AREAS.includes(area)) continue // optional areas: never "missing"
    // v1.97: the lock-off hold is an optional extra next to the original tests: it never makes a section "missing".
    const ts = TESTS.filter((t) => t.area === area && t.field !== 'lockoff')
    // v1.84: the two campus fields are alternatives (a gym may have only one rung size): the power area is missing only when both are empty.
    const campus = ts.filter((t) => t.field === 'campus20' || t.field === 'campus30')
    const blank = ts.some((t) => !campus.includes(t) && f.tests[t.field].trim() === '') || (campus.length > 0 && campus.every((t) => f.tests[t.field].trim() === ''))
    if (blank) out.push(area)
  }
  return out
}

/** The profile is enough for a plan once it has a grade or training days (the rest is optional). */
export const profileReady = (row: Pick<ProfileRow, 'max_grade' | 'days_per_week'> | null) => !!row && (row.max_grade != null || row.days_per_week != null)

/** The values to score while the user types (POST /strength/score body): the form's valid values, nothing saved. Null when the form has an error or no strength test. */
export function scoreBodyOf(f: ProfileForm): { height_cm?: number; weight_kg?: number; sex?: Sex | null; max_grade?: string | null; strength_tests: Record<string, number | string | null> } | null {
  const { row } = toRow(f)
  if (!row?.strength_tests) return null
  const { tested_at: _t, ...tests } = row.strength_tests
  void _t
  const clean = Object.fromEntries(Object.entries(tests).filter(([, v]) => v !== undefined)) as Record<string, number | string | null>
  return {
    ...(row.height_cm != null ? { height_cm: row.height_cm } : {}),
    ...(row.weight_kg != null ? { weight_kg: row.weight_kg } : {}),
    sex: row.sex ?? null,
    max_grade: row.max_grade ?? null,
    strength_tests: clean,
  }
}
