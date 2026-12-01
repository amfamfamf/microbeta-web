import { useEffect, useMemo, useRef } from 'react'
import { climbSvg, type View } from './climbSvg'
import { nextPrefix, reducedMotion, runClock, setA, setS, show, svgEl } from './runtime'

const S = 22 // body rise per move
const H = 0.85 // seconds per move (one hand + opposite foot)
const REACH = 0.45 // share of a move spent reaching; rest is the pull-up
const SPAN = 22
const ROUTE = '#8EE3FF'
/**
 * Cropped tight around the sensei and the nearby route (2:3, like the slot), so at the loader's 112 px the sensei is
 * about 85 px tall. The sparks and the outer decor holds fall outside it.
 */
const VIEW: View = { x: 98, y: 115, w: 204, h: 306 }
const DECOR = ['var(--ss-decor)', 'var(--ss-decor-2)', 'var(--ss-decor)']

type Pt = { x: number; y: number }
type LimbPath = { out: SVGElement; fill: SVGElement }
const par = (k: number) => ((k % 2) + 2) % 2
const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2)
const clamp = (u: number) => Math.max(0, Math.min(1, u))

// Route holds in world space. Move k: even = left hand + right foot, odd = right hand + left foot.
const handHold = (k: number): Pt => {
  const s = par(k) ? 1 : -1
  return { x: s * (50 + 4 * Math.sin(k * 2.3)), y: -S * k + 18 }
}
const footHold = (k: number): Pt => {
  const s = par(k) ? -1 : 1
  return { x: s * (28 + 3 * Math.sin(k * 1.7)), y: -S * k + 66 }
}

/** Where a limb is (world space) at move k, progress u. */
function limbPos(holdFn: (k: number) => Pt, p: number, k: number, u: number, lift: number, side: number) {
  const m = par(k) === p ? k : k - 1
  if (m === k && u < REACH) {
    const r = ease(u / REACH)
    const a = holdFn(m - 2)
    const b = holdFn(m)
    const arc = Math.sin(Math.PI * r)
    return { x: a.x + (b.x - a.x) * r + side * arc * lift * 0.5, y: a.y + (b.y - a.y) * r - arc * lift, landed: null }
  }
  const landedAgo = m === k ? (u - REACH) * H : (u + 1 - REACH) * H
  return { ...holdFn(m), landed: landedAgo }
}

