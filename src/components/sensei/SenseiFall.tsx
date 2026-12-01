import { useEffect, useMemo, useRef } from 'react'
import { fallSvg } from './fallSvg'
import { nextPrefix, reducedMotion, runClock, setA, show, svgEl } from './runtime'

/** The fall plays once, then stops on this rest frame: landed, hat fixed, eyes open. */
export const FALL_END = 4.9

type Pt = { x: number; y: number }
type Limb = {
  out: SVGElement
  fill: SVGElement
  end: SVGElement
  from: Pt
  side: number
  bend: number
  hold: Pt
  release: number
  foot?: boolean
  keys: [number, number, number][]
  releaseLocal: Pt
}

const LOOP_END = FALL_END
const HANG = { x: 200, y: 170 } // head position while on the wall
const LAND_Y = 362 // head position when sitting on the pad
const PAD_TOP = 452
const clamp = (u: number) => Math.max(0, Math.min(1, u))
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const smooth = (u: number) => u * u * (3 - 2 * u)
/** Smooth keyframes: [[t, v], ...]. */
const kf = (t: number, keys: [number, number][]) => {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i]
    const [t1, v1] = keys[i + 1]
    if (t <= t1) return v0 + (v1 - v0) * smooth((t - t0) / (t1 - t0))
  }
  return keys[keys.length - 1][1]
}

/** Body path through the whole gag. */
function bodyAt(t: number) {
  let y: number
  let rot: number
  if (t < 1.35) {
    y = HANG.y
    rot = t < 1.1 ? 1.5 * Math.sin(t * 3) : kf(t, [[1.1, 1.5 * Math.sin(3.3)], [1.32, 8]])
  } else if (t < 1.85) {
    const s = (t - 1.35) / 0.5
    y = HANG.y + (LAND_Y - HANG.y) * s * s // gravity
    rot = kf(t, [[1.35, 8], [1.6, -7], [1.85, 2]])
  } else {
    y = kf(t, [[1.85, LAND_Y], [2.05, LAND_Y], [2.2, LAND_Y - 24], [2.36, LAND_Y], [2.44, LAND_Y - 6], [2.52, LAND_Y]])
    rot = t < 2.6 ? kf(t, [[1.85, 2], [2.0, 0]]) : t < 3.6 ? 4 * Math.sin((t - 2.6) * 6) * (1 - seg(t, 3.3, 3.6)) : 0
  }
  const sy = kf(t, [[0, 1], [1.4, 1], [1.6, 1.07], [1.84, 1.07], [1.86, 1], [1.95, 0.7], [2.08, 1.08], [2.22, 1], [2.34, 1], [2.38, 0.86], [2.47, 1.04], [2.56, 1]])
  const pad = kf(t, [[1.85, 1], [1.95, 0.74], [2.1, 1.04], [2.22, 1], [2.36, 1], [2.4, 0.9], [2.5, 1]])
  y += (1 - pad) * 46 // ride the pad down as it compresses
  return { x: HANG.x, y, rot, sy, sx: 1 + (1 - sy) * 0.9, pad }
}
type Body = ReturnType<typeof bodyAt>
/** Screen -> sensei local (before release, scale is 1). */
const toLocal = (b: Body, p: Pt): Pt => {
  const dx = p.x - b.x
  const dy = p.y - b.y
  const r = (-b.rot * Math.PI) / 180
  return { x: dx * Math.cos(r) - dy * Math.sin(r), y: dx * Math.sin(r) + dy * Math.cos(r) }
}

