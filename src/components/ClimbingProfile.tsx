import { PageTitle } from './PageTitle'
import { ProfileSkeleton } from './Skeleton'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBox } from './Layout'
import { logEvent } from '../lib/analytics'
import { createAutosave } from '../lib/autosave'
import { AREA_LABEL, BOARD_SHORT, CORE_AREAS, finerMixed, finerShown, OPTIONAL_AREAS, testLayout, campusOptions, aboutSummary, scoreBodyOf, clampNote, EDGES, RUNGS, emptySections, clampMaxDays, daysFromPicker, EQUIPMENT, toggleEquipment, formFromRow, gradeFromSlider, gradeToSlider, normalizeForm, pctOfBodyweight, planInputsKey, profileReady, switchUnits, TEST_AREAS, TESTS, toggleTrainDay, toRow, WEEKDAY_NAMES, WEEKDAYS, type ProfileForm, type ProfileRow, type PhaseInfo, type TestArea, type TestDef, type TestField, type Units } from '../lib/profile'
import { loadStrengthOptions, type ScoreBody, type StrengthScore } from '../lib/api'
import { phaseInfo, withOptions, type StrengthOptions } from '../lib/strengthOptions'
import { gradeLabel, strengthChip, type GradeEstimate, type StrengthGrade } from '../lib/plan'
import { goalFor, levelCaption, nextGradeCaption, nextPhaseName, phaseCaption } from '../lib/strengthGoal'
import { areaProgress, areaProgresses } from '../lib/ringProgress'
import { CAMPUS_V2_ON, CAMPUS_FEET_ON, SCORE_BODY_ON, V182_ON } from '../lib/flags'
import { gapTone, barFill, sharedMax, areaOrder, stepOrder, type OrderState } from '../lib/gradeBars'
import { gradesWithOverall, areaPercentiles, rankStore, rankUps } from '../lib/rankUp'
import { AreaRing } from './AreaRing'
import { EDGE_ON, EQUIPMENT_ON, REPEATERS_EDGE_ON, TRAIN_DAYS_ON } from '../lib/flags'
import { requireSupabase } from '../lib/supabase'
import { createProfileSave } from '../lib/profileSave'
import { readScoreCache, writeScoreCache } from '../lib/scoreCache'
import { startUnits, unitsKey } from '../lib/units'

/** Quiet time after the last change before a save (a short pause: a slider drag or a burst of taps is one save). */
export const SAVE_DELAY_MS = 300

/** What the plan adds for a weak area (BE gap exercises). Power and power endurance add nothing yet, so we promise nothing. */
const LIMITER_PLAN: Partial<Record<TestArea, string>> = {
  general: 'weighted pull-ups and lock-offs',
  max: 'hangboard work',
}

type Status = { kind: 'idle' | 'saving' | 'saved' | 'plan' | 'error'; note?: string }

/**
 * Climbing profile (2026-12-17): lives inline on the Profile page `/account`, in three cards: Climbing (grade, days),
 * Body type (height, weight, sex; units toggle) and Strength (estimated boulder grade, then the six tests in four
 * areas; a weighted test asks for the added weight and shows the added % of body weight live).
 *
 * AUTOSAVE (no Save button). A change saves `SAVE_DELAY_MS` (300 ms) after the last one; leaving a field (blur) saves at once.
 * Every number is whole: on blur the box shows the rounded (and range-clamped) value (`normalizeForm`). A save is
 * skipped when nothing really changed, never overlaps another, and waits while a typed number is out of range
 * (half-typed). The plan is NOT rebuilt while the user edits (saves tokens): leaving the page (unmount, tab hidden,
 * pagehide) flushes the save, then rebuilds once (`onRebuild`, POST /plans), only when a plan input changed. The hero
 * grades come from the backend after each save (`onScore`, POST /strength/score), so they need no rebuild. A quiet status shows "Saving…",
 * "Saved", or "Could not save" with Retry. Save upserts the `profiles` row (height included; never injuries or wingspan).
 */
