import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { planTabStore } from '../lib/recoveryView'
import { ClimbingProfile, StrengthBadge } from '../components/ClimbingProfile'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { Sheet } from '../components/Sheet'
import { ErrorBox, Spinner } from '../components/Layout'
import { logEvent } from '../lib/analytics'
import { loadDrills, makePlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import { blockText, hasHealedView, MAX_TABS, planView, scrollBehavior, pillLabel, tabLabel, sessionGroups, sessionLength, timesLabel, whyPlan, type Plan as PlanData, type PlanRow } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'
import type { Drill } from '../lib/drills'

/**
 * Training plan `/plan` (contract v1.29 §2, v1.39 auto-rebuild): the newest `training_plans` row.
 * - No plan yet: the page IS the climbing profile form, ending in "Make my plan" (saves the profile, then POST /plans).
 * - With a plan: the server rebuilds it whenever an input changes, so there is no "make a new plan" button. After a
 *   save in "Edit climbing profile" the page calls POST /plans at once ("Updating your plan…") and shows the result;
 *   a rebuild from elsewhere (a new climb, an injury) arrives over Realtime.
 * - Top: one line saying the plan is personalized; then one pill per kind of session (Project, Kilter, Footwork drills,
 *   Strength…), each opening to its breakdown with "2× a week"; last, "Why this plan fits you". No warnings here: Recovery owns them.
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
  const [drills, setDrills] = useState<Map<string, Drill>>(new Map())
  const [healed, setHealed] = useState(false)
  const tabsRef = useRef<HTMLDivElement>(null)
  /** After the switch flips (and the new sessions are drawn), bring the tab bar to the top, below the sticky header. Focus stays on the switch. */
  const flipped = useRef(false)
  useEffect(() => {
    if (!flipped.current) return
    flipped.current = false
    tabsRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches) })
  }, [healed])
  const flipHealed = () => {
    flipped.current = true
    setHealed((v) => !v)
  }
  const [openDrill, setOpenDrill] = useState<{ drill: Drill; note: string } | null>(null)
  useEffect(() => {
    let live = true
    void loadDrills().then((m) => live && setDrills(m))
    return () => {
      live = false
    }
  }, [])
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

  const plan = planView(row.plan, healed)
  const canHeal = hasHealedView(row.plan)
  // The switch sits with the "Your injuries" actions, beside Edit injuries (under it when the row is full).
  const healSwitch = canHeal ? (
    <button type="button" role="switch" aria-checked={healed} className="switch" onClick={flipHealed}>
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span>See my plan without injuries</span>
    </button>
  ) : null
  const healNote = canHeal && healed ? <span className="muted small">This is your plan once your injuries have healed.</span> : null
  const d = new Date(row.created_at)
  const updated = `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
  const groups = sessionGroups(plan.sessions)
  const strength = plan.strength ?? null
  const why = whyPlan(plan, row.inputs)
  const active = groups.find((g) => g.key === tabDay) ?? groups[0] ?? null
  const choose = (key: string) => {
    setTabDay(key)
    planTabStore.set(uid, key)
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d || !active) return
    e.preventDefault()
    const i = groups.findIndex((g) => g.key === active.key)
    const next = groups[(i + d + groups.length) % groups.length]
    choose(next.key)
    document.getElementById(`pl-tab-${next.key}`)?.focus()
  }

  return (
    <div className="stack plan-page">
      <div className="plan-head">
        <div>
          <h1>Training plan</h1>
        </div>
      </div>

      <p className="plan-personal">Personalized to your strength, injuries, and recent attempts.</p>

      {!active && <p className="muted">No training days this week.</p>}
      {active && (
        <section className="plan-sessions" aria-label="Sessions">
          {/* Up to four sessions: equal-width tabs, no scroll. More: scrolling pills with a fade on the right edge. */}
          <div ref={tabsRef} className={(groups.length <= MAX_TABS ? 'seg-tabs' : 'pill-tabs-wrap') + ' plan-tabs-anchor'}>
            <div className={groups.length <= MAX_TABS ? 'seg-tabs-list' : 'pill-tabs'} role="tablist" aria-label="Sessions" style={groups.length <= MAX_TABS ? { gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` } : undefined}>
              {groups.map((g, gi) => (
                <button
                  key={g.key}
                  id={`pl-tab-${g.key}`}
                  type="button"
                  role="tab"
                  className={groups.length <= MAX_TABS ? 'seg-tab' : 'chip'}
                  aria-selected={g.key === active.key}
                  aria-controls="pl-panel"
                  tabIndex={g.key === active.key ? 0 : -1}
                  title={groups.length <= MAX_TABS ? tabLabel(g) : undefined}
                  onClick={() => choose(g.key)}
                  onKeyDown={onTabKey}
                >
                  {groups.length <= MAX_TABS ? <span>{tabLabel(g)}</span> : pillLabel(gi + 1, g)}
                </button>
              ))}
            </div>
          </div>
          <div id="pl-panel" role="tabpanel" aria-labelledby={`pl-tab-${active.key}`}>
            <Session s={active.session} times={active.times} drills={drills} onDrill={setOpenDrill} />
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
                {w.bullets && w.bullets.length > 0 && (
                  <ul className="plan-excluded">
                    {w.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
                <div className="plan-why-actions">
                  <Link className="btn small ghost" to="/recovery?edit=1">
                    Edit injuries
                  </Link>
                  {healSwitch}
                </div>
                {healNote}
              </li>
            ))}
            {canHeal && !why.some((w) => w.key === 'injuries') && (
              <li>
                <div className="plan-why-actions">{healSwitch}</div>
                {healNote}
              </li>
            )}
          </ul>
          <p className="muted small plan-updated">Last updated {updated}</p>
        </section>
      )}

      <div className="plan-feedback">
        <button type="button" className="btn ghost wide" onClick={() => setFeedback(true)}>
          Give feedback
        </button>
      </div>
      {openDrill && <DrillSheet drill={openDrill.drill} note={openDrill.note} onClose={() => setOpenDrill(null)} />}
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

