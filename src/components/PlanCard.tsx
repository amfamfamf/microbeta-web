import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { PLAN_CARD_ID } from '../lib/feedSlots'
import { DEMO_CLIMBERS, KIND_LABEL } from '../lib/planDemo'
import { trackOnce } from '../lib/track'
import { StartButton } from './GoogleButton'

/**
 * Homepage demo feed (2026-12-01 redesign): one full item after the 4th clip that shows the plan is PERSONAL. Two
 * example climbers (tabs); for the one picked, "Because → So" rows (one input, the change it caused, as the plan
 * rules would produce: lib/planDemo.ts), then their 7 days small. Counted once per page load (`plan_card_view`) when
 * it becomes the current item; the switch is not counted (no new event names). One call to action: Continue with Google (Join waitlist while the waitlist is on).
 */
export function PlanCard({ active }: { active: boolean }) {
  const [sel, setSel] = useState(0)
  const base = useId()
  useEffect(() => {
    if (active) trackOnce('plan_card_view', PLAN_CARD_ID)
  }, [active])
  const c = DEMO_CLIMBERS[sel]
  const tabId = (i: number) => `${base}-tab-${i}`
  const panelId = `${base}-panel`
  // ←/→ move between the two tabs (automatic activation).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = (sel + (e.key === 'ArrowRight' ? 1 : -1) + DEMO_CLIMBERS.length) % DEMO_CLIMBERS.length
    setSel(next)
    document.getElementById(tabId(next))?.focus()
  }
  return (
    <div className="plan-card">
      <div className="plan-card-head">
        <h2 id="plan-card-h">A plan built from you</h2>
        <p className="muted">Same app, two climbers, two different weeks.</p>
      </div>
      <div className="plan-switch" role="tablist" aria-label="Example climbers" onKeyDown={onKey}>
        {DEMO_CLIMBERS.map((x, i) => (
          <button
            key={x.id}
            id={tabId(i)}
            type="button"
            role="tab"
            aria-selected={i === sel}
            aria-controls={panelId}
            tabIndex={i === sel ? 0 : -1}
            className="plan-tab"
            onClick={() => setSel(i)}
          >
            {x.label}
          </button>
        ))}
      </div>
      {/* key: a new climber re-draws the panel, which fades in (CSS; none with reduced motion). */}
      <div key={c.id} className="plan-panel" id={panelId} role="tabpanel" aria-labelledby={tabId(sel)}>
        <ul className="plan-because">
          {c.rows.map((r) => (
            <li key={r.because}>
              <span className="plan-input">
                <span className="sr-only">Because </span>
                {r.because}
              </span>
              <span className="plan-arrow" aria-hidden>
                →
              </span>
              <span className="plan-change">
                <span className="sr-only">, so </span>
                {r.so}
              </span>
            </li>
          ))}
        </ul>
        <ol className="plan-strip" aria-label={`${c.label.split(' ·')[0]}'s week`}>
          {c.week.map((d) => (
            <li key={d.day} className={`plan-pill ${d.kind}`}>
              <span className="plan-pill-d">D{d.day}</span>
              <span className="plan-pill-k">{KIND_LABEL[d.kind]}</span>
              {d.from && (
                <span className="plan-pill-from">
                  <span className="plan-dot" aria-hidden />
                  {d.from}
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className="plan-card-foot">
        <p className="muted small">
          Your plan uses your grade, training days, strength tests, injuries and your last 30 days of climbs.
        </p>
        <StartButton source="homepage" clip={PLAN_CARD_ID} className="wide" />
        <p className="muted small plan-fine">General training information, not medical advice.</p>
      </div>
    </div>
  )
}
