import { useEffect } from 'react'
import { PLAN_CARD_ID } from '../lib/feedSlots'
import { trackOnce } from '../lib/track'
import { JoinWaitlistButton } from './WaitlistSheet'

/** Static demo week (not the viewer's data), in the Plan page's day-card style. */
const WEEK: { day: number; title?: string; min?: number }[] = [
  { day: 1, title: 'Feet and climbing', min: 75 },
  { day: 2, title: 'Strength', min: 60 },
  { day: 3 },
  { day: 4, title: 'Feet and climbing', min: 75 },
  { day: 5 },
  { day: 6, title: 'Limit bouldering', min: 60 },
  { day: 7 },
]
const PROOF = ['Built around your goals and grade', 'Works around injuries', 'Planned progression and rest']

/**
 * Homepage demo feed (2026-12-01): one full item after the 4th clip that links the demo cues to a training week.
 * Counted once per page load (`plan_card_view`) when it becomes the current item. One call to action: Join waitlist.
 */
export function PlanCard({ active }: { active: boolean }) {
  useEffect(() => {
    if (active) trackOnce('plan_card_view', PLAN_CARD_ID)
  }, [active])
  return (
    <div className="plan-card">
      <div className="plan-card-head">
        <h2 id="plan-card-h">From your climbs to your week</h2>
        <p className="muted">Feet came up in your cues → 3 sessions with footwork this week.</p>
      </div>
      <ol className="plan-days plan-card-week" aria-label="Example week">
        {WEEK.map((d) => (
          <li key={d.day} className={'card plan-day' + (d.title ? '' : ' rest')}>
            <div className="plan-day-head">
              <span className="plan-day-n">Day {d.day}</span>
              <span className="plan-card-title">{d.title ?? 'Rest'}</span>
              {d.min && <span className="muted small">{d.min} min</span>}
            </div>
          </li>
        ))}
      </ol>
      <ul className="plan-card-proof">
        {PROOF.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <div className="plan-card-foot">
        <JoinWaitlistButton source="homepage" clip={PLAN_CARD_ID} className="wide" />
        <p className="muted small">General training information, not medical advice.</p>
      </div>
    </div>
  )
}
