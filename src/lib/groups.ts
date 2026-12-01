import { fmtLength } from './time.ts'
import type { ResultJson, WallHint } from './types'

/**
 * Climb groups (contract v1.21): one group = one route. Each video in it is a normal job with `group_id`, `outcome`
 * (send | attempt) and `captured_at`, created by POST /groups and queued by /finalize. Private tool: every video is
 * the user's own (no `is_me` / `source` sent; the backend defaults them). Per group, once: hold color, grade and wall
 * angle (sent at finalize). No `target_hint`: the hold tap was removed (2026-11-30).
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
  /** v1.33: set by the one-call POST /groups; the server starts the route when the last file arrives. */
  submitted_at?: string | null
  created_at: string
}

/** Two videos taken this far apart (or more) start a new suggested group. */
export const GROUP_GAP_MS = 10 * 60 * 1000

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

/** Identity of a picked file: the same file picked or handed over twice has the same key. */
export function fileKey(f: { name: string; size: number; lastModified: number }): string {
  return `${f.name}|${f.size}|${f.lastModified}`
}

/** The files in `list` not in `seen` and not repeated within `list`, in order. Adds their keys to `seen`. */
export function newFiles<T extends { name: string; size: number; lastModified: number }>(list: T[], seen: Set<string>): T[] {
  const out: T[] = []
  for (const f of list) {
    const k = fileKey(f)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(f)
  }
  return out
}

/** Videos in one upload, all routes together (BE GROUP_MAX_VIDEOS). The daily limit (100) is separate. */
export const MAX_AT_ONCE = 20

/** Split new items into those that fit next to `have` already added (at most `max` in all) and the rest. */
export function fitToLimit<T>(items: T[], have: number, max = MAX_AT_ONCE): { kept: T[]; over: T[] } {
  const room = Math.max(0, max - have)
  return { kept: items.slice(0, room), over: items.slice(room) }
}

/**
 * A video's label in the upload: "12:06 PM · 0:17" when it was filmed today, "Nov 14 · 12:06 PM · 0:17" when not.
 * `now` and `locale` are for tests.
 */
export function clipLabel(capturedAt: number, duration: number | null, now = Date.now(), locale?: string): string {
  const d = new Date(capturedAt)
  const t = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
  const today = d.toDateString() === new Date(now).toDateString()
  const when = today ? t : `${d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })} · ${t}`
  return duration != null ? `${when} · ${fmtLength(duration)}` : when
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

/** The video the hold picker opens on: the first attempt, else the first video. null for an empty group. */
export function pickTargetClip<T extends { key: string; outcome: Outcome }>(clips: T[]): string | null {
  return clips.find((c) => c.outcome === 'attempt')?.key ?? clips[0]?.key ?? null
}

/**
 * A send's result as the web shows it: "Sent", with no fall reason, ghost or tips. Coaching is for attempts only;
 * the send keeps its video and pose as the reference. A video is a send when its job says so (`jobOutcome`) or its
 * result does. Other results come back unchanged.
 */
export function forDisplay(r: ResultJson, jobOutcome?: Outcome | null): ResultJson {
  if (r.outcome !== 'send' && jobOutcome !== 'send') return r
  return {
    ...r,
    outcome: 'send',
    fall: null,
    cues: [],
    ghosts: [],
    // v1.22: sends never get a comparison; drop one if it ever appears.
    fall_vs_send: undefined,
    no_cue_reason: null,
    attempts: r.attempts?.map((a) => ({ ...a, fall: null, cues: [], no_cue_reason: null })),
  }
}

/** v1.24 route card: hold colours (each swatch is always labelled, never colour alone), then the Kilter board. */
export const HOLD_COLOURS = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'black',
  'white',
  'grey',
  'kilter',
] as const
export type HoldColour = (typeof HOLD_COLOURS)[number]

