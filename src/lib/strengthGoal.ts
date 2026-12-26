import type { StrengthGrade } from './plan.ts'
import { CAMPUS_KEYS, CAMPUS_LEVELS, CAMPUS_MOVES, type Units } from './profile.ts'

/** BE's `next_label` may already start with "Next grade: " (v1.84): the caption adds its own. */
const labelText = (l: string) => l.replace(/^\s*next grade:\s*/i, '')
const isCampus = (test: string) => CAMPUS_KEYS.includes(test)
/** The rung of a v1.84 campus row, from its key (20 / 30 mm); the old single test names it in `next_rung_mm`. */
const rungOfKey = (test: string): number | null => (test === 'campus_20_level' ? 20 : test === 'campus_30_level' ? 30 : null)

/**
 * "Hit X to get V8 strength": formatting only. The grades, bands and targets come from the backend (v1.55
 * `POST /strength/score`: `next_grade` and `next_target` on each strength row); this file holds no benchmark tables.
 * For the two 1RM tests `next_target` is the ratio (body + added) ÷ body, so it is turned into ADDED weight here.
 */
const WEIGHTED = ['finger_1rm_added_kg', 'pullup_1rm_added_kg']
const FINGER_HANGS = ['finger_1rm_added_kg']
const KG_PER_LB = 0.45359237

export interface Goal {
  /** "Hit +49 lb" */
  action: string
  /** "to get V6 strength" */
  result: string
}

const whole = (n: number) => String(Math.round(n))

/** The ADDED weight a ratio target needs for this body weight, rounded UP in the user's unit (so hitting it reaches the grade). */
export function addedFromRatio(ratio: number, weightKg: number, units: Units): number {
  const addedKg = (ratio - 1) * weightKg
  const eps = 1e-6 // float noise: (1.30 - 1) × 70 is 21.000000000000004, which must stay 21
  return units === 'imperial' ? Math.ceil(addedKg / KG_PER_LB - eps) : Math.ceil(addedKg - eps)
}

/**
 * The goal line for one scored test, or null when there is nothing to say: no scored row (no value, or a weighted test
 * with no weight), a stored row from before v1.55 (no `next_grade`), or a weighted test without a body weight. At the top
 * band (`next_grade` null): "You're at the max grade of our benchmarks".
 */
/**
 * The campus target in plain words: "ladder 1-2-3-4 on 30 mm rungs, feet on". A ladder is the rung numbers counted from the
 * bottom (1-5-8: start on rung 1, reach rung 5, then rung 8). A move that is not just numbers ("1-5-9 or a controlled double dyno") keeps its words.
 */
export const campusTarget = (move: string, rungMm?: number | null, feet?: string | null): string =>
  `${/^[\d-]+$/.test(move) ? 'ladder ' : ''}${move}${rungMm ? ` on ${rungMm} mm rungs` : ''}${feet ? `, feet ${feet}` : ''}`

const BOARD_TESTS = ['moon_board_v', 'kilter_board_v', 'board_other_v']

/** v2.01: Target tapping (a phase per leg) and Calf raises (one level) have no number to hit: their row carries the phase or the level. */
export const PHASE_ROWS = ['target_tap', 'calf_raise']
export const isPhaseRow = (s: StrengthGrade | undefined): boolean => !!s && (PHASE_ROWS.includes(s.test) || s.phase !== undefined || s.level !== undefined)

/** A phase below Beginner (a stored 0 or 1, or the removed Elderly name) is worded "Below Beginner". */
export const phaseWord = (name: string | null | undefined): string | null => (name === 'Elderly' ? 'Below Beginner' : name ?? null)
/**
 * The caption of Target tapping: "Beginner (left) / Intermediate (right), scored: Beginner", "Advanced (both legs)" when the two agree,
 * "Advanced (left leg only)" for one leg alone. `names` = the phase names by value (for a row that carries only numbers).
 */
export function phaseCaption(s: StrengthGrade | undefined, names: string[] = []): string | null {
  if (!s || !isPhaseRow(s) || s.level !== undefined) return null
  const nm = (v: number | null | undefined, given: string | null | undefined) => phaseWord(given || (typeof v === 'number' ? (v < 2 ? 'Below Beginner' : names[v]) : undefined) || null)
  const l = nm(s.left_phase, s.left_name)
  const r = nm(s.right_phase, s.right_name)
  const scored = nm(s.phase, s.phase_name) ?? (l && r ? (typeof s.left_phase === 'number' && typeof s.right_phase === 'number' && s.right_phase < s.left_phase ? r : l) : (l ?? r))
  if (!l && !r) return scored ? `Scored: ${scored}` : null
  if (l && r) return l === r ? `${l} (both legs)` : `${l} (left) / ${r} (right), scored: ${scored}`
  return `${l ?? r} (${l ? 'left' : 'right'} leg only)`
}
/** The next phase to reach for Target tapping: its name, or null at the top (or with no phase). A phase below Beginner goes to Beginner. */
export function nextPhaseName(s: StrengthGrade | undefined, names: string[]): string | null {
  const p = s?.phase
  if (typeof p !== 'number') return null
  const top = names.length - 1
  if (p >= top) return null
  return names[Math.max(p + 1, names.findIndex((n) => !!n))] ?? null
}
/** The caption of Calf raises (one level): "Level: 1-leg step. Next level: 1-leg step weighted" (no next at the top). `names` by level value. */
export function levelCaption(s: StrengthGrade | undefined, names: string[] = []): string | null {
  if (!s || s.level === undefined || s.level === null) return null
  const now = s.level_name || names[s.level]
  if (!now) return null
  const next = s.level < names.length - 1 ? names[s.level + 1] : null
  return `Level: ${now}.${next ? ` Next level: ${next}` : ''}`.trim()
}

