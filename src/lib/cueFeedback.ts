import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './auth'
import { requireSupabase } from './supabase'
import type { CueFeedbackRow, FeedbackApi, Job } from './types'

/** Read and write `cue_feedback` (one row per cue per user). */
export function useCueFeedback(job: Job): FeedbackApi {
  const { session } = useAuth()
  const [rows, setRows] = useState<Record<number, CueFeedbackRow>>({})
  const rowsRef = useRef(rows)
  const inflight = useRef<Record<number, Promise<void> | undefined>>({})

  useEffect(() => {
    requireSupabase()
      .from('cue_feedback')
      .select('*')
      .eq('job_id', job.id)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        const map: Record<number, CueFeedbackRow> = {}
        for (const r of (data ?? []) as CueFeedbackRow[]) map[r.cue_index] = r
        rowsRef.current = map
        setRows(map)
      })
  }, [job.id])

  const save = useCallback<FeedbackApi['save']>(
    async (cueIndex, patch) => {
      await inflight.current[cueIndex]
      const run = (async () => {
        const sb = requireSupabase()
        const existing = rowsRef.current[cueIndex]
        const q = existing
          ? sb.from('cue_feedback').update(patch).eq('id', existing.id).select().single()
          : sb
              .from('cue_feedback')
              .insert({ job_id: job.id, user_id: session!.user.id, cue_index: cueIndex, ...patch })
              .select()
              .single()
        const { data, error } = await q
        if (error || !data) throw new Error('save failed')
        setRows((prev) => ({ ...prev, [cueIndex]: data as CueFeedbackRow }))
        rowsRef.current = { ...rowsRef.current, [cueIndex]: data as CueFeedbackRow }
      })()
      inflight.current[cueIndex] = run.catch(() => undefined)
      await run
    },
    [job.id, session],
  )

  return useMemo(() => ({ get: (i: number) => rows[i], save }), [rows, save])
}
