// DEV only (localhost). /dev/start runs the real <Start /> with a fake signed-in user, an in-memory profile and a fake API.
import { useLayoutEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { setDevFakeActive } from '../lib/devFake'
import * as F from '../lib/onboardingFlow'
import { OnboardingFlowContext, type FlowCtx } from '../lib/onboardingFlowContext'
import { setDevSupabase } from '../lib/supabase'
import { Start } from '../pages/Start'
import { createFakeSupabase, FAKE_TOKEN, FAKE_UID, installFakeApi, seedTables } from './fakeBackend'
import type { Session } from '@supabase/supabase-js'

const SESSION = { access_token: FAKE_TOKEN, user: { id: FAKE_UID, email: 'dev-fake@example.invalid' } } as unknown as Session
const AUTH = {
  ready: true,
  session: SESSION,
  invite: 'invited' as const,
  inviteError: null,
  recheckInvite: () => {},
  signIn: async () => {},
  signOut: async () => {},
  signedOut: false,
  clearSignedOut: () => {},
}

function Banner({ onReset }: { onReset: () => void }) {
  return (
    <div className="card" role="status" style={{ borderColor: 'var(--warning)', color: 'var(--warning)', display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
      <span><strong>DEV fake mode.</strong> Fake user, nothing is saved or sent. Localhost only.</span>
      <button type="button" className="btn small" onClick={onReset}>Reset</button>
    </div>
  )
}

function Fixture({ returning, injury, onReset }: { returning: boolean; injury: boolean; onReset: () => void }) {
  const [ready, setReady] = useState(false)
  const [tables] = useState(() => seedTables(returning, injury))
  const [state, setState] = useState<F.FlowState>(() =>
    returning ? { ...F.initialFlow(), step: 'strengths', status: { intro: 'done', about: 'done', 'learn-strength': 'done' } } : F.initialFlow(),
  )
  useLayoutEffect(() => {
    setDevSupabase(createFakeSupabase(tables))
    const restore = installFakeApi(tables)
    setDevFakeActive(true)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- children must mount only after the fakes are installed
    setReady(true)
    return () => {
      setDevFakeActive(false)
      restore()
      setDevSupabase(null)
    }
  }, [tables])
  const flow = useMemo<FlowCtx>(
    () => ({
      loaded: true,
      state,
      advance: () => setState(F.advance),
      skip: () => setState(F.skip),
      back: () => setState(F.back),
      answer: (injured) => setState((s) => F.answer(s, injured)),
    }),
    [state],
  )
  if (!ready) return null
  return (
    <AuthContext.Provider value={AUTH}>
      <OnboardingFlowContext.Provider value={flow}>
        <Banner onReset={onReset} />
        <Start />
      </OnboardingFlowContext.Provider>
    </AuthContext.Provider>
  )
}

/** `?as=new` (default) | `?as=returning` (resume at the strengths step with a filled profile); `?injury=1` adds an injury. */
export default function DevStart() {
  const [q] = useSearchParams()
  const [nonce, setNonce] = useState(0)
  return <Fixture key={nonce} returning={q.get('as') === 'returning'} injury={q.get('injury') === '1'} onReset={() => setNonce((n) => n + 1)} />
}

export function DevDone() {
  const [q] = useSearchParams()
  const injured = q.get('injured') === '1'
  return (
    <div className="stack">
      <div className="card" role="status" style={{ borderColor: 'var(--warning)', color: 'var(--warning)' }}>
        <strong>DEV fake mode.</strong> Onboarding finished. Nothing was saved.
      </div>
      <h1>Flow complete</h1>
      <p>The real app would go to <code>{F.landing(injured)}</code> next.</p>
      <p><Link className="btn" to={`/dev/start${injured ? '?injury=1' : ''}`}>Start again</Link></p>
    </div>
  )
}
