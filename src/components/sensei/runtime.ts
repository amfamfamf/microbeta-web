/** Shared plumbing for the Sendsei scenes (SenseiFall, SenseiClimb): SVG helpers and a pausable animation clock. */

const NS = 'http://www.w3.org/2000/svg'
let counter = 0
/** A unique id prefix per scene, so two scenes on a page never share <defs> ids. */
export const nextPrefix = (kind: string) => `ss${kind}${++counter}-`

/** Create an SVG element. A value written as `var(--…)` goes to the style (presentation attributes cannot use var()). */
export function svgEl(tag: string, attrs: Record<string, string | number>, parent?: Element | null): SVGElement {
  const e = document.createElementNS(NS, tag)
  for (const k in attrs) {
    const v = String(attrs[k])
    if (v.startsWith('var(')) e.style.setProperty(k, v)
    else e.setAttribute(k, v)
  }
  parent?.appendChild(e)
  return e
}

const last = new WeakMap<Element, Record<string, string>>()
/** setAttribute, skipped when the value did not change since the last write (most of a frame is unchanged). */
export function setA(e: Element, k: string, v: string | number) {
  const s = String(v)
  let m = last.get(e)
  if (!m) last.set(e, (m = {}))
  if (m[k] === s) return
  m[k] = s
  e.setAttribute(k, s)
}
/** Show or hide (style.display), with the same skip. */
export function show(e: Element, on: boolean) {
  const s = on ? '' : 'none'
  let m = last.get(e)
  if (!m) last.set(e, (m = {}))
  if (m['style.display'] === s) return
  m['style.display'] = s
  ;(e as SVGElement).style.display = s
}
/** A style property (e.g. fill: var(--…)), with the same skip. */
export function setS(e: Element, k: string, v: string) {
  let m = last.get(e)
  if (!m) last.set(e, (m = {}))
  if (m['style.' + k] === v) return
  m['style.' + k] = v
  ;(e as SVGElement).style.setProperty(k, v)
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * requestAnimationFrame clock for `el`: calls `frame(t)` with the seconds it has been visible. It runs only while
 * the element is on screen (IntersectionObserver) and the tab is visible; time does not pass while paused. `frame`
 * returns false to stop for good. Returns the cleanup (call on unmount).
 */
export function runClock(el: Element, frame: (t: number) => boolean): () => void {
  let raf = 0
  let onScreen = true
  let elapsed = 0
  let lastNow: number | null = null
  let done = false
  const active = () => !done && onScreen && document.visibilityState === 'visible'
  const tick = (now: number) => {
    raf = 0
    if (!active()) return
    if (lastNow != null) elapsed += Math.min(0.1, (now - lastNow) / 1000) // a stalled tab does not jump ahead
    lastNow = now
    if (!frame(elapsed)) {
      done = true
      return
    }
    raf = requestAnimationFrame(tick)
  }
  const update = () => {
    if (active()) {
      if (!raf) {
        lastNow = null
        raf = requestAnimationFrame(tick)
      }
    } else if (raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => {
    onScreen = es.some((e) => e.isIntersecting)
    update()
  }) : null
  io?.observe(el)
  document.addEventListener('visibilitychange', update)
  frame(0)
  update()
  return () => {
    done = true
    if (raf) cancelAnimationFrame(raf)
    io?.disconnect()
    document.removeEventListener('visibilitychange', update)
  }
}
