/**
 * The one way to show a time to the user: m:ss, whole seconds. Use it only for display; seeking, cue jumps,
 * track dots and the fall mark keep exact times.
 */

function mss(whole: number): string {
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** A moment in the clip (playhead, cue, fall, evidence): rounded down, so 2.9 s reads 0:02. */
export function fmtClock(seconds: number): string {
  // The epsilon absorbs float error in frame times (3.0 stored as 2.9999999 must read 0:03).
  return mss(Math.max(0, Math.floor(seconds + 1e-6)))
}

/** A length (clip or play window): rounded to the nearest second, at least 0:01, so 3.8 s reads 0:04. */
export function fmtLength(seconds: number): string {
  return mss(Math.max(1, Math.round(seconds)))
}
