import { supabase } from './supabase'

/**
 * Join-funnel counts, stored in `public.funnel_events (event, clip, created_at)`: anon may insert only. One row per
 * event; no email, user id, IP or cookie is sent. Fire and forget: a failed insert (offline, table not created yet)
 * is ignored and never blocks the UI.
 *
 * Dev builds do not write (local testing must not count in production) unless `VITE_TRACK=1` is set; they log instead.
 */
export type FunnelEvent =
  | 'landing_view'
  | 'demo_open'
  | 'demo_play'
  | 'signin_click'
  | 'waitlist_click'
  | 'join_ok'
  | 'phone_added'
  /** Homepage training-plan card on screen (clip "plan"). Needs the backend to allow it (funnel_events check). */
  | 'plan_card_view'

const CLIP_MAX = 64
const WRITE = !import.meta.env.DEV || import.meta.env.VITE_TRACK === '1'

export function track(event: FunnelEvent, clip?: string | null): void {
  const row = { event, clip: clip ? clip.slice(0, CLIP_MAX) : null }
  if (import.meta.env.DEV) console.debug('[track]', row.event, row.clip ?? '', WRITE ? '(sent)' : '(not sent in dev)')
  if (!WRITE || !supabase) return
  try {
    void supabase
      .from('funnel_events')
      .insert(row)
      .then(
        () => {},
        () => {},
      )
  } catch {
    // Never let counting break the page.
  }
}

/** Keys already counted in this page load (a reload is a new page load). */
const sent = new Set<string>()

/** Count `event` (for `clip`) at most once per page load: landing_view, demo_open, demo_play. */
export function trackOnce(event: FunnelEvent, clip?: string | null): void {
  const key = `${event}:${clip ?? ''}`
  if (sent.has(key)) return
  sent.add(key)
  track(event, clip)
}
