import { useEffect, useRef, useState } from 'react'
import { IGNORE_ATTEMPTS_HELP, ignoreFrom } from '../lib/ignoreAttempts'
import { requireSupabase } from '../lib/supabase'

async function load(uid: string): Promise<boolean> {
  const { data } = await requireSupabase().from('profiles').select('ignore_recent_attempts').eq('user_id', uid).maybeSingle()
  return ignoreFrom((data as { ignore_recent_attempts?: unknown } | null)?.ignore_recent_attempts)
}
async function save(uid: string, on: boolean): Promise<boolean> {
  const { data, error } = await requireSupabase().from('profiles').upsert({ user_id: uid, ignore_recent_attempts: on }, { onConflict: 'user_id' }).select('ignore_recent_attempts').maybeSingle()
  if (error) throw new Error('Could not save. Try again.')
  return ignoreFrom((data as { ignore_recent_attempts?: unknown } | null)?.ignore_recent_attempts ?? on)
}

/** A quiet switch with one line of help. Default ON. A change saves at once; `onSaved` lets the page wait for the rebuilt plan. */
export function IgnoreAttempts({ uid, onSaved }: { uid: string; onSaved: () => void }) {
  const [on, setOn] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    load(uid)
      .then((v) => alive.current && setOn(v))
      .catch(() => undefined)
      .finally(() => alive.current && setLoaded(true))
    return () => {
      alive.current = false
    }
  }, [uid])
  const flip = async () => {
    if (!loaded || phase === 'saving') return
    const next = !on
    setOn(next)
    setPhase('saving')
    try {
      const stored = await save(uid, next)
      if (!alive.current) return
      setOn(stored)
      setPhase('saved')
      onSaved()
    } catch {
      if (!alive.current) return
      setOn(!next)
      setPhase('error')
    }
  }
  const status = phase === 'saving' ? 'Saving…' : phase === 'saved' ? 'Saved' : phase === 'error' ? 'Could not save. Try again.' : ''
  return (
    <div className="plan-ignore">
      <button type="button" role="switch" aria-checked={on} disabled={!loaded} className="switch" onClick={() => void flip()}>
        <span className="switch-track" aria-hidden="true">
          <span className="switch-knob" />
        </span>
        <span>Ignore recent attempts</span>
      </button>
      <p className="muted small">{IGNORE_ATTEMPTS_HELP}</p>
      <span className={'plan-note-status' + (phase === 'error' ? ' error' : '')} role="status">
        {status}
      </span>
    </div>
  )
}
