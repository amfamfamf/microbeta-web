import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorBox, Spinner } from './Layout'
import { logEvent } from '../lib/analytics'
import { createAutosave } from '../lib/autosave'
import { aboutSummary, clampNote, firstEmptySection, clampMaxDays, daysFromPicker, EQUIPMENT, toggleEquipment, formFromRow, gradeFromSlider, gradeToSlider, normalizeForm, pctOfBodyweight, planInputsKey, joinAdded, profileReady, splitAdded, stepAdded, switchUnits, TEST_AREAS, TESTS, toggleTrainDay, toRow, WEEKDAY_NAMES, WEEKDAYS, type ProfileForm, type ProfileRow, type TestArea, type TestDef, type Units } from '../lib/profile'
import type { StrengthScore } from '../lib/api'
import { gradeLabel, strengthChip, type StrengthGrade } from '../lib/plan'
import { goalFor } from '../lib/strengthGoal'
import { EQUIPMENT_ON, TRAIN_DAYS_ON } from '../lib/flags'
import { requireSupabase } from '../lib/supabase'
import { createProfileSave } from '../lib/profileSave'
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
  onRebuild,
  onScore,
}: {
  uid: string
  /** Rebuild the plan (POST /plans) once, when the user leaves the page with a changed plan input. Throws when it fails. */
  onRebuild?: (row: ProfileRow) => Promise<void> | void
  /** v1.55: score the SAVED profile (POST /strength/score). Called after each save lands. Errors are ignored (the last answer stays). */
  onScore?: () => Promise<StrengthScore>
}) {
  const [form, setForm] = useState<ProfileForm | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  // The section the user touched last: its header shows the save mark. `note` = a short "set to … max" message (auto-dismissed).
  const [mark, setMark] = useState<'about' | TestArea | null>(null)
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 4000)
    return () => clearTimeout(t)
  }, [note])
  // The last good answer of /strength/score: the hero, limiter, area grades and goal lines draw from it. null = none yet.
  const [score, setScore] = useState<StrengthScore | null>(null)
  // From the Plan page's retest card (`/account?retest=<test key>`): start in Strength with that test's area open.
  const retestKey = useSearchParams()[0].get('retest')
  const [openArea, setOpenArea] = useState<TestArea | null>(() => TESTS.find((t) => t.key === retestKey)?.area ?? null)
  const [openHow, setOpenHow] = useState<string | null>(null)
  // Closed until the row is read: then the first section with an empty field opens (see `firstEmptySection`).
  const [aboutOpen, setAboutOpen] = useState(false)
  const pickedFirst = useRef(false)
  const areaRefs = useRef<Record<string, HTMLDivElement | null>>({})
  // Opening a strength area collapses About you, which moves the page: keep the opened area in view.
  useEffect(() => {
    if (!openArea) return
    const el = areaRefs.current[openArea]
    if (!el) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }))
  }, [openArea])

  // Everything the savers read lives in refs, so the two controllers (made once) never see stale state.
  const formRef = useRef<ProfileForm | null>(null)
  const lastBuilt = useRef<string | null>(null)
  const profileSave = useRef<ReturnType<typeof createProfileSave> | null>(null)
  const rebuildRef = useRef(onRebuild)
  const scoreRef = useRef(onScore)
  // Keep the latest callbacks for the savers (written after each render, never during it).
  useEffect(() => {
    rebuildRef.current = onRebuild
    scoreRef.current = onScore
  })
  const scoreSeq = useRef(0)
  const alive = useRef(true)
  // Latest wins: a slower, older answer never replaces a newer one. A failure (offline, 409 no_profile) keeps what is shown.
  const runScore = useCallback(() => {
    const mine = ++scoreSeq.current
    scoreRef.current?.().then(
      (r) => {
        if (alive.current && mine === scoreSeq.current) setScore(r)
      },
      () => {},
    )
  }, [])
  // The two controllers are made once, after mount (an effect: refs are not touched while rendering). They read everything
  // through refs, so they never see stale state.
  const saver = useRef<ReturnType<typeof createAutosave> | null>(null)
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
        if (stored) runScore()
        // First load only (never re-collapse while the user edits). A retest link opens its own area instead.
        if (!pickedFirst.current) {
          pickedFirst.current = true
          if (!TESTS.some((t) => t.key === retestKey)) {
            const first = firstEmptySection(f, TRAIN_DAYS_ON)
            setAboutOpen(first === 'about')
            setOpenArea(first && first !== 'about' ? first : null)
          }
        }
        setForm(f)
      })
    return () => {
      live = false
    }
  }, [uid, nonce, runScore, retestKey])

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
      leave()
    }
  }, [])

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
  if (!form) return <Spinner label="Loading your climbing profile…" />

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
  const imperial = form.units === 'imperial'
  const ready = !!form.grade || !!form.days
  const estimate = score?.grade_estimate ?? null
  const areaGrade = (area: string) => estimate?.areas.find((x) => x.area === area)?.grade ?? null
  // Under About you: what is missing (the plan needs a grade or days; weight scores the lifts).
  const aboutNote = !ready ? 'Add your grade or days a week to get a training plan.' : !form.weight.trim() ? 'Add your weight to score your lifts.' : null
  const row = toRow(form).row
  // Grades come from the backend (`/strength/score`, after each save); the plan is rebuilt only when the user leaves the page.
  const limiter = estimate?.limiter ?? null
  const limiterLabel = TEST_AREAS.find((x) => x.area === limiter?.area)?.label ?? ''

  return (
    <div className="stack profile-page" onBlur={onBlur}>
      <section className="card profile-hero" aria-label="Estimated boulder grade">
        {estimate ? (
          <>
            <span className="grade-est-value">{gradeLabel(estimate.grade)}</span>
            <span className="grade-est-text">
              <strong>Estimated boulder grade</strong>
              {limiter ? (
                <span className="muted small">
                  Limiter: {gradeLabel(limiter.grade)} {limiterLabel.toLowerCase()}.
                  {LIMITER_PLAN[limiter.area] ? ` We'll add ${LIMITER_PLAN[limiter.area]} to your training plan.` : ''}
                </span>
              ) : (
                <span className="muted small">Test another area to find your limiter.</span>
              )}
            </span>
          </>
        ) : (
          <span className="grade-est-text">
            <strong>Estimated boulder grade</strong>
            <span className="muted small">Test an area below to see it.</span>
          </span>
        )}
      </section>

      <section className={'card profile-section about' + (aboutOpen ? ' open' : '')} aria-labelledby="pf-about" onFocusCapture={() => setMark('about')} onPointerDownCapture={() => setMark('about')}>
        <div className="profile-section-head">
          <button type="button" className="area-head about-head" aria-expanded={aboutOpen} aria-controls="about-body" onClick={() => setAboutOpen(!aboutOpen)}>
            <span className="about-title">
              <h2 id="pf-about">About you</h2>
              {!aboutOpen && <span className="muted small about-summary">{aboutSummary(form, TRAIN_DAYS_ON, EQUIPMENT_ON)}</span>}
            </span>
            <SaveMark status={status} show={mark === 'about'} />
            <span className="area-chev" aria-hidden />
          </button>
          {aboutOpen && (
            <div className="units" role="radiogroup" aria-label="Units">
              {(['metric', 'imperial'] as const).map((u) => (
                <button key={u} type="button" role="radio" aria-checked={form.units === u} className={'chip' + (form.units === u ? ' on' : '')} onClick={() => setUnits(u)}>
                  {u === 'metric' ? 'cm, kg' : 'ft, lb'}
                </button>
              ))}
            </div>
          )}
        </div>
        {aboutOpen && (
          <div className="about-body" id="about-body">
            <p className="muted small">
              This helps us personalize your estimated boulder grade and training plan. For example, taller climbers need up to 4% less finger strength for the same grade, and female climbers have their own targets.
            </p>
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
            <Pick label="Sex" value={form.sex} onChange={(v) => edit({ sex: v === 'male' || v === 'female' ? v : '' })} options={[['', 'Not set'], ['male', 'Male'], ['female', 'Female']]} />
            {aboutNote && <p className="muted small">{aboutNote}</p>}
          </div>
        )}
      </section>

      <section className="card profile-section" aria-labelledby="pf-strength" onFocus={() => setAboutOpen(false)}>
        <h2 id="pf-strength">Strength</h2>
        <p className="muted small">These strength benchmarks are based on 50K+ climbers.</p>
        <div className="areas">
          {TEST_AREAS.map(({ area, label }) => {
            const tests = TESTS.filter((t) => t.area === area)
            const open = openArea === area
            const grade = areaGrade(area)
            const entered = tests.some((t) => form.tests[t.field].trim() !== '')
            return (
              <div key={area} ref={(el) => { areaRefs.current[area] = el }} className={'area' + (open ? ' open' : '')} onFocusCapture={() => setMark(area)} onPointerDownCapture={() => setMark(area)}>
                <button type="button" className="area-head" aria-expanded={open} aria-controls={`area-${area}`} onClick={() => {
                    setOpenArea(open ? null : area)
                    if (!open) setAboutOpen(false) // Safari does not focus a button on click, so do not rely on onFocus
                  }}>
                  <span className="area-name">{label}</span>
                  <span className={'area-state' + (grade ? ' rated' : '')}>{grade ? gradeLabel(grade) : entered ? 'Entered' : 'Not tested'}</span>
                  <SaveMark status={status} show={mark === area} />
                  <span className="area-chev" aria-hidden />
                </button>
                {open && (
                  <ul className="strength-list area-body" id={`area-${area}`}>
                    {tests.map((t) => (
                      <li key={t.field} className="strength-row">
                        <TestBox t={t} form={form} scored={score?.strength.find((x) => x.test === t.key)} weightKg={row?.weight_kg ?? null} imperial={imperial} howOpen={openHow === t.field} onHow={() => setOpenHow(openHow === t.field ? null : t.field)} onChange={(v) => setTest(t.field, v)} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <p className="small profile-recovery">
        <Link to="/recovery">Injuries are in Recovery plan →</Link>
      </p>

      {status.kind === 'error' ? (
        <div className="toast error" role="alert">
          <p>Could not save your changes.</p>
          <button type="button" className="link-btn" onClick={retry}>
            Retry
          </button>
        </div>
      ) : note ? (
        <div className="toast" role="status">
          <p>{note}</p>
        </div>
      ) : null}
    </div>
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

/** One test: its label with a "?" that opens the how-to, then the input (stepper for a weighted test, a list for the campus board). */
function TestBox({ t, form, scored, weightKg, imperial, howOpen, onHow, onChange }: { t: TestDef; form: ProfileForm; scored: StrengthGrade | undefined; weightKg: number | null; imperial: boolean; howOpen: boolean; onHow: () => void; onChange: (v: string) => void }) {
  const id = useId()
  const weighted = t.kind === 'load'
  const value = form.tests[t.field]
  const goal = value.trim() !== '' ? goalFor(scored, weightKg, form.units) : null
  const pct = weighted ? pctOfBodyweight(form, t.field) : null
  return (
    <div className="field-stack">
      <div className="test-label">
        <label className="field-label" htmlFor={id}>
          {t.label}
        </label>
        <button type="button" className="how-btn" aria-expanded={howOpen} aria-controls={`${id}-how`} aria-label={`How to test: ${t.label}`} onClick={onHow}>
          ?
        </button>
      </div>
      {howOpen && (
        <p className="muted small" id={`${id}-how`}>
          {t.how}
        </p>
      )}
      {t.options ? (
        <span className={'select-wrap' + (value ? '' : ' is-empty')}>
          <span className="select-text">{t.options.find(([v]) => v === value)?.[1] ?? ''}</span>
          <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
            {t.options.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </span>
      ) : weighted ? (
        <AddedWeight id={id} value={value} unit={imperial ? 'lb' : 'kg'} maxAdd={imperial ? 331 : t.hi} maxAssist={t.assist ? (imperial ? 110 : -t.lo) : 0} allowAssist={!!t.assist} pct={pct} noWeight={!pct && !form.weight.trim()} onChange={onChange} />
      ) : (
        <span className="unit-input strength-count">
          <input id={id} type="text" className="profile-input" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} />
        </span>
      )}
      {goal && (
        <p className="goal">
          <strong>{goal.action}</strong> {goal.result}
        </p>
      )}
    </div>
  )
}

/**
 * Added weight with a − / + stepper (5 per tap), an "Assisted" switch for a minus value (no minus key needed, so the
 * number pad works), and the live added % of body weight.
 */
function AddedWeight({ id, value, unit, maxAdd, maxAssist, allowAssist, pct, noWeight, onChange }: { id: string; value: string; unit: string; maxAdd: number; maxAssist: number; allowAssist: boolean; pct: string | null; noWeight: boolean; onChange: (v: string) => void }) {
  const [prefNeg, setPrefNeg] = useState(() => value.trim().startsWith('-'))
  const { neg, mag } = splitAdded(value, prefNeg)
  const set = (n: boolean, m: string) => {
    setPrefNeg(n)
    onChange(joinAdded(n, m))
  }
  const step = (dir: 1 | -1) => {
    const next = stepAdded(value, dir, 5, maxAdd, maxAssist)
    setPrefNeg(next.startsWith('-'))
    onChange(next)
  }
  return (
    <div className="added-weight">
      <div className="stepper">
        <button type="button" className="step-btn" aria-label="Less weight" onClick={() => step(-1)}>
          −
        </button>
        <span className="unit-input">
          <input
            id={id}
            type="text"
            className="profile-input"
            inputMode="numeric"
            placeholder="Added"
            value={mag}
            onChange={(e) => set(allowAssist && e.target.value.includes('-') ? true : allowAssist ? neg : false, e.target.value.replace(/[^0-9.]/g, ''))}
          />
          <span className="unit">{unit}</span>
        </span>
        <button type="button" className="step-btn" aria-label="More weight" onClick={() => step(1)}>
          +
        </button>
      </div>
      {allowAssist && (
        <button type="button" className={'chip assist' + (neg ? ' on' : '')} aria-pressed={neg} onClick={() => set(!neg, mag)}>
          Assisted
        </button>
      )}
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
