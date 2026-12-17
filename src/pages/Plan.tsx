import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { planTabStore } from '../lib/recoveryView'
import { StrengthBadge } from '../components/ClimbingProfile'
import { startUnits } from '../lib/units'
import { BlockBar, FeltChips, LoadChart, RetestCard } from '../components/PlanBlock'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { Sheet } from '../components/Sheet'
import { ErrorBox, Spinner } from '../components/Layout'
import { logEvent } from '../lib/analytics'
import { loadDrills, loadWeeks, makePlan, scoreStrength } from '../lib/api'
import { applyFelt, applyStatus, currentWeek, hasBlock, latestLogs, logKey, restDays, retestDone, sizeLabel, todayIndex, weekdayOf, type Felt, type LoadWeek, type LogStatus, type SessionLogRow } from '../lib/block'
import { useAuth } from '../lib/auth'
import { blockText, hasHealedView, MAX_TABS, planView, scrollBehavior, pillLabel, tabLabel, sessionGroups, sessionLength, timesLabel, whyPlan, type Plan as PlanData, type PlanRow, type PlanSession } from '../lib/plan'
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
export function Plan() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [row, setRow] = useState<PlanRow | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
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
  // The 8-week block (v1.56): the week on screen (null = this week), the session log, the load chart, the retest.
  const [weekSel, setWeekSel] = useState<number | null>(null)
  const [logs, setLogs] = useState<Map<string, SessionLogRow>>(new Map())
  const [undo, setUndo] = useState<Map<string, SessionLogRow | null>>(new Map())
  const [logError, setLogError] = useState<string | null>(null)
  const [load, setLoad] = useState<LoadWeek[]>([])
  const [toggled, setToggled] = useState<Set<string>>(new Set())
  const [retest, setRetest] = useState<{ before: Record<string, number | string | null> | null; after: Record<string, number | string | null> | null; gradeBefore: string | null; gradeAfter: string | null } | null>(null)
  const [nextBlock, setNextBlock] = useState<'idle' | 'busy' | 'error'>('idle')
  const token = session!.access_token
  const planId = row?.id
  const blockOn = !!row && hasBlock(row.plan)
  const startedOn = row?.plan.block?.started_on
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const refreshLoad = () => {
    if (!planId) return
    if (loadTimer.current) clearTimeout(loadTimer.current)
    loadTimer.current = setTimeout(() => void loadWeeks(token, planId).then(setLoad, () => {}), 500)
  }
  useEffect(() => {
    if (!blockOn || !planId) return
    let live = true
    let q = requireSupabase().from('session_logs').select('plan_id, week, session_index, status, rpe, felt, logged_at').order('logged_at', { ascending: true }).limit(500)
    if (startedOn) q = q.eq('block_started_on', startedOn) // v1.56: every log of this block, whatever plan it was written on
    void q.then((t) => {
      if (live && !t.error) setLogs(latestLogs((t.data ?? []) as SessionLogRow[]))
    })
    void loadWeeks(token, planId).then((w) => live && setLoad(w), () => {})
    return () => {
      live = false
      if (loadTimer.current) clearTimeout(loadTimer.current)
    }
  }, [blockOn, planId, startedOn, token])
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
  const strength = plan.strength ?? null
  const why = whyPlan(plan, row.inputs)
  const active = groups.find((g) => g.key === tabDay) ?? groups[0] ?? null
  const choose = (key: string) => {
    setTabDay(key)
    planTabStore.set(uid, key)
  }
  // Session log: optimistic. The card changes at once; a failed write puts it back. Undo restores what was there before.
  const writeLog = (r: SessionLogRow) =>
    requireSupabase()
      .from('session_logs')
      .upsert({ user_id: uid, plan_id: row.id, week: r.week, session_index: r.session_index, status: r.status, felt: r.felt}, { onConflict: 'user_id,plan_id,week,session_index' })
      .then(({ error }) => {
        if (error) throw new Error('log failed')
      })
  const setLog = (key: string, r: SessionLogRow | null) =>
    setLogs((m) => {
      const n = new Map(m)
      if (r) n.set(key, r)
      else n.delete(key)
      return n
    })
  const act = (week: number, idx: number, make: (prev: SessionLogRow | undefined) => SessionLogRow) => {
    const key = logKey(week, idx)
    const prev = logs.get(key)
    const next = make(prev)
    setUndo((m) => new Map(m).set(key, prev ?? null))
    setLog(key, next)
    setLogError(null)
    writeLog(next).then(refreshLoad, () => {
      setLog(key, prev ?? null)
      setUndo((m) => {
        const n = new Map(m)
        n.delete(key)
        return n
      })
      setLogError('Could not save that. Check your connection and try again.')
    })
  }
  const undoLog = (week: number, idx: number) => {
    const key = logKey(week, idx)
    const prev = undo.get(key)
    if (prev === undefined) return
    const cur = logs.get(key)
    setLog(key, prev)
    setUndo((m) => {
      const n = new Map(m)
      n.delete(key)
      return n
    })
    const done = prev
      ? writeLog(prev)
      : requireSupabase().from('session_logs').delete().eq('plan_id', row.id).eq('week', week).eq('session_index', idx).then(({ error }) => {
          if (error) throw new Error('log failed')
        })
    done.then(refreshLoad, () => {
      setLog(key, cur ?? null)
      setLogError('Could not undo that. Try again.')
    })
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

      {blockOn && weekData && cur && (
        <>
          {cur.over && (
            <section className="card block-over">
              <h2 className="block-title">Your 8-week block is done</h2>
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
          <BlockBar weeks={weeks} current={cur.over ? weeks.length : cur.week} selected={weekNo} onSelect={(w) => setWeekSel(w)} />
          <section className="plan-week" aria-label={`Week ${weekNo} sessions`}>
            {weekSessions.some((x) => x.kind !== 'rest') ? (
              weekSessions
                .filter((x) => x.kind !== 'rest')
                .sort((a, b) => a.day - b.day)
                .map((x) => {
                  const idx = x.day - 1
                  const key = logKey(weekNo, idx)
                  const isToday = !cur.over && weekNo === cur.week && todayIndex(new Date()) === idx
                  const expanded = (isToday && !toggled.has(key)) || (!isToday && toggled.has(key))
                  return (
                    <DayCard
                      key={key}
                      s={x}
                      log={logs.get(key)}
                      canUndo={undo.has(key)}
                      expanded={expanded}
                      today={isToday}
                      drills={drills}
                      onDrill={setOpenDrill}
                      onToggle={() => setToggled((t) => { const n = new Set(t); if (n.has(key)) n.delete(key); else n.add(key); return n })}
                      onStatus={(st) => act(weekNo, idx, (p) => applyStatus(p, weekNo, idx, st))}
                      onFelt={(f) => act(weekNo, idx, (p) => applyFelt(p ?? applyStatus(undefined, weekNo, idx, 'done'), f))}
                      onUndo={() => undoLog(weekNo, idx)}
                    />
                  )
                })
            ) : (
              <p className="muted">No training days this week.</p>
            )}
            {restDays(weekSessions) && <p className="muted small plan-rest">Rest: {restDays(weekSessions)}</p>}
            {logError && <p className="muted small" role="status">{logError}</p>}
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
          <LoadChart weeks={load} current={cur.over ? weeks.length : cur.week} />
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
              <Link className="btn small ghost plan-why-cta" to="/account">
                Edit climbing profile
              </Link>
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
                <Link className="btn small ghost plan-why-cta" to="/account">
                  Edit what you can use
                </Link>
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

/**
 * One day of a block week (v1.56): weekday, title, size and length; a one-tap Done / Skipped, then "How did it feel?"
 * (Easy / OK / Hard) once done, and Undo. The open session ("Climb with friends, no plan") is dashed and has no exercises.
 */
function DayCard({ s, log, canUndo, expanded, today, drills, onDrill, onToggle, onStatus, onFelt, onUndo }: {
  s: PlanSession
  log: SessionLogRow | undefined
  canUndo: boolean
  expanded: boolean
  today: boolean
  drills: Map<string, Drill>
  onDrill: (d: { drill: Drill; note: string }) => void
  onToggle: () => void
  onStatus: (st: LogStatus) => void
  onFelt: (f: Felt) => void
  onUndo: () => void
}) {
  const open = s.kind === 'open'
  const size = sizeLabel(s)
  const hasBlocks = s.blocks.length > 0
  return (
    <div className={'card plan-day day-card' + (open ? ' open-session' : '') + (log?.status === 'done' ? ' is-done' : '') + (log?.status === 'skipped' ? ' is-skipped' : '')}>
      <button type="button" className="day-head" aria-expanded={hasBlocks ? expanded : undefined} disabled={!hasBlocks} onClick={onToggle}>
        <span className="day-name">{weekdayOf(s)}{today ? ' · Today' : ''}</span>
        <span className="day-title">{s.title}</span>
        <span className="day-meta">
          {size && <span className={`size-pill size-${s.size}`}>{size}</span>}
          {!open && <span className="muted small">{sessionLength(s)}</span>}
        </span>
      </button>
      <div className="log-row" role="group" aria-label={`Log ${s.title}`}>
        <button type="button" className={'chip' + (log?.status === 'done' ? ' on' : '')} aria-pressed={log?.status === 'done'} onClick={() => onStatus('done')}>
          Done
        </button>
        <button type="button" className={'chip' + (log?.status === 'skipped' ? ' on' : '')} aria-pressed={log?.status === 'skipped'} onClick={() => onStatus('skipped')}>
          Skipped
        </button>
        {canUndo && (
          <button type="button" className="link-btn" onClick={onUndo}>
            Undo
          </button>
        )}
      </div>
      {log?.status === 'done' && <FeltChips value={log.felt} onPick={onFelt} />}
      {hasBlocks && expanded && <SessionBlocks s={s} drills={drills} onDrill={onDrill} />}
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
