import { type Cue, type FeaturesJson, type Ghost, type GhostKind, type LimbName, type Point, type ResultJson } from './types'
import { apply, reproject, wallAt } from './wall'
import { angleVisible, boneState, FADED_ALPHA, jointState } from './jointConfidence'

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
  labelBg: 'rgba(6,40,58,0.8)',
  ghost: 'rgba(142,227,255,0.45)', // --ov-ghost (Ice 300 at 45%)
  ghostTag: '#8EE3FF', // --ov-ghost-tag: text and dashed edge of the ghost's label
  sender: 'rgba(255,181,71,0.6)', // --ov-sender (v1.22 sender ghost: warm amber at 60%)
  senderTag: '#FFB547', // --ov-sender-tag
  label: '#FFFFFF',
  font: 'Barlow, "Helvetica Neue", Arial, sans-serif',
}

export const MIN_SCORE = 0.3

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

/**
 * The reach arrow (hand → result.target_hold near the fall) is off by default (2026-11-30). With the hold tap gone the
 * target hold comes from color only, which was right on 2 of 23 falls, so the arrow mostly pointed at the wrong
 * place. The drawing code stays; set this to true to bring it back.
 */
export const REACH_LAYER_ON = false

export function layersFor(cue: Cue | undefined): Set<Layer> {
  const out = cue ? new Set<Layer>(CATEGORY_LAYERS[cue.category] ?? ['reach']) : new Set<Layer>(['plumb', 'reach'])
  if (cue) for (const [key, layer] of EVIDENCE_LAYERS) if (cue.evidence?.[key] != null) out.add(layer)
  if (!REACH_LAYER_ON) out.delete('reach')
  return out
}

/** Joint angles: [first, vertex, last] keypoint names per side. Hip = thigh-to-torso (neck–hip–knee). */
const ANGLES: Record<'elbow' | 'knee' | 'hip', [string, string, string][]> = {
  elbow: [['l_shoulder', 'l_elbow', 'l_wrist'], ['r_shoulder', 'r_elbow', 'r_wrist']],
  knee: [['l_hip', 'l_knee', 'l_ankle'], ['r_hip', 'r_knee', 'r_ankle']],
  hip: [['neck', 'l_hip', 'l_knee'], ['neck', 'r_hip', 'r_knee']],
}
const GHOST_KINDS: ReadonlySet<string> = new Set<GhostKind>(['to_target', 'dyno_drive', 'reach_closer', 'feet_stay'])

function usable(g: Ghost): boolean {
  return GHOST_KINDS.has(g.kind) && g.keypoints?.length > 0
}

/** True when the result has at least one ghost of a kind the web knows (shows the Ghost button). */
export function hasGhost(r: ResultJson): boolean {
  return r.ghosts?.some(usable) ?? false
}

/**
 * The ghosts that can show while attempt `attempt` plays. v1.12 ghosts (with `attempt`) belong to their attempt
 * (one per fall). v1.11 ghosts (no `attempt`) follow the open cue, as before.
 */
export function ghostsFor(r: ResultJson, attempt: number, openCue: number): Ghost[] {
  return (r.ghosts ?? []).filter(
    (g) => usable(g) && (g.attempt != null ? g.attempt === attempt : g.cue_index === openCue),
  )
}

/** The ghost to draw at frame `frame`: the one whose start_frame..end_frame holds it. */
export function ghostAt(ghosts: Ghost[], frame: number): Ghost | null {
  return ghosts.find((g) => frame >= g.start_frame && frame <= g.end_frame) ?? null
}

/**
 * Ghost for frame `i`: dashed bones, hollow joints, a hollow COG ring, all ice at 45%, no face points, no outline,
 * so it never reads as the climber. Returns where to put its label (above its head), or null when nothing is drawn.
 */
