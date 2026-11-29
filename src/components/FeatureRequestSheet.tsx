import { useState } from 'react'
import { requireSupabase } from '../lib/supabase'
import { Sheet } from './Sheet'

const MAX = 2000

/**
 * "Request a feature" (job ⋯ menu): free text, 1–2000 characters, inserted into `feature_requests { body, job_id }`
 * (insert-only, signed-in). The text never goes to track().
 */
export function FeatureRequestSheet({ jobId, onClose }: { jobId: string; onClose: () => void }) {
  const [body, setBody] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const text = body.trim()

  const send = async () => {
    if (!text || text.length > MAX) return
    setStatus('sending')
    try {
      const { error } = await requireSupabase().from('feature_requests').insert({ body: text, job_id: jobId })
      setStatus(error ? 'error' : 'sent')
    } catch {
      setStatus('error')
    }
  }

  return (
    <Sheet title="Request a feature" onClose={onClose}>
      {status === 'sent' ? (
        <>
          <p className="sheet-done" role="status">
            Thanks — we read every request.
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
            <span className="sr-only">What would you like microbeta to do?</span>
            <textarea
              rows={5}
              maxLength={MAX}
              placeholder="What would you like microbeta to do?"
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
              {body.length} / {MAX}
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
