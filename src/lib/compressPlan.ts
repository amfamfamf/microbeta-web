/**
 * v1.26.1 phone-side compression: the decision part (pure, so node tests cover it). Storage takes at most 50 MB per
 * video; a phone films 1080p/4K at 60 fps (about 80–400 MB a minute), so most videos are re-encoded first.
 */

export const MB = 1024 * 1024
/** POST /uploads refuses `size_bytes` above this (400 too_large). */
export const SERVER_MAX_BYTES = 50 * MB
/** Already this small and at most 720p: upload the original as it is. */
export const KEEP_MAX_BYTES = 45 * MB
/** Output: short side 720 px (never larger than the source), 30 fps, H.264 at most 3.5 Mbps, AAC audio at 64 kbps. */
export const TARGET_SHORT_SIDE = 720
export const TARGET_FPS = 30
export const TARGET_BITRATE = 3_500_000
/** Audio (2026-12-01, was dropped): AAC at 64 kbps. The video bitrate leaves room for it inside the budget. */
export const AUDIO_BITRATE = 64_000
/** Aim the output at this size (5 MB under the server limit), with 6 % slack for encoder overshoot and the container. */
export const BUDGET_BYTES = 45 * MB
const SLACK = 0.94
const MIN_BITRATE = 1_000_000

/**
 * v1.27 (clips up to 3 minutes, still 50 MB): the video bitrate for a clip of `durationS` seconds, so video plus
 * audio (`AUDIO_BITRATE`) fit the budget. 3.5 Mbps up to about 99 s, then less (180 s → about 1.91 Mbps). Unknown
 * length → 3.5 Mbps (the size is checked after the encode).
 */
export function bitrateFor(durationS: number | null | undefined): number {
  if (!durationS || !(durationS > 0)) return TARGET_BITRATE
  const fit = Math.floor((BUDGET_BYTES * 8 * SLACK) / durationS) - AUDIO_BITRATE
  return Math.max(MIN_BITRATE, Math.min(TARGET_BITRATE, fit))
}

export type CompressPlan =
  /** Upload the original file. */
  | { do: 'keep'; why: 'small' | 'no-encoder' }
  /** Re-encode to this size (even numbers, aspect kept, display orientation). */
  | { do: 'encode'; width: number; height: number }
  /** Cannot upload: no encoder and too big. No Retry (it cannot help). */
  | { do: 'fail'; msg: string }

/** The size in decimal MB, as the phone's Photos and Files apps show it (86 669 668 bytes → 87). */
export const cantShrinkMsg = (bytes: number) =>
  `This video is ${Math.round(bytes / 1e6)} MB and this browser can't shrink it. Trim it, or film at 1080p.`

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

/** Output size for a display size: short side 720 (no upscaling), long side by aspect ratio, both even. */
export function targetSize(width: number, height: number): { width: number; height: number } {
  const short = Math.min(width, height)
  const scale = short > TARGET_SHORT_SIDE ? TARGET_SHORT_SIDE / short : 1
  return { width: even(width * scale), height: even(height * scale) }
}

/**
 * `width`/`height`: the video's display size (after rotation). `canEncode`: WebCodecs can decode this video and
 * encode H.264 at the target size.
 */
export function planCompress(v: { size: number; width: number; height: number; canEncode: boolean }): CompressPlan {
  if (Math.min(v.width, v.height) <= TARGET_SHORT_SIDE && v.size <= KEEP_MAX_BYTES) return { do: 'keep', why: 'small' }
  if (v.canEncode) return { do: 'encode', ...targetSize(v.width, v.height) }
  return noEncoder(v.size)
}

/** No encoder (or the encode failed): the original if storage takes it, else fail. */
export function noEncoder(size: number): CompressPlan {
  return size <= SERVER_MAX_BYTES ? { do: 'keep', why: 'no-encoder' } : { do: 'fail', msg: cantShrinkMsg(size) }
}
