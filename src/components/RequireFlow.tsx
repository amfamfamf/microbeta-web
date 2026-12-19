import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useOnboardingFlow } from '../lib/onboardingFlowContext'
import { Spinner } from './Layout'

/** Inside RequireInvite: until the onboarding flow is done, every app page sends the user to /start. */
export function RequireFlow({ children }: { children: ReactNode }) {
  const { loaded, state } = useOnboardingFlow()
  if (!loaded) return <Spinner />
  if (!state.done) return <Navigate to="/start" replace />
  return <>{children}</>
}
