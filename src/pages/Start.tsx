import { useEffect, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ClimbingProfile } from '../components/ClimbingProfile'
import { logEvent } from '../lib/analytics'
import { makePlan, scoreStrength } from '../lib/api'
import { useAuth } from '../lib/auth'
import { devFakeActive } from '../lib/devFake'
import { canGoBack, canSkip, landing, stepIndex, STEPS, strengthsSkipped, type StepId } from '../lib/onboardingFlow'
import { useOnboardingFlow } from '../lib/onboardingFlowContext'

const TITLE: Record<StepId, string> = {
  intro: 'Let’s personalize your training',
  about: 'About you',
  'learn-strength': 'What holds you back',
  strengths: 'Your strength',
  payoff: 'Your starting point',
  'learn-injuries': 'Injuries',
  injured: 'Are you currently injured?',
}

/**
 * Fun facts on About you. Every number comes from our own grade-estimate formulas, not from outside data:
 * backend microbeta/strength.py (SCORE_TARGETS vs SCORE_TARGETS_FEMALE: V6 finger 1.30 vs 1.23 x bodyweight, V6 pull-up 1.35
 * vs 1.25) and microbeta/plan_rules.py height_factor (1% per 5 cm shorter, capped at 4%). Both apply only to the two 1RM
 * tests (finger and pull-up), see CONTRACT.md v1.53. Change a fact here only with the formula.
 */
const FACTS = [
  'For a V6, our model asks women for about 5% less finger strength and 7% less pull-up strength than men, relative to body weight.',
  'Our model asks for about 1% more finger and pull-up strength for every 5 cm you are shorter, up to 4%.',
]

const LIMITERS = [
  ['Pulling strength', 'How much weight you can pull on big holds.'],
  ['Finger strength', 'How hard you can hang on small edges.'],
  ['Power', 'How fast you can move for one hard move.'],
  ['Power endurance', 'How long you can keep hard moves going.'],
]

const INJURY_POINTS = [
  'We diagnose your injury.',
  'We estimate how long recovery takes.',
  'You get exercises for each recovery phase.',
  'You keep improving at climbing while you recover.',
]

function Screen({ title, children, actions }: { title: string; children?: ReactNode; actions: ReactNode }) {
  return (
    <>
      <h1 className="flow-title">{title}</h1>
      {children}
      <div className="flow-actions">{actions}</div>
    </>
  )
}

/**
 * Onboarding `/start` (2026-12-18): 7 steps, one primary button each, Back on every screen but the first. The flow state
 * lives in OnboardingFlowProvider (saved per user), so a closed app comes back to the same step. One ClimbingProfile stays
 * mounted for steps 2 to 5 so the form, autosave and score persist while the user moves between screens.
 */
export function Start() {
  const { session } = useAuth()
  const nav = useNavigate()
  const { loaded, state, advance, skip, back, answer } = useOnboardingFlow()
  const uid = session!.user.id
  const step = state.step
  useEffect(() => {
    document.title = 'Get started · Sendsei'
    return () => {
      document.title = 'Sendsei'
    }
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])
  if (loaded && state.done && state.injured == null) return <Navigate to="/plan" replace />

  const profileMode = step === 'about' ? 'about' : step === 'strengths' ? 'strengths' : step === 'payoff' ? 'payoff' : step === 'learn-strength' ? 'hidden' : null
  const finish = (injured: boolean) => {
    answer(injured)
    if (import.meta.env.DEV && devFakeActive()) nav(`/dev/start/done?injured=${injured ? 1 : 0}`, { replace: true })
    else nav(landing(injured), { replace: true })
  }

  let body: ReactNode = null
  switch (step) {
    case 'intro':
      body = (
        <Screen title={TITLE.intro} actions={<button type="button" className="btn wide" onClick={advance}>Continue</button>}>
          <p className="flow-lead">We’ll ask a series of questions to personalize your training plan.</p>
        </Screen>
      )
      break
    case 'about':
      body = (
        <Screen title={TITLE.about} actions={<button type="button" className="btn wide" onClick={advance}>Continue</button>}>
          <section className="card flow-facts" aria-label="Did you know">
            {FACTS.map((f) => (
              <p key={f} className="muted small">{f}</p>
            ))}
          </section>
        </Screen>
      )
      break
    case 'learn-strength':
      body = (
        <Screen title={TITLE['learn-strength']} actions={<button type="button" className="btn wide" onClick={advance}>Continue</button>}>
          <p className="flow-lead">We find the physical limiter that stops you from the next grade. It is one of four things.</p>
          <ul className="card flow-list">
            {LIMITERS.map(([h, d]) => (
              <li key={h}>
                <strong>{h}</strong>
                <span className="muted small">{d}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">Your plan trains the weakest one.</p>
        </Screen>
      )
      break
    case 'strengths':
      body = (
        <div className="flow-actions-top">
          <h1 className="flow-title">{TITLE.strengths}</h1>
          <p className="flow-lead">Add any numbers you know. Leave the rest empty.</p>
        </div>
      )
      break
    case 'payoff':
      body = <h1 className="flow-title">{TITLE.payoff}</h1>
      break
    case 'learn-injuries':
      body = (
        <Screen
          title={TITLE['learn-injuries']}
          actions={
            <>
              <button type="button" className="btn wide" onClick={advance}>Continue</button>
              <button type="button" className="btn ghost wide" onClick={skip}>Not now</button>
            </>
          }
        >
          <ul className="card flow-list">
            {INJURY_POINTS.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Screen>
      )
      break
    case 'injured':
      body = (
        <Screen
          title={TITLE.injured}
          actions={
            <>
              <button type="button" className="btn wide" onClick={() => finish(true)}>Yes, tailor my training plan to help me recover faster</button>
              <button type="button" className="btn ghost wide" onClick={() => finish(false)}>No, show me my training plan</button>
            </>
          }
        />
      )
      break
  }

  const profileActions =
    step === 'strengths' ? (
      <>
        <button type="button" className="btn wide" onClick={advance}>Continue</button>
        {canSkip(state) && (
          <button type="button" className="btn ghost wide" onClick={skip}>Skip</button>
        )}
      </>
    ) : step === 'payoff' ? (
      <button type="button" className="btn wide" onClick={advance}>Continue</button>
    ) : null

  return (
    <div className="stack flow-page">
      <div className="flow-head">
        {canGoBack(state) ? (
          <button type="button" className="btn small ghost flow-back" onClick={back} aria-label="Back">
            <span className="area-chev flow-back-chev" aria-hidden /> Back
          </button>
        ) : (
          <span />
        )}
        <span className="muted small" aria-label={`Step ${stepIndex(step) + 1} of ${STEPS.length}`}>
          {stepIndex(step) + 1} / {STEPS.length}
        </span>
      </div>
      {body}
      {profileMode && (
        <ClimbingProfile
          uid={uid}
          flow={profileMode}
          onScore={(signal, body) => scoreStrength(session!.access_token, signal, body)}
          onRebuild={async () => {
            const { plan: built } = await makePlan(session!.access_token)
            logEvent('plan_made', { status: built.status, days: built.days_per_week, source: built.text_source })
          }}
        />
      )}
      {step === 'payoff' && strengthsSkipped(state) && (
        <p className="muted small">No grade estimate yet. Add strength numbers in Profile.</p>
      )}
      {profileActions && <div className="flow-actions">{profileActions}</div>}
    </div>
  )
}
