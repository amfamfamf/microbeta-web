import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBox, Spinner } from './Layout'
import { logEvent } from '../lib/analytics'
import { formFromRow, GRADES, pctOfBodyweight, profileUpsert, switchUnits, TEST_AREAS, TESTS, toRow, type FieldKey, type ProfileForm, type ProfileRow, type StrengthTests, type TestDef, type Units } from '../lib/profile'
import { gradeLabel, strengthChip, type GradeEstimate, type StrengthGrade } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'

const UNITS_KEY = 'ss-units'
const unitsKey = (uid: string) => `${UNITS_KEY}:${uid}`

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

/**
 * Climbing profile (2026-12-17): lives inline on the Profile page `/account`, in three cards: Climbing (grade, days),
 * Body type (height, weight, sex; units toggle) and Strength (estimated boulder grade, then the six tests in four
 * areas; a weighted test asks for the added weight and shows the % of body weight live). Save upserts the user's
 * `profiles` row (height included; never injuries or wingspan). `onSaved` runs after a good save (the page rebuilds the
 * plan); an Error it throws shows in the sticky bar. `estimate` = the plan's v1.53 `grade_estimate`.
 */
export function ClimbingProfile({
  uid,
  submitLabel,
  busyLabel = 'Saving…',
  onSaved,
  done,
  strength,
  estimate,
}: {
  uid: string
  submitLabel: string
  busyLabel?: string
  onSaved?: (row: ProfileRow) => Promise<void> | void
  /** Shown in the bar after a good save. */
  done?: ReactNode
  /** v1.39 `plan.strength` of the current plan: a grade badge under each entered test. */
  strength?: StrengthGrade[] | null
  /** v1.53 `plan.grade_estimate`: shown at the top of Strength. null/missing = nothing to estimate yet. */
  estimate?: GradeEstimate | null
}) {
  // A fade above the Save bar while more of the form is below (the sheet or the page scrolls); gone at the bottom.
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    if (!root) return
    const box = root.closest<HTMLElement>('.sheet-panel')
    const target: HTMLElement | Window = box ?? window
    const check = () => {
      if (box) setMore(box.scrollHeight - box.scrollTop - box.clientHeight > 8)
      else {
        const d = document.documentElement
        setMore(d.scrollHeight - window.scrollY - window.innerHeight > 8)
      }
    }
    check()
    target.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    const ro = new ResizeObserver(check)
    ro.observe(root)
    return () => {
      target.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
      ro.disconnect()
    }
  }, [root])

  const [form, setForm] = useState<ProfileForm | null>(null)
  // The tests as last saved: tested_at moves to today only when a value changes.
  const [savedTests, setSavedTests] = useState<StrengthTests | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [status, setStatus] = useState<{ kind: 'idle' | 'saving' | 'saved' | 'error'; text?: string }>({ kind: 'idle' })

  useEffect(() => {
    let live = true
    requireSupabase()
      .from('profiles')
      .select('*')
      .eq('user_id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return
        if (error) setLoadError('We could not load your climbing profile. Check your connection, then tap “Try again”.')
        else {
          setSavedTests((data as ProfileRow | null)?.strength_tests ?? null)
          // Injuries are not edited here (Recovery): the form starts with none and never sends them. Wingspan is not asked.
          // Height is loaded and saved (the plan's strength targets scale with it).
          setForm({ ...formFromRow((data as ProfileRow | null) ?? null, startUnits(uid)), injuries: [], wingspan: '', wingspanIn: '' })
        }
      })
    return () => {
      live = false
    }
  }, [uid, nonce])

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

  const edit = (patch: Partial<ProfileForm>) => {
    setForm({ ...form, ...patch })
    if (status.kind !== 'saving') setStatus({ kind: 'idle' })
  }
  const setUnits = (u: Units) => {
    setForm(switchUnits(form, u))
    try {
      localStorage.setItem(unitsKey(uid), u)
    } catch {
      // Not remembered: fine.
    }
  }
  const imperial = form.units === 'imperial'

  const save = async () => {
    const { row, errors: errs } = toRow(form, undefined, savedTests)
    setErrors(errs)
    if (!row) {
      setStatus({ kind: 'error', text: 'Fix the fields marked above, then try again.' })
      return
    }
    setStatus({ kind: 'saving' })
    const { error } = await requireSupabase()
      .from('profiles')
      .upsert({ user_id: uid, ...profileUpsert(row) }, { onConflict: 'user_id' })
    if (error) {
      setStatus({ kind: 'error', text: 'We could not save your climbing profile. Check your connection, then try again.' })
      return
    }
    setSavedTests(row.strength_tests)
    const filled = [row.weight_kg, row.max_grade, row.days_per_week].filter((v) => v != null).length
    logEvent('profile_saved', { fields: filled, tests: !!row.strength_tests })
    try {
      await onSaved?.(row)
      setStatus({ kind: 'saved' })
    } catch (e) {
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Try again.' })
    }
  }

  const setTest = (field: keyof ProfileForm['tests'], v: string) => edit({ tests: { ...form.tests, [field]: v } })

  const grade = form.grade
  const areaGrade = (area: string) => estimate?.areas.find((x) => x.area === area)?.grade ?? null
  return (
    <div className="stack profile-page" ref={setRoot}>
      <section className="card profile-section" aria-labelledby="pf-climbing">
        <h2 id="pf-climbing">Climbing</h2>
        <Pick label="Hardest grade you can currently send in 1 session" hint="Your current level, not your all-time best" value={grade} onChange={(v) => edit({ grade: v })} options={[['', 'Not set'], ...GRADES.map((g) => [g, g] as [string, string])]} />
        <DaysPicker value={form.days} onChange={(v) => edit({ days: v })} />
      </section>

      <section className="card profile-section" aria-labelledby="pf-body">
        <div className="profile-section-head">
          <h2 id="pf-body">Body type</h2>
          <div className="units" role="radiogroup" aria-label="Units">
            {(['metric', 'imperial'] as const).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={form.units === u} className={'chip' + (form.units === u ? ' on' : '')} onClick={() => setUnits(u)}>
                {u === 'metric' ? 'cm, kg' : 'ft, lb'}
              </button>
            ))}
          </div>
        </div>
        <div className="profile-body-row">
          {imperial ? (
            <Field label="Height" error={errors.height}>
              {(id) => (
                <span className="ft-in">
                  <span className="unit-input">
                    <input id={id} type="text" className="profile-input" inputMode="numeric" aria-label="Height, feet" value={form.height} aria-invalid={errors.height ? true : undefined} onChange={(e) => edit({ height: e.target.value })} />
                    <span className="unit">ft</span>
                  </span>
                  <span className="unit-input">
                    <input type="text" className="profile-input" inputMode="numeric" aria-label="Height, inches" value={form.heightIn} aria-invalid={errors.height ? true : undefined} onChange={(e) => edit({ heightIn: e.target.value })} />
                    <span className="unit">in</span>
                  </span>
                </span>
              )}
            </Field>
          ) : (
            <Num label="Height" unit="cm" value={form.height} error={errors.height} onChange={(v) => edit({ height: v })} whole />
          )}
          <Num label="Weight" unit={imperial ? 'lb' : 'kg'} value={form.weight} error={errors.weight} onChange={(v) => edit({ weight: v })} />
        </div>
        <p className="muted small profile-weight-hint">Height and sex set your strength targets. Weight scores your weighted tests.</p>
        <Pick label="Sex" hint="Sets your strength targets" value={form.sex} onChange={(v) => edit({ sex: v === 'male' || v === 'female' ? v : '' })} options={[['', 'Not set'], ['male', 'Male'], ['female', 'Female']]} />
      </section>

      <section className="card profile-section" aria-labelledby="pf-strength">
        <h2 id="pf-strength">Strength</h2>
        <div className="grade-est" role="group" aria-label="Estimated boulder grade">
          {estimate ? (
            <>
              <span className="grade-est-value">{gradeLabel(estimate.grade)}</span>
              <span className="grade-est-text">
                <strong>Estimated boulder grade</strong>
                <span className="muted small">
                  From {estimate.areas_rated} of {estimate.areas_total} areas. It updates when you save.
                </span>
              </span>
            </>
          ) : (
            <span className="grade-est-text">
              <strong>Estimated boulder grade</strong>
              <span className="muted small">Fill in any test below and save. We estimate your grade from the areas you test.</span>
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
                  <TestRow t={t} form={form} imperial={imperial} error={errors[t.field]} strength={strength} onChange={(v) => setTest(t.field, v)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <p className="small profile-recovery">
        <Link to="/recovery">Injuries are in Recovery plan →</Link>
      </p>

      <div className={'profile-savebar' + (more ? ' has-more' : '')}>
        <p className="small" role="status" aria-live="polite">
          {status.kind === 'saved' && (done ?? <span className="ok">Saved.</span>)}
          {status.kind === 'error' && <span className="err">{status.text}</span>}
        </p>
        <button type="button" className="btn wide" onClick={save} disabled={status.kind === 'saving'}>
          {status.kind === 'saving' ? busyLabel : submitLabel}
        </button>
      </div>
    </div>
  )
}

/** One test row: a number box (unit inside) with the live % of body weight beside it, or a list for the campus board. */
function TestRow({ t, form, imperial, error, strength, onChange }: { t: TestDef; form: ProfileForm; imperial: boolean; error?: string; strength?: StrengthGrade[] | null; onChange: (v: string) => void }) {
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
      error={error}
      onChange={onChange}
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
      {hint && !error && <span className="muted small">{hint}</span>}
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
          <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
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
