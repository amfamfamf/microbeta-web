import type { ResultJson, WallHint } from './types'

/**
 * Climb groups (contract v1.20): one group = one route. Each video in it is a normal job with `group_id`, `outcome`
 * (send | attempt), `is_me`, `source` and `captured_at`,
 * created by POST /groups and queued by /finalize. Per group, once: wall angle (the backend copies it to every job)
 * and the hold where the climber fell, tapped on one attempt: that job alone gets `target_hint` (per video).
 */
export type Outcome = 'attempt' | 'send'

export interface ClimbGroup {
  id: string
  user_id: string
  name: string | null
  wall_angle_deg: number | null
  wall_hint: WallHint | null
  /** v1.20: set when the group was finalized (videos queued). */
  finalized_at?: string | null
  created_at: string
}

/** Someone else's video (not me, or a saved public post): private to the user, no share link (v1.20). */
export function isPrivateOther(j: { is_me?: boolean; source?: string }): boolean {
  return j.is_me === false || j.source === 'public'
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

/**
 * A send's result as the web shows it for now (v1.20): "Sent", with no fall reason, ghost or tips, until the
 * analysis knows about sends. Other results come back unchanged.
 */
export function forDisplay(r: ResultJson): ResultJson {
  if (r.outcome !== 'send') return r
  return {
    ...r,
    fall: null,
    cues: [],
    ghosts: [],
    no_cue_reason: null,
    attempts: r.attempts?.map((a) => ({ ...a, fall: null, cues: [], no_cue_reason: null })),
  }
}
