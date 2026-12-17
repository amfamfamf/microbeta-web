import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBox, Spinner } from './Layout'
import { logEvent } from '../lib/analytics'
import { createAutosave } from '../lib/autosave'
import { formFromRow, GRADES, isSettled, normalizeForm, pctOfBodyweight, planInputsKey, profileReady, profileUpsert, switchUnits, TEST_AREAS, TESTS, toRow, type ProfileForm, type ProfileRow, type StrengthTests, type TestDef, type Units } from '../lib/profile'
import { gradeLabel, strengthChip, type GradeEstimate, type StrengthGrade } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'

const UNITS_KEY = 'ss-units'
const unitsKey = (uid: string) => `${UNITS_KEY}:${uid}`
/** Quiet time after the last change before a save, and before the plan is rebuilt. */
export const SAVE_DELAY_MS = 800
export const REBUILD_DELAY_MS = 2000

/** The user's units: last choice, else imperial for US English, else metric. */
function startUnits(uid: string): Units {
  try {
    const u = localStorage.getItem(unitsKey(uid)) ?? localStorage.getItem(UNITS_KEY)
    if (u === 'metric' || u === 'imperial') return u
  } catch {
    // Storage blocked: fall through.
  }
  return navigator.language === 'en-US' ? 'imperial' : 'metric'
}

/** One short line under each Body type field: why we ask (matches how scoring works). */
const HEIGHT_HINT = 'Taller climbers reach further, so they need a little less finger strength for the same grade.'
const WEIGHT_HINT = 'We score strength as a % of body weight, because your fingers hold all of you on every move.'
const SEX_HINT = 'Women tend to be more flexible and use their legs more, so we compare you with the same sex.'

type Section = 'climbing' | 'body' | 'strength'
type Status = { kind: 'idle' | 'saving' | 'saved' | 'plan' | 'error'; section: Section; note?: string }

/**
 * Climbing profile (2026-12-17): lives inline on the Profile page `/account`, in three cards: Climbing (grade, days),
 * Body type (height, weight, sex; units toggle) and Strength (estimated boulder grade, then the six tests in four
 * areas; a weighted test asks for the added weight and shows the added % of body weight live).
 *
 * AUTOSAVE (no Save button). A change saves `SAVE_DELAY_MS` after the last one; leaving a field (blur) saves at once.
 * Every number is whole: on blur the box shows the rounded (and range-clamped) value (`normalizeForm`). A save is
 * skipped when nothing really changed, never overlaps another, and waits while a typed number is out of range
 * (half-typed). Leaving the page or hiding the tab flushes a pending save. The plan is rebuilt (`onRebuild`, POST /plans)
 * once the inputs have settled for `REBUILD_DELAY_MS`, only when a plan input changed, never twice at once. A quiet
 * status sits in the header of the card last edited: "Saving…", "Saved", or "Could not save" with Retry. Save upserts
 * the `profiles` row (height included; never injuries or wingspan). `estimate` = the plan's v1.53 `grade_estimate`.
 */
