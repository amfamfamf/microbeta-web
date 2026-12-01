import { useEffect, useState } from 'react'
import { ShareImageSheet } from '../components/ShareImageSheet'
import { useResultView } from '../lib/analytics'
import { useNavigate, useParams } from 'react-router-dom'
import { AddVideo } from '../components/AddVideo'
import { AiFeedbackSheet } from '../components/AiFeedbackSheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FloatBar } from '../components/FloatBar'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { ErrorBox, Spinner } from '../components/Layout'
import { MoreMenu } from '../components/MoreMenu'
import { ResultView, type ResultDetails } from '../components/ResultView'
import { ShareButton } from '../components/ShareButton'
import { loadJobResult, originalVideoUrl, type LoadedResult } from '../lib/jobResult'
import { useJob } from '../lib/jobs'
import { useCueFeedback } from '../lib/cueFeedback'
import { deleteJob } from '../lib/thumbs'
import type { Cue, FeedbackApi, Job, QualityReport } from '../lib/types'
import { StatusPill } from '../components/Status'
import { appState, progressPct, timeLeftText } from '../lib/status'
import { LazyClimb, LazyFallButton } from '../components/sensei/lazy'
import { when } from '../lib/climbFeed'

const STEPS = ['Uploading', 'Analyzing', 'Analyzed'] as const

export function JobPage() {
  const { id = '' } = useParams()
  const { job, error, retry } = useJob(id)

  if (error) return <ErrorBox message={error} onRetry={retry} />
  if (!job) return <Spinner />

  // Ready: one screen, the controls on the video. Before that (no video yet): the floating bar and the steps.
  if (job.status === 'ready') return <ReadyResult job={job} />
  return (
    <div className="stack">
      <JobHeader job={job} />
      <OriginalVideo job={job} />
      <StatusSteps job={job} />
    </div>
  )
}

/**
 * ⋯ for a job: Give feedback on AI (every tip, once the result is loaded), Request a feature, then Delete video
 * (destructive, last, with its confirmation).
 */
export function JobMore({
  job,
  buttonClass,
  tips,
  onDeleted,
  card,
  details,
}: {
  job: Job
  buttonClass?: string
  /** The result's tips and their ratings; absent before the result is loaded. */
  tips?: { cues: Cue[]; feedback: FeedbackApi }
  /** After the delete (default: go to My climbs). */
  onDeleted?: () => void
  /** The loaded result, for "Share as image"; absent before the result is loaded. */
  card?: LoadedResult
  /** Details (safety note, practice ideas, analysis details), moved here from the (i) button on 2026-12-01. */
  details?: ResultDetails
}) {
  const [deleting, setDeleting] = useState(false)
  const [sheet, setSheet] = useState<'ai' | 'feature' | 'image' | null>(null)
  const analyzing = job.status === 'analyzing'
  const noTips = !tips || tips.cues.length === 0
  return (
    <>
      <MoreMenu
        label="More actions"
        buttonClass={buttonClass}
        items={[
          ...(details
            ? [{ label: details.safetyNote ? 'Details and safety note' : 'Details', onSelect: details.openDetails }]
            : []),
          {
            label: 'Share as image',
            disabled: !card,
            hint: card ? undefined : 'After the analysis finishes',
            onSelect: () => setSheet('image'),
          },
          {
            label: 'Give feedback on AI',
            disabled: noTips,
            hint: noTips ? (tips ? 'This video has no tips' : 'After the analysis finishes') : undefined,
            onSelect: () => setSheet('ai'),
          },
          { label: 'Request a feature', onSelect: () => setSheet('feature') },
          {
            label: 'Delete video',
            danger: true,
            disabled: analyzing,
            hint: analyzing ? 'After the analysis finishes' : undefined,
            onSelect: () => setDeleting(true),
          },
        ]}
      />
      <DeleteVideo job={job} open={deleting} onClose={() => setDeleting(false)} onDeleted={onDeleted} />
      {sheet === 'ai' && tips && <AiFeedbackSheet cues={tips.cues} feedback={tips.feedback} onClose={() => setSheet(null)} />}
      {sheet === 'feature' && <FeatureRequestSheet jobId={job.id} onClose={() => setSheet(null)} />}
      {sheet === 'image' && card && <ShareImageSheet data={card} onClose={() => setSheet(null)} />}
    </>
  )
}

