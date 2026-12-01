import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { isConfigured } from '../lib/env'
import { BottomNav } from './BottomNav'
import { SenseiHead } from './sensei/SenseiHead'
import { SenseiClimb } from './sensei/SenseiClimb'
import { GoogleButton } from './GoogleButton'
import { JoinWaitlistButton } from './WaitlistSheet'
import { ReadyNotice } from './ReadyNotice'

/** Result pages with floating controls (job, share link, demo clip): no app bar; room at the top for the controls. */
const FLOAT_PAGES = /^\/(jobs\/[^/]+|climbs\/[^/]+|s\/[^/]+|demo\/(?!tap$)[^/]+)$/
/** Signed in: no top bar; pages that show the bottom nav (not the full-screen players, not sign-in or waitlist). */
const NO_NAV = /^\/(login|waitlisted)$/
/** The demo feed (signed-out homepage, demo clip): the page is one screen tall and the feed scrolls inside it. */
const DEMO_CLIP = /^\/(demo\/(?!tap$)[^/]+|climbs\/[^/]+)$/

export function Layout({ children }: { children: ReactNode }) {
  const { session, invite } = useAuth()
  const { pathname } = useLocation()
  const float = FLOAT_PAGES.test(pathname)
  const feed = (pathname === '/' && !session) || DEMO_CLIP.test(pathname)
  const nav = !!session && invite === 'invited' && !float && !NO_NAV.test(pathname)
  return (
    <div className={'app' + (feed ? ' feed-app' : '') + (nav ? ' has-nav' : '')}>
      {!float && !session && (
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Sendsei, home">
          <SenseiHead size={26} className="brand-head" /> Sendsei
        </Link>
        {!session && pathname === '/' && (
          <div className="topbar-auth">
            <GoogleButton className="small" />
            <JoinWaitlistButton source="homepage" className="small" />
          </div>
        )}
      </header>
      )}
      <main className={'page' + (feed ? ' feed-page' : float ? ' has-float' : '')}>{children}</main>
      {nav && <BottomNav />}
      {session && isConfigured && <ReadyNotice userId={session.user.id} />}
    </div>
  )
}

/**
 * Page and data loading: the sensei climbing (SenseiClimb), 120 px wide. The label is the accessible status text.
 */
export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="center-block" role="status">
      <SenseiClimb className="sensei-loader" />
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
