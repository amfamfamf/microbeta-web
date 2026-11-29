import { supabase } from './supabase'

/**
 * Waitlist RPCs (signed-in users who are not invited). Each is keyed to auth.uid() on the server, so no email or id
 * is passed from here. They fail until the migration runs; callers show a calm retry message.
 */
const NOT_READY = 'We could not reach the waitlist just now. Try again in a minute.'

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error(NOT_READY)
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(NOT_READY)
  return data as T
}

/** Put the signed-in user on the waitlist. Safe to call again (the server ignores a repeat). */
export function joinWaitlist(): Promise<unknown> {
  return call('join_waitlist')
}

/**
 * The signed-in user's waitlist row: on the list or not (my_waitlist returns one row or none), and the saved phone
 * (E.164) or null. Accepts a row, a one-row array, an empty array, or a bare value.
 */
export async function myWaitlist(): Promise<{ onList: boolean; phone: string | null }> {
  const data = await call<unknown>('my_waitlist')
  const row = Array.isArray(data) ? data[0] : data
  if (row == null) return { onList: false, phone: null }
  if (typeof row === 'string') return { onList: true, phone: row || null }
  if (typeof row === 'object' && 'phone' in row) {
    const p = (row as { phone: unknown }).phone
    return { onList: true, phone: typeof p === 'string' && p ? p : null }
  }
  return { onList: true, phone: null }
}

/** The signed-in user's saved phone (E.164), or null. */
export async function myWaitlistPhone(): Promise<string | null> {
  return (await myWaitlist()).phone
}

/** Save (E.164) or remove (null) the phone. Saving is the SMS consent; the server stamps the time. */
export function setWaitlistPhone(phone: string | null): Promise<unknown> {
  return call('set_waitlist_phone', { p_phone: phone })
}
