// DEV only. Invented demo data for the landing page screenshots (dev-shots.html). Nothing here is a real person or account.
import type { GradeEstimate, Plan, PlanSession, PlanWeek, StrengthGrade } from '../lib/plan'
import type { Injury, RecoveryPlanRow } from '../lib/recovery'
import type { Tables } from './fakeBackend'
import { FAKE_UID } from './fakeBackend'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

const block = (exercise_id: string, name: string, sets: number, reps: string, rest_s: number, note: string | null = null) => ({ exercise_id, name, sets, reps, rest_s, note })

const DAYS: { kind: PlanSession['kind']; title: string; minutes: number; blocks: PlanSession['blocks'] }[] = [
  { kind: 'climb', title: 'Project session', minutes: 90, blocks: [block('proj', 'Project attempts', 5, '1 go', 180, 'Pick a problem at your limit'), block('feet', 'Silent feet drill', 3, '2 problems', 60)] },
  { kind: 'strength', title: 'Hangboard', minutes: 50, blocks: [block('hang', 'Max hangs', 5, '7 s', 180, '20 mm edge'), block('pull', 'Weighted pull-ups', 4, '3', 150)] },
  { kind: 'rest', title: 'Rest', minutes: 0, blocks: [] },
  { kind: 'climb', title: 'Power and board', minutes: 75, blocks: [block('board', 'Board circuits', 4, '3 moves', 120), block('camp', 'Campus ladders', 3, '1-3-5', 150)] },
  { kind: 'strength', title: 'Pulling', minutes: 45, blocks: [block('lock', 'Lock-offs', 4, '5 s', 90), block('core', 'Hollow body', 3, '30 s', 60)] },
  { kind: 'climb', title: 'Volume climbing', minutes: 80, blocks: [block('vol', 'Easy laps', 6, '1 problem', 45)] },
  { kind: 'rest', title: 'Rest', minutes: 0, blocks: [] },
]

/** A 9-week block that started four weeks ago (this is week 5), so "Today" is in the middle of it. */
export function demoPlan(now = new Date()): Plan {
  const monday = addDays(now, -((now.getDay() + 6) % 7))
  const start = addDays(monday, -28)
  const label = ['Build 1 of 6', 'Build 2 of 6', 'Build 3 of 6', 'Deload', 'Build 4 of 6', 'Build 5 of 6', 'Build 6 of 6', 'Deload + retest', 'Breakthrough']
  const vol = [0.85, 0.92, 1, 0.55, 1.05, 1.1, 1.15, 0.55, 0.4]
  const weeks: PlanWeek[] = vol.map((v, w) => {
    const sessions: PlanSession[] = DAYS.map((d, i) => ({ day: i + 1, kind: d.kind, size: d.kind === 'rest' ? null : 'medium', title: d.title, minutes: Math.round(d.minutes * v), blocks: d.blocks, note: '', date: iso(addDays(start, w * 7 + i)), rule_notes: [] }))
    const total = Math.round(420 * v)
    return {
      week: w + 1,
      phase: w === 3 ? 'deload' : w === 7 ? 'retest' : w === 8 ? 'breakthrough' : 'build',
      kind: w === 3 || w === 7 ? 'deload' : w === 8 ? 'breakthrough' : 'train',
      week_type: w === 3 || w === 7 ? 'deload' : w === 8 ? 'breakthrough' : 'train',
      week_in_cycle: w + 1,
      week_index: w + 1,
      cycle_weeks: 9,
      label: label[w],
      volume: v,
      load: { total, by_area: { finger: Math.round(total * 0.2), pulling: Math.round(total * 0.25), power: Math.round(total * 0.2), power_endurance: Math.round(total * 0.15), technique: Math.round(total * 0.2) }, by_type: { projecting: Math.round(total * 0.3), hangboard: Math.round(total * 0.2), board: Math.round(total * 0.2), strength: Math.round(total * 0.2), endurance: Math.round(total * 0.1) } },
      session_types: [
        { type: 'projecting', label: 'Projecting' },
        { type: 'board', label: 'Board' },
        { type: 'hangboard', label: 'Hangboard' },
        { type: 'strength', label: 'Strength' },
        { type: 'endurance', label: 'Endurance' },
      ],
      load_change_pct: w === 0 ? null : Math.round((v / vol[w - 1] - 1) * 1000) / 10,
      sessions,
      retest: null,
    }
  })
  return {
    version: 1,
    status: 'full',
    days_per_week: 5,
    sessions: weeks[4].sessions,
    focus: [],
    gaps: [],
    excluded: [],
    see_physio: [],
    text_source: 'template',
    strength: STRENGTH,
    grade_estimate: ESTIMATE,
    weeks,
    without_injuries: { sessions: weeks[4].sessions, weeks },
    block: { weeks: 9, cycle_weeks: 9, cycle_length: 9, cycle_number: 1, started_on: iso(start), ends_on: iso(addDays(start, 62)) },
    why: { limiters: [{ area: 'max', label: 'Fingers', added: ['Max hangs'] }, { area: 'power', label: 'Power', added: ['Limit moves'], secondary: true }], injuries: [], swaps: [] },
    disclaimer: 'This plan is general training information, not medical advice.',
  } as Plan
}

