/**
 * Paint the first frame: some browsers (Safari, Chrome on a cold load) keep the box black until the video seeks once
 * with data loaded, and a clip that starts at 0 is never sought. Runs on `loadeddata` (a seek at `loadedmetadata`
 * can come before any frame and do nothing) and goes past half a frame (0.05 s), so it lands on a decoded frame.
 */
export function paintFirstFrame(v: HTMLVideoElement, lo = 0) {
  if (v.paused && v.currentTime < 0.05) v.currentTime = Math.max(lo, 0.05)
}