/** One training session: its title, length and times a week, then its blocks (two lines each; a drill with a how-to opens its sheet). */
function Session({ s, times, drills, onDrill }: { s: PlanData['sessions'][number]; times: number; drills: Map<string, Drill>; onDrill: (d: { drill: Drill; note: string }) => void }) {
  return (
    <div className="card plan-day">
      <div className="plan-day-head">
        <h3 className="plan-day-title">{s.title}</h3>
        <span className="muted small plan-day-len">{sessionLength(s)}</span>
      </div>
      <p className="plan-day-times">{timesLabel(times)}</p>
      {s.blocks.length > 0 ? (
        <ul className="plan-blocks">
          {s.blocks.map((b, i) => {
            const drill = b.drill_id ? drills.get(b.drill_id) : undefined
            const note = b.note?.trim() ?? ''
            const text = (
              <>
                <span className="plan-block-name">{b.name}</span>
                <span className="plan-block-meta">{blockText(b)}</span>
                {/* With a How to, the note lives in the sheet; without one it stays here so it is not lost. */}
                {!drill && note && <span className="plan-block-meta">{note}</span>}
              </>
            )
            return (
              <li key={i}>
                {drill ? (
                  <button type="button" className="plan-block plan-block-tap" aria-haspopup="dialog" onClick={() => onDrill({ drill, note })}>
                    <span className="plan-block-text">{text}</span>
                    <span className="plan-block-hint" aria-hidden="true">
                      How to ›
                    </span>
                  </button>
                ) : (
                  <div className="plan-block">
                    <span className="plan-block-text">{text}</span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="muted small">No exercises listed.</p>
      )}
    </div>
  )
}

/** The how-to for one drill: numbered steps, key cue, common mistake, and a YouTube link when there is one. */
function DrillSheet({ drill, note, onClose }: { drill: Drill; note: string; onClose: () => void }) {
  return (
    <Sheet title={drill.name} className="drill-sheet" onClose={onClose}>
      {note && <p className="drill-for-you">{note}</p>}
      <ol className="drill-steps">
        {drill.steps.slice(0, 4).map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ol>
      {drill.cue && (
        <p className="drill-note">
          <strong>Key cue</strong>
          {drill.cue}
        </p>
      )}
      {drill.mistake && (
        <p className="drill-note">
          <strong>Common mistake</strong>
          {drill.mistake}
        </p>
      )}
      {drill.video_url && (
        <a className="btn wide" href={drill.video_url} target="_blank" rel="noopener noreferrer">
          Watch on YouTube
        </a>
      )}
    </Sheet>
  )
}
