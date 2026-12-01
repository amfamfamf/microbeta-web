import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { AddVideo } from '../components/AddVideo'
import { FALL_END, SenseiFall } from '../components/sensei/SenseiFall'
import { ErrorBox, Spinner } from '../components/Layout'
import { PendingUploads } from '../components/PendingUploads'
import { useAuth } from '../lib/auth'
import { useFallReplay } from '../lib/useFallReplay'
import { useGroups } from '../lib/groupsData'
import { useJobs } from '../lib/jobs'
import { APP_WORD, appState, worstState, type AppState } from '../lib/status'
import { useTiles, type Tile } from '../lib/thumbs'
import { groupPending } from '../lib/uploadManager'
import { useUploads } from '../lib/uploads'
import type { ClimbGroup } from '../lib/groups'
import type { Job } from '../lib/types'

// eslint-disable-next-line react-refresh/only-export-components
export function when(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** One My climbs tile: a route (all its videos) or an old single video. */
interface Item {
  key: string
  to: string
  name: string
  /** The video whose frame is the thumbnail: the route's first by capture time. */
  cover: Job
  count: number
  state: AppState
  latest: string
}

const byCapture = (a: Job, b: Job) => (a.captured_at ?? a.created_at).localeCompare(b.captured_at ?? b.created_at)

// eslint-disable-next-line react-refresh/only-export-components
export function tileItems(jobs: Job[], groups: ClimbGroup[]): Item[] {
  const named = new Map(groups.map((g) => [g.id, g]))
  const byGroup = new Map<string, Job[]>()
  const items: Item[] = []
  for (const j of jobs) {
    if (j.group_id) byGroup.set(j.group_id, [...(byGroup.get(j.group_id) ?? []), j])
    else
      items.push({ key: j.id, to: `/jobs/${j.id}`, name: when(j.created_at), cover: j, count: 1, state: appState(j.status), latest: j.created_at })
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
    })
  }
  return items.sort((a, b) => b.latest.localeCompare(a.latest))
}

/** My climbs: one tile per route (its name and its worst status), old single videos one tile each, named by date. */
export function Jobs() {
  const { session } = useAuth()
  const { jobs, error, retry } = useJobs(session!.user.id)
  const { state: up } = useUploads()
  // Read the groups again once POST /groups answers for a handed-over route (v1.33: the row and its name exist then).
  const groups = useGroups(up.routes.filter((r) => r.groupId).length)
  // v1.33 pending routes, from the server rows (so they survive a reload): submitted, not started yet.
  const server = groups
    .map((g) => ({ group: g, jobs: (jobs ?? []).filter((j) => j.group_id === g.id) }))
    .filter((x) => groupPending(x.group, x.jobs))
  const shown = new Set(server.map((x) => x.group.id))
  // Routes the server rows do not show as pending: before POST /groups answered, it failed, or the rows are behind
  // (the groups list or a Realtime event not in yet). Their card comes from this tab's uploads.
  const local = up.routes.filter((r) => r.status !== 'done' && (!r.groupId || !shown.has(r.groupId)))
  // A pending route shows as its card, not as a tile.
  const hidden = new Set([...server.map((x) => x.group.id), ...local.flatMap((r) => (r.groupId ? [r.groupId] : []))])
  const items = jobs ? tileItems(jobs, groups).filter((i) => !hidden.has(i.key)) : []
  const tiles = useTiles(jobs ? items.map((i) => i.cover) : null)
  // Zero state: only the empty card's buttons (no second set at the top). Hidden while loading, so it never flashes.
  const handedOver = server.length > 0 || local.length > 0 || up.lost.length > 0
  const empty = jobs?.length === 0 && !handedOver
  const fall = useFallReplay(FALL_END * 1000)
  useEffect(() => {
    document.title = 'My climbs · Sendsei'
    return () => {
      document.title = 'Sendsei'
    }
  }, [])

  return (
    <div className="stack">
      <div className="row between">
        <h1>My climbs</h1>
        {(error || (jobs && !empty)) && <AddVideo size="small" />}
      </div>
      {error && <ErrorBox message={error} onRetry={retry} />}
      <PendingUploads server={server} local={local} />
      {!jobs && !error && <Spinner />}
      {empty && (
        // The figure falls once when the card appears. Hovering (mouse), tapping or focusing the figure itself replays it.
        <div className="card center-text empty-card">
          <button
            type="button"
            className="fall-tap"
            aria-label="Play the animation again"
            onPointerEnter={(e) => e.pointerType === 'mouse' && fall.replay()}
            onFocus={fall.replay}
            onClick={fall.replay}
          >
            <SenseiFall replayKey={fall.key} />
          </button>
          <h2>No climbs yet</h2>
          <p className="muted">Add videos for Sendsei to watch you climb and give tips</p>
          {/* Primary "Add videos"; "Record" shows on touch devices only (AddVideo's CSS). */}
          <AddVideo />
        </div>
      )}
      {items.length > 0 && (
        <ul className="video-grid route-grid">
          {items.map((it) => (
            <RouteTile key={it.key} item={it} tile={tiles[it.cover.id]} />
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Thumbnail with the route name as a badge on it (2026-12-01: no name row, no status symbol). The link's label still
 * says name, video count and status.
 */
function RouteTile({ item, tile }: { item: Item; tile?: Tile }) {
  const videos = item.count === 1 ? '1 video' : `${item.count} videos`
  return (
    <li>
      <Link to={item.to} className="route-tile" aria-label={`${item.name}, ${videos}, ${APP_WORD[item.state]}`}>
        <span className="tile">
          {tile?.img ? (
            <img src={tile.img} alt="" loading="lazy" />
          ) : tile?.video ? (
            <video src={`${tile.video}#t=0.5`} muted playsInline preload="metadata" tabIndex={-1} />
          ) : null}
          <span className="tile-badge" aria-hidden>
            {item.name}
          </span>
        </span>
      </Link>
    </li>
  )
}
