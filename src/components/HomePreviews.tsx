import type { ReactNode } from 'react'
import { DEMO_RECOVERY, DEMO_STRENGTH, DEMO_WEEKS } from '../lib/homeDemo'
import { BlockChart } from './PlanBlock'

/**
 * Sample screens for the public homepage carousel (fixed demo data, no real person). The plan preview is the real
 * `BlockChart`. The strength and recovery previews reuse the real CSS classes of the Profile and Recovery pages; those
 * pages are tied to sign-in, forms and saving, so they are not rendered here. Each preview is `inert`: it is a picture.
 */

/** A phone-shaped frame that crops its content cleanly (fixed height, fade at the bottom). */
export function PhoneFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="phone-frame" role="img" aria-label={label}>
      <div className="phone-screen" inert aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

export function StrengthPreview() {
  return (
    <PhoneFrame label="Sample strength result: pulling V7, fingers V4 flagged as the limiter, power V5, endurance V6">
      <section className="card profile-hero">
        <span className="grade-est-value">{DEMO_STRENGTH.grade}</span>
        <span className="grade-est-text">
          <strong>Estimated boulder grade</strong>
          <span className="muted small">{DEMO_STRENGTH.limiterText}</span>
        </span>
      </section>
      <div className="card profile-index">
        <h2 className="index-group">Strength</h2>
        {DEMO_STRENGTH.rows.map((r) => (
          <div className="profile-row" key={r.key}>
            <span className="profile-row-text">
              <span className="profile-row-title">{r.title}</span>
              <span className="profile-row-summary rated">{r.grade}</span>
            </span>
            {r.limiter && <span className="missing-tag">Limiter</span>}
            <span className="area-chev row-chev" />
          </div>
        ))}
      </div>
    </PhoneFrame>
  )
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  )
}

export function RecoveryPreview() {
  const r = DEMO_RECOVERY
  const at = r.phases.findIndex((p) => p.state === 'current') + 1
  return (
    <PhoneFrame label="Sample recovery plan for a finger pulley strain, in the Rebuild phase">
      <article className="card rec-card">
        <div className="rec-card-head">
          <div className="rec-card-title">
            <h2>{r.injury}</h2>
          </div>
        </div>
        <p className="muted small rec-count">
          Phase {at} of {r.phases.length}
        </p>
        <ol className="rec-steps" aria-label="Phases">
          {r.phases.map((p) => (
            <li key={p.name}>
              <span className={`rec-step ${p.state}`} aria-current={p.state === 'current' ? 'step' : undefined}>
                <span className="rec-step-dot">{p.state === 'done' && <CheckIcon />}</span>
                <span className="rec-step-text">
                  <span className="rec-step-name">{p.name}</span>
                  <span className="rec-step-weeks">{p.weeks}</span>
                </span>
              </span>
            </li>
          ))}
        </ol>
        <p className="muted small">{r.estimate}</p>
        <div className="rec-phase">
          <div className="rec-cols">
            <section className="rec-col">
              <h4>{r.exercisesTitle}</h4>
              <ul>
                {r.exercises.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </article>
    </PhoneFrame>
  )
}

export function PlanPreview() {
  return (
    <PhoneFrame label="Sample 9-week plan: train, train, train, deload, train, train, train, deload, breakthrough">
      <BlockChart weeks={DEMO_WEEKS} current={9} selected={9} onSelect={() => {}} />
    </PhoneFrame>
  )
}
