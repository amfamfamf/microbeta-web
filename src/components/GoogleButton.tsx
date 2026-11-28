import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { track } from '../lib/track'

interface Props {
  label?: string
  /** On a demo clip page: the clip id, stored with the signin_click count. */
  clip?: string
  /** Extra classes, e.g. 'wide'. The button is always the filled primary pill. */
  className?: string
}

/** The one filled button before sign-in: starts Google sign-in. Not invited after it = joins the waitlist. */
export function GoogleButton({ label = 'Get started with Google', clip, className }: Props) {
  const { signIn } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="google-start">
      <button
        type="button"
        className={'btn' + (className ? ` ${className}` : '')}
        disabled={busy || !isConfigured}
        onClick={async () => {
          track('signin_click', clip)
          setBusy(true)
          setError(null)
          try {
            await signIn()
          } catch (e) {
            setError((e as Error).message)
            setBusy(false)
          }
        }}
      >
        {busy ? 'Opening Google…' : label}
      </button>
      {error && (
        <p className="err small" role="alert">
          {error}
        </p>
      )}
      {!isConfigured && <p className="muted small">Sign-in is offline in this build.</p>}
    </div>
  )
}