/** Job page before the result (no video yet): floating back and ⋯, the date and status, and the page title. */
function JobHeader({ job }: { job: Job }) {
  return (
    <>
      <h1 className="sr-only">Video from {when(job.created_at)}</h1>
      <FloatBar back={{ to: '/jobs', label: 'Back to My climbs' }}>
        <JobMore job={job} />
      </FloatBar>
      <p className="row small muted">
        {when(job.created_at)} <StatusPill state={appState(job.status)} />
      </p>
    </>
  )
}

/** The delete confirmation, opened from the ⋯ menu. */
export function DeleteVideo({ job, open, onClose, onDeleted }: { job: Job; open: boolean; onClose: () => void; onDeleted?: () => void }) {
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    setErr(null)
    try {
      await deleteJob(job)
      if (onDeleted) {
        setBusy(false)
        onClose()
        onDeleted()
      } else nav('/jobs', { replace: true })
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog
      open={open}
      title="Delete this video?"
      confirmLabel="Delete"
      busy={busy}
      error={err}
      onConfirm={confirm}
      onCancel={() => {
        onClose()
        setErr(null)
      }}
    >
      <p>This deletes the video, its analysis and any share links. You cannot undo this.</p>
    </ConfirmDialog>
  )
}

/**
 * Before the result: the uploaded original plays (signed URL to the videos bucket), so the user can watch it while it
 * is analyzed. After the 30-day cleanup (v1.25): the analyzed clip in `results`, if there is one. Hidden if no URL.
 */
function OriginalVideo({ job }: { job: Job }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    originalVideoUrl(job).then((u) => {
      if (!cancelled && u) setUrl(u)
    })
    return () => {
      cancelled = true
    }
  }, [job])
  if (!url) return null
  return <video className="original-video" src={url} controls muted playsInline preload="metadata" aria-label="Your uploaded video" />
}

/**
 * Pill, stepper and text all come from `appState` (lib/status), so they never disagree. A job still `uploaded` shows
 * as Analyzing with no Start button: the backend starts it.
 */
function StatusSteps({ job }: { job: Job }) {
  const st = appState(job.status)
  const idx = st === 'analyzed' ? 2 : 1
  return (
    <div className="card">
      <ol className="stepper">
        {STEPS.map((s, i) => (
          <li key={s} className={i < idx ? 'done' : i === idx ? (st === 'failed' ? 'failed' : 'current') : ''}>
            {i === 1 && st === 'failed' ? 'Failed' : s}
          </li>
        ))}
      </ol>
      {/* One sensei slot (same 112 px box): climbing while analyzing, the fall once it failed (not for a retake). */}
      {st === 'analyzing' && <LazyClimb className="ss-job" />}
      {st === 'failed' && !(job.quality && !job.quality.passed) && <LazyFallButton className="ss-job" />}
      {st === 'analyzing' && <AnalysisProgress since={job.updated_at} durationS={job.duration_s} actual={progressPct(job.progress)} />}
      {st === 'failed' && job.quality && !job.quality.passed && <QualityFailed report={job.quality} />}
      {st === 'failed' && !(job.quality && !job.quality.passed) && (
        <div className="banner error">
          <p>{job.error || 'The analysis failed.'}</p>
          <p className="small">Try again with a new video.</p>
          <AddVideo size="small" />
        </div>
      )}
    </div>
  )
}

/**
 * Estimated analysis time on the GPU worker (contract v1.2): a fixed part (start-up, download,
 * convert, cue writing) plus a part per second of video (pose tracking runs on every frame).
 * Starting values; tune them from result.timings. The bar is an estimate, not real progress.
 */
const EST_FIXED_S = 20
const EST_PER_VIDEO_S = 1.2
const EST_UNKNOWN_S = 45

function expectedSeconds(durationS: number | null | undefined): number {
  return durationS && durationS > 0 ? EST_FIXED_S + EST_PER_VIDEO_S * durationS : EST_UNKNOWN_S
}
const STAGES = [
  { until: 0.12, label: 'Checking your video' },
  { until: 0.7, label: 'Tracking your body' },
  { until: 1, label: 'Finding the fall and writing your cue' },
]

