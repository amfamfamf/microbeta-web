import { useEffect, useState } from 'react'
import { objectPath, requireSupabase } from './supabase'
import type { Job } from './types'
import { isBlankFrame } from './thumbFrame'

const THUMB_W = 480

/** Folder of a job's files in both buckets: `{user_id}/{job_id}`. */
export function jobBase(job: Pick<Job, 'id' | 'user_id'>): string {
  return `${job.user_id}/${job.id}`
}

export function thumbPath(job: Pick<Job, 'id' | 'user_id'>): string {
  return `${jobBase(job)}/thumb.jpg`
}

/**
 * A JPEG of one frame, at most 480 px wide: 0.5 s in by default, or at `at` (0–1) of the clip's length. Rejects if
 * the browser cannot decode it or only gives a black frame.
 *
 * iPhone Safari (2026-12-01): a detached <video> with only the `muted` property often never loads data, or seeks
 * without painting, so drawImage gave an empty or black frame (the Organize box stayed empty). So the element is in
 * the page (off screen, 1 px), has the muted / playsinline attributes, waits for the seek to paint a frame (video
 * frame callback, else two animation frames), plays muted for a moment when no seek event comes, and checks that the
 * frame is not black.
 */
export function makeThumb(file: File, at?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video') as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number
    }
    v.muted = true
    v.playsInline = true
    v.setAttribute('muted', '')
    v.setAttribute('playsinline', '')
    v.setAttribute('webkit-playsinline', '')
    v.preload = 'auto'
    v.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;opacity:0;pointer-events:none'
    let settled = false
    const timers: number[] = []
    const done = (fn: () => void) => {
      if (settled) return
      settled = true
      timers.forEach((t) => clearTimeout(t))
      v.pause()
      v.removeAttribute('src')
      v.load()
      v.remove()
      URL.revokeObjectURL(url)
      fn()
    }
    timers.push(window.setTimeout(() => done(() => reject(new Error('thumbnail timeout'))), 8000))
    const target = () => {
      const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 1
      return at != null ? Math.min(d - 0.05, Math.max(0.05, d * at)) : Math.min(0.5, d / 2)
    }
    let drawn = false
    const draw = () => {
      if (settled || drawn) return
      drawn = true
      const scale = Math.min(1, THUMB_W / (v.videoWidth || THUMB_W))
      const c = document.createElement('canvas')
      c.width = Math.round(v.videoWidth * scale)
      c.height = Math.round(v.videoHeight * scale)
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx || !c.width) return done(() => reject(new Error('no frame')))
      ctx.drawImage(v, 0, 0, c.width, c.height)
      let blank = false
      try {
        blank = isBlankFrame(ctx.getImageData(0, 0, c.width, c.height).data)
      } catch {
        // A tainted canvas cannot be read: keep the frame.
      }
      if (blank) return done(() => reject(new Error('blank frame')))
      c.toBlob((b) => done(() => (b ? resolve(b) : reject(new Error('no blob')))), 'image/jpeg', 0.75)
    }
    // Draw once the seeked frame is actually painted.
    const afterPaint = () => {
      if (v.requestVideoFrameCallback) {
        v.requestVideoFrameCallback(draw)
        // Some browsers do not call it for a paused, off-screen video: draw anyway a little later.
        timers.push(window.setTimeout(draw, 400))
      } else requestAnimationFrame(() => requestAnimationFrame(draw))
    }
    let seekAsked = false
    const seek = () => {
      if (seekAsked) return
      seekAsked = true
      v.currentTime = target()
      // No seeked event (iOS before data is loaded): play muted for a moment, then pause at the frame we have.
      timers.push(
        window.setTimeout(() => {
          if (settled) return
          v.play()
            .then(() => {
              v.pause()
              afterPaint()
            })
            .catch(() => afterPaint())
        }, 2500),
      )
    }
    v.onloadedmetadata = seek
    v.onloadeddata = seek
    v.onseeked = afterPaint
    v.onerror = () => done(() => reject(new Error('cannot decode')))
    document.body.appendChild(v)
    v.src = url
    v.load()
  })
}

/** Best effort: a missing thumbnail only means the grid falls back to the video's own first frame. */
export async function uploadThumb(job: Pick<Job, 'id' | 'user_id'>, file: File): Promise<void> {
  try {
    const blob = await makeThumb(file)
    await requireSupabase().storage.from('videos').upload(thumbPath(job), blob, { contentType: 'image/jpeg', upsert: true })
  } catch {
    /* no thumbnail */
  }
}

export interface Tile {
  /** Image URL (thumb.jpg). */
  img?: string
  /** Video URL to show its first frame when there is no thumbnail (older uploads). */
  video?: string
}

/** Signed URLs for each job's tile, in two batched requests. */
export function useTiles(jobs: Job[] | null): Record<string, Tile> {
  const [tiles, setTiles] = useState<Record<string, Tile>>({})
  const key = (jobs ?? []).map((j) => j.id + j.status).join(',')

  useEffect(() => {
    if (!jobs?.length) return
    const sb = requireSupabase()
    let cancelled = false
    ;(async () => {
      const out: Record<string, Tile> = {}
      const { data: imgs } = await sb.storage.from('videos').createSignedUrls(jobs.map(thumbPath), 3600)
      const missing: Job[] = []
      jobs.forEach((j, i) => {
        const s = imgs?.[i]
        if (s && !s.error && s.signedUrl) out[j.id] = { img: s.signedUrl }
        else missing.push(j)
      })
      // Fallback: the analyzed clip when ready, else the original upload (kept 30 days).
      const ready = missing.filter((j) => j.status === 'ready')
      const raw = missing.filter((j) => j.status !== 'ready' && !j.original_deleted_at)
      const [r1, r2] = await Promise.all([
        ready.length ? sb.storage.from('results').createSignedUrls(ready.map((j) => `${jobBase(j)}/video.mp4`), 3600) : null,
        raw.length ? sb.storage.from('videos').createSignedUrls(raw.map((j) => objectPath(j.video_path, 'videos')), 3600) : null,
      ])
      ready.forEach((j, i) => {
        const u = r1?.data?.[i]?.signedUrl
        if (u) out[j.id] = { video: u }
      })
      raw.forEach((j, i) => {
        const u = r2?.data?.[i]?.signedUrl
        if (u) out[j.id] = { video: u }
      })
      if (!cancelled) setTiles(out)
    })().catch(() => {
      /* tiles stay blank */
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return tiles
}

/** Delete a job and its files. The row goes first: its policy refuses a job that is still analyzing. */
export async function deleteJob(job: Job): Promise<void> {
  const sb = requireSupabase()
  const { data, error } = await sb.from('jobs').delete().eq('id', job.id).select('id')
  if (error || !data?.length) {
    throw new Error(
      job.status === 'analyzing'
        ? 'This video is still being analyzed. Delete it when the analysis finishes.'
        : 'We could not delete this video. Check your connection, then try again.',
    )
  }
  const base = jobBase(job)
  await Promise.allSettled([
    sb.storage.from('videos').remove([objectPath(job.video_path, 'videos'), `${base}/thumb.jpg`]),
    sb.storage.from('results').remove([`${base}/video.mp4`, `${base}/features.json`, `${base}/result.json`, `${base}/card.jpg`]), // v1.29: + the share card
  ])
}
