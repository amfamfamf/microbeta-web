/** Admin dashboard (contract v1.29 §4): RPC row shapes and the words the page shows for them. */
export interface FailedJob {
  job_id: string
  user_id: string
  email: string | null
  status: string
  error: string | null
  duration_s: number | null
  group_id: string | null
  created_at: string
  updated_at: string
}
export interface UserLookup {
  user_id: string
  email: string
  created_at: string
  last_sign_in_at: string | null
  invited: boolean
  is_admin: boolean
  jobs_total: number
  jobs_ready: number
  jobs_failed: number
  jobs_30d: number
  last_job_at: string | null
  free_uploads_used: number | null
}
export interface UsageRow {
  user_id: string
  email: string | null
  jobs: number
  ready: number
  failed: number
  gpu_seconds: number | null
  gpu_usd: number | null
}
export interface GpuDay {
  day: string
  gpu_seconds: number | null
  gpu_usd: number | null
  jobs: number
}
export interface AdminAlert {
  id: number
  kind: string
  day: string
  value: number
  threshold: number
  created_at: string
}

/** True when the JWT says admin (`app_metadata.role`). The RPCs check again on the server. */
export const isAdmin = (user: { app_metadata?: Record<string, unknown> } | null | undefined) => user?.app_metadata?.role === 'admin'

/** "$1.23"; "$0.004" under a cent; "–" when missing. */
export function usd(n: number | null | undefined): string {
  if (n == null) return '–'
  if (n > 0 && n < 0.01) return `$${n.toFixed(3)}`
  return `$${n.toFixed(2)}`
}

/** GPU time: "45 s", "12.5 min", "2.1 h"; "–" when missing. */
export function gpuTime(s: number | null | undefined): string {
  if (s == null) return '–'
  if (s < 60) return `${Math.round(s)} s`
  if (s < 3600) return `${Math.round(s / 6) / 10} min`
  return `${Math.round(s / 360) / 10} h`
}

/** Sum of a numeric field (nulls count as 0). */
export const total = <T>(rows: T[], f: (r: T) => number | null | undefined) => rows.reduce((a, r) => a + (f(r) ?? 0), 0)

/** "gpu_budget" → "GPU budget"; other kinds as words. */
export const alertLabel = (kind: string) => (kind === 'gpu_budget' ? 'GPU budget' : kind.replace(/_/g, ' '))

/** What the rerun call's errors mean (POST /admin/jobs/{id}/rerun). */
export function rerunError(status: number, detail: string | undefined): string {
  if (status === 0) return 'Could not reach the server. Check your connection, then try again.'
  if (status === 401) return 'Your sign-in expired. Sign in again.'
  if (status === 403) return 'Only admins can re-run jobs.'
  if (status === 404) return 'This job no longer exists.'
  if (detail === 'video_gone') return 'The original video is gone (deleted after 30 days). It cannot be re-run.'
  if (status === 409) return 'This job is already uploading or being analyzed.'
  return `The server had a problem (${status}). Try again in a minute.`
}

/** A short date and time in the viewer's zone: "Nov 30, 14:05". */
export const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '–'
