/**
 * App-level upload manager (2026-12-01): one per signed-in user, mounted above the router (UploadsProvider), so
 * uploads and the start of the analysis survive navigation inside the app. The upload flow adds each picked video
 * to `queue` at once (uploads start while the user organizes); the last step's Continue hands the routes over with
 * `start()` and goes to Video analysis, which shows a card per route until it is started.
 *
 * Start sequence per route (contract v1.33): once every video has a server upload id (the files may still be sending),
 * one POST /groups with the ids and the route answers (network errors and 5xx are retried; a 4xx makes nothing). The
 * server starts the route when the last /ready arrives, so the manager only finishes sending the files. No finalize.
 * From then on Video analysis reads the route's state from its `jobs` and `climb_groups` rows (it survives a reload).
 */
import { logEvent } from './analytics'
import { createGroup, createUpload, deleteUpload, GroupApiError, uploadReady, type GroupRoute } from './api'
import { compressVideo } from './compress'
import { noEncoder } from './compressPlan'
import { fingerprint } from './fingerprint'
import { requireSupabase } from './supabase'
import { uploadThumb } from './thumbs'
import { UploadAborted, uploadResumable } from './upload'
import { FinalUploadError, UploadQueue, type Snapshot } from './uploadQueue'
import { fromStored, isBusy, storeKey, toStored, type LocalVideo, type LostRoute, type RouteJob, type RouteRun } from './uploadManager'

/** The signed-in user's access token, read fresh for each call (it refreshes in the background). */
export async function accessToken(): Promise<string> {
  const { data } = await requireSupabase().auth.getSession()
  const t = data.session?.access_token
  if (!t) throw new Error('Your sign-in expired. Sign out, sign in again, then tap “Retry”.')
  return t
}

/** v1.23: two videos upload at a time, so the first ones finish early on a phone connection. */
function makeQueue() {
  return new UploadQueue<File>({
    concurrency: 2,
    // v1.26.1: storage takes at most 50 MB, so shrink on the device first (720p, 30 fps, H.264, audio kept), in a
    // worker. Small 720p files and browsers without an encoder send the original (if it is 50 MB or less).
    prepare: (file, onProgress) => {
      const job = compressVideo(file, onProgress)
      return {
        abort: job.abort,
        promise: job.promise.then(
          (r) => {
            if (!r.ok) throw new FinalUploadError(r.msg)
            if (!r.blob) return { file, size: file.size }
            const name = file.name.replace(/\.[^.]*$/, '') + '.mp4'
            const out = new File([r.blob], name, { type: 'video/mp4', lastModified: file.lastModified })
            return { file: out, size: out.size, ext: 'mp4' }
          },
          (e) => {
            if ((e as Error)?.message === 'aborted') throw e
            // The worker crashed (e.g. out of memory): treat it as no encoder.
            const p = noEncoder(file.size)
            if (p.do === 'fail') throw new FinalUploadError(p.msg)
            return { file, size: file.size }
          },
        ),
      }
    },
    // v1.26: the fingerprint (first + last 2 MB) lets the server spot a video already uploaded.
    create: async (meta, { file, allowDuplicate }) =>
      createUpload({ ...meta, fp: await fingerprint(file), ...(allowDuplicate ? { allow_duplicate: true } : {}) }, await accessToken()),
    send: (file, path, onProgress) => {
      let inner: { abort: () => void } | null = null
      let stopped = false
      const t0 = performance.now()
      const mb = Math.round(file.size / 1e5) / 10
      logEvent('upload_start', { mb })
      const promise = accessToken()
        .then((t) => {
          if (stopped) throw new UploadAborted()
          const up = uploadResumable({ file, bucket: 'videos', objectName: path, accessToken: t, onProgress })
          inner = up
          return up.promise
        })
        .then((r) => {
          logEvent('upload_finish', { mb, seconds: Math.round((performance.now() - t0) / 1000) })
          return r
        })
      return {
        promise,
        abort: () => {
          stopped = true
          inner?.abort()
        },
      }
    },
    remove: async (id) => deleteUpload(id, await accessToken()),
    // v1.24: start pose now. Today's limit fails the video (it counts here); storage not caught up yet: try again
    // (3 times, 2 s apart); anything else is ignored, because finalize runs pose anyway.
    ready: async (id) => {
      for (let i = 0; ; i++) {
        try {
          await uploadReady(id, await accessToken())
          return
        } catch (e) {
          if (e instanceof GroupApiError && e.code === 'daily_limit')
            throw new FinalUploadError('You reached today’s limit of 100 videos. Remove this video, or add it tomorrow.', { cause: e })
          if (e instanceof GroupApiError && e.code === 'not_uploaded' && i < 3) {
            await new Promise((r) => setTimeout(r, 2000))
            continue
          }
          return
        }
      }
    },
  })
}

