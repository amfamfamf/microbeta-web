#!/usr/bin/env node
// Generates the demo fixture in public/demo/: a synthetic 3 s stick-figure fall
// (video.mp4 via ffmpeg) plus features.json / result.json that follow CONTRACT.md v1.
// The overlay must sit exactly on the drawn figure: that is the sync test.
// Usage: npm run fixtures   (needs ffmpeg on PATH)
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'demo')
mkdirSync(OUT, { recursive: true })

const W = 720
const H = 1280
const FPS = 30
const A_LEN = 90 // one attempt = 3 s
const N = 2 * A_LEN // two attempts in one clip (contract v1.5)

const NAMES = [
  'nose', 'left_eye', 'right_eye', 'left_ear', 'right_ear',
  'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow', 'left_wrist', 'right_wrist',
  'left_hip', 'right_hip', 'left_knee', 'right_knee', 'left_ankle', 'right_ankle',
  'head', 'neck', 'hip', 'left_big_toe', 'right_big_toe', 'left_small_toe', 'right_small_toe',
  'left_heel', 'right_heel',
]
const EDGES = [
  [0, 1], [0, 2], [1, 3], [2, 4], [17, 0], [17, 18], [18, 19],
  [18, 5], [18, 6], [5, 7], [7, 9], [6, 8], [8, 10],
  [19, 11], [19, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [15, 20], [15, 22], [15, 24], [16, 21], [16, 23], [16, 25],
]

// Holds (pixels in the 720x1280 frame).
const HOLD = {
  lh: [300, 430], rhStart: [450, 480], target: [452, 238],
  lf: [270, 930], rf: [430, 900],
}
const HOLDS = [
  { id: 0, x: 280, y: 412, w: 40, h: 34, hue: [80, 200, 255] },
  { id: 1, x: 430, y: 462, w: 40, h: 34, hue: [80, 200, 255] },
  { id: 2, x: 250, y: 915, w: 40, h: 30, hue: [80, 200, 255] },
  { id: 3, x: 410, y: 885, w: 40, h: 30, hue: [80, 200, 255] },
  { id: 7, x: 430, y: 220, w: 44, h: 36, hue: [80, 200, 255] },
  { id: 4, x: 140, y: 640, w: 36, h: 30, hue: [240, 120, 60] },
  { id: 5, x: 560, y: 700, w: 36, h: 30, hue: [240, 120, 60] },
  { id: 6, x: 600, y: 330, w: 34, h: 30, hue: [140, 220, 90] },
]
const TARGET = HOLDS.find((h) => h.id === 7)

const lerp = (a, b, t) => a + (b - a) * t
const lerp2 = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)]
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t))
const add = (p, q) => [p[0] + q[0], p[1] + q[1]]

/** Two-link IK: joint between a and b with segment lengths l1, l2; bend sign picks the side. */
function ik(a, b, l1, l2, bend) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  let d = Math.hypot(dx, dy)
  d = Math.min(d, l1 + l2 - 1e-3)
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  const ux = dx / (Math.hypot(dx, dy) || 1)
  const uy = dy / (Math.hypot(dx, dy) || 1)
  return [a[0] + ux * along - uy * h * bend, a[1] + uy * along + ux * h * bend]
}

/** Pull end-effector `p` toward `root` so it is within `max` reach. */
function clampReach(root, p, max) {
  const d = Math.hypot(p[0] - root[0], p[1] - root[1])
  if (d <= max) return p
  return lerp2(root, p, max / d)
}

// Timeline (frames, relative to the attempt's start). Attempt 2 cuts its feet later and comes off later.
const ATTEMPTS = [
  { off: 0, REACH_START: 18, FOOT_CUT: 48, FALL: 60, DROP: 66 },
  { off: A_LEN, REACH_START: 14, FOOT_CUT: 58, FALL: 66, DROP: 72 },
]

