import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { track } from '../lib/track'

/**
 * Google sign-in (counted on tap as signin_click). After it, the account goes to the app.
 */
function useStartSignIn(clip?: string) {
  const { signIn } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = async () => {
    if (busy) return
    track('signin_click', clip)
    setBusy(true)
    setError(null)
    try {
      await signIn()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return { start, busy, error }
}

/**
 * Google sign-in as a button. Default: "Log in" as a quiet `.btn.ghost`. `primary` makes it the filled button and `label` changes the words. The label never changes while Google opens
 * (no layout shift).
 */
export function GoogleButton({ clip, className, primary, label = 'Log in' }: { clip?: string; className?: string; primary?: boolean; label?: string }) {
  const { start, busy, error } = useStartSignIn(clip)
  return (
    <div className="google-start">
      <button
        type="button"
        className={'btn' + (primary ? '' : ' ghost') + (className ? ` ${className}` : '')}
        aria-busy={busy || undefined}
        onClick={start}
      >
        {label}
      </button>
      {error && (
        <p className="err small" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
