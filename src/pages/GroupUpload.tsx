import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ErrorBox } from '../components/Layout'
import { TargetPicker } from '../components/TargetPicker'
import { bandFor, GuessButton, readLastWallDeg, saveLastWallDeg, WallAngle, type WallAnswer } from '../components/WallAngle'
import { ApiError, startJob } from '../lib/api'
import { useAuth } from '../lib/auth'
import { MAX_BYTES, MAX_SECONDS } from '../lib/env'
import { cleanGroupName, defaultGroupName, pickTargetClip, suggestGroups, type Outcome } from '../lib/groups'
import { requireSupabase } from '../lib/supabase'
import { makeThumb, uploadThumb } from '../lib/thumbs'
import { fmtLength } from '../lib/time'
import type { TargetHint } from '../lib/types'
import { extensionFor, readDuration, uploadResumable } from '../lib/upload'

interface Clip {
  key: string
  file: File
  duration: number | null
  capturedAt: number
  outcome: Outcome
  isMe: boolean
  group: string
}

interface Group {
  key: string
  name: string
  wall: WallAnswer
  target: TargetHint | 'guess' | null
  /** The clip the hold was tapped on (null until the user picks one; the picker opens on pickTargetClip). */
  targetClip: string | null
}

type ClipState =
  | { s: 'waiting' }
  | { s: 'uploading'; p: number }
  | { s: 'starting' }
  | { s: 'started' }
  | { s: 'failed'; msg: string }

interface Rejected {
  name: string
  why: string
}

const VIDEO_RE = /\.(mp4|mov|m4v|webm|mkv|3gp)$/i
let seq = 0
const newKey = (p: string) => `${p}${++seq}`

/** Read each file: drop non-videos, too big, too long. Unreadable length is kept (the server checks again). */
async function readClips(files: File[]): Promise<{ clips: Omit<Clip, 'group'>[]; rejected: Rejected[] }> {
  const clips: Omit<Clip, 'group'>[] = []
  const rejected: Rejected[] = []
  for (const f of files) {
    if (!f.type.startsWith('video/') && !VIDEO_RE.test(f.name)) {
      rejected.push({ name: f.name, why: 'not a video' })
      continue
    }
    if (f.size > MAX_BYTES) {
      rejected.push({ name: f.name, why: `${(f.size / 1048576).toFixed(0)} MB, the limit is 200 MB` })
      continue
    }
    const duration = await readDuration(f).catch(() => null)
    if (duration != null && duration > MAX_SECONDS + 0.5) {
      rejected.push({ name: f.name, why: `${Math.round(duration)} s long, the limit is 60 s` })
      continue
    }
    clips.push({ key: newKey('c'), file: f, duration, capturedAt: f.lastModified || Date.now(), outcome: 'attempt', isMe: true })
  }
  return { clips, rejected }
}

