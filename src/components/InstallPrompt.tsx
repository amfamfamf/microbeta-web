import { useEffect, useRef, useState } from 'react'
import { logEvent } from '../lib/analytics'
import { DISMISS_KEY, dismissExpired, installMode, readDismissed } from '../lib/install'
import { ShareIcon } from './ShareIcon'
import { promptInstall, readInstallEnv, subscribeInstall } from '../lib/installPrompt'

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
    return subscribeInstall(() => setTick((t) => t + 1))
  }, [])
  const mode = gone ? 'none' : installMode(readInstallEnv())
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
    const outcome = await promptInstall()
    if (outcome === 'dismissed') dismiss('native')
    else setGone(true)
  }

  return (
    <section className="banner info install-prompt" aria-label="Add Sendsei to your home screen">
      <div className="install-text">
        <p className="install-title">Add Sendsei to your home screen</p>
        <p className="muted small">
          {mode === 'android' && 'It opens full screen, with more room for your videos.'}
          {mode === 'ios-safari' && <>Tap Share <ShareIcon /> then “Add to Home Screen”. It opens full screen, with more room.</>}
          {mode === 'ios-other' && <>Open this page in Safari, tap Share <ShareIcon /> then “Add to Home Screen”.</>}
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