export function ClimbingProfile({
  uid,
  section,
  onRebuild,
  onScore,
  flow,
}: {
  uid: string
  /** Onboarding (`/start`): draws one step's body instead of the Profile page. 'hidden' keeps the state mounted and draws nothing. */
  flow?: 'about' | 'strengths' | 'payoff' | 'hidden'
  /** The route's section (`/account/:section`): 'about' or 'strength' (Edit strength data). Undefined = the index. */
  section?: string
  /** Rebuild the plan (POST /plans) once, when the user leaves the page with a changed plan input. Throws when it fails. */
  onRebuild?: (row: ProfileRow) => Promise<void> | void
  /** v1.55: score the SAVED profile (POST /strength/score). Called after each save lands. Errors are ignored (the last answer stays). */
  onScore?: (signal?: AbortSignal, body?: ScoreBody) => Promise<StrengthScore>
}) {
  const [form, setForm] = useState<ProfileForm | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  // `note` = a short "set to … max" message (auto-dismissed).
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 4000)
    return () => clearTimeout(t)
  }, [note])
  // The last good answer of /strength/score: the hero, limiter, area grades and goal lines draw from it. null = none yet.
  // Starts from the last answer kept on this device (shown at once, then replaced by the fresh one); `scoreWait` = nothing to show yet (a skeleton, never a placeholder word).
  const [score, setScore] = useState<StrengthScore | null>(() => readScoreCache(uid))
  const [scoreWait, setScoreWait] = useState(() => readScoreCache(uid) === null)
  const [openHow, setOpenHow] = useState<string | null>(null)
  // Edit strength data: the section order is computed ONCE per visit (the cached estimate at mount, else the first score if no field was
  // touched yet) and kept while the user types, saves and the live score refreshes; the rings still update. A new visit (the route's
  // section changes, or the page mounts again) takes the fresh order. Derived state, set while rendering and guarded (no effect).
  const AREA_KEYS = TEST_AREAS.map((t) => t.area)
  const [orderState, setOrderState] = useState<OrderState<TestArea>>(() => stepOrder(null, section, AREA_KEYS, score?.grade_estimate?.areas))
  const os = stepOrder(orderState, section, AREA_KEYS, score?.grade_estimate?.areas)
  if (os !== orderState) setOrderState(os)
  const frozen = os.order
  // GET /strength/options (public, once per load): the backend's test labels and help text over the built-in ones. null = built-in only.
  const [options, setOptions] = useState<StrengthOptions | null>(null)
  useEffect(() => {
    let live = true
    void loadStrengthOptions().then((o) => { if (live) setOptions(o) })
    return () => { live = false }
  }, [])
  const tests = useMemo(() => withOptions(TESTS, options), [options])
  const navigate = useNavigate()
  const location = useLocation()
  // Back arrow: to wherever the user came from (the index, or the Plan page after a retest link); the index when opened cold.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const fix = () => {
      const el = document.activeElement
      if ((el instanceof HTMLInputElement && el.type !== 'range') || el instanceof HTMLSelectElement) el.scrollIntoView({ block: 'nearest' })
    }
    vv.addEventListener('resize', fix)
    return () => vv.removeEventListener('resize', fix)
  }, [])
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/account', { replace: true }))

  // Everything the savers read lives in refs, so the two controllers (made once) never see stale state.
  const formRef = useRef<ProfileForm | null>(null)
  const lastBuilt = useRef<string | null>(null)
  const profileSave = useRef<ReturnType<typeof createProfileSave> | null>(null)
  const rebuildRef = useRef(onRebuild)
  const scoreRef = useRef(onScore)
  // Keep the latest callbacks for the savers (written after each render, never during it).
  const checkRankRef = useRef<() => void>(() => undefined)
  useEffect(() => {
    rebuildRef.current = onRebuild
    scoreRef.current = onScore
  })
  const scoreSeq = useRef(0)
  // Rank up: the area grades when this page opened (the first fresh score). Leaving the strength pages compares them with the
  // grades after the save and queues the overlay for any area that went UP (lib/rankUp).
  const baseGrades = useRef<Record<string, string> | null>(null)
  const baseFills = useRef<Record<string, number> | null>(null)
  const inStrength = section === 'strength'
  const inStrengthRef = useRef(false)
  const alive = useRef(true)
  // Latest wins: a slower, older answer never replaces a newer one. A failure (offline, 409 no_profile) keeps what is shown.
  const scoreAbort = useRef<AbortController | null>(null)
  const runScore = useCallback((body?: ScoreBody) => {
    const mine = ++scoreSeq.current
    scoreAbort.current?.abort() // a newer edit makes the older request useless: cancel it
    const ctl = new AbortController()
    scoreAbort.current = ctl
    scoreRef.current?.(ctl.signal, body).then(
      (r) => {
        if (alive.current && mine === scoreSeq.current) {
          setScore(r)
          if (baseGrades.current === null && !body) {
            baseGrades.current = gradesWithOverall(r.grade_estimate)
            baseFills.current = areaProgresses(r.grade_estimate, r.strength)
          }
          setScoreWait(false)
          if (!body) writeScoreCache(uid, r) // a draft score is not cached
        }
      },
      () => {
        if (alive.current && mine === scoreSeq.current) setScoreWait(false) // no answer (no profile yet, offline): the page says so instead of a skeleton
      },
    )
  }, [uid])
  // Live grades: about 250 ms after the last edit, score the typed values (nothing saved; a newer call aborts the older one).
  const liveTimer = useRef<number | undefined>(undefined)
  const liveScore = useCallback((f: ProfileForm) => {
    if (!SCORE_BODY_ON) return
    window.clearTimeout(liveTimer.current)
    liveTimer.current = window.setTimeout(() => {
      const body = scoreBodyOf(f)
      if (body) runScore(body)
    }, 250)
  }, [runScore])
  // The two controllers are made once, after mount (an effect: refs are not touched while rendering). They read everything
  // through refs, so they never see stale state.
  const saver = useRef<ReturnType<typeof createAutosave> | null>(null)
  const checkRank = async () => {
    try {
      await saver.current?.flush() // the save lands first, then the grades are read from the saved profile
      const r = await scoreRef.current?.()
      if (!r) return
      const next = gradesWithOverall(r.grade_estimate)
      const fills = areaProgresses(r.grade_estimate, r.strength)
      const ups = rankUps(baseGrades.current, next, areaPercentiles(r.grade_estimate), { before: baseFills.current, after: fills })
      baseGrades.current = next
      baseFills.current = fills // shown once: the next comparison starts from here
      rankStore.push(ups)
    } catch {
      // No answer: no overlay.
    }
  }
  useEffect(() => {
    checkRankRef.current = () => void checkRank()
  })
  useEffect(() => {
    const was = inStrengthRef.current
    inStrengthRef.current = inStrength
    if (was && !inStrength && !flow) checkRankRef.current()
  }, [inStrength, flow])
  const builder = useRef<ReturnType<typeof createAutosave> | null>(null)
  useEffect(() => {
    builder.current = createAutosave({
      delay: 0,
      save: async () => {
        const row = profileSave.current!.latestRow()
        if (!row || !profileReady(row)) return
        const key = planInputsKey(row)
        if (key === lastBuilt.current) return // no plan input changed since the last rebuild
        setStatus({ kind: 'plan' })
        lastBuilt.current = key // a failed rebuild is not retried by itself: the server also rebuilds within a minute
        try {
          await rebuildRef.current?.(row)
          setStatus({ kind: 'saved', note: 'Plan updated' })
        } catch {
          setStatus({ kind: 'saved', note: 'Your plan updates within a minute' })
        }
      },
    })
    profileSave.current = createProfileSave({
      uid,
      getForm: () => formRef.current,
      trainDaysOn: TRAIN_DAYS_ON,
      equipmentOn: EQUIPMENT_ON,
      edgeOn: EDGE_ON,
      repeatersEdgeOn: REPEATERS_EDGE_ON,
      upsert: async (payload) => {
        const { error } = await requireSupabase().from('profiles').upsert(payload, { onConflict: 'user_id' })
        if (error) throw new Error('save failed')
      },
      onSaving: () => setStatus({ kind: 'saving' }),
      onSaved: (row, planChanged) => {
        if (planChanged) logEvent('profile_saved', { fields: [row.weight_kg, row.max_grade, row.days_per_week].filter((v) => v != null).length, tests: !!row.strength_tests })
        setStatus({ kind: 'saved' })
        runScore() // the grades follow the saved profile
      },
    })
    saver.current = createAutosave({
      delay: SAVE_DELAY_MS,
      save: () => profileSave.current!.save(),
      onError: () => setStatus({ kind: 'error' }),
    })
  }, [uid, runScore])

  useEffect(() => {
    let live = true
    runScore() // the grade does not wait for the profile row: both requests run at once
    requireSupabase()
      .from('profiles')
      .select('*')
      .eq('user_id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return
        if (error) {
          setLoadError('We could not load your climbing profile. Check your connection, then tap “Try again”.')
          return
        }
        const stored = (data as ProfileRow | null) ?? null
        // Injuries are not edited here (Recovery): the form starts with none and never sends them. Wingspan is not asked.
        const f = { ...formFromRow(stored, startUnits(uid)), injuries: [], wingspan: '', wingspanIn: '' }
        formRef.current = f
        const row = profileSave.current!.seed(stored, f)
        if (row) lastBuilt.current = planInputsKey(row) // the plan on file was built from what is stored
        setForm(f)
      })
    return () => {
      live = false
    }
  }, [uid, nonce, runScore])

  // Leaving the page (route change, tab hidden, page hide): save what is waiting, then rebuild the plan ONCE if a plan input
  // changed since the last rebuild (the builder checks). Nothing is rebuilt while the user is still editing: that saves
  // plan builds (tokens) on every strength field. The save and the rebuild carry on after unmount.
  useEffect(() => {
    alive.current = true
    const leave = () => {
      void saver.current!
        .flush()
        .then(() => {
          builder.current!.touch()
          return builder.current!.flush()
        })
    }
    const hide = () => document.visibilityState === 'hidden' && leave()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      alive.current = false
      scoreAbort.current?.abort()
      window.clearTimeout(liveTimer.current)
      leave()
      if (inStrengthRef.current) checkRankRef.current()
    }
  }, [])

  // Onboarding: moving to another step saves what is waiting, so the next step scores the saved profile.
  useEffect(() => {
    void saver.current?.flush()
  }, [flow])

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
  if (!form) return <ProfileSkeleton section={section} />

  const commit = (next: ProfileForm) => {
    formRef.current = next
    setForm(next)
  }
  const edit = (patch: Partial<ProfileForm>) => {
    const next = { ...formRef.current!, ...patch }
    // With the picker, max days = the number of chosen days (no slider). Without it: never above the days the user can train.
    commit({ ...next, days: TRAIN_DAYS_ON ? daysFromPicker(next.trainDays, next.days) : clampMaxDays(next.days, next.trainDays) })
    setStatus((s) => (s.kind === 'idle' ? s : { kind: 'idle' }))
    saver.current!.touch()
    liveScore(next)
  }
  /** Leaving a field: show the rounded value, then save now. (touch first: a half-typed value that was skipped earlier has no waiting save, and its rounded value must be saved.) */
  const onBlur = () => {
    const clamped = clampNote(formRef.current!)
    if (clamped) setNote(clamped)
    commit(normalizeForm(formRef.current!))
    saver.current!.touch()
    void saver.current!.flush()
  }
  const setUnits = (u: Units) => {
    commit(switchUnits(formRef.current!, u)) // same values in other units: no save until the next real edit
    try {
      localStorage.setItem(unitsKey(uid), u)
    } catch {
      // Not remembered: fine.
    }
  }
  const retry = () => {
    saver.current!.touch()
    void saver.current!.flush()
  }
  const setTest = (field: keyof ProfileForm['tests'], v: string) => edit({ tests: { ...formRef.current!.tests, [field]: v } })
  // Keyboard: a focused field scrolls only as far as needed to stay visible (block 'nearest'): moving to the next field never jumps the page.
  const onFocusField = (e: FocusEvent<HTMLElement>) => {
    const t = e.target
    if ((t instanceof HTMLInputElement && t.type !== 'range') || t instanceof HTMLSelectElement) {
      setOrderState((o) => (o.touched ? o : { ...o, touched: true }))
      window.setTimeout(() => t.scrollIntoView({ block: 'nearest', behavior: 'auto' }), 300)
    }
  }
  const imperial = form.units === 'imperial'
  const ready = !!form.grade || !!form.days
  const estimate = score?.grade_estimate ?? null
  // Under About you: what is missing (the plan needs a grade or days; weight scores the lifts).
  const aboutNote = !ready ? 'Add your grade or days a week to get a training plan.' : !form.weight.trim() ? 'Add your weight to score your lifts.' : null
  const row = toRow(form).row
  // Grades come from the backend (`/strength/score`, after each save); the plan is rebuilt only when the user leaves the page.
  const limiter = estimate?.limiter ?? null
  const allRated = !!estimate && CORE_AREAS.every((c) => estimate.areas.some((x) => x.area === c.area))
  const secondLabel = AREA_LABEL[estimate?.secondary_limiter?.area ?? ''] ?? ''
  const limiterLabel = AREA_LABEL[limiter?.area ?? ''] ?? ''

  const sect: 'about' | 'strength' | null = section === 'about' || section === 'strength' ? section : null
  if (section && !sect) return <Navigate to="/account" replace />
  const missing = emptySections(form, TRAIN_DAYS_ON)

  const aboutFields = (
      <div className="about-body" id="about-body">
        <SliderField
          label="Hardest grade you can send in a session"
          min={1}
          max={12}
          value={gradeToSlider(form.grade)}
          display={form.grade || null}
          minLabel="V1"
          maxLabel="V12"
          onChange={(n) => edit({ grade: gradeFromSlider(n) })}
        />
        {TRAIN_DAYS_ON && <WeekdayPicker value={form.trainDays} onChange={(d) => edit({ trainDays: toggleTrainDay(form.trainDays, d, true) })} />}
        {EQUIPMENT_ON && <EquipmentPicker value={form.equipment} onChange={(id) => edit({ equipment: toggleEquipment(form.equipment, id) })} />}
        {!TRAIN_DAYS_ON && (
          <SliderField
            label="Max days you can be in the climbing gym"
            min={1}
            max={form.trainDays.length > 0 ? form.trainDays.length : 7}
            value={Number(form.days) || null}
            display={form.days ? `${form.days} ${form.days === '1' ? 'day' : 'days'}` : null}
            minLabel="1"
            maxLabel={String(form.trainDays.length > 0 ? form.trainDays.length : 7)}
            hint="Recovery matters, so your plan may use fewer days."
            onChange={(n) => edit({ days: String(n) })}
          />
        )}
        <Pick label="Sex" value={form.sex} onChange={(v) => edit({ sex: v === 'male' || v === 'female' ? v : '' })} options={[['', 'Not set'], ['male', 'Male'], ['female', 'Female']]} />
        <div className="profile-body-row">
          {imperial ? (
            <Field label="Height">
              {(id) => (
                <span className="ft-in">
                  <span className="unit-input">
                    <input id={id} type="text" className="profile-input" inputMode="numeric" aria-label="Height, feet" value={form.height} onChange={(e) => edit({ height: e.target.value })} />
                    <span className="unit">ft</span>
                  </span>
                  <span className="unit-input">
                    <input type="text" className="profile-input" inputMode="numeric" aria-label="Height, inches" value={form.heightIn} onChange={(e) => edit({ heightIn: e.target.value })} />
                    <span className="unit">in</span>
                  </span>
                </span>
              )}
            </Field>
          ) : (
            <Num label="Height" unit="cm" value={form.height} onChange={(v) => edit({ height: v })} whole />
          )}
          <Num label="Weight" unit={imperial ? 'lb' : 'kg'} value={form.weight} onChange={(v) => edit({ weight: v })} whole />
        </div>
        <div className="units seg" role="radiogroup" aria-label="Units">
          {(['metric', 'imperial'] as const).map((u) => (
            <button key={u} type="button" role="radio" aria-checked={form.units === u} className={'seg-btn' + (form.units === u ? ' on' : '')} onClick={() => setUnits(u)}>
              {u === 'metric' ? 'cm, kg' : 'ft, lb'}
            </button>
          ))}
        </div>
        {aboutNote && <p className="muted small">{aboutNote}</p>}
      </div>
  )
  const hasEstimate = !!estimate && estimate.areas.length > 0
  const heroBody = (
      <>
        {hasEstimate && estimate ? (
          <>
            <span className="grade-est-value">{gradeLabel(estimate.grade)}</span>
            <span className="grade-est-text">
              <strong>Estimated boulder grade</strong>
              {allRated && limiter ? (
                <span className="muted small">
                  Limiter: {gradeLabel(limiter.grade)} {limiterLabel.toLowerCase()}.
                  {LIMITER_PLAN[limiter.area] ? ` We'll add ${LIMITER_PLAN[limiter.area]} to your training plan.` : ''}
                  {V182_ON && secondLabel && <span className="also">Also: {secondLabel.toLowerCase()}</span>}
                </span>
              ) : (
                <span className="muted small">Based on the areas you have added. Add more to sharpen it.</span>
              )}
            </span>
          </>
        ) : scoreWait ? (
          <span className="skeleton-hero" aria-busy="true" aria-label="Loading your estimated grade">
            <span className="skeleton grade-skel" aria-hidden />
            <span className="skeleton-lines" aria-hidden>
              <span className="skeleton line" />
              <span className="skeleton line short" />
            </span>
          </span>
        ) : (
          <>
            <span className="grade-est-value grade-est-hidden" aria-hidden>
              ?
            </span>
            <span className="grade-est-text">
              <strong>Estimated boulder grade</strong>
              <span className="muted small">Add your strength data to see it.</span>
            </span>
          </>
        )}
      </>
  )
  const heroCard = (
    <section className="card profile-hero" aria-label="Estimated boulder grade">
      {heroBody}
    </section>
  )
  const anyUntested = CORE_AREAS.some(({ area }) => !estimate?.areas.some((x) => x.area === area))

  /** Every strength input, grouped by area: the onboarding step and the Strength data page. */
  // Same order as the profile bars (areaOrder): lowest grade first, unrated last. Follows the live grade, so it re-sorts after a save.
  const strengthSections = (frozen ?? TEST_AREAS.map((t) => t.area)).map((k) => TEST_AREAS.find((t) => t.area === k)!).map((a) => (
    <section key={a.area} className="card profile-section" aria-label={a.label}>
      <div className="strength-head">
        <h2 className="flow-area">{a.label}</h2>
        {(() => {
          const r = estimate?.areas.find((x) => x.area === a.area)
          return r ? (
            <span className="ring-wrap">
              <span className="ring-caption muted small">To next grade</span>
              <AreaRing grade={r.grade} fill={Math.max(0.04, areaProgress(r, score?.strength) ?? 0)} label={a.label} />
            </span>
          ) : null
        })()}
      </div>
      <ul className="strength-list area-body">
        {tests.filter((t) => t.area === a.area && !t.finerOf && t.phase?.leg !== 'right').map((t) => (
          <li key={t.field} className={'strength-row ' + testLayout(t)}>
            {t.level ? (
              <LevelGroup
                info={phaseInfo(t.level, options)}
                def={t}
                finer={tests.filter((x) => x.finerOf === t.level)}
                form={form}
                scored={score?.strength.find((x) => x.test === t.level || x.test === t.key)}
                weightKg={row?.weight_kg ?? null}
                imperial={imperial}
                howOpen={openHow === t.level}
                onHow={() => setOpenHow(openHow === t.level ? null : t.level!)}
                onChange={setTest}
              />
            ) : t.phase ? (
              <PhaseGroup
                info={phaseInfo(t.phase.test, options)}
                legs={tests.filter((x) => x.phase?.test === t.phase!.test)}
                finer={tests.filter((x) => x.finerOf === t.phase!.test)}
                form={form}
                scored={score?.strength.find((x) => x.test === t.phase!.test || x.test === t.key)}
                weightKg={row?.weight_kg ?? null}
                imperial={imperial}
                howOpen={openHow === t.phase.test}
                onHow={() => setOpenHow(openHow === t.phase!.test ? null : t.phase!.test)}
                onChange={setTest}
              />
            ) : (
              <TestBox t={t} form={form} scored={score?.strength.find((x) => x.test === t.key)} weightKg={row?.weight_kg ?? null} imperial={imperial} howOpen={openHow === t.field} onHow={() => setOpenHow(openHow === t.field ? null : t.field)} onChange={(v) => setTest(t.field, v)} onEdge={(n) => edit(t.field === 'repeaters' ? { repeatersEdge: n } : { fingerEdge: n })} onRung={(n) => edit({ campusRung: n })} onFeet={(on) => edit({ campusFeet: on })} />
            )}
          </li>
        ))}
      </ul>
    </section>
  ))
  if (flow === 'hidden') return null
  if (flow) {
    return (
      <div className="stack profile-page flow-body" onBlur={onBlur} onFocusCapture={onFocusField}>
        {flow === 'about' && <section className="card profile-section about" aria-label="About you">{aboutFields}</section>}
        {flow === 'strengths' && strengthSections.filter((x) => !OPTIONAL_AREAS.includes(x.key as TestArea))}
        {flow === 'payoff' && (
          <>
            {heroCard}
            <section className="card area-bars" aria-label="Strength by area">
              <AreaBarList estimate={estimate} limiterArea={limiter?.area} />
            </section>
            {!allRated && !scoreWait && <p className="muted small">You can add your strength numbers any time in your profile. Your plan starts from your grade until then.</p>}
          </>
        )}
        {flow !== 'payoff' && <SaveMark status={status} show />}
        {status.kind === 'error' && (
          <div className="toast error glass" role="alert">
            <p>Could not save your changes.</p>
            <button type="button" className="link-btn" onClick={retry}>
              Retry
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={'stack profile-page' + (sect ? ' is-section' : '')} onBlur={onBlur} onFocusCapture={onFocusField}>
      {sect ? (
        <>
          <PageTitle title={sect === 'about' ? 'About you' : 'Strength data'} onBack={goBack} />
          {sect === 'about' ? (
            <section className="card profile-section about" aria-label="About you">
      <details className="rec-details about-why">
        <summary>Why we ask<span className="area-chev rec-details-chev" aria-hidden /></summary>
        <p className="muted small">Our finger and pull-up targets drop about 1% for every 5 cm above 175 cm (men) or 163 cm (women), up to 4%. Women have their own targets.</p>
      </details>
      {aboutFields}
            </section>
          ) : (
            strengthSections
          )}
          <SaveMark status={status} show />
        </>
      ) : (
        <>
      <section className="card area-bars" aria-label="Estimated boulder grade and strength by area">
        <div className="profile-hero">{heroBody}</div>
        <AreaBarList estimate={estimate} limiterArea={limiter?.area} pending={scoreWait} enteredText={(area) => (!scoreWait && TESTS.some((t) => t.area === area && form.tests[t.field].trim() !== '') ? 'Entered' : '')} />
        <p className="muted small index-note">These strength benchmarks are based on 50K+ climbers.</p>
        <Link className="btn ghost area-edit-cta" to="/account/strength">
          {anyUntested ? 'Add strength data' : 'Edit strength data'}
        </Link>
      </section>

          <nav className="card profile-index" aria-label="Profile sections">
            <ProfileRow to="/account/about" title="About you" summary={aboutSummary(form, TRAIN_DAYS_ON, EQUIPMENT_ON)} missing={missing.includes('about')} />
          </nav>
        </>
      )}

      {status.kind === 'error' ? (
        <div className="toast error glass" role="alert">
          <p>Could not save your changes.</p>
          <button type="button" className="link-btn" onClick={retry}>
            Retry
          </button>
        </div>
      ) : note ? (
        <div className="toast glass" role="status">
          <p>{note}</p>
        </div>
      ) : null}
    </div>
  )
}

/** One row of the Profile index: title, a short summary of its values, an optional "Missing info" tag, a chevron. 56 px tall. */
function ProfileRow({ to, title, summary, missing, rated }: { to: string; title: string; summary: string | null; missing: boolean; rated?: boolean }) {
  return (
    <Link className="profile-row" to={to}>
      <span className="profile-row-text">
        <span className="profile-row-title">{title}</span>
        {summary === null ? <span className="skeleton line short" aria-hidden /> : <span className={'muted small profile-row-summary' + (rated ? ' rated' : '')}>{summary}</span>}
      </span>
      {missing && <span className="missing-tag">Missing info</span>}
      <span className="area-chev row-chev" aria-hidden />
    </Link>
  )
}

/** A small tick in the header of the section the user last touched: "Saving…" (quiet), then "Saved". Errors show as a toast. */
function SaveMark({ status, show }: { status: Status; show: boolean }) {
  if (!show || (status.kind !== 'saving' && status.kind !== 'plan' && status.kind !== 'saved')) return null
  const saved = status.kind === 'saved'
  return (
    <span className={'save-mark' + (saved ? ' ok' : '')} role="status" aria-live="polite">
      {saved ? <span aria-hidden>✓ </span> : null}
      {saved ? 'Saved' : 'Saving…'}
    </span>
  )
}

/** The area bars: lowest grade first, all on one grade scale V1..VX with a tick at each grade. Not the ring: the bar is "how strong", the ring is "how far to the next grade". */
function AreaBarList({ estimate, limiterArea, enteredText, pending }: { estimate: GradeEstimate | null; limiterArea: string | undefined; enteredText?: (area: TestArea) => string; pending?: boolean }) {
  const max = sharedMax(estimate?.areas, estimate?.scale_max_grade)
  const rows = areaOrder(TEST_AREAS.map((t) => t.area), estimate?.areas)
    .map((area) => ({ area, a: estimate?.areas.find((x) => x.area === area) }))
  return (
    <>
      <ul className="area-bar-list">
        {rows.map(({ area, a }) => {
          const gap = a ? gapTone(a.grade, estimate?.grade) : null
          const filled = a ? Math.round(barFill(a.grade, max) * max) : 0 // whole grades only
          return (
          <li key={area} className="area-bar-row">
            <span className="area-bar-top">
              <span className="area-bar-label">{AREA_LABEL[area]}</span>
              {limiterArea === area && <span className="missing-tag">Your limiter</span>}
              <span className={'area-bar-grade' + (a ? ' rated' : '')}>{a ? gradeLabel(a.grade) : (enteredText?.(area) || (pending ? '' : 'V?'))}</span>
              {gap && <span className="sr-only">, {gap.words}</span>}
              {!a && !pending && !enteredText?.(area) && <span className="sr-only">, not rated yet</span>}
            </span>
            <span className="area-bar-track" aria-hidden>
              <span className="area-bar-inner" style={{ gridTemplateColumns: `repeat(${max}, minmax(0, 1fr))` }}>
                {Array.from({ length: max }, (_, i) => (
                  <span key={i} className={'area-bar-seg' + (i < filled ? ' on' + (gap ? ' tone-' + gap.tone : '') : '')} />
                ))}
              </span>
            </span>
          </li>
          )
        })}
      </ul>
    </>
  )
}

/** One test: its label with a "?" that opens the how-to, then the input (stepper for a weighted test, a list for the campus board). */
function TestBox({ t, form, scored, weightKg, imperial, howOpen, onHow, onChange, onEdge, onRung, onFeet, hideHow, bare }: { hideHow?: boolean; bare?: boolean; t: TestDef; form: ProfileForm; scored: StrengthGrade | undefined; weightKg: number | null; imperial: boolean; howOpen: boolean; onHow: () => void; onChange: (v: string) => void; onEdge: (n: number) => void; onRung: (n: number) => void; onFeet: (on: boolean) => void }) {
  const id = useId()
  const weighted = t.kind === 'load'
  const value = form.tests[t.field]
  const goal = value.trim() !== '' ? goalFor(scored, weightKg, form.units) : null
  const pct = weighted ? pctOfBodyweight(form, t.field) : null
  const caption = value.trim() !== '' ? nextGradeCaption(scored, weightKg, form.units) : null
  const unit = t.unit === 'reps' ? (value.trim() === '1' ? 'rep' : 'reps') : t.unit === 's' ? 's' : null
  return (
    <div className="field-stack">
      <div className="test-label" hidden={bare}>
        <label className="field-label" htmlFor={id}>
          {BOARD_SHORT[t.field] ?? t.label}
        </label>
        {!hideHow && (
          <button type="button" className="how-btn" aria-expanded={howOpen} aria-controls={`${id}-how`} aria-label={`How to test: ${t.label}`} onClick={onHow}>
            ?
          </button>
        )}
      </div>
      {howOpen && (
        <p className="muted small" id={`${id}-how`}>
          {t.how}
          {goal && ` ${goal.action} ${goal.result}.`}
        </p>
      )}
      {REPEATERS_EDGE_ON && t.field === 'repeaters' && <SizeChips label="Edge size" sizes={EDGES} value={form.repeatersEdge} onChange={onEdge} />}
      {EDGE_ON && t.field === 'hang1rm' && <SizeChips label="Edge size" sizes={EDGES} value={form.fingerEdge} onChange={onEdge} />}
      {!CAMPUS_V2_ON && EDGE_ON && t.field === 'campus' && <SizeChips label="Rung size" sizes={RUNGS} value={form.campusRung} onChange={onRung} />}
      {!CAMPUS_V2_ON && CAMPUS_FEET_ON && t.field === 'campus' && <FeetChips value={form.campusFeet} onChange={onFeet} />}
      {t.options ? (
        <span className={'select-wrap' + (value ? '' : ' is-empty')}>
          <span className="select-text">{t.options.find(([v]) => v === value)?.[1] ?? ''}</span>
          <select id={id} aria-label={bare ? t.label : undefined} value={value} onChange={(e) => onChange(e.target.value)}>
            {(t.field === 'campus' ? campusOptions(value) : t.options).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </span>
      ) : weighted ? (
        <AddedWeight id={id} value={value} unit={imperial ? 'lb' : 'kg'} pct={null} noWeight={!pct && !form.weight.trim()} onChange={onChange} />
      ) : (
        <span className="unit-input strength-count">
          {(t.field === 'fourByFour' || t.area === 'board') && <span className="unit-prefix" aria-hidden>V</span>}
          <input id={id} type="text" className="profile-input" inputMode={t.decimal ? 'decimal' : 'numeric'} value={value} onChange={(e) => onChange(e.target.value)} />
          {unit && <span className="unit">{unit}</span>}
        </span>
      )}
      {caption && <p className="next-grade">{caption}</p>}
    </div>
  )
}

/**
 * Target tapping (Foot control; contract v2.01): one picker per leg (Beginner, Intermediate, Advanced or "Not tested"), the "?" help with
 * the steps, the cue and the phase table, the optional finer numbers, and the caption of the scored row (the weaker leg counts).
 */
function PhaseGroup({ info, legs, finer, form, scored, weightKg, imperial, howOpen, onHow, onChange }: { info: PhaseInfo; legs: TestDef[]; finer: TestDef[]; form: ProfileForm; scored: StrengthGrade | undefined; weightKg: number | null; imperial: boolean; howOpen: boolean; onHow: () => void; onChange: (field: TestField, v: string) => void }) {
  const id = useId()
  const names: string[] = [] // by phase value (the backend now sends values 1-4 without Elderly: not renumbered)
  for (const p of info.phases) names[p.value] = p.name
  const anyLeg = legs.some((l) => form.tests[l.field].trim() !== '')
  const caption = anyLeg ? phaseCaption(scored, names) : null
  const next = anyLeg ? nextPhaseName(scored, names) : null
  const noop = () => {}
  return (
    <div className="field-stack phase-group">
      <div className="test-label">
        <span className="field-label">{info.label}</span>
        <button type="button" className="how-btn" aria-expanded={howOpen} aria-controls={`${id}-how`} aria-label={`How to test: ${info.label}`} onClick={onHow}>
          ?
        </button>
      </div>
      {howOpen && (
        <div className="muted small phase-help" id={`${id}-how`}>
          <p>{info.help}</p>
          {info.steps.length > 0 && (
            <ol>
              {info.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          )}
          {info.cue && <p>{info.cue}</p>}
          <dl className="phase-table">
            {info.phases.map((p) => (
              <div key={p.value} className="phase-row">
                <dt>{p.name}</dt>
                <dd>{p.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className="phase-legs">
        {legs.map((l) => {
          // The removed phases (a stored 0 or 1) are not offered: the picker reads "Not tested" and the note says "Below Beginner".
          const stored = form.tests[l.field].trim()
          const below = stored === '0' || stored === '1'
          const opts = info.phases.map((p) => [String(p.value), p.name] as [string, string])
          return <TestBox key={l.field} hideHow t={{ ...l, options: [['', 'Not tested'], ...(below ? [[stored, 'Not tested'] as [string, string]] : []), ...opts] }} form={form} scored={undefined} weightKg={weightKg} imperial={imperial} howOpen={false} onHow={noop} onChange={(v) => onChange(l.field, v)} onEdge={noop} onRung={noop} onFeet={noop} />
        })}
      </div>
      {caption && <p className="next-grade">{caption}{next ? `. Next phase: ${next}` : ''}</p>}
      {!caption && legs.some((l) => ['0', '1'].includes(form.tests[l.field].trim())) && <p className="next-grade">Below Beginner</p>}
      {finerMixed(form, info.test) && <p className="next-grade">The extra number applies when both legs are Advanced.</p>}
      {finerShown(form, info.test) && (
        <div className="phase-finer">
          {finer.map((f) => (
            <TestBox key={f.field} hideHow t={f} form={form} scored={undefined} weightKg={weightKg} imperial={imperial} howOpen={false} onHow={noop} onChange={(v) => onChange(f.field, v)} onEdge={noop} onRung={noop} onFeet={noop} />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Calf raises (contract v2.01, kind "level"): ONE dropdown (Not tested, 2-leg flat .. 1-leg step weighted), the "?" help with the steps, the cue and the
 * level descriptions (the one-leg levels use the weaker leg), the caption of the scored row, and the two optional numbers at the top level only.
 */
function LevelGroup({ info, def, finer, form, scored, weightKg, imperial, howOpen, onHow, onChange }: { info: PhaseInfo; def: TestDef; finer: TestDef[]; form: ProfileForm; scored: StrengthGrade | undefined; weightKg: number | null; imperial: boolean; howOpen: boolean; onHow: () => void; onChange: (field: TestField, v: string) => void }) {
  const id = useId()
  const names: string[] = []
  for (const p of info.phases) names[p.value] = p.name
  const caption = form.tests[def.field].trim() !== '' ? levelCaption(scored, names) : null
  const noop = () => {}
  return (
    <div className="field-stack phase-group">
      <div className="test-label">
        <span className="field-label">{info.label}</span>
        <button type="button" className="how-btn" aria-expanded={howOpen} aria-controls={`${id}-how`} aria-label={`How to test: ${info.label}`} onClick={onHow}>
          ?
        </button>
      </div>
      {howOpen && (
        <div className="muted small phase-help" id={`${id}-how`}>
          <p>{info.help}</p>
          {info.steps.length > 0 && (
            <ol>
              {info.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          )}
          {info.cue && <p>{info.cue}</p>}
          <dl className="phase-table">
            {info.phases.map((p) => (
              <div key={p.value} className="phase-row">
                <dt>{p.name}</dt>
                <dd>{p.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <TestBox hideHow t={{ ...def, label: info.label, options: [['', 'Not tested'], ...info.phases.map((p) => [String(p.value), p.name] as [string, string])] }} form={form} scored={undefined} weightKg={weightKg} imperial={imperial} howOpen={false} onHow={noop} onChange={(v) => onChange(def.field, v)} onEdge={noop} onRung={noop} onFeet={noop} bare />
      {caption && <p className="next-grade">{caption}</p>}
      {finerShown(form, info.test) && (
        <div className="phase-finer">
          {finer.map((f) => (
            <TestBox key={f.field} hideHow t={f} form={form} scored={undefined} weightKg={weightKg} imperial={imperial} howOpen={false} onHow={noop} onChange={(v) => onChange(f.field, v)} onEdge={noop} onRung={noop} onFeet={noop} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Feet off / Feet on for the campus test (two 44 px chips, like the size chips). */
function FeetChips({ value, onChange }: { value: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="chip-group">
    <span className="chip-group-label muted small" aria-hidden>Feet</span>
    <div className="size-chips" role="radiogroup" aria-label="Feet">
      {([false, true] as const).map((on) => (
        <button key={String(on)} type="button" role="radio" aria-checked={value === on} className={'chip' + (value === on ? ' on' : '')} onClick={() => onChange(on)}>
          {on ? 'Feet on' : 'Feet off'}
        </button>
      ))}
    </div>
    </div>
  )
}

/** A row of 44 px size chips (edge 35 / 30 / 25 / 20 mm, rung 20 / 30 mm). */
function SizeChips({ label, sizes, value, onChange }: { label: string; sizes: number[]; value: number; onChange: (n: number) => void }) {
  return (
    <div className="chip-group">
      <span className="chip-group-label muted small" aria-hidden>{label}</span>
      <div className="size-chips" role="radiogroup" aria-label={label}>
      {sizes.map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} className={'chip' + (value === n ? ' on' : '')} onClick={() => onChange(n)}>
          {n} mm
        </button>
      ))}
      </div>
    </div>
  )
}

/**
 * Added weight: ONE full-width 44 px box with the unit inside. A minus means assistance: the user types it ("-20"). It is a
 * type="number" box with no inputmode, so iOS shows the numbers-and-punctuation keyboard (the numeric and decimal pads have no
 * minus key). A lone "-" while typing is not a value yet: nothing is saved or clamped until it is a number (blur clamps).
 */
function AddedWeight({ id, value, unit, pct, noWeight, onChange }: { id: string; value: string; unit: string; pct: string | null; noWeight: boolean; onChange: (v: string) => void }) {
  return (
    <div className="added-weight">
      <span className="unit-input added-input">
        <input
          id={id}
          type="number"
          step="any"
          className="profile-input"
          placeholder="Added weight"
          value={value}
          onChange={(e) => {
            if (e.target.validity.badInput) return // "-" or "1e": half typed, keep it in the box
            onChange(e.target.value)
          }}
        />
        <span className="unit">{unit}</span>
      </span>
      {pct && <span className="strength-pct">{pct}</span>}
      {noWeight && <span className="muted small">Add your weight to see your goal and % of body weight.</span>}
    </div>
  )
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className={'field-stack' + (error ? ' has-error' : '')}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {hint && !error && (
        <span className="muted small field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {children(id)}
      {error && <span className="err small">{error}</span>}
    </div>
  )
}

function Num({
  label,
  hint,
  unit,
  value,
  error,
  onChange,
  whole,
  signed,
}: {
  label: string
  hint?: string
  unit?: string
  value: string
  error?: string
  onChange: (v: string) => void
  whole?: boolean
  signed?: boolean
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => (
        <span className="unit-input">
          <input
            id={id}
            type="text"
            className="profile-input"
            inputMode={whole ? 'numeric' : signed ? 'text' : 'decimal'}
            value={value}
            aria-invalid={error ? true : undefined}
            aria-describedby={hint && !error ? `${id}-hint` : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          {unit && <span className="unit">{unit}</span>}
        </span>
      )}
    </Field>
  )
}

function Pick({ label, hint, value, options, onChange }: { label: string; hint?: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  const shown = options.find(([v]) => v === value)?.[1] ?? ''
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <span className={'select-wrap' + (value ? '' : ' is-empty')}>
          <span className="select-text">{shown}</span>
          <select id={id} value={value} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)}>
            {options.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </span>
      )}
    </Field>
  )
}

/**
 * A slider with its value shown on the right. Not set yet: "Not set" and a quiet thumb in the middle; the first move sets
 * it. Keyboard: arrows, Home, End (native). `aria-valuetext` is the shown value.
 */
/** "Days you can train": seven toggle chips, Mon–Sun. Tap to turn a day on or off; none on = not set. */
function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (d: number) => void }) {
  const id = useId()
  return (
    <div className="field-stack" role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>
        Days you can train
      </span>
      <div className="day-chips">
        {WEEKDAYS.map((label, d) => (
          <button key={label} type="button" className={'day-chip' + (value.includes(d) ? ' on' : '')} aria-pressed={value.includes(d)} aria-label={WEEKDAY_NAMES[d]} onClick={() => onChange(d)}>
            {label}
          </button>
        ))}
      </div>
      <span className="muted small">We'll plan up to 5 sessions and keep rest days.</span>
    </div>
  )
}

/** "What you can use": toggle chips for the equipment the user has access to. None on = not set. */
function EquipmentPicker({ value, onChange }: { value: string[]; onChange: (id: string) => void }) {
  const id = useId()
  return (
    <div className="field-stack" role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>
        What you can use
      </span>
      <div className="equip-chips">
        {EQUIPMENT.map((e) => (
          <button key={e.id} type="button" className={'chip' + (value.includes(e.id) ? ' on' : '')} aria-pressed={value.includes(e.id)} onClick={() => onChange(e.id)}>
            {e.label}
          </button>
        ))}
      </div>
      <span className="muted small">Leave empty if you can use everything.</span>
    </div>
  )
}

function SliderField({ label, min, max, value, display, minLabel, maxLabel, hint, onChange }: { label: string; min: number; max: number; value: number | null; display: string | null; minLabel: string; maxLabel: string; hint?: string; onChange: (n: number) => void }) {
  const id = useId()
  return (
    <div className="field-stack">
      <div className="slider-head">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <output className={'slider-value' + (display ? '' : ' unset')} htmlFor={id}>
          {display ?? 'Not set'}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className={'slider' + (value === null ? ' unset' : '')}
        min={min}
        max={max}
        step={1}
        value={value ?? Math.round((min + max) / 2)}
        aria-valuetext={display ?? 'Not set'}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        // Not set: a tap on the thumb where it sits fires no change, so a click sets the value it shows.
        onClick={(e) => value === null && onChange(Number(e.currentTarget.value))}
      />
      <div className="slider-ends" aria-hidden>
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
      {hint && (
        <span className="muted small" id={`${id}-hint`}>
          {hint}
        </span>
      )}
    </div>
  )
}

/** The small win under a test: "V8 1RM pull-up strength · Stronger than about 90% of climbers" (+ quiet target). */
export function StrengthBadge({ g, compact }: { g: StrengthGrade; compact?: boolean }) {
  const c = strengthChip(g)
  return (
    <span className={'strength-badge' + (compact ? ' compact' : '') + (/^below/i.test(g.grade) ? ' low' : '')}>
      <span className="strength-badge-title">{c.title}</span>
      {c.percentile && <span className="strength-badge-pct">{c.percentile}</span>}
      {c.target && <span className="strength-badge-target">{c.target}</span>}
    </span>
  )
}
