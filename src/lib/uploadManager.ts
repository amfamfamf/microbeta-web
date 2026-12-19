/**
 * App-level upload manager, pure part (2026-12-01). The upload flow hands its routes over at the last step's Continue
 * and goes straight to Video analysis; uploading and starting the analysis then run off-page (UploadManager in
 * uploadRunner.ts), so they survive navigation inside the app. This file holds what the UI reads: one card per pending
 * route, the "Uploading N videos" count, and the routes kept in localStorage so a reload can say what was lost.
 *
 * No React, no network: node tests import it.
 */
import { stageShare, type Snapshot, type UploadState } from './uploadQueue.ts'

/** One route as handed over: its answers (v1.24 finalize body; v1.33 POST /groups) and its videos in order. */
export interface RouteJob {
  key: string
  /** The name the flow showed ("Blue V4"); the server's name replaces it once the route shows in Video analysis. */
  name: string
  colour: string | null
  grade: string | null
  wall: number | 'guess' | null
  clips: { key: string; outcome: 'send' | 'attempt'; size: number; /** v1.33: = its upload id, from POST /groups. */ jobId?: string }[]
  /** Handed over at (ms). */
  at: number
}

/** A handed-over route while it runs. `groupId` once POST /groups answered (its jobs exist from then on). */
export interface RouteRun extends RouteJob {
  status: 'running' | 'done' | 'error'
  error?: string
  groupId?: string
}

/** What a reload leaves: the files are gone, only the label survives. */
export interface LostRoute {
  key: string
  name: string
  count: number
  at: number
}

export type RouteCard =
  /** Videos still being sent: "Uploading 2 of 3…" and the share of bytes sent (0..1). `note`: a failed video's reason. */
  | { kind: 'uploading'; done: number; total: number; share: number; /** No byte is on the wire yet: converting or attaching. */ prep?: boolean; note?: string }
  /** Every file sent, waiting for the server to start the route: "Analyzing". */
  | { kind: 'analyzing'; note?: string }
  /** v1.33, server card: videos with no file and none in this tab (e.g. after a reload): "Add the video again". */
  | { kind: 'lost'; count: number }
  /** An upload stopped and the file is still in memory: "Upload interrupted · Retry". */
  | { kind: 'interrupted'; msg: string; canRetry: boolean }
  /** Attaching or starting failed (e.g. today's limit): the server's message, Retry. */
  | { kind: 'error'; msg: string }

const SENDING = new Set<UploadState['s']>(['queued', 'compressing', 'preparing', 'uploading', 'starting'])

/** The card for one route from its run state and the queue snapshot. */
export function routeCard(r: RouteRun, snap: Snapshot): RouteCard | null {
  if (r.status === 'done') return null
  const states = r.clips.map((c) => snap[c.key])
  const failed = states.find((s): s is Extract<UploadState, { s: 'failed' }> => s?.s === 'failed')
  if (failed) return { kind: 'interrupted', msg: failed.msg, canRetry: !failed.final }
  if (r.status === 'error') return { kind: 'error', msg: r.error ?? 'Something went wrong. Tap Retry.' }
  if (states.some((s) => s && SENDING.has(s.s) && s.s !== 'starting')) {
    const done = states.filter((s) => !s || s.s === 'uploaded' || s.s === 'starting').length
    return { kind: 'uploading', done, total: r.clips.length, share: bytesShare(r, snap), ...(states.some((s) => s?.s === 'uploading') ? {} : { prep: true }) }
  }
  return { kind: 'analyzing' }
}

/** Share of the route's bytes sent (by file size), 0..1. */
export function bytesShare(r: RouteJob, snap: Snapshot): number {
  let all = 0
  let sent = 0
  for (const c of r.clips) {
    const s = snap[c.key]
    all += c.size
    sent += !s ? c.size : c.size * stageShare(s)
  }
  return all ? sent / all : 0
}

/** "Uploading N videos · keep this tab open": handed-over videos not yet fully sent. */
export function sendingCount(routes: RouteRun[], snap: Snapshot): number {
  let n = 0
  for (const r of routes) {
    for (const c of r.clips) {
      const s = snap[c.key]
      if (s && SENDING.has(s.s) && s.s !== 'starting') n++
    }
  }
  return n
}

/** Leaving the page would drop work: a route is still running (sending, attaching or starting). */
export const isBusy = (routes: RouteRun[]) => routes.some((r) => r.status === 'running')

