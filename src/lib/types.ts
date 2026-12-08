// Types that mirror microbeta-backend/CONTRACT.md (v1). Change the contract first.

/** v1.1: optional tap on the target hold, normalized 0..1 on the video's own pixels. */
export interface TargetHint {
  x: number
  y: number
}

export type JobStatus = 'uploaded' | 'analyzing' | 'ready' | 'failed'
export type WallHint = 'slab' | 'vertical' | 'overhang' | 'roof'

export type QualityCheckId = 'frame_rate' | 'full_body' | 'target_hold'

export interface QualityCheck {
  id: QualityCheckId
  ok: boolean
  message: string | null
  tip: string | null
}

export interface QualityReport {
  passed: boolean
  checks: QualityCheck[]
}

export interface Job {
  id: string
  user_id: string
  status: JobStatus
  error: string | null
  video_path: string
  wall_hint: WallHint | null
  /** Set when the 30-day cleanup removed the original upload. */
  original_deleted_at?: string | null
  target_hint: TargetHint | null
  /** v1.2: upload quality check, written by the worker. */
  quality?: QualityReport | null
  /** v1.2: wall angle in degrees from vertical (-30 slab .. 90 roof), picked at upload. */
  wall_angle_deg?: number | null
  /** v1.2: clip length in seconds, read by the browser before upload. */
  duration_s?: number | null
  /** v1.20 climb groups: the group (one route) this video belongs to. Set by POST /groups only. */
  group_id?: string | null
  /** Climb groups: 'send' or 'attempt'; null for a single upload. */
  outcome?: 'send' | 'attempt' | null
  /** Climb groups: the file's lastModified (best guess at capture time), for ordering. */
  captured_at?: string | null
  /** v1.25: analysis progress, 0–100 (null before it starts or on an older backend). */
  progress?: number | null
  /** v1.33: when the video's file reached storage (server only). Null while it is still uploading. */
  uploaded_at?: string | null
  created_at: string
  updated_at: string
}

export interface ResultsRow {
  job_id: string
  result: ResultJson
  features_path: string
  video_path: string
  created_at: string
}

export type FallKind = 'hand_off' | 'foot_cut_then_off' | 'swing_off' | 'barn_door' | 'short_reach' | 'dyno' | 'unclear'

/** v1.8: a moment the fall reason rests on. */
export interface FallEvidence {
  kind: 'foot_off' | 'feet_slide' | 'hand_off' | 'reach_short' | 'rotate' | 'swing_out' | 'launch' | 'apex'
  frame: number
  time: number
  limb?: LimbName
  /** Numbers, e.g. lateral_speed, out_rise, degrees, cog_offset, foot_drop (feet_slide). */
  extra?: Record<string, number>
}

/** v1.9: `undercommit` = short with a weak launch; `short` = strong (or unmeasured) launch, aim or height off. */
export type DynoCause = 'undercommit' | 'short' | 'overshoot' | 'off_line' | 'swing_after_catch' | 'unclear'
export type WallClass = WallHint | 'unknown'

/** Hold box: `x`, `y` = CENTER, `w`, `h` = size, pixels (reference coordinates from v1.6). */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface Cue {
  rule_id: number
  category: string
  title: string
  text: string
  frame: number
  time: number
  confidence: number
  evidence: Record<string, unknown>
  /** 4-part tip card (2026-12-08), all optional: what happened (no time), the rule, how to check. `text` is "Do this". */
  issue?: string
  why?: string
  check?: string
  /** v1.5: index of the attempt this cue (its best occurrence) comes from. */
  attempt?: number
  /** v1.5 (top-level cues only): every attempt where this rule fired at or above min_confidence (0.4), in time order. */
  occurrences?: CueOccurrence[]
  /** Moment cue: where it comes from when the attempt has no fall and no send (a bail, a stall, a hard move). */
  anchor?: { kind: 'bail' | 'stall' | 'hard_move' | 'recatch' | 'foot_set'; time: number }
}

export interface CueOccurrence {
  attempt: number
  frame: number
  time: number
  confidence: number
}

