import type { Keypoint } from './types'

/** Raw joint score below this is drawn faded; the backend sends null for a hidden joint. */
export const CONF_THRESHOLD = 0.33
/** Opacity for a low-confidence joint or bone. */
export const FADED_ALPHA = 0.35

export type JointState = 'hidden' | 'faded' | 'full'

export function jointState(p: Keypoint | undefined): JointState {
  if (!p || p[2] == null || Number.isNaN(p[2])) return 'hidden'
  return p[2] < CONF_THRESHOLD ? 'faded' : 'full'
}

/** A bone is hidden if either end is hidden, faded if either end is faded. */
export function boneState(a: Keypoint | undefined, b: Keypoint | undefined): JointState {
  const sa = jointState(a)
  const sb = jointState(b)
  if (sa === 'hidden' || sb === 'hidden') return 'hidden'
  return sa === 'faded' || sb === 'faded' ? 'faded' : 'full'
}

/** An angle label shows only when all 3 joints have score >= CONF_THRESHOLD. */
export function angleVisible(...pts: (Keypoint | undefined)[]): boolean {
  return pts.length === 3 && pts.every((p) => jointState(p) === 'full')
}
