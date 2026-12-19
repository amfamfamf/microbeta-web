import { createContext, useContext } from 'react'
import type { FlowState } from './onboardingFlow.ts'
import { initialFlow } from './onboardingFlow.ts'

export interface FlowCtx {
  /** False until the saved or legacy state of this user is known. */
  loaded: boolean
  state: FlowState
  advance: () => void
  skip: () => void
  back: () => void
  /** Last step: record the injury answer and finish the flow. */
  answer: (injured: boolean) => void
}

const noop = () => {}
export const OnboardingFlowContext = createContext<FlowCtx>({ loaded: true, state: initialFlow(), advance: noop, skip: noop, back: noop, answer: noop })

export const useOnboardingFlow = () => useContext(OnboardingFlowContext)
