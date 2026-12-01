/** Pure helpers for analytics.ts (no Supabase import, so Node tests can load them). */
export type Value = string | number | boolean | null
export type Props = Record<string, Value>

/** Keys that could carry personal data or typed text: always dropped. */
const BLOCKED_KEY = /email|phone|name|note|text|body|message|comment|address|token|password/i
const MAX_STR = 64
const MAX_PROPS_BYTES = 4000

/**
 * Props safe to store: allowed keys only, primitives only, strings cut to 64 characters and limited to word-like
 * values (letters, digits, `_ - . :`), the whole object under 4 KB. Anything else is dropped, not sent.
 */
export function cleanProps(props: Record<string, unknown> | undefined): Props {
  const out: Props = {}
  for (const [k, v] of Object.entries(props ?? {})) {
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(k) || BLOCKED_KEY.test(k)) continue
    if (typeof v === 'number') {
      if (Number.isFinite(v)) out[k] = Math.round(v * 1000) / 1000
    } else if (typeof v === 'boolean' || v === null) out[k] = v
    else if (typeof v === 'string' && /^[\w.:-]{0,64}$/.test(v)) out[k] = v.slice(0, MAX_STR)
  }
  while (JSON.stringify(out).length > MAX_PROPS_BYTES) delete out[Object.keys(out).pop()!]
  return out
}

/** A page URL without anything secret: no query, and share tokens (`/s/<token>`) replaced. */
export function safeUrl(href: string): string {
  try {
    const u = new URL(href)
    const hash = u.hash.split('?')[0].replace(/^#\/s\/[^/]+/, '#/s/:token')
    return `${u.origin}${u.pathname}${hash}`.slice(0, 500)
  } catch {
    return ''
  }
}
