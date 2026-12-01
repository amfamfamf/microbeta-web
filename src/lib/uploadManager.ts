/**
 * App-level upload manager, pure part (2026-12-01). The upload flow hands its routes over at the last step's Continue
 * and goes straight to My climbs; uploading and starting the analysis then run off-page (UploadManager in
 * uploadRunner.ts), so they survive navigation inside the app. This file holds what the UI reads: one card per pending
 * route, the "Uploading N videos" count, and the routes kept in localStorage so a reload can say what was lost.
 *
 * No React, no network: node tests import it.
 */
import type { Snapshot, UploadState } from './uploadQueue.ts'

/** One route as handed over: its answers (v1.24 finalize body; v1.33 POST /groups) and its videos in order. */
export interface RouteJob {
  key: string
  /** The name the flow showed ("Blue V4"); the server's name replaces it once the route shows in My climbs. */
  name: string
  colour: string | null
  grade: string | null
  wall: number | 'guess' | null
  clips: { key: string; outcome: 'send' | 'attempt'; size: number }[]
  /** Handed over at (ms). */
  at: number
}

/** A handed-over route while it runs. `groupId` once POST /groups answered (its jobs exist from then on). */
export interface RouteRun extends RouteJob {
  status: 'running' | 'done' | 'error'
  error?: string
  groupId?: string
  /** v1.33: POST /groups took the answers (`submitted_at`); the server starts the route, no finalize. */
  submitted?: boolean
}

/** What a reload leaves: the files are gone, only the label survives. */
export interface LostRoute {
  key: string
  name: string
  count: number
  at: number
}

export type RouteCard =
  /** Videos still being sent: "Uploading 2 of 3…" and the share of bytes sent (0..1). */
  | { kind: 'uploading'; done: number; total: number; share: number }
  /** Every byte sent, the route being attached and started: "Analyzing". */
  | { kind: 'analyzing' }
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
    return { kind: 'uploading', done, total: r.clips.length, share: bytesShare(r, snap) }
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
    sent += !s || s.s === 'uploaded' || s.s === 'starting' ? c.size : s.s === 'uploading' ? c.size * s.p : 0
  }
  return all ? sent / all : 0
}

/** "Uploading N videos · keep this tab open": videos of running routes not yet fully sent. */
export function sendingCount(routes: RouteRun[], snap: Snapshot): number {
  let n = 0
  for (const r of routes) {
    if (r.status !== 'running') continue
    for (const c of r.clips) {
      const s = snap[c.key]
      if (s && SENDING.has(s.s) && s.s !== 'starting') n++
    }
  }
  return n
}

/** Leaving the page would drop work: a route is still running (sending, attaching or starting). */
export const isBusy = (routes: RouteRun[]) => routes.some((r) => r.status === 'running')

/** Group ids whose route is not finished here yet: My climbs shows the card, not the tile, for these. */
export const pendingGroupIds = (routes: RouteRun[]) =>
  new Set(routes.filter((r) => r.status !== 'done' && r.groupId).map((r) => r.groupId!))

/** Kept two days: after that the server has cleaned up the unattached uploads (24 h) anyway. */
export const LOST_MAX_AGE_MS = 2 * 24 * 3600 * 1000

/** localStorage key per user. */
export const storeKey = (userId: string) => `mb.pendingUploads.${userId}`

/** What to keep across a reload: every route not done (label only, no files). */
export function toStored(routes: RouteRun[], lost: LostRoute[]): string {
  const kept: LostRoute[] = [
    ...lost,
    ...routes.filter((r) => r.status !== 'done').map((r) => ({ key: r.key, name: r.name, count: r.clips.length, at: r.at })),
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
