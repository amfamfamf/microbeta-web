import { deviceHeader } from './deviceId'
import { limitMessage } from './freeLimit'
import { API_URL } from './env'
import { parseDrills, type Drill } from './drills'
import { parseStrengthOptions, type StrengthOptions } from './strengthOptions'
import { planError, type GradeEstimate, type Plan, type StrengthGrade } from './plan'
import { recoveryError, type Extracted, type Injury, type injuryBody, type RecoveryPlanRow } from './recovery'
import type { ResultJson } from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The error body's `detail` code and `message` (v1.29 free_limit carries a user-readable message). */
async function readBody(res: Response): Promise<{ detail?: string; message?: string }> {
  try {
    const body = await res.json()
    return {
      detail: typeof body?.detail === 'string' ? body.detail : undefined,
      message: typeof body?.message === 'string' && body.message ? body.message : undefined,
    }
  } catch {
    return {}
  }
}


/** Step 3 of the upload flow. Every error message tells the user what to do next. */
export async function startJob(jobId: string, accessToken: string): Promise<void> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/jobs/${jobId}/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, ...deviceHeader() },
    })
  } catch {
    throw new ApiError(0, 'Could not reach the analysis server. Check your connection, then tap “Start analysis” again.')
  }
  if (res.status === 202 || res.ok) return
  const { detail, message } = await readBody(res)
  const limit = res.status === 403 ? limitMessage(detail, message) : null
  if (limit) throw new ApiError(403, limit)
  switch (res.status) {
    case 401:
      throw new ApiError(401, 'Your sign-in expired. Sign out, sign in again, then tap “Start analysis”.')
    case 403:
      throw new ApiError(403, detail === 'not_invited'
        ? 'Your account is not on the invite list yet. Ask the owner for an invite.'
        : 'You are not allowed to start this job. Sign in with the invited Google account.')
    case 404:
      throw new ApiError(404, 'The server could not find this job. Go back to “Video analysis” and upload it again.')
    case 409:
      throw new ApiError(409, 'This video is already being analyzed. Open “Video analysis” to follow it.')
    case 429:
      throw new ApiError(429, 'You reached today’s limit of 100 videos. Try again tomorrow.')
    default:
      throw new ApiError(res.status, `The analysis server had a problem (${res.status}). Wait a minute, then tap “Start analysis” again.`)
  }
}

export interface SharePayload {
  result: ResultJson
  video_url: string
  features_url: string
}

