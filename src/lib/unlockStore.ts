import { GATED, noFlags, type Flags, type Gated } from './unlock.ts'

/**
 * The onboarding state kept on this device, per user (localStorage, all in try/catch). The seam for the backend's per-user
 * unlock state: when it ships, `load`/`save` read and write that instead.
 */
export interface Local {
  /** Unlocked before (never taken back). */
  stored: Flags
  /** Pages viewed. */
  seen: Flags
  /** Tabs whose unlock animation has played. */
  played: Gated[]
  /** Existing-user check done once: true = has data (everything open); null = not checked yet. */
  legacy: boolean | null
}
type Store = Pick<Storage, 'getItem' | 'setItem'>
const KEY = 'sendsei.unlock.'
const store = (): Store | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}
export const emptyLocal = (): Local => ({ stored: noFlags(), seen: noFlags(), played: [], legacy: null })

const flags = (v: unknown): Flags => {
  const o = (v ?? {}) as Partial<Flags>
  return { recovery: o.recovery === true, plan: o.plan === true, climbs: o.climbs === true }
}

export function loadLocal(uid: string, s: Store | null = store()): Local {
  try {
    const raw = s?.getItem(KEY + uid)
    if (!raw) return emptyLocal()
    const v = JSON.parse(raw) as Partial<Local>
    return {
      stored: flags(v.stored),
      seen: flags(v.seen),
      played: Array.isArray(v.played) ? v.played.filter((k): k is Gated => (GATED as string[]).includes(k)) : [],
      legacy: typeof v.legacy === 'boolean' ? v.legacy : null,
    }
  } catch {
    return emptyLocal()
  }
}

export function saveLocal(uid: string, l: Local, s: Store | null = store()): void {
  try {
    s?.setItem(KEY + uid, JSON.stringify(l))
  } catch {
    // Not kept: the animation may play again on the next visit.
  }
}
