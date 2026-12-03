import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { planTabStore } from '../lib/recoveryView'
import { ClimbingProfile, StrengthBadge } from '../components/ClimbingProfile'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { Sheet } from '../components/Sheet'
import { ErrorBox, Spinner } from '../components/Layout'
import { logEvent } from '../lib/analytics'
import { makePlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import { blockText, restDaysLabel, sessionLength, whyPlan, type Plan as PlanData, type PlanRow } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'

/**
 * Training plan `/plan` (contract v1.29 §2, v1.39 auto-rebuild): the newest `training_plans` row.
 * - No plan yet: the page IS the climbing profile form, ending in "Make my plan" (saves the profile, then POST /plans).
 * - With a plan: the server rebuilds it whenever an input changes, so there is no "make a new plan" button. After a
 *   save in "Edit climbing profile" the page calls POST /plans at once ("Updating your plan…") and shows the result;
 *   a rebuild from elsewhere (a new climb, an injury) arrives over Realtime.
 * - Top: one line saying the plan is personalized (grade, strength, injuries, recent attempts); then the sessions as
 *   a summary list, each opening to its breakdown; last, "Why this plan fits you". No warnings here: Recovery owns them.
 */
export function Plan() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [row, setRow] = useState<PlanRow | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [feedback, setFeedback] = useState(false)
  const [editing, setEditing] = useState(false)
  /** What the edit sheet's bar says after a save. */
  const [savedNote, setSavedNote] = useState('Saved.')
  const viewed = useRef<string | null>(null)
  /** The session tab (its day number), remembered per user. */
  const [tabDay, setTabDay] = useState<string | null>(() => planTabStore.get(uid))

  useEffect(() => {
    let live = true
    const sb = requireSupabase()
    sb.from('training_plans')
      .select('id, plan, created_at, inputs')
      .order('created_at', { ascending: false })
      .limit(1)
      .then((t) => {
        if (!live) return
        if (t.error) setLoadError('We could not load your plan. Check your connection, then tap “Try again”.')
        else setRow(((t.data ?? [])[0] as PlanRow | undefined) ?? null)
      })
    // v1.39: a rebuild stores a new row; show it live (a new climb, an injury change, a save on another device).
    const channel = sb
      .channel(`plans-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'training_plans', filter: `user_id=eq.${uid}` }, (payload) => {
        const r = payload.new as PlanRow
        if (r?.id && r.plan) setRow((prev) => (prev && prev.created_at > r.created_at ? prev : { id: r.id, plan: r.plan, created_at: r.created_at, inputs: r.inputs }))
      })
      .subscribe()
    return () => {
      live = false
      sb.removeChannel(channel)
    }
  }, [uid, nonce])

  useEffect(() => {
    if (row && viewed.current !== row.id) {
      viewed.current = row.id
      logEvent('plan_view', { status: row.plan.status })
    }
  }, [row])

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
  if (row === undefined) return <Spinner label="Loading your plan…" />

  /** POST /plans ("build it now") and show the result. Throws (with a message) when it fails. */
  const buildNow = async () => {
    const { plan_id, plan } = await makePlan(session!.access_token)
    logEvent('plan_made', { status: plan.status, days: plan.days_per_week, source: plan.text_source })
    setRow((prev) => (prev?.id === plan_id ? prev && { ...prev, plan } : { id: plan_id, plan, created_at: new Date().toISOString() }))
    setNonce((n) => n + 1) // the POST answer has no `inputs`: read the row again for the "why"
  }

  // First visit: a friendly start. The CTA opens the climbing profile; saving it builds the first plan.
  if (!row)
    return (
      <div className="stack plan-page">
        <h1>Training plan</h1>
        <div className="card center-text empty-card">
          <h2>Your training plan starts here</h2>
          <p className="muted">Tell us your grade and how often you climb. We’ll build a week of sessions around you.</p>
          <button type="button" className="btn" aria-haspopup="dialog" onClick={() => setEditing(true)}>
            Fill in your climbing profile
          </button>
        </div>
        {editing && (
          <Sheet title="Climbing profile" className="profile-sheet" onClose={() => setEditing(false)}>
            <ClimbingProfile
              uid={uid}
              submitLabel="Save and make my plan"
              busyLabel="Making your plan…"
              onSaved={async () => {
                try {
                  await buildNow()
                  setEditing(false)
                  window.scrollTo({ top: 0 })
                } catch (e) {
                  throw new Error(`Your profile is saved, but the plan was not made: ${e instanceof Error ? e.message : 'try again.'} It also appears here by itself within a minute.`, { cause: e })
                }
              }}
            />
          </Sheet>
        )}
      </div>
    )

  const plan = row.plan
  const d = new Date(row.created_at)
  const updated = `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
  const rest = restDaysLabel(plan)
  const training = plan.sessions.filter((s) => s.kind !== 'rest').sort((a, b) => a.day - b.day)
  const strength = plan.strength ?? null
  const why = whyPlan(plan, row.inputs)
  const active = training.find((t) => String(t.day) === tabDay) ?? training[0] ?? null
  const chooseDay = (day: number) => {
    setTabDay(String(day))
    planTabStore.set(uid, String(day))
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d || !active) return
    e.preventDefault()
    const i = training.findIndex((t) => t.day === active.day)
    const next = training[(i + d + training.length) % training.length]
    chooseDay(next.day)
    document.getElementById(`pl-tab-${next.day}`)?.focus()
  }

  return (
    <div className="stack plan-page">
      <div className="plan-head">
        <div>
          <h1>Training plan</h1>
        </div>
      </div>

      <p className="plan-personal">This plan is personalized to your grade, strength, injuries and recently uploaded attempts.</p>

      <section className="card plan-summary-card" aria-labelledby="pl-week">
        <h2 id="pl-week">Your split</h2>
        {training.length > 0 ? (
          <ul className="plan-daylist">
            {training.map((d) => (
              <li key={d.day}>
                <span className="plan-daylist-n">Day {d.day}</span>
                <span className="plan-daylist-dash" aria-hidden>
                  –
                </span>
                <span>{d.title}</span>
                <span className="muted small plan-daylist-len">{sessionLength(d)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No training days this week.</p>
        )}
        {rest && <p className="muted small plan-rest">{rest}</p>}
      </section>

      {active && (
        <section className="plan-sessions" aria-label="Sessions">
          <div className="pill-tabs" role="tablist" aria-label="Sessions">
            {training.map((t) => (
              <button
                key={t.day}
                id={`pl-tab-${t.day}`}
                type="button"
                role="tab"
                className="chip"
                aria-selected={t.day === active.day}
                aria-controls="pl-panel"
                tabIndex={t.day === active.day ? 0 : -1}
                onClick={() => chooseDay(t.day)}
                onKeyDown={onTabKey}
              >
                Day {t.day}
              </button>
            ))}
          </div>
          <div id="pl-panel" role="tabpanel" aria-labelledby={`pl-tab-${active.day}`}>
            <Session s={active} />
          </div>
        </section>
      )}

      {why.length > 0 && (
        <section className="card plan-section plan-why" aria-labelledby="pl-why">
          <h2 id="pl-why">Why this plan fits you</h2>
          <ul className="plan-list">
            {why.filter((w) => w.key === 'attempts').map((w) => (
              <li key={w.key}>
                <strong>{w.title}</strong>
                <span>{w.text}</span>
                <Link className="btn small ghost plan-why-cta" to="/groups/new">
                  Add attempts
                </Link>
              </li>
            ))}
            <li key="profile">
              <strong>Your climbing profile</strong>
              {why.filter((w) => w.key === 'grade' || w.key === 'strength').map((w) => (
                <span key={w.key}>{w.text}</span>
              ))}
              {strength && strength.length > 0 && (
                <ul className="plan-strength-row">
                  {strength.map((g) => (
                    <li key={g.test}>
                      <StrengthBadge g={g} compact />
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className="btn small ghost plan-why-cta"
                aria-haspopup="dialog"
                onClick={() => {
                  setSavedNote('Saved.')
                  setEditing(true)
                }}
              >
                Edit climbing profile
              </button>
            </li>
            {why.filter((w) => w.key === 'injuries').map((w) => (
              <li key={w.key}>
                <strong>{w.title}</strong>
                <span>{w.text}</span>
                <Link className="btn small ghost plan-why-cta" to="/recovery?edit=1">
                  Edit injuries
                </Link>
              </li>
            ))}
          </ul>
          <p className="muted small plan-updated">Last updated {updated}</p>
        </section>
      )}

      <div className="plan-feedback">
        <button type="button" className="btn ghost wide" onClick={() => setFeedback(true)}>
          Give feedback
        </button>
      </div>
      {editing && (
        <Sheet title="Climbing profile" className="profile-sheet" onClose={() => setEditing(false)}>
          <ClimbingProfile
            uid={uid}
            submitLabel="Save and update plan"
            busyLabel="Updating your plan…"
            strength={strength}
            onSaved={async () => {
              // v1.39: the save queues a rebuild by itself; POST /plans now shows it at once. If that fails, the
              // rebuild still lands within a minute (Realtime brings it here).
              try {
                await buildNow()
                setSavedNote('Saved. Your plan is up to date.')
              } catch {
                setSavedNote('Saved. Your plan updates within a minute.')
              }
            }}
            done={<span className="ok">{savedNote}</span>}
          />
        </Sheet>
      )}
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

/** One training session: its title and length, then its blocks. */
function Session({ s }: { s: PlanData['sessions'][number] }) {
  return (
    <div className="card plan-day">
      <div className="plan-day-head">
        <h3 className="plan-day-title">{s.title}</h3>
        <span className="muted small plan-day-len">{sessionLength(s)}</span>
      </div>
      {s.blocks.length > 0 ? (
        <ul className="plan-blocks">
          {s.blocks.map((b, i) => (
            <li key={i}>
              <span>{b.name}</span>
              <span className="muted small">{blockText(b)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">No exercises listed.</p>
      )}
    </div>
  )
}
