import { useEffect, useState } from 'react'
import type { ClimbGroup } from './groups'
import { requireSupabase } from './supabase'

/** The user's climb groups, newest first. Empty on any error (e.g. before the backend has the table). */
export function useGroups(): ClimbGroup[] {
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
  }, [])
  return groups
}
