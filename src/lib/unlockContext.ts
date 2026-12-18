import { createContext, useContext } from 'react'
import type { ProfileRow } from './profile.ts'
import type { Flags, Gated } from './unlock.ts'

export interface UnlockValue {
  /** The user's state is known (profile read, existing-user check done). Guards wait for it. */
  loaded: boolean
  /** Which gated tabs are open. */
  unlocked: Flags
  /** Which pages the user has viewed. */
  seen: Flags
  /** Tabs that just opened and are playing their "poof" now. */
  fresh: Gated[]
  /** Tabs open but not viewed yet: a small dot (never for an existing user). */
  dot: Flags
  /** The page was shown: may unlock the next tab. */
  markSeen: (k: Gated) => void
  /** The Profile page saved a row: About you may now be complete. */
  reportProfile: (row: ProfileRow) => void
}

export const UnlockContext = createContext<UnlockValue | null>(null)

export function useUnlock(): UnlockValue {
  const v = useContext(UnlockContext)
  if (!v) throw new Error('useUnlock needs UnlockProvider')
  return v
}
