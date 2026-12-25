import { useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { logEvent } from '../lib/analytics'
import { landingMode, showDesktopQr, type LandingMode } from '../lib/install'
import { promptInstall, readInstallEnv, subscribeInstall } from '../lib/installPrompt'
import { qrLink, qrModules, qrPath } from '../lib/qr'
import { QR_CARD_INITIAL, qrCardOpen, qrCardReduce, qrOrigin } from '../lib/qrCard'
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
 * The public top bar's account area. "Log in" is always there, quiet. "Get the app" is a SECONDARY button (ghost, outline): the
 * header has no filled button, the page's one primary is lower down. Phone or tablet in a browser tab: it opens the install
 * sheet. Desktop with a mouse: it opens a QR card.
 */
export function TopbarAuth() {
  const mode = useLandingMode()
  const browserTab = mode !== 'login'
  return (
    <>
      <GoogleButton className="small quiet" />
      {browserTab ? <DownloadButton className="ghost" /> : showDesktopQr(readInstallEnv()) && <DesktopGetApp className="small ghost" />}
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
      <GoogleButton className={browserTab ? 'ghost large' : 'large'} primary={!browserTab} />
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
  const wrap = useRef<HTMLSpanElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  // The card grows out of the button: its transform-origin is the button's centre in the card's own coordinates.
  useLayoutEffect(() => {
    const b = btn.current
    const c = card.current
    if (!b || !c) return
    const set = () => {
      const o = qrOrigin({ left: b.offsetLeft, top: b.offsetTop, width: b.offsetWidth, height: b.offsetHeight }, { left: c.offsetLeft, top: c.offsetTop })
      c.style.transformOrigin = `${o.x}px ${o.y}px`
    }
    set()
    const ro = new ResizeObserver(set)
    ro.observe(b)
    return () => ro.disconnect()
  }, [])
  return (
    <span
      ref={wrap}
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
      <button ref={btn} type="button" className={`btn ${className} download-btn`} aria-expanded={open} aria-controls={id}>
        Get the app
      </button>
      <QrCard id={id} open={open} cardRef={card} />
    </span>
  )
}

function QrCard({ id, open, cardRef }: { id: string; open: boolean; cardRef: React.RefObject<HTMLDivElement | null> }) {
  const { path, size } = useMemo(() => {
    const m = qrModules(qrLink(window.location.origin, import.meta.env.BASE_URL))
    return { path: qrPath(m), size: m.length }
  }, [])
  const quiet = 4
  const label = 'QR code to open Sendsei on your phone'
  return (
    <div className="qr-card" id={id} ref={cardRef} data-open={open ? '' : undefined} role="group" aria-label="Get the app on your phone">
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
  // Android / desktop Chromium: when the browser has given us its install event, ONE tap installs (prompt()); the manual steps are the fallback.
  const [, setTick] = useState(0)
  useEffect(() => subscribeInstall(() => setTick((t) => t + 1)), [])
  const canPrompt = !ios && readInstallEnv().canPrompt === true
  const install = async () => {
    const outcome = await promptInstall()
    if (outcome === 'dismissed') logEvent('install_dismissed', { mode, where: 'landing', via: 'native' })
    if (outcome !== 'unavailable') onClose()
  }
  return (
    <Sheet title="Add Sendsei to your home screen" onClose={onClose} className="download-sheet" noClose noAutoFocus>
      <p className="muted sheet-lead">It opens full screen, like an app. No store needed.</p>
      {mode === 'ios-other' && (
        <p className="download-note">
          First open this page in <strong>Safari</strong>. Other iPhone browsers cannot add apps to the home screen.
        </p>
      )}
      {canPrompt ? (
        <div className="sheet-actions center">
          <button type="button" className="btn primary" onClick={() => void install()}>
            Add to home screen
          </button>
        </div>
      ) : (
        <>
          <ol className="download-steps">
            {ios ? (
              <>
                <li>
                  <span className="download-glyph download-glyph-text">☰</span>
                  <span>
                    Tap the <strong>3 horizontal bars</strong> (menu).
                  </span>
                </li>
                <li>
                  <span className="download-glyph">
                    <ShareIcon size={22} />
                  </span>
                  <span>
                    Tap <strong>Share</strong>.
                  </span>
                </li>
                <li>
                  <span className="download-glyph download-glyph-text">⋯</span>
                  <span>
                    Tap <strong>View more</strong>.
                  </span>
                </li>
                <li>
                  <span className="download-glyph">
                    <AddIcon size={22} />
                  </span>
                  <span>
                    Tap <strong>Add to Home Screen</strong>.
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
          <div className="sheet-actions center">
            <button type="button" className="btn primary" onClick={onClose}>
              Got it
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