function pose(i, { REACH_START, FOOT_CUT, FALL }) {
  const t = i / FPS
  // Contacts.
  const feetOn = i < FOOT_CUT
  const lhOn = i < FALL
  const rhOn = i < REACH_START

  // Hip path: settles, pushes up while reaching, swings out after the foot cut, then falls.
  let hip = [370, 780 - 30 * ease((i - REACH_START) / 30)]
  if (i >= FOOT_CUT) {
    const s = (i - FOOT_CUT) / FPS
    hip = [hip[0] + 90 * Math.sin(Math.min(s, 0.4) * 4) , hip[1] + 120 * ease(s / 0.4)]
  }
  if (i >= FALL) {
    const s = (i - FALL) / FPS
    hip = [hip[0] + 30 * s, hip[1] + 0.5 * 2600 * s * s]
  }

  // Torso leans toward the hands.
  const handsMid = lerp2(HOLD.lh, HOLD.rhStart, 0.5)
  const ang = Math.atan2(handsMid[1] - hip[1], handsMid[0] - hip[0])
  const torso = 165
  const neck = add(hip, [Math.cos(ang) * torso, Math.sin(ang) * torso])
  const perp = [-Math.sin(ang), Math.cos(ang)]
  const ls = add(neck, [perp[0] * -45, perp[1] * -45])
  const rs = add(neck, [perp[0] * 45, perp[1] * 45])
  const lhip = add(hip, [perp[0] * -28, perp[1] * -28])
  const rhip = add(hip, [perp[0] * 28, perp[1] * 28])
  const headC = add(neck, [Math.cos(ang) * 48, Math.sin(ang) * 48])

  // Hands.
  const ARM = 135
  let lw = lhOn ? HOLD.lh : add(clampReach(ls, HOLD.lh, ARM * 2), [0, 60 * (i - FALL) / 6])
  // Right hand reaches toward the target and stops short.
  const reachT = ease((i - REACH_START) / 32)
  let rw = rhOn ? HOLD.rhStart : lerp2(HOLD.rhStart, [TARGET.x + 20, TARGET.y + 70], reachT)
  if (i >= FALL) rw = add(rw, [10, 50 * (i - FALL) / 6])
  lw = clampReach(ls, lw, ARM * 2 - 2)
  rw = clampReach(rs, rw, ARM * 2 - 2)
  const le = ik(ls, lw, ARM, ARM, -1)
  const re = ik(rs, rw, ARM, ARM, 1)

  // Feet.
  const LEG = 125
  let la = feetOn ? HOLD.lf : add(lhip, [-40 + 70 * Math.sin(t * 6), 220])
  let ra = feetOn ? HOLD.rf : add(rhip, [60 + 70 * Math.sin(t * 6), 210])
  la = clampReach(lhip, la, LEG * 2 - 2)
  ra = clampReach(rhip, ra, LEG * 2 - 2)
  const lk = ik(lhip, la, LEG, LEG, 1)
  const rk = ik(rhip, ra, LEG, LEG, -1)

  const toe = (a, dir) => add(a, [dir * 26, 8])
  const kp = []
  kp[0] = add(headC, [0, 4])
  kp[1] = add(headC, [-10, -6])
  kp[2] = add(headC, [10, -6])
  kp[3] = add(headC, [-22, 0])
  kp[4] = add(headC, [22, 0])
  kp[5] = ls; kp[6] = rs; kp[7] = le; kp[8] = re; kp[9] = lw; kp[10] = rw
  kp[11] = lhip; kp[12] = rhip; kp[13] = lk; kp[14] = rk; kp[15] = la; kp[16] = ra
  kp[17] = add(headC, [0, -30])
  kp[18] = neck
  kp[19] = hip
  kp[20] = toe(la, -1); kp[21] = toe(ra, 1)
  kp[22] = add(la, [-14, 12]); kp[23] = add(ra, [14, 12])
  kp[24] = add(la, [8, 10]); kp[25] = add(ra, [-8, 10])

  const cog = [hip[0] * 0.6 + neck[0] * 0.4, hip[1] * 0.6 + neck[1] * 0.4]
  return { kp, cog, contacts: { l_hand: lhOn, r_hand: rhOn, l_foot: feetOn, r_foot: feetOn }, limbs: { l_hand: lw, r_hand: rw, l_foot: la, r_foot: ra } }
}