export interface ManagerState {
  routes: RouteRun[]
  /** Routes from before a reload: their files are gone. */
  lost: LostRoute[]
}

export class UploadManager {
  readonly queue = makeQueue()
  private state: ManagerState
  private listeners = new Set<() => void>()
  /** The picked files by clip key (thumbnails after POST /groups). */
  private files = new Map<string, File>()
  readonly userId: string
  private readonly onUnload = (e: BeforeUnloadEvent) => {
    if (isBusy(this.state.routes) || this.queue.busy > 0) e.preventDefault()
  }

  constructor(userId: string) {
    this.userId = userId
    this.state = { routes: [], lost: fromStored(this.read(), Date.now()) }
    window.addEventListener('beforeunload', this.onUnload)
  }

  getState = (): ManagerState => this.state
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  get snapshot(): Snapshot {
    return this.queue.getSnapshot()
  }

  /** The flow picked a video: keep its file for the thumbnail, start uploading it. */
  addFile(key: string, file: File, meta: Parameters<UploadQueue<File>['add']>[2]): void {
    this.files.set(key, file)
    this.queue.add(key, file, meta)
  }

  /** The flow was left without handing these over: stop them and delete their server uploads. */
  discard(keys: string[]): void {
    const handed = new Set(this.state.routes.flatMap((r) => r.clips.map((c) => c.key)))
    for (const k of keys) {
      if (handed.has(k)) continue
      this.queue.remove(k)
      this.files.delete(k)
    }
  }

  /** Continue on the last step: take the routes over and start each one. */
  start(jobs: Omit<RouteJob, 'at'>[]): void {
    const at = Date.now()
    // Keys made unique per hand-off (the flow's route keys restart after a reload; stored ones must not clash).
    const runs = jobs.map((j) => ({ ...j, key: `${j.key}@${at}`, at, status: 'running' as const }))
    this.set({ ...this.state, routes: [...this.state.routes, ...runs] })
    for (const r of runs) void this.run(r.key)
  }

  /** Retry a route: failed uploads go again; before the server has the route, POST /groups again too. */
  retry(routeKey: string): void {
    const r = this.route(routeKey)
    if (!r) return
    for (const c of r.clips) this.queue.retry(c.key)
    if (r.status === 'error') {
      this.patch(routeKey, { status: 'running', error: undefined })
      void this.run(routeKey)
    }
  }

  /** Retry from a server card (v1.33): the route's failed uploads go again (tus resumes; same job ids). */
  retryGroup(groupId: string): void {
    const r = this.state.routes.find((x) => x.groupId === groupId)
    if (r) for (const c of r.clips) this.queue.retry(c.key)
  }

  /** This tab's copy of a video by job id (= upload id), while it has the file. */
  local = (jobId: string): LocalVideo | undefined => {
    for (const r of this.state.routes) {
      const c = r.clips.find((x) => x.jobId === jobId)
      if (c) return { state: this.queue.getSnapshot()[c.key], size: c.size }
    }
    return undefined
  }

  /** Remove a lost route's card (its files are gone). */
  dismissLost(key: string): void {
    this.set({ ...this.state, lost: this.state.lost.filter((l) => l.key !== key) })
  }

