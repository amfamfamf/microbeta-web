/**
 * Arguments for `join_waitlist` (pure, so node tests import it). v1.34 adds the optional name (`waitlist.name`):
 * trimmed, inner runs of spaces collapsed, at most 80 characters; empty = no name. `p_name` is sent only when there is
 * a name, so a join without one also works on a backend from before v1.34 (the server's default is null).
 */
export const NAME_MAX = 80

export function cleanName(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX).trim()
  return s || null
}

export function joinArgs(email: string, phone: string, source: string, name: string | null) {
  return { p_email: email, p_phone: phone, p_source: source, ...(name ? { p_name: name } : {}) }
}
