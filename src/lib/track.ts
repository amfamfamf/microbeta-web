/**
 * Join-funnel counts: landing view, demo play, waitlist join. No vendor yet (main decides where counts go), so this
 * only logs in dev and does nothing in production. Never send an email, user id or other personal data here.
 */
export type FunnelEvent = 'landing_view' | 'demo_play' | 'waitlist_join'

export function track(event: FunnelEvent, props?: Record<string, string>): void {
  if (import.meta.env.DEV) console.debug('[track]', event, props ?? {})
}