const r1 = (v) => Math.round(v * 10) / 10
// Handheld camera (contract v1.6): the wall shifts by CAM[i] pixels from frame 0 (a slow pan plus a little shake).
// Poses are built in wall (reference) coordinates, then moved into each frame's pixels. Holds stay in reference
// coordinates in result.json; features.wall_transform carries the shift so the overlay can follow the wall.
const CAM = Array.from({ length: N }, (_, i) => {
  const u = i / N
  return [70 * Math.sin(2 * Math.PI * u) + 3 * Math.sin(i * 1.7), 60 * u + 2 * Math.cos(i * 2.3) - 2]
})
CAM[0] = [0, 0]
const shift = (p, [dx, dy]) => [p[0] + dx, p[1] + dy]
const frames = Array.from({ length: N }, (_, i) => {
  const a = ATTEMPTS[Math.floor(i / A_LEN)]
  const p = pose(i - a.off, a)
  const c = CAM[i]
  return {
    ...p,
    kp: p.kp.map((q) => shift(q, c)),
    cog: shift(p.cog, c),
    limbs: Object.fromEntries(Object.entries(p.limbs).map(([k, q]) => [k, shift(q, c)])),
  }
})
// Tracking lost for a few frames to exercise `null` (the web holds the nearest known transform).
const TRACK_LOST = new Set([100, 101, 102])

// Hide the pose for 2 frames to exercise `null` handling.
const MISSING = new Set([84, 85])

const features = {
  version: 1, fps: FPS, width: W, height: H,
  keypoint_names: NAMES,
  edges: EDGES,
  keypoints: frames.map((f, i) => (MISSING.has(i) ? null : f.kp.map((p, j) => [r1(p[0]), r1(p[1]), j <= 4 ? 0.8 : 0.95]))),
  cog: frames.map((f, i) => (MISSING.has(i) ? null : [r1(f.cog[0]), r1(f.cog[1])])),
  contacts: Object.fromEntries(['l_hand', 'r_hand', 'l_foot', 'r_foot'].map((k) => [k, frames.map((f) => f.contacts[k])])),
  limbs: Object.fromEntries(['l_hand', 'r_hand', 'l_foot', 'r_foot'].map((k) => [k, frames.map((f, i) => (MISSING.has(i) ? null : [r1(f.limbs[k][0]), r1(f.limbs[k][1])]))])),
  events: ATTEMPTS.flatMap((a) => [
    { kind: 'release', frame: a.off + a.REACH_START, limb: 'r_hand' },
    { kind: 'foot_cut', frame: a.off + a.FOOT_CUT, limb: null },
    { kind: 'release', frame: a.off + a.FALL, limb: 'l_hand' },
  ]).map((e) => ({ ...e, time: Math.round((e.frame / FPS) * 1000) / 1000 })),
  wall_transform: CAM.map((c, i) => (TRACK_LOST.has(i) ? null : [1, 0, 0, 1, r1(c[0]), r1(c[1])])),
}

const t3 = (f) => Math.round((f / FPS) * 1000) / 1000
// Contract: hold x, y = CENTER. HOLDS above are top-left for drawing convenience; convert on output.
const TARGET_BOX = { id: TARGET.id, x: TARGET.x + TARGET.w / 2, y: TARGET.y + TARGET.h / 2, w: TARGET.w, h: TARGET.h }
const cue = (attempt, rule_id, category, title, text, frame, confidence, evidence) =>
  ({ rule_id, category, title, text, frame, time: t3(frame), confidence, evidence, attempt })

