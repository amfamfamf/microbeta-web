import { useEffect, useRef, useState } from 'react'
import { ClimbingProfile, StrengthBadge } from '../components/ClimbingProfile'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { Sheet } from '../components/Sheet'
import { ErrorBox, Spinner } from '../components/Layout'
import { logEvent } from '../lib/analytics'
import { makePlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import { blockText, gapText, restDaysLabel, ruleNotes, sessionLength, trainingDays, type Plan as PlanData, type PlanRow } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'

/**
 * Training plan `/plan` (contract v1.29 §2, v1.39 auto-rebuild): the newest `training_plans` row.
 * - No plan yet: the page IS the climbing profile form, ending in "Make my plan" (saves the profile, then POST /plans).
 * - With a plan: the server rebuilds it whenever an input changes, so there is no "make a new plan" button. After a
 *   save in "Edit climbing profile" the page calls POST /plans at once ("Updating your plan…") and shows the result;
 *   a rebuild from elsewhere (a new climb, an injury) arrives over Realtime.
 * - Top: the training days ("Day 1 – Feet and climbing") and the rest-day count; then strength badges, what to work
 *   on, what was left out, and "Session details" (training days only: title, length, blocks, the safety lines).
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

  useEffect(() => {
    let live = true
    const sb = requireSupabase()
    sb.from('training_plans')
      .select('id, plan, created_at')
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
        if (r?.id && r.plan) setRow((prev) => (prev && prev.created_at > r.created_at ? prev : { id: r.id, plan: r.plan, created_at: r.created_at }))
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
  }

  // No plan yet: the setup form. "Make my plan" saves the profile, then builds the plan.
  if (!row)
    return (
      <div className="stack plan-page">
        <div>
          <h1>Build your training plan</h1>
          <p className="muted">
            A week of sessions from your grade, your training days and the tips from your recent climbs. Start with your
            grade and days; the rest is optional.
          </p>
        </div>
        <ClimbingProfile
          uid={uid}
          submitLabel="Make my plan"
          busyLabel="Making your plan…"
          onSaved={async () => {
            try {
              await buildNow()
              window.scrollTo({ top: 0 })
            } catch (e) {
              throw new Error(`Your profile is saved, but the plan was not made: ${e instanceof Error ? e.message : 'try again.'} It also appears here by itself within a minute.`, { cause: e })
            }
          }}
        />
      </div>
    )

  const plan = row.plan
  const updated = new Date(row.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  const days = trainingDays(plan)
  const rest = restDaysLabel(plan)
  const strength = plan.strength ?? null

  return (
    <div className="stack plan-page">
      <div className="plan-head">
        <div>
          <h1>Training plan</h1>
          <p className="muted small">
            Updated {updated} · {plan.days_per_week} days a week
          </p>
        </div>
        <button
          type="button"
          className="btn small ghost"
          aria-haspopup="dialog"
          onClick={() => {
            setSavedNote('Saved.')
            setEditing(true)
          }}
        >
          Edit climbing profile
        </button>
      </div>

      {plan.see_physio.length > 0 && (
        <div className="banner warn" role="note">
          {plan.see_physio.map((s, i) => (
            <p key={i}>{s.text}</p>
          ))}
          {plan.status === 'see_physio' && <p>This plan has no climbing sessions until then.</p>}
        </div>
      )}

      <section className="card plan-summary-card" aria-labelledby="pl-days">
        <h2 id="pl-days">Your week</h2>
        {days.length > 0 ? (
          <ul className="plan-daylist">
            {days.map((d) => (
              <li key={d.day}>
                <span className="plan-daylist-n">Day {d.day}</span>
                <span className="plan-daylist-dash" aria-hidden>
                  –
                </span>
                <span>{d.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No training days this week.</p>
        )}
        {rest && <p className="muted small plan-rest">{rest}</p>}
      </section>

      {strength && strength.length > 0 ? (
        <section className="plan-strength" aria-labelledby="pl-strength">
          <h2 id="pl-strength">Your strength</h2>
          <ul className="plan-strength-row">
            {strength.map((g) => (
              <li key={g.test}>
                <StrengthBadge g={g} compact />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        // Older plans (before v1.39) have no `strength`: their gap list, as before.
        !strength &&
        plan.gaps.length > 0 && (
          <section className="card plan-section" aria-labelledby="pl-gaps">
            <h2 id="pl-gaps">Strength gaps</h2>
            <ul className="plan-list">
              {plan.gaps.map((g) => (
                <li key={g.test}>{gapText(g)}</li>
              ))}
            </ul>
          </section>
        )
      )}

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

      {days.length > 0 && (
        <section className="plan-week" aria-labelledby="pl-week">
          <h2 id="pl-week">Session details</h2>
          <ol className="plan-days">
            {plan.sessions
              .filter((s) => s.kind !== 'rest')
              .sort((a, b) => a.day - b.day)
              .map((s) => (
                <Session key={s.day} s={s} />
              ))}
          </ol>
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
            submitLabel="Save"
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

/** One training session: title and length, the exercise blocks, and only the fixed safety lines (no description). */
function Session({ s }: { s: PlanData['sessions'][number] }) {
  const notes = ruleNotes(s)
  return (
    <li className="card plan-day">
      <div className="plan-day-head">
        <h3>{s.title}</h3>
        <span className="muted small">{sessionLength(s)}</span>
      </div>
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
      {notes.length > 0 && (
        <ul className="plan-rules small">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </li>
  )
}
