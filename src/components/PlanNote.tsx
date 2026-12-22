import { useEffect, useId, useRef, useState } from 'react'
import { cleanNote, NOTE_MAX, noteState, PLAN_NOTE_PLACEHOLDER } from '../lib/planNote'
import { requireSupabase } from '../lib/supabase'

/** The note lives in `profiles.user_input` (v1.81): read with the normal select, written with an upsert on the user's row. */
async function loadNote(uid: string): Promise<string> {
  const { data } = await requireSupabase().from('profiles').select('user_input').eq('user_id', uid).maybeSingle()
  const v = (data as { user_input?: unknown } | null)?.user_input
  return typeof v === 'string' ? v : ''
}
/** Saves and returns the text as the database stored it (a trigger trims and cleans it). */
async function saveNote(uid: string, note: string): Promise<string> {
  const { data, error } = await requireSupabase().from('profiles').upsert({ user_id: uid, user_input: note === '' ? null : note }, { onConflict: 'user_id' }).select('user_input').maybeSingle()
  if (error) throw new Error('Could not save your note. Try again.')
  const v = (data as { user_input?: unknown } | null)?.user_input
  return typeof v === 'string' ? v : note
}

/**
 * "Your input": a free-text note (max 1000). Save button (not autosave), a counter, one quiet status line. Honest copy: today
 * the note reaches your injury recovery plans; the training sessions do not use it yet, so the text does not promise that.
 */
export function PlanNote({ uid }: { uid: string }) {
  const id = useId()
  const [text, setText] = useState('')
  const [saved, setSaved] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    loadNote(uid)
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
    setPhase('saving')
    setError('')
    try {
      const stored = await saveNote(uid, cleanNote(text))
      if (!alive.current) return
      setSaved(stored)
      setText(stored)
      setPhase('saved')
    } catch (e) {
      if (!alive.current) return
      setPhase('error')
      setError(e instanceof Error ? e.message : 'Could not save your note. Try again.')
    }
  }
  const status = phase === 'saving' ? 'Saving…' : phase === 'error' ? error : phase === 'saved' && !st.dirty ? 'Saved' : ''
  return (
    <div className="plan-note">
      <h3 className="plan-why-label" id={`${id}-h`}>
        Your input
      </h3>
      <p className="muted small" id={`${id}-d`}>
        We use this when we build your injury recovery plans.
      </p>
      <textarea
        id={id}
        className="profile-input plan-note-input"
        rows={4}
        value={text}
        disabled={!loaded}
        placeholder={PLAN_NOTE_PLACEHOLDER}
        aria-labelledby={`${id}-h`}
        aria-describedby={`${id}-d ${id}-meta`}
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
