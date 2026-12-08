/**
 * Upload while you organize (v1.23 draft): each picked video starts uploading as soon as the picker closes.
 * One item per video: POST /uploads (gets an upload id and a storage path), then a resumable (tus) upload of the file.
 * Removing a video cancels its upload and deletes the server upload (best effort). Group creation later attaches the
 * uploaded videos to their routes by upload id.
 *
 * Pure logic: the API calls are injected, so this runs in node tests and the page subscribes to snapshots.
 */

/** v1.26: the server already has this file (an earlier job or a live upload). */
export interface DuplicateOf {
  job_id: string | null
  upload_id: string | null
  created_at: string
  group_name: string | null
}

export type UploadState =
  | { s: 'queued' }
  /** Waiting for the user: "Upload anyway" (allowDuplicate) or Remove. Nothing was created or sent. */
  | { s: 'duplicate'; of: DuplicateOf }
  /** v1.26.1: shrinking the video on the device (one at a time); no bytes sent yet. p 0..1 = share converted. */
  | { s: 'compressing'; p: number }
  /** Fingerprint + POST /uploads: no bytes sent yet (not "Uploading 0%"). */
  | { s: 'preparing' }
  /** tus sending; p 0..0.99 (it reaches 1 only when the server has the whole file). */
  | { s: 'uploading'; p: number }
  /** Every byte sent; POST /uploads/{id}/ready (starts pose) in flight. */
  | { s: 'starting' }
  | { s: 'uploaded' }
  /** `final`: Retry cannot help (too large, cannot shrink, today's limit), so the page shows no Retry. */
  | { s: 'failed'; msg: string; final?: boolean }

/** Throw this from a dep to fail the video with no Retry. */
export class FinalUploadError extends Error {
  readonly final = true
}
const isFinal = (e: unknown) => (e as { final?: unknown } | null)?.final === true

export interface UploadMeta {
  ext: string
  size_bytes: number
  duration_s: number
  captured_at: string
}

export interface UploadDeps<F> {
  /**
   * v1.26.1, before POST /uploads: shrink the video (one at a time). Resolves with the file to send and its size
   * (`ext` when it changed, e.g. a MOV re-encoded to MP4). Throw FinalUploadError when it cannot be uploaded. The
   * returned abort stops it. Without it, the original is sent.
   */
  prepare?: (file: F, onProgress?: (p: number) => void) => { promise: Promise<{ file: F; size: number; ext?: string }>; abort: () => void }
  /**
   * POST /uploads: register one video. v1.26: may answer `duplicate_of` instead (nothing created); called again with
   * `allowDuplicate` once the user chooses "Upload anyway". `file` is the original (the fingerprint is on it); `meta`
   * has the size and ext of the file that will be sent.
   */
  create: (
    meta: UploadMeta,
    opts: { file: F; allowDuplicate: boolean },
  ) => Promise<{ upload_id: string; upload_path: string } | { duplicate_of: DuplicateOf }>
  /** Send the file to the storage path. `onProgress` gets 0..1. The returned abort stops it (the promise then rejects). */
  send: (file: F, path: string, onProgress: (p: number) => void) => { promise: Promise<void>; abort: () => void }
  /** DELETE /uploads/{id}. Best effort: errors are ignored. */
  remove: (uploadId: string) => Promise<void>
  /**
   * v1.24, after the file is sent: POST /uploads/{id}/ready (starts pose). Throw to fail the video with that message
   * (e.g. today's limit); Retry then calls it again without sending the file again.
   */
  ready?: (uploadId: string) => Promise<void>
  /** Videos uploading at the same time. */
  concurrency?: number
}

interface Item<F> {
  key: string
  file: F
  meta: UploadMeta
  state: UploadState
  uploadId?: string
  path?: string
  abort?: () => void
  /** v1.26.1: what `prepare` gave (kept across Retry, so a video is shrunk once). */
  prepared?: { file: F; size: number; ext?: string }
  /** The file reached storage (tus finished); a retry only calls `ready` again. */
  sent?: boolean
  /** v1.26: the user chose "Upload anyway". */
  allowDuplicate?: boolean
  /** Bumped on remove/retry, so a late callback from an old run is ignored. */
  run: number
}

export type Snapshot = Readonly<Record<string, UploadState>>

/** Holding one of the `concurrency` slots: preparing, sending, or starting pose. */
const inFlight = (st: UploadState) => st.s === 'preparing' || st.s === 'uploading' || st.s === 'starting'

const FAIL_CREATE = 'Could not start the upload. Check your connection, then tap Retry.'
const FAIL_SEND = 'The upload stopped. Tap Retry: it continues where it left off.'

