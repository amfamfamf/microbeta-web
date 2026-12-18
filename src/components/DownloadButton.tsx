import { useEffect, useState } from 'react'
import { logEvent } from '../lib/analytics'
import { landingMode, type LandingMode } from '../lib/install'
import { promptInstall, readInstallEnv, subscribeInstall } from '../lib/installPrompt'
import { WAITLIST_ON } from '../lib/flags'
import { GoogleButton } from './GoogleButton'
import { Sheet } from './Sheet'
import { AddIcon, ShareIcon } from './ShareIcon'

/** The mode now, kept fresh when Chrome's install event arrives or the app gets installed. */
function useLandingMode(): LandingMode {
  const [, setTick] = useState(0)
  useEffect(() => subscribeInstall(() => setTick((t) => t + 1)), [])
  return landingMode(readInstallEnv())
}

/** The public top bar's main button: Download on a phone or tablet in a browser tab, Log in everywhere else. */
export function TopbarAuth() {
  const mode = useLandingMode()
  return mode === 'login' ? <GoogleButton className="small" primary={!WAITLIST_ON} /> : <DownloadButton />
}

/**
 * "Download" (2026-12-18): save Sendsei to the home screen. Replaces "Log in" on the public page for phones and tablets
 * that are not running the installed app.
 * - Android Chrome: the browser's own install prompt (`beforeinstallprompt`).
 * - iOS Safari: a sheet with the steps (Share, Add to Home Screen). Other iOS browsers: the same, plus "open in Safari".
 * - Android without the install event: a sheet that points to the browser menu.
 * Events: install_prompt_shown / install_dismissed (props: mode, where: 'landing').
 */
export function DownloadButton({ className = '' }: { className?: string }) {
  const mode = useLandingMode()
  const [open, setOpen] = useState(false)
  if (mode === 'login') return null

  const tap = async () => {
    logEvent('install_prompt_shown', { mode, where: 'landing' })
    if (mode === 'prompt') {
      const outcome = await promptInstall()
      if (outcome === 'dismissed') logEvent('install_dismissed', { mode, where: 'landing', via: 'native' })
      else if (outcome === 'unavailable') setOpen(true) // The event was used up: show the steps instead.
      return
    }
    setOpen(true)
  }

  return (
    <>
      <button type="button" className={'btn primary download-btn' + (className ? ` ${className}` : '')} aria-haspopup={mode === 'prompt' ? undefined : 'dialog'} onClick={() => void tap()}>
        Download
      </button>
      {open && <DownloadSheet mode={mode} onClose={() => setOpen(false)} />}
    </>
  )
}

function DownloadSheet({ mode, onClose }: { mode: LandingMode; onClose: () => void }) {
  const ios = mode === 'ios-safari' || mode === 'ios-other'
  return (
    <Sheet title="Add Sendsei to your home screen" onClose={onClose} className="download-sheet">
      <p className="muted sheet-lead">It opens full screen, like an app. No store needed.</p>
      {mode === 'ios-other' && (
        <p className="download-note">
          First open this page in <strong>Safari</strong>. Other iPhone browsers cannot add apps to the home screen.
        </p>
      )}
      <ol className="download-steps">
        {ios ? (
          <>
            <li>
              <span className="download-glyph">
                <ShareIcon size={22} />
              </span>
              <span>
                Tap <strong>Share</strong> in the bottom bar of Safari.
              </span>
            </li>
            <li>
              <span className="download-glyph">
                <AddIcon size={22} />
              </span>
              <span>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </span>
            </li>
            <li>
              <span className="download-glyph download-glyph-text">Add</span>
              <span>
                Tap <strong>Add</strong>. Open Sendsei from your home screen.
              </span>
            </li>
          </>
        ) : (
          <>
            <li>
              <span className="download-glyph download-glyph-text">⋮</span>
              <span>
                Tap the <strong>menu</strong> (three dots) in your browser.
              </span>
            </li>
            <li>
              <span className="download-glyph">
                <AddIcon size={22} />
              </span>
              <span>
                Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </span>
            </li>
            <li>
              <span className="download-glyph download-glyph-text">OK</span>
              <span>Confirm. Open Sendsei from your home screen.</span>
            </li>
          </>
        )}
      </ol>
      <div className="sheet-actions">
        <button type="button" className="btn primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </Sheet>
  )
}
