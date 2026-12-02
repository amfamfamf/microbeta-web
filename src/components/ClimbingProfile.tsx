import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBox, Spinner } from './Layout'
import { logEvent } from '../lib/analytics'
import { formFromRow, GRADES, pctOfBodyweight, profileUpsert, switchUnits, TESTS, toRow, type FieldKey, type ProfileForm, type ProfileRow, type StrengthTests, type Units } from '../lib/profile'
import { requireSupabase } from '../lib/supabase'

const UNITS_KEY = 'ss-units'

/** The user's units: last choice, else imperial for US English, else metric. */
function startUnits(): Units {
  try {
    const u = localStorage.getItem(UNITS_KEY)
    if (u === 'metric' || u === 'imperial') return u
  } catch {
    // Storage blocked: fall through.
  }
  return navigator.language === 'en-US' ? 'imperial' : 'metric'
}

/**
 * Climbing profile form (2026-12-01; was the Profile page): grade and training days, then the optional strength tests
 * and body, in metric or imperial. Lives on the Training plan page: the zero state is this form ("Make my plan"), and
 * "Edit climbing profile" opens it in a sheet ("Save", then "Update my plan"). Save upserts the user's `profiles` row
 * WITHOUT injuries (they are in Recovery). `onSaved` runs after a good save (e.g. make the plan); an Error it throws
 * shows in the sticky bar.
 */
export function ClimbingProfile({
  uid,
  submitLabel,
  busyLabel = 'Saving…',
  onSaved,
  done,
}: {
  uid: string
  submitLabel: string
  busyLabel?: string
  onSaved?: (row: ProfileRow) => Promise<void> | void
  /** Shown in the bar after a good save (edit mode: "Update my plan"). */
  done?: ReactNode
}) {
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
          // Injuries are not edited here any more (Recovery): the form starts with none and never sends them.
          setForm({ ...formFromRow((data as ProfileRow | null) ?? null, startUnits()), injuries: [] })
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
      localStorage.setItem(UNITS_KEY, u)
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
    const filled = [row.height_cm, row.weight_kg, row.wingspan_cm, row.max_grade, row.days_per_week].filter((v) => v != null).length
    logEvent('profile_saved', { fields: filled, tests: !!row.strength_tests })
    try {
      await onSaved?.(row)
      setStatus({ kind: 'saved' })
    } catch (e) {
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Try again.' })
    }
  }

  const setTest = (field: keyof ProfileForm['tests'], v: string) => edit({ tests: { ...form.tests, [field]: v } })

  return (
    <div className="stack profile-page">
      <section className="card profile-section" aria-labelledby="pf-climb">
        <h2 id="pf-climb">Climbing</h2>
        <Pick label="Hardest grade you can send in 1–2 sessions" hint="Your current level, not your all-time best" value={form.grade} onChange={(v) => edit({ grade: v })} options={[['', 'Not set'], ...GRADES.map((g) => [g, g] as [string, string])]} />
        <DaysPicker value={form.days} onChange={(v) => edit({ days: v })} />
      </section>

      <section className="card profile-section" aria-labelledby="pf-strength">
        <h2 id="pf-strength">
          Strength <span className="muted profile-optional">optional</span>
        </h2>
        <p className="muted small">The plan compares these with rough targets for your grade. Fill in any you have tested.</p>
        <ul className="strength-list">
          {TESTS.map((t) => {
            const pct = t.kind === 'load' ? pctOfBodyweight(form, t.field) : null
            return (
              <li key={t.field} className="strength-row">
                <StrengthField
                  label={t.label}
                  how={t.how}
                  unit={t.kind === 'seconds' ? 's' : t.kind === 'load' ? (imperial ? 'lb' : 'kg') : undefined}
                  value={form.tests[t.field]}
                  error={errors[t.field]}
                  onChange={(v) => setTest(t.field, v)}
                  inputMode={t.kind === 'count' ? 'numeric' : t.kind === 'load' ? 'text' : 'decimal'}
                  after={pct}
                />
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card profile-section" aria-labelledby="pf-body">
        <div className="profile-section-head">
          <h2 id="pf-body">
            Body <span className="muted profile-optional">optional</span>
          </h2>
          <div className="units" role="radiogroup" aria-label="Units">
            {(['metric', 'imperial'] as const).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={form.units === u} className={'chip' + (form.units === u ? ' on' : '')} onClick={() => setUnits(u)}>
                {u === 'metric' ? 'cm, kg' : 'ft, lb'}
              </button>
            ))}
          </div>
        </div>
        <div className="profile-body-row">
          <Length label="Height" a={form.height} b={form.heightIn} imperial={imperial} error={errors.height} onA={(v) => edit({ height: v })} onB={(v) => edit({ heightIn: v })} />
          <Length
            label="Wingspan"
            hint="Fingertip to fingertip"
            a={form.wingspan}
            b={form.wingspanIn}
            imperial={imperial}
            error={errors.wingspan}
            onA={(v) => edit({ wingspan: v })}
            onB={(v) => edit({ wingspanIn: v })}
          />
          <Num label="Weight" unit={imperial ? 'lb' : 'kg'} value={form.weight} error={errors.weight} onChange={(v) => edit({ weight: v })} />
        </div>
        <div className="profile-grid">
          <Pick
            label="Sex"
            hint="Sets your strength targets"
            value={form.sex}
            onChange={(v) => edit({ sex: v === 'male' || v === 'female' ? v : '' })}
            options={[['', 'Not set'], ['male', 'Male'], ['female', 'Female']]}
          />
        </div>
      </section>

      <p className="small profile-recovery">
        <Link to="/recovery">Injuries are in Recovery →</Link>
      </p>

      <div className="profile-savebar">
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

function Length({
  label,
  hint,
  a,
  b,
  imperial,
  error,
  onA,
  onB,
}: {
  label: string
  hint?: string
  a: string
  b: string
  imperial: boolean
  error?: string
  onA: (v: string) => void
  onB: (v: string) => void
}) {
  if (!imperial) return <Num label={label} hint={hint} unit="cm" value={a} error={error} onChange={onA} whole />
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => (
        <span className="ft-in">
          <span className="unit-input">
            <input id={id} type="text" className="profile-input" inputMode="numeric" value={a} aria-invalid={error ? true : undefined} onChange={(e) => onA(e.target.value)} />
            <span className="unit">ft</span>
          </span>
          <span className="unit-input">
            <input type="text" className="profile-input" inputMode="numeric" aria-label={`${label}, inches`} value={b} aria-invalid={error ? true : undefined} onChange={(e) => onB(e.target.value)} />
            <span className="unit">in</span>
          </span>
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
        Days a week you train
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
function StrengthField({ label, how, unit, value, error, onChange, inputMode, after }: {
  label: string
  how: string
  unit?: string
  value: string
  error?: string
  onChange: (v: string) => void
  inputMode: 'numeric' | 'decimal' | 'text'
  after: string | null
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
    </div>
  )
}
