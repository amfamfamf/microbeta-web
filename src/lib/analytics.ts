/**
 * Product analytics and client errors (contract v1.29 §3, 2026-12-01): signed-in users only, written straight into
 * `analytics_events` (name, props) and `client_errors` with the user's JWT. Batched (one insert of many rows), fire
 * and forget: a failed insert, `rate_limited` included, drops the rows and never retries or blocks the UI.
 *
 * No personal data in props: only the keys an event lists, and only short values (numbers, booleans, words). Free
 * text the user typed, emails and names never go in. The anonymous join funnel stays in `track.ts`.
 *
 * Dev builds do not write (like track.ts) unless `VITE_TRACK=1`; they log instead.
 */
import { devFakeActive } from './devFake'
import { useEffect } from 'react'
import { cleanProps, safeUrl, type Props } from './analyticsProps'
import type { ResultJson } from './types'
import { supabase } from './supabase'

export type EventName =
  | 'sign_up'
  | 'upload_start'
  | 'upload_finish'
  | 'result_view'
  | 'tip_rated'
  | 'share'
  | 'plan_view'
  | 'plan_made'
  | 'plan_feedback'
  | 'profile_saved'
  | 'install_prompt_shown'
  | 'install_done'
  | 'install_dismissed'

const NAME = /^[a-z][a-z0-9_]{1,47}$/
const BATCH_MAX = 20
const FLUSH_MS = 5000
const ERRORS_PER_PAGE = 20
const WRITE = !import.meta.env.DEV || import.meta.env.VITE_TRACK === '1'

let queue: { name: string; props: Props }[] = []
let timer = 0

async function signedIn(): Promise<boolean> {
  if (!supabase) return false
  const { data } = await supabase.auth.getSession()
  return !!data.session
}

function flush() {
  window.clearTimeout(timer)
  timer = 0
  const rows = queue
  queue = []
  if (!rows.length || !WRITE || devFakeActive() || !supabase) return
  const sb = supabase
  void signedIn().then((ok) => {
    if (!ok) return
    sb.from('analytics_events')
      .insert(rows)
      .then(
        () => {},
        () => {},
      )
  })
}

/** Count a product event (signed-in users; dropped otherwise). */
export function logEvent(name: EventName, props?: Record<string, unknown>): void {
  if (!NAME.test(name)) return
  const row = { name, props: cleanProps(props) }
  if (import.meta.env.DEV) console.debug('[analytics]', row.name, row.props, WRITE ? '(queued)' : '(not sent in dev)')
  if (!WRITE || devFakeActive()) return
  queue.push(row)
  if (queue.length >= BATCH_MAX) flush()
  else if (!timer) timer = window.setTimeout(flush, FLUSH_MS)
}

let errorsSent = 0
const seenErrors = new Set<string>()

/** Report a client error once per message per page load (at most 20 a page load). */
export function reportError(err: unknown, props?: Record<string, unknown>): void {
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'Unknown error')
  const message = (e.message || 'Unknown error').slice(0, 1000)
  if (seenErrors.has(message) || errorsSent >= ERRORS_PER_PAGE) return
  seenErrors.add(message)
  errorsSent++
  if (import.meta.env.DEV) console.debug('[client_error]', message, WRITE ? '(sent)' : '(not sent in dev)')
  if (!WRITE || devFakeActive() || !supabase) return
  const sb = supabase
  const row = {
    message,
    stack: e.stack ? e.stack.slice(0, 8000) : null,
    url: safeUrl(location.href) || null,
    release: (import.meta.env.VITE_RELEASE as string | undefined)?.slice(0, 64) ?? null,
    props: cleanProps(props),
  }
  void signedIn().then((ok) => {
    if (!ok) return
    sb.from('client_errors')
      .insert(row)
      .then(
        () => {},
        () => {},
      )
  })
}

/** Once, at start: window errors and unhandled promise rejections are reported; queued events go out on page hide. */
export function installReporting(): void {
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, { kind: 'window' }))
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, { kind: 'promise' }))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
  window.addEventListener('pagehide', flush)
}

const viewed = new Set<string>()

/** result_view once per video per page load, when its result is on screen (`active`: the feed's current video). */
export function useResultView(jobId: string, result: ResultJson | null | undefined, active = true) {
  useEffect(() => {
    if (!result || !active || viewed.has(jobId)) return
    viewed.add(jobId)
    logEvent('result_view', { outcome: result.outcome ?? 'single', cues: result.cues.length })
  }, [jobId, result, active])
}
