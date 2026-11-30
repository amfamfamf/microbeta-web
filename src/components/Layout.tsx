import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { GoogleButton } from './GoogleButton'
import { JoinWaitlistButton } from './WaitlistSheet'

/** Result pages with floating controls (job, share link, demo clip): no app bar; room at the top for the controls. */
const FLOAT_PAGES = /^\/(jobs\/[^/]+|s\/[^/]+|demo\/(?!tap$)[^/]+)$/
/** The demo feed (signed-out homepage, demo clip): the page is one screen tall and the feed scrolls inside it. */
const DEMO_CLIP = /^\/demo\/(?!tap$)[^/]+$/

export function Layout({ children }: { children: ReactNode }) {
  const { session, invite, signOut } = useAuth()
  const { pathname } = useLocation()
  const float = FLOAT_PAGES.test(pathname)
  const feed = (pathname === '/' && !session) || DEMO_CLIP.test(pathname)
  return (
    <div className={'app' + (feed ? ' feed-app' : '')}>
      {!float && (
      <header className="topbar">
        <Link to={session ? '/jobs' : '/'} className="brand">
          <span className="dot" aria-hidden /> Sendsei
        </Link>
        {!session && pathname === '/' && (
          <div className="topbar-auth">
            <GoogleButton className="small" />
            <JoinWaitlistButton source="homepage" className="small" />
          </div>
        )}
        {session && (
          <nav className="nav">
            {invite === 'invited' && <Link to="/jobs">My climbs</Link>}
            <button type="button" className="link-btn" onClick={() => signOut()}>
              Sign out
            </button>
          </nav>
        )}
      </header>
      )}
      <main className={'page' + (feed ? ' feed-page' : float ? ' has-float' : '')}>{children}</main>
    </div>
  )
}

/** Holds on the loader's wall: two per 18 px band, repeated so the wall can scroll in a seamless loop. */
const LOADER_HOLDS = [-18, 0, 18, 36].flatMap((y) => [
  [16, y + 4],
  [32, y + 13],
])

/**
 * Page and data loading: a stick figure climbing a short wall, hand, foot, hand, foot, in a 1.8 s loop (inline SVG and
 * CSS keyframes only). The wall scrolls down one band per loop, so the figure climbs without a reset jump. Figure in
 * `--accent`, holds in `--text-muted`. Reduced motion: a still figure. The label is the accessible status text.
 */
export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="center-block" role="status">
      <svg className="climb-loader" viewBox="0 0 48 48" width="56" height="56" aria-hidden focusable="false">
        <g className="cl-wall">
          {LOADER_HOLDS.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="2" />
          ))}
        </g>
        <g className="cl-fig">
          <circle cx="24" cy="13.5" r="3" />
          <line x1="24" y1="17" x2="24" y2="29" />
          <line className="cl-limb cl-lh" x1="24" y1="19" x2="24" y2="9" />
          <line className="cl-limb cl-rh" x1="24" y1="19" x2="24" y2="9" />
          <line className="cl-limb cl-lf" x1="24" y1="29" x2="24" y2="40" />
          <line className="cl-limb cl-rf" x1="24" y1="29" x2="24" y2="40" />
        </g>
      </svg>
      <p className="muted">{label}</p>
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="banner error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function NotConfigured() {
  return (
    <div className="banner warn">
      <p>
        This copy of the site is not connected to a backend yet (missing <code>VITE_SUPABASE_URL</code>,{' '}
        <code>VITE_SUPABASE_ANON_KEY</code> or <code>VITE_API_URL</code>). You can still try the{' '}
        <Link to="/demo">demo result</Link>.
      </p>
    </div>
  )
}

/** Only signed-in, invited users get through. */
export function RequireInvite({ children }: { children: ReactNode }) {
  const { ready, session, invite, inviteError, recheckInvite, signedOut } = useAuth()
  const loc = useLocation()
  if (!isConfigured) return <NotConfigured />
  if (!ready) return <Spinner />
  // Just signed out: the homepage. Otherwise (never signed in, or the session expired): sign in, then come back.
  if (!session) return signedOut ? <Navigate to="/" replace /> : <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (invite === 'checking' || invite === 'unknown') return <Spinner label="Checking your invite…" />
  if (invite === 'error') return <ErrorBox message={inviteError ?? 'Could not check your invite.'} onRetry={recheckInvite} />
  if (invite === 'not_invited') return <Navigate to="/waitlisted" replace />
  return <>{children}</>
}
