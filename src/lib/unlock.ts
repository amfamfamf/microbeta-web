import type { ProfileRow } from './profile.ts'

/**
 * Progressive onboarding (2026-12-18). A brand-new user sees only Profile. About you complete → Recovery; Recovery viewed →
 * Plan; Plan viewed → Video analysis. An existing user (any plan, climb or injury, or the backend says so) has everything.
 * Pure rules; `unlockStore.ts` keeps the local state and `UnlockProvider` wires it to the app.
 */
export type Gated = 'recovery' | 'plan' | 'climbs'
export const GATED: Gated[] = ['recovery', 'plan', 'climbs']
export type Flags = Record<Gated, boolean>
export const noFlags = (): Flags => ({ recovery: false, plan: false, climbs: false })

export interface UnlockInput {
  /** About you is complete (`isAboutComplete`). */
  aboutDone: boolean
  /** The pages the user has viewed. */
  seen: Flags
  /** An existing user: everything is open. */
  legacy: boolean
  /** What was unlocked before (an unlock is never taken back, e.g. when a field is cleared later). */
  stored: Flags
}

export function computeUnlocked(i: UnlockInput): Flags {
  if (i.legacy) return { recovery: true, plan: true, climbs: true }
  const recovery = i.stored.recovery || i.aboutDone
  const plan = i.stored.plan || (recovery && i.seen.recovery)
  const climbs = i.stored.climbs || (plan && i.seen.plan)
  return { recovery, plan, climbs }
}

/** About you: grade, training days, height, weight and sex. Equipment does not count (empty is a valid answer). */
export function isAboutComplete(row: Pick<ProfileRow, 'max_grade' | 'days_per_week' | 'train_days' | 'height_cm' | 'weight_kg' | 'sex'> | null, trainDaysOn: boolean): boolean {
  if (!row) return false
  const days = trainDaysOn ? (row.train_days?.length ?? 0) > 0 : row.days_per_week != null
  return !!row.max_grade && days && row.height_cm != null && row.weight_kg != null && !!row.sex
}

/** Which gated tab a path belongs to; null = always open (Profile and everything public). */
export function gatedTab(pathname: string): Gated | null {
  if (pathname === '/recovery') return 'recovery'
  if (pathname === '/plan') return 'plan'
  if (pathname === '/jobs' || pathname.startsWith('/jobs/') || pathname.startsWith('/groups/') || pathname.startsWith('/climbs/')) return 'climbs'
  return null
}

/** Newly unlocked tabs whose "poof" has not played yet (in page order). */
export const newlyUnlocked = (unlocked: Flags, played: Gated[]): Gated[] => GATED.filter((k) => unlocked[k] && !played.includes(k))

/** The backend's onboarding body (v1.62) as flags: a timestamp is open / seen. Climbs has no "seen" on the server. */
export function fromServer(o: { unlocked: Record<Gated, string | null>; seen: { recovery: string | null; plan: string | null } }): { stored: Flags; seen: Flags } {
  return {
    stored: { recovery: !!o.unlocked.recovery, plan: !!o.unlocked.plan, climbs: !!o.unlocked.climbs },
    seen: { recovery: !!o.seen.recovery, plan: !!o.seen.plan, climbs: false },
  }
}