export interface Fall {
  frame: number
  drop_frame: number
  time: number
  kind: FallKind
  /** Confidence in the fall TIME (0.8 found, 0.35 fallback), not in the reason. */
  confidence: number
  /** v1.8: confidence in `kind`. Show the reason only when kind != 'unclear' and this is >= 0.5. */
  kind_confidence?: number
  /** v1.8: score per kind (every kind except 'unclear'). Details only. */
  kind_scores?: Partial<Record<FallKind, number>>
  /** v1.8: moments the reason rests on, time order. */
  evidence?: FallEvidence[]
  /**
   * v1.8: only when kind == 'dyno'. apex_gap = torso lengths below the target at the top of the jump (> 0 = short).
   * v1.9: launch_speed = peak upward COG speed at takeoff (torso lengths/s); hip_rise = hip rise from the bottom of
   * the crouch to liftoff (torso lengths). Both optional, debug / details only.
   */
  dyno?: { cause: DynoCause; apex_gap?: number; aim_err_deg?: number; launch_speed?: number; hip_rise?: number }
}

/** v1.5: one attempt (leave the ground → land), analyzed like a whole v1.4 clip. Seconds/frames in video.mp4. */
export interface Attempt {
  index: number
  start: number
  end: number
  leave_ground: number | null
  land: number | null
  fall: Fall | null
  target_hold: (Box & { id: number }) | null
  cues: Cue[]
  no_cue_reason: string | null
  /** True when this attempt is a send: no fall, no cues, `no_cue_reason` is "Clean send." */
  send?: boolean
}

export interface ResultJson {
  version: number
  fps: number
  width: number
  height: number
  duration: number
  fall: Fall | null
  wall: { class: WallClass; confidence: number; source: string }
  target_hold: (Box & { id: number }) | null
  holds: {
    holds: (Box & { id: number; area: number; hue_bin: number; problem: boolean })[]
    problem_hue_bin: number | null
    confidence: number
    /** v1.1: the hold the user tapped, or null. */
    tapped_id?: number | null
  } | null
  /** v1.1, informational. */
  camera?: {
    moved: boolean
    max_shift_px: number | null
    jitter_px: number | null
    checked?: number
    /** v1.6: the backend followed the wall through the camera move (holds checked normally). */
    tracked?: boolean
  }
  /** v1.1: filming tips, always an array (optional here for v1 results). */
  warnings?: string[]
  /** v1.4: play window, seconds in video.mp4 (0.5 s before leaving the ground to 0.5 s after landing). */
  trim?: { start: number; end: number; leave_ground: number | null; land: number | null; pad_s: number }
  /** v1.5: one entry per attempt. Missing on older results: treat the clip as one attempt. */
  attempts?: Attempt[]
  /** v1.5: every cue at or above min_confidence (0.4) from any attempt, merged by rule, best first. */
  cues: Cue[]
  no_cue_reason: string | null
  safety_note: string | null
  /** v1.20: group videos only. A send shows as "Sent": no fall reason, ghost or tips (for now). */
  outcome?: 'send' | 'attempt'
  /** v1.11: suggested-movement ghosts. v1.12: at most one per attempt that ends in a fall. Missing or [] = none. */
  ghosts?: Ghost[]
  /**
   * v1.22, attempts in a climb group only: each fall compared with each send of the group. Missing = not compared
   * (older result, single upload, group still running); [] = compared, no ready send. Sends never get it.
   */
  fall_vs_send?: FallVsSend[]
}

/** v1.22 statuses. Unknown statuses are treated as `unavailable`. */
export type FallVsSendStatus = 'aligned' | 'no_overlap' | 'walls_differ' | 'unavailable'

/** v1.22: one fall in this clip compared with one send of the same group. */
export interface FallVsSend {
  send_job_id: string
  /** The fall's `attempts[].index`. */
  attempt: number
  status: FallVsSendStatus | string
  /** Seconds into this clip of the compared moment (the fall). Aligned only, else null. */
  moment_t: number | null
  /** Seconds into the send's clip of the matched moment. Aligned only, else null. */
  send_t: number | null
  /** Ready-to-show sentences, each starting with the body part ("right foot: …"). [] unless aligned. */
  differences: string[]
  /** The sender's skeleton on this clip's frames (ghost format, kind "sender"). Aligned only; may be null. */
  ghost: Ghost | null
  /** v1.30 (experimental): whole-climb timing. Missing = not computed. Separate from `status`. */
  align?: FallAlign
}