export function goalFor(s: StrengthGrade | undefined, weightKg: number | null | undefined, units: Units): Goal | null {
  if (!s || s.next_grade === undefined) return null
  if (isPhaseRow(s)) return null // shown as the phase caption
  // v1.60: the backend names the next thing to try (less assistance, or the next smaller edge), on the user's own edge.
  if (s.next_test) {
    const unit = units === 'imperial' ? 'lb' : 'kg'
    const v = Math.round(units === 'imperial' ? s.next_test.added_kg / KG_PER_LB : s.next_test.added_kg)
    const load = v === 0 ? 'body weight only' : `${v < 0 ? '−' : '+'}${Math.abs(v)} ${unit}`
    return { action: `Next: ${load}${s.next_test.edge_mm ? ` on a ${s.next_test.edge_mm} mm edge` : ''}`, result: s.next_grade ? `toward ${s.next_grade} strength` : '' }
  }
  if (s.next_grade === null || s.next_target == null) return { action: "You're at the max grade", result: 'of our benchmarks' }
  const result = `to get ${s.next_grade} strength`
  // v1.70: the campus target is the move text; name the rung and the feet when the backend does.
  if (isCampus(s.test) && typeof s.next_label === 'string' && s.next_label) return { action: `Reach ${labelText(s.next_label)}`, result } // v1.81/v1.84: the backend words it
  if (isCampus(s.test) && typeof s.next_target === 'string') {
    return { action: `Reach ${campusTarget(s.next_target, s.next_rung_mm ?? rungOfKey(s.test), s.next_feet)}`, result }
  }
  if (typeof s.next_target !== 'number') return null
  const need = s.next_target
  if (WEIGHTED.includes(s.test)) {
    if (typeof weightKg !== 'number' || weightKg <= 0) return null
    const edge = FINGER_HANGS.includes(s.test) && s.next_edge_mm ? ` on a ${s.next_edge_mm} mm edge` : ''
    return { action: `Hit +${addedFromRatio(need, weightKg, units)} ${units === 'imperial' ? 'lb' : 'kg'}${edge}`, result }
  }
  switch (s.test) {
    case 'pullups_max':
      return { action: `Hit ${whole(need)} in a row`, result }
    case 'lockoff_90_s':
    case 'lsit_s':
      return { action: `Hold ${whole(need)} s`, result }
    case 'campus_20_level':
    case 'campus_30_level':
      return { action: `Reach ${CAMPUS_MOVES[Math.round(need)]?.label ?? whole(need)}`, result }
    case 'campus_level':
      {
        const lvl = CAMPUS_LEVELS[Math.round(need)]
        return { action: `Reach ${lvl ? campusTarget(lvl) : whole(need)}`, result }
      }
    case 'four_by_four_grade':
      return { action: `Finish a V${whole(need)} 4x4`, result }
    case 'moon_board_v':
    case 'kilter_board_v':
    case 'board_other_v':
      return { action: `Finish a V${whole(need)} benchmark`, result }
    default:
      return { action: `Hit ${whole(need)} reps`, result }
  }
}

/**
 * The ONE caption line under a strength input: "Next grade: 111 lb", "17 reps", "0 lb on 20 mm", "ladder 1-2-3-4 on 30 mm rungs, feet on",
 * "V5", "12 reps on 20 mm"; "Max grade" at the top band. It names the TARGET VALUE for the next grade, not the amount left
 * (the area ring already shows progress). Null when there is nothing to say (no scored row, no weight for a weighted test).
 */
export function nextGradeCaption(s: StrengthGrade | undefined, weightKg: number | null | undefined, units: Units): string | null {
  if (!s || s.next_grade === undefined || isPhaseRow(s)) return null
  if (s.next_grade === null) return 'Max grade'
  const unit = units === 'imperial' ? 'lb' : 'kg'
  const mm = (n: number | null | undefined) => (n ? ` on ${n} mm` : '')
  const reps = (n: number) => `${whole(n)} ${Math.round(n) === 1 ? 'rep' : 'reps'}`
  const out = (t: string) => `Next grade: ${t}`
  if (s.next_test) {
    const v = Math.round(units === 'imperial' ? s.next_test.added_kg / KG_PER_LB : s.next_test.added_kg)
    return out(`${v < 0 ? '−' : ''}${Math.abs(v)} ${unit}${mm(s.next_test.edge_mm)}`)
  }
  const next = s.next_target
  if (next == null) return null
  if (isCampus(s.test)) {
    if (typeof s.next_label === 'string' && s.next_label) return out(labelText(s.next_label)) // v1.81: the backend words it
    const move = typeof next === 'string' ? next : ((s.test === 'campus_level' ? CAMPUS_LEVELS : CAMPUS_MOVES.map((m) => m.label))[Math.round(next)] ?? whole(next))
    return out(campusTarget(String(move), s.next_rung_mm ?? rungOfKey(s.test), s.next_feet))
  }
  if (typeof next !== 'number') return null
  if (WEIGHTED.includes(s.test)) {
    if (typeof weightKg !== 'number' || weightKg <= 0) return null
    return out(`${addedFromRatio(next, weightKg, units)} ${unit}${FINGER_HANGS.includes(s.test) ? mm(s.next_edge_mm) : ''}`)
  }
  if (s.test === 'four_by_four_grade' || BOARD_TESTS.includes(s.test)) return out(`V${whole(next)}`)
  if (s.test === 'lockoff_90_s' || s.test === 'lsit_s') return out(`${whole(next)} s`)
  return out(`${reps(next)}${s.test === 'repeaters_reps' ? mm(s.next_edge_mm) : ''}`)
}