const [A0, A1] = ATTEMPTS
const attemptCues = [
  [
    cue(0, 2, 'Feet', 'Keep your toes pulling',
      'Your feet cut just before you fell. Curl your toes and pull the footholds in until your hand is on the hold.',
      A0.FOOT_CUT - 2, 0.78, { foot_cut_time: t3(A0.FOOT_CUT), hand_arrival_time: null, outward_speed: 1.9 }),
    cue(0, 5, 'Hips', 'Hips to the wall',
      'Your center of gravity hung away from the wall while you reached. Turn your hip in to reach farther.',
      36, 0.61, { cog_outside_base_s: 0.4, hip_wall_distance_px: 210, hip_angle: 118 }),
    cue(0, 9, 'Reach', 'Reach from your legs',
      'You stopped about one hand short of the target. Push with your legs first, then reach.',
      A0.FALL - 3, 0.52, { reach_gap_px: 70, arm_extension: 0.98 }),
  ],
  [
    cue(1, 9, 'Reach', 'Reach from your legs',
      'You stopped short of the target again. Push with your legs first, then reach.',
      A1.off + A1.FALL - 3, 0.74, { reach_gap_px: 64, arm_extension: 0.99 }),
    cue(1, 11, 'Arms', 'Lock off before you reach',
      'Your pulling arm was almost straight as you reached. Bend it to bring the hold closer.',
      A1.off + 40, 0.68, { elbow_angle: 152 }),
    cue(1, 2, 'Feet', 'Keep your toes pulling',
      'Your feet cut again, later this time. Keep toe pressure until your hand is on the hold.',
      A1.off + A1.FOOT_CUT - 2, 0.66, { foot_cut_time: t3(A1.off + A1.FOOT_CUT), hand_arrival_time: null, outward_speed: 1.4 }),
  ],
]
// v1.8 fall reason. Attempt 1: clear foot cut. Attempt 2: two reasons close together, so "unclear".
const REASON = [
  (a) => ({
    kind: 'foot_cut_then_off', kind_confidence: 0.74,
    kind_scores: { foot_cut_then_off: 0.74, swing_off: 0.36, short_reach: 0.31, barn_door: 0.08, hand_off: 0.12, dyno: 0.02 },
    evidence: [
      { kind: 'foot_off', frame: a.off + a.FOOT_CUT, time: t3(a.off + a.FOOT_CUT), limb: 'l_foot' },
      { kind: 'hand_off', frame: a.off + a.FALL, time: t3(a.off + a.FALL), limb: 'l_hand' },
    ],
  }),
  () => ({
    kind: 'unclear', kind_confidence: 0.46,
    kind_scores: { foot_cut_then_off: 0.46, short_reach: 0.42, swing_off: 0.2, barn_door: 0.06, hand_off: 0.15, dyno: 0.03 },
    evidence: [],
  }),
]
const attempts = ATTEMPTS.map((a, k) => ({
  index: k,
  start: t3(a.off),
  end: Math.min(t3(a.off + A_LEN), t3(a.off + a.DROP) + 0.9),
  leave_ground: null, // the synthetic climber starts on the wall
  land: null, // and falls out of view
  fall: { frame: a.off + a.FALL, drop_frame: a.off + a.DROP, time: t3(a.off + a.FALL), confidence: k ? 0.77 : 0.82, ...REASON[k](a) },
  target_hold: TARGET_BOX,
  cues: attemptCues[k],
  no_cue_reason: null,
}))

// Top-level cues (v1.5): every cue >= min_confidence (0.4, same bar as per attempt), merged by rule at its best occurrence.
const MIN_CONFIDENCE = 0.4
const byRule = new Map()
for (const c of attemptCues.flat().filter((c) => c.confidence >= MIN_CONFIDENCE)) {
  const occ = { attempt: c.attempt, frame: c.frame, time: c.time, confidence: c.confidence }
  const prev = byRule.get(c.rule_id)
  if (!prev) byRule.set(c.rule_id, { ...c, occurrences: [occ] })
  else {
    const occurrences = [...prev.occurrences, occ].sort((x, y) => x.time - y.time)
    byRule.set(c.rule_id, c.confidence > prev.confidence ? { ...c, occurrences } : { ...prev, occurrences })
  }
}
const merged = [...byRule.values()].sort((x, y) => y.confidence - x.confidence)
const primary = attempts[merged[0].attempt]

