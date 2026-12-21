import { VideosSkeleton } from '../components/Skeleton'
import { PageTitle } from '../components/PageTitle'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { AddVideo } from '../components/AddVideo'
import { FALL_END, SenseiFall } from '../components/sensei/SenseiFall'
import { ErrorBox } from '../components/Layout'
import { PendingUploads } from '../components/PendingUploads'
import { useAuth } from '../lib/auth'
import { useFallReplay } from '../lib/useFallReplay'
import { useGroups } from '../lib/groupsData'
import { useJobs } from '../lib/jobs'
import { APP_WORD } from '../lib/status'
import { badgeName, tileItems, type TileItem as Item } from '../lib/climbFeed'
import { useTiles, type Tile } from '../lib/thumbs'
import { groupPending } from '../lib/uploadManager'
import { useUploads } from '../lib/uploads'

/** Video analysis: one tile per route (its name and its worst status), old single videos one tile each, named by date. */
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
    document.title = 'Video analysis · Sendsei'
    return () => {
      document.title = 'Sendsei'
    }
  }, [])

  return (
    <div className="stack">
      <PageTitle title="Video analysis" />
      {(error || (jobs && !empty)) && (
        <div className="row jobs-actions">
          <AddVideo size="small" />
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={retry} />}
      <PendingUploads server={server} local={local} />
      {!jobs && !error && <VideosSkeleton />}
      {empty && (
        // The figure falls once when the card appears. Hovering (mouse), tapping or focusing the figure itself replays it.
        <div className="fill-center">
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
  const busy = item.state === 'analyzing' || item.state === 'uploading'
  const failed = item.state === 'failed'
  return (
    <li>
      <Link to={item.to} className="route-tile" aria-label={`${item.name}, ${videos}, ${APP_WORD[item.state]}`}>
        <span className={`tile${busy ? ' busy' : ''}`}>
          {tile?.img ? (
            <img src={tile.img} alt="" loading="lazy" />
          ) : tile?.video ? (
            <video src={`${tile.video}#t=0.5`} muted playsInline preload="metadata" tabIndex={-1} />
          ) : null}
          <span className="tile-badge" aria-hidden>
            {failed && <span className="tile-warn" />}
            {busy ? 'Analyzing' : item.group ? badgeName(item.name) : item.name}
          </span>
          {busy && (
            <span className={`tile-bar${item.progress == null ? ' indeterminate' : ''}`} aria-hidden>
              <span style={item.progress == null ? undefined : { width: `${item.progress}%` }} />
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}
