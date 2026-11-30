import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../components/Layout'
import { useAuth } from '../lib/auth'
import { isPrivateOther, type ClimbGroup } from '../lib/groups'
import { useJobs } from '../lib/jobs'
import { requireSupabase } from '../lib/supabase'
import { useTiles, type Tile } from '../lib/thumbs'
import type { Cue, Job } from '../lib/types'
import { StatusPill, when } from './Jobs'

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
 * One climb group (one route): its attempts with their top tips and its sends, in filming order. The sender
 * comparison (a ghost of the send over each attempt) comes later; a placeholder says so.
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
  const tips = useTips(mine.filter((j) => j.status === 'ready' && j.outcome !== 'send').map((j) => j.id))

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
        ‹ My videos
      </Link>
      <div>
        <h1>{group.name ?? 'Your route'}</h1>
        <p className="muted small">
          {when(group.created_at)}
          {group.wall_angle_deg != null && ` · wall ${group.wall_angle_deg}°`} · {attempts.length}{' '}
          {attempts.length === 1 ? 'attempt' : 'attempts'} · {sends.length} {sends.length === 1 ? 'send' : 'sends'}
        </p>
      </div>

      <div className="banner info" role="note">
        <p>
          <strong>Coming soon:</strong> {sends.length ? 'your sends will power' : 'a send will power'} a side-by-side
          ghost: the send's movement over each attempt, so you see where they differ.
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
          />
        ))}
      </ul>
    </div>
  )
}

function GroupVideo({ job, tile, label, tips }: { job: Job; tile?: Tile; label: string; tips?: Cue[] }) {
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
          {isPrivateOther(job) && <span className="muted small">{job.source === 'public' ? 'Saved post' : 'Other climber'} · private to you</span>}
          <StatusPill status={job.status} />
        </span>
      </Link>
      {job.status === 'failed' && job.error && <p className="err small">{job.error}</p>}
      {/* v1.20: a send shows as "Sent" with no tips until the analysis knows about sends. */}
      {job.status === 'ready' && send && <p className="muted small">Sent. It will power the comparison.</p>}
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
