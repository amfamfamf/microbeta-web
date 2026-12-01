import { fetchJson } from './api'
import { forDisplay } from './groups'
import { objectPath, requireSupabase } from './supabase'
import { thumbPath } from './thumbs'
import type { FeaturesJson, Job, ResultJson, ResultsRow } from './types'

export interface LoadedResult {
  result: ResultJson
  features: FeaturesJson
  videoUrl: string
  /** The upload's thumbnail (v1.3, best effort) as the video's poster, so the box is never black. */
  posterUrl?: string
}

/**
 * A ready job's result: the results row, then signed URLs for the analyzed video and features.json. A send shows as
 * "Sent": no fall reason, ghost or tips (coaching is for attempts only). Throws a user-facing message.
 */
export async function loadJobResult(job: Job): Promise<LoadedResult> {
  const sb = requireSupabase()
  const { data: row, error: e } = await sb.from('results').select('*').eq('job_id', job.id).maybeSingle()
  if (e) throw new Error('We could not load the result. Check your connection, then tap “Try again”.')
  if (!row) throw new Error('The result is not saved yet. Wait a few seconds, then tap “Try again”.')
  const r = row as ResultsRow
  const base = `${job.user_id}/${job.id}`
  const videoPath = r.video_path ? objectPath(r.video_path, 'results') : `${base}/video.mp4`
  const featuresPath = r.features_path ? objectPath(r.features_path, 'results') : `${base}/features.json`
  const { data: signed, error: se } = await sb.storage.from('results').createSignedUrls([videoPath, featuresPath], 3600)
  const videoUrl = signed?.[0]?.signedUrl
  const featuresUrl = signed?.[1]?.signedUrl
  if (se || !videoUrl || !featuresUrl) {
    throw new Error('We could not open the result files. Reload the page; if it keeps failing, upload the video again.')
  }
  const [features, posterUrl] = await Promise.all([fetchJson<FeaturesJson>(featuresUrl, 'overlay data'), thumbUrl(job)])
  return { result: forDisplay(r.result, job.outcome), features, videoUrl, posterUrl }
}

/** Signed URL of the upload's thumbnail (`videos/{base}/thumb.jpg`), or undefined (none, or not signed). */
export async function thumbUrl(job: Job): Promise<string | undefined> {
  try {
    const { data } = await requireSupabase().storage.from('videos').createSignedUrl(thumbPath(job), 3600)
    return data?.signedUrl ?? undefined
  } catch {
    return undefined
  }
}

/**
 * Before the result: the uploaded original (signed URL to the videos bucket). After the 30-day cleanup (v1.25): the
 * analyzed clip in `results`. Null when there is no URL.
 */
export async function originalVideoUrl(job: Job): Promise<string | null> {
  const sb = requireSupabase().storage
  const { data } = await (job.original_deleted_at
    ? sb.from('results').createSignedUrl(`${job.user_id}/${job.id}/video.mp4`, 3600)
    : sb.from('videos').createSignedUrl(objectPath(job.video_path, 'videos'), 3600))
  return data?.signedUrl ?? null
}