/** Builds the dynamic parts of the scene in `svg` and returns frame(t) (the source's frame, ported as is). */
function buildClimb(svg: SVGSVGElement, p: string) {
  const $ = (id: string) => svg.querySelector<SVGElement>(`#${p}${id}`)!
  // pools. A route slot's shape never changes (slot parity: jug, then chip), so its href is set once here.
  const routeG = $('route')
  const decorG = $('decor')
  const routePool = Array.from({ length: SPAN * 2 * 2 }, (_, i) =>
    svgEl('use', { fill: ROUTE, href: `#${p}${i % 2 ? 'chip' : 'jug'}` }, routeG))
  const decorPool = Array.from({ length: 60 }, () =>
    svgEl('use', { href: `#${p}blob`, stroke: 'var(--ss-decor-line)', 'stroke-width': 1.5, opacity: 0.55 }, decorG))

  // limbs
  const limbsG = $('limbs')
  const mkLimb = (): LimbPath => ({
    out: svgEl('path', { stroke: 'var(--ss-figure-line)', 'stroke-width': 17 }, limbsG),
    fill: svgEl('path', { stroke: '#0A3E58', 'stroke-width': 11 }, limbsG),
  })
  const legL = mkLimb(), legR = mkLimb(), armL = mkLimb(), armR = mkLimb()
  const shoe = () => svgEl('ellipse', { rx: 9, ry: 6, fill: '#06283A', stroke: 'var(--ss-figure-line)', 'stroke-width': 2.5 }, limbsG)
  const shoeL = shoe(), shoeR = shoe()
  const hand = () => svgEl('circle', { r: 9, fill: '#fde6d6', stroke: 'var(--ss-figure-line)', 'stroke-width': 2.5 }, limbsG)
  const handL = hand(), handR = hand()
  const chalkG = $('chalk')
  const puff = () => {
    const g = svgEl('g', { fill: 'var(--ss-dust)', stroke: 'var(--ss-decor-line)', 'stroke-width': 1.5 }, chalkG)
    svgEl('circle', { cx: -6, cy: -2, r: 4 }, g)
    svgEl('circle', { cx: 5, cy: -4, r: 5 }, g)
    svgEl('circle', { cx: 0, cy: 4, r: 3.5 }, g)
    return g
  }
  const puffL = puff(), puffR = puff()
  const bodyG = $('body'), hatG = $('hat'), eyesOpen = $('eyesOpen'), eyesHappy = $('eyesHappy')
  const heart = svgEl('path', {
    d: 'M0,4 C-10,-4 -8,-12 -3,-12 C-1,-12 0,-10 0,-9 C0,-10 1,-12 3,-12 C8,-12 10,-4 0,4 Z',
    fill: ROUTE, 'stroke-width': 2, 'stroke-linejoin': 'round', opacity: 0,
    style: 'filter:drop-shadow(0 0 4px rgba(142,227,255,.9));stroke:var(--ss-figure-line)',
  }, $('hearts'))
  // hands sit on top of the body so the grip on the hold reads clearly
  for (const h of [handL, handR]) bodyG.parentNode!.insertBefore(h, chalkG)

  const setLimb = (l: LimbPath, ax: number, ay: number, bx: number, by: number, side: number, bend: number) => {
    const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1
    let px = (-dy / len) * bend
    let py = (dx / len) * bend
    if (px * side < 0) {
      px = -px
      py = -py
    }
    const d = `M${ax.toFixed(1)},${ay.toFixed(1)} Q${(mx + px).toFixed(1)},${(my + py).toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`
    setA(l.out, 'd', d)
    setA(l.fill, 'd', d)
  }

  return function frame(t: number) {
    const f = t / H, k = Math.floor(f), u = f - k
    const pull = ease(clamp((u - REACH) / (1 - REACH)))
    const bodyY = -S * (k + pull) // world y of head centre
    const toLocal = (q: Pt): Pt => ({ x: q.x, y: q.y - bodyY })
    const moveSide = par(k) ? 1 : -1
    const lean = u < REACH ? moveSide * 4 * Math.sin((Math.PI * u) / REACH) : 0
    const squash = 1 + 0.04 * Math.sin(Math.PI * clamp((u - REACH) / (1 - REACH)))
    setA(bodyG, 'transform', `translate(${lean.toFixed(2)},0) rotate(${(lean * 0.6).toFixed(2)} 0 40) scale(${(2 - squash).toFixed(3)},${squash.toFixed(3)})`)

    // route holds
    let i = 0
    for (let j = k - SPAN; j < k + SPAN; j++) {
      for (const [fn, jug, rot] of [[handHold, true, 25], [footHold, false, -15]] as const) {
        const h = toLocal(fn(j)), u2 = routePool[i++]
        const r = ((j * 47) % 60) - 30 + rot
        const dist = Math.max(0, Math.abs(h.y - 60) - 90)
        setA(u2, 'opacity', Math.max(0.12, 1 - dist / 70).toFixed(2))
        setA(u2, 'transform', `translate(${h.x.toFixed(1)},${(h.y + (jug ? 6 : 5)).toFixed(1)}) rotate(${r})`)
      }
    }
    // off-route decor holds, 70px rows
    const row0 = Math.floor(bodyY / 70) - 4
    let d = 0
    for (let r = row0; r < row0 + 12; r++) {
      for (let c = 0; c < 5; c++) {
        const seed = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453, rnd = seed - Math.floor(seed)
        const x = -140 + c * 70 + rnd * 30 - 15
        const hidden = Math.abs(x) < 95 && Math.abs(x) > 10
        const e = decorPool[d++]
        setA(e, 'opacity', hidden ? 0 : 1)
        if (hidden) continue
        const y = r * 70 + rnd * 40 - bodyY
        setS(e, 'fill', DECOR[(r * 5 + c + 100000) % DECOR.length])
        setA(e, 'transform', `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(rnd * 180).toFixed(0)}) scale(.9)`)
      }
    }

    // limbs (local space)
    const hl = limbPos(handHold, 0, k, u, 12, -1), hr = limbPos(handHold, 1, k, u, 12, 1)
    const fr = limbPos(footHold, 0, k, u, 8, 1), fl = limbPos(footHold, 1, k, u, 8, -1)
    const HL = toLocal(hl), HR = toLocal(hr), FL = toLocal(fl), FR = toLocal(fr)
    setLimb(legL, -10 + lean, 68, FL.x, FL.y, -1, 6)
    setLimb(legR, 10 + lean, 68, FR.x, FR.y, 1, 6)
    setLimb(armL, -15 + lean, 42, HL.x, HL.y, -1, 7)
    setLimb(armR, 15 + lean, 42, HR.x, HR.y, 1, 7)
    setA(shoeL, 'transform', `translate(${(FL.x - 3).toFixed(1)},${(FL.y - 1).toFixed(1)}) rotate(-12)`)
    setA(shoeR, 'transform', `translate(${(FR.x + 3).toFixed(1)},${(FR.y - 1).toFixed(1)}) rotate(12)`)
    setA(handL, 'cx', HL.x.toFixed(1))
    setA(handL, 'cy', HL.y.toFixed(1))
    setA(handR, 'cx', HR.x.toFixed(1))
    setA(handR, 'cy', HR.y.toFixed(1))

    // hat follow-through: lags on the pull, then settles
    const pullRaw = clamp((u - REACH) / (1 - REACH))
    setA(hatG, 'transform', `translate(0,${(4 * Math.sin(Math.PI * pullRaw)).toFixed(2)}) rotate(${(-lean * 0.8).toFixed(2)} 0 -10)`)
    // every 4th move: happy ^^ eyes and a little heart
    const happy = par(Math.floor(k / 2)) === 1 && par(k) === 1 && u > REACH
    show(eyesOpen, !happy)
    show(eyesHappy, happy)
    if (happy) {
      const a = (u - REACH) / (1 - REACH)
      setA(heart, 'opacity', Math.min(1, 4 * (1 - a)).toFixed(2))
      setA(heart, 'transform', `translate(${(44 + 6 * Math.sin(a * 6)).toFixed(1)},${(-52 - a * 30).toFixed(1)}) scale(${(0.6 + Math.min(a * 3, 1) * 0.5).toFixed(2)})`)
    } else setA(heart, 'opacity', 0)

    for (const [g, h] of [[puffL, hl], [puffR, hr]] as const) {
      if (h.landed !== null && h.landed < 0.45) {
        const a = h.landed / 0.45, q = toLocal(h)
        setA(g, 'opacity', ((1 - a) * 0.9).toFixed(2))
        setA(g, 'transform', `translate(${q.x.toFixed(1)},${(q.y - 4 - a * 6).toFixed(1)}) scale(${(0.6 + a * 1.1).toFixed(2)})`)
      } else setA(g, 'opacity', 0)
    }
  }
}

/**
 * Page and data loader: the sensei climbs an endless route, looping while it shows. With reduced motion it shows one
 * still frame. It pauses offscreen and in a hidden tab. Inline SVG; colors come from the --ss-* tokens.
 */
export function SenseiClimb({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const prefix = useMemo(() => nextPrefix('c'), [])
  const html = useMemo(() => ({ __html: climbSvg(prefix, VIEW) }), [prefix])

  useEffect(() => {
    const svg = ref.current!
    svg.innerHTML = html.__html // start clean, so a second mount (StrictMode) does not add the pools twice
    const frame = buildClimb(svg, prefix)
    if (reducedMotion()) {
      frame(H * 2 + REACH * H)
      return
    }
    return runClock(svg, (t) => {
      frame(t)
      return true
    })
  }, [prefix, html])

  return <svg ref={ref} className={className} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={html} />
}