/** Estimated progress: close to 90% at the expected time, then creeps toward 95%. Never claims to be done. */
function estimateProgress(elapsedS: number, est: number): number {
  const t = Math.max(0, elapsedS)
  return Math.min(0.95, 0.95 * (1 - Math.exp((-2.3 * t) / est)) + 0.02)
}

/** v1.25 `actual` (jobs.progress, 0–100) when the server reports it; else the time estimate below. */
function AnalysisProgress({ since, durationS, actual }: { since: string; durationS?: number | null; actual?: number | null }) {
  const [now, setNow] = useState(() => Date.now())
  const [mounted] = useState(() => Date.now())
  const parsed = Date.parse(since)
  const start = Number.isFinite(parsed) ? parsed : mounted
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  const elapsed = (now - start) / 1000
  const est = expectedSeconds(durationS)
  const p = actual != null && Number.isFinite(actual) ? Math.max(0, Math.min(100, actual)) / 100 : estimateProgress(elapsed, est)
  const pct = Math.round(p * 100)
  const stage = STAGES.findIndex((s) => p < s.until)
  const step = stage === -1 ? STAGES.length - 1 : stage
  const left = est - elapsed
  return (
    <div className="analysis-progress" role="status" aria-live="polite">
      <div className="row between small">
        <span>
          <strong>{STAGES[step].label}</strong>
          <span className="muted"> · Step {step + 1} of {STAGES.length}</span>
        </span>
        <span className="muted">{pct}%</span>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-label={actual != null ? 'Analysis progress' : 'Analysis progress (estimate)'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="progress-bar" style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small">
        {actual != null ? '' : timeLeftText(left) ? `${timeLeftText(left)}. ` : 'Almost done — a long clip can take a bit more. '}You can leave this page; the
        result shows up in “My climbs”.
      </p>
    </div>
  )
}

/** The only place filming tips appear: one per failed check (contract v1.2). */
function QualityFailed({ report }: { report: QualityReport }) {
  const failed = report.checks.filter((c) => !c.ok)
  return (
    <div className="quality-fail" role="alert">
      <h2>This video needs a retake</h2>
      <p className="muted">We checked it before the analysis. Fix {failed.length === 1 ? 'this' : 'these'}, then add a new video.</p>
      <ul className="qc-list">
        {failed.map((c) => (
          <li key={c.id} className="qc-item">
            <p className="qc-msg">{c.message}</p>
            {c.tip && <p className="qc-tip small">{c.tip}</p>}
          </li>
        ))}
      </ul>
      <AddVideo size="wide" />
    </div>
  )
}

type Loaded = LoadedResult

function ReadyResult({ job }: { job: Job }) {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const feedback = useCueFeedback(job)

  useEffect(() => {
    let cancelled = false
    loadJobResult(job)
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [job, nonce])

  useResultView(job.id, data?.result)
  if (error || !data) {
    const retry = () => {
      setError(null)
      setNonce((n) => n + 1)
    }
    return (
      <div className="stack">
        <JobHeader job={job} />
        {error ? <ErrorBox message={error} onRetry={retry} /> : <Spinner label="Loading your result…" />}
      </div>
    )
  }
  return (
    // One screen at 375x812: the video with its control row (back; ghost, eye, i; share, ⋯). Ratings are in ⋯.
    <div className="result-screen">
      <h1 className="sr-only">Video from {when(job.created_at)}</h1>
      <ResultView
        result={data.result}
        features={data.features}
        videoUrl={data.videoUrl}
        poster={data.posterUrl}
        fill
        back={job.group_id ? { to: `/climbs/${job.group_id}?v=${job.id}`, label: 'Back to the climb' } : { to: '/jobs', label: 'Back to My climbs' }}
        sound
        actions={(d) => (
          <>
            <ShareButton job={job} className="vc-icon" />
            <JobMore job={job} buttonClass="vc-icon" tips={{ cues: data.result.cues, feedback }} card={data} details={d} />
          </>
        )}
      />
    </div>
  )
}

