import { climbOrder } from './climbOrder.ts'
import { appState, progressPct, worstState, type AppState } from './status.ts'
import type { ClimbGroup } from './groups'
import type { Job } from './types'

/**
 * Video analysis tiles and the Video analysis feed (pure, node-tested).
 *
 * Feed (2026-12-01): a climb opened from Video analysis is one vertical feed of the user's climbs in grid order (newest
 * first). Every video is one screen: a route gives its videos in `climbOrder` (as its own player does), an old single
 * video gives itself. Swiping past a route's last video goes on to the next tile. Only finished tiles join (every
 * video analyzed or failed; pending or analyzing routes stay out), plus the tile it was opened on.
 */

export function when(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** One Video analysis tile: a route (all its videos) or an old single video. */
export interface TileItem {
  key: string
  to: string
  name: string
  /** The video whose frame is the thumbnail: the route's first by capture time. */
  cover: Job
  count: number
  state: AppState
  latest: string
  /** Route id, or null for an old single video. */
  group: string | null
  /**
   * Analysis progress for the tile's bar: whole percent 1–100, the mean of the unfinished videos' real progress. Null
   * when the tile is not analyzing, or when any unfinished video has no real number yet (the bar then shimmers; a
   * missing number is never counted as 0).
   */
  progress: number | null
}

/** The tile bar's percent from a tile's videos (see `TileItem.progress`). */
export function tileProgress(list: Job[]): number | null {
  const open = list.filter((j) => j.status !== 'ready' && j.status !== 'failed')
  if (!open.length) return null
  const pcts = open.map((j) => progressPct(j.progress))
  if (pcts.some((p) => p === null)) return null
  return Math.round(pcts.reduce<number>((a, p) => a + (p as number), 0) / pcts.length)
}

const byCapture = (a: Job, b: Job) => (a.captured_at ?? a.created_at).localeCompare(b.captured_at ?? b.created_at)

/** The tiles in grid order: newest activity first. */
export function tileItems(jobs: Job[], groups: Pick<ClimbGroup, 'id' | 'name'>[]): TileItem[] {
  const named = new Map(groups.map((g) => [g.id, g]))
  const byGroup = new Map<string, Job[]>()
  const items: TileItem[] = []
  for (const j of jobs) {
    if (j.group_id) byGroup.set(j.group_id, [...(byGroup.get(j.group_id) ?? []), j])
    else
      items.push({ key: j.id, to: `/jobs/${j.id}`, name: when(j.created_at), cover: j, count: 1, state: appState(j.status), latest: j.created_at, group: null, progress: tileProgress([j]) })
  }
  for (const [gid, list] of byGroup) {
    const sorted = [...list].sort(byCapture)
    items.push({
      key: gid,
      to: `/climbs/${gid}`,
      name: named.get(gid)?.name ?? 'Route',
      cover: sorted[0],
      count: list.length,
      state: worstState(list.map((j) => appState(j.status))),
      latest: list.reduce((m, j) => (j.created_at > m ? j.created_at : m), ''),
      group: gid,
      progress: tileProgress(list),
    })
  }
  return items.sort((a, b) => b.latest.localeCompare(a.latest))
}

/**
 * The tile badge's words (2026-12-01): the server makes route names unique by adding " 2", " 3"… ("Blue V5 2").
 * The badge drops that number; the link's label keeps the full name, so screen readers can tell them apart. A grade
 * ("V5") is not touched: only a number after a space is.
 */
export const badgeName = (name: string) => name.replace(/\s+\d+$/, '') || name

/** One screen of the feed. */
export interface FeedVideo {
  job: Job
  /** The tile it belongs to (route id, or the single video's id). */
  item: string
  /** Its place in its tile (0-based) and the tile's video count: the route player's "2 of 5". */
  pos: number
  count: number
  /** The URL while it is on screen: the route player with ?v=, or the job page. */
  url: string
}

const finished = (s: string) => s === 'ready' || s === 'failed'

/** The tile keys that join a feed opened on tile `start`, in grid order (frozen when the feed opens). */
export function feedItemKeys(jobs: Job[], start: string): string[] {
  const groupJobs = new Map<string, Job[]>()
  for (const j of jobs) if (j.group_id) groupJobs.set(j.group_id, [...(groupJobs.get(j.group_id) ?? []), j])
  return tileItems(jobs, [])
    .filter((t) => t.key === start || (t.group ? groupJobs.get(t.group)! : [t.cover]).every((j) => finished(j.status)))
    .map((t) => t.key)
}

/** The screens for the tiles `keys` (in that order) from the current jobs; a tile with no videos left drops out. */
export function feedVideos(jobs: Job[], keys: string[]): FeedVideo[] {
  const out: FeedVideo[] = []
  for (const key of keys) {
    const route = jobs.filter((j) => j.group_id === key).sort(climbOrder)
    const list = route.length ? route : jobs.filter((j) => j.id === key && !j.group_id)
    list.forEach((job, pos) =>
      out.push({ job, item: key, pos, count: list.length, url: job.group_id ? `/climbs/${key}?v=${job.id}` : `/jobs/${job.id}` }),
    )
  }
  return out
}

/** Where to open: the `?v=` video when it is in tile `start`, else that tile's first video; 0 when not found. */
export function feedStart(videos: FeedVideo[], start: string, v: string | null): number {
  const exact = videos.findIndex((x) => x.item === start && x.job.id === v)
  if (exact >= 0) return exact
  return Math.max(0, videos.findIndex((x) => x.item === start))
}