const result = {
  version: 1, fps: FPS, width: W, height: H, duration: N / FPS,
  fall: primary.fall,
  wall: { class: 'overhang', confidence: 0.6, source: 'inferred' },
  target_hold: TARGET_BOX,
  holds: {
    holds: HOLDS.map((h) => ({ id: h.id, x: h.x + h.w / 2, y: h.y + h.h / 2, w: h.w, h: h.h, area: h.w * h.h, hue_bin: h.hue[0] === 80 ? 3 : 1, problem: h.hue[0] === 80 })),
    problem_hue_bin: 3, confidence: 0.7, tapped_id: TARGET.id,
  },
  camera: { moved: true, max_shift_px: 84.0, jitter_px: 3.1, checked: 60, tracked: true },
  warnings: [
    'Your feet were near the bottom edge of the frame. Step back a little so your whole body stays in view.',
  ],
  trim: { start: primary.start, end: primary.end, leave_ground: null, land: null, pad_s: 0.5 },
  attempts,
  cues: merged,
  no_cue_reason: null,
  safety_note: null,
}
const resultEmpty = {
  ...result,
  attempts: attempts.map((a) => ({ ...a, cues: [], no_cue_reason: 'Feet out of view before the fall.' })),
  cues: [],
  camera: { moved: true, max_shift_px: 41.7, jitter_px: 6.2, checked: 40, tracked: false },
  warnings: [
    'The camera moved during the clip, so we skipped the hold checks. Use a tripod or lean the phone on something steady.',
    'Your feet were near the bottom edge of the frame. Step back a little so your whole body stays in view.',
  ],
  no_cue_reason: 'We could not see your feet clearly before either fall, so we will not guess a cue. Film from a little farther back so your whole body is in frame.',
  safety_note: 'You landed close to the edge of the mat. Check the mat position before your next attempt.',
}

writeFileSync(join(OUT, 'features.json'), JSON.stringify(features))
writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 2))
writeFileSync(join(OUT, 'result-empty.json'), JSON.stringify(resultEmpty, null, 2))

// ---- Render the video with a tiny software rasterizer piped into ffmpeg. ----
const buf = Buffer.alloc(W * H * 3)
let OX = 0
let OY = 0
function fillBg() {
  const mod = (v, m) => ((v % m) + m) % m
  for (let y = 0; y < H; y++) {
    const shade = 70 + Math.round((y / H) * 30)
    for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 3
      // Faint panel grid so motion is readable.
      const grid = mod(Math.round(x - OX), 120) === 0 || mod(Math.round(y - OY), 120) === 0 ? 12 : 0
      buf[k] = shade - 10 + grid
      buf[k + 1] = shade - 5 + grid
      buf[k + 2] = shade + 5 + grid
    }
  }
  // Mat.
  rect(OX - 200, 1180 + OY, W + 400, 200, [40, 50, 90])
}
function rect(x0, y0, w, h, c) {
  for (let y = Math.max(0, y0 | 0); y < Math.min(H, (y0 + h) | 0); y++)
    for (let x = Math.max(0, x0 | 0); x < Math.min(W, (x0 + w) | 0); x++) {
      const k = (y * W + x) * 3
      buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]
    }
}
function disc(cx, cy, r, c) {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue
      const k = (y * W + x) * 3
      buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]
    }
}
function line(a, b, r, c) {
  const minX = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r))
  const maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + r))
  const minY = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r))
  const maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + r))
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const L = dx * dx + dy * dy || 1
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L))
      const px = a[0] + t * dx - x
      const py = a[1] + t * dy - y
      if (px * px + py * py > r * r) continue
      const k = (y * W + x) * 3
      buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]
    }
}

const ff = spawn('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '30', '-pix_fmt', 'yuv420p', '-g', '15',
  '-movflags', '+faststart', join(OUT, 'video.mp4'),
], { stdio: ['pipe', 'inherit', 'inherit'] })

const BODY = [235, 225, 210]
for (let i = 0; i < N; i++) {
  ;[OX, OY] = CAM[i]
  fillBg()
  for (const h of HOLDS) disc(h.x + h.w / 2 + OX, h.y + h.h / 2 + OY, Math.min(h.w, h.h) / 2 + 2, h.hue)
  const { kp } = frames[i]
  if (!MISSING.has(i)) {
    for (const [a, b] of EDGES) if (a > 4 && b > 4) line(kp[a], kp[b], 9, BODY)
    disc(kp[0][0], kp[0][1] - 12, 26, BODY)
  }
  // Frame-progress bar along the top (helps eyeball sync).
  rect(0, 0, Math.round(((i + 1) / N) * W), 6, [255, 176, 32])
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
}
ff.stdin.end()
await new Promise((res, rej) => ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exit ${code}`)))))
console.log('Wrote', OUT)
