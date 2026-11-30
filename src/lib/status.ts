import type { JobStatus } from './types'

/**
 * The one status mapping for every surface (organize rows, upload step, My videos, route page, job page pill,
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
 * v1.25 analysis progress (`jobs.progress` / `uploads.progress`) as a whole percent 0–100, or null when the server
 * gives none yet (older backend, or not started).
 */
export function progressPct(progress: number | null | undefined): number | null {
  if (progress == null || !Number.isFinite(progress)) return null
  return Math.max(0, Math.min(100, Math.round(progress)))
}
