import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../components/Layout'
import { useAuth } from '../lib/auth'
import type { ClimbGroup } from '../lib/groups'
import { useJobs } from '../lib/jobs'
import { requireSupabase } from '../lib/supabase'
import { useTiles, type Tile } from '../lib/thumbs'
import type { Cue, Job } from '../lib/types'
import { ProgressLine, StatusPill } from '../components/Status'
import { appState } from '../lib/status'
import { when } from './Jobs'

/** The top tips of each ready video, by job id. Refetched when another video becomes ready. */
function useTips(readyIds: string[]): Record<string, Cue[]> {
  const [tips, setTips] = useState<Record<string, Cue[]>>({})
  const key = readyIds.join(',')
  useEffect(() => {
    if (!key) return
    let cancelled = false
    requireSupabase()
      .from('results')
      .select('job_id, result->cues')
      .in('job_id', key.split(','))
      .then(({ data }) => {
        if (cancelled || !data) return
        const m: Record<string, Cue[]> = {}
        for (const r of data as { job_id: string; cues: Cue[] | null }[]) m[r.job_id] = r.cues ?? []
        setTips(m)
      })
    return () => {
      cancelled = true
    }
  }, [key])
  return tips
}

/**
 * v1.22: the ready attempts that have at least one aligned fall-vs-send pair. A jsonb containment filter, so only
 * job ids come back (sender ghosts can be 300 KB per result).
 */
function useCompared(readyIds: string[]): Set<string> {
  const [ids, setIds] = useState<Set<string>>(new Set())
  const key = readyIds.join(',')
  useEffect(() => {
    if (!key) return
    let cancelled = false
    requireSupabase()
      .from('results')
      .select('job_id')
      .in('job_id', key.split(','))
      .contains('result', { fall_vs_send: [{ status: 'aligned' }] })
      .then(({ data }) => {
        if (cancelled || !data) return
        setIds(new Set((data as { job_id: string }[]).map((r) => r.job_id)))
      })
    return () => {
      cancelled = true
    }
  }, [key])
  return ids
}

/**
 * One climb group (one route): its attempts with their top tips and its sends, in filming order. v1.22: an attempt
 * compared with a send gets a "Compared with send" badge; the comparison itself is on its job page (Details).
 */
export function GroupPage() {
  const { id = '' } = useParams()
  const { session } = useAuth()
  const [group, setGroup] = useState<ClimbGroup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { jobs, error: jobsError, retry } = useJobs(session!.user.id)
  const mine = useMemo(
    () =>
      (jobs ?? [])
        .filter((j) => j.group_id === id)
        .sort((a, b) => (a.captured_at ?? a.created_at).localeCompare(b.captured_at ?? b.created_at)),
    [jobs, id],
  )
  const tiles = useTiles(jobs ? mine : null)
  const readyAttempts = mine.filter((j) => j.status === 'ready' && j.outcome !== 'send').map((j) => j.id)
  const tips = useTips(readyAttempts)
  const compared = useCompared(readyAttempts)

  useEffect(() => {
    let cancelled = false
    requireSupabase()
      .from('climb_groups')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error: e }) => {
        if (cancelled) return
        if (e) setError('We could not load this route. Check your connection, then reload.')
        else if (!data) setError('This route does not exist, or it belongs to another account.')
        else setGroup(data as ClimbGroup)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (error) return <ErrorBox message={error} />
  if (jobsError) return <ErrorBox message={jobsError} onRetry={retry} />
  if (!group || !jobs) return <Spinner />

  const attempts = mine.filter((j) => j.outcome !== 'send')
  const sends = mine.filter((j) => j.outcome === 'send')
  return (
    <div className="stack narrow group-page">
      <Link to="/jobs" className="link-btn">
        ‹ My climbs
      </Link>
      <div>
        <h1>{group.name ?? 'Your route'}</h1>
        <p className="muted small">
          {when(group.created_at)}
          {group.wall_angle_deg != null && ` · wall ${group.wall_angle_deg}°`} · {attempts.length}{' '}
          {attempts.length === 1 ? 'attempt' : 'attempts'} · {sends.length} {sends.length === 1 ? 'send' : 'sends'}
        </p>
      </div>

      {mine.length === 0 && <p className="muted">No videos in this route yet.</p>}
      <ul className="group-videos">
        {mine.map((j) => (
          <GroupVideo
            key={j.id}
            job={j}
            tile={tiles[j.id]}
            label={j.outcome === 'send' ? 'Send' : `Attempt ${attempts.indexOf(j) + 1}`}
            tips={tips[j.id]}
            compared={compared.has(j.id)}
          />
        ))}
      </ul>
    </div>
  )
}

function GroupVideo({ job, tile, label, tips, compared }: { job: Job; tile?: Tile; label: string; tips?: Cue[]; compared: boolean }) {
  const send = job.outcome === 'send'
  return (
    <li className={'card group-video' + (send ? ' send' : '')}>
      <Link to={`/jobs/${job.id}`} className="group-video-link" aria-label={`${label}, open`}>
        <span className="clip-thumb">
          {tile?.img ? <img src={tile.img} alt="" loading="lazy" /> : tile?.video ? <video src={`${tile.video}#t=0.5`} muted playsInline preload="metadata" tabIndex={-1} /> : null}
        </span>
        <span className="group-video-head">
          <span className="group-video-label">
            {send && <span aria-hidden>✓ </span>}
            {label}
          </span>
          {compared && <span className="compared-badge">Compared with send</span>}
          <StatusPill state={appState(job.status)} />
        </span>
      </Link>
      {appState(job.status) === 'analyzing' && <ProgressLine label="Analyzing" pct={job.progress} />}
      {job.status === 'failed' && job.error && <p className="err small">{job.error}</p>}
      {/* Coaching is for attempts only: a send shows as "Sent", with no tips. */}
      {job.status === 'ready' && send && <p className="muted small">Sent. No tips on a send.</p>}
      {job.status === 'ready' && !send && tips && (
        tips.length ? (
          <ol className="group-tips">
            {tips.slice(0, 3).map((c) => (
              <li key={`${c.rule_id}-${c.frame}`}>{c.title}</li>
            ))}
          </ol>
        ) : (
          <p className="muted small">No tips for this one.</p>
        )
      )}
    </li>
  )
}