/**
 * v1.33 per-video state from its `jobs` row: uploading = status uploaded and no uploaded_at; analyzing = uploaded with
 * uploaded_at (waiting for the route's other files) or analyzing; ready; failed.
 */
export type VideoState = 'uploading' | 'analyzing' | 'ready' | 'failed'
export function videoState(j: { status: string; uploaded_at?: string | null }): VideoState {
  if (j.status === 'ready') return 'ready'
  if (j.status === 'failed') return 'failed'
  if (j.status === 'uploaded' && !j.uploaded_at) return 'uploading'
  return 'analyzing'
}

/**
 * A route is pending (card, not tile) while `submitted_at` is set and `finalized_at` is null. The jobs confirm it: once
 * the server queues the route no job is `uploaded` any more (a stale `finalized_at` must not keep the card).
 */
export function groupPending(g: { submitted_at?: string | null; finalized_at?: string | null }, jobs: { status: string }[]): boolean {
  return !!g.submitted_at && !g.finalized_at && jobs.some((j) => j.status === 'uploaded')
}

/** This tab's copy of one video (by job id), when it still has the file. */
export interface LocalVideo {
  state: UploadState | undefined
  size: number
}

/**
 * v1.33 card for a pending route from its jobs rows, plus what this tab still has. A video the server still waits
 * for and this tab cannot send (no file: a reload, or a final failure) makes the card "Add the video again"; a
 * retryable local failure "Upload interrupted · Retry"; else uploading or analyzing. A failed job's reason (e.g. "The
 * upload was interrupted. Upload the video again.") shows as a note.
 */
export function serverCard(jobs: { id: string; status: string; uploaded_at?: string | null; error: string | null }[], local: (id: string) => LocalVideo | undefined): RouteCard {
  const note = jobs.find((j) => videoState(j) === 'failed' && j.error)?.error ?? undefined
  let lost = 0
  let retry: string | null = null
  let sending = false
  let wire = false
  let done = 0
  let all = 0
  let sent = 0
  for (const j of jobs) {
    const l = local(j.id)
    const size = l?.size ?? 1
    all += size
    const st = l?.state
    if (videoState(j) !== 'uploading' || st?.s === 'uploaded' || st?.s === 'starting') {
      done++
      sent += size
    } else if (!st || (st.s === 'failed' && st.final)) lost++
    else if (st.s === 'failed') retry ??= st.msg
    else {
      sending = true
      if (st.s === 'uploading') wire = true
      sent += size * stageShare(st)
    }
  }
  if (lost) return { kind: 'lost', count: lost }
  if (retry) return { kind: 'interrupted', msg: retry, canRetry: true }
  const preparing = !wire
  if (sending) return { kind: 'uploading', done, total: jobs.length, share: all ? sent / all : 0, ...(preparing ? { prep: true } : {}), ...(note ? { note } : {}) }
  return { kind: 'analyzing', ...(note ? { note } : {}) }
}

/** Kept two days: after that the server has cleaned up the unattached uploads (24 h) anyway. */
export const LOST_MAX_AGE_MS = 2 * 24 * 3600 * 1000

/** localStorage key per user. */
export const storeKey = (userId: string) => `mb.pendingUploads.${userId}`

/**
 * What to keep across a reload: routes the server does not know yet (no POST /groups answer; label only, no files).
 * Once POST /groups answered, the server's rows show the route after a reload (v1.33).
 */
export function toStored(routes: RouteRun[], lost: LostRoute[]): string {
  const kept: LostRoute[] = [
    ...lost,
    ...routes.filter((r) => r.status !== 'done' && !r.groupId).map((r) => ({ key: r.key, name: r.name, count: r.clips.length, at: r.at })),
  ]
  return JSON.stringify(kept)
}

/** Read back after a reload: every entry is lost (its files are gone). Bad or old entries are dropped. */
export function fromStored(raw: string | null, now: number): LostRoute[] {
  if (!raw) return []
  try {
    const list = JSON.parse(raw) as unknown
    if (!Array.isArray(list)) return []
    return list.filter(
      (x): x is LostRoute =>
        !!x &&
        typeof x.key === 'string' &&
        typeof x.name === 'string' &&
        typeof x.count === 'number' &&
        typeof x.at === 'number' &&
        now - x.at < LOST_MAX_AGE_MS,
    )
  } catch {
    return []
  }
}
