/**
 * Where the user was on the Recovery plan page: which injury tab, and per injury which phase they were looking at
 * (the stepper's selection, not their progress). Kept per user in localStorage so closing the app or switching tabs
 * leaves it as it was. Ids and numbers only; never the user's words. Pure: the storage is passed in.
 */
type Store = Pick<Storage, 'getItem' | 'setItem'>

export interface RecoveryView {
  tab: string | null
  /** injury id → phase index being viewed (absent = the current phase). */
  phases: Record<string, number>
}

const KEY = 'ss-recovery-view:'
const EMPTY: RecoveryView = { tab: null, phases: {} }

export function parseView(raw: string | null): RecoveryView {
  try {
    const o = JSON.parse(raw ?? 'null')
    const phases: Record<string, number> = {}
    for (const [k, v] of Object.entries(o?.phases ?? {})) if (Number.isInteger(v) && (v as number) >= 0) phases[k] = v as number
    return { tab: typeof o?.tab === 'string' ? o.tab : null, phases }
  } catch {
    return EMPTY
  }
}

export function createViewStore(storage: () => Store | null) {
  const read = (uid: string): RecoveryView => {
    try {
      return parseView(storage()?.getItem(KEY + uid) ?? null)
    } catch {
      return EMPTY
    }
  }
  const write = (uid: string, v: RecoveryView) => {
    try {
      storage()?.setItem(KEY + uid, JSON.stringify(v))
    } catch {
      // Storage blocked or full: the page still works.
    }
  }
  return {
    get: read,
    setTab(uid: string, id: string) {
      write(uid, { ...read(uid), tab: id })
    },
    /** `index` null = back to the current phase. */
    setPhase(uid: string, id: string, index: number | null) {
      const v = read(uid)
      const phases = { ...v.phases }
      if (index == null) delete phases[id]
      else phases[id] = index
      write(uid, { ...v, phases })
    },
  }
}

/** The tab to show: the saved one when that injury still exists, else the first. */
export const pickTab = (saved: string | null, ids: string[]): string | null => (saved && ids.includes(saved) ? saved : (ids[0] ?? null))

/** The phase to show for an injury: the saved one when it still exists in the plan, else null (the current phase). */
export const pickPhase = (saved: number | undefined, phaseCount: number): number | null =>
  saved !== undefined && Number.isInteger(saved) && saved >= 0 && saved < phaseCount ? saved : null

export const viewStore = createViewStore(() => {
  try {
    return localStorage
  } catch {
    return null
  }
})

/** A single remembered tab id per user (the Training plan page's session tab). */
export function createTabStore(storage: () => Store | null, prefix: string) {
  return {
    get(uid: string): string | null {
      try {
        return storage()?.getItem(prefix + uid) ?? null
      } catch {
        return null
      }
    },
    set(uid: string, id: string) {
      try {
        storage()?.setItem(prefix + uid, id)
      } catch {
        // Not remembered: fine.
      }
    },
  }
}

export const planTabStore = createTabStore(() => {
  try {
    return localStorage
  } catch {
    return null
  }
}, 'ss-plan-tab:')