export class UploadQueue<F> {
  private items = new Map<string, Item<F>>()
  private snap: Snapshot = {}
  private listeners = new Set<() => void>()
  private waiters = new Set<() => void>()
  private readonly deps: UploadDeps<F>
  private readonly limit: number

  constructor(deps: UploadDeps<F>) {
    this.deps = deps
    this.limit = Math.max(1, deps.concurrency ?? 2)
  }

  /** For useSyncExternalStore: the same object until something changes. */
  getSnapshot = (): Snapshot => this.snap
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  add(key: string, file: F, meta: UploadMeta): void {
    if (this.items.has(key)) return
    this.items.set(key, { key, file, meta, state: { s: 'queued' }, run: 0 })
    this.changed()
    this.pump()
  }

  /** Cancel the upload and delete the server upload (if it was made). */
  remove(key: string): void {
    const it = this.items.get(key)
    if (!it) return
    it.run++
    it.abort?.()
    this.items.delete(key)
    if (it.uploadId) void this.deps.remove(it.uploadId).catch(() => {})
    this.changed()
    this.pump()
  }

  /** Start a failed upload again. A server upload that exists is reused (tus resumes). */
  retry(key: string): void {
    const it = this.items.get(key)
    // A final failure (too large, cannot shrink, today's limit) would fail the same way again.
    if (!it || it.state.s !== 'failed' || it.state.final) return
    it.run++
    it.state = { s: 'queued' }
    this.changed()
    this.pump()
  }

  /** v1.26 "Upload anyway": send the same request with allow_duplicate. */
  allowDuplicate(key: string): void {
    const it = this.items.get(key)
    if (!it || it.state.s !== 'duplicate') return
    it.run++
    it.allowDuplicate = true
    it.state = { s: 'queued' }
    this.changed()
    this.pump()
  }

  uploadId(key: string): string | undefined {
    const it = this.items.get(key)
    return it?.state.s === 'uploaded' ? it.uploadId : undefined
  }

  /** The server upload id once POST /uploads answered, in any later state (v1.33: POST /groups takes it mid-upload). */
  serverId(key: string): string | undefined {
    return this.items.get(key)?.uploadId
  }

  /** Resolves when every listed video has a server upload id, or failed, or waits on a duplicate (removed: skipped). */
  registered(keys: string[]): Promise<void> {
    return this.until(() =>
      keys.every((k) => {
        const it = this.items.get(k)
        return !it || !!it.uploadId || it.state.s === 'failed' || it.state.s === 'duplicate'
      }),
    )
  }

  private until(done: () => boolean): Promise<void> {
    if (done()) return Promise.resolve()
    return new Promise((resolve) => {
      const check = () => {
        if (done()) {
          this.waiters.delete(check)
          resolve()
        }
      }
      this.waiters.add(check)
    })
  }

  /** Resolves when every listed video is uploaded or failed (removed ones are skipped). */
  settled(keys: string[]): Promise<void> {
    const done = () =>
      keys.every((k) => {
        const s = this.items.get(k)?.state.s
        return s === undefined || s === 'uploaded' || s === 'failed' || s === 'duplicate'
      })
    if (done()) return Promise.resolve()
    return new Promise((resolve) => {
      const check = () => {
        if (done()) {
          this.waiters.delete(check)
          resolve()
        }
      }
      this.waiters.add(check)
    })
  }

  /** Leaving the page: stop every upload and delete the server uploads not yet attached (`keep` = attached keys). */
  cancelAll(keep: ReadonlySet<string> = new Set()): void {
    for (const key of [...this.items.keys()]) if (!keep.has(key)) this.remove(key)
  }

  /** Videos still waiting or uploading. */
  get busy(): number {
    let n = 0
    for (const it of this.items.values()) if (it.state.s === 'queued' || it.state.s === 'compressing' || inFlight(it.state)) n++
    return n
  }

  private set(it: Item<F>, run: number, state: UploadState) {
    if (it.run !== run || this.items.get(it.key) !== it) return
    it.state = state
    this.changed()
  }

  private changed() {
    const next: Record<string, UploadState> = {}
    for (const it of this.items.values()) next[it.key] = it.state
    this.snap = next
    for (const fn of this.listeners) fn()
    for (const fn of [...this.waiters]) fn()
  }

  /** v1.26.1: needs `prepare` before it can upload. */
  private needsPrep(it: Item<F>) {
    return !!this.deps.prepare && !it.prepared
  }