export async function fetchShare(token: string): Promise<SharePayload> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/share/${encodeURIComponent(token)}`)
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection, then reload this page.')
  }
  if (res.ok) return (await res.json()) as SharePayload
  if (res.status === 404) throw new ApiError(404, 'This share link does not exist. Ask the climber to send it again.')
  if (res.status === 410) throw new ApiError(410, 'This video is no longer available.')
  throw new ApiError(res.status, `The server had a problem (${res.status}). Reload the page in a minute.`)
}

export async function fetchJson<T>(url: string, what: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new Error(`Could not download the ${what}. Check your connection, then reload.`)
  }
  if (!res.ok) throw new Error(`Could not download the ${what} (${res.status}). Reload the page; if it keeps failing, upload the video again.`)
  return (await res.json()) as T
}

/**
 * Upload while you organize (contract v1.23). POST /uploads registers one video and returns where to send it (tus to
 * `videos/{upload_path}`); DELETE /uploads/{id} drops one the user removed; POST /groups then attaches uploaded videos
 * to a route by upload id (the job id is the upload id). Uploads count against the daily limit only at finalize; at
 * most 40 unattached per user; an unattached upload is removed after 24 h.
 */
export interface UploadIn {
  ext: string
  size_bytes: number
  duration_s: number
  captured_at: string
  /** v1.26 fingerprint ("v1:" + size + ":" + sha256 hex); a match answers 200 duplicate_of. */
  fp?: string
  /** v1.26: upload anyway after a duplicate_of answer. */
  allow_duplicate?: boolean
}
export interface UploadCreated {
  upload_id: string
  upload_path: string
  expires_at?: string
}
export interface GroupVideoIn {
  upload_id: string
  outcome: 'send' | 'attempt'
}
export interface GroupCreated {
  group_id: string
  /** One job per video, in the order sent. v1.23: job_id = upload_id; upload_token and upload_url are null. */
  videos: { job_id: string; upload_path: string; upload_token: string | null; upload_url: string | null; state?: string }[]
  /** v1.33 one-call mode (`route` sent): set when the server took the answers and will start the route itself. */
  submitted_at?: string | null
  started?: boolean
  name?: string | null
}

/** v1.33 route answers sent with POST /groups (one-call mode). Omitted fields = skipped. `{}` when all skipped. */
export interface GroupRoute {
  hold_color?: string
  grade?: string
  wall_angle_deg?: number
  utc_offset_min?: number
}
export type GroupErrorCode =
  | 'daily_limit'
  | 'missing_uploads'
  | 'already_finalized'
  | 'bad_upload'
  | 'too_many_uploads'
  | 'upload_not_found'
  | 'already_attached'
  | 'too_large'
  | string

/** A group call failed. `code` from the backend; `remaining` (daily_limit) and `jobIds` (missing_uploads) when given. */
export class GroupApiError extends ApiError {
  code: GroupErrorCode
  remaining?: number
  jobIds?: string[]
  /** v1.26.1: too large; Retry cannot help (the upload queue shows no Retry). */
  final: boolean
  constructor(
    status: number,
    message: string,
    code: GroupErrorCode,
    extra: { remaining?: number; jobIds?: string[]; final?: boolean } = {},
  ) {
    super(status, message)
    this.code = code
    this.remaining = extra.remaining
    this.jobIds = extra.jobIds
    this.final = !!extra.final
  }
}

/** 413 from the API or storage. */
export const TOO_LARGE = 'This video is too large to upload'

async function groupCall<T>(path: string, body: unknown, accessToken: string, method = 'POST'): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        // v1.29 §5: the calls that make new videos carry the device id.
        ...(method === 'POST' && (path === '/uploads' || path === '/groups') ? deviceHeader() : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new GroupApiError(0, 'Could not reach the server. Check your connection, then tap “Try again”.', 'network')
  }
  if (res.status === 204) return undefined as T
  if (res.ok) return (await res.json()) as T
  let detail: unknown
  let serverMsg: unknown
  try {
    const body = await res.json()
    detail = body?.detail
    serverMsg = body?.message
  } catch {
    detail = undefined
  }
  const d = (typeof detail === 'object' && detail ? detail : { code: detail }) as { code?: string; remaining?: number; job_ids?: string[] }
  const code = d.code ?? String(res.status)
  // v1.29 §5: free limit or unverified email (403): show the server's message; Retry cannot help.
  const limit = res.status === 403 ? limitMessage(typeof detail === 'string' ? detail : d.code, typeof serverMsg === 'string' ? serverMsg : undefined) : null
  if (limit) throw new GroupApiError(403, limit, d.code ?? 'free_limit', { final: true })
  // v1.26.1: over 50 MB (400 too_large, with a message to show) or refused by size (413). Retry cannot help.
  if (code === 'too_large' || res.status === 413) {
    const m = code === 'too_large' && typeof serverMsg === 'string' && serverMsg ? serverMsg : TOO_LARGE
    throw new GroupApiError(res.status, m, code, { final: true })
  }
  const msg =
    res.status === 401
      ? 'Your sign-in expired. Sign out, sign in again, then tap “Try again”.'
      : res.status === 403
        ? 'Your account is not on the invite list yet. Ask the owner for an invite.'
        : code === 'daily_limit'
          ? d.remaining
            ? `You can analyze ${d.remaining} more ${d.remaining === 1 ? 'video' : 'videos'} today, fewer than this route has. Remove some, or try again tomorrow.`
            : 'You reached today’s limit of 100 videos. Try again tomorrow.'
          : code === 'already_finalized'
            ? 'This route is already being analyzed.'
            : code === 'missing_uploads'
              ? 'Some videos are still uploading. Wait a moment, then tap “Try again”.'
              : code === 'too_many_uploads'
                ? 'You have 40 videos waiting to be added to a route. Remove some, or finish this upload first.'
                : code === 'bad_upload'
                  ? 'A video in this route was removed from the server (videos left for 24 hours are removed). Remove it, add it again, then tap “Try again”.'
            : code === 'bad_hold_color' || code === 'bad_grade' || code === 'bad_wall_angle'
              ? 'The server did not accept this route’s color, grade or wall angle. Add the videos again.'
              : code === 'bad_fp'
                ? 'We could not check this video. Remove it and add it again.'
              : code === 'bad_utc_offset'
                ? 'Your device’s time zone looks wrong. Check the date and time settings, then tap “Try again”.'
            : code === 'storage_unavailable'
              ? 'The server could not get the upload ready. Tap “Try again”.'
              : res.status === 400
                ? `The server refused this route (${code}). Check the videos, then try again.`
                : `The server had a problem (${res.status}). Wait a minute, then tap “Try again”.`
  throw new GroupApiError(res.status, msg, code, { remaining: d.remaining, jobIds: d.job_ids })
}

/** v1.23: register one picked video; send the file with tus to `videos/{upload_path}`. */
export function createUpload(
  video: UploadIn,
  accessToken: string,
): Promise<UploadCreated | { duplicate_of: import('./uploadQueue').DuplicateOf }> {
  return groupCall('/uploads', video, accessToken)
}

/** v1.23: the user removed a video before it was attached (cancel the tus upload first). 404/409 are ignorable. */
export function deleteUpload(uploadId: string, accessToken: string): Promise<void> {
  return groupCall(`/uploads/${encodeURIComponent(uploadId)}`, undefined, accessToken, 'DELETE')
}

/**
 * v1.24: the file is in storage; start pose tracking now (no route answers needed). Calling it again is harmless.
 * The video counts against the daily limit here (429 daily_limit). 409 not_uploaded: storage does not see the file
 * yet, so retry shortly. If this never succeeds, finalize runs pose anyway.
 */
export function uploadReady(uploadId: string, accessToken: string): Promise<{ status: string }> {
  return groupCall(`/uploads/${encodeURIComponent(uploadId)}/ready`, undefined, accessToken)
}

/** Step 1 (v1.23): create the route and one job per uploaded video (in this order). */
/**
 * POST /groups. With `route` (v1.33): one call at Continue; the server names the route and starts it when the last
 * upload is ready (no finalize). Without it: the v1.23 attach, then finalizeGroup.
 */
export function createGroup(name: string | null, videos: GroupVideoIn[], accessToken: string, route?: GroupRoute): Promise<GroupCreated> {
  return groupCall('/groups', route ? { name, videos, route } : { name, videos }, accessToken)
}

/** v1.24 route answers, sent once at finalize. null = let AI guess. The server names the route from colour + grade. */
export interface FinalizeBody {
  hold_color: string | null
  grade: string | null
  wall_angle_deg: number | null
  /** Minutes east of UTC (−720..840), for the name's "same day" (" · 2"). */
  utc_offset_min: number
}

/** Step 3: route answers once for the group, then every video is queued. Do not call /jobs/{id}/start. No target_hint. */
export function finalizeGroup(groupId: string, body: FinalizeBody, accessToken: string): Promise<{ name?: string | null }> {
  return groupCall(`/groups/${groupId}/finalize`, body, accessToken)
}

/** v1.29 §2: make a training plan from the saved profile (5 a day). Errors carry a user-facing message. */
export async function makePlan(accessToken: string): Promise<{ plan_id: string; plan: Plan }> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/plans`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
  } catch {
    throw new ApiError(0, planError(0, undefined))
  }
  if (res.ok) return (await res.json()) as { plan_id: string; plan: Plan }
  throw new ApiError(res.status, planError(res.status, (await readBody(res)).detail))
}

