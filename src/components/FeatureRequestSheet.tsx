import { useState } from 'react'
import { requireSupabase } from '../lib/supabase'
import { Sheet } from './Sheet'

const MAX = 2000

/** Wording and body prefix per place the sheet opens from. */
const COPY = {
  feature: { title: 'Request a feature', ask: 'What would you like Sendsei to do?', prefix: '' },
  plan: { title: 'Give feedback', ask: 'What would make your training plan better?', prefix: '[plan] ' },
  recovery: { title: 'Give feedback', ask: 'What would make your recovery plan better?', prefix: '[recovery] ' },
  app: { title: 'Give feedback', ask: 'What would make Sendsei better for you?', prefix: '[app] ' },
} as const

/**
 * Free-text sheet: "Request a feature" (job ⋯ menu) or "Give feedback" (training plan). 1–2000 characters, inserted
 * into `feature_requests { body, job_id }` (insert-only, signed-in; job_id null for the plan, whose body starts with
 * "[plan] "). The text never goes to track(); `onSent` lets the caller log a text-free event.
 */
export function FeatureRequestSheet({
  jobId = null,
  kind = 'feature',
  onClose,
  onSent,
}: {
  jobId?: string | null
  kind?: keyof typeof COPY
  onClose: () => void
  onSent?: () => void
}) {
  const copy = COPY[kind]
  const max = MAX - copy.prefix.length
  const [body, setBody] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const text = body.trim()

  const send = async () => {
    if (!text || text.length > max) return
    setStatus('sending')
    try {
      const { error } = await requireSupabase().from('feature_requests').insert({ body: copy.prefix + text, job_id: jobId })
      setStatus(error ? 'error' : 'sent')
      if (!error) onSent?.()
    } catch {
      setStatus('error')
    }
  }

  return (
    <Sheet title={copy.title} onClose={onClose}>
      {status === 'sent' ? (
        <>
          <p className="sheet-done" role="status">
            {kind !== 'feature' ? 'Thanks — we read all feedback.' : 'Thanks — we read every request.'}
          </p>
          <div className="sheet-actions">
            <button type="button" className="btn small" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="sheet-note">
            <span className="sr-only">{copy.ask}</span>
            <textarea
              rows={5}
              maxLength={max}
              placeholder={copy.ask}
              value={body}
              onChange={(e) => {
                setBody(e.target.value)
                if (status === 'error') setStatus('idle')
              }}
              disabled={status === 'sending'}
            />
          </label>
          <div className="row between sheet-meta">
            <p className="sheet-status" aria-live="polite">
              {status === 'sending' && 'Sending…'}
              {status === 'error' && <span className="err">We could not send it. Check your connection, then tap Send again.</span>}
            </p>
            <span className="sheet-count muted small" aria-hidden>
              {body.length} / {max}
            </span>
          </div>
          <div className="sheet-actions">
            <button type="button" className="btn ghost small" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn small" disabled={!text || status === 'sending'} onClick={send}>
              Send
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
