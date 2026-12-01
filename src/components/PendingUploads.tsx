import { useUploads } from '../lib/uploads'
import { routeCard, type RouteRun } from '../lib/uploadManager'
import type { Snapshot } from '../lib/uploadQueue'
import { ProgressLine } from './Status'
import { NotifyOptIn } from './ReadyNotice'

/**
 * My climbs, top (2026-12-01): one card per route handed over by the upload flow, until it is started; then the
 * normal tile takes over. Uploading N of M… (bar), Analyzing (sliding bar), Upload interrupted · Retry (file still in
 * memory), the server's message + Retry, or, after a reload (files gone), "Upload interrupted. Add the video again."
 */
export function PendingUploads() {
  const { manager, state, snap } = useUploads()
  if (!manager) return null
  const cards = state.routes.filter((r) => r.status !== 'done')
  if (!cards.length && !state.lost.length && !state.routes.length) return null
  return (
    <section className="stack pending-uploads" aria-label="Uploads">
      {cards.map((r) => (
        <RouteCardView key={r.key} r={r} snap={snap} onRetry={() => manager.retry(r.key)} />
      ))}
      {state.lost.map((l) => (
        <div key={l.key} className="card pending-card" role="status">
          <div className="pending-head">
            <h2 className="pending-name">{l.name}</h2>
            <button type="button" className="icon-btn pending-x" aria-label={`Dismiss ${l.name}`} onClick={() => manager.dismissLost(l.key)}>
              <span aria-hidden>✕</span>
            </button>
          </div>
          <p className="small err">
            {l.count === 1 ? 'Upload interrupted. Add the video again.' : 'Upload interrupted. Add the videos again.'}
          </p>
        </div>
      ))}
      {/* After a hand-off in this tab (was on the old upload step). */}
      {state.routes.length > 0 && <NotifyOptIn />}
    </section>
  )
}

function RouteCardView({ r, snap, onRetry }: { r: RouteRun; snap: Snapshot; onRetry: () => void }) {
  const c = routeCard(r, snap)
  if (!c) return null
  const videos = r.clips.length === 1 ? '1 video' : `${r.clips.length} videos`
  return (
    <div className="card pending-card">
      <div className="pending-head">
        <h2 className="pending-name">{r.name}</h2>
        <span className="muted small">{videos}</span>
      </div>
      {c.kind === 'uploading' && (
          <div className="progress-line">
            <div
              className="progress"
              role="progressbar"
              aria-label={`Uploading ${c.done} of ${c.total}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(c.share * 100)}
            >
              <div className="progress-bar" style={{ width: `${Math.round(c.share * 100)}%` }} />
            </div>
            <span className="progress-text small">
              Uploading {c.done} of {c.total}…
            </span>
          </div>
      )}
      {c.kind === 'analyzing' && <ProgressLine label="Analyzing" pct={null} />}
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
