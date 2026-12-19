import type { JobStatus } from './types'

/**
 * The one status mapping for every surface (organize rows, upload step, Video analysis, route page, job page pill,
 * stepper and text): four app states. A job row exists only after its file is uploaded, and pose starts on upload, so
 * a job still `uploaded` reads Analyzing (the backend starts it; the app offers no Start button).
 */
export type AppState = 'uploading' | 'analyzing' | 'analyzed' | 'failed'

export const APP_WORD: Record<AppState, string> = {
  uploading: 'Uploading',
  analyzing: 'Analyzing',
  analyzed: 'Analyzed',
  failed: 'Failed',
}

export function appState(status: JobStatus | string): AppState {
  if (status === 'ready') return 'analyzed'
  if (status === 'failed') return 'failed'
  return 'analyzing' // uploaded, analyzing, and anything unknown
}

/** Order for a route's summary: its worst video wins (Failed, then Uploading, then Analyzing, then Analyzed). */
const RANK: Record<AppState, number> = { failed: 3, uploading: 2, analyzing: 1, analyzed: 0 }

export function worstState(states: AppState[]): AppState {
  return states.reduce<AppState>((w, s) => (RANK[s] > RANK[w] ? s : w), 'analyzed')
}

/**
 * v1.25 analysis progress (`jobs.progress` / `uploads.progress`) as a whole percent 1–100, or null when there is no
 * real number: missing (older backend), or 0 (not started yet, or an old row, which v1.25 leaves at 0). Null shows an
 * indeterminate bar, or the job page's time estimate.
 */
export function progressPct(progress: number | null | undefined): number | null {
  if (progress == null || !Number.isFinite(progress) || progress <= 0) return null
  return Math.max(0, Math.min(100, Math.round(progress)))
}

/**
 * The job page's estimated time left (shown only without real progress). v1.27 clips run up to 3 minutes, so an
 * estimate can be about 4 minutes: from 90 s on it is in whole minutes ("About 4 min left"), else seconds. Null at
 * 5 s or less (the page says "Almost done" then).
 */
export function timeLeftText(seconds: number): string | null {
  const s = Math.round(seconds)
  if (s <= 5) return null
  if (s < 90) return `About ${s} s left`
  return `About ${Math.round(s / 60)} min left`
}
