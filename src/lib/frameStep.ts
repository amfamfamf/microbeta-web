/** Frame stepping with the arrow keys (desktop). Pure helpers; ResultView owns the listener. */

/** How many frames one key press moves. */
export const STEP_FRAMES = 2

/** New playhead time after one press. dir is -1 (back) or 1 (forward). Clamped to 0 and the duration. */
export function stepTime(time: number, dir: -1 | 1, fps: number, duration: number, frames = STEP_FRAMES): number {
  const rate = fps > 0 ? fps : 30
  const next = time + (dir * frames) / rate
  const max = Number.isFinite(duration) && duration > 0 ? duration : 0
  return Math.max(0, Math.min(next, max))
}

export interface KeyLike {
  key: string
  defaultPrevented: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}
export interface TargetLike {
  tagName?: string
  isContentEditable?: boolean
  closest?: (sel: string) => unknown
}

/** −1 / 1 for a plain ArrowLeft / ArrowRight that nothing else handles, else 0. */
export function frameStepDir(e: KeyLike, target: TargetLike | null, dialogOpen: boolean): -1 | 0 | 1 {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return 0
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return 0
  if (dialogOpen) return 0
  if (target) {
    const tag = (target.tagName || '').toUpperCase()
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return 0
    // The scrubber (role=slider) and other widgets that own the arrows when focused.
    if (target.closest?.('[role="slider"], [contenteditable=""], [contenteditable="true"], dialog[open]')) return 0
  }
  return e.key === 'ArrowLeft' ? -1 : 1
}
