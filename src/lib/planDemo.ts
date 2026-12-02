/**
 * Homepage plan card (2026-12-01 redesign): two example climbers and how their own inputs changed their week. Every
 * pairing is what the backend's plan rules (microbeta/plan_rules.py build_plan + plans.py warm-up notes) produce for
 * these profiles; checked by running build_plan on 2026-12-01:
 *   Maya: V6, 5 days, finger_hang_s 12 (V6 target 20), past right shoulder, cues {Feet: 4}
 *         -> D1 climb (silent feet, toe-hook), D2 strength (hangboard), D4 climb, D5 strength (hangboard), D6 climb;
 *            "Warm up your right shoulder well." on every session.
 *   Sam:  V3, 3 days, bar_hang_s 20 (V3 target 45; listed as a gap only, no exercise), current mild left elbow,
 *         cues {Reach: 3} -> D1 climb (deadpoint, high-step), D3 strength (hollow body, push-ups only), D5 climb;
 *            hangboard, pull-ups, lock-offs excluded for the elbow; no hangboard below V4 anyway.
 * Static demo data, not the viewer's. Pure, node-tested.
 */
export type DayKind = 'climb' | 'strength' | 'rest'

export interface DemoDay {
  day: number
  kind: DayKind
  /** What a "Because" row put into this day (short, under the kind), or null. */
  from: string | null
}

export interface DemoClimber {
  id: string
  /** Tab label: "Maya · V6". */
  label: string
  rows: { because: string; so: string }[]
  week: DemoDay[]
}

const d = (day: number, kind: DayKind, from: string | null = null): DemoDay => ({ day, kind, from })

export const DEMO_CLIMBERS: DemoClimber[] = [
  {
    id: 'maya',
    label: 'Maya · V6',
    rows: [
      { because: '5 days a week', so: '3 climbing + 2 strength days' },
      { because: 'Finger hang 12 s · V6 target 20 s', so: 'Hangboard twice a week, 48 h apart' },
      { because: '4 recent tips about your feet', so: 'Footwork drills on climbing days' },
      { because: 'Past right-shoulder injury', so: 'Shoulder warm-up before every session' },
    ],
    week: [d(1, 'climb', 'feet'), d(2, 'strength', 'hang'), d(3, 'rest'), d(4, 'climb', 'feet'), d(5, 'strength', 'hang'), d(6, 'climb', 'feet'), d(7, 'rest')],
  },
  {
    id: 'sam',
    label: 'Sam · V3',
    rows: [
      { because: '3 days a week', so: '2 climbing + 1 strength day' },
      { because: 'Mild left-elbow injury (current)', so: 'No hangboard, pull-ups or lock-offs' },
      { because: '3 recent tips about reach', so: 'Deadpoint and high-step drills' },
      { because: 'Max grade V3', so: 'No hangboard until V4' },
    ],
    week: [d(1, 'climb', 'reach'), d(2, 'rest'), d(3, 'strength', 'core'), d(4, 'rest'), d(5, 'climb', 'reach'), d(6, 'rest'), d(7, 'rest')],
  },
]

export const KIND_LABEL: Record<DayKind, string> = { climb: 'Climb', strength: 'Strength', rest: 'Rest' }

/** Count of each kind in a week ("3 climbing + 2 strength days" must match it). */
export function weekCounts(week: DemoDay[]): Record<DayKind, number> {
  const c: Record<DayKind, number> = { climb: 0, strength: 0, rest: 0 }
  for (const x of week) c[x.kind]++
  return c
}
