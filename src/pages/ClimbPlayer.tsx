import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useResultView } from '../lib/analytics'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../components/Layout'
import { ResultView } from '../components/ResultView'
import { ShareButton } from '../components/ShareButton'
import { ProgressLine } from '../components/Status'
import { useAuth } from '../lib/auth'
import { climbOrder } from '../lib/climbOrder'
import { useFirstFrame } from '../lib/firstFrame'
import { useCueFeedback } from '../lib/cueFeedback'
import { useFeedNav } from '../lib/feedNav'
import { loadJobResult, originalVideoUrl, thumbUrl, type LoadedResult } from '../lib/jobResult'
import { useJobs } from '../lib/jobs'
import type { Job } from '../lib/types'
import { DeleteVideo, JobMore } from './JobPage'

const BACK = { to: '/jobs', label: 'Back to My climbs' }

type Entry =
  | { kind: 'result'; data: LoadedResult }
  | { kind: 'raw'; url: string | null; poster?: string }
  | { kind: 'error'; message: string }

/** What an item shows: its result (ready), or the uploaded video (not analyzed yet, or failed). */
const needs = (j: Job) => (j.status === 'ready' ? 'result' : 'raw')

/**
 * Climb player `/climbs/:groupId?v=:jobId` (2026-11-30, replaces the route list page): every video of one climb as a
 * vertical feed, one video per screen, in `climbOrder` (sends first, then attempts, newest first). Swipe up/down,
 * wheel, ↑/↓ and the ▲/▼ buttons move one video. `?v=` follows the video on screen (replace), so reload and back
 * keep the place. Back goes to My climbs. Only the current video and its neighbors are mounted (neighbors with
 * preload="metadata"); a video that leaves the screen pauses; each video's data loads when it comes near.
 */
export function ClimbPlayer() {
  const { id = '' } = useParams()
  const { session } = useAuth()
  const { jobs, error, retry } = useJobs(session!.user.id)
  const [params, setParams] = useSearchParams()
  // Deleted here: hidden at once (the jobs list may not refresh by itself).
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  const list = useMemo(
    () => (jobs ?? []).filter((j) => j.group_id === id && !removed.has(j.id)).sort(climbOrder),
    [jobs, id, removed],
  )
  const onActive = useCallback(
    (jobId: string) => {
      if (params.get('v') === jobId) return
      setParams(
        (p) => {
          p.set('v', jobId)
          return p
        },
        { replace: true },
      )
    },
    [params, setParams],
  )

  if (error) return <ErrorBox message={error} onRetry={retry} />
  if (!jobs) return <Spinner />
  if (list.length === 0) return <Navigate to="/jobs" replace />
  return (
    <ClimbFeed
      key={id}
      list={list}
      startId={params.get('v')}
      onActive={onActive}
      onDeleted={(jobId) => setRemoved((s) => new Set(s).add(jobId))}
    />
  )
}

function ClimbFeed({
  list,
  startId,
  onActive,
  onDeleted,
}: {
  list: Job[]
  startId: string | null
  onActive: (jobId: string) => void
  onDeleted: (jobId: string) => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const n = list.length
  const { active, goTo, dragging, slotStyle, handlers } = useFeedNav(
    n,
    Math.max(0, list.findIndex((j) => j.id === startId)),
    frameRef,
  )

  // Data for the current video and its neighbors, once per video and kind (a video that finishes its analysis while
  // open loads its result then).
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const requested = useRef(new Set<string>())
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    for (const i of [active, active + 1, active - 1]) {
      const j = list[i]
      if (!j) continue
      const key = `${j.id}:${needs(j)}`
      if (requested.current.has(key)) continue
      requested.current.add(key)
      const done = (e: Entry) => setEntries((x) => ({ ...x, [key]: e }))
      if (needs(j) === 'result')
        loadJobResult(j)
          .then((data) => done({ kind: 'result', data }))
          .catch((err: Error) => done({ kind: 'error', message: err.message }))
      else Promise.all([originalVideoUrl(j), thumbUrl(j)]).then(([url, poster]) => done({ kind: 'raw', url, poster }))
    }
  }, [active, list, nonce])
  const retryOne = (j: Job) => {
    const key = `${j.id}:${needs(j)}`
    requested.current.delete(key)
    setEntries((x) => {
      const rest = { ...x }
      delete rest[key]
      return rest
    })
    setNonce((v) => v + 1)
  }

  const current = list[active]
  useEffect(() => {
    if (current) onActive(current.id)
  }, [current, onActive])

  return (
    <div className="feed-shell climb-player">
      <h1 className="sr-only">Your climb</h1>
      <div className={'feed' + (dragging ? ' dragging' : '')} ref={frameRef} {...handlers}>
        {list.map((j, i) => {
          if (Math.abs(i - active) > 1) return null // not rendered: no <video>
          const steps = n > 1 ? <ClimbSteps i={i} n={n} onStep={(d) => goTo(i + d)} /> : undefined
          return (
            <section
              key={j.id}
              className="feed-item"
              aria-hidden={i === active ? undefined : true}
              inert={i !== active}
              style={slotStyle(i)}
            >
              <ClimbItem
                job={j}
                entry={entries[`${j.id}:${needs(j)}`]}
                active={i === active}
                steps={steps}
                attemptsBelow={list.slice(i + 1).some((x) => x.outcome !== 'send')}
                onRetry={() => retryOne(j)}
                onDeleted={() => onDeleted(j.id)}
              />
            </section>
          )
        })}
      </div>
    </div>
  )
}

