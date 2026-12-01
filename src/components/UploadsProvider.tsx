import { useEffect, type ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { UploadsContext } from '../lib/uploads'
import { managerFor, releaseManager } from '../lib/uploadRunner'

/** One upload manager per signed-in user, above the router so uploads survive navigation. Sign-out stops it. */
export function UploadsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id ?? null
  useEffect(() => {
    if (!uid) releaseManager()
  }, [uid])
  return <UploadsContext.Provider value={uid ? managerFor(uid) : null}>{children}</UploadsContext.Provider>
}
