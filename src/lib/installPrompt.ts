import { logEvent } from './analytics'
import type { InstallEnv } from './install.ts'

/** Chrome's install event (not in the DOM typings). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Chrome fires `beforeinstallprompt` early, often before any component is on screen: catch it at load and keep it.
// Shared by the signed-in banner and the public "Get the app" button (2026-12-18).
let deferred: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    logEvent('install_done', { via: 'browser' })
    notify()
  })
}

/** Call `l` when the install state changes. Returns the unsubscribe function. */
export function subscribeInstall(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function readInstallEnv(): InstallEnv {
  const n = navigator as Navigator & { standalone?: boolean }
  return {
    ua: n.userAgent,
    platform: n.platform,
    maxTouchPoints: n.maxTouchPoints,
    displayStandalone: installed || window.matchMedia?.('(display-mode: standalone)').matches,
    navStandalone: n.standalone,
    canPrompt: !!deferred,
    finePointer: window.matchMedia?.('(hover: hover) and (pointer: fine)').matches,
  }
}

/** Show the browser's install prompt. Resolves to 'accepted', 'dismissed', or 'unavailable' (no event, or it failed). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred
  if (!e) return 'unavailable'
  deferred = null // Chrome allows one prompt() per event.
  notify()
  try {
    await e.prompt()
    const { outcome } = await e.userChoice
    if (outcome === 'accepted') {
      installed = true
      logEvent('install_done', { via: 'prompt' })
      notify()
    }
    return outcome
  } catch {
    return 'unavailable'
  }
}
