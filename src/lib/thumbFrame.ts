/**
 * Organize thumbnails on iPhone (2026-12-01): iOS Safari often gives a canvas a black or empty frame from a video that
 * has not decoded yet (HEVC/HDR from the photo picker), so the box stayed empty. Pure helpers, node-tested.
 */

/** True when an RGBA sample is (almost) all black or transparent: the frame was not decoded yet. */
export function isBlankFrame(rgba: ArrayLike<number>, threshold = 8): boolean {
  let lit = 0
  let px = 0
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    px++
    if (rgba[i + 3] > 0 && Math.max(rgba[i], rgba[i + 1], rgba[i + 2]) > threshold) lit++
  }
  // A real frame of a climbing wall has some light pixels; allow a few stray ones.
  return px === 0 || lit / px < 0.02
}

/**
 * What to try for attempt n (0-based): a canvas frame at 45 % (past the walk-up), then near the start, then the
 * browser's own frame (a muted <video> at #t=0.1, which Safari paints without a canvas).
 */
export type ThumbTry = { kind: 'canvas'; at: number } | { kind: 'video'; t: number }
export function thumbTry(n: number): ThumbTry {
  if (n === 0) return { kind: 'canvas', at: 0.45 }
  if (n === 1) return { kind: 'canvas', at: 0.1 }
  return { kind: 'video', t: 0.1 }
}
/** Wait before the next try, so a busy phone (picker export, upload compression) can settle. */
export const THUMB_RETRY_MS = 1200
