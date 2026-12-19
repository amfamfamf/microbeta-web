import { useEffect, useState } from 'react'
import type { ClimbGroup } from './groups'
import { requireSupabase } from './supabase'

/**
 * The user's climb groups, newest first. Empty on any error (e.g. before the backend has the table). `refresh`: read
 * again when it changes (Video analysis passes the number of routes the upload manager finished, so new names show).
 */
export function useGroups(refresh = 0): ClimbGroup[] {
  const [groups, setGroups] = useState<ClimbGroup[]>([])
  useEffect(() => {
    let cancelled = false
    requireSupabase()
      .from('climb_groups')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!cancelled && !error && Array.isArray(data)) setGroups(data as ClimbGroup[])
      })
    return () => {
      cancelled = true
    }
  }, [refresh])
  return groups
}
