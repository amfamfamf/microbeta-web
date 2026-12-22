import { useEffect, useId, useRef, useState } from 'react'
import { savePlanNote } from '../lib/api'
import { cleanNote, NOTE_MAX, noteState, PLAN_NOTE_PLACEHOLDER } from '../lib/planNote'
import { requireSupabase } from '../lib/supabase'

/** The saved note (ASSUMED column `profiles.plan_note` until the backend confirms; same swap point as `savePlanNote`). */
async function loadPlanNote(uid: string): Promise<string> {
  const { data } = await requireSupabase().from('profiles').select('plan_note').eq('user_id', uid).maybeSingle()
  const v = (data as { plan_note?: unknown } | null)?.plan_note
  return typeof v === 'string' ? v : ''
}

/**
 * "Your input": a free-text note for the plan builder. Save button (not autosave: a save can rebuild the plan), a counter
 * (max 1000), and one quiet status line: Saving…, then "Saved. Updating your plan…" while the rebuild runs (`rebuilding`,
 * cleared by the plan page when the new plan arrives), then "Saved".
 */
export function PlanNote({ uid, token, rebuilding, onSaved }: { uid: string; token: string; rebuilding: boolean; onSaved: (rebuilding: boolean) => void }) {
  const id = useId()
  const [text, setText] = useState('')
  const [saved, setSaved] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    loadPlanNote(uid)
      .then((v) => {
        if (!alive.current) return
        setText(v)
        setSaved(v)
      })
      .catch(() => undefined)
      .finally(() => alive.current && setLoaded(true))
    return () => {
      alive.current = false
    }
  }, [uid])
  const st = noteState(text, saved)
  const save = async () => {
    if (!st.canSave || phase === 'saving') return
    const note = cleanNote(text)
    setPhase('saving')
    setError('')
    try {
      const r = await savePlanNote(token, note)
      if (!alive.current) return
      setSaved(note)
      setText(note)
      setPhase('saved')
      onSaved(r.rebuilding)
    } catch (e) {
      if (!alive.current) return
      setPhase('error')
      setError(e instanceof Error ? e.message : 'Could not save your note. Try again.')
    }
  }
  const status = phase === 'saving' ? 'Saving…' : phase === 'error' ? error : phase === 'saved' && !st.dirty ? (rebuilding ? 'Saved. Updating your plan…' : 'Saved') : ''
  return (
    <div className="plan-note">
      <h3 className="plan-why-label" id={`${id}-h`}>
        Your input
      </h3>
      <textarea
        id={id}
        aria-labelledby={`${id}-h`}
        className="profile-input plan-note-input"
        rows={4}
        value={text}
        disabled={!loaded}
        placeholder={PLAN_NOTE_PLACEHOLDER}
        aria-describedby={`${id}-meta`}
        aria-invalid={st.over}
        onChange={(e) => {
          setText(e.target.value)
          if (phase !== 'saving') setPhase('idle')
        }}
      />
      <div className="plan-note-meta" id={`${id}-meta`}>
        <span className={'plan-note-count' + (st.over ? ' over' : '')} aria-live="polite">
          {st.count} / {NOTE_MAX}
        </span>
        <span className={'plan-note-status' + (phase === 'error' ? ' error' : '')} role="status">
          {status}
        </span>
        <button type="button" className="btn small" disabled={!st.canSave || phase === 'saving' || !loaded} onClick={() => void save()}>
          Save
        </button>
      </div>
    </div>
  )
}
