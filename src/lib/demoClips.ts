import type { FallKind, FeaturesJson, ResultJson } from './types'

/** One entry of public/demo/clips/index.json (exported by the Model chat from real eval clips). */
export interface DemoClip {
  id: string
  duration_s: number
  fall_kind: FallKind | string | null
  top_cue_title: string | null
  /** Path of the thumbnail: relative to the clips folder, or a bare file name inside the clip's folder. */
  thumb: string
}

export const CLIPS_BASE = `${import.meta.env.BASE_URL}demo/clips/`

export function clipBase(id: string): string {
  return `${CLIPS_BASE}${encodeURIComponent(id)}/`
}

/** The clip's first frame (0.05 s), the video's poster: iPhone Safari shows no frame before Play without one. */
export function posterUrl(c: DemoClip): string {
  return `${clipBase(c.id)}poster.jpg`
}

export function thumbUrl(c: DemoClip): string {
  if (/^(https?:)?\//.test(c.thumb)) return c.thumb
  return c.thumb.includes('/') ? `${CLIPS_BASE}${c.thumb}` : `${clipBase(c.id)}${c.thumb}`
}

/** The clip (or list) is not there. Retrying will not help. */
export class DemoNotFound extends Error {}

async function getJson(url: string, what: string): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new Error(`Could not download the ${what}. Check your connection, then reload.`)
  }
  // A static host (and the dev server) may answer a missing file with the app's index.html: treat that as missing.
  if (res.status === 404 || (res.ok && (res.headers.get('content-type') ?? '').includes('text/html')))
    throw new DemoNotFound('This demo clip does not exist. Pick another one from the home page.')
  if (!res.ok) throw new Error(`Could not download the ${what} (${res.status}). Reload the page.`)
  try {
    return await res.json()
  } catch {
    throw new Error(`The ${what} could not be read.`)
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null

/** The demo clip list. Entries without an id are dropped. */
export async function fetchClipIndex(): Promise<DemoClip[]> {
  const raw = await getJson(`${CLIPS_BASE}index.json`, 'demo list')
  if (!Array.isArray(raw)) throw new Error('The demo list could not be read.')
  return raw.filter((c): c is DemoClip => isObj(c) && typeof c.id === 'string' && c.id !== '')
}

/** One clip's result and overlay data. Throws a readable message when either is missing or malformed. */
export async function fetchClip(id: string): Promise<{ result: ResultJson; features: FeaturesJson; videoUrl: string }> {
  const base = clipBase(id)
  // Result first: a missing clip then reports "does not exist", not a problem with its overlay data.
  const result = await getJson(`${base}result.json`, 'demo clip')
  const features = await getJson(`${base}features.json`, 'demo overlay data')
  if (!isObj(result) || !Array.isArray(result.cues)) throw new Error('The demo clip could not be read.')
  if (!isObj(features) || !Array.isArray(features.keypoints) || !Array.isArray(features.edges))
    throw new Error('The demo overlay data could not be read.')
  return { result: result as unknown as ResultJson, features: features as unknown as FeaturesJson, videoUrl: `${base}video.mp4` }
}
