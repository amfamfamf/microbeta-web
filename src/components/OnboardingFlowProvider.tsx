import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { TRAIN_DAYS_ON } from '../lib/flags'
import { advance, answer, back, finishedFlow, initialFlow, isAboutComplete, skip, type FlowState } from '../lib/onboardingFlow'
import { OnboardingFlowContext } from '../lib/onboardingFlowContext'
import { loadFlow, saveFlow } from '../lib/onboardingFlowStore'
import { supabase } from '../lib/supabase'

/** Existing user? Any plan, job or injury row, or a complete profile. null = could not tell. */
async function isExistingUser(uid: string): Promise<boolean | null> {
  if (!supabase) return null
  const sb = supabase
  const rows = await Promise.all(['training_plans', 'jobs', 'injuries'].map((t) => sb.from(t).select('id').limit(1)))
  if (rows.some((r) => r.error)) return null
  if (rows.some((r) => (r.data?.length ?? 0) > 0)) return true
  const p = await sb.from('profiles').select('max_grade,days_per_week,train_days,height_cm,weight_kg,sex').eq('user_id', uid).maybeSingle()
  if (p.error) return null
  return isAboutComplete(p.data, TRAIN_DAYS_ON)
}

/**
 * Onboarding flow state per user. A saved step wins. With nothing saved, people who already have data skip the flow (done).
 * If we cannot tell, we fail open (done) so nobody is locked out. Every change is saved at once.
 */
export function OnboardingFlowProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id ?? null
  const [state, setState] = useState<FlowState>(initialFlow)
  const [loaded, setLoaded] = useState(false)
  const loadedFor = useRef<string | null>(null)

  useEffect(() => {
    if (!uid) {
      loadedFor.current = null
      return
    }
    if (loadedFor.current === uid) return
    loadedFor.current = uid
    let alive = true
    const saved = loadFlow(uid)
    const start: Promise<FlowState> = saved
      ? Promise.resolve(saved)
      : isExistingUser(uid)
          .catch(() => null)
          .then((existing) => {
            const st = existing === false ? initialFlow() : finishedFlow()
            saveFlow(uid, st)
            return st
          })
    void start.then((st) => {
      if (!alive) return
      setState(st)
      setLoaded(true)
    })
    return () => {
      alive = false
      if (loadedFor.current === uid) loadedFor.current = null
    }
  }, [uid])

  const change = useCallback(
    (fn: (s: FlowState) => FlowState) => {
      setState((s) => {
        const next = fn(s)
        if (uid) saveFlow(uid, next)
        return next
      })
    },
    [uid],
  )

  const value = {
    loaded: !uid || loaded,
    state,
    advance: useCallback(() => change(advance), [change]),
    skip: useCallback(() => change(skip), [change]),
    back: useCallback(() => change(back), [change]),
    answer: useCallback((injured: boolean) => change((s) => answer(s, injured)), [change]),
  }
  return <OnboardingFlowContext.Provider value={value}>{children}</OnboardingFlowContext.Provider>
}