  private pump() {
    // One video shrinks at a time (it is heavy on a phone), next to the uploads (their own `limit`).
    let compressing = false
    for (const it of this.items.values()) if (it.state.s === 'compressing') compressing = true
    if (!compressing) {
      for (const it of this.items.values()) {
        if (it.state.s === 'queued' && this.needsPrep(it)) {
          void this.prep(it)
          break
        }
      }
    }
    let active = 0
    for (const it of this.items.values()) if (inFlight(it.state)) active++
    for (const it of this.items.values()) {
      if (active >= this.limit) break
      if (it.state.s !== 'queued' || this.needsPrep(it)) continue
      active++
      void this.start(it)
    }
  }

  private async prep(it: Item<F>) {
    const run = it.run
    this.set(it, run, { s: 'compressing', p: 0 })
    const job = this.deps.prepare!(it.file, (p) => {
      if (it.run === run && it.state.s === 'compressing') this.set(it, run, { s: 'compressing', p: Math.max(0, Math.min(1, p)) })
    })
    it.abort = job.abort
    try {
      const out = await job.promise
      if (it.run !== run) return
      it.prepared = out
      it.abort = undefined
      this.set(it, run, { s: 'queued' })
    } catch (e) {
      if (it.run !== run) return
      it.abort = undefined
      this.set(it, run, { s: 'failed', msg: (e as Error)?.message || FAIL_CREATE, ...(isFinal(e) ? { final: true } : {}) })
    } finally {
      this.pump()
    }
  }

  private async start(it: Item<F>) {
    const run = it.run
    this.set(it, run, { s: 'preparing' })
    const p = it.prepared
    try {
      if (!it.uploadId) {
        const meta = p ? { ...it.meta, size_bytes: p.size, ...(p.ext ? { ext: p.ext } : {}) } : it.meta
        const made = await this.deps.create(meta, { file: it.file, allowDuplicate: !!it.allowDuplicate })
        if ('duplicate_of' in made) {
          // Nothing was created: wait for the user (Upload anyway or Remove).
          this.set(it, run, { s: 'duplicate', of: made.duplicate_of })
          this.pump()
          return
        }
        if (it.run !== run || this.items.get(it.key) !== it) {
          // Removed while POST /uploads was in flight: delete the upload it made.
          void this.deps.remove(made.upload_id).catch(() => {})
          return
        }
        it.uploadId = made.upload_id
        it.path = made.upload_path
      }
    } catch (e) {
      this.set(it, run, { s: 'failed', msg: (e as Error)?.message || FAIL_CREATE, ...(isFinal(e) ? { final: true } : {}) })
      this.pump()
      return
    }
    if (it.run !== run) return
    if (!it.sent) {
      this.set(it, run, { s: 'uploading', p: 0 })
      // The browser counts bytes handed to the network, so it can say 100% before the server has them: hold at 99%.
      const up = this.deps.send(p ? p.file : it.file, it.path!, (f) => this.set(it, run, { s: 'uploading', p: Math.min(0.99, f) }))
      it.abort = up.abort
      try {
        await up.promise
        if (it.run === run) it.sent = true
      } catch (e) {
        // Storage refused the size (413): Retry cannot help. Anything else: Retry resumes.
        this.set(it, run, isFinal(e) ? { s: 'failed', msg: (e as Error).message, final: true } : { s: 'failed', msg: FAIL_SEND })
        if (it.run === run) it.abort = undefined
        this.pump()
        return
      }
      if (it.run === run) it.abort = undefined
    }
    if (it.run !== run) return
    this.set(it, run, { s: 'starting' })
    try {
      if (this.deps.ready) await this.deps.ready(it.uploadId!)
      this.set(it, run, { s: 'uploaded' })
    } catch (e) {
      this.set(it, run, { s: 'failed', msg: (e as Error)?.message || FAIL_SEND, ...(isFinal(e) ? { final: true } : {}) })
    } finally {
      this.pump()
    }
  }
}

/** One video's progress 0..1: converting fills the first half, sending the second half. */
export function stageShare(st: UploadState): number {
  if (st.s === 'compressing') return 0.5 * st.p
  if (st.s === 'preparing') return 0.5
  if (st.s === 'uploading') return 0.5 + 0.5 * st.p
  return st.s === 'uploaded' || st.s === 'starting' ? 1 : 0
}

/** Share of the listed videos' bytes that is uploaded, 0..1 (for the "attaching" progress). */
export function uploadedShare(snap: Snapshot, keys: string[], size: (key: string) => number): number {
  let total = 0
  let sent = 0
  for (const k of keys) {
    const st = snap[k]
    if (!st) continue
    const b = size(k)
    total += b
    if (st.s === 'uploaded') sent += b
    else if (st.s === 'starting') sent += b
    else if (st.s === 'uploading') sent += b * st.p
  }
  return total ? sent / total : 1
}
