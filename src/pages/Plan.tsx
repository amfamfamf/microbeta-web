import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { ErrorBox, Spinner } from '../components/Layout'
import { logEvent } from '../lib/analytics'
import { makePlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import { blockText, DISCLAIMER, gapText, sessionLength, type Plan as PlanData, type PlanRow } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'

type Loaded = { hasProfile: boolean; row: PlanRow | null }

/**
 * Training plan `/plan` (contract v1.29 §2): the newest `training_plans` row, or a button that makes one from the
 * saved profile (POST /plans). The disclaimer shows on every plan view, never behind a tap.
 */
export function Plan() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [data, setData] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [making, setMaking] = useState(false)
  const [makeError, setMakeError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState(false)
  const viewed = useRef<string | null>(null)

  useEffect(() => {
    let live = true
    const sb = requireSupabase()
    Promise.all([
      sb.from('profiles').select('user_id').eq('user_id', uid).maybeSingle(),
      sb.from('training_plans').select('id, plan, created_at').order('created_at', { ascending: false }).limit(1),
    ]).then(([p, t]) => {
      if (!live) return
      if (p.error || t.error) setLoadError('We could not load your plan. Check your connection, then tap “Try again”.')
      else setData({ hasProfile: !!p.data, row: ((t.data ?? [])[0] as PlanRow | undefined) ?? null })
    })
    return () => {
      live = false
    }
  }, [uid, nonce])

  useEffect(() => {
    if (data?.row && viewed.current !== data.row.id) {
      viewed.current = data.row.id
      logEvent('plan_view', { status: data.row.plan.status })
    }
  }, [data])

  if (loadError)
    return (
      <ErrorBox
        message={loadError}
        onRetry={() => {
          setLoadError(null)
          setNonce((n) => n + 1)
        }}
      />
    )
  if (!data) return <Spinner label="Loading your plan…" />

  const make = async () => {
    setMaking(true)
    setMakeError(null)
    try {
      const { plan_id, plan } = await makePlan(session!.access_token)
      logEvent('plan_made', { status: plan.status, days: plan.days_per_week, source: plan.text_source })
      setData({ hasProfile: true, row: { id: plan_id, plan, created_at: new Date().toISOString() } })
      window.scrollTo({ top: 0 })
    } catch (e) {
      setMakeError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    } finally {
      setMaking(false)
    }
  }

  const makeButton = (label: string, ghost = false) => (
    <div className="plan-make">
      <button type="button" className={'btn wide' + (ghost ? ' ghost' : '')} onClick={make} disabled={making}>
        {making ? 'Making your plan…' : label}
      </button>
      <p className="small" role="status" aria-live="polite">
        {making && <span className="muted">This takes up to 30 seconds.</span>}
        {makeError && <span className="err">{makeError}</span>}
      </p>
    </div>
  )

  if (!data.row)
    return (
      <div className="stack plan-page">
        <div>
          <h1>Training plan</h1>
          <p className="muted">A week of sessions built from your climber profile and the cues from your recent climbs.</p>
        </div>
        {data.hasProfile ? (
          <div className="card stack">
            <p>Your profile is saved. Sendsei can make your first plan now.</p>
            {makeButton('Make my plan')}
          </div>
        ) : (
          <div className="card stack">
            <p>Save your climber profile first. The plan uses your grade, training days and injuries.</p>
            <Link to="/profile" className="btn wide">
              Set up my profile
            </Link>
          </div>
        )}
      </div>
    )

  const plan = data.row.plan
  const made = new Date(data.row.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="stack plan-page">
      <div>
        <h1>Training plan</h1>
        <p className="muted small">
          Made {made} · {plan.days_per_week} days a week
        </p>
      </div>

      {plan.see_physio.length > 0 && (
        <div className="banner warn" role="note">
          {plan.see_physio.map((s, i) => (
            <p key={i}>{s.text}</p>
          ))}
          {plan.status === 'see_physio' && <p>This plan has no climbing sessions until then.</p>}
        </div>
      )}

      <p className="banner info plan-disclaimer">{plan.disclaimer || DISCLAIMER}</p>

      {plan.summary && <p className="plan-summary">{plan.summary}</p>}

      {plan.focus.length > 0 && (
        <section className="card plan-section" aria-labelledby="pl-focus">
          <h2 id="pl-focus">What to work on</h2>
          <ul className="plan-list">
            {plan.focus.map((f) => (
              <li key={f.category}>
                <strong>{f.category}</strong>
                <span className="muted small">{f.why}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {plan.gaps.length > 0 && (
        <section className="card plan-section" aria-labelledby="pl-gaps">
          <h2 id="pl-gaps">Strength gaps</h2>
          <ul className="plan-list">
            {plan.gaps.map((g) => (
              <li key={g.test}>{gapText(g)}</li>
            ))}
          </ul>
        </section>
      )}

      {plan.excluded.length > 0 && (
        <section className="card plan-section" aria-labelledby="pl-excl">
          <h2 id="pl-excl">Left out for safety</h2>
          <ul className="plan-list">
            {plan.excluded.map((x) => (
              <li key={x.exercise_id}>
                <strong>{x.name}</strong>
                <span className="muted small">{x.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="plan-week" aria-labelledby="pl-week">
        <h2 id="pl-week">Your week</h2>
        <ol className="plan-days">
          {plan.sessions.map((s) => (
            <Day key={s.day} s={s} />
          ))}
        </ol>
      </section>

      <div className="plan-footer stack">
        <p className="muted small">
          Changed your profile or climbed more? Make a new plan. You can make 5 a day. <Link to="/profile">Edit profile</Link>
        </p>
        {makeButton('Make a new plan', true)}
      </div>

      <div className="plan-feedback">
        <button type="button" className="btn ghost wide" onClick={() => setFeedback(true)}>
          Give feedback
        </button>
      </div>
      {feedback && (
        <FeatureRequestSheet
          kind="plan"
          onClose={() => setFeedback(false)}
          // No text in the event: only that feedback was sent, and on which kind of plan.
          onSent={() => logEvent('plan_feedback', { status: plan.status })}
        />
      )}
    </div>
  )
}

function Day({ s }: { s: PlanData['sessions'][number] }) {
  const rest = s.kind === 'rest'
  return (
    <li className={'card plan-day' + (rest ? ' rest' : '')}>
      <div className="plan-day-head">
        <span className="plan-day-n">Day {s.day}</span>
        <span className="muted small">{sessionLength(s)}</span>
      </div>
      {!rest && <h3>{s.title}</h3>}
      {s.blocks.length > 0 && (
        <ul className="plan-blocks">
          {s.blocks.map((b, i) => (
            <li key={i}>
              <span>{b.name}</span>
              <span className="muted small">{blockText(b)}</span>
            </li>
          ))}
        </ul>
      )}
      {s.note && <p className="small plan-note">{s.note}</p>}
    </li>
  )
}
