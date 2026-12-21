import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { planTabStore } from '../lib/recoveryView'
import { StrengthBadge } from '../components/ClimbingProfile'
import { startUnits } from '../lib/units'
import { BlockChart, RetestCard } from '../components/PlanBlock'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { Sheet } from '../components/Sheet'
import { ErrorBox, Spinner } from '../components/Layout'
import { logEvent } from '../lib/analytics'
import { loadDrills, makePlan, scoreStrength, setBlockStart } from '../lib/api'
import { blockLength, currentWeek, dayLabel, displaySession, hasBlock, isoDate, LEGACY_OPEN_LINE, orderDays, recoveryGroups, restDays, retestDone, sessionDateOf, startBounds, startLabel } from '../lib/block'
import { useAuth } from '../lib/auth'
import { blockText, hasHealedView, MAX_TABS, planView, scrollBehavior, pillLabel, tabLabel, sessionGroups, sessionLength, timesLabel, whyPlan, excludedByInjury, type Plan as PlanData, type PlanRow, type PlanSession } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'
import type { Drill } from '../lib/drills'

/**
 * Training plan `/plan` (contract v1.29 §2, v1.39 auto-rebuild): the newest `training_plans` row.
 * - No plan yet: a card that links to the Profile page (`/account`); saving the profile there builds the first plan.
 * - With a plan: the server rebuilds it whenever an input changes, so there is no "make a new plan" button. The profile
 *   is edited on the Profile page, which calls POST /plans after a save; a rebuild from elsewhere (a new climb, an
 *   injury, a save on another device) arrives here over Realtime.
 * - Top: one line saying the plan is personalized; then one pill per kind of session (Project, Kilter, Footwork drills,
 *   Strength…), each opening to its breakdown with "2× a week"; last, "Why this plan fits you". No warnings here: Recovery owns them.
 */
const WHY_WORDS: Record<string, string> = { attempts: 'recent attempts', grade: 'grade', strength: 'strength', injuries: 'injuries', equipment: 'equipment' }
/** One line under the collapsed title: what the plan was built from ("Built from your grade, strength and injuries."). */
function whySummary(why: { key: string }[]): string {
  const words = [...new Set(why.map((w) => WHY_WORDS[w.key]).filter(Boolean))]
  if (words.length === 0) return 'How we built it.'
  return `Built from your ${words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0]}.`
}

