/**
 * Why the visitor started Google sign-in: "Log in" or "Join waitlist". Kept in sessionStorage across the Google
 * redirect (same tab), so the app lands on the right screen after it. Valid for 15 minutes; read with `readIntent`,
 * then cleared once used. Blocked storage: no intent (then a not-invited user sees "You're not on the list yet.").
 */
export type SignInIntent = 'login' | 'waitlist'

const KEY = 'mb.intent'
const TTL_MS = 15 * 60 * 1000

export function setIntent(intent: SignInIntent): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ intent, at: Date.now() }))
  } catch {
    // Blocked storage: the redirect lands without an intent.
  }
}

export function readIntent(): SignInIntent | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as { intent?: unknown; at?: unknown }
    if (typeof v.at !== 'number' || Date.now() - v.at > TTL_MS) return null
    return v.intent === 'login' || v.intent === 'waitlist' ? v.intent : null
  } catch {
    return null
  }
}

export function clearIntent(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
