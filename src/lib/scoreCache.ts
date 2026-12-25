import type { StrengthScore } from './api.ts'

/**
 * The last `/strength/score` answer, kept per user in localStorage so the Profile page can show the real grade at once
 * (stale-while-revalidate: the fresh answer replaces it). Every access is in try/catch: storage can be missing or full.
 * Cleared on sign-out (`clearScoreCache`).
 */
// v1.97 (six areas): `tension` changed meaning (board tests -> core) and `board` is new, so an estimate kept under the old prefix is never read.
const PREFIX = 'sendsei.score2.'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>
const store = (): Store | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function readScoreCache(uid: string, s: Store | null = store()): StrengthScore | null {
  try {
    const raw = s?.getItem(PREFIX + uid)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<StrengthScore>
    return Array.isArray(v.strength) ? { strength: v.strength, grade_estimate: v.grade_estimate ?? null } : null
  } catch {
    return null
  }
}

export function writeScoreCache(uid: string, score: StrengthScore, s: Store | null = store()): void {
  try {
    s?.setItem(PREFIX + uid, JSON.stringify(score))
  } catch {
    // Not cached: the next load shows the skeleton instead.
  }
}

/** Every user's cached score (sign-out: the next person on this browser must not see it). */
export function clearScoreCache(s: Store | null = store()): void {
  try {
    if (!s) return
    const keys: string[] = []
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i)
      if (k?.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach((k) => s.removeItem(k))
  } catch {
    // Nothing to clear.
  }
}
