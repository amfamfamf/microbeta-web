import { parseFlow, serializeFlow, type FlowState } from './onboardingFlow.ts'

type Store = Pick<Storage, 'getItem' | 'setItem'>
const KEY = 'sendsei.flow.'
const store = (): Store | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** The saved flow for this user, or null when none was saved yet (new device: the existing-user check decides). */
export function loadFlow(uid: string, s: Store | null = store()): FlowState | null {
  try {
    const raw = s?.getItem(KEY + uid)
    return raw ? parseFlow(raw) : null
  } catch {
    return null
  }
}
export function saveFlow(uid: string, st: FlowState, s: Store | null = store()): void {
  try {
    s?.setItem(KEY + uid, serializeFlow(st))
  } catch {
    // Not kept: the climber restarts from the first step next time.
  }
}