/** First-frame thumbnails, made one at a time so 20 videos do not decode at once. */
function useThumbs(clips: Clip[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const busy = useRef(false)
  useEffect(() => {
    if (busy.current) return
    const next = clips.find((c) => !(c.key in urls))
    if (!next) return
    busy.current = true
    makeThumb(next.file)
      .then((b) => URL.createObjectURL(b))
      .catch(() => '')
      .then((u) => {
        busy.current = false
        setUrls((m) => ({ ...m, [next.key]: u }))
      })
  }, [clips, urls])
  return urls
}

/**
 * Upload many videos at once, sorted into climb groups (one group = one route). Steps: 1 pick, 2 sort (send or
 * attempt, "this is me", group, group name), 3 per group: wall angle and the hold where you fell, 4 upload.
 */
export function GroupUpload() {
  const { session } = useAuth()
  const location = useLocation()
  const inputId = useId()
  const [clips, setClips] = useState<Clip[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [rejected, setRejected] = useState<Rejected[]>([])
  const [reading, setReading] = useState(false)
  const [step, setStep] = useState<'pick' | 'sort' | 'details' | 'upload'>('pick')
  const [detailIdx, setDetailIdx] = useState(0)
  const [states, setStates] = useState<Record<string, ClipState>>({})
  const [groupIds, setGroupIds] = useState<Record<string, string>>({})
  const [runError, setRunError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const thumbs = useThumbs(clips)
  const [lastWall] = useState(() => readLastWallDeg())
  // Server rows created so far (a retry reuses them).
  const made = useRef<{ groups: Record<string, string>; jobs: Record<string, { id: string; path: string; uploaded: boolean }> }>({
    groups: {},
    jobs: {},
  })

  const go = (s: typeof step, i = 0) => {
    setStep(s)
    setDetailIdx(i)
    window.scrollTo({ top: 0 })
  }

  const add = async (list: File[]) => {
    if (!list.length) return
    setReading(true)
    const { clips: fresh, rejected: bad } = await readClips(list)
    setReading(false)
    setRejected(bad)
    if (!fresh.length) return
    // First pick: suggest groups by capture time. Later picks ("Add more videos") become new groups of their own,
    // so the user's moves and names are kept; they can move the new videos into an existing route.
    const sets = suggestGroups(fresh)
    const made_ = sets.map(() => ({ key: newKey('g'), name: '', wall: lastWall, target: null, targetClip: null }) as Group)
    const byKey = new Map(fresh.map((c) => [c.key, c]))
    setGroups((gs) => [...gs, ...made_])
    setClips((cs) => [...cs, ...sets.flatMap((keys, i) => keys.map((k) => ({ ...byKey.get(k)!, group: made_[i].key })))])
    go('sort')
  }

  // Files handed over from another screen ("Several videos" on Upload).
  const handed = (location.state as { files?: File[] } | null)?.files
  const addRef = useRef(add)
  useEffect(() => {
    addRef.current = add
  })
  useEffect(() => {
    if (Array.isArray(handed) && handed.length) void Promise.resolve().then(() => addRef.current(handed))
  }, [handed])

  const setClip = (key: string, patch: Partial<Clip>) => setClips((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)))
  const setGroup = (key: string, patch: Partial<Group>) => setGroups((gs) => gs.map((g) => (g.key === key ? { ...g, ...patch } : g)))
  const removeClip = (key: string) => setClips((cs) => cs.filter((c) => c.key !== key))
  const moveClip = (key: string, to: string) => {
    if (to === 'new') {
      const g: Group = { key: newKey('g'), name: '', wall: lastWall, target: null, targetClip: null }
      setGroups((gs) => [...gs, g])
      setClip(key, { group: g.key })
    } else setClip(key, { group: to })
  }
  // Groups with at least one video, in order; empty ones disappear.
  const live = groups.filter((g) => clips.some((c) => c.group === g.key))
  const clipsOf = (g: string) => clips.filter((c) => c.group === g).sort((a, b) => a.capturedAt - b.capturedAt)
  const nameOf = (g: Group) => g.name.trim() || defaultGroupName(live.indexOf(g) + 1)

  const onDrop = (e: DragEvent, g: string) => {
    e.preventDefault()
    const k = e.dataTransfer.getData('text/plain') || dragKey
    if (k) moveClip(k, g)
    setDragKey(null)
  }

  const run = async () => {
    if (!session) return
    const sb = requireSupabase()
    setRunning(true)
    setRunError(null)
    const set = (k: string, st: ClipState) => setStates((m) => ({ ...m, [k]: st }))
    try {
      // 1. Group rows (once).
      for (const g of live) {
        if (made.current.groups[g.key]) continue
        const id = crypto.randomUUID()
        const deg = typeof g.wall === 'number' ? g.wall : null
        if (deg != null) saveLastWallDeg(deg)
        const { error } = await sb.from('climb_groups').insert({
          id,
          user_id: session.user.id,
          name: cleanGroupName(nameOf(g)),
          wall_angle_deg: deg,
          wall_hint: deg != null ? bandFor(deg).hint : null,
        })
        if (error) throw new Error('We could not save your routes. Check your connection, then tap “Try again”.')
        made.current.groups[g.key] = id
        setGroupIds((m) => ({ ...m, [g.key]: id }))
      }
    } catch (e) {
      setRunError((e as Error).message)
      setRunning(false)
      return
    }
    // 2. Each video, one at a time: job row, upload, start. A failure marks that video and moves on.
    for (const g of live) {
      const gid = made.current.groups[g.key]
      const targetKey = g.target && g.target !== 'guess' ? (g.targetClip ?? pickTargetClip(clipsOf(g.key))) : null
      for (const c of clipsOf(g.key)) {
        if (states[c.key]?.s === 'started') continue
        try {
          let job = made.current.jobs[c.key]
          if (!job) {
            set(c.key, { s: 'uploading', p: 0 })
            const id = crypto.randomUUID()
            const path = `${session.user.id}/${id}/original.${extensionFor(c.file)}`
            const deg = typeof g.wall === 'number' ? g.wall : null
            const { error } = await sb.from('jobs').insert({
              id,
              user_id: session.user.id,
              status: 'uploaded',
              video_path: path,
              wall_hint: deg != null ? bandFor(deg).hint : null,
              wall_angle_deg: deg,
              target_hint: c.key === targetKey ? g.target : null,
              group_id: gid,
              outcome: c.outcome,
              is_me: c.isMe,
              captured_at: new Date(c.capturedAt).toISOString(),
              ...(c.duration != null && c.duration > 0 ? { duration_s: Math.min(61, Math.round(c.duration * 10) / 10) } : {}),
            })
            if (error) throw new Error('Could not save this video. Tap “Try again”.')
            job = { id, path, uploaded: false }
            made.current.jobs[c.key] = job
            void uploadThumb({ id, user_id: session.user.id }, c.file)
          }
          if (!job.uploaded) {
            set(c.key, { s: 'uploading', p: 0 })
            const { data } = await sb.auth.getSession()
            const token = data.session?.access_token
            if (!token) throw new Error('Your sign-in expired. Sign in again, then tap “Try again”.')
            await uploadResumable({
              file: c.file,
              bucket: 'videos',
              objectName: job.path,
              accessToken: token,
              onProgress: (p) => set(c.key, { s: 'uploading', p }),
            }).promise.catch((err) => {
              throw new Error('The upload stopped. Tap “Try again”; it continues where it left off.', { cause: err })
            })
            job.uploaded = true
          }
          set(c.key, { s: 'starting' })
          const { data } = await sb.auth.getSession()
          const token = data.session?.access_token
          if (!token) throw new Error('Your sign-in expired. Sign in again, then tap “Try again”.')
          await startJob(job.id, token)
          set(c.key, { s: 'started' })
        } catch (e) {
          const msg = e instanceof ApiError && e.status === 429 ? 'Daily limit reached. It is saved; start it tomorrow from My videos.' : (e as Error).message
          set(c.key, { s: 'failed', msg })
        }
      }
    }
    setRunning(false)
  }

  const total = clips.length
  const done = clips.filter((c) => states[c.key]?.s === 'started').length
  const failed = clips.filter((c) => states[c.key]?.s === 'failed').length
  const finished = step === 'upload' && !running && done + failed === total && total > 0

  const picker = (label: string, ghost: boolean) => (
    <>
      <label htmlFor={inputId} className={'btn wide' + (ghost ? ' ghost' : '')} aria-disabled={reading || undefined}>
        {reading ? 'Reading videos…' : label}
      </label>
      {/* multiple: iOS opens a multi-select photo picker from "Photo Library". No capture: that would open the camera. */}
      <input
        id={inputId}
        type="file"
        accept="video/*"
        multiple
        className="sr-only"
        disabled={reading}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? [])
          e.target.value = ''
          void add(list)
        }}
      />
    </>
  )

  const stepNo = step === 'pick' ? 1 : step === 'sort' ? 2 : step === 'details' ? 3 : 4

  return (
    <div className="stack narrow upload-flow group-flow">
      <div className="row between step-head">
        <span className="eyebrow">Step {stepNo} of 4</span>
        <ol className="step-dots" aria-hidden>
          {[1, 2, 3, 4].map((n) => (
            <li key={n} className={n === stepNo ? 'on' : n < stepNo ? 'done' : ''} />
          ))}
        </ol>
      </div>

      {step === 'pick' && (
        <>
          <h1>Add your climbs</h1>
          <p className="muted">
            Pick every video of your session at once: your attempts, your send, and other climbers on the same route.
            Up to 60 seconds and 200 MB each.
          </p>
          <div className="card stack-tight">
            {picker('Photo library', false)}
            {rejected.length > 0 && <RejectedList list={rejected} />}
          </div>
          <p className="muted small">
            One video? <Link to="/upload">Upload a single video</Link>.
          </p>
        </>
      )}

      {step === 'sort' && (
        <>
          <h1>Sort your videos</h1>
          <p className="muted">
            We grouped them by the time you filmed them. One group is one route: move a video if it is in the wrong one.
          </p>
          {rejected.length > 0 && <RejectedList list={rejected} />}
          {live.map((g, gi) => (
            <section
              key={g.key}
              className={'card group-card' + (dragKey ? ' drop-ok' : '')}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => onDrop(e, g.key)}
              aria-label={nameOf(g)}
            >
              <label className="sr-only" htmlFor={`gname-${g.key}`}>
                Route name
              </label>
              <input
                id={`gname-${g.key}`}
                className="group-name"
                type="text"
                maxLength={80}
                placeholder={defaultGroupName(gi + 1)}
                value={g.name}
                onChange={(e) => setGroup(g.key, { name: e.target.value })}
              />
              <ul className="clip-list">
                {clipsOf(g.key).map((c) => (
                  <ClipRow
                    key={c.key}
                    clip={c}
                    thumb={thumbs[c.key]}
                    groups={live.map((x) => ({ key: x.key, name: nameOf(x) }))}
                    onChange={(p) => setClip(c.key, p)}
                    onMove={(to) => moveClip(c.key, to)}
                    onRemove={() => removeClip(c.key)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', c.key)
                      setDragKey(c.key)
                    }}
                    onDragEnd={() => setDragKey(null)}
                  />
                ))}
              </ul>
            </section>
          ))}
          {picker('Add more videos', true)}
          <button type="button" className="btn wide" disabled={!clips.length || reading} onClick={() => go('details', 0)}>
            Next
          </button>
        </>
      )}

      {step === 'details' && live[detailIdx] && (
        <GroupDetails
          key={live[detailIdx].key}
          group={live[detailIdx]}
          name={nameOf(live[detailIdx])}
          index={detailIdx}
          count={live.length}
          clips={clipsOf(live[detailIdx].key)}
          remembered={lastWall != null && live[detailIdx].wall === lastWall}
          onChange={(p) => setGroup(live[detailIdx].key, p)}
          onBack={() => (detailIdx === 0 ? go('sort') : go('details', detailIdx - 1))}
          onNext={() => {
            if (detailIdx + 1 < live.length) go('details', detailIdx + 1)
            else {
              go('upload')
              void run()
            }
          }}
        />
      )}

      {step === 'upload' && (
        <>
          <h1>{finished ? (failed ? 'Some videos need another try' : 'All uploaded') : 'Uploading'}</h1>
          <p className="muted" role="status" aria-live="polite">
            {done} of {total} started{failed ? ` · ${failed} failed` : ''}
            {running ? '. Keep this page open.' : '.'}
          </p>
          {runError && <ErrorBox message={runError} onRetry={() => void run()} />}
          {live.map((g) => (
            <section key={g.key} className="card group-card">
              <h2 className="group-title">{nameOf(g)}</h2>
              <ul className="clip-list">
                {clipsOf(g.key).map((c) => (
                  <UploadRow key={c.key} clip={c} thumb={thumbs[c.key]} state={states[c.key] ?? { s: 'waiting' }} />
                ))}
              </ul>
              {groupIds[g.key] && done > 0 && (
                <Link to={`/groups/${groupIds[g.key]}`} className="btn ghost small">
                  Open results
                </Link>
              )}
            </section>
          ))}
          {finished && failed > 0 && (
            <button type="button" className="btn wide" onClick={() => void run()}>
              Try again
            </button>
          )}
        </>
      )}
    </div>
  )
}

