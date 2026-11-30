import type { WallHint } from './types'

/**
 * Climb groups (contract proposal to BE, see TASKS): one group = one route. Each video in it is a normal job with
 * `group_id`, `outcome` (send | attempt), `is_me` and `captured_at`. Per group, once: wall angle (copied to every
 * job) and the hold where the climber fell, tapped on one attempt: that job alone gets `target_hint` (per video).
 */
export type Outcome = 'attempt' | 'send'

export interface ClimbGroup {
  id: string
  user_id: string
  name: string | null
  wall_angle_deg: number | null
  wall_hint: WallHint | null
  created_at: string
}

/** Two videos taken this far apart (or more) start a new suggested group. */
export const GROUP_GAP_MS = 15 * 60 * 1000

/**
 * Suggest groups from capture time: sort by time, start a new group at every gap of `gapMs` or more. Returns the
 * keys, grouped, in time order. Capture time = the file's lastModified (iOS sets it to the capture time for
 * library videos; other sources may differ, so the user can always move videos).
 */
export function suggestGroups<T extends { key: string; capturedAt: number }>(items: T[], gapMs = GROUP_GAP_MS): string[][] {
  const sorted = [...items].sort((a, b) => a.capturedAt - b.capturedAt)
  const out: string[][] = []
  let last = -Infinity
  for (const it of sorted) {
    if (!out.length || it.capturedAt - last >= gapMs) out.push([])
    out[out.length - 1].push(it.key)
    last = it.capturedAt
  }
  return out
}

/** Default name of the n-th group (1-based) when the user gives none. */
export function defaultGroupName(n: number): string {
  return `Route ${n}`
}

/** Group name as stored: trimmed, at most 80 characters, null when empty. */
export function cleanGroupName(raw: string): string | null {
  const s = raw.trim().slice(0, 80)
  return s ? s : null
}

/**
 * The video the hold picker opens on: the first attempt that shows the user, else the first attempt, else the first
 * video. null for an empty group.
 */
export function pickTargetClip<T extends { key: string; outcome: Outcome; isMe: boolean }>(clips: T[]): string | null {
  return (
    clips.find((c) => c.outcome === 'attempt' && c.isMe)?.key ??
    clips.find((c) => c.outcome === 'attempt')?.key ??
    clips[0]?.key ??
    null
  )
}
