import { useUploads } from '../lib/uploads'
import { routeCard, serverCard, type RouteCard, type RouteRun } from '../lib/uploadManager'
import type { ClimbGroup } from '../lib/groups'
import type { Job } from '../lib/types'
import { ProgressLine } from './Status'
import { NotifyOptIn } from './ReadyNotice'

/**
 * Video analysis, full width above the grid (2026-12-01, v1.33): one card per pending route, then the normal tile.
 * `server`: routes submitted with POST /groups and not started yet, read from their jobs rows (so a reload keeps them):
 * Uploading N of M… (bar), Analyzing (sliding bar), "Upload interrupted · Retry" (this tab still has the file), or
 * "Upload interrupted. Add the video again." (no file here, e.g. after a reload). `local`: routes the server does not
 * show yet (before POST /groups answered, or it failed: its message + Retry). `lost`: never sent before a reload.
 */
export function PendingUploads({ server, local }: { server: { group: ClimbGroup; jobs: Job[] }[]; local: RouteRun[] }) {
  const { manager, state, snap } = useUploads()
  if (!manager) return null
  if (!server.length && !local.length && !state.lost.length && !state.routes.length) return null
  return (
    <section className="stack pending-uploads" aria-label="Uploads">
      {server.map(({ group, jobs }) => {
        const mine = state.routes.find((r) => r.groupId === group.id)
        return (
          <CardView
            key={group.id}
            name={group.name ?? mine?.name ?? 'Route'}
            count={jobs.length}
            card={serverCard(jobs, manager.local)}
            onRetry={() => manager.retryGroup(group.id)}
          />
        )
      })}
      {local.map((r) => {
        const c = routeCard(r, snap)
        return c && <CardView key={r.key} name={r.name} count={r.clips.length} card={c} onRetry={() => manager.retry(r.key)} />
      })}
      {state.lost.map((l) => (
        <div key={l.key} className="card pending-card" role="status">
          <div className="pending-head">
            <h2 className="pending-name">{l.name}</h2>
            <button type="button" className="icon-btn pending-x" aria-label={`Dismiss ${l.name}`} onClick={() => manager.dismissLost(l.key)}>
              <span aria-hidden>✕</span>
            </button>
          </div>
          <p className="small err">{l.count === 1 ? 'Upload interrupted. Add the video again.' : 'Upload interrupted. Add the videos again.'}</p>
        </div>
      ))}
      {/* After a hand-off in this tab (was on the old upload step). */}
      {state.routes.length > 0 && <NotifyOptIn />}
    </section>
  )
}

function CardView({ name, count, card: c, onRetry }: { name: string; count: number; card: RouteCard; onRetry: () => void }) {
  const videos = count === 1 ? '1 video' : `${count} videos`
  const note = (c.kind === 'uploading' || c.kind === 'analyzing') && c.note
  return (
    <div className="card pending-card">
      <div className="pending-head">
        <h2 className="pending-name">{name}</h2>
        <span className="muted small">{videos}</span>
      </div>
      {c.kind === 'uploading' && (
        <div className="progress-line">
          <div
            className={'progress' + (c.share <= 0 ? ' indeterminate' : '')}
            role="progressbar"
            aria-label={c.prep ? 'Preparing video' : `Uploading ${c.done} of ${c.total}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(c.share * 100)}
          >
            <div className="progress-bar" style={c.share <= 0 ? undefined : { width: `${Math.round(c.share * 100)}%` }} />
          </div>
          <span className="progress-text small">
            {c.prep ? 'Preparing video…' : `Uploading ${c.done} of ${c.total}…`}
          </span>
        </div>
      )}
      {c.kind === 'analyzing' && <ProgressLine label="Analyzing" pct={null} />}
      {note && <p className="small err pending-err">{note}</p>}
      {c.kind === 'lost' && (
        <p className="small err pending-err" role="alert">
          {c.count === 1 ? 'Upload interrupted. Add the video again.' : `Upload interrupted. Add the ${c.count} videos again.`}
        </p>
      )}
      {(c.kind === 'interrupted' || c.kind === 'error') && (
        <p className="small err pending-err" role="alert">
          <span>{c.kind === 'interrupted' ? 'Upload interrupted' : c.msg}</span>
          {(c.kind === 'error' || c.canRetry) && (
            <>
              {' · '}
              <button type="button" className="link-btn small inline" onClick={onRetry}>
                Retry
              </button>
            </>
          )}
          {c.kind === 'interrupted' && !c.canRetry && <span className="muted"> · {c.msg}</span>}
        </p>
      )}
    </div>
  )
}