  /** Sign-out: stop everything. */
  dispose(): void {
    window.removeEventListener('beforeunload', this.onUnload)
    this.queue.cancelAll()
    this.listeners.clear()
  }

  private route(key: string) {
    return this.state.routes.find((r) => r.key === key)
  }

  /**
   * As soon as every video has a server upload id (POST /uploads answered; the file may still be sending), one POST
   * /groups with the ids and the route answers. Then finish sending the files; the server starts the route on the last
   * /ready. Once POST /groups answered, Video analysis shows the route from the server rows, so the route is "done" here
   * when its files are settled (a failed one is retried from the card with retryGroup).
   */
  private async run(key: string): Promise<void> {
    const r = this.route(key)
    if (!r) return
    const keys = r.clips.map((c) => c.key)
    try {
      if (!r.groupId) {
        await this.queue.registered(keys)
        const noId = keys.filter((k) => !this.queue.serverId(k))
        if (noId.length) {
          // Failed before POST /uploads answered: the card shows "Upload interrupted · Retry" from that video.
          this.patch(key, { status: 'error', error: noId.length === 1 ? 'One video did not upload.' : `${noId.length} videos did not upload.` })
          return
        }
        await this.create(key)
      }
      await this.queue.settled(keys)
      this.patch(key, { status: 'done' })
    } catch (e) {
      this.patch(key, { status: 'error', error: (e as Error).message })
    }
  }

  /** POST /groups with `route` (v1.33). Network errors and 5xx: 3 more tries (2, 5, 15 s); a 4xx makes nothing. */
  private async create(key: string): Promise<void> {
    const r = this.route(key)!
    const route: GroupRoute = { utc_offset_min: -new Date().getTimezoneOffset() }
    if (r.colour) route.hold_color = r.colour
    if (r.grade) route.grade = r.grade
    if (typeof r.wall === 'number') route.wall_angle_deg = r.wall
    const videos = r.clips.map((c) => ({ upload_id: this.queue.serverId(c.key)!, outcome: c.outcome }))
    for (let tries = 0; ; tries++) {
      try {
        const res = await createGroup(null, videos, await accessToken(), route) // the server names the route
        this.patch(key, {
          groupId: res.group_id,
          clips: r.clips.map((c, i) => ({ ...c, jobId: res.videos[i]?.job_id ?? videos[i].upload_id })),
        })
        res.videos.forEach((v, i) => {
          const f = this.files.get(r.clips[i].key)
          if (f) void uploadThumb({ id: v.job_id, user_id: this.userId }, f)
        })
        return
      } catch (e) {
        const status = e instanceof GroupApiError ? e.status : 0
        if ((status !== 0 && status < 500) || tries >= 3) throw e
        await new Promise((res) => setTimeout(res, [2000, 5000, 15000][tries]))
      }
    }
  }

  private patch(key: string, p: Partial<RouteRun>) {
    this.set({ ...this.state, routes: this.state.routes.map((r) => (r.key === key ? { ...r, ...p } : r)) })
    if (p.status === 'done') {
      const r = this.route(key)
      if (r) for (const c of r.clips) this.files.delete(c.key)
    }
  }

  private set(s: ManagerState) {
    this.state = s
    try {
      localStorage.setItem(storeKey(this.userId), toStored(s.routes, s.lost))
    } catch {
      // Private mode or blocked storage: a reload then forgets the routes (nothing else breaks).
    }
    for (const fn of this.listeners) fn()
  }

  private read(): string | null {
    try {
      return localStorage.getItem(storeKey(this.userId))
    } catch {
      return null
    }
  }
}

let current: UploadManager | null = null

/** The manager for this user: made once and kept (render-safe: the same instance on every call). */
export function managerFor(userId: string): UploadManager {
  if (current?.userId !== userId) {
    current?.dispose()
    current = new UploadManager(userId)
  }
  return current
}

/** Signed out: stop the uploads and forget the manager. */
export function releaseManager(): void {
  current?.dispose()
  current = null
}
