/** Pure helpers for the homepage carousel (scroll-snap row): which slide is showing, and where to scroll to. */

/** Index of the slide nearest the left edge, from the row's scrollLeft and the distance between two slide starts. */
export function slideIndex(scrollLeft: number, step: number, count: number): number {
  if (count <= 0 || step <= 0) return 0
  return clampIndex(Math.round(scrollLeft / step), count)
}

/** Keeps an index inside 0..count-1 (0 when there are no slides). */
export function clampIndex(i: number, count: number): number {
  if (count <= 0) return 0
  return Math.min(count - 1, Math.max(0, i))
}

/** The slide a key press moves to, or null when the key is not a carousel key. No wrap. */
export function keyTarget(key: string, current: number, count: number): number | null {
  if (key === 'ArrowRight') return clampIndex(current + 1, count)
  if (key === 'ArrowLeft') return clampIndex(current - 1, count)
  if (key === 'Home') return 0
  if (key === 'End') return clampIndex(count - 1, count)
  return null
}
