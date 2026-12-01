import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ErrorBox, Spinner } from '../components/Layout'
import { logEvent } from '../lib/analytics'
import { useAuth } from '../lib/auth'
import {
  AREAS,
  cap,
  emptyForm,
  formFromRow,
  GRADES,
  MAX_INJURIES,
  newInjury,
  NOTE_MAX,
  SEVERITIES,
  SEVERITY_LABEL,
  SIDE_LABEL,
  SIDES,
  STATUSES,
  switchUnits,
  toRow,
  type FieldKey,
  type ProfileForm,
  type ProfileRow,
  type Units,
} from '../lib/profile'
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
 * Climber profile `/profile` (contract v1.29 §1, 2026-12-01): body, climbing, injuries and optional strength tests,
 * in metric or imperial. Every field is optional. Save upserts the user's `profiles` row; Delete removes it (with a
 * confirmation). The training plan reads it.
 */
export function Profile() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [form, setForm] = useState<ProfileForm | null>(null)
  const [exists, setExists] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [status, setStatus] = useState<{ kind: 'idle' | 'saving' | 'saved' | 'error'; text?: string }>({ kind: 'idle' })
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    requireSupabase()
      .from('profiles')
      .select('*')
      .eq('user_id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return
        if (error) setLoadError('We could not load your profile. Check your connection, then tap “Try again”.')
        else {
          setExists(!!data)
          setForm(formFromRow((data as ProfileRow | null) ?? null, startUnits()))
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
  if (!form) return <Spinner label="Loading your profile…" />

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
    const { row, errors: errs } = toRow(form)
    setErrors(errs)
    if (!row) {
      setStatus({ kind: 'error', text: 'Fix the fields marked above, then tap Save again.' })
      return
    }
    setStatus({ kind: 'saving' })
    const { error } = await requireSupabase()
      .from('profiles')
      .upsert({ user_id: uid, ...row }, { onConflict: 'user_id' })
    if (error) {
      setStatus({ kind: 'error', text: 'We could not save your profile. Check your connection, then tap Save again.' })
      return
    }
    setExists(true)
    setStatus({ kind: 'saved' })
    const filled = [row.height_cm, row.weight_kg, row.wingspan_cm, row.max_grade, row.days_per_week].filter((v) => v != null).length
    logEvent('profile_saved', { fields: filled, injuries: row.injuries.length, tests: !!row.strength_tests })
  }

  const remove = async () => {
    setDeleting(true)
    setDeleteError(null)
    const { error } = await requireSupabase().from('profiles').delete().eq('user_id', uid)
    setDeleting(false)
    if (error) {
      setDeleteError('We could not delete your profile. Check your connection, then try again.')
      return
    }
    setConfirm(false)
    setExists(false)
    setErrors({})
    setForm(emptyForm(form.units))
    setStatus({ kind: 'idle' })
  }

  const setInjury = (i: number, patch: Partial<ProfileForm['injuries'][number]>) =>
    edit({ injuries: form.injuries.map((j, k) => (k === i ? { ...j, ...patch } : j)) })

  return (
    <div className="stack profile-page">
      <div>
        <h1>Climber profile</h1>
        <p className="muted">Sendsei uses this to make your training plan. Every field is optional.</p>
      </div>

      <section className="card profile-section" aria-labelledby="pf-body">
        <div className="profile-section-head">
          <h2 id="pf-body">Body</h2>
          <div className="units" role="radiogroup" aria-label="Units">
            {(['metric', 'imperial'] as const).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={form.units === u} className={'chip' + (form.units === u ? ' on' : '')} onClick={() => setUnits(u)}>
                {u === 'metric' ? 'cm, kg' : 'ft, lb'}
              </button>
            ))}
          </div>
        </div>
        <div className="profile-grid">
          <Length label="Height" a={form.height} b={form.heightIn} imperial={imperial} error={errors.height} onA={(v) => edit({ height: v })} onB={(v) => edit({ heightIn: v })} />
          <Num label="Weight" unit={imperial ? 'lb' : 'kg'} value={form.weight} error={errors.weight} onChange={(v) => edit({ weight: v })} />
          <Length
            label="Wingspan"
            hint="Fingertip to fingertip, arms out"
            a={form.wingspan}
            b={form.wingspanIn}
            imperial={imperial}
            error={errors.wingspan}
            onA={(v) => edit({ wingspan: v })}
            onB={(v) => edit({ wingspanIn: v })}
          />
        </div>
      </section>

      <section className="card profile-section" aria-labelledby="pf-climb">
        <h2 id="pf-climb">Climbing</h2>
        <div className="profile-grid">
          <Pick label="Hardest grade sent" value={form.grade} onChange={(v) => edit({ grade: v })} options={[['', 'Not set'], ...GRADES.map((g) => [g, g] as [string, string])]} />
          <Pick
            label="Days a week you train"
            value={form.days}
            onChange={(v) => edit({ days: v })}
            options={[['', 'Not set'], ...[1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), String(d)] as [string, string])]}
          />
        </div>
      </section>

      <section className="card profile-section" aria-labelledby="pf-inj">
        <h2 id="pf-inj">Injuries</h2>
        <p className="muted small">The plan leaves out exercises that load an injured area. It does not treat injuries.</p>
        {form.injuries.length === 0 && <p className="small">No injuries added.</p>}
        <ol className="injury-list">
          {form.injuries.map((j, i) => (
            <li key={i} className="injury">
              <div className="profile-grid">
                <Pick label="Where" value={j.area} onChange={(v) => setInjury(i, { area: v as typeof j.area })} options={AREAS.map((a) => [a, cap(a)] as [string, string])} />
                <Pick label="Side" value={j.side} onChange={(v) => setInjury(i, { side: v as typeof j.side })} options={SIDES.map((s) => [s, SIDE_LABEL[s]] as [string, string])} />
                <Pick label="Now or before" value={j.status} onChange={(v) => setInjury(i, { status: v as typeof j.status })} options={STATUSES.map((s) => [s, s === 'current' ? 'Now' : 'Before (healed)'] as [string, string])} />
                <Pick label="How bad" value={j.severity} onChange={(v) => setInjury(i, { severity: v as typeof j.severity })} options={SEVERITIES.map((s) => [s, SEVERITY_LABEL[s]] as [string, string])} />
              </div>
              <Field label="Note (only you see it)" error={errors[`note${i}`]}>
                {(id) => (
                  <input id={id} type="text" className="profile-input" maxLength={NOTE_MAX + 20} value={j.note} onChange={(e) => setInjury(i, { note: e.target.value })} />
                )}
              </Field>
              <button type="button" className="link-btn small" onClick={() => edit({ injuries: form.injuries.filter((_, k) => k !== i) })}>
                Remove this injury
              </button>
            </li>
          ))}
        </ol>
        {form.injuries.length < MAX_INJURIES && (
          <button type="button" className="btn ghost" onClick={() => edit({ injuries: [...form.injuries, newInjury()] })}>
            Add an injury
          </button>
        )}
      </section>

      <details className="card profile-section profile-tests">
        <summary>
          <h2>Strength tests (optional)</h2>
        </summary>
        <p className="muted small">The plan compares these with rough targets for your grade.</p>
        <div className="profile-grid">
          <Num label="Hang, 20 mm, 10 s" hint="Added weight; negative if assisted" unit={imperial ? 'lb' : 'kg'} value={form.hang} error={errors.hang} onChange={(v) => edit({ hang: v })} signed />
          <Num label="Most pull-ups in a row" value={form.pullups} error={errors.pullups} onChange={(v) => edit({ pullups: v })} whole />
          <Num label="Lock-off at 90°" unit="s" value={form.lockoff} error={errors.lockoff} onChange={(v) => edit({ lockoff: v })} />
          <Field label="Tested on" error={errors.testedAt}>
            {(id) => <input id={id} type="date" className="profile-input" value={form.testedAt} max={new Date().toISOString().slice(0, 10)} onChange={(e) => edit({ testedAt: e.target.value })} />}
          </Field>
        </div>
      </details>

      <p className="muted small profile-privacy">
        Only you can see your profile. Sendsei uses it for your training plan and never shows it to anyone. You can
        delete it at any time.
      </p>

      <div className="profile-actions">
        <button type="button" className="btn wide" onClick={save} disabled={status.kind === 'saving'}>
          {status.kind === 'saving' ? 'Saving…' : 'Save profile'}
        </button>
        <p className="small" role="status" aria-live="polite">
          {status.kind === 'saved' && (
            <>
              <span className="ok">Saved.</span> <Link to="/plan">Make or see your training plan</Link>
            </>
          )}
          {status.kind === 'error' && <span className="err">{status.text}</span>}
        </p>
        {exists && (
          <button type="button" className="link-btn small danger" onClick={() => setConfirm(true)}>
            Delete profile
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        title="Delete your profile?"
        confirmLabel="Delete profile"
        busy={deleting}
        error={deleteError}
        onConfirm={remove}
        onCancel={() => setConfirm(false)}
      >
        <p>This removes your body details, grade, injuries and strength tests. Your videos and plans stay.</p>
      </ConfirmDialog>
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

function Pick({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  const shown = options.find(([v]) => v === value)?.[1] ?? ''
  return (
    <Field label={label}>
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
