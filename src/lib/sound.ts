/**
 * Sound on signed-in result views (2026-12-01): videos start muted; the viewer's choice is remembered per browser.
 * Whether a video has an audio track: browsers expose it differently, so "unknown" shows the button.
 */
export const SOUND_KEY = 'mb.sound'

/** The remembered choice: true = sound on. Off when unset or storage is blocked. */
export function readSoundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === '1'
  } catch {
    return false
  }
}

export function writeSoundOn(on: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0')
  } catch {
    // Private mode or blocked storage: the choice lasts for this page only.
  }
}

/** The parts of a media element the check reads (non-standard fields are optional). */
export interface AudioProbe {
  mozHasAudio?: boolean
  audioTracks?: { length: number }
  webkitAudioDecodedByteCount?: number
  /** Seconds of video decoded so far (currentTime is enough). */
  played: number
}

/**
 * true = has audio, false = has none, null = cannot tell yet (show the button).
 * Firefox: `mozHasAudio`. Safari: `audioTracks`. Chrome: `webkitAudioDecodedByteCount`, which stays 0 for a video
 * with no audio track once about a second has played (it counts while muted too).
 */
export function hasAudio(p: AudioProbe): boolean | null {
  if (typeof p.mozHasAudio === 'boolean') return p.mozHasAudio
  if (p.audioTracks && typeof p.audioTracks.length === 'number') return p.audioTracks.length > 0
  if (typeof p.webkitAudioDecodedByteCount === 'number') {
    if (p.webkitAudioDecodedByteCount > 0) return true
    return p.played >= 1 ? false : null
  }
  return null
}
