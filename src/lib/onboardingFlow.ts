import type { ProfileRow } from './profile.ts'

/**
 * The 7-step onboarding flow (2026-12-18): which step the climber is on, which steps they finished or skipped, and where
 * they land. Pure state, no React. Kept per user in localStorage (`onboardingFlowStore`) so a closed app resumes in place.
 */
export const STEPS = ['intro', 'about', 'learn-strength', 'strengths', 'payoff', 'learn-injuries', 'injured'] as const
export type StepId = (typeof STEPS)[number]
export type StepStatus = 'done' | 'skipped'

/** Steps with a skip button (Strengths: "Skip"; Injuries education: "Not now"). */
export const SKIPPABLE: readonly StepId[] = ['strengths', 'learn-injuries']

export interface FlowState {
  step: StepId
  /** Set when the climber moves on from a step (Continue = done, Skip / Not now = skipped). Back keeps it. */
  status: Partial<Record<StepId, StepStatus>>
  /** The answer on the last step; null until given. */
  injured: boolean | null
  /** The flow is over: every screen is open and the climber has landed. */
  done: boolean
}

export const initialFlow = (): FlowState => ({ step: 'intro', status: {}, injured: null, done: false })
/** An existing climber (has a profile, plan, climb or injury): no flow, everything stays open. */
export const finishedFlow = (): FlowState => ({ ...initialFlow(), step: 'injured', done: true })

export const stepIndex = (s: StepId): number => STEPS.indexOf(s)
export const canGoBack = (st: FlowState): boolean => !st.done && stepIndex(st.step) > 0
export const canSkip = (st: FlowState): boolean => !st.done && SKIPPABLE.includes(st.step)
/** The step after this one, or null on the last. */
export const nextStep = (s: StepId): StepId | null => STEPS[stepIndex(s) + 1] ?? null
export const prevStep = (s: StepId): StepId | null => STEPS[stepIndex(s) - 1] ?? null

const move = (st: FlowState, mark: StepStatus): FlowState => {
  if (st.done) return st
  const n = nextStep(st.step)
  // The last step only ends through `answer`.
  if (!n) return st
  return { ...st, step: n, status: { ...st.status, [st.step]: mark } }
}
/** Continue. */
export const advance = (st: FlowState): FlowState => move(st, 'done')
/** Skip / Not now: only on skippable steps. */
export const skip = (st: FlowState): FlowState => (canSkip(st) ? move(st, 'skipped') : st)
/** Back: one screen earlier, nothing is lost. */
export function back(st: FlowState): FlowState {
  const p = prevStep(st.step)
  return canGoBack(st) && p ? { ...st, step: p } : st
}
/** The last question. Yes lands on Recovery, No on the Training plan. */
export function answer(st: FlowState, injured: boolean): FlowState {
  if (st.done || st.step !== 'injured') return st
  return { ...st, injured, done: true, status: { ...st.status, injured: 'done' } }
}
export const landing = (injured: boolean): '/recovery' | '/plan' => (injured ? '/recovery' : '/plan')
/** Strengths were skipped (or never given): the payoff has no grade to show. */
export const strengthsSkipped = (st: FlowState): boolean => st.status.strengths === 'skipped'

const isStep = (v: unknown): v is StepId => typeof v === 'string' && (STEPS as readonly string[]).includes(v)
const isStatus = (v: unknown): v is StepStatus => v === 'done' || v === 'skipped'

/** Read stored text back; anything odd gives the first step (never throws). */
export function parseFlow(raw: string | null | undefined): FlowState {
  try {
    if (!raw) return initialFlow()
    const o = JSON.parse(raw) as Partial<FlowState> | null
    if (!o || typeof o !== 'object') return initialFlow()
    const status: FlowState['status'] = {}
    if (o.status && typeof o.status === 'object') {
      for (const [k, v] of Object.entries(o.status)) if (isStep(k) && isStatus(v)) status[k] = v
    }
    return {
      step: isStep(o.step) ? o.step : 'intro',
      status,
      injured: typeof o.injured === 'boolean' ? o.injured : null,
      done: o.done === true,
    }
  } catch {
    return initialFlow()
  }
}
export const serializeFlow = (st: FlowState): string => JSON.stringify(st)

/** About you: grade, training days, height, weight and sex. Equipment does not count (empty is a valid answer). */
export function isAboutComplete(row: Pick<ProfileRow, 'max_grade' | 'days_per_week' | 'train_days' | 'height_cm' | 'weight_kg' | 'sex'> | null, trainDaysOn: boolean): boolean {
  if (!row) return false
  const days = trainDaysOn ? (row.train_days?.length ?? 0) > 0 : row.days_per_week != null
  return !!row.max_grade && days && row.height_cm != null && row.weight_kg != null && !!row.sex
}

/** Server copy of the flow (contract v1.66). `step` is null until the first write. */
export interface ServerFlow {
  step: string | null
  status: Record<string, string>
  injured: boolean | null
}

/** Server value as a flow, or null when the server holds nothing yet. */
export function flowFromServer(o: ServerFlow | null | undefined): FlowState | null {
  if (!o || typeof o !== 'object') return null
  const status: FlowState['status'] = {}
  if (o.status && typeof o.status === 'object') {
    for (const [k, v] of Object.entries(o.status)) if (isStep(k) && isStatus(v)) status[k] = v
  }
  const injured = typeof o.injured === 'boolean' ? o.injured : null
  if (!isStep(o.step) && Object.keys(status).length === 0 && injured === null) return null
  return { step: isStep(o.step) ? o.step : 'intro', status, injured, done: injured !== null || status.injured === 'done' }
}

/** The fields we write to the server (POST /onboarding). */
export const flowToServer = (st: FlowState): ServerFlow => ({ step: st.step, status: { ...st.status }, injured: st.injured })

/** Local and server copies: a finished flow wins, else the one further along; a tie keeps the local copy. */
export function mergeFlow(local: FlowState, server: FlowState | null): FlowState {
  if (!server || local.done) return local
  if (server.done) return server
  return stepIndex(server.step) > stepIndex(local.step) ? server : local
}