export function colourLabel(c: HoldColour): string {
  return c === 'kilter' ? 'Kilter' : c[0].toUpperCase() + c.slice(1)
}

/** Route details grade choices, easiest first: VB, V0 … V11. Required on a route. */
export const GRADES = ['VB', ...Array.from({ length: 12 }, (_, i) => `V${i}`)] as const

/**
 * Wall angle answer: degrees from vertical (sent as `wall_angle_deg`), 'guess' = "Not sure" (sent as null; an
 * answer), null = not answered yet (Continue is blocked).
 */
export type WallAnswer = number | 'guess' | null

export interface WallOption {
  value: number | 'guess'
  label: string
}
/** Gym walls: named bands, each sent as one representative angle. */
export const WALL_OPTIONS: WallOption[] = [
  { value: -10, label: 'Slab' },
  { value: 0, label: 'Vertical' },
  { value: 15, label: 'Slight overhang, about 15°' },
  { value: 30, label: 'Overhang, about 30°' },
  { value: 45, label: 'Steep, about 45°' },
  { value: 70, label: 'Roof, 60°+' },
  { value: 'guess', label: 'Not sure' },
]
/** Kilter board: the board's own angle setting, 0° … 70° in 5° steps. */
export const KILTER_ANGLES: WallOption[] = [
  ...Array.from({ length: 15 }, (_, i) => ({ value: i * 5, label: `${i * 5}°` })),
  { value: 'guess', label: 'Not sure' },
]
export const wallOptions = (colour: HoldColour | null): WallOption[] => (colour === 'kilter' ? KILTER_ANGLES : WALL_OPTIONS)

/** The wall answer still valid after the colour changes (a Slab answer does not exist on a Kilter board): else null. */
export function keepWall(wall: WallAnswer, colour: HoldColour | null): WallAnswer {
  if (wall === null || wall === 'guess') return wall
  return wallOptions(colour).some((o) => o.value === wall) ? wall : null
}

export type RouteField = 'colour' | 'grade' | 'wall'
/** The first field a route still needs, in the card's order (Color, Grade, Wall angle); null = complete. */
export function missingField(r: { colour: HoldColour | null; grade: string | null; wall: WallAnswer }): RouteField | null {
  if (!r.colour) return 'colour'
  if (!r.grade) return 'grade'
  if (r.wall === null) return 'wall'
  return null
}
/** "Pick a grade for Route 2." */
export function missingHint(field: RouteField, route: string): string {
  return `Pick ${field === 'colour' ? 'a hold color' : field === 'grade' ? 'a grade' : 'a wall angle'} for ${route}.`
}

/**
 * The route name the server will give (v1.24): "Blue V4", "Blue" with no grade, "Kilter V5". Repeats of the same
 * name in one session get " · 2", " · 3". A route with no colour yet is "New route".
 */
export function routeNames(routes: { colour: HoldColour | null; grade: string | null }[]): string[] {
  const seen = new Map<string, number>()
  return routes.map((r) => {
    const base = r.colour ? [colourLabel(r.colour), r.grade].filter(Boolean).join(' ') : 'New route'
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : `${base} · ${n}`
  })
}

/**
 * Route names for one sentence: "Route 1", "Route 1 and 2", "Route 1, 2 and 3" when every name is "Route N";
 * otherwise the full names ("Blue V4 and Green V3").
 */
export function routeList(names: string[]): string {
  const join = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
  const nums = names.map((n) => /^Route (\d+)$/.exec(n)?.[1])
  return names.length && nums.every(Boolean) ? `Route ${join(nums as string[])}` : join(names)
}

/** v1.25 pose share on the job's scale: the upload's pose run (0–100) is 0–60 of the analysis (a cached pose starts the job at 60). */
export function poseShare(progress: number | null | undefined): number | null {
  if (progress == null || !Number.isFinite(progress) || progress <= 0) return null
  return Math.round(Math.min(100, progress) * 0.6)
}
