// DEV only. An in-memory stand-in for Supabase (`profiles` table) and the Modal API, used by /dev/start.
// Nothing here touches the network. All values are obviously fake.
import type { SupabaseClient } from '@supabase/supabase-js'
import { API_URL } from '../lib/env'
import type { GradeEstimate, Plan, StrengthGrade } from '../lib/plan'
import type { ProfileRow } from '../lib/profile'

export const FAKE_UID = 'dev-fake-user'
export const FAKE_TOKEN = 'dev-fake-token'

type Row = Record<string, unknown>
export type Tables = Record<string, Row[]>

export function createFakeSupabase(tables: Tables): SupabaseClient {
  const from = (name: string) => {
    let op: 'select' | 'upsert' = 'select'
    let payload: Row = {}
    const filters: [string, unknown][] = []
    let one = false
    const run = () => {
      const rows = (tables[name] ??= [])
      if (op === 'upsert') {
        const i = rows.findIndex((r) => r.user_id === payload.user_id)
        if (i >= 0) rows[i] = { ...rows[i], ...payload }
        else rows.push({ ...payload })
        return { data: null, error: null }
      }
      const hit = rows.filter((r) => filters.every(([k, v]) => r[k] === v))
      return { data: one ? (hit[0] ?? null) : hit, error: null }
    }
    const b = {
      select: () => b,
      eq: (k: string, v: unknown) => (filters.push([k, v]), b),
      order: () => b,
      limit: () => b,
      // Filters the demo screens use but the onboarding fake does not need: accepted, ignored (the tables are tiny).
      in: () => b,
      neq: () => b,
      gte: () => b,
      lte: () => b,
      is: () => b,
      not: () => b,
      range: () => b,
      maybeSingle: () => ((one = true), b),
      single: () => ((one = true), b),
      upsert: (p: Row) => ((op = 'upsert'), (payload = p), b),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    }
    return b
  }
  return { from, auth: { getSession: async () => ({ data: { session: null } }) } } as unknown as SupabaseClient
}

const GRADES: StrengthGrade[] = [
  { test: 'pullup_1rm_added_kg', value: 20, grade: 'V5', percentile: 55, gap: false, target_for_your_grade: 15 },
  { test: 'finger_1rm_added_kg', value: 10, grade: 'V3', percentile: 40, gap: true, target_for_your_grade: 25, next_grade: 'V4', next_target: 1.3 },
]
const ESTIMATE: GradeEstimate = {
  grade: 'V4',
  score: 48,
  areas_rated: 2,
  areas_total: 4,
  areas: [
    { area: 'general', weight: 1, grade: 'V5', score: 55, tests: ['pullup_1rm_added_kg'] },
    { area: 'max', weight: 1, grade: 'V3', score: 40, tests: ['finger_1rm_added_kg'] },
  ],
  limiter: { area: 'max', grade: 'V3', score: 40, tests: ['finger_1rm_added_kg'] },
}
const PLAN: Plan = {
  version: 1,
  status: 'full',
  days_per_week: 3,
  sessions: [],
  focus: [],
  gaps: [],
  excluded: [],
  see_physio: [],
  text_source: 'template',
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Replace window.fetch: Modal API calls get fixtures, everything else goes to the real fetch. Returns the restore function. */
export function installFakeApi(tables: Tables, fixed?: { strength: StrengthGrade[]; estimate: GradeEstimate }): () => void {
  const real = window.fetch
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = (API_URL && url.startsWith(API_URL) ? url.slice(API_URL.length) : url).split('?')[0]
    const known = path === '/strength/score' || path === '/plans'
    if (!known && !(API_URL && url.startsWith(API_URL))) return real(input, init)
    if (method === 'POST' && path === '/strength/score') {
      const t = (tables.profiles?.[0] as Partial<ProfileRow> | undefined)?.strength_tests
      const any = !!t && Object.values(t).some((v) => v != null)
      return json(200, any ? { strength: fixed?.strength ?? GRADES, grade_estimate: fixed?.estimate ?? ESTIMATE } : { strength: [], grade_estimate: null })
    }
    if (method === 'POST' && path === '/plans') return json(200, { plan_id: 'dev-fake-plan', plan: PLAN })
    return json(404, { detail: 'Not available in dev fake mode.' })
  }
  return () => {
    window.fetch = real
  }
}

/** The starting rows for `?as=returning` and `?injury=1`. */
export function seedTables(returning: boolean, injury: boolean): Tables {
  const base: Partial<ProfileRow> =
    returning
      ? {
          height_cm: 178,
          weight_kg: 70,
          wingspan_cm: 180,
          max_grade: 'V5',
          days_per_week: 3,
          strength_tests: { pullup_1rm_added_kg: 20, finger_1rm_added_kg: 10 },
        }
      : {}
  if (!returning && !injury) return { profiles: [] }
  const row = {
    user_id: FAKE_UID,
    height_cm: null,
    weight_kg: null,
    wingspan_cm: null,
    max_grade: null,
    days_per_week: null,
    strength_tests: null,
    ...base,
    injuries: injury ? [{ area: 'finger', side: 'right', status: 'current', severity: 'mild', note: 'Dev fake injury' }] : [],
  }
  return { profiles: [row] }
}
