import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ErrorBox, Spinner } from '../components/Layout'
import { MoreMenu } from '../components/MoreMenu'
import { LazyClimb } from '../components/sensei/lazy'
import { createInjury, deleteInjury, extractInjury, makeRecoveryPlan, patchInjury, patchRecoveryPlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import { DISCLAIMER } from '../lib/plan'
import {
  AREA_LABEL,
  AREAS,
  canAdvance,
  canGoBack,
  changesPlan,
  draftMissing,
  injuryBody,
  injuryPatch,
  MOVEMENTS_MAX,
  RED_FLAG_TEXT,
  SEVERITIES,
  SEVERITY_LABEL,
  SIDE_LABEL,
  SIDES,
  STATUS_LABEL,
  STATUSES,
  stepLabel,
  steps,
  TEXT_MAX,
  TITLE_MAX,
  ticked,
  toggleCheck,
  viewOf,
  type Draft,
  type Injury,
  type RecoveryPlanRow,
} from '../lib/recovery'
import { recoveryDraft } from '../lib/recoveryDraft'
import { createPlanSync } from '../lib/planSync'
import { requireSupabase } from '../lib/supabase'

/** What the page shows instead of the list. Describe, Reading and Confirm live in `recoveryDraft` (they survive a nav switch). */
type Flow =
  | null
  | { step: 'describe'; text: string }
  | { step: 'reading'; text: string }
  | { step: 'confirm'; drafts: Draft[]; redFlag: boolean; unread: boolean; editing: Injury | null; saving: boolean }
  | { step: 'writing' }

/** One label for the whole wait (reading, saving, writing the plans): the sensei screen says the same. */
const WRITING = 'Writing your recovery plan…'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')
const errDetail = (e: unknown) => (e as { detail?: string } | null)?.detail

/**
 * Recovery (contract v1.38): tell us about an injury in your own words → confirm the fields → a phased recovery plan
 * per injury (stepper, Do / Avoid / Prevention, checks to move on). Reads `injuries` and `recovery_plans` directly;
 * every write goes through the API. No analytics events (none exist for this yet, and the text is never sent).
 */
export function Recovery() {
  const { session } = useAuth()
  const token = session!.access_token
  const [injuries, setInjuries] = useState<Injury[] | null>(null)
  const [plans, setPlans] = useState<Record<string, RecoveryPlanRow>>({})
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const uid = session!.user.id
  // Describe text, the running extract and the Confirm draft are kept outside the page (see recoveryDraft.ts).
  const kept = useSyncExternalStore(recoveryDraft.subscribe, () => recoveryDraft.get(uid))
  const [writing, setWriting] = useState(false)
  const [busy, setBusy] = useState(false)
  const flowError = kept.error
  const setFlowError = (e: string | null) => recoveryDraft.setError(uid, e)
  /** Per injury: why its plan is missing or stale (shown on its card with a "make" button). */
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [focusId, setFocusId] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Recovery · Sendsei'
  }, [])

  useEffect(() => {
    let live = true
    const sb = requireSupabase()
    Promise.all([
      sb.from('injuries').select('*').order('created_at', { ascending: false }),
      sb.from('recovery_plans').select('*'),
    ]).then(([i, p]) => {
      if (!live) return
      if (i.error || p.error) setLoadError('We could not load your injuries. Check your connection, then tap “Try again”.')
      else {
        setInjuries((i.data ?? []) as Injury[])
        setPlans(Object.fromEntries(((p.data ?? []) as RecoveryPlanRow[]).map((r) => [r.injury_id, r])))
      }
    })
    return () => {
      live = false
    }
  }, [nonce])

  // After a plan is written, bring its card into view and put focus on its title.
  // A saved edit of an injury that is gone (deleted elsewhere): drop it.
  const savedEditId = kept.flow?.step === 'confirm' ? kept.flow.editingId : null
  const stale = savedEditId != null && injuries != null && !injuries.some((i) => i.id === savedEditId)
  useEffect(() => {
    if (stale) recoveryDraft.clear(uid)
  }, [stale, uid])
  // The store finished saving/writing while the page was away (or mounted from before): read the injuries and plans again.
  const prevStep = useRef(kept.flow?.step)
  useEffect(() => {
    const was = prevStep.current
    prevStep.current = kept.flow?.step
    if (!kept.flow && (was === 'writing' || was === 'reading' || (was === 'confirm' && !kept.error))) setNonce((n) => n + 1)
  }, [kept.flow, kept.error])
  const flow = writing || (kept.flow != null && !stale)
  useEffect(() => {
    if (!focusId || flow) return
    const el = document.getElementById(`injury-${focusId}`)
    el?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    el?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }, [focusId, flow])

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
  if (!injuries) return <Spinner label="Loading your injuries…" />

  const reload = () => setNonce((n) => n + 1)
  const setPlan = (r: RecoveryPlanRow) => setPlans((m) => ({ ...m, [r.injury_id]: r }))
  const setNote = (id: string, text: string | null) =>
    setNotes((m) => {
      const next = { ...m }
      if (text) next[id] = text
      else delete next[id]
      return next
    })

  /** POST the plan with the sensei on screen; on failure the card keeps a note and a retry button. */
  const writePlan = async (injury: Injury) => {
    setWriting(true)
    try {
      setPlan(await makeRecoveryPlan(token, injury.id))
      setNote(injury.id, null)
    } catch (e) {
      setNote(injury.id, `The plan was not made: ${errMsg(e)}`)
    }
    setWriting(false)
    setFocusId(injury.id)
  }

  /** What the store needs to save injuries and write their plans (it runs on even if the user leaves the page). */
  const io = {
    save: async (d: Draft) => {
      const injury = await createInjury(token, injuryBody(d))
      setInjuries((list) => [injury, ...(list ?? [])])
      return injury
    },
    // One LLM call each (about 10 s): run them together, not one after another.
    plan: async (list: Injury[]) => {
      await Promise.allSettled(
        list.map(async (injury) => {
          try {
            setPlan(await makeRecoveryPlan(token, injury.id))
            setNote(injury.id, null)
          } catch (e) {
            setNote(injury.id, `The plan was not made: ${errMsg(e)}`)
          }
        }),
      )
      setFocusId(list[0].id)
    },
  }

  // The extract keeps running if the user leaves; its result lands in the store and shows on return. When every injury
  // is clear and there is no red flag, they are saved and their plans written without the Confirm screen.
  const onContinue = (text: string) => {
    void recoveryDraft.startExtract(uid, text, { ...io, extract: (t) => extractInjury(token, t) })
  }

  /** Confirm for an existing injury (new injuries go through `recoveryDraft.submit`). */
  const onSaveEdit = async (draft: Draft, editing: Injury) => {
    setBusy(true)
    setFlowError(null)
    try {
      const patch = injuryPatch(editing, draft)
      const saved = Object.keys(patch).length ? await patchInjury(token, editing.id, patch) : editing
      setInjuries((list) => (list ?? []).map((i) => (i.id === saved.id ? saved : i)))
      if (changesPlan(patch) && plans[saved.id]) setNote(saved.id, 'You changed the details. The plan below was made from the old ones.')
      setBusy(false)
      recoveryDraft.clear(uid)
      setFocusId(saved.id)
    } catch (e) {
      setFlowError(errMsg(e))
      setBusy(false)
    }
  }

  const empty = injuries.length === 0
  const keptEditing = kept.flow?.step === 'confirm' && kept.flow.editingId ? (injuries.find((i) => i.id === (kept.flow as { editingId: string }).editingId) ?? null) : null
  const shownFlow: Flow = writing || kept.flow?.step === 'writing'
    ? { step: 'writing' }
    : kept.flow && !stale
      ? kept.flow.step === 'confirm'
        ? { ...kept.flow, editing: keptEditing }
        : kept.flow
      : empty
        ? { step: 'describe', text: '' }
        : null

  return (
    <div className="stack recovery-page">
      {shownFlow?.step === 'writing' ? (
        <div className="rec-writing" role="status" aria-live="polite">
          <LazyClimb className="ss-job" />
          <p className="rec-writing-title">{WRITING}</p>
          <p className="muted small">This takes up to 30 seconds.</p>
        </div>
      ) : shownFlow?.step === 'describe' || shownFlow?.step === 'reading' ? (
        <Describe
          first={empty}
          text={shownFlow.text}
          busy={shownFlow.step === 'reading'}
          error={flowError}
          onText={(t) => recoveryDraft.setText(uid, t)}
          onContinue={onContinue}
          onCancel={empty ? undefined : () => recoveryDraft.clear(uid)}
        />
      ) : shownFlow?.step === 'confirm' ? (
        <Confirm
          key={shownFlow.editing?.id ?? 'new'}
          flow={shownFlow}
          busy={busy || shownFlow.saving}
          error={flowError}
          onDrafts={(d) => recoveryDraft.setDrafts(uid, d)}
          onConfirm={(ds, editing) => (editing ? void onSaveEdit(ds[0], editing) : void recoveryDraft.submit(uid, io))}
          onRewrite={() => recoveryDraft.rewrite(uid)}
          onCancel={() => recoveryDraft.clear(uid)}
        />
      ) : (
        <>
          <div className="rec-head">
            <h1>Recovery</h1>
            <button type="button" className="btn small ghost" onClick={() => recoveryDraft.open(uid)}>
              Add another injury
            </button>
          </div>
          {injuries.map((i) => (
            <InjuryCard
              key={i.id}
              injury={i}
              plan={plans[i.id] ?? null}
              note={notes[i.id] ?? null}
              token={token}
              onPlan={setPlan}
              onReload={reload}
              onMakePlan={() => writePlan(i)}
              onEdit={() => recoveryDraft.edit(uid, i)}
              onDeleted={() => {
                setInjuries((list) => (list ?? []).filter((x) => x.id !== i.id))
                setPlans((m) => {
                  const next = { ...m }
                  delete next[i.id]
                  return next
                })
              }}
            />
          ))}
          <p className="muted small rec-disclaimer">{Object.values(plans)[0]?.disclaimer || DISCLAIMER}</p>
        </>
      )}
    </div>
  )
}

