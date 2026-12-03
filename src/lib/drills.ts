/** Drill how-to (contract: GET /drills, public read). Keyed by a plan exercise's `drill_id`. */
export interface Drill {
  id: string
  name: string
  steps: string[]
  cue: string
  mistake: string
  video_url: string | null
}

/** Only YouTube links get a button; anything else is ignored. */
export function safeVideoUrl(u: string | null | undefined): string | null {
  if (typeof u !== 'string') return null
  try {
    const url = new URL(u)
    if (url.protocol !== 'https:') return null
    return url.hostname === 'www.youtube.com' || url.hostname === 'youtu.be' ? url.href : null
  } catch {
    return null
  }
}

/** A drill is usable when it has steps to show; one without is treated as "no how-to". */
export function parseDrills(body: unknown): Map<string, Drill> {
  const out = new Map<string, Drill>()
  const list = (body as { drills?: unknown })?.drills
  if (!Array.isArray(list)) return out
  for (const d of list as Partial<Drill>[]) {
    if (!d || typeof d.id !== 'string' || typeof d.name !== 'string' || !Array.isArray(d.steps)) continue
    const steps = d.steps.filter((s): s is string => typeof s === 'string' && s.trim() !== '')
    if (steps.length === 0) continue
    out.set(d.id, {
      id: d.id,
      name: d.name,
      steps,
      cue: typeof d.cue === 'string' ? d.cue : '',
      mistake: typeof d.mistake === 'string' ? d.mistake : '',
      video_url: safeVideoUrl(d.video_url),
    })
  }
  return out
}
