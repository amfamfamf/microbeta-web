import { Fragment, useEffect, useMemo, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { RecoverySkeleton } from '../components/Skeleton'
import { PageTitle } from '../components/PageTitle'
import { ErrorBox } from '../components/Layout'
import { splitExercise } from '../lib/block'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { Sheet } from '../components/Sheet'
import { LazyClimb } from '../components/sensei/lazy'
import { clearInjuries, createInjury, deleteInjury, extractInjury, getRecoveryPlans, makeRecoveryPlan, patchRecoveryPlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import { DISCLAIMER } from '../lib/plan'
import {
  canGoBack,
  carryPhase,
  phaseMemos,
  daysToNextPhase,
  nextPhaseText,
  tapTarget,
  draftMissing,
  injuryBody,
  MOVEMENTS_MAX,
  RED_FLAG_TEXT,
  sameWords,
  SEVERITIES,
  SEVERITY_LABEL,
  SIDE_LABEL,
  SIDES,
  STATUS_LABEL,
  STATUSES,
  stepLabel,
  healLabel,
  healProgress, healTone,
  steps,
  TEXT_MAX,
  TITLE_MAX,
  viewOf,
  type Draft,
  type Injury,
  type Phase,
  type RecoveryPlanRow,
} from '../lib/recovery'
import { avoidLines, phaseLength, saveAction, visibleInjuries } from '../lib/recovery'
import { sentenceCase } from '../lib/sentence'
import { recoveryDraft } from '../lib/recoveryDraft'
import { pickPhase, pickTab, viewStore } from '../lib/recoveryView'
import { createPlanSync } from '../lib/planSync'
import { requireSupabase } from '../lib/supabase'
import { useScrollFade } from '../lib/useScrollFade'

/** What the page shows instead of the list. Describe, Reading and Confirm live in `recoveryDraft` (they survive a nav switch). */
type Flow =
  | null
  | { step: 'describe'; text: string }
  | { step: 'reading'; text: string }
  | { step: 'confirm'; drafts: Draft[]; redFlag: boolean; unread: boolean; replaces: string[]; saving: boolean }
  | { step: 'writing' }

/** One label for the whole wait (reading, saving, writing the plans): the sensei screen says the same. */
const WRITING = 'Writing your recovery plan…'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')
const errDetail = (e: unknown) => (e as { detail?: string } | null)?.detail

/**
 * Recovery (contract v1.38): tell us about an injury in your own words → confirm the fields → a phased recovery plan
 * per injury (stepper, Daily recovery exercises, checks to move on). Reads `injuries` directly and the plans from `GET /recovery-plans` (v1.94; the raw table as a fallback);
 * every write goes through the API. No analytics events (none exist for this yet, and the text is never sent).
 */
export function Recovery() {
  // The sticky block's slot (see the layout note below) and its measured height (for scroll-padding).
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = stickyRef.current
    if (!slot || !el) return
    const root = document.documentElement
    const set = () => root.style.setProperty('--rec-sticky-h', `${Math.ceil(el.getBoundingClientRect().height)}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--rec-sticky-h')
    }
  }, [slot])
  const { session } = useAuth()
  const token = session!.access_token
  const tokenRef = useRef(token) // the load runs once; a refreshed token must not reload the page
  useEffect(() => {
    tokenRef.current = token
  }, [token])
  // Every injury row (healed ones too, they stay in the database) and the ones the page shows (`injuries`: healed hidden).
  const [allInjuries, setInjuries] = useState<Injury[] | null>(null)
  const [plans, setPlans] = useState<Record<string, RecoveryPlanRow>>({})
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const uid = session!.user.id
  // Describe text, the running extract and the Confirm draft are kept outside the page (see recoveryDraft.ts).
  const kept = useSyncExternalStore(recoveryDraft.subscribe, () => recoveryDraft.get(uid))
  const [writing, setWriting] = useState(false)
  /** Which injury tab, and the "Edit injuries" field open or closed (kept per user: tab only). */
  const [tabId, setTabId] = useState<string | null>(() => viewStore.get(uid).tab)
  // "Edit injuries" from the Training plan page arrives as /recovery?edit=1: the field starts open.
  const [params] = useSearchParams()
  const [editOpen, setEditOpen] = useState(() => params.has('edit'))
  const [confirmClear, setConfirmClear] = useState(false)
  /** Clear injuries: no LLM, no loading screen. A toast says it is done (or why not). */
  const [clearToast, setClearToast] = useState<{ text: string; error: boolean } | null>(null)
  useEffect(() => {
    if (!clearToast) return
    const t = setTimeout(() => setClearToast(null), clearToast.error ? 6000 : 3000)
    return () => clearTimeout(t)
  }, [clearToast])
  const [feedback, setFeedback] = useState(false)
  const flowError = kept.error
  /** Per injury: why its plan is missing or stale (shown on its card with a "make" button). */
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [focusId, setFocusId] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Recovery plan · Sendsei'
  }, [])

  useEffect(() => {
    let live = true
    const sb = requireSupabase()
    Promise.all([
      sb.from('injuries').select('*').order('created_at', { ascending: false }),
      // v1.94: the API serves the plans with their added fields (avoid_exercises, days); if it fails, the raw table still shows the plan.
      getRecoveryPlans(tokenRef.current).then(
        (rows) => ({ data: rows as RecoveryPlanRow[] | null, error: null as unknown }),
        () => sb.from('recovery_plans').select('*').then((r) => ({ data: r.data as RecoveryPlanRow[] | null, error: r.error as unknown })),
      ),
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
  // The store finished saving/writing while the page was away (or mounted from before): read the injuries and plans again.
  const prevStep = useRef(kept.flow?.step)
  useEffect(() => {
    const was = prevStep.current
    prevStep.current = kept.flow?.step
    if (!kept.flow && (was === 'writing' || was === 'reading' || (was === 'confirm' && !kept.error))) setNonce((n) => n + 1)
  }, [kept.flow, kept.error])
  const flow = writing || kept.flow?.step === 'confirm'
  useEffect(() => {
    if (!focusId || flow) return
    const el = document.getElementById(`injury-${focusId}`)
    el?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    el?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }, [focusId, flow])

  const injuries = useMemo(() => (allInjuries ? visibleInjuries(allInjuries) : null), [allInjuries])
  const pillsRef = useScrollFade<HTMLDivElement>(`${injuries ? 'ready' : 'loading'}:${tabId ?? ''}`)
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
  if (!injuries) return <RecoverySkeleton />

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

  /**
   * What the store needs to save injuries and write their plans (it runs on even if the user leaves the page).
   * `replaces` = the old injuries this save removes: each one's phase is remembered, and a new injury for the same body
   * part and side is put back at that phase once its plan is written (the server starts every new plan at phase 1).
   */
  const makeIo = (replaces: string[]) => {
    let memos = phaseMemos((injuries ?? []).filter((i) => replaces.includes(i.id)), plans)
    return {
      save: async (d: Draft) => {
        const injury = await createInjury(token, injuryBody(d))
        setInjuries((list) => [injury, ...(list ?? [])])
        return injury
      },
      // The new injuries are saved: the old ones and their plans go (a resave replaces them).
      replace: async (ids: string[]) => {
        if (ids.length === 0) return
        await Promise.allSettled(ids.map((id) => deleteInjury(token, id)))
        setInjuries((list) => (list ?? []).filter((i) => !ids.includes(i.id)))
        setPlans((m) => Object.fromEntries(Object.entries(m).filter(([id]) => !ids.includes(id))))
      },
      // One LLM call each (about 10 s): run them together, not one after another.
      plan: async (list: Injury[]) => {
        await Promise.allSettled(
          list.map(async (injury) => {
            try {
              let row = await makeRecoveryPlan(token, injury.id)
              setPlan(row)
              setNote(injury.id, null)
              const carry = row.red_flag ? null : carryPhase(memos, injury, row.plan.phases.length)
              if (carry) {
                memos = carry.rest
                if (carry.phase > 0) {
                  // A failed restore is not an error: the plan stays at phase 1, as before.
                  row = await patchRecoveryPlan(token, row.id, { phase_index: carry.phase }).catch(() => row)
                  setPlan(row)
                }
              }
            } catch (e) {
              setNote(injury.id, `The plan was not made: ${errMsg(e)}`)
            }
          }),
        )
        setFocusId(list[0].id)
      },
    }
  }
  const io = makeIo((injuries ?? []).map((i) => i.id))

  // The extract keeps running if the user leaves; its result lands in the store and shows on return. When every injury
  // is clear and there is no red flag, they are saved and their plans written without the Confirm screen.
  const onContinue = (text: string) => {
    setEditOpen(false)
    void recoveryDraft.startExtract(uid, text, { ...io, extract: (t) => extractInjury(token, t), replaces: (injuries ?? []).map((i) => i.id) })
  }

  /**
   * Clear injuries (the confirm sheet's button, or an empty save): remove every injury and plan, no extract and no LLM call.
   * The page shows the empty state at once; a failure puts the injuries back and says so. The server rebuilds the training plan.
   */
  const clearAll = () => {
    setConfirmClear(false)
    setEditOpen(false)
    recoveryDraft.clear(uid)
    const before = allInjuries ?? []
    const beforePlans = plans
    setInjuries([])
    setPlans({})
    setTabId(null)
    clearInjuries(token, before.map((i) => i.id)).then(
      () => setClearToast({ text: 'Injuries cleared', error: false }),
      (e) => {
        setInjuries(before)
        setPlans(beforePlans)
        setClearToast({ text: `Injuries not cleared: ${errMsg(e)}`, error: true })
      },
    )
  }

  const empty = injuries.length === 0
  // The text box shows what the user typed, else what they last wrote (the newest injury's words; one save shares them).
  const latest = injuries[0]?.text ?? ''
  const typing = kept.flow?.step === 'describe' || kept.flow?.step === 'reading' ? kept.flow : null
  const text = typing?.text ?? latest
  const reading = kept.flow?.step === 'reading'

  // Writing the plans, or reading the words of an edit (the sheet closed at once): one loading screen in place of the plan.
  if (writing || kept.flow?.step === 'writing' || (!empty && reading))
    return (
      <div className="stack recovery-page">
        <div className="rec-writing" role="status" aria-live="polite">
          <LazyClimb className="ss-job" />
          <p className="rec-writing-title">{WRITING}</p>
          <p className="muted small">This takes up to 30 seconds.</p>
        </div>
      </div>
    )

  // Fallback only: a red flag or a missing detail after reading the words.
  if (kept.flow?.step === 'confirm') {
    const replaces = kept.flow.replaces
    return (
      <div className="stack recovery-page">
        <Confirm
          flow={kept.flow}
          busy={kept.flow.saving}
          error={flowError}
          onDrafts={(d) => recoveryDraft.setDrafts(uid, d)}
          onConfirm={() => void recoveryDraft.submit(uid, makeIo(replaces))}
          onRewrite={() => recoveryDraft.rewrite(uid)}
          onCancel={() => recoveryDraft.rewrite(uid)}
        />
      </div>
    )
  }

  const ids = injuries.map((i) => i.id)
  const activeId = pickTab(tabId, ids)
  const active = injuries.find((i) => i.id === activeId) ?? null
  // v1.42: "Edit injuries" is the last pill; the field opens in a bottom sheet (inline only when there are none yet).
  // A failed read leaves the sheet shut: the error and a retry show on the page (the words are kept).
  const retryable = !empty && !editOpen && kept.flow?.step === 'describe' && flowError != null
  const sheetOpen = !empty && (editOpen || (kept.flow?.step === 'describe' && flowError == null))
  const closeSheet = () => {
    setEditOpen(false)
    if (!reading) recoveryDraft.clear(uid) // a running read carries on; its result lands on the page
  }
  const chooseTab = (id: string) => {
    setTabId(id)
    viewStore.setTab(uid, id)
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d || !activeId) return
    e.preventDefault()
    const next = ids[(ids.indexOf(activeId) + d + ids.length) % ids.length]
    chooseTab(next)
    document.getElementById(`rec-tab-${next}`)?.focus()
  }

  // v1.72 layout: the injury pills, the phase cards and the phase buttons are ONE sticky glass block on the normal page scroll (no inner
  // scroller). Only the exercises and checks scroll under it; the block lets go at the end of the panel.
  const frozenOn = !empty && active != null && !retryable
  const pillsNode = (

        <div className="pill-tabs rec-pills scroll-fade" ref={pillsRef}>
          <div role="tablist" aria-label="Injuries">
            {injuries.map((i) => (
              <button
                key={i.id}
                id={`rec-tab-${i.id}`}
                type="button"
                role="tab"
                className="chip"
                aria-selected={i.id === activeId}
                aria-label={healLabel(i, plans[i.id])}
                aria-controls="rec-panel"
                tabIndex={i.id === activeId ? 0 : -1}
                data-active={i.id === activeId ? 'true' : undefined}
                onClick={() => chooseTab(i.id)}
                onKeyDown={onTabKey}
              >
                <HealBar injury={i} plan={plans[i.id]} />
              </button>
            ))}
          </div>
          {/* Last in the row, like an injury: opens the editor sheet. */}
          <button type="button" className="chip rec-edit-pill" aria-haspopup="dialog" onClick={() => setEditOpen(true)}>
            Edit injuries
          </button>
        </div>
  )

  return (
    <div className="stack recovery-page">
      <PageTitle title="Recovery plan" />
      {empty && (
        <Describe has={false} text={text} unchanged={false} busy={reading} error={flowError} onText={(t) => recoveryDraft.setText(uid, t)} onContinue={onContinue} />
      )}
      {!empty && !frozenOn && pillsNode}
      {sheetOpen && (
        // Keyed by the flow step: a reading error (back to "describe") opens the sheet again even after Escape.
        <Sheet key={kept.flow?.step ?? 'edit'} title="Describe your injuries" className="rec-edit-sheet" noClose onClose={closeSheet}>
          <Describe
            has
            text={text}
            unchanged={sameWords(text, latest)}
            busy={reading}
            error={flowError}
            onText={(t) => recoveryDraft.setText(uid, t)}
            onContinue={onContinue}
            onClear={() => setConfirmClear(true)}
            onClose={closeSheet}
          />
        </Sheet>
      )}
      {confirmClear && (
        <Sheet title="Clear all injuries?" className="rec-clear-sheet" noClose onClose={() => setConfirmClear(false)}>
          <div className="stack">
            <p className="muted">Your recovery plan goes away and your training plan goes back to the standard plan.</p>
            <div className="rec-actions">
              <button type="button" className="btn ghost" autoFocus onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
              <button type="button" className="btn destructive" onClick={clearAll}>
                <TrashIcon /> Clear injuries
              </button>
            </div>
          </div>
        </Sheet>
      )}
      {clearToast && (
        <div className={'toast glass' + (clearToast.error ? ' error' : '')} role={clearToast.error ? 'alert' : 'status'}>
          <p>{clearToast.text}</p>
        </div>
      )}
      {retryable && (
        <div className="card rec-retry" role="alert">
          <p className="rec-retry-title">Your plan was not updated</p>
          <p className="muted small">{flowError}</p>
          <div className="rec-actions">
            <button type="button" className="btn" onClick={() => (saveAction(text, !empty) === 'clear' ? clearAll() : onContinue(text))}>
              Try again
            </button>
            <button type="button" className="btn ghost" onClick={() => setEditOpen(true)}>
              Edit my words
            </button>
            <button type="button" className="btn ghost" onClick={() => recoveryDraft.clear(uid)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      {active && !retryable && (
        <div className="rec-main">
          <div className="rec-sticky glass" ref={stickyRef}>
            {pillsNode}
            <div className="rec-frozen" ref={setSlot} />
          </div>
        <div id="rec-panel" role="tabpanel" aria-labelledby={`rec-tab-${active.id}`}>
          <InjuryCard
            slot={slot}
            key={active.id}
            injury={active}
            plan={plans[active.id] ?? null}
            note={notes[active.id] ?? null}
            token={token}
            savedPhase={viewStore.get(uid).phases[active.id]}
            onPhaseView={(n) => viewStore.setPhase(uid, active.id, n)}
            onPlan={setPlan}
            onReload={reload}
            onMakePlan={() => writePlan(active)}
          />
        </div>
        </div>
      )}
      <div className="plan-feedback">
        {!empty && (
          <button type="button" className="btn ghost wide rec-clear-cta" aria-haspopup="dialog" onClick={() => setEditOpen(true)}>
            <PencilIcon /> Edit injuries
          </button>
        )}
        {!empty && (
          <button type="button" className="btn ghost wide rec-clear-cta" aria-haspopup="dialog" onClick={() => setConfirmClear(true)}>
            <TrashIcon /> Clear injuries
          </button>
        )}
        <button type="button" className="btn ghost wide" onClick={() => setFeedback(true)}>
          Give feedback
        </button>
      </div>
      {/* Below the three buttons (2026-12-24). */}
      {!empty && <p className="muted small rec-disclaimer">{Object.values(plans)[0]?.disclaimer || DISCLAIMER}</p>}
      {feedback && <FeatureRequestSheet kind="recovery" onClose={() => setFeedback(false)} />}
    </div>
  )
}

function PencilIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z M14.5 7.5l3 3" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6" />
    </svg>
  )
}

/** The four questions under "Describe your injuries": the question in body text, the help in lighter text. */
const DESCRIBE_QUESTIONS: [string, string][] = [
  ['Where does it hurt?', "Point with one finger and describe where you're pointing"],
  ['When and how did it start?', 'A specific event, or slowly over time? What were you doing?'],
  ['What does the pain feel like, and how bad is it?', 'Sharp, dull, or burning? Rate it 0 to 10.'],
  ['What makes it better or worse?', 'Which movements or positions? Does rest help?'],
]

/** The user's own words: inline before the first injury, then in the "Edit injuries" sheet. Saving writes new plans. */
function Describe({
  has,
  text,
  unchanged,
  busy,
  error,
  onText,
  onContinue,
  onClear,
  onClose,
}: {
  has: boolean
  text: string
  unchanged: boolean
  busy: boolean
  error: string | null
  onText: (text: string) => void
  onContinue: (text: string) => void
  /** Empty field with injuries saved: asks to clear them all. */
  onClear?: () => void
  /** Closes the field (when it was opened by "Edit injuries"). */
  onClose?: () => void
}) {
  const id = useId()
  const clearing = has && !!onClear && text.trim().length === 0
  const ok = clearing || (text.trim().length > 0 && text.trim().length <= TEXT_MAX && !unchanged)
  return (
    <form
      className="stack rec-describe"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok && !busy) (clearing ? onClear : onContinue)(text)
      }}
    >
      <div className={onClose ? 'stack rec-describe-card' : 'card stack rec-describe-card'}>
        {/* In the sheet the sheet's own title says the same, so the label is for screen readers only. */}
        <label className={'rec-describe-label' + (onClose ? ' sr-only' : '')} htmlFor={id}>
          Describe your injuries
        </label>
        <ol id={`${id}-hint`} className="rec-questions">
          {DESCRIBE_QUESTIONS.map(([q, help]) => (
            <li key={q}>
              {q} <span className="rec-q-help">({help})</span>
            </li>
          ))}
        </ol>
        {text.length > TEXT_MAX - 100 && (
          <p className="muted small rec-hint" aria-live="polite">
            {text.length} / {TEXT_MAX}
          </p>
        )}
        <textarea
          id={id}
          className="rec-text"
          rows={6}
          maxLength={TEXT_MAX}
          value={text}
          readOnly={busy}
          autoFocus={has}
          placeholder="Write what you can. A few words are fine."
          aria-describedby={`${id}-hint`}
          onChange={(e) => onText(e.target.value)}
        />
        <div className="rec-actions">
          <button type="submit" className="btn" disabled={!ok || busy}>
            {busy ? WRITING : has ? 'Update my plan' : 'Continue'}
          </button>
          {onClose && (
            <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
          )}
        </div>
        {has && onClear && (
          <button type="button" className="btn ghost wide rec-clear-cta" aria-haspopup="dialog" onClick={onClear} disabled={busy}>
            <TrashIcon /> Clear injuries
          </button>
        )}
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
  onConfirm: (d: Draft[]) => void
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
  const words = ds[0]?.text ?? ''
  return (
    <form
      className="stack rec-confirm"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (ready && !busy) onConfirm(ds)
      }}
    >
      <h1 ref={head} tabIndex={-1}>
        Is this right?
      </h1>
      {flow.redFlag && <RedFlag />}
      {flow.unread && <p className="muted">We could not read the details. Pick them below.</p>}
      <div className="card stack rec-words-card">
        <div className="rec-words">
          <p className="muted small">Your words</p>
          <p className="rec-quote">{words}</p>
          <button type="button" className="link-btn inline" onClick={onRewrite} disabled={busy}>
            Change what I wrote
          </button>
        </div>
      </div>
      {ds.map((d, n) => (
        <DraftCard
          key={n}
          d={d}
          label={many ? `Injury ${n + 1} of ${ds.length}` : null}
          tried={tried}
          onChange={(p) => onDrafts(ds.map((x, i) => (i === n ? { ...x, ...p } : x)))}
          onRemove={many ? () => onDrafts(ds.filter((_, i) => i !== n)) : undefined}
          busy={busy}
        />
      ))}
      <div className="rec-actions">
        <button type="submit" className="btn wide" disabled={busy}>
          {busy ? WRITING : many ? 'Make my recovery plans' : 'Make my recovery plan'}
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
      <div className="field-stack">
        <label className="field-label" htmlFor={titleId}>
          Body part
        </label>
        <input
          id={titleId}
          type="text"
          className="profile-input"
          maxLength={TITLE_MAX}
          placeholder="Left hamstring"
          value={d.title}
          aria-invalid={tried && !d.title.trim() ? true : undefined}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <span className="muted small">In your words. Shown on the plan; each body part gets its own plan.</span>
      </div>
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

/** `draw`: the check draws itself (a phase was just done); `undraw`: it un-draws over the number (going back). */
const CheckIcon = ({ mode }: { mode?: 'draw' | 'undraw' }) => (
  <svg className={'chk' + (mode ? ` ${mode}` : '')} viewBox="0 0 16 16" width="14" height="14" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.5 8.5l3 3 6-7" pathLength="1" />
  </svg>
)

function List({ title, items, exercises }: { title: string; items: string[]; exercises?: boolean }) {
  if (!items?.length) return null
  return (
    <section className={'rec-col' + (exercises ? ' exercises' : '')}>
      <h4>{title}</h4>
      <ul>
        {items.map((t) => {
          // An exercise line is "Name: how to"; split on the first colon. No colon: the whole line as plain text.
          const { name, detail } = exercises ? splitExercise(t) : { name: '', detail: '' }
          return detail ? (
            <li key={t}>
              <span className="rec-ex-name">{name}</span>
              <span className="rec-ex-detail">{detail}</span>
            </li>
          ) : (
            <li key={t}>{sentenceCase(t)}</li>
          )
        })}
      </ul>
    </section>
  )
}

/** One injury: a short heading, then its plan (stepper + the phase shown), or the red-flag card, or a "make" button. */
function InjuryCard({
  slot,
  injury,
  plan,
  note,
  token,
  onPlan,
  onReload,
  onMakePlan,
  savedPhase,
  onPhaseView,
}: {
  /** The sticky block's slot (the page renders it): the phase cards and the phase buttons go there. */
  slot: HTMLElement | null
  injury: Injury
  plan: RecoveryPlanRow | null
  note: string | null
  token: string
  onPlan: (r: RecoveryPlanRow) => void
  onReload: () => void
  onMakePlan: () => void
  /** The phase the user was viewing last time (the stepper's selection), and a callback to remember it. */
  savedPhase?: number
  onPhaseView: (index: number | null) => void
}) {
  // The stepper has the phases plus "Done"; a saved phase that no longer exists (a resave) means the current phase.
  const [picked, setPickedState] = useState<number | null>(() => pickPhase(savedPhase, (plan?.plan.phases.length ?? 0) + 1))
  const setPicked = (n: number | null) => {
    setPickedState(n)
    onPhaseView(n)
  }
  // "Mark healed" on the last phase: a confirm in the page, then the plan goes to Done (PATCH /recovery-plans/:id with
  // phase_index = phases), which sets the injury to past (healed) on the server and rebuilds the training plan. Checks are optional.
  const [confirmHeal, setConfirmHeal] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const headId = useId()

  // Centre the current step in the scroller (phones), without moving the page; fade the edge that has more.
  const phaseIndex = plan?.phase_index
  const stepsRef = useScrollFade<HTMLOListElement>(`${phaseIndex}:${slot ? 1 : 0}`) // the list lives in the sticky slot, which exists a render later

  // A phase move shows at once (stepper, card, progress bar) and is saved in the background, in order (see planSync.ts). Two quick
  // taps queue: the last one wins. A failure puts the page back on the last phase the server confirmed, with an error toast and Retry.
  const [retryTo, setRetryTo] = useState<number | null>(null)
  const syncOpts = {
    send: (body: { checks_done: number[][] } | { phase_index: number }) => patchRecoveryPlan(token, plan!.id, body),
    // The row after the LAST queued move: it may flip the injury between current and past (Done), so re-read the rows too.
    onServer: (row: RecoveryPlanRow) => {
      onPlan(row)
      onReload()
    },
    onFail: (e: unknown, server: RecoveryPlanRow) => {
      onPlan(server) // roll back
      setPicked(null)
      setError(errMsg(e))
      if (errDetail(e) === 'changed_meanwhile') onReload()
    },
  }
  const [sync] = useState(() => createPlanSync<RecoveryPlanRow>(syncOpts))
  useEffect(() => sync.update(syncOpts))
  /** Move to phase `to` now; save in the background. `plan` is the last confirmed row while nothing is in flight (the rollback point). */
  const move = (to: number) => {
    if (!plan || to < 0 || to > plan.plan.phases.length || to === plan.phase_index) return
    setError(null)
    setRetryTo(to) // what Retry repeats if this save fails
    setPicked(null)
    navigator.vibrate?.(8)
    onPlan({ ...plan, phase_index: to })
    void sync.phase(to, plan)
  }
  /** A tap on a phase card: one tap moves there (no confirm). The "Phase N of M" line is a polite live region, so no toast. */
  const jump = (i: number) => {
    if (!plan) return
    const to = tapTarget(plan, i)
    if (to !== null) move(to)
  }

  // Slide direction: which way the shown phase moved since the last render (null until the first change, so no slide on load).
  const viewNow = plan ? viewOf(plan, picked) : null
  const shownNow = plan && viewNow && viewNow.kind !== 'red_flag' ? (viewNow.kind === 'done' ? plan.plan.phases.length : viewNow.index) : null
  const [track, setTrack] = useState<{ shown: number | null; dir: 'next' | 'prev' | null; prev: number | null }>({ shown: shownNow, dir: null, prev: null })
  // The phase content that is leaving stays for the length of the slide (a grid stack, so no height jump); a new move replaces it.
  const [leaveDone, setLeaveDone] = useState(true)
  if (shownNow !== track.shown) {
    setTrack({ shown: shownNow, dir: shownNow !== null && track.shown !== null ? (shownNow > track.shown ? 'next' : 'prev') : null, prev: track.shown })
    setLeaveDone(false)
  }
  useEffect(() => {
    if (leaveDone) return
    const t = window.setTimeout(() => setLeaveDone(true), 280)
    return () => window.clearTimeout(t)
  }, [leaveDone, track.shown])
  // The phase highlight: ONE ring that slides to the current card (spring, with a small squash). `pa` remembers where it came from.
  const [pa, setPa] = useState({ from: phaseIndex ?? 0, to: phaseIndex ?? 0, n: 0 })
  if (phaseIndex !== undefined && phaseIndex !== pa.to) setPa({ from: pa.to, to: phaseIndex, n: pa.n + 1 })
  const [selBox, setSelBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const ol = stepsRef.current
    const el = ol?.querySelector<HTMLElement>('[data-active="true"]')
    if (!ol || !el) return
    setSelBox((b) => (b && b.x === el.offsetLeft && b.y === el.offsetTop && b.w === el.offsetWidth && b.h === el.offsetHeight ? b : { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }))
  }, [phaseIndex, slot, stepsRef])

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
      body = (
        <>
          {view.kind !== 'done' && (
            <p className="sr-only rec-count" role="status" aria-live="polite">{`Phase ${view.index + 1} of ${plan.plan.phases.length}`}</p>
          )}
          {slot &&
            createPortal(
              <>
          <ol className="rec-steps scroll-fade" ref={stepsRef} aria-label="Phases">
            {selBox && (
              <span className="rec-sel" aria-hidden="true" style={{ width: selBox.w, height: selBox.h, transform: `translate(${selBox.x}px, ${selBox.y}px)` }}>
                <span key={pa.n} className={'rec-sel-in' + (pa.n > 0 ? ' moving' : '')} />
              </span>
            )}
            {all.map((s, i) => (
              <Fragment key={i}>
              {i > 0 && <li className={'rec-sep' + (i <= plan.phase_index ? ' done' : '')} role="presentation" aria-hidden="true">›</li>}
              <li>
                <button
                  type="button"
                  className={`rec-step ${s.state}` + (i === shown ? ' shown' : '')}
                  aria-current={s.state === 'current' ? 'step' : undefined}
                  data-active={s.state === 'current' ? 'true' : undefined}
                  aria-pressed={i === shown}
                  aria-label={`${stepLabel(plan, i)}, ${s.weeks}${s.state === 'done' ? ', done' : s.state === 'current' ? ', current' : ', upcoming'}`}
                  onClick={() => jump(i)}
                >
                  <span className="rec-step-dot" aria-hidden>
                    {s.state === 'done' ? <CheckIcon mode={pa.n > 0 && pa.to > pa.from && i >= pa.from && i < pa.to ? 'draw' : undefined} /> : i < plan.plan.phases.length ? i + 1 : <CheckIcon />}
                    {pa.n > 0 && pa.to < pa.from && i >= pa.to && i < pa.from && s.state !== 'done' && <CheckIcon key={pa.n} mode="undraw" />}
                  </span>
                  <span className="rec-step-text" aria-hidden>
                    <span className="rec-step-name">{sentenceCase(s.name)}</span>
                    <span className="rec-step-weeks">{s.weeks}</span>
                  </span>
                </button>
              </li>
              </Fragment>
            ))}
          </ol>
          {view.readOnly && (
            <p className="rec-readonly small">
              <span className="muted">You are on {view.kind === 'done' ? 'Done' : `phase ${view.index + 1}`}. This phase is read-only. </span>
              <button type="button" className="link-btn inline" onClick={() => setPicked(null)}>
                Back to current phase
              </button>
            </p>
          )}
                {!view.readOnly && view.kind !== 'done' && <PhaseActions plan={plan} index={view.index} onMove={move} onHeal={() => setConfirmHeal(true)} />}
              </>,
              slot,
            )}
          {view.kind !== 'done' && view.index === plan.phase_index && nextPhaseText(daysToNextPhase(plan)) && <p className="muted small rec-eta">{nextPhaseText(daysToNextPhase(plan))}</p>}
          <div className="rec-stack">
          {!leaveDone && track.prev !== null && track.prev < plan.plan.phases.length && track.dir && (
            <div key={`out${track.prev}`} className={`rec-slide out ${track.dir}`} aria-hidden="true" inert>
              <PhaseView plan={plan} index={track.prev} readOnly />
            </div>
          )}
          <div key={shown} className={'rec-slide in' + (track.dir ? ` ${track.dir}` : '')}>
          {view.kind === 'done' ? (
            <div className="rec-phase">
              <h3>Recovered</h3>
              <p>You finished every phase. Keep the prevention work going so it stays healthy.</p>
              {plan.plan.phases.length > 0 && (
                <List title="Daily recovery exercises" items={plan.plan.phases[plan.plan.phases.length - 1].prevention} exercises />
              )}
            </div>
          ) : (
            <PhaseView plan={plan} index={view.index} readOnly={view.readOnly} />
          )}
          </div>
          </div>
        </>
      )
    }
  }

  return (
    <article className="card rec-card" id={`injury-${injury.id}`} aria-labelledby={headId}>
      <h2 id={headId} className="sr-only" tabIndex={-1}>
        {injury.title}
      </h2>
      {note && (
        <div className="banner warn rec-note">
          <p className="small">{note}</p>
          <button type="button" className="link-btn inline" onClick={onMakePlan}>
            Make a new plan
          </button>
        </div>
      )}
      {body}
      {error && (
        <div className="toast error glass" role="alert">
          <p>{error}</p>
          <div className="toast-actions">
            {retryTo !== null && (
              <button type="button" className="link-btn" onClick={() => move(retryTo)}>
                Retry
              </button>
            )}
            <button type="button" className="link-btn" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmHeal}
        title={`Mark ${injury.title.toLowerCase()} as healed?`}
        confirmLabel="Mark healed"
        confirmClass="btn"
        onConfirm={() => {
          setConfirmHeal(false)
          if (plan) move(plan.plan.phases.length) // Done = healed; shown at once, saved in the background
        }}
        onCancel={() => setConfirmHeal(false)}
      >
        Your plan will add back the exercises it left out.
      </ConfirmDialog>
    </article>
  )
}

/**
 * The phase shown (2026-12-24 order): its length (visible on phones too), "Before moving to next phase", Daily recovery exercises, then "What to avoid" (v1.93 `avoid_exercises`: the training exercises held back in this
 * phase; first 6, then "Show all"; an empty list says nothing is held back; hidden only when the field is missing), Daily recovery exercises, then its checks (editable only on the current phase).
 * The LLM's free-text `avoid` and the `do` list are never shown.
 */
function PhaseView({ plan, index, readOnly }: { plan: RecoveryPlanRow; index: number; readOnly: boolean }) {
  const p = plan.plan.phases[index]
  const length = phaseLength(p.weeks, p)
  return (
    <div className={'rec-phase' + (readOnly ? ' read-only' : '')}>
      {length && <p className="muted small rec-length">This phase usually takes {length}.</p>}
      {p.checks.length > 0 && (
        <div className="rec-cols">
          <List title="Before moving to next phase" items={p.checks} />
        </div>
      )}
      <div className="rec-cols">
        <List title="Daily recovery exercises" items={p.prevention} exercises />
      </div>
      <AvoidList phase={p} key={index} />
    </div>
  )
}

/** "What to avoid": the exercises the training plan holds back in this phase. "Show all" grows the page (no inner scroll). */
function AvoidList({ phase }: { phase: Phase }) {
  const [all, setAll] = useState(false)
  const { lines, hidden } = avoidLines(phase, all)
  const id = useId()
  if (!phase.avoid_exercises) return null // missing (an older payload): hide the block
  if (!lines.length)
    return (
      <div className="rec-cols">
        <section className="rec-col">
          <h4>What to avoid</h4>
          <p className="rec-avoid-none">Nothing is held back from your training in this phase.</p>
        </section>
      </div>
    )
  return (
    <div className="rec-cols">
      <section className="rec-col">
        <h4>What to avoid</h4>
        <ul id={id}>
          {lines.map((t, i) => (
            <li key={i}>{sentenceCase(t)}</li>
          ))}
        </ul>
        {(hidden > 0 || all) && (
          <button type="button" className="link-btn inline rec-avoid-toggle" aria-expanded={all} aria-controls={id} onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${lines.length + hidden}`}
          </button>
        )}
      </section>
    </div>
  )
}

