import { toE164 } from './phone'
import { supabase } from './supabase'
import { track } from './track'

/**
 * Join the waitlist with email + phone, no sign-in (`join_waitlist`, callable by anon). The server checks both,
 * normalizes the phone to E.164 (10 digits = +1) and upserts by email: `already` means the email was on the list
 * and its phone was updated. Field errors come back as `invalid_email` / `invalid_phone` (errcode 22023).
 */
export type WaitlistSource = 'homepage' | 'feed_end' | 'not_invited'
export type JoinResult = { status: 'joined' | 'already' }
export type JoinErrorKind = 'invalid_email' | 'invalid_phone' | 'network'

export class JoinError extends Error {
  constructor(public kind: JoinErrorKind) {
    super(kind)
  }
}

export async function joinWaitlist(email: string, phone: string, source: WaitlistSource): Promise<JoinResult> {
  if (!supabase) throw new JoinError('network')
  const { data, error } = await supabase.rpc('join_waitlist', { p_email: email, p_phone: phone, p_source: source })
  if (error) {
    const text = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`
    if (/invalid_email/.test(text)) throw new JoinError('invalid_email')
    if (/invalid_phone/.test(text)) throw new JoinError('invalid_phone')
    throw new JoinError('network')
  }
  const row = (Array.isArray(data) ? data[0] : data) as { status?: unknown } | null
  return { status: row?.status === 'already' ? 'already' : 'joined' }
}

/**
 * Client checks, the same rules as the server: an email with one @, a dot in the domain, no spaces, at most 254
 * characters; a phone that normalizes to E.164 (8–15 digits after +; 10 digits = US/Canada).
 */
export function emailOk(raw: string): boolean {
  const s = raw.trim()
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
}
export function phoneOk(raw: string): boolean {
  return toE164(raw) !== null
}

/**
 * join_ok, counted in the browser after a successful join. Temporary: remove this one function (and its one call in
 * WaitlistSheet) once the backend logs join_ok itself.
 */
export function countJoinOk(clip?: string | null): void {
  track('join_ok', clip)
}
