/**
 * One short helper line for an INSTRUCTION that used to be a page subtitle. It shows for the first 3 visits of that page,
 * or until the user dismisses it. State is in localStorage (one key per page). Pure helpers, node-tested.
 */
export const HELPER_VISITS = 3

export interface HelperState {
  visits: number
  dismissed: boolean
}

export const showHelper = (s: HelperState): boolean => !s.dismissed && s.visits <= HELPER_VISITS

const key = (id: string) => `sendsei.helper.${id}`

export function parseHelper(raw: string | null): HelperState {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<HelperState>) : {}
    return { visits: Number.isFinite(v.visits) ? Math.max(0, Math.floor(v.visits as number)) : 0, dismissed: v.dismissed === true }
  } catch {
    return { visits: 0, dismissed: false }
  }
}

export function readHelper(id: string, store: Pick<Storage, 'getItem'> = localStorage): HelperState {
  try {
    return parseHelper(store.getItem(key(id)))
  } catch {
    return { visits: 0, dismissed: false }
  }
}

export function writeHelper(id: string, s: HelperState, store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(key(id), JSON.stringify(s))
  } catch {
    /* private mode: the line just shows each time */
  }
}