function drawGhost(
  ctx: CanvasRenderingContext2D,
  f: FeaturesJson,
  g: Ghost,
  i: number,
  lw: (px: number) => number,
  color: string = COLORS.ghost,
): Point | null {
  if (i < g.start_frame || i > g.end_frame) return null
  const kp = g.keypoints[i - g.start_frame]
  if (!kp) return null
  const hidden = (j: number) => HIDDEN.has(f.keypoint_names[j])
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw(2.5)
  ctx.setLineDash([lw(6), lw(5)])
  ctx.beginPath()
  for (const [a, b] of f.edges) {
    const pa = kp[a]
    const pb = kp[b]
    if (hidden(a) || hidden(b) || !pa || !pb) continue
    ctx.moveTo(pa[0], pa[1])
    ctx.lineTo(pb[0], pb[1])
  }
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = lw(1.5)
  let top: Point | null = null
  kp.forEach((p, j) => {
    if (!p) return
    if (!top || p[1] < top[1]) top = p
    if (hidden(j)) return
    ctx.beginPath()
    ctx.arc(p[0], p[1], lw(3), 0, Math.PI * 2)
    ctx.stroke()
  })
  const c = g.cog[i - g.start_frame]
  if (c) {
    ctx.lineWidth = lw(2)
    ctx.beginPath()
    ctx.arc(c[0], c[1], lw(7), 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
  const head = kp[f.keypoint_names.indexOf('head')] ?? kp[f.keypoint_names.indexOf('nose')] ?? top
  return head
}

/** Small tag with the ghost's label just above its head: ice text and a dashed ice edge on the dark label fill. */
function drawGhostTag(
  ctx: CanvasRenderingContext2D,
  f: FeaturesJson,
  at: Point,
  text: string,
  lw: (px: number) => number,
  color: string = COLORS.ghostTag,
) {
  ctx.font = `600 ${lw(13)}px ${COLORS.font}`
  const w = ctx.measureText(text).width + lw(14)
  const h = lw(22)
  const x = Math.max(lw(4), Math.min(at[0] - w / 2, f.width - w - lw(4)))
  const y = Math.max(lw(4), at[1] - lw(18) - h)
  ctx.save()
  ctx.fillStyle = COLORS.labelBg
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, lw(8))
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = lw(1)
  ctx.setLineDash([lw(3), lw(2)])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + w / 2, y + h / 2 + lw(0.5))
  ctx.restore()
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
  layers: Set<Layer> = new Set(REACH_LAYER_ON ? ['plumb', 'reach'] : ['plumb']),
  ghost: Ghost | null = null,
  /** v1.22: the sender ghost (your send mapped onto this clip), amber, labelled "Sender". */
  sender: Ghost | null = null,
  /** v1.30 (experimental): the sender's COG line (this frame's pixels) and, near the parting touch, both holds. */
  align: SenderAlign | null = null,
) {
  const lw = (px: number) => px * unit
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Base of support is computed for the rules (contacts) but never drawn.
  const cog = f.cog[i]

  // Holds are in reference (first-frame) coordinates; move them with the camera (v1.6 wall_transform).
  const W = wallAt(f, i)

  // Reach vector near the fall: moving hand → target hold center. The hold itself is not outlined.
  const t = r.target_hold
  if (layers.has('reach') && t && nearFall(r, f, i)) {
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

  // Ghost (suggested movement) under the real skeleton, so the climber always reads on top.
  const ghostAt = ghost ? drawGhost(ctx, f, ghost, i, lw) : null
  const senderAt = sender ? drawGhost(ctx, f, sender, i, lw, COLORS.sender) : null

  // Skeleton.
  const kp = f.keypoints[i]
  const hidden = (j: number) => HIDDEN.has(f.keypoint_names[j])
  if (kp) {
    // Low-confidence (score < 0.33) bones and joints are faded; null (hidden) ones are skipped.
    const prevAlpha = ctx.globalAlpha
    for (const state of ['faded', 'full'] as const) {
      ctx.globalAlpha = prevAlpha * (state === 'faded' ? FADED_ALPHA : 1)
      ctx.beginPath()
      for (const [a, b] of f.edges) {
        if (hidden(a) || hidden(b)) continue
        if (boneState(kp[a], kp[b]) !== state) continue
        const pa = kp[a]!
        const pb = kp[b]!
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
        if (!p || hidden(j) || jointState(p) !== state) return
        ctx.beginPath()
        ctx.arc(p[0], p[1], lw(2.75), 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      })
    }
    ctx.globalAlpha = prevAlpha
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

  if (align) drawSenderAlign(ctx, align, W, lw)

  if (ghost && ghostAt) drawGhostTag(ctx, f, ghostAt, ghost.label, lw)
  if (sender && senderAt) drawGhostTag(ctx, f, senderAt, 'Sender', lw, COLORS.senderTag)
}

/** v1.30: what to draw for the aligned send at this frame. */
export interface SenderAlign {
  /** The sender's COG line, oldest first; the last point is "now". This clip's pixels (camera shift included). */
  trail: Point[]
  /** Near the parting touch: the hold centres in FRAME-0 pixels (moved with the camera here); null = smear. */
  move: { fall: Point | null; send: Point | null } | null
}

/** Amber line (outlined, fading) and dot for the sender's centre; rings on the two holds where you part. */
function drawSenderAlign(ctx: CanvasRenderingContext2D, al: SenderAlign, W: ReturnType<typeof wallAt>, lw: (px: number) => number) {
  const n = al.trail.length
  for (let j = 1; j < n; j++) {
    const a = al.trail[j - 1]
    const b = al.trail[j]
    const alpha = 0.25 + 0.75 * (j / (n - 1))
    ctx.globalAlpha = alpha
    ctx.strokeStyle = COLORS.outline
    ctx.lineWidth = lw(5)
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
    ctx.strokeStyle = COLORS.senderTag
    ctx.lineWidth = lw(3)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  const end = al.trail[n - 1]
  if (end) {
    ctx.fillStyle = COLORS.senderTag
    ctx.strokeStyle = COLORS.outline
    ctx.lineWidth = lw(2)
    ctx.beginPath()
    ctx.arc(end[0], end[1], lw(6), 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  const ring = (p: Point | null, color: string, dashed: boolean) => {
    if (!p) return
    const c = apply(W, p)
    ctx.setLineDash(dashed ? [lw(4), lw(4)] : [])
    ctx.strokeStyle = COLORS.outline
    ctx.lineWidth = lw(5)
    ctx.beginPath()
    ctx.arc(c[0], c[1], lw(16), 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = color
    ctx.lineWidth = lw(2.5)
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (al.move) {
    ring(al.move.send, COLORS.senderTag, true)
    ring(al.move.fall, COLORS.cog, false)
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
    return p ?? null
  }
  if (!angleVisible(pt(na) ?? undefined, pt(nb) ?? undefined, pt(nc) ?? undefined)) return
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
  const away = awayFrom && jointState(pt(awayFrom) ?? undefined) === 'full' ? pt(awayFrom) : null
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
