import { useEffect, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Spinner } from './Layout'
import { useUnlock } from '../lib/unlockContext'
import type { Gated } from '../lib/unlock'

/**
 * Progressive onboarding gate (inside RequireInvite): while the tab is still locked the user goes to Profile; when the page is
 * shown it counts as viewed (which opens the next tab). Waits until the user's state is known, so nobody with data is bounced.
 */
export function RequireUnlocked({ tab, children }: { tab: Gated; children: ReactNode }) {
  const { loaded, unlocked, markSeen } = useUnlock()
  const open = loaded && unlocked[tab]
  useEffect(() => {
    if (open) markSeen(tab)
  }, [open, tab, markSeen])
  if (!loaded) return <Spinner />
  if (!unlocked[tab]) return <Navigate to="/account" replace />
  return <>{children}</>
}

/** "Next: check your recovery plan →": a short pointer to the tab that just opened, until the user has been there. */
export function NextNudge({ show, to, children }: { show: boolean; to: string; children: ReactNode }) {
  if (!show) return null
  return (
    <a className="next-nudge" href={`#${to}`}>
      <span>{children}</span>
      <span className="area-chev row-chev" aria-hidden />
    </a>
  )
}