/** The tip card's text on a send. "Scroll down" only when an attempt video is actually below it. */
function sendNote(attemptsBelow: boolean): string {
  return attemptsBelow ? 'This video contains a send. Scroll down to see your attempts.' : 'This video contains a send.'
}

function ClimbItem({
  job,
  entry,
  active,
  steps,
  attemptsBelow,
  onRetry,
  onDeleted,
}: {
  job: Job
  entry: Entry | undefined
  active: boolean
  steps?: ReactNode
  /** An attempt video comes after this one in the climb (sends are first, so attempts are always below). */
  attemptsBelow: boolean
  onRetry: () => void
  onDeleted: () => void
}) {
  const feedback = useCueFeedback(job)
  useResultView(job.id, entry?.kind === 'result' ? entry.data.result : null, active)
  const send = job.outcome === 'send'
  if (!entry) return <Spinner label="Loading video…" />
  if (entry.kind === 'error') return <ErrorBox message={entry.message} onRetry={onRetry} />
  if (entry.kind === 'result')
    return (
      <ResultView
        result={entry.data.result}
        features={entry.data.features}
        videoUrl={entry.data.videoUrl}
        poster={entry.data.posterUrl}
        preload={active ? 'auto' : 'metadata'}
        compact
        fill
        active={active}
        back={BACK}
        clipSteps={steps}
        note={send ? sendNote(attemptsBelow) : undefined}
        sound
        actions={(d) => (
          <>
            <ShareButton job={job} className="vc-icon" />
            <JobMore job={job} buttonClass="vc-icon" tips={{ cues: entry.data.result.cues, feedback }} card={entry.data} onDeleted={onDeleted} details={d} />
          </>
        )}
      />
    )
  return (
    <RawClip
      url={entry.url}
      poster={entry.poster}
      active={active}
      steps={steps}
      actions={<JobMore job={job} buttonClass="vc-icon" onDeleted={onDeleted} />}
      note={job.status === 'failed' ? <FailedNote job={job} onDeleted={onDeleted} /> : <ProgressLine label="Analyzing" pct={job.progress} />}
    />
  )
}

/** Failed: "⚠ reason" and Remove (the same delete as the ⋯ menu). */
function FailedNote({ job, onDeleted }: { job: Job; onDeleted: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <p className="vc-note-text">
        <span aria-hidden>⚠ </span>
        {job.error || 'The analysis failed.'}{' '}
        <button type="button" className="vc-note-btn" onClick={() => setOpen(true)}>
          Remove
        </button>
      </p>
      <DeleteVideo job={job} open={open} onClose={() => setOpen(false)} onDeleted={onDeleted} />
    </>
  )
}

const BackIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
)

/**
 * A video with no result yet (analyzing) or a failed one: the uploaded video with the browser's own controls, the same
 * control row on top (back; ⋯), and the status card in the tip card's place.
 */
function RawClip({ url, poster, active, steps, actions, note }: { url: string | null; poster?: string; active: boolean; steps?: ReactNode; actions: ReactNode; note: ReactNode }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [ar, setAr] = useState(9 / 16)
  useEffect(() => {
    if (!active) ref.current?.pause()
  }, [active])
  useFirstFrame(ref, active, 0, url)
  return (
    <div className="result fill raw-clip">
      <div className="player" style={{ '--ar': ar } as CSSProperties}>
        <div className="video-stage">
          <div className="video-box" style={{ aspectRatio: ar }}>
            {url ? (
              <video
                ref={ref}
                src={url}
                poster={poster}
                controls
                muted
                playsInline
                preload={active ? 'auto' : 'metadata'}
                aria-label="Your uploaded video"
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget
                  if (v.videoWidth && v.videoHeight) setAr(v.videoWidth / v.videoHeight)
                }}
              />
            ) : (
              <p className="video-error">The video is not available.</p>
            )}
            <div className="vc-top">
              <div className="vc-side start">
                <Link to={BACK.to} className="vc-icon" aria-label={BACK.label} title={BACK.label}>
                  <BackIcon />
                </Link>
              </div>
              <div className="vc-top-group" />
              <div className="vc-side end">{actions}</div>
            </div>
            <div className="tip-card on vc-note" role="status">
              {note}
            </div>
          </div>
          {steps}
        </div>
      </div>
    </div>
  )
}

/** ▲ previous and ▼ next video, with "2 of 5", over the video's right side. ▲ hides on the first, ▼ on the last. */
function ClimbSteps({ i, n, onStep }: { i: number; n: number; onStep: (d: -1 | 1) => void }) {
  const chev = (d: string) => (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
  return (
    <div className="climb-steps" role="group" aria-label="Videos in this climb">
      <button type="button" className="vc-icon" aria-label="Previous video" title="Previous video" hidden={i === 0} onClick={() => onStep(-1)}>
        {chev('M6 15l6-6 6 6')}
      </button>
      <span className="climb-count">
        {i + 1} of {n}
      </span>
      <button type="button" className="vc-icon" aria-label="Next video" title="Next video" hidden={i === n - 1} onClick={() => onStep(1)}>
        {chev('M6 9l6 6 6-6')}
      </button>
    </div>
  )
}

/** Old route links (`/groups/:id`) open the player. */
export function GroupRedirect() {
  const { id = '' } = useParams()
  return <Navigate to={`/climbs/${id}`} replace />
}

