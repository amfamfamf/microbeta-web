import { toE164 } from './phone'
import { supabase } from './supabase'
import { joinArgs } from './waitlistArgs'

/**
 * Join the waitlist with an optional name (v1.34), email + phone, no sign-in (`join_waitlist`, callable by anon). The server checks both,
 * normalizes the phone to E.164 (10 digits = +1), stamps the SMS consent and logs join_ok itself. `already` means
 * the email was on the list; nothing changes (an anonymous caller cannot prove they own it). Field errors come back
 * as `invalid_name` (v1.34: over 80 characters) / `invalid_email` / `invalid_phone` (errcode 22023); `rate_limited` (PT429, HTTP 429) when too many people sign
 * up in a minute.
 */
export type WaitlistSource = 'homepage' | 'feed_end' | 'not_invited'
export type JoinResult = { status: 'joined' | 'already' }
export type JoinErrorKind = 'invalid_name' | 'invalid_email' | 'invalid_phone' | 'rate_limited' | 'network'

export class JoinError extends Error {
  constructor(public kind: JoinErrorKind) {
    super(kind)
  }
}

export async function joinWaitlist(email: string, phone: string, source: WaitlistSource, name: string | null = null): Promise<JoinResult> {
  if (!supabase) throw new JoinError('network')
  const { data, error } = await supabase.rpc('join_waitlist', joinArgs(email, phone, source, name))
  if (error) {
    const text = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`
    if (/invalid_name/.test(text)) throw new JoinError('invalid_name')
    if (/invalid_email/.test(text)) throw new JoinError('invalid_email')
    if (/invalid_phone/.test(text)) throw new JoinError('invalid_phone')
    if (/rate_limited/.test(text) || error.code === 'PT429') throw new JoinError('rate_limited')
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
