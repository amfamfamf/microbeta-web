import { useEffect, useId, useMemo, useReducer, useState } from 'react'
import { logEvent } from '../lib/analytics'
import { landingMode, showDesktopQr, type LandingMode } from '../lib/install'
import { promptInstall, readInstallEnv, subscribeInstall } from '../lib/installPrompt'
import { WAITLIST_ON } from '../lib/flags'
import { qrLink, qrModules, qrPath } from '../lib/qr'
import { QR_CARD_INITIAL, qrCardOpen, qrCardReduce } from '../lib/qrCard'
import { GoogleButton } from './GoogleButton'
import { Sheet } from './Sheet'
import { AddIcon, ShareIcon } from './ShareIcon'

/** The mode now, kept fresh when Chrome's install event arrives or the app gets installed. */
function useLandingMode(): LandingMode {
  const [, setTick] = useState(0)
  useEffect(() => subscribeInstall(() => setTick((t) => t + 1)), [])
  return landingMode(readInstallEnv())
}

/**
 * The public top bar's account area. "Log in" is always there. Phone or tablet in a browser tab: plus the primary
 * "Get the app" button. Desktop with a mouse: plus a quiet "Get the app" button that opens a QR card.
 */
export function TopbarAuth() {
  const mode = useLandingMode()
  const browserTab = mode !== 'login'
  return (
    <>
      <GoogleButton className="small" primary={!WAITLIST_ON && !browserTab} />
      {browserTab ? <DownloadButton /> : showDesktopQr(readInstallEnv()) && <DesktopGetApp />}
    </>
  )
}

/**
 * The big call to action at the bottom of the page. Same rule as the top bar: "Log in" is always there; phone or tablet
 * in a browser tab adds the primary "Get the app"; desktop adds the QR button.
 */
export function GetAppCta({ className = 'ghost large' }: { className?: string }) {
  const mode = useLandingMode()
  const browserTab = mode !== 'login'
  return (
    <span className="get-app-cta">
      <GoogleButton className={browserTab ? 'ghost large' : 'large'} primary={!WAITLIST_ON && !browserTab} />
      {browserTab ? <DownloadButton className="large" /> : showDesktopQr(readInstallEnv()) && <DesktopGetApp className={className} />}
    </span>
  )
}

/**
 * Desktop "Get the app" (2026-12-18): on hover or keyboard focus the button opens a white card with a QR code and
 * "Scan with your phone camera". It closes on mouse-leave, blur and Esc (rules in `qrCard.ts`). The QR holds the public
 * site link with `?src=qr`; it is made in the browser (`qrcode-generator`), no request leaves the page.
 */
function DesktopGetApp({ className = 'small' }: { className?: string }) {
  const [state, dispatch] = useReducer(qrCardReduce, QR_CARD_INITIAL)
  const open = qrCardOpen(state)
  const id = useId()
  return (
    <span
      className="qr-wrap"
      onMouseEnter={() => dispatch('enter')}
      onMouseLeave={() => dispatch('leave')}
      onFocus={() => dispatch('focus')}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) dispatch('blur')
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          dispatch('escape')
        }
      }}
    >
      <button type="button" className={`btn ${className} download-btn`} aria-expanded={open} aria-controls={open ? id : undefined}>
        Get the app
      </button>
      {open && <QrCard id={id} />}
    </span>
  )
}

function QrCard({ id }: { id: string }) {
  const { path, size } = useMemo(() => {
    const m = qrModules(qrLink(window.location.origin, import.meta.env.BASE_URL))
    return { path: qrPath(m), size: m.length }
  }, [])
  const quiet = 4
  const label = 'QR code to open Sendsei on your phone'
  return (
    <div className="qr-card" id={id} role="group" aria-label="Get the app on your phone">
      <svg className="qr-svg" viewBox={`${-quiet} ${-quiet} ${size + quiet * 2} ${size + quiet * 2}`} role="img" aria-label={label} shapeRendering="crispEdges">
        <title>{label}</title>
        <path d={path} />
      </svg>
      <p className="qr-line">Scan with your phone camera</p>
    </div>
  )
}

/**
 * "Get the app" (2026-12-18): save Sendsei to the home screen. Replaces "Log in" on the public page for phones and tablets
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
        Get the app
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
