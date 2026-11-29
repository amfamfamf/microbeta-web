import { useCallback, useEffect, useState } from 'react'

const KEY = 'mb.swipe_hint_seen'
const FADE_MS = 200

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false // Blocked storage: show it once per page load.
  }
}

function markSeen() {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Blocked storage: this page load still hides it.
  }
}

/**
 * Homepage feed, first visit: whether the swipe hint shows. It stays until the first interaction anywhere on the
 * page (pointer down, wheel, key), then fades out (200 ms) and is never shown again in this browser.
 */
export function useSwipeHint(enabled: boolean): 'on' | 'fading' | 'off' {
  const [state, setState] = useState<'on' | 'fading' | 'off'>(() => (enabled && !seen() ? 'on' : 'off'))
  const dismiss = useCallback(() => {
    markSeen()
    setState((s) => (s === 'on' ? 'fading' : s))
  }, [])
  useEffect(() => {
    if (state !== 'on') return
    const opts = { capture: true, passive: true } as const
    const onKey = (e: KeyboardEvent) => {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) dismiss()
    }
    document.addEventListener('pointerdown', dismiss, opts)
    document.addEventListener('wheel', dismiss, opts)
    document.addEventListener('keydown', onKey, opts)
    return () => {
      document.removeEventListener('pointerdown', dismiss, opts)
      document.removeEventListener('wheel', dismiss, opts)
      document.removeEventListener('keydown', onKey, opts)
    }
  }, [state, dismiss])
  useEffect(() => {
    if (state !== 'fading') return
    const t = window.setTimeout(() => setState('off'), FADE_MS)
    return () => window.clearTimeout(t)
  }, [state])
  return state
}