/** v1.61: start the 8-week block on a day (YYYY-MM-DD, today − 63 days .. today + 28 days). Rebuilds the plan at once; the block starts on that week's Monday. */
export async function setBlockStart(accessToken: string, startedOn: string): Promise<{ plan_id: string; plan: Plan }> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/plan/block`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ started_on: startedOn }),
    })
  } catch {
    throw new ApiError(0, planError(0, undefined))
  }
  if (res.ok) return (await res.json()) as { plan_id: string; plan: Plan }
  throw new ApiError(res.status, planError(res.status, (await readBody(res)).detail))
}

/** v1.55: `POST /strength/score` answer: what `plan.strength` and `plan.grade_estimate` hold for the SAVED profile. */
export interface StrengthScore {
  strength: StrengthGrade[]
  grade_estimate: GradeEstimate | null
}

/**
 * Optional body of `POST /strength/score`: scores these values instead of the saved ones (nothing is saved). A posted
 * `strength_tests` REPLACES the saved one, so send the whole object. Needs no saved profile.
 */
export interface ScoreBody {
  height_cm?: number
  weight_kg?: number
  sex?: 'male' | 'female' | null
  max_grade?: string | null
  strength_tests?: Record<string, number | string | null> | null
}

/** v1.55: score the saved profile (no plan, writes nothing). 409 no_profile when there is no row. Call after a save lands. */
export async function scoreStrength(accessToken: string, signal?: AbortSignal, scoreBody?: ScoreBody): Promise<StrengthScore> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/strength/score`, {
      method: 'POST',
      headers: scoreBody ? { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' } : { Authorization: `Bearer ${accessToken}` },
      ...(scoreBody ? { body: JSON.stringify(scoreBody) } : {}),
      signal,
    })
  } catch {
    throw new ApiError(0, 'Could not reach the server.')
  }
  if (!res.ok) throw new ApiError(res.status, (await readBody(res)).detail ?? 'Could not score your strength.')
  const body = (await res.json()) as Partial<StrengthScore>
  return { strength: Array.isArray(body.strength) ? body.strength : [], grade_estimate: body.grade_estimate ?? null }
}

