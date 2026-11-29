import type { Cue, FeedbackApi } from '../lib/types'
import { CueThumbs } from './CueThumbs'
import { Sheet } from './Sheet'

/**
 * "Give feedback on AI" (job ⋯ menu): every tip of the video, each with its 👍 / 👎 (`CueThumbs`, the same
 * `cue_feedback` row per tip). The current rating shows and can be changed; 👎 opens "What was wrong?" for that tip.
 * The "Why you fell" card has no row: `cue_feedback.cue_index` only indexes the tips (0–9).
 */
export function AiFeedbackSheet({ cues, feedback, onClose }: { cues: Cue[]; feedback: FeedbackApi; onClose: () => void }) {
  return (
    <Sheet title="Give feedback on AI" className="list-sheet" onClose={onClose}>
      <p className="muted small sheet-lead">Was each tip helpful? Your ratings help us improve the tips.</p>
      <ul className="fb-list">
        {cues.map((c, i) => (
          <li key={i} className="fb-row">
            <div className="fb-text">
              <p className="fb-title">{c.title}</p>
              <p className="fb-line">{c.text}</p>
            </div>
            <CueThumbs index={i} feedback={feedback} />
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