/** Step 1: the user's own words. */
function Describe({
  first,
  text,
  busy,
  error,
  onText,
  onContinue,
  onCancel,
}: {
  first: boolean
  text: string
  busy: boolean
  error: string | null
  onText: (text: string) => void
  onContinue: (text: string) => void
  onCancel?: () => void
}) {
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!first) head.current?.focus()
  }, [first])
  const ok = text.trim().length > 0 && text.trim().length <= TEXT_MAX
  return (
    <form
      className="stack rec-describe"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok && !busy) onContinue(text)
      }}
    >
      <h1 ref={head} tabIndex={-1}>
        Recovery
      </h1>
      {first && <p className="muted">Tell us what hurts. Sendsei writes a recovery plan, phase by phase.</p>}
      <div className="card stack rec-describe-card">
        <label className="rec-describe-label" htmlFor={id}>
          Tell us about your injury
        </label>
        <p id={`${id}-hint`} className="muted small rec-hint">
          Where does it hurt, which moves hurt, and how did it happen?
          {text.length > TEXT_MAX - 100 && ` ${text.length} / ${TEXT_MAX}`}
        </p>
        <textarea
          id={id}
          className="rec-text"
          rows={6}
          maxLength={TEXT_MAX}
          value={text}
          placeholder="e.g. I fell off a boulder and landed on one leg. Both ankles hurt when I land or drop-knee."
          aria-describedby={`${id}-hint`}
          onChange={(e) => onText(e.target.value)}
        />
        <div className="rec-actions">
          <button type="submit" className="btn" disabled={!ok || busy}>
            {busy ? WRITING : 'Continue'}
          </button>
          {onCancel && (
            <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
          )}
        </div>
        <p className="small" role="status" aria-live="polite">
          {error && <span className="err">{error}</span>}
        </p>
      </div>
    </form>
  )
}

