import type { Job, JobStatus } from './types'

/** Statuses that are still on their way to a result. */
const PENDING: ReadonlySet<JobStatus> = new Set(['uploaded', 'analyzing'])

export interface Finished {
  ready: Job[]
  failed: Job[]
}

/**
 * Job-ready notice (2026-12-01): which of `rows` just finished, given the last status seen for each job (`seen`,
 * updated in place). Only a job seen while pending counts, so loading the page or a job that was already done says
 * nothing.
 */
export function finishedJobs(seen: Map<string, JobStatus>, rows: Job[]): Finished {
  const out: Finished = { ready: [], failed: [] }
  for (const j of rows) {
    const before = seen.get(j.id)
    seen.set(j.id, j.status)
    if (!before || !PENDING.has(before) || PENDING.has(j.status)) continue
    if (j.status === 'ready') out.ready.push(j)
    else if (j.status === 'failed') out.failed.push(j)
  }
  return out
}

/** Where a finished job opens: its place in the climb player, or its job page. */
export const jobLink = (j: Pick<Job, 'id' | 'group_id'>) => (j.group_id ? `/climbs/${j.group_id}?v=${j.id}` : `/jobs/${j.id}`)

/** The notice's words. */
export function noticeText(f: Finished): string | null {
  const r = f.ready.length
  const x = f.failed.length
  if (!r && !x) return null
  const ready = r === 1 ? 'Your video is ready.' : r > 1 ? `${r} videos are ready.` : ''
  const failed = x === 1 ? 'A video could not be analyzed.' : x > 1 ? `${x} videos could not be analyzed.` : ''
  return [ready, failed].filter(Boolean).join(' ')
}

/** The system notification works here and the user allowed it. */
export const canNotify = () => typeof Notification === 'function' && Notification.permission === 'granted'
