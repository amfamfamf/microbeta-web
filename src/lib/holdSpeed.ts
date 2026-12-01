/** Press this long (ms) on a side of the video to play at 2×; a shorter press is a tap. */
export const HOLD_MS = 300
/** Moving this far (px) before the hold starts cancels it (the feed or tip swipe takes the gesture). */
export const HOLD_SLOP_PX = 10
export const HOLD_RATE = 2
/** Hold zones: the outer share of the video's width on each side. */
export const HOLD_ZONE = 0.3

/** What the controller needs from the video (an HTMLVideoElement fits). */
export interface HoldVideo {
  paused: boolean
  playbackRate: number
  pause(): void
}

export interface HoldDeps {
  video: () => HoldVideo | null
  /** Start playback (the player's own play, which handles the end of the play window). */
  play: (v: HoldVideo) => void
  onChange: (held: boolean) => void
  setTimer?: (fn: () => void, ms: number) => number
  clearTimer?: (id: number) => void
}

type State =
  | { phase: 'idle' }
  | { phase: 'pending'; id: number; x: number; y: number; timer: number }
  | { phase: 'held'; id: number; prevRate: number; wasPaused: boolean }

/** Is x (px from the video's left edge) in a hold zone of a video `width` px wide? */
export const inHoldZone = (x: number, width: number) => x < width * HOLD_ZONE || x > width * (1 - HOLD_ZONE)

/**
 * "Hold for 2×" (2026-12-01, TikTok style): a press held HOLD_MS on a side of the video plays at 2× until release,
 * then restores the previous rate and the playing/paused state from before the hold (a paused video plays for the
 * hold and pauses again). Moving more than HOLD_SLOP_PX before the hold starts cancels it, so swipes work as before.
 * `up` says whether the gesture was a hold, so the caller can swallow the click that follows.
 */
export class HoldSpeed {
  private s: State = { phase: 'idle' }
  private readonly setTimer: (fn: () => void, ms: number) => number
  private readonly clearTimer: (id: number) => void
  private readonly deps: HoldDeps

  constructor(deps: HoldDeps) {
    this.deps = deps
    this.setTimer = deps.setTimer ?? ((fn, ms) => window.setTimeout(fn, ms))
    this.clearTimer = deps.clearTimer ?? ((id) => window.clearTimeout(id))
  }

  get held() {
    return this.s.phase === 'held'
  }

  down(id: number, x: number, y: number) {
    if (this.s.phase !== 'idle') return
    const timer = this.setTimer(() => this.start(id), HOLD_MS)
    this.s = { phase: 'pending', id, x, y, timer }
  }

  /** Returns true when the move belongs to a running hold (the caller stops it from reaching swipes or the feed). */
  move(id: number, x: number, y: number): boolean {
    const s = this.s
    if (s.phase === 'pending' && s.id === id && Math.hypot(x - s.x, y - s.y) > HOLD_SLOP_PX) this.reset()
    return this.s.phase === 'held' && this.s.id === id
  }

  /** Release. Returns true when it ended a hold (not a tap). */
  up(id: number): boolean {
    const s = this.s
    if (s.phase === 'pending' && s.id === id) this.reset()
    else if (s.phase === 'held' && s.id === id) {
      this.end()
      return true
    }
    return false
  }

  /** pointercancel, the tab hidden, the video unmounted: end any hold. */
  cancel() {
    if (this.s.phase === 'held') this.end()
    else this.reset()
  }

  private start(id: number) {
    const s = this.s
    const v = this.deps.video()
    if (s.phase !== 'pending' || s.id !== id || !v) return this.reset()
    this.s = { phase: 'held', id, prevRate: v.playbackRate, wasPaused: v.paused }
    v.playbackRate = HOLD_RATE
    if (v.paused) this.deps.play(v)
    this.deps.onChange(true)
  }

  private end() {
    const s = this.s
    this.s = { phase: 'idle' }
    if (s.phase !== 'held') return
    const v = this.deps.video()
    if (v) {
      v.playbackRate = s.prevRate
      if (s.wasPaused && !v.paused) v.pause()
    }
    this.deps.onChange(false)
  }

  private reset() {
    if (this.s.phase === 'pending') this.clearTimer(this.s.timer)
    this.s = { phase: 'idle' }
  }
}
