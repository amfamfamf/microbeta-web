import { type Cue, type FeaturesJson, type LimbName, type Point, type ResultJson } from './types'
import { apply, boxPath, reproject, wallAt } from './wall'

/**
 * Overlay colors from the Mono ice design system (DESIGN.md, tokens --ov-*).
 * They never change with the theme. Line style differs as well as color, for color-blind users.
 */
export const COLORS = {
  bone: '#FFFFFF', // --ov-skel
  joint: '#FFFFFF',
  outline: '#06283A', // --ov-outline
  cog: '#8EE3FF', // --ov-cog
  cogPath: '142,227,255',
  cogGlow: 'rgba(142,227,255,0.9)',
  plumb: 'rgba(142,227,255,0.95)',
  reach: '#FFFFFF', // --ov-reach
  target: '#FFFFFF',
  tapped: '#8EE3FF',
  labelBg: 'rgba(6,40,58,0.8)',
  label: '#FFFFFF',
  font: 'Barlow, "Helvetica Neue", Arial, sans-serif',
}

const MIN_SCORE = 0.3

/** Face points (nose, eyes, ears, top of head) are not drawn: no rule uses them and they clutter the head. */
const HIDDEN = new Set(['nose', 'l_eye', 'r_eye', 'l_ear', 'r_ear', 'head'])

/**
 * Optional layers. The skeleton and the center of gravity (COG) always show; the rest show only when
 * the selected cue is about them, so the screen shows one idea at a time.
 */
export type Layer = 'plumb' | 'reach' | 'elbow' | 'knee' | 'hip'

const CATEGORY_LAYERS: Record<string, Layer[]> = {
  Swing: ['plumb'],
  'Barn-door': ['plumb'],
  'Body position': ['plumb'],
  Hips: ['plumb', 'hip'],
  Feet: ['plumb'],
  Tension: ['knee'],
  Arms: ['elbow'],
  Coordination: ['elbow', 'knee'],
  Reach: ['reach'],
  Timing: ['reach'],
  Commitment: ['reach'],
  Compression: ['reach', 'hip'],
  Mantle: ['reach'],
  Head: ['reach'],
  'Load direction': ['reach'],
  Dyno: ['reach'],
}
const EVIDENCE_LAYERS: [string, Layer][] = [
  ['elbow_angle', 'elbow'],
  ['knee_angle', 'knee'],
  ['hip_angle', 'hip'],
]

export function layersFor(cue: Cue | undefined): Set<Layer> {
  if (!cue) return new Set<Layer>(['plumb', 'reach'])
  const out = new Set<Layer>(CATEGORY_LAYERS[cue.category] ?? ['reach'])
  for (const [key, layer] of EVIDENCE_LAYERS) if (cue.evidence?.[key] != null) out.add(layer)
  return out
}

/** Joint angles: [first, vertex, last] keypoint names per side. Hip = thigh-to-torso (neck–hip–knee). */
const ANGLES: Record<'elbow' | 'knee' | 'hip', [string, string, string][]> = {
  elbow: [['l_shoulder', 'l_elbow', 'l_wrist'], ['r_shoulder', 'r_elbow', 'r_wrist']],
  knee: [['l_hip', 'l_knee', 'l_ankle'], ['r_hip', 'r_knee', 'r_ankle']],
  hip: [['neck', 'l_hip', 'l_knee'], ['neck', 'r_hip', 'r_knee']],
}
const EVENT_LABEL: Record<string, string> = {
  foot_cut: 'Foot cut',
  release: 'Release',
  catch: 'Catch',
  foot_place: 'Foot placed',
  deadpoint: 'Deadpoint',
  dyno: 'Dyno',
}

export function frameAt(time: number, f: FeaturesJson): number {
  const n = f.keypoints.length
  if (!n) return 0
  // Frame i is on screen from i/fps until (i+1)/fps, so floor, not round. The small epsilon absorbs float error
  // in the browser's frame timestamps (30.99999 must read as frame 31).
  return Math.max(0, Math.min(n - 1, Math.floor(time * f.fps + 0.01)))
}

function hasContact(f: FeaturesJson, limb: LimbName, i: number): boolean {
  return Boolean(f.contacts[limb]?.[i])
}

/** Is frame `i` in the window around the fall where the reach vector is useful? */
function nearFall(r: ResultJson, f: FeaturesJson, i: number): boolean {
  if (!r.fall) return false
  const before = Math.round(f.fps * 1.0)
  const after = Math.round(f.fps * 0.3)
  return i >= r.fall.frame - before && i <= r.fall.drop_frame + after
}

