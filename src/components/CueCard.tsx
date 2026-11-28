import { useState } from 'react'
import type { Cue, CueFlag, CueRating, FeedbackApi } from '../lib/types'

interface Props {
  cue: Cue
  index: number
  active?: boolean
  feedback?: FeedbackApi
  onShow: () => void
  /** v1.5, clips with several attempts: where this cue happened. Each chip jumps to that moment. */
  seenIn?: { attempt: number; time: number }[]
  onShowAt?: (time: number) => void
}

const NOTE_MAX = 500

function fmtValue(v: unknown): string {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2)
  if (v === null || v === undefined) return '—'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

function fmtTime(t: number) {
  const m = Math.floor(t / 60)
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`
}

function label(key: string) {
  return key.replace(/_/g, ' ')
}

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const ThumbUp = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <path d="M7 10v10H4V10zM7 10l4-7a2 2 0 0 1 3 2l-1 5h5.5a2 2 0 0 1 2 2.4l-1.4 6A2 2 0 0 1 17.2 20H7" />
  </svg>
)
const ThumbDown = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <path d="M17 14V4h3v10zM17 14l-4 7a2 2 0 0 1-3-2l1-5H5.5a2 2 0 0 1-2-2.4l1.4-6A2 2 0 0 1 6.8 4H17" />
  </svg>
)
const PlaySmall = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden focusable="false">
    <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
  </svg>
)

export function CueCard({ cue, index, active, feedback, onShow, seenIn, onShowAt }: Props) {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const current = feedback?.get(index)
  const [note, setNote] = useState<string | null>(null)
  const noteValue = note ?? current?.note ?? ''

  const save = async (patch: { rating?: CueRating | null; flag?: CueFlag | null; note?: string | null }) => {
    if (!feedback) return
    setStatus('saving')
    try {
      await feedback.save(index, patch)
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  const down = current?.rating === 'down'
  const high = cue.confidence >= 0.7

  return (
    <article className={'cue-card' + (active ? ' active' : '')}>
      <h2 className="cue-title">{cue.title}</h2>
      <p className="cue-text">{cue.text}</p>
      <div className="cue-times" role="group" aria-label="Where this happened">
        {seenIn && seenIn.length > 0 ? (
          seenIn.map((o) => (
            <button
              key={`${o.attempt}@${o.time}`}
              type="button"
              className="chip time-chip"
              onClick={() => onShowAt?.(o.time)}
              aria-label={`Show attempt ${o.attempt + 1} at ${fmtTime(o.time)}`}
            >
              <PlaySmall /> Attempt {o.attempt + 1} · {fmtTime(o.time)}
            </button>
          ))
        ) : (
          <button
            type="button"
            className="chip time-chip"
            onClick={onShow}
            aria-label={`Show the moment at ${fmtTime(cue.time)}`}
          >
            <PlaySmall /> {fmtTime(cue.time)}
          </button>
        )}
      </div>

      <details className="disclosure mini">
        <summary>
          <span className="disclosure-title">Details</span>
          <span className="chev" aria-hidden />
        </summary>
        <dl className="details">
          <dt>Category</dt>
          <dd>{cue.category}</dd>
          <dt>Confidence</dt>
          <dd>
            {high ? 'High' : 'Medium'} ({Math.round(cue.confidence * 100)}%)
          </dd>
          <dt>At</dt>
          <dd>{cue.time.toFixed(2)} s (frame {cue.frame})</dd>
          {Object.entries(cue.evidence ?? {}).map(([k, v]) => (
            <div key={k} className="details-row">
              <dt>{label(k)}</dt>
              <dd>{fmtValue(v)}</dd>
            </div>
          ))}
        </dl>
      </details>

      {feedback && (
        <div className="feedback">
          <div className="feedback-row">
            <span className="feedback-q">Helpful?</span>
            <button
              type="button"
              className={'icon-btn' + (current?.rating === 'up' ? ' on' : '')}
              aria-pressed={current?.rating === 'up'}
              aria-label="Helpful"
              title="Helpful"
              onClick={() => save({ rating: current?.rating === 'up' ? null : 'up' })}
            >
              <ThumbUp />
            </button>
            <button
              type="button"
              className={'icon-btn' + (down ? ' on' : '')}
              aria-pressed={down}
              aria-expanded={down}
              aria-label="Not helpful"
              title="Not helpful"
              onClick={() => save({ rating: down ? null : 'down' })}
            >
              <ThumbDown />
            </button>
          </div>
          {down && (
            <div className="feedback-why" role="group" aria-label="What is wrong?">
              <button
                type="button"
                className={'chip' + (current?.flag === 'wrong_cue' ? ' on' : '')}
                aria-pressed={current?.flag === 'wrong_cue'}
                onClick={() => save({ flag: current?.flag === 'wrong_cue' ? null : 'wrong_cue' })}
              >
                The advice is wrong
              </button>
              <button
                type="button"
                className={'chip' + (current?.flag === 'wrong_fall_frame' ? ' on' : '')}
                aria-pressed={current?.flag === 'wrong_fall_frame'}
                onClick={() => save({ flag: current?.flag === 'wrong_fall_frame' ? null : 'wrong_fall_frame' })}
              >
                It picked the wrong fall moment
              </button>
              <label className="feedback-note">
                <span className="sr-only">Note (optional)</span>
                <textarea
                  rows={2}
                  maxLength={NOTE_MAX}
                  placeholder="Anything else? (optional)"
                  value={noteValue}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn small ghost"
                disabled={note == null || note.trim() === (current?.note ?? '')}
                onClick={async () => {
                  await save({ note: note?.trim() || null })
                  setNote(null)
                }}
              >
                Send note
              </button>
            </div>
          )}
          <p className="feedback-status" aria-live="polite">
            {status === 'saving' && 'Saving…'}
            {status === 'saved' && 'Thanks — saved.'}
            {status === 'error' && <span className="err">Could not save. Check your connection, then tap again.</span>}
          </p>
        </div>
      )}
    </article>
  )
}
