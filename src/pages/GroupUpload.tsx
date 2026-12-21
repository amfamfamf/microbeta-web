import { HelperLine } from '../components/HelperLine'
import { PageTitle } from '../components/PageTitle'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useLocation, useNavigate } from 'react-router-dom'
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
  routeList,
  routeNames,
  suggestGroups,
  type HoldColour,
  type Outcome,
} from '../lib/groups'
import { isIPhoneSafari, playNativeIOS } from '../lib/nativeVideo'
import { requireSupabase } from '../lib/supabase'
import { makeThumb } from '../lib/thumbs'
import { THUMB_RETRY_MS, thumbTry } from '../lib/thumbFrame'
import { extensionFor, readDuration } from '../lib/upload'
import type { ReactNode } from 'react'
import { type DuplicateOf, type UploadState } from '../lib/uploadQueue'
import type { RouteJob } from '../lib/uploadManager'
import { useUploads } from '../lib/uploads'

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

/** A row's state: the file upload (from the queue), or a pose failure the server reported on the upload. */
type ClipState = UploadState | { s: 'analysis_failed'; msg: string }

/** v1.24 server status of one video's `uploads` row (before its route is attached). */
interface ServerState {
  from: 'upload' | 'job'
  status: string
  error: string | null
  /** v1.25: analysis progress 0–100. */
  progress: number | null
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
  // Cheap checks first; then read every length at once (one after another made iPhones wait n times). Order is kept.
  const ok: File[] = []
  for (const f of files) {
    if (!f.type.startsWith('video/') && !VIDEO_RE.test(f.name)) rejected.push({ name: f.name, why: 'not a video' })
    else if (f.size > MAX_BYTES) rejected.push({ name: f.name, why: `${Math.round(f.size / 1e6)} MB is too large to process. Trim it to the climb.` })
    else if (!GROUP_EXTS.includes(extensionFor(f))) rejected.push({ name: f.name, why: 'use MP4 or MOV' })
    else ok.push(f)
  }
  const durations = await Promise.all(ok.map((f) => readDuration(f).catch(() => null)))
  ok.forEach((f, i) => {
    const duration = durations[i]
    // A group upload needs the length (POST /groups checks it); a single upload does not.
    if (duration == null) {
      rejected.push({ name: f.name, why: 'this browser cannot read its length; add it from your phone, or try Safari or Chrome' })
      return
    }
    if (duration > MAX_SECONDS + 0.5) {
      rejected.push({ name: f.name, why: `${Math.round(duration)} s long, the limit is 3 minutes` })
      return
    }
    clips.push({ key: newKey('c'), file: f, duration, capturedAt: f.lastModified || Date.now(), outcome: 'attempt' })
  })
  return { clips, rejected }
}

/** An Organize thumbnail: a JPEG we drew, or (last resort) the browser's own frame of the video. */
type ThumbSrc = { img: string } | { video: string }

/**
 * Thumbnails, made one at a time so 20 videos do not decode at once. A failed or black frame (iPhone Safari with
 * HEVC/HDR from the photo picker) tries again near the start, then shows the browser's own frame (a muted <video> at
 * #t=0.1), so the box never stays empty. While waiting, the box pulses (CSS).
 */
function useThumbs(clips: Clip[]): Record<string, ThumbSrc> {
  const [urls, setUrls] = useState<Record<string, ThumbSrc>>({})
  const [tries, setTries] = useState<Record<string, number>>({})
  const busy = useRef(false)
  useEffect(() => {
    if (busy.current) return
    const next = clips.find((c) => !(c.key in urls))
    if (!next) return
    busy.current = true
    const n = tries[next.key] ?? 0
    const plan = thumbTry(n)
    const t = window.setTimeout(
      () => {
        if (plan.kind === 'video') {
          busy.current = false
          setUrls((m) => ({ ...m, [next.key]: { video: `${URL.createObjectURL(next.file)}#t=${plan.t}` } }))
          return
        }
        makeThumb(next.file, plan.at)
          .then((b) => {
            busy.current = false
            setUrls((m) => ({ ...m, [next.key]: { img: URL.createObjectURL(b) } }))
          })
          .catch(() => {
            busy.current = false
            setTries((m) => ({ ...m, [next.key]: n + 1 }))
          })
      },
      n > 0 ? THUMB_RETRY_MS : 0,
    )
    return () => {
      // Clips changed before the try started: start over with the new list.
      window.clearTimeout(t)
      busy.current = false
    }
  }, [clips, urls, tries])
  return urls
}