/** Back, and Next phase (Mark healed on the last phase): they live in the sticky block, so they are always in reach. */
function PhaseActions({ plan, index, onMove, onHeal }: { plan: RecoveryPlanRow; index: number; onMove: (to: number) => void; onHeal: () => void }) {
  const last = index === plan.plan.phases.length - 1
  return (
    <div className="rec-actions rec-phase-nav">
      {canGoBack(plan) && (
        <button type="button" className="btn ghost" onClick={() => onMove(plan.phase_index - 1)}>
          Back
        </button>
      )}
      {last ? (
        <button type="button" className="btn" onClick={onHeal}>
          Mark healed
        </button>
      ) : (
        <button type="button" className="btn" onClick={() => onMove(plan.phase_index + 1)}>
          Next phase
        </button>
      )}
    </div>
  )
}

/** A tab's content: the injury's name over a small healing bar (width = how healed, one colour; no number). */
function HealBar({ injury, plan }: { injury: Injury; plan: RecoveryPlanRow | undefined }) {
  const p = healProgress(injury, plan)
  const tone = healTone(injury, plan)
  return (
    <span className="heal-tab">
      <span className="heal-name">
        {injury.title}
        {tone && <span className="sr-only">, {tone.words}</span>}
      </span>
      {p !== null && (
        <span className="heal-track" aria-hidden>
          <span className={'heal-fill' + (tone ? ' tone-' + tone.tone : '')} style={{ width: `${Math.max(4, Math.round(p * 100))}%` }} />
        </span>
      )}
    </span>
  )
}