export const STRENGTH: StrengthGrade[] = [
  { test: 'pullup_1rm_added_kg', value: 1.45, grade: 'V6', percentile: 62, gap: false, target_for_your_grade: 1.4, next_grade: 'V7', next_target: 1.6, grade_floor: 1.35 },
  { test: 'pullups_max', value: 14, grade: 'V6', percentile: 58, gap: false, target_for_your_grade: 12, next_grade: 'V7', next_target: 17, grade_floor: 12 },
  { test: 'target_tap', value: 2, grade: 'V3', percentile: 30, gap: true, target_for_your_grade: 3, next_grade: 'V6', next_target: 3, phase: 2, phase_name: 'Beginner', left_phase: 2, right_phase: 3, left_name: 'Beginner', right_name: 'Intermediate', weaker_leg: 'left' },
  { test: 'calf_raise', value: 4, grade: 'V10', percentile: 80, gap: false, target_for_your_grade: null, next_grade: 'V11', level: 4, level_name: '1-leg step weighted' },
  { test: 'finger_1rm_added_kg', value: 1.15, grade: 'V3', percentile: 22, gap: true, target_for_your_grade: 1.2, next_grade: 'V4', next_target: 1.25, next_edge_mm: 20, grade_floor: 1.1 },
  { test: 'campus_level', value: 3, grade: 'V4', percentile: 35, gap: false, target_for_your_grade: 2, next_grade: 'V5', next_target: '1-4-7', next_rung_mm: 30, next_feet: 'on', grade_floor: 3 },
  { test: 'campus_20_level', value: 3, grade: 'V5', percentile: 40, gap: false, target_for_your_grade: 3, next_grade: 'V6', next_target: '1-3-5-7', next_rung_mm: 20, next_label: '1-3-5-7 on 20 mm rungs', grade_floor: 3 },
  { test: 'four_by_four_grade', value: 4, grade: 'V5', percentile: 50, gap: false, target_for_your_grade: 4, next_grade: 'V6', next_target: 5, grade_floor: 4 },
  { test: 'kilter_board_v', value: 4, grade: 'V4', percentile: 40, gap: false, target_for_your_grade: 4, next_grade: 'V5', next_target: 5, grade_floor: 4, max_grade: 'V13+', bands: 11 },
  { test: 'repeaters_reps', value: 8, grade: 'V6', percentile: 52, gap: false, target_for_your_grade: 8, next_grade: 'V7', next_target: 10, next_edge_mm: 20, edge_mm: 20, grade_floor: 8 },
]
export const ESTIMATE: GradeEstimate = {
  grade: 'V5',
  score: 52,
  areas_rated: 4,
  areas_total: 7,
  areas: [
    { area: 'general', weight: 1, grade: 'V6', score: 60, tests: ['pullup_1rm_added_kg', 'pullups_max'], max_grade: 'V13+', percentile: 61, progress: 0.35 },
    { area: 'max', weight: 1, grade: 'V3', score: 30, tests: ['finger_1rm_added_kg'], max_grade: 'V13+', percentile: 22, progress: 0.5 },
    { area: 'power', weight: 1, grade: 'V4', score: 42, tests: ['campus_30_level'], max_grade: 'V12+', percentile: 35, progress: 0.2 },
    { area: 'board', weight: 12, grade: 'V4', score: 42, tests: ['kilter_board_v'], percentile: 40, progress: 0.3, max_grade: 'V13+', bands: 11 },
    { area: 'foot', weight: 6, grade: 'V3', score: 31, tests: ['target_tap', 'calf_raise'], percentile: 30, progress: 0.2, max_grade: 'V13+', bands: 11 },
    { area: 'power_endurance', weight: 1, grade: 'V6', score: 55, tests: ['four_by_four_grade', 'repeaters_reps'], max_grade: 'V13+', percentile: 52, progress: 0.8 },
  ],
  limiter: { area: 'max', grade: 'V3', score: 30, tests: ['finger_1rm_added_kg'] },
  secondary_limiter: { area: 'power', grade: 'V4', score: 42, tests: ['campus_30_level'] },
} as GradeEstimate

