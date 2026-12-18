import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { TRAIN_DAYS_ON } from '../lib/flags'
import type { ProfileRow } from '../lib/profile'
import { supabase } from '../lib/supabase'
import { computeUnlocked, GATED, isAboutComplete, newlyUnlocked, noFlags, type Gated } from '../lib/unlock'
import { UnlockContext } from '../lib/unlockContext'
import { emptyLocal, loadLocal, saveLocal, type Local } from '../lib/unlockStore'

const POOF_MS = 900

/**
 * Progressive onboarding state (see lib/unlock.ts). `Local.stored` is the persisted "open" set: it only grows. It grows when
 * the saved profile shows About you complete, and when a page is viewed (Recovery → Plan, Plan → My climbs). Once per user it
 * checks whether this is an existing user (any plan, climb or injury: everything open, no animation). Each new unlock plays
 * its nav animation once (`played`). Re-reads the profile when the tab becomes visible again.
 */
export function UnlockProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id ?? null
  const [local, setLocalState] = useState<Local>(emptyLocal)
  const [loaded, setLoaded] = useState(false)
  const [fresh, setFresh] = useState<Gated[]>([])
  const timers = useRef<number[]>([])

  /** Apply a change, keep the open set growing, save it, and start the animation for anything that just opened. */
  const commit = useCallback(
    (fn: (l: Local) => Local, aboutDone = false) => {
      setLocalState((l) => {
        const changed = fn(l)
        const stored = computeUnlocked({ aboutDone, seen: changed.seen, legacy: false, stored: changed.stored })
        const next = { ...changed, stored }
        if (uid) saveLocal(uid, next)
        return next
      })
    },
    [uid],
  )

  // Play the animation for each tab that opened and has not played yet (an existing user gets none).
  useEffect(() => {
    if (!uid || !loaded || local.legacy === true) return
    const newly = newlyUnlocked(local.stored, local.played).filter((k) => !fresh.includes(k))
    if (newly.length === 0) return
    const t = window.setTimeout(() => {
      setFresh((f) => f.filter((k) => !newly.includes(k)))
      commit((l) => ({ ...l, played: [...new Set([...l.played, ...newly])] }))
    }, POOF_MS)
    timers.current.push(t)
    // Start it on the next tick (not inside this effect's own state update).
    const s = window.setTimeout(() => setFresh((f) => [...new Set([...f, ...newly])]), 0)
    timers.current.push(s)
  }, [uid, loaded, local.legacy, local.stored, local.played, fresh, commit])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  useEffect(() => {
    if (!uid || !supabase) return
    let live = true
    const sb = supabase
    const run = async () => {
      const l = loadLocal(uid)
      const [p, legacy] = await Promise.all([
        sb.from('profiles').select('max_grade,days_per_week,train_days,height_cm,weight_kg,sex').eq('user_id', uid).maybeSingle(),
        l.legacy === null
          ? Promise.all(['training_plans', 'jobs', 'injuries'].map((t) => sb.from(t).select('id').limit(1))).then((rs) => (rs.some((r) => r.error) ? null : rs.some((r) => (r.data?.length ?? 0) > 0)))
          : Promise.resolve(l.legacy),
      ])
      if (!live) return
      const about = !p.error && isAboutComplete((p.data as ProfileRow | null) ?? null, TRAIN_DAYS_ON)
      // An existing user: everything open and every animation counted as played. A failed check stays unknown (null).
      commit(() => ({ ...l, legacy, ...(legacy === true ? { played: [...GATED] } : {}) }), about)
      setLoaded(true)
    }
    void run()
    const again = () => document.visibilityState === 'visible' && void run()
    document.addEventListener('visibilitychange', again)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', again)
    }
  }, [uid, commit])

  const legacy = local.legacy === true
  const unlocked = useMemo(() => computeUnlocked({ aboutDone: false, seen: local.seen, legacy, stored: local.stored }), [local.seen, local.stored, legacy])
  const markSeen = useCallback((k: Gated) => commit((l) => (l.seen[k] ? l : { ...l, seen: { ...l.seen, [k]: true } })), [commit])
  const reportProfile = useCallback((row: ProfileRow) => commit((l) => l, isAboutComplete(row, TRAIN_DAYS_ON)), [commit])
  const dot = useMemo(() => {
    const d = noFlags()
    if (!legacy) for (const k of GATED) d[k] = unlocked[k] && !local.seen[k] && !fresh.includes(k)
    return d
  }, [legacy, unlocked, local.seen, fresh])
  const value = useMemo(() => ({ loaded, unlocked, seen: local.seen, fresh, dot, markSeen, reportProfile }), [loaded, unlocked, local.seen, fresh, dot, markSeen, reportProfile])
  return <UnlockContext.Provider value={value}>{children}</UnlockContext.Provider>
}
