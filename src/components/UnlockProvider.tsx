import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getOnboarding, markOnboardingSeen, type Onboarding } from '../lib/api'
import { useAuth } from '../lib/auth'
import { TRAIN_DAYS_ON } from '../lib/flags'
import type { ProfileRow } from '../lib/profile'
import { supabase } from '../lib/supabase'
import { computeUnlocked, fromServer, GATED, isAboutComplete, newlyUnlocked, noFlags, type Gated } from '../lib/unlock'
import { UnlockContext } from '../lib/unlockContext'
import { emptyLocal, loadLocal, saveLocal, type Local } from '../lib/unlockStore'

const POOF_MS = 900

/**
 * Progressive onboarding state (see lib/unlock.ts). The backend (v1.62) owns it: `GET /onboarding` on load, when the tab
 * becomes visible again and after a profile save; `POST /onboarding/seen` when Recovery or Plan is viewed. The first read of a
 * visit is silent (everything already open counts as played: existing users and unlocks from another device get no animation);
 * an unlock that arrives later in the visit plays its nav animation once. `Local.stored` only grows.
 * If the backend cannot be reached, the old local rules apply (profile complete, pages viewed, existing-user check), so
 * nobody is locked out.
 */
export function UnlockProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id ?? null
  const [local, setLocalState] = useState<Local>(emptyLocal)
  const [loaded, setLoaded] = useState(false)
  /** Server unreachable and the existing-user check failed too: unknown, so fail open (show everything, no animation). */
  const [unknown, setUnknown] = useState(false)
  const [fresh, setFresh] = useState<Gated[]>([])
  const timers = useRef<number[]>([])
  const token = session?.access_token ?? null
  const tokenRef = useRef<string | null>(token)
  const localRef = useRef<Local>(local)
  /** 'server' once a GET /onboarding worked for this user; otherwise the local rules apply. */
  const mode = useRef<'server' | 'local'>('local')
  const synced = useRef(false)
  const marking = useRef(new Set<Gated>())
  useEffect(() => {
    tokenRef.current = token
    localRef.current = local
  })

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

  /** Take the backend's answer. The first one per visit is silent. Never closes a tab that was open. */
  const applyServer = useCallback(
    (o: Onboarding) => {
      const first = !synced.current
      synced.current = true
      mode.current = 'server'
      const srv = fromServer(o)
      commit((l) => {
        const open = { recovery: l.stored.recovery || srv.stored.recovery, plan: l.stored.plan || srv.stored.plan, climbs: l.stored.climbs || srv.stored.climbs }
        return {
          ...l,
          stored: open,
          seen: { recovery: srv.seen.recovery, plan: srv.seen.plan, climbs: l.seen.climbs || (first && open.climbs) },
          played: first ? [...new Set([...l.played, ...GATED.filter((k) => open[k])])] : l.played,
          legacy: false,
        }
      })
    },
    [commit],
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
    synced.current = false
    mode.current = 'local'
    const run = async () => {
      const l = loadLocal(uid)
      let o: Onboarding | null = null
      if (tokenRef.current) {
        try {
          o = await getOnboarding(tokenRef.current)
        } catch {
          o = null
        }
      }
      if (!live) return
      if (o) {
        applyServer(o)
        setUnknown(false)
        setLoaded(true)
        return
      }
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
      setUnknown(legacy === null)
      setLoaded(true)
    }
    void run()
    const again = () => document.visibilityState === 'visible' && void run()
    document.addEventListener('visibilitychange', again)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', again)
    }
  }, [uid, commit, applyServer])

  const legacy = local.legacy === true || unknown
  const unlocked = useMemo(() => computeUnlocked({ aboutDone: false, seen: local.seen, legacy, stored: local.stored }), [local.seen, local.stored, legacy])
  const markSeen = useCallback(
    (k: Gated) => {
      // Video analysis has no server mark, and without the server the page view is kept here.
      if (k === 'climbs' || mode.current !== 'server') {
        commit((l) => (l.seen[k] ? l : { ...l, seen: { ...l.seen, [k]: true } }))
        return
      }
      const t = tokenRef.current
      if (!t || localRef.current.seen[k] || marking.current.has(k)) return
      marking.current.add(k)
      // A 409 (still locked) or a network failure is ignored: the next visit tries again.
      markOnboardingSeen(t, k)
        .then(applyServer)
        .catch(() => {})
        .finally(() => marking.current.delete(k))
    },
    [commit, applyServer],
  )
  const reportProfile = useCallback(
    (row: ProfileRow) => {
      if (mode.current !== 'server') {
        commit((l) => l, isAboutComplete(row, TRAIN_DAYS_ON))
        return
      }
      // The backend opens Recovery when it sees About you complete; ask again after the save.
      const t = tokenRef.current
      if (!t || localRef.current.stored.recovery) return
      getOnboarding(t).then(applyServer).catch(() => {})
    },
    [commit, applyServer],
  )
  const dot = useMemo(() => {
    const d = noFlags()
    if (!legacy) for (const k of GATED) d[k] = unlocked[k] && !local.seen[k] && !fresh.includes(k)
    return d
  }, [legacy, unlocked, local.seen, fresh])
  const value = useMemo(() => ({ loaded, unlocked, seen: local.seen, fresh, dot, markSeen, reportProfile }), [loaded, unlocked, local.seen, fresh, dot, markSeen, reportProfile])
  return <UnlockContext.Provider value={value}>{children}</UnlockContext.Provider>
}