/** Builds the dynamic parts of the scene in `svg` and returns frame(t) (the source's frame, ported as is). */
function buildFall(svg: SVGSVGElement, p: string) {
  const $ = (id: string) => svg.querySelector<SVGElement>(`#${p}${id}`)!
  const limbsG = $('limbs')
  const senseiG = $('sensei')
  const mkLimb = () => ({
    out: svgEl('path', { stroke: 'var(--ss-figure-line)', 'stroke-width': 17 }, limbsG),
    fill: svgEl('path', { stroke: '#0A3E58', 'stroke-width': 11 }, limbsG),
  })
  const spec = (s: Omit<Limb, 'out' | 'fill' | 'end' | 'releaseLocal'>) => s as Limb
  const L = {
    AL: spec({ from: { x: -15, y: 42 }, side: -1, bend: 7, hold: { x: 152, y: 192 }, release: 1.35,
      keys: [[1.47, -56, -6], [1.85, -56, -6], [1.95, -54, 50], [2.5, -54, 50], [2.7, -32, 66]] }),
    AR: spec({ from: { x: 15, y: 42 }, side: 1, bend: 7, hold: { x: 248, y: 182 }, release: 1.1,
      keys: [[1.22, 56, -6], [1.85, 56, -6], [1.95, 54, 50], [2.5, 54, 50], [2.7, 32, 66], [3.6, 32, 66], [3.75, 50, 6], [4.5, 50, 6], [4.7, 32, 66]] }),
    LL: spec({ from: { x: -10, y: 68 }, side: -1, bend: 6, hold: { x: 170, y: 274 }, release: 1.35, foot: true,
      keys: [[1.5, -36, 88], [1.85, -36, 88], [1.95, -44, 84], [2.5, -44, 84], [2.7, -28, 90]] }),
    LR: spec({ from: { x: 10, y: 68 }, side: 1, bend: 6, hold: { x: 230, y: 266 }, release: 1.25, foot: true,
      keys: [[1.4, 36, 88], [1.85, 36, 88], [1.95, 44, 84], [2.5, 44, 84], [2.7, 28, 90]] }),
  }
  const limbs = Object.values(L)
  for (const l of limbs) Object.assign(l, mkLimb())
  for (const l of limbs) {
    if (l.foot) l.end = svgEl('ellipse', { rx: 9, ry: 6, fill: '#06283A', stroke: 'var(--ss-figure-line)', 'stroke-width': 2.5 }, limbsG)
  }
  // hands on top of the body
  for (const l of [L.AL, L.AR]) {
    l.end = svgEl('circle', { r: 9, fill: '#fde6d6', stroke: 'var(--ss-figure-line)', 'stroke-width': 2.5 })
    senseiG.insertBefore(l.end, $('sweat'))
  }
  for (const l of limbs) l.releaseLocal = toLocal(bodyAt(l.release), l.hold)

  const limbAt = (l: Limb, t: number, b: Body): Pt => {
    if (t < l.release) return toLocal(b, l.hold)
    const keys: [number, number, number][] = [[l.release, l.releaseLocal.x, l.releaseLocal.y], ...l.keys]
    const x = kf(t, keys.map((k) => [k[0], k[1]]))
    const y = kf(t, keys.map((k) => [k[0], k[2]]))
    let fx = 0
    let fy = 0
    if (t < 1.88) {
      const a = seg(t, l.release, l.release + 0.12)
      fx = Math.sin(t * 30 + l.side) * 5 * a
      fy = Math.cos(t * 26 + l.side * 2) * 4 * a
    }
    if (l === L.AR && t > 3.75 && t < 4.5) fx += Math.sin(t * 14) * 7 // little "I'm ok" wave
    return { x: x + fx, y: y + fy }
  }
  const setLimb = (l: Limb, q: Pt) => {
    const a = l.from
    const mx = (a.x + q.x) / 2
    const my = (a.y + q.y) / 2
    const dx = q.x - a.x
    const dy = q.y - a.y
    const len = Math.hypot(dx, dy) || 1
    let px = (-dy / len) * l.bend
    let py = (dx / len) * l.bend
    if (px * l.side < 0) {
      px = -px
      py = -py
    }
    const d = `M${a.x},${a.y} Q${(mx + px).toFixed(1)},${(my + py).toFixed(1)} ${q.x.toFixed(1)},${q.y.toFixed(1)}`
    setA(l.out, 'd', d)
    setA(l.fill, 'd', d)
    if (l.foot) setA(l.end, 'transform', `translate(${(q.x + l.side * 3).toFixed(1)},${q.y.toFixed(1)}) rotate(${l.side * 12})`)
    else {
      setA(l.end, 'cx', q.x.toFixed(1))
      setA(l.end, 'cy', q.y.toFixed(1))
    }
  }

  // effects
  const dustG = $('dust')
  const dust = Array.from({ length: 10 }, () => svgEl('circle', { r: 4, opacity: 0 }, dustG))
  const starsG = $('stars')
  const stars = [0, 1, 2].map(() => svgEl('use', { href: `#${p}star` }, starsG))
  const eyeIds = ['eyesOpen', 'eyesShock', 'eyesSqueeze', 'eyesDizzy', 'eyesHappy']
  const eyes = eyeIds.map($)
  const hat = $('hat'), mouthO = $('mouthO'), spiralL = $('spiralL'), spiralR = $('spiralR')
  const sweat = $('sweat'), bang = $('bang'), heart = $('heart'), pad = $('pad'), shadow = $('shadow')

  return function frame(t: number) {
    const b = bodyAt(t)
    setA(senseiG, 'transform',
      `translate(${b.x},${b.y.toFixed(1)}) rotate(${b.rot.toFixed(2)}) translate(0,72) scale(${b.sx.toFixed(3)},${b.sy.toFixed(3)}) translate(0,-72)`)
    setA(senseiG, 'opacity', Math.min(seg(t, 0, 0.3), 1 - seg(t, 5.0, 5.35)).toFixed(2))

    for (const l of limbs) setLimb(l, limbAt(l, t, b))

    // hat: lifts off in the air, plops down late, ends crooked, then gets fixed
    const hatDy = kf(t, [[1.35, 0], [1.5, -14], [1.84, -16], [1.95, -4], [2.02, 5], [2.12, 0], [2.36, 0], [2.42, 3], [2.5, 0]])
    const hatRot = kf(t, [[1.35, 0], [1.6, -12], [1.84, 6], [2.1, 12], [3.55, 12], [3.75, 0]])
    setA(hat, 'transform', `translate(0,${hatDy.toFixed(1)}) rotate(${hatRot.toFixed(1)} 0 -10)`)

    // faces
    const face = t < 1.1 ? 0 : t < 1.86 ? 1 : t < 2.55 ? 2 : t < 3.6 ? 3 : t < 4.7 ? 4 : 0
    eyes.forEach((e, i) => show(e, i === face))
    show(mouthO, face === 1)
    if (face === 3) {
      const spin = (t * 540) % 360
      setA(spiralL, 'transform', `rotate(${spin} -16 15)`)
      setA(spiralR, 'transform', `rotate(${-spin} 16 15)`)
    }

    // sweat drop while straining, "!" on the slip
    const sw = seg(t, 0.45, 0.6) * (1 - seg(t, 1.0, 1.1))
    setA(sweat, 'opacity', sw.toFixed(2))
    setA(sweat, 'transform', `translate(46,${(-4 + seg(t, 0.45, 1.1) * 10).toFixed(1)})`)
    const bg = seg(t, 1.1, 1.18) * (1 - seg(t, 1.6, 1.75))
    setA(bang, 'opacity', bg.toFixed(2))
    setA(bang, 'transform', `translate(58,-66) scale(${(0.4 + 0.6 * smooth(seg(t, 1.1, 1.2)) + 0.15 * Math.sin(seg(t, 1.1, 1.3) * Math.PI)).toFixed(2)})`)

    // dizzy stars orbiting the hat
    const starOn = seg(t, 2.55, 2.7) * (1 - seg(t, 3.4, 3.6))
    stars.forEach((s, i) => {
      const a = t * 5 + (i * 2 * Math.PI) / 3
      const depth = (Math.sin(a) + 1) / 2
      setA(s, 'opacity', (starOn * (0.5 + 0.5 * depth)).toFixed(2))
      if (starOn > 0) setA(s, 'transform', `translate(${(Math.cos(a) * 46).toFixed(1)},${(-52 + Math.sin(a) * 9).toFixed(1)}) scale(${(0.7 + 0.5 * depth).toFixed(2)})`)
    })

    // heart when he waves
    const ha = seg(t, 3.75, 4.6)
    setA(heart, 'opacity', (seg(t, 3.75, 3.85) * (1 - seg(t, 4.35, 4.6))).toFixed(2))
    setA(heart, 'transform', `translate(${(-52 + 5 * Math.sin(ha * 7)).toFixed(1)},${(-50 - ha * 30).toFixed(1)}) scale(${(0.6 + Math.min(ha * 4, 1) * 0.5).toFixed(2)})`)

    // crash pad squash, shadow, dust
    setA(pad, 'transform', `translate(0,496) scale(1,${b.pad.toFixed(3)}) translate(0,-496)`)
    const h = clamp((LAND_Y - b.y) / (LAND_Y - HANG.y))
    setA(shadow, 'rx', (46 - 26 * h).toFixed(1))
    setA(shadow, 'opacity', (0.22 - 0.14 * h).toFixed(2))
    setA(shadow, 'cy', (PAD_TOP + 1 + (1 - b.pad) * 46).toFixed(1))
    dust.forEach((d, i) => {
      const big = i < 6
      const t0 = big ? 1.86 : 2.38
      const a = seg(t, t0, t0 + (big ? 0.5 : 0.35))
      const side = i % 2 ? 1 : -1
      const n = big ? Math.floor(i / 2) : Math.floor((i - 6) / 2)
      const on = t > t0 && a < 1
      setA(d, 'opacity', on ? ((1 - a) * 0.95).toFixed(2) : 0)
      if (!on) return
      setA(d, 'cx', (200 + side * (34 + n * 16 + a * (big ? 30 : 16))).toFixed(1))
      setA(d, 'cy', (PAD_TOP - 2 - a * (big ? 12 : 6) - n * 2).toFixed(1))
      setA(d, 'r', ((big ? 4 : 3) + a * (big ? 5 : 3)).toFixed(1))
    })
  }
}