/** v1.30 align statuses. Unknown values are treated as `unavailable`. Only `aligned` has data. */
export type AlignStatus = 'aligned' | 'walls_differ' | 'no_fall' | 'too_short' | 'unavailable'
export type AlignLimb = 'LH' | 'RH' | 'LF' | 'RF'

/** v1.30: where the two climbs part (a hint, not a verdict). */
export interface AlignDiverge {
  kind: 'hold' | 'path' | 'fall' | string
  fall_t: number
  send_t: number
  /** Torso lengths apart; null for `fall`. */
  gap_torso: number | null
  /** The touch where they part. xy = hold centres in this clip's frame-0 pixels (like result.holds); null = smear. */
  move: { limb: AlignLimb | string; t: number; fall_xy: Point | null; send_xy: Point | null } | null
}

/** v1.30: one send aligned with this attempt over the whole climb. */
export interface FallAlign {
  status: AlignStatus | string
  /** Debug only; never shown. */
  cost: number | null
  /** [fall_t, send_t] pairs, each clip's own seconds, monotonic. */
  path: [number, number][]
  scale: { fall_torso_px: number; send_torso_px: number; ratio: number } | null
  /** [t, x, y]: t = this clip's time for both; x, y = this clip's own pixels (camera shift included). */
  cog: { fall: [number, number, number][]; send: [number, number, number][] }
  diverge: AlignDiverge | null
}

/** Ghost kinds the web knows: v1.12 writes only `to_target`; the others are v1.11. Others are ignored. */
export type GhostKind = 'to_target' | 'dyno_drive' | 'reach_closer' | 'feet_stay'

/**
 * Ghost: an estimate of a better movement, from the climber's own pose. v1.12: one per fallen attempt, from the last
 * moment of control (start_frame) to controlling the target hold (end_frame). v1.11: one per cue, at its moment.
 * Frames start_frame..end_frame (inclusive) of video.mp4; keypoints[k] is frame start_frame + k, 26 joints in
 * features.json keypoint_names order.
 */
export interface Ghost {
  /** v1.12: the attempt's `attempts[].index`. Missing on v1.11 ghosts (those follow the open cue). */
  attempt?: number
  /** v1.12: may be null (no cue's fix applies; label "Reach the hold"). */
  cue_index: number | null
  kind: string
  label: string
  start_frame: number
  end_frame: number
  keypoints: (([number, number] | null)[] | null)[]
  cog: (Point | null)[]
  confidence: number
}

export type Point = [number, number]
export type Keypoint = [number, number, number] | null
export type LimbName = 'l_hand' | 'r_hand' | 'l_foot' | 'r_foot'
export const LIMBS: LimbName[] = ['l_hand', 'r_hand', 'l_foot', 'r_foot']

export type EventKind = 'foot_cut' | 'release' | 'catch' | 'foot_place' | 'deadpoint' | 'dyno'

export interface FeaturesJson {
  version: number
  fps: number
  width: number
  height: number
  keypoint_names: string[]
  edges: [number, number][]
  /** keypoints[frame][joint] */
  keypoints: (Keypoint[] | null)[]
  cog: (Point | null)[]
  contacts: Record<LimbName, boolean[]>
  limbs: Record<LimbName, (Point | null)[]>
  events: { kind: EventKind; frame: number; time: number; limb: LimbName | null }[]
  /**
   * v1.6 (proposed): per frame, the affine [a, b, c, d, tx, ty] that maps a wall point from reference coordinates
   * (frame 0; holds and target_hold use these) to that frame: x' = a·x + b·y + tx, y' = c·x + d·y + ty.
   * `null` = unknown (use the nearest known frame). Missing = still camera.
   */
  wall_transform?: (Affine | null)[]
}

export type Affine = [number, number, number, number, number, number]

export type CueFlag = 'wrong_cue' | 'wrong_fall_frame'
export type CueRating = 'up' | 'down'

export interface CueFeedbackRow {
  id: number
  job_id: string
  user_id: string
  cue_index: number
  rating: CueRating | null
  flag: CueFlag | null
  note: string | null
  created_at: string
}

/** Callbacks the result view uses to save feedback. Absent = read-only (share, demo). */
export interface FeedbackApi {
  get(cueIndex: number): Pick<CueFeedbackRow, 'rating' | 'flag' | 'note'> | undefined
  save(cueIndex: number, patch: { rating?: CueRating | null; flag?: CueFlag | null; note?: string | null }): Promise<void>
}