function RejectedList({ list }: { list: Rejected[] }) {
  return (
    <div className="banner warn" role="note">
      <p>
        {list.length === 1 ? 'This video was left out:' : `These ${list.length} videos were left out:`}
      </p>
      <ul className="small">
        {list.map((r, i) => (
          <li key={i}>
            <strong>{r.name}</strong>: {r.why}
          </li>
        ))}
      </ul>
    </div>
  )
}

function clipMeta(c: Clip): string {
  const t = new Date(c.capturedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return c.duration != null ? `${t} · ${fmtLength(c.duration)}` : t
}

function Thumb({ url }: { url?: string }) {
  return <span className="clip-thumb">{url ? <img src={url} alt="" /> : null}</span>
}

function ClipRow({
  clip,
  thumb,
  groups,
  onChange,
  onMove,
  onRemove,
  onDragStart,
  onDragEnd,
}: {
  clip: Clip
  thumb?: string
  groups: { key: string; name: string }[]
  onChange: (p: Partial<Clip>) => void
  onMove: (to: string) => void
  onRemove: () => void
  onDragStart: (e: DragEvent) => void
  onDragEnd: () => void
}) {
  const id = useId()
  return (
    <li className="clip-row" draggable onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="clip-top">
        <Thumb url={thumb} />
        <div className="clip-info">
          <span className="clip-time">{clipMeta(clip)}</span>
          <div className="seg" role="radiogroup" aria-label="Attempt or send">
            {(['attempt', 'send'] as const).map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={clip.outcome === o}
                className={'chip' + (clip.outcome === o ? ' on' : '')}
                onClick={() => onChange({ outcome: o })}
              >
                {o === 'attempt' ? 'Attempt' : 'Send'}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="icon-btn clip-remove" aria-label="Remove this video" onClick={onRemove}>
          ✕
        </button>
      </div>
      <div className="clip-bottom">
        <label className="switch">
          <input type="checkbox" checked={clip.isMe} onChange={(e) => onChange({ isMe: e.target.checked })} />
          <span>This is me</span>
        </label>
        <label className="sr-only" htmlFor={`${id}-move`}>
          Route
        </label>
        <select id={`${id}-move`} className="clip-move" value={clip.group} onChange={(e) => onMove(e.target.value)}>
          {groups.map((g) => (
            <option key={g.key} value={g.key}>
              {g.name}
            </option>
          ))}
          <option value="new">New route</option>
        </select>
      </div>
      {!clip.isMe && <p className="muted small clip-note">Videos of other climbers stay private to you.</p>}
    </li>
  )
}

const STATE_TEXT = (st: ClipState): string =>
  st.s === 'waiting'
    ? 'Waiting'
    : st.s === 'uploading'
      ? `Uploading ${Math.round(st.p * 100)}%`
      : st.s === 'starting'
        ? 'Starting analysis'
        : st.s === 'started'
          ? 'Analyzing'
          : st.msg

function UploadRow({ clip, thumb, state }: { clip: Clip; thumb?: string; state: ClipState }) {
  const pct = state.s === 'uploading' ? state.p * 100 : state.s === 'starting' || state.s === 'started' ? 100 : 0
  return (
    <li className="clip-row upload-row">
      <div className="clip-top">
        <Thumb url={thumb} />
        <div className="clip-info">
          <span className="clip-time">
            {clipMeta(clip)} · {clip.outcome === 'send' ? 'Send' : 'Attempt'}
            {!clip.isMe && ' · not you'}
          </span>
          <div className="progress" aria-hidden>
            <div className="progress-bar" style={{ width: `${Math.round(pct)}%` }} />
          </div>
          <span className={'small ' + (state.s === 'failed' ? 'err' : 'muted')}>
            {state.s === 'failed' && '⚠ '}
            {STATE_TEXT(state)}
          </span>
        </div>
      </div>
    </li>
  )
}

function GroupDetails({
  group,
  name,
  index,
  count,
  clips,
  remembered,
  onChange,
  onBack,
  onNext,
}: {
  group: Group
  name: string
  index: number
  count: number
  clips: Clip[]
  remembered: boolean
  onChange: (p: Partial<Group>) => void
  onBack: () => void
  onNext: () => void
}) {
  const attempts = clips.filter((c) => c.outcome === 'attempt')
  const shownKey = group.targetClip ?? pickTargetClip(clips)
  const shown = clips.find((c) => c.key === shownKey) ?? clips[0]
  const holdDone = group.target !== null
  const wallDone = group.wall !== null
  const last = index + 1 === count
  return (
    <>
      <button type="button" className="link-btn" onClick={onBack}>
        ‹ Back
      </button>
      <h1>{name}</h1>
      {count > 1 && <p className="eyebrow">Route {index + 1} of {count}</p>}

      <h2 className="group-title">Wall angle</h2>
      <div className="card">
        <WallAngle value={group.wall} onChange={(v) => onChange({ wall: v })} remembered={remembered} hideLabel />
      </div>

      <h2 className="group-title">Hold where you fell</h2>
      {attempts.length === 0 ? (
        <p className="muted">All videos here are sends, so there is no fall to mark.</p>
      ) : (
        <div className="card stack-tight">
          {attempts.length > 1 && (
            <>
              <label className="small muted" htmlFor={`tclip-${group.key}`}>
                Video
              </label>
              <select
                id={`tclip-${group.key}`}
                value={shown.key}
                onChange={(e) => onChange({ targetClip: e.target.value, target: group.target === 'guess' ? 'guess' : null })}
              >
                {attempts.map((c, i) => (
                  <option key={c.key} value={c.key}>
                    Attempt {i + 1} · {clipMeta(c)}
                    {c.isMe ? '' : ' · not you'}
                  </option>
                ))}
              </select>
            </>
          )}
          <TargetPicker
            file={shown.file}
            value={group.target && group.target !== 'guess' ? group.target : null}
            onChange={(t) => onChange({ target: t, targetClip: shown.key })}
            scrub
          />
          {group.target && group.target !== 'guess' && <span className="ok small">✓ Hold selected · tap again to move it</span>}
          {group.target === 'guess' && <span className="muted small">AI will find the hold.</span>}
        </div>
      )}

      <div className="cta-pair">
        <button
          type="button"
          className="btn wide"
          disabled={!wallDone || (attempts.length > 0 && !holdDone)}
          onClick={onNext}
        >
          {last ? 'Upload all' : 'Next route'}
        </button>
        {(!wallDone || (attempts.length > 0 && !holdDone)) && (
          <GuessButton
            onClick={() => {
              onChange({ wall: group.wall ?? 'guess', target: group.target ?? (attempts.length ? 'guess' : null) })
            }}
          />
        )}
      </div>
    </>
  )
}