/** A single-choice chip row (`allowClear`: tap the chosen chip again to clear it). */
function Chips<T extends string>({
  label,
  options,
  labels,
  value,
  onChange,
  allowClear,
}: {
  label: string
  options: readonly T[]
  labels: Record<T, string>
  value: T | null
  onChange: (v: T | null) => void
  allowClear?: boolean
}) {
  const id = useId()
  return (
    <div className="field-stack">
      <span className="field-label" id={id}>
        {label}
      </span>
      <div className="rec-chips" role="group" aria-labelledby={id}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            className={'chip' + (value === o ? ' on' : '')}
            aria-pressed={value === o}
            onClick={() => onChange(value === o ? (allowClear ? null : o) : o)}
          >
            {labels[o]}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Step 2: check what we understood (or edit a saved injury): one card per injury. */
function Confirm({
  flow,
  busy,
  error,
  onDrafts,
  onConfirm,
  onRewrite,
  onCancel,
}: {
  flow: Extract<Flow, { step: 'confirm' }>
  busy: boolean
  error: string | null
  onDrafts: (d: Draft[]) => void
  onConfirm: (d: Draft[], editing: Injury | null) => void
  onRewrite: () => void
  onCancel: () => void
}) {
  const [tried, setTried] = useState(false)
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus(), [])
  const ds = flow.drafts
  const many = ds.length > 1
  const missing = ds.map((d) => draftMissing(d))
  const ready = missing.every((m) => m.length === 0)
  const editing = flow.editing
  const words = ds[0]?.text ?? ''
  return (
    <form
      className="stack rec-confirm"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (ready && !busy) onConfirm(ds, editing)
      }}
    >
      <h1 ref={head} tabIndex={-1}>
        {editing ? 'Edit injury' : 'Is this right?'}
      </h1>
      {flow.redFlag && <RedFlag />}
      {flow.unread && <p className="muted">We could not read the details. Pick them below.</p>}
      <div className="card stack rec-words-card">
        <div className="rec-words">
          <p className="muted small">Your words</p>
          <p className="rec-quote">{words}</p>
          {!editing && (
            <button type="button" className="link-btn inline" onClick={onRewrite} disabled={busy}>
              Change what I wrote
            </button>
          )}
        </div>
      </div>
      {ds.map((d, n) => (
        <DraftCard
          key={n}
          d={d}
          label={many ? `Injury ${n + 1} of ${ds.length}` : null}
          tried={tried}
          onChange={(p) => onDrafts(ds.map((x, i) => (i === n ? { ...x, ...p } : x)))}
          onRemove={many && !editing ? () => onDrafts(ds.filter((_, i) => i !== n)) : undefined}
          busy={busy}
        />
      ))}
      <div className="rec-actions">
        <button type="submit" className="btn wide" disabled={busy}>
          {busy ? (editing ? 'Saving…' : WRITING) : editing ? 'Save changes' : many ? 'Make my recovery plans' : 'Make my recovery plan'}
        </button>
        <button type="button" className="btn ghost wide" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
      <p className="small" role="status" aria-live="polite">
        {tried &&
          missing.map((m, n) =>
            m.length > 0 ? (
              <span key={n} className="err">
                {many ? `Injury ${n + 1}: p` : 'P'}ick {m.join(', ')}.{' '}
              </span>
            ) : null,
          )}
        {error && <span className="err">{error}</span>}
      </p>
    </form>
  )
}

