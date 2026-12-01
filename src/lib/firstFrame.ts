import { useEffect, type RefObject } from 'react'

/** Past half a frame at 30 fps, so the seek lands on a decoded frame. */
const FIRST = 0.05
const FRAME = 1 / 30
/** No frame presented this long after the seek: seek once more, one frame on. */
const RETRY_MS = 300

type FrameVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number
  cancelVideoFrameCallback?: (id: number) => void
}

/**
 * Paint the first frame of a paused video at its start (2026-12-01). Some browsers (Safari; Chrome on a cold load,
 * or while the feed slide is still being placed) keep the box black until a seek happens with data loaded and the
 * video on screen, and a clip that starts at 0 is never sought. So: when the video is active AND has data
 * (whichever comes later), wait two animation frames (layout and the slide's transform settle), seek to
 * max(lo, 0.05 s), and confirm with requestVideoFrameCallback; if no frame comes within 300 ms, seek once more,
 * one frame on. Does nothing once the video plays or the viewer has moved it.
 */
export function useFirstFrame(ref: RefObject<HTMLVideoElement | null>, active: boolean, lo = 0, src?: string | null) {
  useEffect(() => {
    const v = ref.current as FrameVideo | null
    if (!v || !active) return
    let cancelled = false
    let raf = 0
    let timer = 0
    let vfc = 0
    const target = Math.max(lo, FIRST)
    const atStart = () => v.paused && v.currentTime <= target + FRAME * 1.5
    const seek = (t: number, retry: boolean) => {
      if (cancelled || !atStart()) return
      let painted = false
      if (v.requestVideoFrameCallback) vfc = v.requestVideoFrameCallback(() => (painted = true))
      v.currentTime = t
      if (retry) timer = window.setTimeout(() => !painted && seek(t + FRAME, false), RETRY_MS)
    }
    const start = () => {
      raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => seek(target, true))))
    }
    if (v.readyState >= 2) start()
    else v.addEventListener('loadeddata', start, { once: true })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      v.removeEventListener('loadeddata', start)
      if (vfc) v.cancelVideoFrameCallback?.(vfc)
    }
  }, [ref, active, lo, src])
}
