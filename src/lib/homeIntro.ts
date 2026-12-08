/**
 * Homepage intro (2026-12-01): every load of the signed-out feed opens with one continuous scene (SenseiIntro): the
 * sensei climbs two moves up the wall (2 s), slips and lands on the pad (1 s), then the layer fades slowly onto the
 * first clip. 2026-12-08: every duration is 1.2x shorter (3 s to 2.5 s, fade 900 to 750 ms). 2026-12-01: two slower moves instead of three (the fall keeps its speed), so it still lasts 3 s. Pure timing and climb math, so node tests import it.
 */
export const INTRO_MS = 2500
export const INTRO_CLIMB_S = 2 / 1.2
export const INTRO_FALL_S = INTRO_MS / 1000 - INTRO_CLIMB_S
/** The intro layer's fade onto the first clip (slow and gradual, 2026-12-01). */
export const INTRO_FADE_MS = 750
/** The fall part plays SenseiFall's own timeline from the slip (hand off) to the settled landing, a bit faster. */
export const SLIP_T = 1.1
export const LAND_T = 2.52
/** Climb: two moves, each one step of this many px (scene units) up the wall. */
export const CLIMB_MOVES = 2
export const CLIMB_STEP = 40
const MOVE_S = INTRO_CLIMB_S / CLIMB_MOVES

/** Not with reduced motion, not on a `?clip=` deep link; otherwise on every load. */
export const playIntro = (reduced: boolean, deepLink: boolean) => !reduced && !deepLink

const smooth = (u: number) => u * u * (3 - 2 * u)

/**
 * Steps done (0..CLIMB_MOVES) by a part that moves in the window [a, b] (fractions of each move): body, a hand or a
 * foot. Within its window the step eases from k to k+1; outside it, it holds.
 */
export function climbProgress(tau: number, a: number, b: number): number {
  if (tau <= 0) return 0
  if (tau >= INTRO_CLIMB_S) return CLIMB_MOVES
  const k = Math.min(CLIMB_MOVES - 1, Math.floor(tau / MOVE_S))
  const u = (tau - k * MOVE_S) / MOVE_S
  return k + smooth(Math.max(0, Math.min(1, (u - a) / (b - a))))
}

/** Windows within each move: the lead hand reaches, the body pulls, the other hand follows, then the feet. */
export const WIN = {
  lead: [0, 0.4],
  body: [0.3, 0.75],
  trail: [0.45, 0.8],
  footL: [0.6, 0.85],
  footR: [0.7, 0.95],
} as const

/** Which hand leads move k: right, then left. */
export const leadHand = (k: number): 'AR' | 'AL' => (k % 2 === 0 ? 'AR' : 'AL')

/** Steps done by a hand: it uses the lead window on the moves it leads and the trail window on the others. */
export function handProgress(tau: number, hand: 'AL' | 'AR'): number {
  if (tau <= 0) return 0
  if (tau >= INTRO_CLIMB_S) return CLIMB_MOVES
  const k = Math.min(CLIMB_MOVES - 1, Math.floor(tau / MOVE_S))
  const [a, b] = leadHand(k) === hand ? WIN.lead : WIN.trail
  const u = (tau - k * MOVE_S) / MOVE_S
  return k + smooth(Math.max(0, Math.min(1, (u - a) / (b - a))))
}

/** The fall's timeline time for intro time `tau` (null while climbing). */
export function fallTime(tau: number): number | null {
  if (tau < INTRO_CLIMB_S) return null
  const u = Math.min(1, (tau - INTRO_CLIMB_S) / INTRO_FALL_S)
  return SLIP_T + u * (LAND_T - SLIP_T)
}
