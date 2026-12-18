import type { PlanWeek } from './plan.ts'

/**
 * Fixed sample data for the public homepage previews. Nothing here is a real person's data. The plan weeks follow the
 * v1.63/v1.64 cycle: Train x3, Deload, Train x3, Deload, Breakthrough.
 */

const KINDS = ['train', 'train', 'train', 'deload', 'train', 'train', 'train', 'deload', 'breakthrough'] as const
const VOLUME = [0.85, 0.92, 1.0, 0.55, 1.05, 1.1, 1.15, 0.55, 0.4]
const BASE_MINUTES = 240
/** Share of each week's load by area (fingers eased for the sample injury, technique and pulling carry more). */
const SHARE = { finger: 0.14, pulling: 0.26, power: 0.18, power_endurance: 0.14, technique: 0.28 }

export const DEMO_WEEKS: PlanWeek[] = KINDS.map((kind, i) => {
  const total = Math.round(BASE_MINUTES * VOLUME[i])
  const by = (s: number) => Math.round(total * s)
  return {
    week: i + 1,
    phase: kind === 'train' ? (i < 3 ? 'base' : 'build') : kind,
    week_type: kind,
    kind,
    week_in_cycle: i + 1,
    week_index: i + 1,
    cycle_weeks: 9,
    label: kind === 'train' ? 'Train' : kind === 'deload' ? 'Deload' : 'Breakthrough',
    volume: VOLUME[i],
    load: {
      total,
      by_area: { finger: by(SHARE.finger), pulling: by(SHARE.pulling), power: by(SHARE.power), power_endurance: by(SHARE.power_endurance), technique: by(SHARE.technique) },
    },
    sessions: [],
  }
})

/** Strength result: one limiter. Order follows the Profile page. */
export const DEMO_STRENGTH = {
  grade: 'V6',
  limiterText: 'Limiter: V4 finger strength. We will add hangboard work to your training plan.',
  rows: [
    { key: 'general', title: 'Pulling strength', grade: 'V7', limiter: false },
    { key: 'max', title: 'Finger strength', grade: 'V4', limiter: true },
    { key: 'power', title: 'Power', grade: 'V5', limiter: false },
    { key: 'power_endurance', title: 'Power endurance', grade: 'V6', limiter: false },
  ],
}

/** Recovery sample: a finger pulley strain, second of four phases. */
export const DEMO_RECOVERY = {
  injury: 'Finger pulley strain',
  phases: [
    { name: 'Calm', weeks: 'Weeks 1-2', state: 'done' as const },
    { name: 'Rebuild', weeks: 'Weeks 3-4', state: 'current' as const },
    { name: 'Load', weeks: 'Weeks 5-6', state: 'upcoming' as const },
    { name: 'Return', weeks: 'Weeks 7-8', state: 'upcoming' as const },
  ],
  estimate: 'About 6 weeks to go',
  exercisesTitle: 'Rebuild: daily exercises',
  exercises: ['Light finger flexion, 3 x 10', 'Open-hand hang, 5 x 10 s, feet on the floor', 'Antagonist wrist extensions, 2 x 15'],
}
