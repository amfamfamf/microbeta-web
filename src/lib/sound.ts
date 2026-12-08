/**
 * Sound on signed-in result views (2026-12-01): the viewer's choice is remembered per browser. Default ON since
 * 2026-12-08 (a clip that starts by itself on swipe plays with sound; the browser may refuse, see ResultView).
 * Whether a video has an audio track: browsers expose it differently, so "unknown" shows the button.
 */
export const SOUND_KEY = 'mb.sound'

/** The remembered choice: true = sound on. On when unset or storage is blocked; only an explicit mute ('0') is off. */
export function readSoundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0'
  } catch {
    return true
  }
}

export function writeSoundOn(on: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0')
  } catch {
    // Private mode or blocked storage: the choice lasts for this page only.
  }
}

/**
 * Whether the video must be muted. Sound plays only on a page that offers the sound button (`sound`: signed-in
 * climb player and job page), when the viewer turned it on, on the current clip. The share page and the demo never
 * pass `sound`, so the choice remembered on signed-in pages never reaches them (the files themselves carry audio).
 */
export const mutedFor = (sound: boolean, soundOn: boolean, active: boolean) => !(sound && soundOn && active)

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
