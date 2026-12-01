/**
 * Arguments for `join_waitlist` (pure, so node tests import it). v1.34 name (`waitlist.name`), required since
 * 2026-12-01: trimmed, inner runs of spaces collapsed, at most 80 characters. The sheet blocks an empty name, and
 * `p_name` is always sent (the server refuses an empty one with invalid_name).
 */
export const NAME_MAX = 80

export function cleanName(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX).trim()
  return s || null
}

export function joinArgs(email: string, phone: string, source: string, name: string | null) {
  return { p_email: email, p_phone: phone, p_source: source, p_name: name }
}

/** The sheet's check: a name is required (after cleanName). */
export const nameOk = (raw: string) => cleanName(raw) !== null
