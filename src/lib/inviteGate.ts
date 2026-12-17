export type InviteState = 'unknown' | 'checking' | 'invited' | 'not_invited' | 'error'

/**
 * The invite state the app sees. No user: 'unknown'. Waitlist off (`WAITLIST_ON` in lib/flags): every signed-in user
 * counts as invited and the `invites` table is never read. Waitlist on: the last check for this user and attempt
 * (`checked`, tagged with its key), or 'checking' until it arrives.
 */
export function inviteFor(waitlistOn: boolean, userId: string | undefined, key: string, checked: { key: string; state: InviteState } | null): InviteState {
  if (!userId) return 'unknown'
  if (!waitlistOn) return 'invited'
  return checked?.key === key ? checked.state : 'checking'
}