export function Plan() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [row, setRow] = useState<PlanRow | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  // "Started Dec 14 · Edit": the date box, its value, and the save state (v1.61, PATCH /plan/block).
  const [startDate, setStartDate] = useState('')
  const [startBusy, setStartBusy] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  useEffect(() => {
    if (!startError) return
    const t = setTimeout(() => setStartError(null), 6000)
    return () => clearTimeout(t)
  }, [startError])
  const [whyOpen, setWhyOpen] = useState(false) // "Why this plan fits you" starts collapsed
  const [feedback, setFeedback] = useState(false)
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
  // The block (v1.56; 9-week cycle v1.63): the week on screen (null = this week) and the retest.
  const [weekSel, setWeekSel] = useState<number | null>(null)
  const [retest, setRetest] = useState<{ before: Record<string, number | string | null> | null; after: Record<string, number | string | null> | null; gradeBefore: string | null; gradeAfter: string | null } | null>(null)
  const [nextBlock, setNextBlock] = useState<'idle' | 'busy' | 'error'>('idle')
  const token = session!.access_token
  const planId = row?.id
  const blockOn = !!row && hasBlock(row.plan)
  const startedOn = row?.plan.block?.started_on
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

  const retestWeek = blockOn ? row!.plan.weeks!.find((w) => w.week === (weekSel ?? currentWeek(row!.plan.block, new Date())?.week ?? 1)) : undefined
  const retestOn = !!retestWeek?.retest
  useEffect(() => {
    if (!retestOn || !planId) return
    let live = true
    const sb = requireSupabase()
    void (async () => {
      // Before: the first plan of this block (its baseline is the profile as it was when the block began); else this plan's.
      let before = row!.plan.baseline ?? null
      if (startedOn) {
        const t = await sb.from('training_plans').select('plan').eq('plan->block->>started_on', startedOn).order('created_at', { ascending: true }).limit(1)
        const first = (t.data ?? [])[0] as { plan?: PlanData } | undefined
        if (first?.plan?.baseline) before = first.plan.baseline
      }
      const p = await sb.from('profiles').select('strength_tests').eq('user_id', uid).maybeSingle()
      const after = ((p.data as { strength_tests?: Record<string, number | string | null> } | null)?.strength_tests ?? null) as Record<string, number | string | null> | null
      const sc = await scoreStrength(token).catch(() => null)
      if (live) setRetest({ before: before?.strength_tests ?? null, after, gradeBefore: before?.grade_estimate?.grade ?? null, gradeAfter: sc?.grade_estimate?.grade ?? null })
    })()
    return () => {
      live = false
    }
  }, [retestOn, planId, startedOn, uid, token]) // eslint-disable-line react-hooks/exhaustive-deps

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

  // First visit: a friendly start. The CTA opens the Profile page; saving it there builds the first plan.
  if (!row)
    return (
      <div className="stack plan-page">
        <h1>Training plan</h1>
        <div className="card center-text empty-card">
          <h2>Your training plan starts here</h2>
          <p className="muted">Tell us your grade and how often you climb. We’ll build a week of sessions around you.</p>
          <Link className="btn" to="/account">
            Fill in your climbing profile
          </Link>
        </div>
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
  const cur = blockOn ? (currentWeek(plan.block, new Date()) ?? { week: 1, over: false }) : null
  const weekNo = cur ? (weekSel ?? cur.week) : 1
  const weeks = plan.weeks ?? []
  const weekData = blockOn ? (weeks.find((w) => w.week === weekNo) ?? weeks[0]) : null
  // Week 1 is `plan.sessions` (which is also what the "without injuries" view replaces); the other weeks are as stored.
  const weekSessions: PlanSession[] = weekData ? (weekData.week === 1 ? plan.sessions : weekData.sessions) : plan.sessions
  const groups = sessionGroups(plan.sessions)
  const started = blockOn ? startLabel(plan.block, new Date()) : null
  const bounds = startBounds(new Date())
  const currentStart = plan.block?.picked_on ?? plan.block?.started_on ?? ''
  const clampStart = (v: string) => (v < bounds.min ? bounds.min : v > bounds.max ? bounds.max : v)
  const shownStart = startDate || (currentStart ? clampStart(currentStart) : '')
  // A plain date field: a complete, in-range, changed date saves at once (the backend snaps it to that week's Monday).
  const saveStart = async (v: string) => {
    setStartBusy(true)
    setStartError(null)
    try {
      await setBlockStart(token, v)
      setStartDate('')
      setWeekSel(null)
      setNonce((n) => n + 1) // read the rebuilt plan
    } catch (e) {
      setStartError(e instanceof Error ? e.message : 'Could not change the start date. Try again.')
    } finally {
      setStartBusy(false)
    }
  }
  const strength = plan.strength ?? null
  const why = whyPlan(plan, row.inputs)
  const byInjury = excludedByInjury(plan.excluded)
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

      <p className="plan-personal">Personalized based on video analysis, recovery plan, and strength</p>


      {started && (
        <div className="plan-started">
          <label className="field-label" htmlFor="pl-start">
            Start date
          </label>
          <input
            id="pl-start"
            type="date"
            className="profile-input plan-start-input"
            min={bounds.min}
            max={bounds.max}
            value={shownStart}
            disabled={startBusy}
            onChange={(e) => {
              const v = e.target.value
              setStartDate(v)
              if (v && v >= bounds.min && v <= bounds.max && v !== currentStart) void saveStart(v)
            }}
          />
        </div>
      )}

      {(healSwitch || healNote) && (
        <div className="plan-heal">
          {healSwitch}
          {healNote}
        </div>
      )}

      {blockOn && weekData && cur && (
        <>
          {cur.over && (
            <section className="card block-over">
              <h2 className="block-title">Your {blockLength(plan.block)}-week block is done</h2>
              <p>Build the next one from your latest profile.</p>
              <button
                type="button"
                className="btn wide"
                disabled={nextBlock === 'busy'}
                onClick={() => {
                  setNextBlock('busy')
                  makePlan(token).then(
                    () => {
                      setNextBlock('idle')
                      setWeekSel(null)
                      setNonce((n) => n + 1)
                    },
                    () => setNextBlock('error'),
                  )
                }}
              >
                {nextBlock === 'busy' ? 'Building…' : 'Start the next block'}
              </button>
              {nextBlock === 'error' && <p className="muted small">We could not build it. Try again in a moment.</p>}
            </section>
          )}
          <BlockChart weeks={weeks} current={cur.over ? weeks.length : cur.week} selected={weekNo} onSelect={(w) => setWeekSel(w)} />
          <section className="plan-week" aria-label={`Week ${weekNo} sessions`}>
            {weekSessions.some((x) => x.kind !== 'rest') ? (
              (() => {
                const todayD = new Date()
                const todayIso = isoDate(todayD)
                const training = weekSessions.filter((x) => x.kind !== 'rest')
                const dated = training.map((x) => ({ x, date: sessionDateOf(x, startedOn, weekNo) }))
                const isCurrent = !cur.over && weekNo === cur.week && !(startedOn && todayIso < startedOn)
                const { order, openDay, restToday } = orderDays(
                  dated.map((d) => ({ day: d.x.day, iso: d.date ? isoDate(d.date) : '' })),
                  isCurrent,
                  todayIso,
                )
                const picked = plan.block?.picked_on
                // v1.71: a rest day of an injured user carries that day's recovery exercises.
                const restRec = weekSessions
                  .filter((x) => x.kind === 'rest' && recoveryGroups(x.recovery).length > 0)
                  .map((x) => ({ x, date: sessionDateOf(x, startedOn, weekNo) }))
                  .sort((a, b) => (a.date && b.date ? a.date.getTime() - b.date.getTime() : a.x.day - b.x.day))
                const todayRec = restToday ? restRec.find((r) => r.date && isoDate(r.date) === todayIso) : undefined
                return (
                  <>
                    {restToday && (todayRec ? <RestCard s={todayRec.x} label={dayLabel(todayD, (todayD.getDay() + 6) % 7, todayD)} /> : <p className="card day-rest-today">{dayLabel(todayD, (todayD.getDay() + 6) % 7, todayD)} · Rest day</p>)}
                    {order.map((day) => {
                      const d = dated.find((y) => y.x.day === day)!
                      const iso = d.date ? isoDate(d.date) : ''
                      return (
                        <DayCard
                          key={day}
                          s={d.x}
                          today={iso === todayIso}
                          open0={day === openDay}
                          before={weekNo === 1 && !!picked && iso !== '' && iso < picked}
                          label={dayLabel(d.date, day - 1, todayD)}
                          drills={drills}
                          onDrill={setOpenDrill}
                        />
                      )
                    })}
                    {restRec
                      .filter((r) => r !== todayRec)
                      .map((r) => (
                        <RestCard key={`rest-${r.x.day}`} s={r.x} label={dayLabel(r.date, r.x.day - 1, todayD)} />
                      ))}
                  </>
                )
              })()
            ) : (
              <p className="muted">No training days this week.</p>
            )}
            {restDays(weekSessions) && <p className="muted small plan-rest">Rest: {restDays(weekSessions)}</p>}
          </section>
          {retestWeek?.retest && (
            <RetestCard
              tests={retestWeek.retest.tests}
              firstTest={retestWeek.retest.tests[0] ?? 'finger_1rm_added_kg'}
              before={retest?.before ?? plan.baseline?.strength_tests ?? null}
              after={retest?.after ?? null}
              gradeBefore={retest?.gradeBefore ?? plan.baseline?.grade_estimate?.grade ?? null}
              gradeAfter={retest?.gradeAfter ?? null}
              done={!!retest && retestDone(retest.before, retest.after)}
              units={startUnits(uid)}
            />
          )}
        </>
      )}

      {!blockOn && !active && <p className="muted">No training days this week.</p>}
      {!blockOn && active && (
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
        <section className={'card plan-section plan-why' + (whyOpen ? ' open' : '')} aria-labelledby="pl-why">
          <button type="button" className="area-head plan-why-head" aria-expanded={whyOpen} aria-controls="pl-why-body" onClick={() => setWhyOpen(!whyOpen)}>
            <span className="about-title">
              <h2 id="pl-why">Why this plan fits you</h2>
              <span className="muted small about-summary">{whySummary(why)}</span>
            </span>
            <span className="area-chev" aria-hidden />
          </button>
          {whyOpen && (
          <div id="pl-why-body">
          <ul className="plan-list">
            {why.filter((w) => w.key === 'attempts').map((w) => (
              <li key={w.key}>
                <strong>{w.title}</strong>
                <span>{w.text}</span>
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
            </li>
            {why.filter((w) => w.key === 'injuries').map((w) => (
              <li key={w.key}>
                <strong>{w.title}</strong>
                <span>{w.text}</span>
                {byInjury.length > 0 ? (
                  <ul className="plan-excluded plan-by-injury">
                    {byInjury.map((g) => (
                      <li key={g.title}>
                        <strong>{g.title}</strong>
                        <span className="muted small">Skipped: {g.exercises.join(', ')}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  w.bullets && w.bullets.length > 0 && (
                    <ul className="plan-excluded">
                      {w.bullets.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )
                )}
              </li>
            ))}
            {why.filter((w) => w.key === 'equipment').map((w) => (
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
                <Link className="btn small ghost plan-why-cta" to="/account/about">
                  Edit what you can use
                </Link>
              </li>
            ))}
          </ul>
          <nav className="plan-actions" aria-label="Change what the plan is built from">
            <Link className="btn small ghost" to="/groups/new">
              Add attempts
            </Link>
            <Link className="btn small ghost" to="/account/about">
              Edit climbing profile
            </Link>
            <Link className="btn small ghost" to="/recovery?edit=1">
              Edit injuries
            </Link>
            {healSwitch}
          </nav>
          <p className="muted small plan-updated">Last updated {updated}</p>
          </div>
          )}
        </section>
      )}

      {startError && (
        <div className="toast error" role="alert">
          <p>{startError}</p>
          <button type="button" className="link-btn" onClick={() => setStartError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="plan-feedback">
        <button type="button" className="btn ghost wide" onClick={() => setFeedback(true)}>
          Give feedback
        </button>
      </div>
      {openDrill && <DrillSheet drill={openDrill.drill} note={openDrill.note} onClose={() => setOpenDrill(null)} />}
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

/** The exercise list of one session (two lines each; a drill with a how-to opens its sheet). */
function SessionBlocks({ s, drills, onDrill }: { s: PlanSession; drills: Map<string, Drill>; onDrill: (d: { drill: Drill; note: string }) => void }) {
  return (
    <>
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
    </>
  )
}

/** One training session: its title, length and times a week, then its blocks. */
function Session({ s, times, drills, onDrill }: { s: PlanData['sessions'][number]; times: number; drills: Map<string, Drill>; onDrill: (d: { drill: Drill; note: string }) => void }) {
  return (
    <div className="card plan-day">
      <div className="plan-day-head">
        <h3 className="plan-day-title">{s.title}</h3>
        <span className="muted small plan-day-len">{sessionLength(s)}</span>
      </div>
      <p className="plan-day-times">{timesLabel(times)}</p>
      <SessionBlocks s={s} drills={drills} onDrill={onDrill} />
    </div>
  )
}

/** v1.71: a rest day with recovery: a small "Recovery" heading, then per injury (and phase) its exercises, one line each. Same list style as the Recovery tab. */
function RestCard({ s, label }: { s: PlanSession; label: string }) {
  return (
    <div className="card plan-day day-card rest-card">
      <div className="day-head">
        <span className="day-name">{label}</span>
        <span className="day-title">Rest day</span>
      </div>
      <h3 className="rest-rec-title">Recovery</h3>
      {recoveryGroups(s.recovery).map((g) => (
        <section key={g.heading} className="rec-col">
          <h4>{g.heading}</h4>
          <ul>
            {g.exercises.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** One day of a block week (v1.56). Today's session is a full card; every other day is a one-line row that opens on tap. */
function DayCard({ s: raw, today, open0, before, label, drills, onDrill }: { s: PlanSession; today: boolean; open0: boolean; before: boolean; label: string; drills: Map<string, Drill>; onDrill: (d: { drill: Drill; note: string }) => void }) {
  const [open, setOpen] = useState(open0)
  const legacyOpen = raw.kind === 'open' // a stored plan from before v1.58: a light session with a prescription
  const s = displaySession(raw)
  const shown = today || open
  const head = (
    <>
      <span className="day-name">
        {label}
      </span>
      <span className="day-title">{s.title}</span>
      <span className="day-meta">
        <span className="muted small">{sessionLength(s)}</span>
        {!today && <span className={'area-chev day-chev' + (open ? ' open' : '')} aria-hidden />}
      </span>
    </>
  )
  const body = legacyOpen && s.blocks.length === 0 ? <p className="plan-block-meta">{LEGACY_OPEN_LINE}</p> : s.blocks.length > 0 && <SessionBlocks s={s} drills={drills} onDrill={onDrill} />
  return (
    <div className={'card plan-day day-card' + (today ? ' is-today' : ' is-row') + (before ? ' is-before' : '')}>
      {today ? (
        <div className="day-head">{head}</div>
      ) : (
        <button type="button" className="day-head day-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {head}
        </button>
      )}
      {shown && body}
    </div>
  )
}

/** The how-to for one drill: numbered steps, key cue, common mistake, and a YouTube link when there is one. */
function DrillSheet({ drill, note, onClose }: { drill: Drill; note: string; onClose: () => void }) {
  return (
    <Sheet title={drill.name} className="drill-sheet" onClose={onClose}>
      {note && <p className="drill-for-you">{note}</p>}
      <ol className="drill-steps">
        {drill.steps.slice(0, 3).map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ol>
      {drill.cue && (
        <p className="drill-note">
          <strong>Key cue</strong>
          {drill.cue}
        </p>
      )}
      {(drill.mistake || drill.steps.length > 3) && (
        <details className="rec-details drill-more">
          <summary>More<span className="area-chev rec-details-chev" aria-hidden /></summary>
          {drill.steps.length > 3 && (
            <ol className="drill-steps" start={4}>
              {drill.steps.slice(3, 4).map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ol>
          )}
          {drill.mistake && (
            <p className="drill-note">
              <strong>Common mistake</strong>
              {drill.mistake}
            </p>
          )}
        </details>
      )}
      {drill.video_url && (
        <a className="btn wide" href={drill.video_url} target="_blank" rel="noopener noreferrer">
          Watch on YouTube
        </a>
      )}
    </Sheet>
  )
}