const INJURIES: Injury[] = [
  { id: 'inj-1', text: 'Sore left elbow after a long session', title: 'Left elbow', story: null, area: 'elbow', side: 'left', severity: 'mild', movements: null, status: 'current', confirmed_at: '2026-12-01T10:00:00Z', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' },
  { id: 'inj-2', text: 'Right pinky pulley, healing', title: 'Right pinky finger', story: null, area: 'finger', side: 'right', severity: 'mild', movements: null, status: 'current', confirmed_at: '2026-11-20T10:00:00Z', created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-20T10:00:00Z' },
] as Injury[]

const AVOID_DEMO = ['Dynos and jumps', 'Limit boulders', 'Board climbing', 'Hangboard hangs', 'Weighted pull-ups', 'Campus moves', 'Heavy lock-offs', 'Deep drop-knees'].map((text, i) => ({ exercise_id: `x${i}`, text }))
const LONG = 'Eccentric finger lowering: lower slowly over five seconds from a half-crimp, with a light weight on a large edge. Do 3 sets of 8, every other day, and stop if the pain comes back during or after the set. Rest two minutes between sets and keep the wrist straight.'
const phase = (name: string, weeks: string, prevention: string[], checks: string[]) => ({ name, weeks, do: [], avoid: [], avoid_exercises: AVOID_DEMO, prevention: prevention.map((p, i) => (i === 0 ? LONG : p)), checks })
const recovery = (injury_id: string, title: string, idx: number): RecoveryPlanRow => ({
  id: `rp-${injury_id}`,
  injury_id,
  plan: {
    title,
    story: null,
    phases: [
      phase('Calm it down', 'Weeks 1–2', ['Gentle range of motion: 3 sets of 10, slow tempo, daily', 'Ice or heat for 10 minutes after use'], ['Is it pain-free at rest?', 'Can you move it through its full range?']),
      phase('Load it slowly', 'Weeks 3–4', ['Light band curls: 3 sets of 12, slow tempo, 3 times weekly', 'Isometric holds: 5 holds of 20 seconds, 3 times weekly'], ['Is it pain-free during daily tasks?', 'Can you hold a light weight for 20 seconds?']),
      phase('Build strength', 'Weeks 5–6', ['Eccentric reps: 3 sets of 10, 3 seconds down, 3 times weekly', 'Light hangs: 5 hangs of 10 seconds, only if pain-free'], ['Is it pain-free under load?', 'Did a clinician say you can climb?']),
      phase('Back to climbing', 'Weeks 7–8', ['Easy climbing below your level, 2 sessions weekly', 'Keep the strength work going'], ['Can you finish a session with no pain?']),
    ],
  },
  phase_index: idx,
  checks_done: [],
  red_flag: false,
  red_flag_text: null,
  disclaimer: 'This plan is general training information, not medical advice. It does not diagnose or treat injuries.',
  text_source: 'template',
  phase_started_at: new Date(Date.now() - 6 * 86400000).toISOString(),
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
})

export function shotsTables(): Tables {
  return {
    profiles: [
      {
        user_id: FAKE_UID,
        height_cm: 175,
        weight_kg: 68,
        wingspan_cm: 178,
        max_grade: 'V6',
        days_per_week: 5,
        sex: null,
        train_days: [0, 1, 3, 4, 5],
        equipment: ['gym', 'hangboard', 'board', 'campus'],
        injuries: [],
        strength_tests: { target_tap_left: 2, target_tap_right: 3, calf_raise_level: 4, calf_raise_reps_1leg: 12, calf_raise_added_kg: 8, campus_20_level: 3, kilter_board_v: 4, pullup_1rm_added_kg: 31, pullups_max: 14, finger_1rm_added_kg: 12, campus_level: 3, four_by_four_grade: 4, repeaters_reps: 8 },
      },
    ],
    training_plans: [{ id: 'plan-demo', plan: demoPlan(), created_at: new Date().toISOString(), inputs: null }],
    injuries: INJURIES as never,
    recovery_plans: [recovery('inj-1', 'Left elbow', 1), recovery('inj-2', 'Right pinky finger', 1)] as never,
  }
}