// ── Recovery (contract v1.38). Writes go through the API only; the page reads the tables directly. ──────────────

async function recoveryCall<T>(method: string, path: string, accessToken: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, recoveryError(0, undefined))
  }
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T
  const detail = (await readBody(res)).detail
  const err = new ApiError(res.status, recoveryError(res.status, detail)) as ApiError & { detail?: string }
  err.detail = detail
  throw err
}

export const extractInjury = (token: string, text: string) => recoveryCall<Extracted>('POST', '/injuries/extract', token, { text })
export const createInjury = (token: string, body: ReturnType<typeof injuryBody>) =>
  recoveryCall<{ injury: Injury }>('POST', '/injuries', token, body).then((r) => r.injury)
export const patchInjury = (token: string, id: string, body: object) =>
  recoveryCall<{ injury: Injury }>('PATCH', `/injuries/${encodeURIComponent(id)}`, token, body).then((r) => r.injury)
export const deleteInjury = (token: string, id: string) => recoveryCall<void>('DELETE', `/injuries/${encodeURIComponent(id)}`, token)
/** v1.94 `GET /recovery-plans`: every recovery plan of the caller, with the fields the API adds when it serves a plan (avoid_exercises, min/max_days, days_to_next_phase). The raw table read lacks them. */
export const getRecoveryPlans = (token: string) =>
  recoveryCall<{ recovery_plans: RecoveryPlanRow[] }>('GET', '/recovery-plans', token).then((r) => (Array.isArray(r?.recovery_plans) ? r.recovery_plans : Promise.reject(new Error('bad shape'))))
export const makeRecoveryPlan = (token: string, injuryId: string) =>
  recoveryCall<{ recovery_plan: RecoveryPlanRow }>('POST', `/injuries/${encodeURIComponent(injuryId)}/recovery-plan`, token, {}).then((r) => r.recovery_plan)
export const patchRecoveryPlan = (token: string, id: string, body: { checks_done?: number[][]; phase_index?: number }) =>
  recoveryCall<{ recovery_plan: RecoveryPlanRow }>('PATCH', `/recovery-plans/${encodeURIComponent(id)}`, token, body).then((r) => r.recovery_plan)

let drillsCache: Promise<Map<string, Drill>> | null = null

/** GET /drills (public), once per app load. A failure gives an empty map (rows just have no how-to). */
export function loadDrills(): Promise<Map<string, Drill>> {
  drillsCache ??= fetch(`${API_URL}/drills`)
    .then((r) => (r.ok ? r.json() : null))
    .then(parseDrills)
    .catch(() => new Map<string, Drill>())
  return drillsCache
}

let optionsCache: Promise<StrengthOptions | null> | null = null
/** GET /strength/options (public, static), once per app load. A failure gives null: the built-in tests are used. */
export function loadStrengthOptions(): Promise<StrengthOptions | null> {
  optionsCache ??= fetch(`${API_URL}/strength/options`)
    .then((r) => (r.ok ? r.json() : null))
    .then(parseStrengthOptions)
    .catch(() => null)
  return optionsCache
}

/** v1.62: progressive onboarding state. A timestamp means unlocked / seen; null means not yet. */
export interface Onboarding {
  unlocked: { recovery: string | null; plan: string | null; climbs: string | null }
  seen: { recovery: string | null; plan: string | null }
  /** v1.66: walkthrough state across devices. Absent on an older backend. */
  onboarding?: { step: string | null; status: Record<string, string>; injured: boolean | null }
}

async function onboardingCall(accessToken: string, path: string, body?: object, method?: 'POST' | 'GET'): Promise<Onboarding> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new ApiError(0, 'network')
  }
  if (res.ok) return (await res.json()) as Onboarding
  throw new ApiError(res.status, (await readBody(res)).detail ?? String(res.status))
}

/** v1.62: which pages are unlocked and seen. */
export const getOnboarding = (accessToken: string) => onboardingCall(accessToken, '/onboarding')
/** v1.62: the user viewed Recovery (opens Plan) or Plan (opens Video analysis). 409 `locked` when that page is still locked. */
export const markOnboardingSeen = (accessToken: string, page: 'recovery' | 'plan') => onboardingCall(accessToken, '/onboarding/seen', { page })
/** v1.66: save the walkthrough step, step statuses (merged server side) and the injured answer. Missing keys stay as they are. */
export const saveOnboardingFlow = (accessToken: string, flow: { step?: string | null; status?: Record<string, 'done' | 'skipped'>; injured?: boolean | null }) =>
  onboardingCall(accessToken, '/onboarding', flow)