/** The hand that is reaching: a hand that is off the wall, closest to the target. */
function reachingHand(f: FeaturesJson, target: Point, i: number): Point | null {
  let best: Point | null = null
  let bestD = Infinity
  let bestOff = false
  for (const limb of ['l_hand', 'r_hand'] as const) {
    const p = f.limbs[limb]?.[i]
    if (!p) continue
    const off = !hasContact(f, limb, i)
    const d = Math.hypot(p[0] - target[0], p[1] - target[1])
    // Prefer a hand that is off the wall; tie-break on distance.
    if ((off && !bestOff) || (off === bestOff && d < bestD)) {
      best = p
      bestD = d
      bestOff = off
    }
  }
  return best
}

function arrow(ctx: CanvasRenderingContext2D, from: Point, to: Point, head: number) {
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0])
  ctx.beginPath()
  ctx.moveTo(from[0], from[1])
  ctx.lineTo(to[0], to[1])
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(to[0], to[1])
  ctx.lineTo(to[0] - head * Math.cos(ang - 0.45), to[1] - head * Math.sin(ang - 0.45))
  ctx.lineTo(to[0] - head * Math.cos(ang + 0.45), to[1] - head * Math.sin(ang + 0.45))
  ctx.closePath()
  ctx.fill()
}

/**
 * Draw the overlay for frame `i`. The context must already be scaled so that
 * one unit = one pixel of video.mp4 (the coordinate space of features.json).
 * `unit` = how many video pixels one CSS pixel covers, to keep lines a steady width on screen.
 */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  f: FeaturesJson,
  r: ResultJson,
  i: number,
  unit: number,
  layers: Set<Layer> = new Set(['plumb', 'reach']),
) {
  const lw = (px: number) => px * unit
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Base of support is computed for the rules (contacts) but never drawn.
  const cog = f.cog[i]

  // Holds are in reference (first-frame) coordinates; move them with the camera (v1.6 wall_transform).
  const W = wallAt(f, i)

  // Hold the user tapped (v1.1): solid outline just outside the hold box.
  const tappedId = r.holds?.tapped_id
  if (layers.has('reach') && tappedId != null) {
    const h = r.holds?.holds.find((x) => x.id === tappedId)
    if (h) {
      ctx.strokeStyle = COLORS.tapped
      ctx.lineWidth = lw(2.5)
      boxPath(ctx, W, h, lw(4))
      ctx.stroke()
    }
  }

  // Target hold + reach vector near the fall.
  const t = r.target_hold
  if (layers.has('reach') && t) {
    const near = nearFall(r, f, i)
    ctx.globalAlpha = near ? 1 : 0.5
    ctx.strokeStyle = COLORS.outline
    ctx.lineWidth = lw(6)
    boxPath(ctx, W, t)
    ctx.stroke()
    ctx.strokeStyle = COLORS.target
    ctx.lineWidth = lw(3.5)
    ctx.stroke()
    ctx.globalAlpha = 1
    if (near) {
      const center = apply(W, [t.x, t.y]) // hold x, y is already the center
      const hand = reachingHand(f, center, i)
      if (hand) {
        ctx.strokeStyle = COLORS.outline
        ctx.fillStyle = COLORS.outline
        ctx.lineWidth = lw(5.5)
        arrow(ctx, hand, center, lw(13))
        ctx.strokeStyle = COLORS.reach
        ctx.fillStyle = COLORS.reach
        ctx.lineWidth = lw(3)
        arrow(ctx, hand, center, lw(12))
      }
    }
  }

  // Skeleton.
  const kp = f.keypoints[i]
  const hidden = (j: number) => HIDDEN.has(f.keypoint_names[j])
  if (kp) {
    ctx.beginPath()
    for (const [a, b] of f.edges) {
      const pa = kp[a]
      const pb = kp[b]
      if (hidden(a) || hidden(b)) continue
      if (!pa || !pb || pa[2] < MIN_SCORE || pb[2] < MIN_SCORE) continue
      ctx.moveTo(pa[0], pa[1])
      ctx.lineTo(pb[0], pb[1])
    }
    ctx.strokeStyle = COLORS.outline
    ctx.lineWidth = lw(5)
    ctx.stroke()
    ctx.strokeStyle = COLORS.bone
    ctx.lineWidth = lw(2.5)
    ctx.stroke()
    ctx.fillStyle = COLORS.joint
    ctx.strokeStyle = COLORS.outline
    ctx.lineWidth = lw(1.25)
    kp.forEach((p, j) => {
      if (!p || p[2] < MIN_SCORE || hidden(j)) return
      ctx.beginPath()
      ctx.arc(p[0], p[1], lw(2.75), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })
    for (const joint of ['elbow', 'knee', 'hip'] as const) {
      if (!layers.has(joint)) continue
      for (const names of ANGLES[joint]) {
        // Hips sit close together: push each hip label sideways, away from the other hip.
        const other = joint === 'hip' ? (names[1] === 'l_hip' ? 'r_hip' : 'l_hip') : undefined
        drawAngle(ctx, f, kp, names, lw, other)
      }
    }
  }

  // COG path (last ~1 s, fading), plumb line, COG dot. Older points are re-projected into this frame,
  // so the trail stays where it was on the wall when the camera moves.
  const span = Math.round(f.fps)
  for (let j = Math.max(1, i - span); j <= i; j++) {
    const a0 = f.cog[j - 1]
    const b0 = f.cog[j]
    if (!a0 || !b0) continue
    const a = reproject(f, a0, j - 1, i)
    const b = reproject(f, b0, j, i)
    const age = (i - j) / span
    ctx.strokeStyle = `rgba(${COLORS.cogPath},${(1 - age) * 0.9})`
    ctx.lineWidth = lw(3)
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
  }
  if (cog && layers.has('plumb')) {
    ctx.strokeStyle = COLORS.plumb
    ctx.lineWidth = lw(1.5)
    ctx.setLineDash([lw(5), lw(5)])
    ctx.beginPath()
    ctx.moveTo(cog[0], cog[1])
    ctx.lineTo(cog[0], f.height)
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (cog) {
    ctx.save()
    ctx.shadowColor = COLORS.cogGlow
    ctx.shadowBlur = lw(10)
    ctx.fillStyle = COLORS.cog
    ctx.beginPath()
    ctx.arc(cog[0], cog[1], lw(7), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = COLORS.outline
    ctx.lineWidth = lw(2)
    ctx.stroke()
  }

  // Event label for ~0.4 s after each event.
  const ev = f.events.find((e) => i >= e.frame && i - e.frame < f.fps * 0.4)
  if (ev) {
    const label = EVENT_LABEL[ev.kind] ?? ev.kind
    ctx.font = `600 ${lw(15)}px ${COLORS.font}`
    const w = ctx.measureText(label).width + lw(16)
    ctx.fillStyle = COLORS.labelBg
    ctx.beginPath()
    ctx.roundRect(lw(10), lw(10), w, lw(26), lw(8))
    ctx.fill()
    ctx.fillStyle = COLORS.label
    ctx.textBaseline = 'middle'
    ctx.fillText(label, lw(18), lw(23))
  }
}

type Kp = NonNullable<FeaturesJson['keypoints'][number]>

/** Arc at the joint plus a label such as "112°" (180° = straight), placed outside the angle. */
function drawAngle(
  ctx: CanvasRenderingContext2D,
  f: FeaturesJson,
  kp: Kp,
  [na, nb, nc]: [string, string, string],
  lw: (px: number) => number,
  awayFrom?: string,
) {
  const pt = (n: string) => {
    const p = kp[f.keypoint_names.indexOf(n)]
    return p && p[2] >= MIN_SCORE ? p : null
  }
  const a = pt(na)
  const b = pt(nb)
  const c = pt(nc)
  if (!a || !b || !c) return
  const a1 = Math.atan2(a[1] - b[1], a[0] - b[0])
  const a2 = Math.atan2(c[1] - b[1], c[0] - b[0])
  let d = a2 - a1
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  const deg = Math.round(Math.abs((d * 180) / Math.PI))
  const rad = lw(16)
  ctx.strokeStyle = COLORS.outline
  ctx.lineWidth = lw(4.5)
  ctx.beginPath()
  ctx.arc(b[0], b[1], rad, a1, a1 + d, d < 0)
  ctx.stroke()
  ctx.strokeStyle = COLORS.cog
  ctx.lineWidth = lw(2.5)
  ctx.stroke()
  // Label on the far side of the bisector, away from the limbs.
  const away = awayFrom ? pt(awayFrom) : null
  const mid = away ? (b[0] >= away[0] ? 0 : Math.PI) : a1 + d / 2 + Math.PI
  const lx = b[0] + Math.cos(mid) * lw(away ? 40 : 30)
  const ly = b[1] + Math.sin(mid) * lw(away ? 40 : 30)
  const label = `${deg}°`
  ctx.font = `600 ${lw(13)}px ${COLORS.font}`
  const w = ctx.measureText(label).width + lw(10)
  ctx.fillStyle = COLORS.labelBg
  ctx.beginPath()
  ctx.roundRect(lx - w / 2, ly - lw(10), w, lw(20), lw(10))
  ctx.fill()
  ctx.fillStyle = COLORS.label
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, lx, ly + lw(0.5))
  ctx.textAlign = 'start'
}
