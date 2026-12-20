import { clearScoreCache } from './scoreCache'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { logEvent } from './analytics'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { siteRoot } from './env'
import { recoveryDraft } from './recoveryDraft'

import { WAITLIST_ON } from './flags'
import { inviteFor, type InviteState } from './inviteGate'

export interface AuthValue {
  ready: boolean
  session: Session | null
  invite: InviteState
  inviteError: string | null
  recheckInvite: () => void
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  /** True right after "Sign out": guarded pages send the user to the homepage, not the sign-in page. */
  signedOut: boolean
  /** The homepage calls this once it shows, so later visits to a guarded page ask to sign in again. */
  clearSignedOut: () => void
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthValue | null>(null)

/** Remove `?code=` / `?error=` left by the OAuth redirect, keep the hash route. */
function cleanAuthParams() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('code') && !url.searchParams.has('error')) return
  ;['code', 'error', 'error_code', 'error_description', 'state'].forEach((k) => url.searchParams.delete(k))
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

/** A first sign-in (the account was made in the last 2 minutes) counts as sign_up, once per account on this device. */
function countSignUp(u: { id: string; created_at?: string; last_sign_in_at?: string }) {
  const made = Date.parse(u.created_at ?? '')
  if (!Number.isFinite(made) || Date.now() - made > 120_000) return
  const key = `ss-signup-${u.id}`
  try {
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
  } catch {
    // Storage blocked: count it anyway (rare double count over losing the event).
  }
  logEvent('sign_up', { provider: 'google' })
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase)
  const [session, setSession] = useState<Session | null>(null)
  const [inviteNonce, setInviteNonce] = useState(0)
  // Result of the last check, tagged with the user + attempt it belongs to.
  const [checked, setChecked] = useState<{ key: string; state: InviteState } | null>(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
      cleanAuthParams()
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_IN' && s) countSignUp(s.user)
      setSession(s)
      setReady(true)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const key = `${userId}:${inviteNonce}`
  const invite: InviteState = inviteFor(WAITLIST_ON, userId, key, checked)
  const inviteError = invite === 'error' ? 'We could not check your invite. Check your connection, then tap “Try again”.' : null

  useEffect(() => {
    if (!WAITLIST_ON || !supabase || !userId) return // waitlist off: nobody is checked
    let cancelled = false
    const k = `${userId}:${inviteNonce}`
    // RLS only returns the signed-in user's own row, so "any row" means invited.
    supabase
      .from('invites')
      .select('email')
      .limit(1)
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setChecked({ key: k, state: 'error' })
        else setChecked({ key: k, state: data && data.length > 0 ? 'invited' : 'not_invited' })
      })
    return () => {
      cancelled = true
    }
  }, [userId, inviteNonce])

  const signIn = useCallback(async () => {
    if (!supabase) throw new Error('The app is not set up yet.')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: siteRoot() },
    })
    if (error) throw new Error('Google sign-in did not start. Reload the page and try again.')
  }, [])

  // Sign out lands on the homepage ("/"). The flag tells RequireInvite to go there rather than to /login; it clears on
  // the next sign-in.
  const [signedOut, setSignedOut] = useState(false)
  const signOut = useCallback(async () => {
    setSignedOut(true)
    clearScoreCache() // the next person on this browser must not see this grade
    recoveryDraft.clearAll() // an unsent injury description must not outlive the session
    await supabase?.auth.signOut()
  }, [])
  const clearSignedOut = useCallback(() => setSignedOut(false), [])
  const [lastSession, setLastSession] = useState(session)
  if (session !== lastSession) {
    setLastSession(session)
    if (session && signedOut) setSignedOut(false)
  }

  const recheckInvite = useCallback(() => setInviteNonce((n) => n + 1), [])

  return (
    <AuthContext.Provider value={{ ready, session, invite, inviteError, recheckInvite, signIn, signOut, signedOut, clearSignedOut }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}
