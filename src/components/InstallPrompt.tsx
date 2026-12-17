import { useEffect, useRef, useState } from 'react'
import { logEvent } from '../lib/analytics'
import { DISMISS_KEY, dismissExpired, installMode, readDismissed, type InstallEnv } from '../lib/install'

/** Chrome's install event (not in the DOM typings). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Chrome fires `beforeinstallprompt` early, often before this component is on screen: catch it at load and keep it.
let deferred: BeforeInstallPromptEvent | null = null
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
    logEvent('install_done', { via: 'browser' })
    notify()
  })
}

function readEnv(): InstallEnv {
  const n = navigator as Navigator & { standalone?: boolean }
  return {
    ua: n.userAgent,
    platform: n.platform,
    maxTouchPoints: n.maxTouchPoints,
    displayStandalone: window.matchMedia?.('(display-mode: standalone)').matches,
    navStandalone: n.standalone,
    canPrompt: !!deferred,
  }
}

const SHARE_ICON = (
  <svg className="install-share" viewBox="0 0 24 24" width="16" height="16" aria-label="Share" role="img" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
)

/**
 * "Add to Home Screen" prompt (2026-12-17), for signed-in people on a phone or tablet BROWSER (not the installed app,
 * not a desktop). The installed app (standalone) has no browser bars, so the UI gets more room.
 * - Android Chrome: a real Install button (`beforeinstallprompt`).
 * - iOS Safari: the steps (Share, then Add to Home Screen). Other iOS browsers: open the page in Safari first.
 * Dismissing hides it for 14 days (localStorage `ss-install-dismissed`). Events: install_prompt_shown, install_done,
 * install_dismissed (props: mode).
 */
export function InstallPrompt() {
  const [, setTick] = useState(0)
  const [gone, setGone] = useState(false)
  const shown = useRef(false)
  const [now] = useState(() => Date.now()) // read once at mount (render stays pure)
  useEffect(() => {
    const l = () => setTick((t) => t + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  const mode = gone ? 'none' : installMode(readEnv())
  const ok = mode !== 'none' && dismissExpired(readDismissed(safeStorage()), now)
  useEffect(() => {
    if (ok && !shown.current) {
      shown.current = true
      logEvent('install_prompt_shown', { mode })
    }
  }, [ok, mode])
  if (!ok) return null

  const dismiss = (via?: string) => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // Not remembered: it may show again next visit.
    }
    logEvent('install_dismissed', via ? { mode, via } : { mode })
    setGone(true)
  }
  const install = async () => {
    const e = deferred
    if (!e) return
    deferred = null // Chrome allows one prompt() per event.
    try {
      await e.prompt()
      const { outcome } = await e.userChoice
      if (outcome === 'accepted') {
        logEvent('install_done', { via: 'prompt' })
        setGone(true)
      } else dismiss('native')
    } catch {
      setGone(true)
    }
  }

  return (
    <section className="banner info install-prompt" aria-label="Add Sendsei to your home screen">
      <div className="install-text">
        <p className="install-title">Add Sendsei to your home screen</p>
        <p className="muted small">
          {mode === 'android' && 'It opens full screen, with more room for your videos.'}
          {mode === 'ios-safari' && <>Tap Share {SHARE_ICON} then “Add to Home Screen”. It opens full screen, with more room.</>}
          {mode === 'ios-other' && <>Open this page in Safari, tap Share {SHARE_ICON} then “Add to Home Screen”.</>}
        </p>
      </div>
      <div className="install-actions">
        {mode === 'android' && (
          <button type="button" className="btn small" onClick={() => void install()}>
            Install
          </button>
        )}
        <button type="button" className="btn small ghost" onClick={() => dismiss()}>
          {mode === 'android' ? 'Not now' : 'Got it'}
        </button>
      </div>
    </section>
  )
}

function safeStorage(): Storage | null {
  try {
    return localStorage
  } catch {
    return null
  }
}
