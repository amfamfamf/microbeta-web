import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type SyntheticEvent } from 'react'
import type { Cue, CueFlag, CueRating, FeedbackApi } from '../lib/types'

interface Props {
  cue: Cue
  index: number
  active?: boolean
  feedback?: FeedbackApi
  /** Seek to this cue's moment, open it and play. */
  onPlay: () => void
}

const NOTE_MAX = 500
/** A pointer that moves more than this between down and up is a swipe, not a tap. */
const TAP_SLOP_PX = 10

function fmtTime(t: number) {
  const m = Math.floor(t / 60)
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`
}

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const ThumbUp = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false" {...line}>
    <path d="M7 10v10H4V10zM7 10l4-7a2 2 0 0 1 3 2l-1 5h5.5a2 2 0 0 1 2 2.4l-1.4 6A2 2 0 0 1 17.2 20H7" />
  </svg>
)
const ThumbDown = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false" {...line}>
    <path d="M17 14V4h3v10zM17 14l-4 7a2 2 0 0 1-3-2l1-5H5.5a2 2 0 0 1-2-2.4l1.4-6A2 2 0 0 1 6.8 4H17" />
  </svg>
)

/** Keep a click or key on an inner control from reaching the card (which would seek and play). */
const stop = (e: SyntheticEvent) => e.stopPropagation()

export function CueCard({ cue, index, active, feedback, onPlay }: Props) {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [why, setWhy] = useState(false)
  const current = feedback?.get(index)
  const down = useRef<{ x: number; y: number } | null>(null)
  const moved = useRef(false)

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

  const onPointerDown = (e: PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY }
    moved.current = false
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = down.current
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP_PX) moved.current = true
  }
  const onClick = () => {
    // A swipe of the carousel ends in a click on the card too; only a real tap plays.
    if (moved.current) {
      moved.current = false
      return
    }
    onPlay()
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onPlay()
    }
  }

  const rating = current?.rating ?? null
  const at = fmtTime(cue.time)

  return (
    <>
      <article
        className={'cue-card' + (active ? ' active' : '')}
        role="button"
        tabIndex={0}
        aria-label={`Play cue: ${cue.title}, at ${at}`}
        aria-current={active || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerCancel={() => (moved.current = true)}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <h2 className="cue-title">{cue.title}</h2>
        <p className="cue-text">{cue.text}</p>
        <div className="cue-foot">
          <span className="cue-time" aria-hidden>
            ▶ {at}
          </span>
          {feedback && (
            <span className="cue-thumbs" onClick={stop} onKeyDown={stop} onPointerDown={stop}>
              <button
                type="button"
                className={'thumb-btn' + (rating === 'up' ? ' on' : '')}
                aria-pressed={rating === 'up'}
                aria-label="Helpful"
                title="Helpful"
                onClick={() => save({ rating: rating === 'up' ? null : 'up' })}
              >
                <ThumbUp />
              </button>
              <button
                type="button"
                className={'thumb-btn' + (rating === 'down' ? ' on' : '')}
                aria-pressed={rating === 'down'}
                aria-haspopup="dialog"
                aria-label="Not helpful"
                title="Not helpful"
                onClick={() => {
                  if (rating === 'down') {
                    void save({ rating: null })
                  } else {
                    void save({ rating: 'down' })
                    setWhy(true)
                  }
                }}
              >
                <ThumbDown />
              </button>
            </span>
          )}
        </div>
        {status === 'error' && (
          <p className="cue-save-err err" role="alert">
            Could not save. Check your connection, then tap again.
          </p>
        )}
        <span className="sr-only" aria-live="polite">
          {status === 'saved' ? 'Feedback saved.' : ''}
        </span>
      </article>
      {feedback && why && (
        <WhySheet
          flag={current?.flag ?? null}
          note={current?.note ?? null}
          status={status}
          onFlag={(f) => save({ flag: current?.flag === f ? null : f })}
          onNote={(n) => save({ note: n })}
          onClose={() => setWhy(false)}
        />
      )}
    </>
  )
}

/** Bottom sheet after thumbs-down: what was wrong (flags) and an optional note. Same `cue_feedback` row. */
function WhySheet({
  flag,
  note,
  status,
  onFlag,
  onNote,
  onClose,
}: {
  flag: CueFlag | null
  note: string | null
  status: 'idle' | 'saving' | 'saved' | 'error'
  onFlag: (f: CueFlag) => void
  onNote: (n: string | null) => Promise<void>
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(note ?? '')

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="why-title"
      onClose={onClose}
      onCancel={onClose}
      // A tap on the backdrop (the dialog itself, outside the panel) closes it.
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) ref.current?.close()
      }}
      onKeyDown={stop}
      onPointerDown={stop}
    >
      <div className="sheet-panel">
        <h2 id="why-title" className="sheet-title">What was wrong?</h2>
        <div className="sheet-chips" role="group" aria-label="What was wrong?">
          <button
            type="button"
            className={'chip' + (flag === 'wrong_cue' ? ' on' : '')}
            aria-pressed={flag === 'wrong_cue'}
            onClick={() => onFlag('wrong_cue')}
          >
            The advice is wrong
          </button>
          <button
            type="button"
            className={'chip' + (flag === 'wrong_fall_frame' ? ' on' : '')}
            aria-pressed={flag === 'wrong_fall_frame'}
            onClick={() => onFlag('wrong_fall_frame')}
          >
            It picked the wrong fall moment
          </button>
        </div>
        <label className="sheet-note">
          <span className="sr-only">Note (optional)</span>
          <textarea
            rows={3}
            maxLength={NOTE_MAX}
            placeholder="Anything else? (optional)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <p className="sheet-status" aria-live="polite">
          {status === 'saving' && 'Saving…'}
          {status === 'error' && <span className="err">Could not save. Check your connection, then try again.</span>}
        </p>
        <div className="sheet-actions">
          <button type="button" className="btn ghost small" onClick={() => ref.current?.close()}>
            Close
          </button>
          <button
            type="button"
            className="btn small"
            onClick={async () => {
              const n = draft.trim()
              if (n !== (note ?? '')) await onNote(n || null)
              ref.current?.close()
            }}
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  )
}