export function ClimbingProfile({
  uid,
  onRebuild,
  strength,
  estimate,
}: {
  uid: string
  /** Rebuild the plan (POST /plans) after the inputs settle. Throws when it fails. */
  onRebuild?: (row: ProfileRow) => Promise<void> | void
  /** v1.39 `plan.strength` of the current plan: a grade badge under each entered test. */
  strength?: StrengthGrade[] | null
  /** v1.53 `plan.grade_estimate`: shown at the top of Strength. null/missing = nothing to estimate yet. */
  estimate?: GradeEstimate | null
}) {
  const [form, setForm] = useState<ProfileForm | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [status, setStatus] = useState<Status>({ kind: 'idle', section: 'climbing' })

  // Everything the savers read lives in refs, so the two controllers (made once) never see stale state.
  const formRef = useRef<ProfileForm | null>(null)
  const savedTests = useRef<StrengthTests | null>(null)
  const lastPayload = useRef<string | null>(null)
  const lastBuilt = useRef<string | null>(null)
  const latestRow = useRef<ProfileRow | null>(null)
  const section = useRef<Section>('climbing')
  const rebuildRef = useRef(onRebuild)
  rebuildRef.current = onRebuild
  const saver = useRef<ReturnType<typeof createAutosave> | null>(null)
  const builder = useRef<ReturnType<typeof createAutosave> | null>(null)

  if (!builder.current) {
    builder.current = createAutosave({
      delay: REBUILD_DELAY_MS,
      save: async () => {
        const row = latestRow.current
        if (!row || !profileReady(row)) return
        const key = planInputsKey(row)
        if (key === lastBuilt.current) return // no plan input changed since the last rebuild
        setStatus({ kind: 'plan', section: section.current })
        lastBuilt.current = key // a failed rebuild is not retried by itself: the server also rebuilds within a minute
        try {
          await rebuildRef.current?.(row)
          setStatus({ kind: 'saved', section: section.current, note: 'Plan updated' })
        } catch {
          setStatus({ kind: 'saved', section: section.current, note: 'Your plan updates within a minute' })
        }
      },
    })
  }
  if (!saver.current) {
    saver.current = createAutosave({
      delay: SAVE_DELAY_MS,
      save: async () => {
        const f = formRef.current
        if (!f || !isSettled(f)) return // half-typed: the blur will normalize it, then it saves
        const { row } = toRow(f, undefined, savedTests.current)
        if (!row) return
        const payload = { user_id: uid, ...profileUpsert(row) }
        const key = JSON.stringify(payload)
        if (key === lastPayload.current) return // nothing really changed
        setStatus({ kind: 'saving', section: section.current })
        const { error } = await requireSupabase().from('profiles').upsert(payload, { onConflict: 'user_id' })
        if (error) throw new Error('save failed')
        lastPayload.current = key
        savedTests.current = row.strength_tests
        const planChanged = planInputsKey(row) !== (latestRow.current ? planInputsKey(latestRow.current) : null)
        latestRow.current = row
        if (planChanged) logEvent('profile_saved', { fields: [row.weight_kg, row.max_grade, row.days_per_week].filter((v) => v != null).length, tests: !!row.strength_tests })
        setStatus({ kind: 'saved', section: section.current })
        if (profileReady(row)) builder.current!.touch()
      },
      onError: () => setStatus({ kind: 'error', section: section.current }),
    })
  }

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
        savedTests.current = stored?.strength_tests ?? null
        // Injuries are not edited here (Recovery): the form starts with none and never sends them. Wingspan is not asked.
        const f = { ...formFromRow(stored, startUnits(uid)), injuries: [], wingspan: '', wingspanIn: '' }
        formRef.current = f
        const { row } = toRow(f, undefined, savedTests.current)
        if (row) {
          lastPayload.current = JSON.stringify({ user_id: uid, ...profileUpsert(row) })
          latestRow.current = row
          lastBuilt.current = planInputsKey(row) // the plan on file was built from what is stored
        }
        setForm(f)
      })
    return () => {
      live = false
    }
  }, [uid, nonce])

  // Leaving the page or hiding the tab: save what is waiting. (The save, and the rebuild after it, carry on after unmount.)
  useEffect(() => {
    const flush = () => void saver.current?.flush()
    const hide = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', flush)
      flush()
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
  const edit = (patch: Partial<ProfileForm>, sec: Section) => {
    section.current = sec
    commit({ ...formRef.current!, ...patch })
    setStatus((s) => (s.kind === 'idle' ? s : { kind: 'idle', section: sec }))
    saver.current!.touch()
  }
  /** Leaving a field: show the rounded value, then save now. (touch first: a half-typed value that was skipped earlier has no waiting save, and its rounded value must be saved.) */
  const onBlur = () => {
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
  const setTest = (field: keyof ProfileForm['tests'], v: string) => edit({ tests: { ...formRef.current!.tests, [field]: v } }, 'strength')
  const imperial = form.units === 'imperial'
  const grade = form.grade
  const areaGrade = (area: string) => estimate?.areas.find((x) => x.area === area)?.grade ?? null
  const ready = !!grade || !!form.days
  const stat = (sec: Section) => <SaveStatus status={status} section={sec} onRetry={retry} />

  return (
    <div className="stack profile-page" onBlur={onBlur}>
      <section className="card profile-section" aria-labelledby="pf-climbing">
        <div className="profile-section-head">
          <h2 id="pf-climbing">Climbing</h2>
          {stat('climbing')}
        </div>
        <Pick label="Hardest grade you can currently send in 1 session" hint="Your current level, not your all-time best" value={grade} onChange={(v) => edit({ grade: v }, 'climbing')} options={[['', 'Not set'], ...GRADES.map((g) => [g, g] as [string, string])]} />
        <DaysPicker value={form.days} onChange={(v) => edit({ days: v }, 'climbing')} />
        {!ready && <p className="muted small">Add your grade or days a week to get a training plan.</p>}
      </section>

      <section className="card profile-section" aria-labelledby="pf-body">
        <div className="profile-section-head">
          <h2 id="pf-body">Body type</h2>
          <div className="profile-head-right">
            {stat('body')}
            <div className="units" role="radiogroup" aria-label="Units">
              {(['metric', 'imperial'] as const).map((u) => (
                <button key={u} type="button" role="radio" aria-checked={form.units === u} className={'chip' + (form.units === u ? ' on' : '')} onClick={() => setUnits(u)}>
                  {u === 'metric' ? 'cm, kg' : 'ft, lb'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="profile-body-col">
          {imperial ? (
            <Field label="Height" hint={HEIGHT_HINT}>
              {(id) => (
                <span className="ft-in">
                  <span className="unit-input">
                    <input id={id} type="text" className="profile-input" inputMode="numeric" aria-label="Height, feet" aria-describedby={`${id}-hint`} value={form.height} onChange={(e) => edit({ height: e.target.value }, 'body')} />
                    <span className="unit">ft</span>
                  </span>
                  <span className="unit-input">
                    <input type="text" className="profile-input" inputMode="numeric" aria-label="Height, inches" aria-describedby={`${id}-hint`} value={form.heightIn} onChange={(e) => edit({ heightIn: e.target.value }, 'body')} />
                    <span className="unit">in</span>
                  </span>
                </span>
              )}
            </Field>
          ) : (
            <Num label="Height" hint={HEIGHT_HINT} unit="cm" value={form.height} onChange={(v) => edit({ height: v }, 'body')} whole />
          )}
          <Num label="Weight" hint={WEIGHT_HINT} unit={imperial ? 'lb' : 'kg'} value={form.weight} onChange={(v) => edit({ weight: v }, 'body')} whole />
        </div>
        <Pick label="Sex" hint={SEX_HINT} value={form.sex} onChange={(v) => edit({ sex: v === 'male' || v === 'female' ? v : '' }, 'body')} options={[['', 'Not set'], ['male', 'Male'], ['female', 'Female']]} />
      </section>

      <section className="card profile-section" aria-labelledby="pf-strength">
        <div className="profile-section-head">
          <h2 id="pf-strength">Strength</h2>
          {stat('strength')}
        </div>
        <div className="grade-est" role="group" aria-label="Estimated boulder grade">
          {estimate ? (
            <>
              <span className="grade-est-value">{gradeLabel(estimate.grade)}</span>
              <span className="grade-est-text">
                <strong>Estimated boulder grade</strong>
                <span className="muted small">
                  From {estimate.areas_rated} of {estimate.areas_total} areas. It updates as you edit.
                </span>
              </span>
            </>
          ) : (
            <span className="grade-est-text">
              <strong>Estimated boulder grade</strong>
              <span className="muted small">Fill in any test below. We estimate your grade from the areas you test.</span>
            </span>
          )}
        </div>
        <p className="muted small">Fill in any you have tested. The more areas you test, the better the estimate.</p>
        {TEST_AREAS.map(({ area, label }) => (
          <div key={area} className="strength-area" role="group" aria-label={label}>
            <h3 className="strength-area-head">
              {label}
              {areaGrade(area) && <span className="strength-area-grade">{gradeLabel(areaGrade(area)!)}</span>}
            </h3>
            <ul className="strength-list">
              {TESTS.filter((t) => t.area === area).map((t) => (
                <li key={t.field} className="strength-row">
                  <TestRow t={t} form={form} imperial={imperial} strength={strength} onChange={(v) => setTest(t.field, v)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <p className="small profile-recovery">
        <Link to="/recovery">Injuries are in Recovery plan →</Link>
      </p>
    </div>
  )
}

/** The quiet save status in a card's header (only the card last edited shows it). */
function SaveStatus({ status, section, onRetry }: { status: Status; section: Section; onRetry: () => void }) {
  const mine = status.section === section ? status : null
  return (
    <span className="save-status small" role="status" aria-live="polite">
      {mine?.kind === 'saving' && <span className="muted">Saving…</span>}
      {mine?.kind === 'plan' && <span className="muted">Updating your plan…</span>}
      {mine?.kind === 'saved' && <span className="ok">{mine.note ? `Saved · ${mine.note}` : 'Saved'}</span>}
      {mine?.kind === 'error' && (
        <span className="err">
          Could not save.{' '}
          <button type="button" className="link-btn inline" onClick={onRetry}>
            Retry
          </button>
        </span>
      )}
    </span>
  )
}

/** One test row: a number box (unit inside) with the live added % of body weight beside it, or a list for the campus board. */
function TestRow({ t, form, imperial, strength, onChange }: { t: TestDef; form: ProfileForm; imperial: boolean; strength?: StrengthGrade[] | null; onChange: (v: string) => void }) {
  const weighted = t.kind === 'load'
  const pct = weighted ? pctOfBodyweight(form, t.field) : null
  const value = form.tests[t.field]
  const badge = strength?.find((g) => g.test === t.key) ?? null
  if (t.options)
    return (
      <>
        <Pick label={t.label} hint={t.how} value={value} onChange={onChange} options={t.options} />
        {badge && value.trim() !== '' && <StrengthBadge g={badge} />}
      </>
    )
  return (
    <StrengthField
      label={t.label}
      how={t.how}
      unit={weighted ? (imperial ? 'lb' : 'kg') : undefined}
      value={value}
      onChange={onChange}
      // Assisted (minus) weights need the full keyboard on phones; every other number box gets the number pad.
      inputMode={weighted ? 'text' : 'numeric'}
      after={pct}
      note={weighted && !pct && !form.weight.trim() ? 'Add your weight in Body type to see the % of body weight.' : null}
      badge={badge}
    />
  )
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className={'field-stack' + (error ? ' has-error' : '')}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      {hint && !error && (
        <span className="muted small" id={`${id}-hint`}>
          {hint}
        </span>
      )}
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

/** Days a week: 1–7 tap buttons (a radio group). Tapping the chosen day again clears it. Arrows move the choice. */
function DaysPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const cur = Number(value) || 0
  const onKey = (e: KeyboardEvent, d: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = ((d - 1 + step + 7) % 7) + 1
    onChange(String(next))
    refs.current[next - 1]?.focus()
  }
  return (
    <div className="field-stack">
      <span className="field-label" id={id}>
        Days a week you climb
      </span>
      <div className="days-picker" role="radiogroup" aria-labelledby={id}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <button
            key={d}
            ref={(el) => {
              refs.current[d - 1] = el
            }}
            type="button"
            role="radio"
            aria-checked={cur === d}
            tabIndex={cur ? (cur === d ? 0 : -1) : d === 1 ? 0 : -1}
            className={'day-btn' + (cur === d ? ' on' : '')}
            onClick={() => onChange(cur === d ? '' : String(d))}
            onKeyDown={(e) => onKey(e, d)}
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  )
}

/** One strength test: label, the one-line "how to test", then the box (unit inside) with the % of bodyweight beside it. */
function StrengthField({ label, how, unit, value, error, onChange, inputMode, after, note, badge }: {
  label: string
  how: string
  unit?: string
  value: string
  error?: string
  onChange: (v: string) => void
  inputMode: 'numeric' | 'decimal' | 'text'
  after: string | null
  /** A quiet line under the box (e.g. why there is no %). */
  note?: string | null
  badge: StrengthGrade | null
}) {
  const id = useId()
  return (
    <div className={'field-stack' + (error ? ' has-error' : '')}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <span className="muted small" id={`${id}-how`}>
        {how}
      </span>
      <span className="strength-input">
        <span className="unit-input">
          <input id={id} type="text" className="profile-input" inputMode={inputMode} value={value} aria-describedby={`${id}-how`} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value)} />
          {unit && <span className="unit">{unit}</span>}
        </span>
        {after && <span className="strength-pct">{after}</span>}
      </span>
      {error && <span className="err small">{error}</span>}
      {note && !error && <span className="muted small">{note}</span>}
      {/* Only for the saved value (the plan was built from it); hidden while the box holds something else. */}
      {badge && value.trim() !== '' && !error && <StrengthBadge g={badge} />}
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