/**
 * My climbs empty card: the sensei slips off the wall, lands on the crash pad, sees stars, waves, and stops on a rest
 * frame (FALL_END). It plays once on mount and again from t=0 each time `replayKey` changes. With reduced motion it
 * shows the rest frame only. Inline SVG; colors come from the --ss-* tokens.
 * `from` / `to` (s): play only that part of the timeline, then call `onEnd` (homepage intro: the slip and the landing).
 */
export function SenseiFall({
  replayKey = 0,
  className,
  from = 0,
  to = LOOP_END,
  onEnd,
}: {
  replayKey?: number
  className?: string
  from?: number
  to?: number
  onEnd?: () => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const prefix = useMemo(() => nextPrefix('f'), [])
  const html = useMemo(() => ({ __html: fallSvg(prefix) }), [prefix])
  const frameRef = useRef<((t: number) => void) | null>(null)
  const endRef = useRef(onEnd)
  useEffect(() => {
    endRef.current = onEnd
  })

  useEffect(() => {
    const svg = ref.current!
    svg.innerHTML = html.__html // start clean, so a second mount (StrictMode) does not add the limbs twice
    frameRef.current = buildFall(svg, prefix)
    return () => {
      frameRef.current = null
    }
  }, [prefix, html])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    if (reducedMotion()) {
      frame(to)
      endRef.current?.()
      return
    }
    frame(from)
    return runClock(ref.current!, (e) => {
      const t = from + e
      if (t >= to) {
        frame(to)
        endRef.current?.()
        return false
      }
      frame(t)
      return true
    })
  }, [replayKey, from, to])

  return <svg ref={ref} className={className} viewBox="40 20 320 480" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={html} />
}
