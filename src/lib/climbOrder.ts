import type { Job } from './types'

const when = (j: Job) => j.captured_at ?? j.created_at

/**
 * Order inside a climb (climb player, 2026-11-30): sends first, then attempts; within each, newest first. The player
 * opens on the first one. One function, so a change of order is a one-line change.
 */
export function climbOrder(a: Job, b: Job): number {
  return Number(b.outcome === 'send') - Number(a.outcome === 'send') || when(b).localeCompare(when(a))
}