/** The picture inside a thumbnail box; nothing while it is still being made (the box pulses). */
function ThumbMedia({ src }: { src?: ThumbSrc }) {
  if (!src) return null
  if ('img' in src) return <img src={src.img} alt="" />
  return <video src={src.video} muted playsInline preload="metadata" tabIndex={-1} aria-hidden />
}

/**
 * Upload many videos at once, organized into climb groups (one group = one route). Steps: 1 pick, 2 organize (route,
 * send or attempt), 3 route details (per route its hold color, grade and wall angle). Uploads start at pick time in
 * the app-level upload manager; Continue on route details hands the routes over and goes to Video analysis, where each
 * route shows as a card until it is started (2026-12-01: no upload step). Back from route details keeps everything.
 */
export function GroupUpload() {
  const location = useLocation()
  const nav = useNavigate()
  const inputId = useId()
  const [clips, setClips] = useState<Clip[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [rejected, setRejected] = useState<Rejected[]>([])
  const [reading, setReading] = useState(false)
  const [step, setStep] = useState<'pick' | 'organize' | 'details'>('pick')
  // Uploads run from the moment a video is picked (v1.23), in the app-level manager; `up` is the per-video state.
  const { manager, snap: up } = useUploads()
  const queue = manager!.queue
  // v1.24 server status per upload id, polled until ready or failed (a pose failure shows on Organize).
  const [server, setServer] = useState<Record<string, ServerState>>({})
  // Drag to reorder (Organize): the row being dragged (pointer or touch), or picked up with the keyboard; the route it
  // started in stays shown (empty) until the drop, so routes do not renumber mid-drag; `before` restores on cancel.
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [overNew, setOverNew] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const dragFrom = useRef<{ group: string; before: Clip[] } | null>(null)
  // The route the drag started in, as state (render reads it; the ref is for handlers).
  const [dragGroup, setDragGroup] = useState<string | null>(null)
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

  // Which rows to read: uploaded videos whose `uploads` row is not ready or failed yet (pose on the upload).
  const watch = clips
    .flatMap((c) => {
      const id = queue.uploadId(c.key)
      const sv = id ? server[id] : undefined
      if (!id || sv?.status === 'failed' || sv?.status === 'ready') return []
      return ['u:' + id]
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

  // Leaving the flow without Continue: stop its uploads and delete their server uploads. Handed-over videos keep
  // going in the manager (it also asks before a reload or close while anything uploads).
  const clipKeys = useRef<string[]>([])
  useEffect(() => {
    clipKeys.current = clips.map((c) => c.key)
  })
  useEffect(() => () => manager?.discard(clipKeys.current), [manager])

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
      manager!.addFile(c.key, c.file, {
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
  const keep = dragKey || picked ? (dragGroup ?? undefined) : undefined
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

  /** Continue on Route details: hand the routes to the upload manager and go to Video analysis (no upload step). */
  const handOff = () => {
    const jobs: Omit<RouteJob, 'at'>[] = live.map((g) => ({
      key: g.key,
      name: nameOf(g),
      colour: g.colour,
      grade: g.grade,
      wall: g.wall,
      clips: clipsOf(g.key).map((c) => ({ key: c.key, outcome: c.outcome, size: c.file.size })),
    }))
    manager!.start(jobs)
    nav('/jobs', { state: { handedOff: true } })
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
    setDragGroup(dragFrom.current.group)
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
    setDragGroup(null)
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
        setDragGroup(null)
        setAnnounce(`Dropped in ${placeOf(clips, key)}.`)
      } else {
        dragFrom.current = { group: clips.find((c) => c.key === key)!.group, before: clips }
        setDragGroup(dragFrom.current.group)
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
      setDragGroup(null)
      focusHandle.current = key
      setAnnounce(`Move cancelled. Back in ${placeOf(before, key)}.`)
    }
  }
  const draggedClip = dragKey ? clips.find((c) => c.key === dragKey) : undefined


  // Organize shows no upload status, so a transient upload failure is retried silently: 3 times (2, 5, 15 s apart).
  // After that it waits for the hand-off: the manager retries and Video analysis shows the failure. Final failures are not retried.
  const autoRetries = useRef<Record<string, number>>({})
  useEffect(() => {
    const timers: number[] = []
    for (const [k, st] of Object.entries(up) as [string, UploadState][]) {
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

  /** One video's state on Organize and Route details: its upload, or a pose failure on the server upload. */
  const stateOf = (c: Clip): ClipState => {
    const id = queue.uploadId(c.key)
    const sv = id ? server[id] : undefined
    if (sv?.status === 'failed') return { s: 'analysis_failed', msg: sv.error || 'The analysis failed. Remove this video, or try another one.' }
    return up[c.key] ?? { s: 'queued' }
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
        {reading ? 'Preparing videos…' : label}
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

  const STEPS = ['pick', 'organize', 'details'] as const
  const stepNo = STEPS.indexOf(step) + 1
  // The previous step, where going back is possible (Upload has started the analysis: no way back).
  const back =
    step === 'organize' ? { to: 'pick' as const, name: 'Add' } : step === 'details' ? { to: 'organize' as const, name: 'Organize' } : null

  const backFn = back ? () => go(back.to) : undefined
  const stepTitle = step === 'pick' ? 'Add your climbs' : step === 'organize' ? 'Organize videos' : step === 'details' ? 'Route details' : null
  return (
    <div className="stack narrow upload-flow group-flow">
      {stepTitle && <PageTitle title={stepTitle} heading onBack={backFn} backLabel={back ? `Back to ${back.name}` : undefined} />}
      {/* One row: Back (steps 2 and 3) left; "Step N of 4" and the dots right, on every step. */}
      <div className="step-head">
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
                    <HelperLine id="upload-pick">Pick every video of your session at once, up to 3 minutes each.</HelperLine>
          <div className="card stack-tight">
            {picker('Add videos', false)}
            {rejected.length > 0 && <RejectedList list={rejected} />}
          </div>
        </>
      )}

      {step === 'organize' && (
        <>
                    <HelperLine id="upload-organize">Group your videos by route and mark your sends.</HelperLine>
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
          <div className={'org-footer glass' + (underFooter ? ' under' : '')} ref={footerRef}>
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
          <div className="org-footer glass">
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
                handOff()
              }}
            >
              Continue
            </button>
          </div>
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

function Thumb({ url }: { url?: ThumbSrc }) {
  return (
    <span className="clip-thumb">
      <ThumbMedia src={url} />
    </span>
  )
}

/**
 * Route details: the route's first video as a 96x128 play button. More videos: a "+N" badge in its corner, and the
 * player opens on the first with previous / next (iPhone Safari's native player: the first only).
 */
function RouteThumb({ clips, thumbs, name, onPlay }: { clips: Clip[]; thumbs: Record<string, ThumbSrc>; name: string; onPlay: (el: HTMLButtonElement) => void }) {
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
      <ThumbMedia src={thumbs[first.key]} />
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
function PlayThumb({ url, label, onPlay }: { url?: ThumbSrc; label: string; onPlay: (el: HTMLButtonElement) => void }) {
  return (
    <button type="button" className="clip-thumb preview" aria-label={`Play ${label} full screen`} onClick={(e) => onPlay(e.currentTarget)}>
      <ThumbMedia src={url} />
      <span className="thumb-glyph" aria-hidden>
        ▶
      </span>
    </button>
  )
}

/**
 * Organize shows no upload status (uploads run in the background). Only a failure the user must act on shows on the
 * row: too large / cannot shrink / today's limit (final upload failures) and a server analysis failure. Transient
 * upload failures retry silently and surface on the Video analysis card.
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
function LiftedRow({ clip, thumb }: { clip: Clip; thumb?: ThumbSrc }) {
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
  thumb?: ThumbSrc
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
  // Only Video analysis jobs match (BE), so a route name is expected; the date alone (or neither) is the fallback.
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