/** One injury's fields on the Confirm step. */
function DraftCard({
  d,
  label,
  tried,
  onChange,
  onRemove,
  busy,
}: {
  d: Draft
  label: string | null
  tried: boolean
  onChange: (p: Partial<Draft>) => void
  onRemove?: () => void
  busy: boolean
}) {
  const titleId = useId()
  const movesId = useId()
  return (
    <div className="card stack rec-confirm-card" role="group" aria-label={label ?? 'Injury'}>
      {label && (
        <div className="row between rec-card-head">
          <p className="rec-card-label">{label}</p>
          {onRemove && (
            <button type="button" className="link-btn inline" onClick={onRemove} disabled={busy} aria-label={`Remove ${label.toLowerCase()}`}>
              Remove
            </button>
          )}
        </div>
      )}
      <Chips label="Where" options={AREAS} labels={AREA_LABEL} value={d.area} onChange={(area) => onChange({ area })} />
      <Chips label="Side" options={SIDES} labels={SIDE_LABEL} value={d.side} onChange={(side) => onChange({ side })} allowClear />
      <Chips label="How bad" options={SEVERITIES} labels={SEVERITY_LABEL} value={d.severity} onChange={(severity) => onChange({ severity })} />
      <Chips label="Now or before" options={STATUSES} labels={STATUS_LABEL} value={d.status} onChange={(status) => onChange({ status })} />
      <div className="field-stack">
        <label className="field-label" htmlFor={movesId}>
          What hurts
        </label>
        <input
          id={movesId}
          type="text"
          className="profile-input"
          maxLength={MOVEMENTS_MAX}
          placeholder="e.g. Landing from jumps, drop knees"
          value={d.movements}
          onChange={(e) => onChange({ movements: e.target.value })}
        />
      </div>
      <div className="field-stack">
        <label className="field-label" htmlFor={titleId}>
          Name
        </label>
        <input
          id={titleId}
          type="text"
          className="profile-input"
          maxLength={TITLE_MAX}
          value={d.title}
          aria-invalid={tried && !d.title.trim() ? true : undefined}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <span className="muted small">Shown on the plan, e.g. “Left ring finger”.</span>
      </div>
    </div>
  )
}

