import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBox } from '../components/Layout'
import {
  closestCenter,
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { keysOf, moveTo, stepTarget } from '../lib/reorder'
import { VideoOverlay, type ViewerItem } from '../components/VideoViewer'
import { ColorSelect } from '../components/ColorSelect'
import { createGroup, createUpload, deleteUpload, finalizeGroup, GroupApiError, uploadReady } from '../lib/api'
import { useAuth } from '../lib/auth'
import { MAX_BYTES, MAX_SECONDS } from '../lib/env'
import {
  clipLabel,
  fileKey,
  fitToLimit,
  GRADES,
  keepWall,
  missingField,
  missingHint,
  wallOptions,
  type RouteField,
  type WallAnswer,
  MAX_AT_ONCE,
  newFiles,
  poseShare,
  routeList,
  routeNames,
  suggestGroups,
  type HoldColour,
  type Outcome,
} from '../lib/groups'
import { isIPhoneSafari, playNativeIOS } from '../lib/nativeVideo'
import { requireSupabase } from '../lib/supabase'
import { makeThumb, uploadThumb } from '../lib/thumbs'
import { extensionFor, readDuration, UploadAborted, uploadResumable } from '../lib/upload'
import { fingerprint } from '../lib/fingerprint'
import { compressVideo } from '../lib/compress'
import { noEncoder } from '../lib/compressPlan'
import { progressPct } from '../lib/status'
import type { ReactNode } from 'react'
import { FinalUploadError, UploadQueue, uploadedShare, type DuplicateOf, type UploadState } from '../lib/uploadQueue'

interface Clip {
  key: string
  file: File
  duration: number | null
  capturedAt: number
  outcome: Outcome
  group: string
}

interface Group {
  key: string
  wall: WallAnswer
  /** v1.24 route card: hold colour (required before Continue) and V grade (optional). */
  colour: HoldColour | null
  grade: string | null
}

/** Upload step row: the file upload (from the queue), then "started" once its route is finalized. */
/** `started` = Analyzing; `ap` = v1.25 analysis percent (uploads/jobs `progress`), null until the server reports it. */
type ClipState =
  | UploadState
  | { s: 'started'; ap?: number | null }
  /** Pose done on the upload (uploads.status ready), route not finalized: shown as "Analyzing 60%", held. */
  | { s: 'pose_ready' }
  | { s: 'analyzed' }
  | { s: 'analysis_failed'; msg: string }

/** v1.24 server status of one video: the `uploads` row before its route is attached, then the `jobs` row (same id). */
interface ServerState {
  from: 'upload' | 'job'
  status: string
  error: string | null
  /** v1.25: analysis progress 0–100. */
  progress: number | null
}

/** The signed-in user's access token, read fresh for each call (it refreshes in the background). */
async function accessToken(): Promise<string> {
  const { data } = await requireSupabase().auth.getSession()
  const t = data.session?.access_token
  if (!t) throw new Error('Your sign-in expired. Sign out, sign in again, then tap “Try again”.')
  return t
}

/** v1.23: one queue per page. Two videos upload at a time, so the first ones finish early on a phone connection. */
function makeQueue() {
  return new UploadQueue<File>({
    concurrency: 2,
    // v1.26.1: storage takes at most 50 MB, so shrink on the device first (720p, 30 fps, H.264, no audio), in a
    // worker. Small 720p files and browsers without an encoder send the original (if it is 50 MB or less).
    prepare: (file) => {
      const job = compressVideo(file)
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
      const promise = accessToken().then((t) => {
        if (stopped) throw new UploadAborted()
        const up = uploadResumable({ file, bucket: 'videos', objectName: path, accessToken: t, onProgress })
        inner = up
        return up.promise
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

interface Rejected {
  name: string
  why: string
}

const VIDEO_RE = /\.(mp4|mov|m4v|webm|mkv|3gp)$/i
/** v1.20: file types POST /groups accepts. */
const GROUP_EXTS = ['mp4', 'mov', 'webm', 'm4v', '3gp']
/** A route can hold the whole upload (MAX_AT_ONCE, 20). */
const MAX_PER_GROUP = MAX_AT_ONCE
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
      rejected.push({ name: f.name, why: `${Math.round(f.size / 1e6)} MB is too large to process. Trim it to the climb.` })
      continue
    }
    if (!GROUP_EXTS.includes(extensionFor(f))) {
      rejected.push({ name: f.name, why: 'use MP4 or MOV' })
      continue
    }
    const duration = await readDuration(f).catch(() => null)
    // A group upload needs the length (POST /groups checks it); a single upload does not.
    if (duration == null) {
      rejected.push({ name: f.name, why: 'this browser cannot read its length; add it from your phone, or try Safari or Chrome' })
      continue
    }
    if (duration > MAX_SECONDS + 0.5) {
      rejected.push({ name: f.name, why: `${Math.round(duration)} s long, the limit is 3 minutes` })
      continue
    }
    clips.push({ key: newKey('c'), file: f, duration, capturedAt: f.lastModified || Date.now(), outcome: 'attempt' })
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
    // Mid-clip (45 %): the first frame is often the climber walking up or the floor.
    makeThumb(next.file, 0.45)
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
 * Upload many videos at once, organized into climb groups (one group = one route). Steps: 1 pick, 2 organize (route,
 * send or attempt, the optional hold tap), 3 route details (per route its hold color, grade and wall angle), 4 upload.
 * Uploads run across every step; Back from route details keeps everything.
 */
export function GroupUpload() {
  const { session } = useAuth()
  const location = useLocation()
  const nav = useNavigate()
  const inputId = useId()
  const [clips, setClips] = useState<Clip[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [rejected, setRejected] = useState<Rejected[]>([])
  const [reading, setReading] = useState(false)
  const [step, setStep] = useState<'pick' | 'organize' | 'details' | 'upload'>('pick')
  // Uploads run from the moment a video is picked (v1.23); `up` is the queue's per-video state.
  const [queue] = useState(makeQueue)
  const up = useSyncExternalStore(queue.subscribe, queue.getSnapshot)
  // Videos whose route is finalized (queued for analysis).
  const [started, setStarted] = useState<Record<string, true>>({})
  // v1.24 server status per video id (upload id = job id), polled every 4 s until Analyzed or Failed.
  const [server, setServer] = useState<Record<string, ServerState>>({})
  // Routes waiting for their last uploads before they are attached: the share uploaded so far.
  const [attaching, setAttaching] = useState(false)
  const [groupIds, setGroupIds] = useState<Record<string, string>>({})
  // v1.24: the server-made name from the finalize reply ("Blue V4 · 2"), shown at once in place of the preview.
  const [serverNames, setServerNames] = useState<Record<string, string>>({})
  const [groupErr, setGroupErr] = useState<Record<string, string>>({})
  const [running, setRunning] = useState(false)
  // Drag to reorder (Organize): the row being dragged (pointer or touch), or picked up with the keyboard; the route it
  // started in stays shown (empty) until the drop, so routes do not renumber mid-drag; `before` restores on cancel.
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [overNew, setOverNew] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const dragFrom = useRef<{ group: string; before: Clip[] } | null>(null)
  const [announce, setAnnounce] = useState('')
  // Full-screen player (not iPhone Safari, which uses its native player): the clip's object URL, its label, and
  // the thumbnail to give focus back to.
  // Several clips (Route details: a route's videos) open on the first, with previous / next.
  const [viewer, setViewer] = useState<{ items: ViewerItem[]; from: HTMLButtonElement } | null>(null)
  const playAll = (list: Clip[], el: HTMLButtonElement) => {
    if (!list.length) return
    // iPhone: native player, started inside this tap (iOS needs the gesture). It plays one video: the first.
    if (isIPhoneSafari()) return playNativeIOS(list[0].file, () => el.focus())
    setViewer({ items: list.map((c) => ({ src: URL.createObjectURL(c.file), label: `the video from ${clipMeta(c)}` })), from: el })
  }
  const play = (c: Clip, el: HTMLButtonElement) => playAll([c], el)
  const closeViewer = () => {
    if (!viewer) return
    for (const it of viewer.items) URL.revokeObjectURL(it.src)
    viewer.from.focus()
    setViewer(null)
  }
  const thumbs = useThumbs(clips)
  // Organize footer: rows under it (scroll cue), and the duplicate row a blocked Continue points to.
  const endRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const [underFooter, setUnderFooter] = useState(false)
  const [flashKey, setFlashKey] = useState<string | null>(null)
  // The row whose × asked "Remove this video?".
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  useEffect(() => {
    if (step !== 'organize') return
    const check = () => {
      const end = endRef.current?.getBoundingClientRect()
      const foot = footerRef.current?.getBoundingClientRect()
      setUnderFooter(!!end && !!foot && end.top > foot.top + 1)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    const ro = new ResizeObserver(check)
    if (document.body) ro.observe(document.body)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
      ro.disconnect()
    }
  }, [step])
  useEffect(() => {
    if (!flashKey) return
    const t = window.setTimeout(() => setFlashKey(null), 1600)
    return () => window.clearTimeout(t)
  }, [flashKey])
  // Route details: every field is asked; nothing is preselected (2026-11-30).
  const newGroup = (): Group => ({ key: newKey('g'), wall: null, colour: null, grade: null })
  // The field a blocked Continue points to (`${route key}:${field}`), highlighted for 1.6 s.
  const [fieldFlash, setFieldFlash] = useState<string | null>(null)
  useEffect(() => {
    if (!fieldFlash) return
    const t = window.setTimeout(() => setFieldFlash(null), 1600)
    return () => window.clearTimeout(t)
  }, [fieldFlash])
  // Server rows created so far (a retry reuses them): route key → group id, clip key → job id.
  const made = useRef<{ groups: Record<string, string>; jobs: Record<string, string> }>({ groups: {}, jobs: {} })

  // Which rows to read: uploaded videos that are not Analyzed or Failed yet. Before its route is attached a video
  // has an `uploads` row; after POST /groups, a `jobs` row with the same id (the contract's status table).
  const watch = clips
    .flatMap((c) => {
      const job = made.current.jobs[c.key]
      const id = job ?? queue.uploadId(c.key)
      const sv = id ? server[id] : undefined
      if (!id || sv?.status === 'failed' || (sv?.status === 'ready' && (sv.from === 'job' || !job))) return []
      return [(job ? 'j:' : 'u:') + id]
    })
    .sort()
    .join(',')
  useEffect(() => {
    if (!watch) return
    const items = watch.split(',')
    const uIds = items.filter((x) => x.startsWith('u:')).map((x) => x.slice(2))
    const jIds = items.filter((x) => x.startsWith('j:')).map((x) => x.slice(2))
    const sb = requireSupabase()
    const read = (table: 'uploads' | 'jobs', ids: string[]) => {
      if (!ids.length) return
      void sb
        .from(table)
        .select('*') // '*': v1.25 adds `progress`; naming it would fail on an older backend
        .in('id', ids)
        .then(({ data }) => {
          if (!data?.length) return
          const from = table === 'uploads' ? 'upload' : 'job'
          setServer((m) => ({
            ...m,
            ...Object.fromEntries(
              data.map((r) => [r.id as string, { from, status: r.status as string, error: (r.error as string | null) ?? null, progress: typeof r.progress === 'number' ? r.progress : null }]),
            ),
          }))
        })
    }
    // Read at once (a new id must not wait), then every 1.5 s: pose takes a few seconds and BE writes progress about
    // once a second, so a slower poll often saw only the end.
    const both = () => {
      read('uploads', uIds)
      read('jobs', jIds)
    }
    both()
    const t = window.setInterval(both, 1500)
    return () => window.clearInterval(t)
  }, [watch])

  // Leaving the page: stop uploads and delete the server uploads not attached to a route yet. While anything is
  // uploading, the browser asks before a reload or close.
  useEffect(() => {
    const m = made.current
    const warn = (e: BeforeUnloadEvent) => {
      if (queue.busy > 0) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      queue.cancelAll(new Set(Object.keys(m.jobs)))
    }
  }, [queue])

  const go = (s: typeof step) => {
    setStep(s)
    window.scrollTo({ top: 0 })
  }

  // Files already in this upload (name + size + lastModified). A ref, not state: two calls in a row (StrictMode,
  // a remount while location.state is still set) both see the same `clips`, so state alone cannot catch a repeat.
  const seen = useRef(new Set<string>())
  const add = async (picked: File[]) => {
    const list = newFiles(picked, seen.current)
    if (!list.length) return
    setReading(true)
    const { clips: read, rejected: bad } = await readClips(list)
    // MAX_AT_ONCE videos at a time: keep the first ones that fit and list the rest.
    const { kept: fresh, over } = fitToLimit(read, clips.length)
    // Left out or past the limit: forget them, so the user can pick them again later.
    for (const r of over) seen.current.delete(fileKey(r.file))
    for (const f of list) if (!read.some((c) => c.file === f)) seen.current.delete(fileKey(f))
    setReading(false)
    for (const c of over) bad.push({ name: c.file.name, why: `only ${MAX_AT_ONCE} videos at a time; add it in the next upload` })
    setRejected(bad)
    if (!fresh.length) return
    // First pick: suggest groups by capture time. Later picks ("Add more videos") become new groups of their own,
    // so the user's moves and names are kept; they can move the new videos into an existing route.
    const sets = suggestGroups(fresh)
    const made_ = sets.map(() => newGroup())
    const byKey = new Map(fresh.map((c) => [c.key, c]))
    setGroups((gs) => [...gs, ...made_])
    // The array order is the order in each route (and group_index); new videos start in capture order.
    setClips((cs) => [...cs, ...sets.flatMap((keys, i) => keys.map((k) => ({ ...byKey.get(k)!, group: made_[i].key })))])
    // Start uploading now, while the user organizes (oldest first, the order they are listed).
    for (const c of [...fresh].sort((a, b) => a.capturedAt - b.capturedAt)) {
      queue.add(c.key, c.file, {
        ext: extensionFor(c.file),
        size_bytes: c.file.size,
        duration_s: Math.round((c.duration ?? 0) * 10) / 10,
        captured_at: new Date(c.capturedAt).toISOString(),
      })
    }
    go('organize')
  }

  // Files handed over from another screen (Add videos with 2 or more picked). Added once, then
  // location.state is cleared so a remount or reload does not add them again.
  const handed = (location.state as { files?: File[] } | null)?.files
  const addRef = useRef(add)
  const handledRef = useRef<File[] | null>(null)
  useEffect(() => {
    addRef.current = add
  })
  useEffect(() => {
    if (!Array.isArray(handed) || !handed.length || handledRef.current === handed) return
    handledRef.current = handed
    void Promise.resolve().then(() => addRef.current(handed))
    nav(location.pathname, { replace: true, state: null })
  }, [handed, nav, location.pathname])

  const setClip = (key: string, patch: Partial<Clip>) => setClips((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)))
  const setGroup = (key: string, patch: Partial<Group>) => setGroups((gs) => gs.map((g) => (g.key === key ? { ...g, ...patch } : g)))
  const removeClip = (key: string) => {
    const c = clips.find((x) => x.key === key)
    if (c) seen.current.delete(fileKey(c.file))
    queue.remove(key) // cancels its upload and deletes the server upload
    setClips((cs) => cs.filter((x) => x.key !== key))
  }
  // Groups with at least one video, in order; empty ones disappear (except the one a drag started from, until the drop).
  const keep = dragKey || picked ? dragFrom.current?.group : undefined
  const live = groups.filter((g) => g.key === keep || clips.some((c) => c.group === g.key))
  // The clips array order is the order within a route (drag to reorder); it is the order sent to POST /groups.
  const clipsOf = (g: string) => clips.filter((c) => c.group === g)
  // Names as the server will give them (v1.24): "Blue V4", "Blue", "Kilter V5", "· 2" for a repeat; live from the picks.
  // Before a color is picked (all of Organize): "Route 1", "Route 2", … in order, renumbered when one empties out.
  const names = routeNames(live)
  const nameOf = (g: Group) => {
    const i = live.indexOf(g)
    return g.colour ? names[i] : `Route ${i + 1}`
  }
  /** "Route 2, position 1", from a clips list (after a move). */
  const placeOf = (list: Clip[], key: string, gs: Group[] = groups) => {
    const c = list.find((x) => x.key === key)
    if (!c) return ''
    const shown = gs.filter((g) => list.some((x) => x.group === g.key))
    const g = shown.find((x) => x.key === c.group)
    const name = g?.colour ? routeNames(shown)[shown.indexOf(g)] : `Route ${shown.findIndex((x) => x.key === c.group) + 1}`
    return `${name}, position ${keysOf(list, c.group).indexOf(key) + 1}`
  }
  /** Move a clip to route `to` (or a new route, after the others) at `index`; returns where it is now, e.g. "Route 3, position 1". */
  const place = (key: string, to: string, index: number): string => {
    let target = to
    let gs = groups
    if (to === 'new') {
      const g = newGroup()
      gs = [...groups, g]
      setGroups(gs)
      target = g.key
    }
    const next = moveTo(clips, key, target, index)
    setClips(next)
    return placeOf(next, key, gs)
  }

  // Pointer and touch drag (dnd-kit). Touch: press and hold the handle 250 ms (a normal swipe still scrolls).
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )
  const groupOfId = (id: string) => (id.startsWith('route:') ? id.slice(6) : clips.find((c) => c.key === id)?.group)
  // Prefer the row under the pointer, then the route card under it, then the nearest row.
  const collide: CollisionDetection = (args) => {
    const hits = pointerWithin(args)
    const row = hits.find((h) => !String(h.id).startsWith('route:') && h.id !== 'new')
    if (row) return [row]
    return hits.length ? hits : closestCenter(args)
  }
  const onDragStart = ({ active }: DragStartEvent) => {
    const key = String(active.id)
    dragFrom.current = { group: clips.find((c) => c.key === key)!.group, before: clips }
    setDragKey(key)
    setPicked(null)
  }
  // Crossing into another route moves the clip there at once (the rows make room); within a route, sortable animates
  // and the move is made on drop.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    setOverNew(over?.id === 'new')
    if (!over || over.id === 'new') return
    const key = String(active.id)
    const to = groupOfId(String(over.id))
    const from = clips.find((c) => c.key === key)?.group
    if (!to || to === from) return
    let index = keysOf(clips, to).length
    if (!String(over.id).startsWith('route:')) {
      index = keysOf(clips, to).indexOf(String(over.id))
      const r = active.rect.current.translated
      if (r && r.top + r.height / 2 > over.rect.top + over.rect.height / 2) index++
    }
    setClips((cs) => moveTo(cs, key, to, index))
  }
  const endDrag = () => {
    setDragKey(null)
    setOverNew(false)
    dragFrom.current = null
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const key = String(active.id)
    let where = placeOf(clips, key)
    if (over?.id === 'new') where = place(key, 'new', 0)
    else if (over && !String(over.id).startsWith('route:') && over.id !== key) {
      const to = groupOfId(String(over.id))
      if (to) where = place(key, to, keysOf(clips, to).indexOf(String(over.id)))
    }
    setAnnounce(`Moved to ${where}.`)
    endDrag()
  }
  const onDragCancel = () => {
    if (dragFrom.current) setClips(dragFrom.current.before)
    setAnnounce('Move cancelled.')
    endDrag()
  }

  // Keyboard, on the focused handle: Space picks up, arrows move (crossing routes), Space drops, Escape cancels.
  const focusHandle = useRef<string | null>(null)
  useLayoutEffect(() => {
    const k = focusHandle.current
    if (!k) return
    focusHandle.current = null
    document.querySelector<HTMLButtonElement>(`[data-handle="${k}"]`)?.focus()
  })
  const onHandleKey = (key: string, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      if (picked === key) {
        setPicked(null)
        dragFrom.current = null
        setAnnounce(`Dropped in ${placeOf(clips, key)}.`)
      } else {
        dragFrom.current = { group: clips.find((c) => c.key === key)!.group, before: clips }
        setPicked(key)
        setAnnounce(`Picked up, ${placeOf(clips, key)}. Arrow keys move it, Space drops it, Escape cancels.`)
      }
    } else if (picked === key && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      const order = live.map((g) => g.key).filter((g) => clips.some((c) => c.group === g))
      const t = stepTarget(clips, order, key, e.key === 'ArrowUp' ? -1 : 1)
      if (!t) return
      focusHandle.current = key
      setAnnounce(`Moved to ${place(key, t.group, t.index)}.`)
    } else if (picked === key && e.key === 'Escape') {
      e.preventDefault()
      const before = dragFrom.current?.before ?? clips
      setClips(before)
      setPicked(null)
      dragFrom.current = null
      focusHandle.current = key
      setAnnounce(`Move cancelled. Back in ${placeOf(before, key)}.`)
    }
  }
  const draggedClip = dragKey ? clips.find((c) => c.key === dragKey) : undefined

  /**
   * v1.23, per route: wait for its videos to finish uploading (they started at pick time; failed ones retry here),
   * POST /groups with their upload ids (once; a retry reuses the group), then POST /groups/{id}/finalize with the wall
   * angle and the hold (the backend queues every video). One route's failure (e.g. the daily limit) does not stop the
   * next.
   */
  const run = async () => {
    if (!session) return
    setRunning(true)
    setGroupErr({})
    for (const g of live) {
      const list = clipsOf(g.key)
      const keys = list.map((c) => c.key)
      if (keys.every((k) => started[k])) continue
      try {
        // 1. Every video of the route uploaded (failed ones get one more try).
        for (const k of keys) queue.retry(k)
        setAttaching(true)
        await queue.settled(keys)
        const missing = keys.filter((k) => !queue.uploadId(k))
        if (missing.length) {
          throw new Error(
            missing.length === 1
              ? 'One video did not upload. Check your connection, then tap “Try again”.'
              : `${missing.length} videos did not upload. Check your connection, then tap “Try again”.`,
          )
        }
        // 2. Attach them to the route (once).
        let gid = made.current.groups[g.key]
        if (!gid) {
          const res = await createGroup(
            null, // v1.24: the server names the route from colour + grade at finalize
            // No target_hint: the hold tap was removed (2026-11-30); the analysis finds the hold.
            list.map((c) => ({ upload_id: queue.uploadId(c.key)!, outcome: c.outcome })),
            await accessToken(),
          )
          gid = res.group_id
          made.current.groups[g.key] = gid
          res.videos.forEach((v, i) => {
            made.current.jobs[list[i].key] = v.job_id
            void uploadThumb({ id: v.job_id, user_id: session.user.id }, list[i].file)
          })
          setGroupIds((m) => ({ ...m, [g.key]: gid! }))
        }
        // 3. Route answers once (v1.24), then every video is queued. No target_hint. The offset sets the name's day.
        const body = {
          hold_color: g.colour,
          grade: g.grade,
          wall_angle_deg: typeof g.wall === 'number' ? g.wall : null,
          utc_offset_min: -new Date().getTimezoneOffset(),
        }
        // missing_uploads (v1.23): the server does not see some files yet (job ids = upload ids). Wait for those
        // uploads, then finalize again (3 tries, 2 s apart).
        for (let tries = 0; ; tries++) {
          try {
            const fin = await finalizeGroup(gid, body, await accessToken())
            if (fin?.name) setServerNames((m) => ({ ...m, [g.key]: fin.name! }))
            break
          } catch (e) {
            if (e instanceof GroupApiError && e.code === 'already_finalized') break
            if (!(e instanceof GroupApiError && e.code === 'missing_uploads') || tries >= 2) throw e
            await queue.settled(keys)
            await new Promise((r) => setTimeout(r, 2000))
          }
        }
        setStarted((m) => ({ ...m, ...Object.fromEntries(keys.map((k) => [k, true as const])) }))
      } catch (e) {
        setGroupErr((m) => ({ ...m, [g.key]: (e as Error).message }))
      }
    }
    setAttaching(false)
    setRunning(false)
  }

  // Organize shows no upload status, so a transient upload failure is retried silently: 3 times (2, 5, 15 s apart).
  // After that it waits for the upload step, which retries and shows the failure. Final failures are not retried.
  const autoRetries = useRef<Record<string, number>>({})
  useEffect(() => {
    if (step === 'upload') return
    const timers: number[] = []
    for (const [k, st] of Object.entries(up)) {
      if (st.s !== 'failed' || st.final) continue
      const n = autoRetries.current[k] ?? 0
      if (n >= 3) continue
      timers.push(
        window.setTimeout(() => {
          autoRetries.current[k] = n + 1
          queue.retry(k)
        }, [2000, 5000, 15000][n]),
      )
    }
    return () => timers.forEach((t) => clearTimeout(t))
  }, [up, step, queue])

  /**
   * One video's row, on Organize and the upload step. Four words only (the user's rule): Uploading (no number while
   * queued or preparing, then tus N%), Analyzing (no number while /ready runs; then the pose run as uploads.progress ×
   * 0.6, the job's scale; held at 60% once pose is done and the route is not finalized; after finalize jobs.progress),
   * Analyzed, Failed. After finalize the upload's own 100 is never shown: 60 until the job row reports.
   */
  const stateOf = (c: Clip): ClipState => {
    const job = made.current.jobs[c.key]
    const id = job ?? queue.uploadId(c.key)
    const sv = id ? server[id] : undefined
    if (sv?.status === 'failed') return { s: 'analysis_failed', msg: sv.error || 'The analysis failed. Remove this video, or try another one.' }
    if (sv?.from === 'job' && sv.status === 'ready') return { s: 'analyzed' }
    const q = up[c.key]
    const fromJob = sv?.from === 'job'
    const poseDone = sv?.from === 'upload' && sv.status === 'ready'
    if (started[c.key] || (!q && job)) return { s: 'started', ap: fromJob ? progressPct(sv?.progress) : poseDone ? 60 : null }
    if (q?.s === 'uploaded') {
      if (poseDone) return { s: 'pose_ready' }
      return { s: 'started', ap: sv?.from === 'upload' ? poseShare(sv.progress) : null }
    }
    // Bytes sent, /ready in flight: already "Analyzing" (no number yet), not a lingering "Uploading 100%".
    if (q?.s === 'starting') return { s: 'started', ap: null }
    return q ?? { s: 'queued' }
  }

  const failMsgs = [
    ...new Set(
      clips.flatMap((c) => {
        const st = stateOf(c)
        return st.s === 'failed' || st.s === 'analysis_failed' ? [st.msg] : []
      }),
    ),
  ]
  const uploading = clips.filter((c) => ['queued', 'compressing', 'preparing', 'uploading'].includes(up[c.key]?.s ?? '')).length

  const total = clips.length
  const done = clips.filter((c) => started[c.key]).length
  const failed = clips.filter((c) => !started[c.key] && (up[c.key]?.s === 'failed' || groupErr[c.group])).length
  const finished = step === 'upload' && !running && done + failed === total && total > 0
  // Started, then failed on the server (e.g. frame rate): not "All uploaded", and no Try again (uploading again
  // would not help); the reason shows under the status line.
  const serverFailed = clips.filter((c) => stateOf(c).s === 'analysis_failed').length
  // Route details: the first route (in order) still missing a field, and which field (Color, Grade, Wall angle).
  const firstMissing = (() => {
    for (const g of live) {
      const f = missingField(g)
      if (f) return { g, f }
    }
    return null
  })()
  // A tap on the blocked Continue: scroll to that field, highlight it, focus it.
  const showFirstMissing = () => {
    if (!firstMissing) return
    const el = document.getElementById(`${firstMissing.f}-${firstMissing.g.key}`)
    if (!el) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' })
    el.focus({ preventScroll: true })
    setFieldFlash(`${firstMissing.g.key}:${firstMissing.f}`)
  }
  // v1.26: videos the server already has, waiting for "Upload anyway" or Remove. Not counted until confirmed.
  const undecided = clips.filter((c) => up[c.key]?.s === 'duplicate').length
  // Routes with no video marked Send (a hint, not a block).
  const noSend = live.filter((g) => !clips.some((c) => c.group === g.key && c.outcome === 'send'))
  // A tap on the blocked Continue: scroll to the first undecided duplicate (list order), highlight it, focus its
  // first button.
  const showFirstDup = () => {
    const c = live.flatMap((g) => clipsOf(g.key)).find((x) => up[x.key]?.s === 'duplicate')
    const el = c && document.getElementById(`dup-${c.key}`)
    if (!c || !el) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' })
    el.querySelector<HTMLButtonElement>('.dup-notice button')?.focus({ preventScroll: true })
    setFlashKey(c.key)
  }
  const tooBig = live.find((g) => clipsOf(g.key).length > MAX_PER_GROUP)

  const full = clips.length >= MAX_AT_ONCE
  const picker = (label: ReactNode, ghost: boolean, extra = '') => (
    <>
      <label
        htmlFor={inputId}
        className={extra === 'add-more' ? 'btn add-more' : 'btn' + (ghost ? ' ghost' : ' wide') + (extra ? ` ${extra}` : '')}
        aria-disabled={reading || full || undefined}
      >
        {reading ? 'Reading videos…' : label}
      </label>
      {/* multiple: iOS opens a multi-select photo picker from "Photo Library". No capture: that would open the camera. */}
      <input
        id={inputId}
        type="file"
        accept="video/*"
        multiple
        className="sr-only"
        disabled={reading || full}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? [])
          e.target.value = ''
          void add(list)
        }}
      />
    </>
  )

  const STEPS = ['pick', 'organize', 'details', 'upload'] as const
  const stepNo = STEPS.indexOf(step) + 1
  // The previous step, where going back is possible (Upload has started the analysis: no way back).
  const back =
    step === 'organize' ? { to: 'pick' as const, name: 'Add' } : step === 'details' ? { to: 'organize' as const, name: 'Organize' } : null

  return (
    <div className="stack narrow upload-flow group-flow">
      {/* One row: Back (steps 2 and 3) left; "Step N of 4" and the dots right, on every step. */}
      <div className="step-head">
        {back && (
          <button type="button" className="link-btn step-back" aria-label={`Back to ${back.name}`} onClick={() => go(back.to)}>
            ‹ Back
          </button>
        )}
        <span className="step-where">
          <span className="eyebrow">
            Step {stepNo} of {STEPS.length}
          </span>
          <ol className="step-dots" aria-hidden>
            {STEPS.map((_, i) => i + 1).map((n) => (
              <li key={n} className={n === stepNo ? 'on' : n < stepNo ? 'done' : ''} />
            ))}
          </ol>
        </span>
      </div>

      {step === 'pick' && (
        <>
          <h1>Add your climbs</h1>
          <p className="muted">
            Pick every video of your session at once: your attempts, your send, and other climbers on the same route.
            Up to 3 minutes each.
          </p>
          <div className="card stack-tight">
            {picker('Add videos', false)}
            {rejected.length > 0 && <RejectedList list={rejected} />}
          </div>
        </>
      )}

      {step === 'organize' && (
        <>
          <h1>Organize videos</h1>
          <p className="muted">Group your videos by route and mark your sends.</p>
          {rejected.length > 0 && <RejectedList list={rejected} />}
          <DndContext
            sensors={sensors}
            collisionDetection={collide}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            onDragCancel={onDragCancel}
            accessibility={{ screenReaderInstructions: { draggable: REORDER_HELP } }}
          >
            {live.map((g) => (
              <RouteDrop key={g.key} id={g.key} dragging={!!dragKey} label={`rt-${g.key}`}>
                <h2 className="route-head" id={`rt-${g.key}`}>
                  {nameOf(g)}
                </h2>
                <SortableContext items={keysOf(clips, g.key)} strategy={verticalListSortingStrategy}>
                  <ul className="clip-list">
                    {clipsOf(g.key).map((c) => (
                      <ClipRow
                        key={c.key}
                        clip={c}
                        thumb={thumbs[c.key]}
                        onPlay={(el) => play(c, el)}
                        state={stateOf(c)}
                        picked={picked === c.key}
                        onHandleKey={(e) => onHandleKey(c.key, e)}
                        onChange={(p) => setClip(c.key, p)}
                        onAllowDup={() => queue.allowDuplicate(c.key)}
                        onRemove={() => removeClip(c.key)}
                        onAskRemove={() => setConfirmRemove(c.key)}
                        flash={flashKey === c.key}
                      />
                    ))}
                    {/* The route the dragged row left: shown until the drop, so it can go back. */}
                    {!clipsOf(g.key).length && <li className="route-empty">Drop here</li>}
                  </ul>
                </SortableContext>
              </RouteDrop>
            ))}
            {dragKey && <NewRouteDrop over={overNew} />}
            <DragOverlay dropAnimation={null}>
              {draggedClip && <LiftedRow clip={draggedClip} thumb={thumbs[draggedClip.key]} />}
            </DragOverlay>
          </DndContext>
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {announce}
          </p>
          <p className="sr-only" id="reorder-help">
            {REORDER_HELP}
          </p>
          {tooBig && (
            <p className="err small" role="alert">
              {nameOf(tooBig)} has {clipsOf(tooBig.key).length} videos. A route can have at most {MAX_PER_GROUP}: move or
              remove some.
            </p>
          )}
          {/* After the last route: add more (full-width, dashed). At the limit it is disabled and says why. */}
          <div className="add-more-wrap">
            {picker(
              <>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Add more videos
              </>,
              true,
              'add-more',
            )}
            {full && <p className="muted small add-more-limit">{MAX_AT_ONCE} videos is the most for one upload.</p>}
          </div>
          {/* In the scrolling content, under Add more (the sticky footer holds only Continue and the duplicate line). */}
          {noSend.length > 0 && (
            <p className="small org-hint">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
              </svg>
              <span>
                <strong>Tip:</strong> For better coaching, upload a video of someone sending{' '}
                {routeList(noSend.map(nameOf))}!
              </span>
            </p>
          )}
          {/* Marks the end of the list: while it is below the footer's top edge, rows are under the footer (fade on). */}
          <div ref={endRef} aria-hidden />
          {/* Pinned to the bottom of the screen; in the flow, so the last row is never hidden under it. */}
          <div className={'org-footer' + (underFooter ? ' under' : '')} ref={footerRef}>
            {undecided > 0 && <p className="muted small org-need">Decide on the videos you already uploaded.</p>}
            {/* Undecided duplicates: still tappable (aria-disabled), and a tap takes the user to the first one. */}
            <button
              type="button"
              className={'btn wide' + (undecided > 0 ? ' is-blocked' : '')}
              disabled={!clips.length || reading || !!tooBig}
              aria-disabled={undecided > 0 || undefined}
              onClick={() => (undecided > 0 ? showFirstDup() : go('details'))}
            >
              Continue
            </button>
          </div>
        </>
      )}

      {step === 'details' && (
        <>
          <h1>Route details</h1>
          <p className="muted">Sendsei uses this for more personalized tips</p>
          {live.map((g) => (
            <section key={g.key} className="card details-card" aria-labelledby={`rd-${g.key}`}>
              {/* Two columns from the card's top: left the name (wraps, never cut) over the route's first video (big
                  enough to see the hold color; "+N" when there are more, and a tap plays them all, from the first);
                  right the three fields, the "Color" label level with the name. */}
              <div className="details-side">
                <h2 className="route-head" id={`rd-${g.key}`}>
                  {/* The chosen color's dot before the name (decorative: the name says the color). */}
                  {g.colour && <span className={`swatch-dot hold-${g.colour}`} aria-hidden />}
                  {nameOf(g)}
                </h2>
                <RouteThumb clips={clipsOf(g.key)} thumbs={thumbs} name={nameOf(g)} onPlay={(el) => playAll(clipsOf(g.key), el)} />
              </div>
              <RouteFields
                group={g}
                flash={fieldFlash?.startsWith(`${g.key}:`) ? (fieldFlash.slice(g.key.length + 1) as RouteField) : null}
                onChange={(p) => setGroup(g.key, p.colour !== undefined ? { ...p, wall: keepWall(g.wall, p.colour) } : p)}
              />
            </section>
          ))}
          {failMsgs.length > 0 && (
            <div className="banner warn upload-fails" role="alert">
              {failMsgs.map((m) => (
                <p key={m} className="small">
                  {m}
                </p>
              ))}
            </div>
          )}
          <div className="org-footer">
            {uploading > 0 && (
              <p className="muted small org-need" aria-live="polite">
                {uploading} uploading
              </p>
            )}
            {firstMissing && <p className="muted small org-need">{missingHint(firstMissing.f, nameOf(firstMissing.g))}</p>}
            {/* Missing a field: aria-disabled (still focusable and tappable), and a tap shows the field. */}
            <button
              type="button"
              className={'btn wide' + (firstMissing ? ' is-blocked' : '')}
              disabled={!clips.length || undecided > 0}
              aria-disabled={!!firstMissing || undefined}
              onClick={() => {
                if (firstMissing) return showFirstMissing()
                go('upload')
                void run()
              }}
            >
              Continue
            </button>
          </div>
        </>
      )}

      {step === 'upload' && (
        <>
          <h1>{finished ? (failed || serverFailed ? 'Some videos need another try' : 'All uploaded') : 'Uploading'}</h1>
          <p className="muted" role="status" aria-live="polite">
            {done} of {total} started{failed + serverFailed ? ` · ${failed + serverFailed} failed` : ''}
            {running ? '. Keep this page open.' : '.'}
          </p>
          {serverFailed > 0 && (
            <div className="banner warn upload-fails" role="alert">
              {failMsgs.map((m) => (
                <p key={m} className="small">
                  {m}
                </p>
              ))}
            </div>
          )}
          {attaching && uploading > 0 && (
            // The last uploads (they began while you organized); routes are attached as soon as theirs finish.
            <div className="progress-wrap">
              <div className="progress">
                <div
                  className="progress-bar"
                  style={{ width: `${Math.round(uploadedShare(up, clips.map((c) => c.key), (k) => clips.find((c) => c.key === k)?.file.size ?? 0) * 100)}%` }}
                />
              </div>
              <p className="muted small">
                Finishing {uploading} {uploading === 1 ? 'upload' : 'uploads'}…
              </p>
            </div>
          )}
          {live.map((g) => (
            <section key={g.key} className="card group-card">
              <h2 className="group-title">{serverNames[g.key] ?? nameOf(g)}</h2>
              {groupErr[g.key] && <ErrorBox message={groupErr[g.key]} />}
              <ul className="clip-list">
                {clipsOf(g.key).map((c) => (
                  <UploadRow key={c.key} clip={c} thumb={thumbs[c.key]} state={stateOf(c)} onRetry={() => queue.retry(c.key)} />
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
      <ConfirmDialog
        open={confirmRemove != null}
        title="Remove this video?"
        confirmLabel="Remove"
        onConfirm={() => {
          if (confirmRemove) removeClip(confirmRemove) // cancels its upload and sends DELETE /uploads/{id}
          setConfirmRemove(null)
        }}
        onCancel={() => setConfirmRemove(null)}
      >
        <p>It won't be analyzed. You can add it again later.</p>
      </ConfirmDialog>
      {viewer &&
        // In <body>: above the sticky header and footer.
        createPortal(<VideoOverlay items={viewer.items} onClose={closeViewer} />, document.body)}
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
  return clipLabel(c.capturedAt, c.duration)
}

function Thumb({ url }: { url?: string }) {
  return <span className="clip-thumb">{url ? <img src={url} alt="" /> : null}</span>
}

/**
 * Route details: the route's first video as a 96x128 play button. More videos: a "+N" badge in its corner, and the
 * player opens on the first with previous / next (iPhone Safari's native player: the first only).
 */
function RouteThumb({ clips, thumbs, name, onPlay }: { clips: Clip[]; thumbs: Record<string, string>; name: string; onPlay: (el: HTMLButtonElement) => void }) {
  const first = clips[0]
  if (!first) return null
  const more = clips.length - 1
  return (
    <button
      type="button"
      className="clip-thumb preview route-thumb"
      aria-label={more ? `Play the ${clips.length} videos of ${name} full screen` : `Play the video of ${name} full screen`}
      onClick={(e) => onPlay(e.currentTarget)}
    >
      {thumbs[first.key] ? <img src={thumbs[first.key]} alt="" /> : null}
      {more > 0 && (
        <span className="thumb-more" aria-hidden>
          +{more}
        </span>
      )}
      <span className="thumb-glyph" aria-hidden>
        ▶
      </span>
    </button>
  )
}

/** The thumbnail is a play button: it opens the clip full screen (see VideoViewer). */
function PlayThumb({ url, label, onPlay }: { url?: string; label: string; onPlay: (el: HTMLButtonElement) => void }) {
  return (
    <button type="button" className="clip-thumb preview" aria-label={`Play ${label} full screen`} onClick={(e) => onPlay(e.currentTarget)}>
      {url ? <img src={url} alt="" /> : null}
      <span className="thumb-glyph" aria-hidden>
        ▶
      </span>
    </button>
  )
}

/**
 * The four row words, same as My climbs and the route page: Uploading N%, Analyzing (pose starts when the upload
 * finishes), Analyzed, Failed (+ Retry for a failed upload). Failed has an icon: danger is never colour alone.
 */
/** The row's bar: a number, null = indeterminate (working, no number yet), undefined = no bar (failed, duplicate, done). */
function thumbPct(state: ClipState): number | null | undefined {
  if (state.s === 'uploading') return state.p * 100
  if (state.s === 'started') return state.ap ?? null
  if (state.s === 'pose_ready') return 60
  if (state.s === 'queued' || state.s === 'compressing' || state.s === 'preparing' || state.s === 'starting') return null
  return undefined
}

function RowStatus({ state, onRetry }: { state?: ClipState; onRetry?: () => void }) {
  if (!state) return null
  if (state.s === 'failed' || state.s === 'analysis_failed') {
    const msg = state.msg
    return (
      <span className="clip-status failed">
        <span aria-hidden>⚠ </span>
        <span title={msg}>Failed</span>
        {state.s === 'failed' && !state.final && onRetry && (
          <button type="button" className="link-btn small" onClick={onRetry} aria-label={`Retry upload. ${msg}`}>
            Retry
          </button>
        )}
      </span>
    )
  }
  // An undecided duplicate has no status word (not "Uploading" either): its notice says it, once.
  if (state.s === 'duplicate') return null
  if (state.s === 'analyzed')
    return (
      <span className="clip-status done">
        <span aria-hidden>✓ </span>Analyzed
      </span>
    )
  // Pose done, route not finalized: the analysis is 60% along and waits for the route to be finalized.
  if (state.s === 'pose_ready') return <span className="clip-status">Analyzing 60%</span>
  // Queued, shrinking on the device (v1.26.1), or fingerprint + POST /uploads: no bytes yet, so no number (the bar is
  // indeterminate).
  if (state.s === 'preparing' || state.s === 'compressing' || state.s === 'queued') return <span className="clip-status">Uploading</span>
  if (state.s === 'uploaded' || state.s === 'started')
    return (
      <span className="clip-status">
        Analyzing{state.s === 'started' && state.ap != null && ` ${Math.round(state.ap)}%`}
      </span>
    )
  return <span className="clip-status">Uploading {state.s === 'uploading' ? Math.round(state.p * 100) : 0}%</span>
}

/**
 * Organize shows no upload status (uploads run in the background). Only a failure the user must act on shows on the
 * row: too large / cannot shrink / today's limit (final upload failures) and a server analysis failure. Transient
 * upload failures retry silently and surface on the upload step.
 */
function permanentProblem(state: ClipState): string | null {
  if (state.s === 'failed' && state.final) return state.msg
  if (state.s === 'analysis_failed') return state.msg
  return null
}

function RowProblem({ msg, onRemove }: { msg: string; onRemove: () => void }) {
  return (
    <p className="row-problem small" role="alert">
      <span>
        <span aria-hidden>⚠ </span>
        {msg}
      </span>
      <button type="button" className="link-btn small" onClick={onRemove}>
        Remove
      </button>
    </p>
  )
}

const REORDER_HELP = 'To move a video, press Space on its handle, use the arrow keys, then press Space to drop or Escape to cancel. On a touch screen, press and hold the handle, then drag.'

/** 6-dot grip (not arrows: a swap-looking icon read as "switch"). */
const GripIcon = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden focusable="false" fill="currentColor">
    <circle cx="5.5" cy="3.5" r="1.4" />
    <circle cx="10.5" cy="3.5" r="1.4" />
    <circle cx="5.5" cy="8" r="1.4" />
    <circle cx="10.5" cy="8" r="1.4" />
    <circle cx="5.5" cy="12.5" r="1.4" />
    <circle cx="10.5" cy="12.5" r="1.4" />
  </svg>
)

/** A route card that also takes drops (on its empty space or when it is empty). */
function RouteDrop({ id, dragging, label, children }: { id: string; dragging: boolean; label: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `route:${id}` })
  return (
    <section ref={setNodeRef} className={'route-sec' + (dragging ? ' drop-ok' : '') + (dragging && isOver ? ' drop-over' : '')} aria-labelledby={label}>
      {children}
    </section>
  )
}

/** While dragging: after the last route, drop here to start a new route. */
function NewRouteDrop({ over }: { over: boolean }) {
  const { setNodeRef } = useDroppable({ id: 'new' })
  return (
    <div ref={setNodeRef} className={'route-new-drop' + (over ? ' drop-over' : '')}>
      Drop here for a new route
    </div>
  )
}

/** The row under the finger while dragging (thumbnail, time, Attempt/Send), lifted. */
function LiftedRow({ clip, thumb }: { clip: Clip; thumb?: string }) {
  return (
    <div className="lifted-row" aria-hidden>
      <span className="drag-handle">
        <GripIcon />
      </span>
      <Thumb url={thumb} />
      <span className="clip-info">
        <span className="clip-time">{clipMeta(clip)}</span>
        <span className="muted small">{clip.outcome === 'send' ? '✓ Send' : 'Attempt'}</span>
      </span>
    </div>
  )
}

function ClipRow({
  clip,
  thumb,
  onPlay,
  state,
  picked,
  onHandleKey,
  onChange,
  onAllowDup,
  onRemove,
  onAskRemove,
  flash,
}: {
  clip: Clip
  thumb?: string
  onPlay: (el: HTMLButtonElement) => void
  state: ClipState
  /** Picked up with the keyboard (arrows move it). */
  picked: boolean
  onHandleKey: (e: KeyboardEvent<HTMLButtonElement>) => void
  onChange: (p: Partial<Clip>) => void
  onAllowDup: () => void
  /** Remove now (the duplicate notice's Remove: nothing was uploaded, and it is already an explicit choice). */
  onRemove: () => void
  /** × : asks first ("Remove this video?"). */
  onAskRemove: () => void
  /** Briefly highlighted (a tap on the blocked Continue brought the user here). */
  flash?: boolean
}) {
  // v1.26: already uploaded. Until the user decides, the row shows only the notice and its two buttons.
  const dup = state.s === 'duplicate' ? state.of : null
  const stuck = permanentProblem(state)
  const { setNodeRef, setActivatorNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: clip.key })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      id={dup ? `dup-${clip.key}` : undefined}
      className={
        'clip-row org-row' +
        (clip.outcome === 'send' && !dup ? ' send' : '') +
        (isDragging ? ' placeholder' : '') +
        (picked ? ' picked' : '') +
        (dup ? ' dup' : '') +
        (flash ? ' flash' : '')
      }
    >
      {/* Drag handle: every row, duplicates and rows with a problem too. */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="drag-handle"
        data-handle={clip.key}
        aria-label="Reorder video"
        aria-describedby="reorder-help"
        aria-pressed={picked}
        {...listeners}
        onKeyDown={onHandleKey}
      >
        <GripIcon />
      </button>
      <span className="thumb-wrap">
        <PlayThumb url={thumb} label={`the video from ${clipMeta(clip)}`} onPlay={onPlay} />
      </span>
      <div className="clip-info">
        <span className="clip-time">{clipMeta(clip)}</span>
        {dup ? (
          <DupNotice of={dup} onAllow={onAllowDup} onRemove={onRemove} />
        ) : stuck ? (
          // A failure the user must act on: the reason and Remove only (no switch).
          <RowProblem msg={stuck} onRemove={onRemove} />
        ) : (
          // One joined switch. Send gets its own look (✓, --success) so sends stand out in the list.
          <div className="outcome-switch" role="radiogroup" aria-label="Attempt or send">
            {(['attempt', 'send'] as const).map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={clip.outcome === o}
                className={'outcome-opt ' + o + (clip.outcome === o ? ' on' : '')}
                onClick={() => onChange({ outcome: o })}
              >
                {o === 'send' && clip.outcome === 'send' && <span aria-hidden>✓ </span>}
                {o === 'attempt' ? 'Attempt' : 'Send'}
              </button>
            ))}
          </div>
        )}
      </div>
      {/* ×, right, on the row's middle line (like the handle). Hidden on an undecided duplicate (its notice has Remove) and on a row with a problem (it has
          Remove). Moving between routes is by drag (the handle). */}
      {!dup && !stuck && (
        <div className="row-actions">
          <button type="button" className="icon-btn clip-remove" aria-label="Remove video" title="Remove video" onClick={onAskRemove}>
            ✕
          </button>
        </div>
      )}
    </li>
  )
}

function UploadRow({ clip, thumb, state, onRetry }: { clip: Clip; thumb?: string; state: ClipState; onRetry: () => void }) {
  // Upload %, then analysis % (v1.25); Analyzing with no number yet = an indeterminate bar.
  const pct =
    state.s === 'analyzed' ? 100 : (thumbPct(state) ?? null)
  return (
    <li className="clip-row upload-row">
      <div className="clip-top">
        <Thumb url={thumb} />
        <div className="clip-info">
          <span className="clip-time">
            {clipMeta(clip)} · {clip.outcome === 'send' ? 'Send' : 'Attempt'}
          </span>
          <div className={'progress' + (pct == null ? ' indeterminate' : '')} aria-hidden>
            <div className="progress-bar" style={pct == null ? undefined : { width: `${Math.round(pct)}%` }} />
          </div>
          <RowStatus state={state} onRetry={onRetry} />
        </div>
      </div>
    </li>
  )
}

/**
 * v1.24 route card fields, once per route (Route details step). All three are required (2026-11-30): Color (custom
 * listbox with color dots), Grade (VB … V11) and Wall angle (named bands, or the Kilter board's 0° … 70°; "Not sure"
 * is an answer). Nothing is preselected. Grade and Wall angle are native selects in the same box as Color. Each
 * small label sits above its control; the controls fill the card's right column.
 * `flash`: the field a blocked Continue points to.
 */
function RouteFields({ group, flash, onChange }: { group: Group; flash: RouteField | null; onChange: (p: Partial<Group>) => void }) {
  const k = group.key
  const row = (f: RouteField) => 'field-stack' + (flash === f ? ' field-flash' : '')
  const wallLabel = group.wall === null ? null : wallOptions(group.colour).find((o) => o.value === group.wall)?.label
  return (
    <div className="route-fields">
      <div className={row('colour')}>
        <span className="field-label" id={`colour-l-${k}`}>
          Color
        </span>
        <ColorSelect id={`colour-${k}`} labelledBy={`colour-l-${k}`} value={group.colour} onChange={(c) => onChange({ colour: c })} />
      </div>
      <div className={row('grade')}>
        <label className="field-label" htmlFor={`grade-${k}`}>
          Grade
        </label>
        {/* The box shows the value (ellipsis when long); the native select lies over it, transparent, for the tap,
            the keyboard and the system list (which shows the full text). */}
        <span className={'select-wrap' + (group.grade ? '' : ' is-empty')}>
          <span className="select-text" aria-hidden>
            {group.grade ?? 'Pick a grade'}
          </span>
          <select
            id={`grade-${k}`}
            value={group.grade ?? ''}
            required
            onChange={(e) => onChange({ grade: e.target.value || null })}
          >
            <option value="" disabled>
              Pick a grade
            </option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </span>
      </div>
      <div className={row('wall')}>
        <label className="field-label" htmlFor={`wall-${k}`}>
          Wall angle
        </label>
        {/* DOM values are strings: the angle in degrees, or "guess" (Not sure). */}
        <span className={'select-wrap' + (wallLabel ? '' : ' is-empty')}>
          <span className="select-text" aria-hidden>
            {wallLabel ?? 'Pick an angle'}
          </span>
          <select
            id={`wall-${k}`}
            value={group.wall === null ? '' : String(group.wall)}
            required
            onChange={(e) => {
              const v = e.target.value
              onChange({ wall: (v === '' ? null : v === 'guess' ? 'guess' : Number(v)) as WallAnswer })
            }}
          >
            <option value="" disabled>
              Pick an angle
            </option>
            {wallOptions(group.colour).map((o) => (
              <option key={String(o.value)} value={String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        </span>
      </div>
    </div>
  )
}

/** v1.26 duplicate notice inside the row: when and where it was added before, then Upload anyway or Remove. */
function DupNotice({ of, onAllow, onRemove }: { of: DuplicateOf; onAllow: () => void; onRemove: () => void }) {
  const d = new Date(of.created_at)
  const date = Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''
  // Only My climbs jobs match (BE), so a route name is expected; the date alone (or neither) is the fallback.
  const text = ['You added this', date && `on ${date}`, of.group_name && `to ${of.group_name}`].filter(Boolean).join(' ')
  return (
    <div className="dup-notice" role="group" aria-label="Already uploaded">
      <p className="small">{text}</p>
      <div className="dup-actions">
        <button type="button" className="btn ghost small" onClick={onAllow}>
          Upload anyway
        </button>
        <button type="button" className="btn ghost small" onClick={onRemove}>
          Remove
        </button>
      </div>
    </div>
  )
}
