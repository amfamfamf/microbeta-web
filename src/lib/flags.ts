/**
 * Feature flags (one place).
 *
 * WAITLIST_ON = false (2026-12-17): the waitlist and the invite check are off. Everyone can sign in with Google and use
 * the app. Nothing was deleted: set it to true to bring back "Join waitlist", /waitlisted, the "Already invited? Log in"
 * link and the `invites` check. The backend gate (`is_invited`) must match the flag: with the flag off, the backend must
 * let every signed-in user in.
 */
export const WAITLIST_ON = false
