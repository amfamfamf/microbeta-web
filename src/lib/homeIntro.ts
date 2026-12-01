/**
 * Homepage intro (2026-12-01): on the first visit in a browser session the signed-out feed opens with the sensei
 * climbing (about 2 s) and falling (about 1 s), then crossfades to the first clip. Pure, so node tests import it.
 */
export const INTRO_KEY = 'mb.homeIntro'
/** Timeline in ms: climb, then fall, then the crossfade to the feed. */
export const INTRO_CLIMB_MS = 1900
export const INTRO_FALL_MS = 1100
export const INTRO_FADE_MS = 250
/** The part of SenseiFall's timeline that plays (s): from the slip to the landing, before stars and wave. */
export const FALL_FROM = 1.3
export const FALL_TO = FALL_FROM + INTRO_FALL_MS / 1000

interface Store {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
}

/**
 * Play it? Not with reduced motion, not on a deep link to a clip (?clip=), and once per session. Playing marks the
 * session at once, so a reload or Back during the intro goes straight to the videos. Blocked storage: no intro.
 */
export function takeIntro(store: Store | null, reduced: boolean, deepLink: boolean): boolean {
  if (reduced || deepLink || !store) return false
  try {
    if (store.getItem(INTRO_KEY)) return false
    store.setItem(INTRO_KEY, '1')
    return true
  } catch {
    return false
  }
}
