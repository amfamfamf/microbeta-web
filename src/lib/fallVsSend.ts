import type { FallVsSend, FallVsSendStatus, Ghost, ResultJson } from './types'

/** The status as the web shows it: unknown values count as `unavailable` (v1.22). */
export function statusOf(p: FallVsSend): FallVsSendStatus {
  return p.status === 'aligned' || p.status === 'no_overlap' || p.status === 'walls_differ' ? p.status : 'unavailable'
}

/** The comparisons to show for this clip, in attempt order. [] when there is nothing to show (missing or []). */
export function comparisons(r: ResultJson): FallVsSend[] {
  return [...(r.fall_vs_send ?? [])].sort((a, b) => a.attempt - b.attempt)
}

/** True when at least one pair is aligned (the route page badge). */
export function hasAlignedPair(r: Pick<ResultJson, 'fall_vs_send'>): boolean {
  return (r.fall_vs_send ?? []).some((p) => statusOf(p) === 'aligned')
}

/** The sender ghost to draw for attempt `attempt`: the first aligned pair with a ghost, or the chosen send's. */
export function senderGhostFor(r: ResultJson, attempt: number, sendJobId?: string | null): Ghost | null {
  const pairs = (r.fall_vs_send ?? []).filter((p) => p.attempt === attempt && statusOf(p) === 'aligned' && p.ghost)
  const pick = (sendJobId && pairs.find((p) => p.send_job_id === sendJobId)) || pairs[0]
  return pick?.ghost ?? null
}

/** True when the clip has any sender ghost (shows the Sender toggle on the video). */
export function hasSenderGhost(r: ResultJson): boolean {
  return (r.fall_vs_send ?? []).some((p) => statusOf(p) === 'aligned' && !!p.ghost)
}

/** The muted line for a pair that was not compared. null for `aligned`. */
export function notComparedText(p: FallVsSend): string | null {
  switch (statusOf(p)) {
    case 'aligned':
      return null
    case 'no_overlap':
      return "Your send and this attempt were on different parts of the route, so there's nothing to compare."
    case 'walls_differ':
      return "The walls in the two videos didn't match, so we couldn't compare them."
    default:
      return "We couldn't compare this attempt with your send."
  }
}