function RedFlag() {
  return (
    <div className="banner error rec-redflag" role="alert">
      <p>
        <strong>{RED_FLAG_TEXT}</strong>
      </p>
      <p className="small">Some of what you described needs a professional to look at it first.</p>
    </div>
  )
}

const CheckIcon = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
)

function List({ title, items, tone }: { title: string; items: string[]; tone: 'do' | 'avoid' | 'prevention' }) {
  if (!items?.length) return null // new plans have no Do list
  return (
    <section className={`rec-col rec-${tone}`}>
      <h4>{title}</h4>
      <ul>
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  )
}

/** One injury: title, story, then its plan (stepper + the phase shown), or the red-flag card, or a "make" button. */
function InjuryCard({
  injury,
  plan,
  note,
  token,
  onPlan,
  onReload,
  onMakePlan,
  onEdit,
  onDeleted,
}: {
  injury: Injury
  plan: RecoveryPlanRow | null
  note: string | null
  token: string
  onPlan: (r: RecoveryPlanRow) => void
  onReload: () => void
  onMakePlan: () => void
  onEdit: () => void
  onDeleted: () => void
}) {
  const [picked, setPicked] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const stepsRef = useRef<HTMLOListElement>(null)
  const headId = useId()

  // Keep the current step in view in the scroller (phones), without moving the page.
  const phaseIndex = plan?.phase_index
  useEffect(() => {
    const ol = stepsRef.current
    const cur = ol?.querySelector<HTMLElement>('[aria-current="step"]')
    // Half of the step before stays in view, so a done step shows there is more to the left.
    if (ol && cur) ol.scrollLeft = cur.offsetLeft - ol.offsetLeft - 16 - (cur.parentElement?.previousElementSibling ? 72 : 0)
  }, [phaseIndex])

  // Ticks apply at once and are sent in order (see planSync.ts); only a phase move waits, with its buttons disabled.
  const syncOpts = {
    send: (body: { checks_done: number[][] } | { phase_index: number }) => patchRecoveryPlan(token, plan!.id, body),
    onServer: (row: RecoveryPlanRow, kind: 'checks' | 'phase') => {
      onPlan(row)
      // A phase change can flip the injury between current and past (Done): re-read the rows.
      if (kind === 'phase') {
        setPicked(null)
        onReload()
      }
    },
    onFail: (e: unknown, server: RecoveryPlanRow) => {
      onPlan(server)
      setError(errMsg(e))
      if (errDetail(e) === 'changed_meanwhile') onReload()
    },
  }
  const [sync] = useState(() => createPlanSync<RecoveryPlanRow>(syncOpts))
  useEffect(() => sync.update(syncOpts))
  const patch = async (body: { checks_done?: number[][]; phase_index?: number }, optimistic?: RecoveryPlanRow) => {
    if (!plan) return
    setError(null)
    if (body.checks_done) {
      sync.checks(body.checks_done, plan)
      if (optimistic) onPlan(optimistic)
      return
    }
    setBusy(true)
    await sync.phase(body.phase_index as number, plan)
    setBusy(false)
  }

  const items = [
    { label: 'Edit', onSelect: onEdit },
    ...(plan ? [{ label: 'Make a new plan', onSelect: onMakePlan, hint: 'Starts again at phase 1' }] : []),
    { label: 'Delete', onSelect: () => setConfirmDelete(true), danger: true },
  ]

  let body: ReactNode
  if (!plan) {
    body = (
      <div className="rec-noplan">
        <p className="muted">No recovery plan yet.</p>
        <button type="button" className="btn" onClick={onMakePlan}>
          Make my recovery plan
        </button>
      </div>
    )
  } else {
    const view = viewOf(plan, picked)
    if (view.kind === 'red_flag') body = <RedFlag />
    else {
      const all = steps(plan)
      const shown = view.kind === 'done' ? plan.plan.phases.length : view.index
      const current = Math.min(plan.phase_index, plan.plan.phases.length)
      body = (
        <>
          <ol className="rec-steps" ref={stepsRef} aria-label="Phases">
            {all.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={`rec-step ${s.state}` + (i === shown ? ' shown' : '')}
                  aria-current={s.state === 'current' ? 'step' : undefined}
                  aria-pressed={i === shown}
                  aria-label={`${stepLabel(plan, i)}, ${s.weeks}${s.state === 'done' ? ', done' : s.state === 'current' ? ', current' : ''}`}
                  onClick={() => setPicked(i === current ? null : i)}
                >
                  <span className="rec-step-dot" aria-hidden>
                    {s.state === 'done' ? <CheckIcon /> : i < plan.plan.phases.length ? i + 1 : <CheckIcon />}
                  </span>
                  <span className="rec-step-text" aria-hidden>
                    <span className="rec-step-name">{s.name}</span>
                    <span className="rec-step-weeks">{s.weeks}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {view.readOnly && (
            <p className="rec-readonly small">
              <span className="muted">You are on {stepLabel(plan).split(' · ')[0]}. This phase is read-only. </span>
              <button type="button" className="link-btn inline" onClick={() => setPicked(null)}>
                Back to current phase
              </button>
            </p>
          )}
          {view.kind === 'done' ? (
            <div className="rec-phase">
              <h3>Done · Full climbing</h3>
              <p>You finished every phase. Keep the prevention work going so it stays healthy.</p>
              {plan.plan.phases.length > 0 && (
                <List title="Prevention" items={plan.plan.phases[plan.plan.phases.length - 1].prevention} tone="prevention" />
              )}
              {!view.readOnly && canGoBack(plan) && (
                <div className="rec-actions">
                  <button type="button" className="btn ghost" disabled={busy} onClick={() => patch({ phase_index: plan.phase_index - 1 })}>
                    Go back a phase
                  </button>
                </div>
              )}
            </div>
          ) : (
            <PhaseView plan={plan} index={view.index} readOnly={view.readOnly} busy={busy} onPatch={patch} />
          )}
        </>
      )
    }
  }

  return (
    <article className="card rec-card" id={`injury-${injury.id}`} aria-labelledby={headId}>
      <div className="rec-card-head">
        <div className="rec-card-title">
          <h2 id={headId} tabIndex={-1}>
            {plan?.plan.title || injury.title}
          </h2>
          {(plan?.plan.story || injury.story) && <p className="muted small">{plan?.plan.story || injury.story}</p>}
        </div>
        <MoreMenu items={items} label={`More for ${injury.title}`} />
      </div>
      {note && (
        <div className="banner warn rec-note">
          <p className="small">{note}</p>
          <button type="button" className="link-btn inline" onClick={onMakePlan}>
            Make a new plan
          </button>
        </div>
      )}
      {body}
      <p className="small" role="status" aria-live="polite">
        {error && <span className="err">{error}</span>}
      </p>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this injury?"
        confirmLabel="Delete"
        busy={deleting}
        error={deleteError}
        onCancel={() => {
          setConfirmDelete(false)
          setDeleteError(null)
        }}
        onConfirm={async () => {
          setDeleting(true)
          setDeleteError(null)
          try {
            await deleteInjury(token, injury.id)
            setConfirmDelete(false)
            onDeleted()
          } catch (e) {
            setDeleteError(errMsg(e))
          }
          setDeleting(false)
        }}
      >
        <p>“{injury.title}” and its recovery plan are deleted. You cannot undo this.</p>
      </ConfirmDialog>
    </article>
  )
}

/** The phase shown: Do / Avoid / Prevention, then its checks (editable only on the current phase). */
function PhaseView({
  plan,
  index,
  readOnly,
  busy,
  onPatch,
}: {
  plan: RecoveryPlanRow
  index: number
  readOnly: boolean
  busy: boolean
  onPatch: (body: { checks_done?: number[][]; phase_index?: number }, optimistic?: RecoveryPlanRow) => void
}) {
  const p = plan.plan.phases[index]
  const done = new Set(ticked(plan, index))
  const ready = canAdvance(plan)
  const checksId = useId()
  return (
    <div className={'rec-phase' + (readOnly ? ' read-only' : '')}>
      <h3>
        {stepLabel(plan, index)}
        <span className="muted rec-weeks"> · {p.weeks}</span>
      </h3>
      <div className="rec-cols">
        <List title="Do" items={p.do} tone="do" />
        <List title="Avoid" items={p.avoid} tone="avoid" />
        <List title="Prevention" items={p.prevention} tone="prevention" />
      </div>
      <fieldset className="rec-checks" aria-describedby={readOnly ? undefined : checksId}>
        <legend>Checks to move on</legend>
        {p.checks.map((c, k) => (
          <label key={k} className="rec-check">
            <input
              type="checkbox"
              checked={done.has(k)}
              disabled={readOnly || busy}
              onChange={() => {
                const checks_done = toggleCheck(plan, index, k)
                onPatch({ checks_done }, { ...plan, checks_done })
              }}
            />
            <span>{c}</span>
          </label>
        ))}
      </fieldset>
      {!readOnly && (
        <>
          <div className="rec-actions">
            <button type="button" className="btn" disabled={!ready || busy} onClick={() => onPatch({ phase_index: plan.phase_index + 1 })}>
              Move to next phase
            </button>
            {canGoBack(plan) && (
              <button type="button" className="btn ghost" disabled={busy} onClick={() => onPatch({ phase_index: plan.phase_index - 1 })}>
                Go back a phase
              </button>
            )}
          </div>
          <p id={checksId} className="muted small rec-hint">
            {ready ? 'All checks ticked. You can move on.' : 'Tick every check to move on.'}
          </p>
        </>
      )}
    </div>
  )
}
