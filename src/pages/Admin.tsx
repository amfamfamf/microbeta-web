import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorBox, Spinner } from '../components/Layout'
import {
  alertLabel,
  gpuTime,
  isAdmin,
  total,
  usd,
  when,
  type AdminAlert,
  type FailedJob,
  type GpuDay,
  type UsageRow,
  type UserLookup,
} from '../lib/admin'
import { rerunJob } from '../lib/api'
import { useAuth } from '../lib/auth'
import { requireSupabase } from '../lib/supabase'

const TABS = [
  ['overview', 'Overview'],
  ['failed', 'Failed jobs'],
  ['users', 'Users'],
] as const
type Tab = (typeof TABS)[number][0]

/** An RPC error in plain words (42501 = not an admin). */
function rpcMessage(err: { code?: string } | null): string {
  if (err?.code === '42501') return 'Your account is not an admin. Admin data stays hidden.'
  return 'We could not load this. Check your connection, then tap “Try again”.'
}

/** Runs one admin RPC; `nonce` re-runs it. */
function useRpc<T>(fn: string, args: Record<string, unknown> | null, nonce: number) {
  const [state, setState] = useState<{ data: T[] | null; error: string | null }>({ data: null, error: null })
  const key = JSON.stringify(args)
  useEffect(() => {
    if (args === null) return
    let live = true
    requireSupabase()
      .rpc(fn, args)
      .then(({ data, error }) => {
        if (live) setState(error ? { data: null, error: rpcMessage(error) } : { data: (data ?? []) as T[], error: null })
      })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `args`
  }, [fn, key, nonce])
  return state
}

/**
 * Admin dashboard `/admin` (contract v1.29 §4). Only for accounts whose JWT has `app_metadata.role = "admin"`; the
 * RPCs refuse everyone else too. Overview (alerts, GPU spend, usage), failed jobs (with Re-run), user lookup.
 */
export function Admin() {
  const { session } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'overview') as Tab
  if (!isAdmin(session?.user))
    return (
      <div className="card center-text empty-card">
        <h2>Admins only</h2>
        <p className="muted">This page is for Sendsei admins.</p>
        <Link to="/jobs" className="btn">
          Go to My climbs
        </Link>
      </div>
    )
  return (
    <div className="stack admin-page">
      <h1>Admin</h1>
      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={'chip' + (tab === t ? ' on' : '')} onClick={() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'failed' && <Failed token={session!.access_token} />}
      {tab === 'users' && <Users />}
    </div>
  )
}

function Overview() {
  const [nonce, setNonce] = useState(0)
  const alerts = useRpc<AdminAlert>('admin_alerts', { p_limit: 5 }, nonce)
  const gpu = useRpc<GpuDay>('admin_gpu_daily', { p_days: 14 }, nonce)
  const usage = useRpc<UsageRow>('admin_usage', { p_days: 30 }, nonce)
  const err = alerts.error ?? gpu.error ?? usage.error
  if (err) return <ErrorBox message={err} onRetry={() => setNonce((n) => n + 1)} />
  if (!alerts.data || !gpu.data || !usage.data) return <Spinner label="Loading…" />
  const days = [...gpu.data].sort((a, b) => b.day.localeCompare(a.day))
  const maxUsd = Math.max(0.0001, ...days.map((d) => d.gpu_usd ?? 0))
  return (
    <>
      {alerts.data.length > 0 && (
        <div className="banner warn" role="note">
          {alerts.data.map((a) => (
            <p key={a.id}>
              {alertLabel(a.kind)} on {a.day}: {a.kind === 'gpu_budget' ? `${usd(a.value)} (limit ${usd(a.threshold)})` : `${a.value} (limit ${a.threshold})`}
            </p>
          ))}
        </div>
      )}

      <section className="card admin-section" aria-labelledby="ad-gpu">
        <h2 id="ad-gpu">GPU, last 14 days</h2>
        <div className="admin-stats">
          <Stat label="Cost" value={usd(total(days, (d) => d.gpu_usd))} />
          <Stat label="GPU time" value={gpuTime(total(days, (d) => d.gpu_seconds))} />
          <Stat label="Jobs" value={String(total(days, (d) => d.jobs))} />
        </div>
        {days.length === 0 ? (
          <p className="muted small">No GPU use in the last 14 days.</p>
        ) : (
          <ul className="admin-days">
            {days.map((d) => (
              <li key={d.day}>
                <span className="admin-day">{d.day.slice(5)}</span>
                <span className="admin-bar" aria-hidden>
                  {(d.gpu_usd ?? 0) > 0 && <span style={{ width: `${((d.gpu_usd ?? 0) / maxUsd) * 100}%` }} />}
                </span>
                <span className="admin-num">{usd(d.gpu_usd)}</span>
                <span className="admin-num muted">{d.jobs === 1 ? '1 job' : `${d.jobs} jobs`}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">Days are UTC.</p>
      </section>

      <section className="card admin-section" aria-labelledby="ad-usage">
        <h2 id="ad-usage">Usage, last 30 days</h2>
        {usage.data.length === 0 ? (
          <p className="muted small">No jobs in the last 30 days.</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Jobs</th>
                <th scope="col">Failed</th>
                <th scope="col">GPU</th>
              </tr>
            </thead>
            <tbody>
              {usage.data.map((u) => (
                <tr key={u.user_id}>
                  <td className="admin-email" title={u.email ?? u.user_id}>
                    {u.email ?? u.user_id.slice(0, 8)}
                  </td>
                  <td>{u.jobs}</td>
                  <td className={u.failed ? 'err-text' : undefined}>{u.failed}</td>
                  <td>{usd(u.gpu_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="admin-stat">
      <span className="muted small">{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function Failed({ token }: { token: string }) {
  const [nonce, setNonce] = useState(0)
  const { data, error } = useRpc<FailedJob>('admin_failed_jobs', {}, nonce)
  const [rerun, setRerun] = useState<Record<string, { busy?: boolean; ok?: boolean; error?: string }>>({})
  if (error) return <ErrorBox message={error} onRetry={() => setNonce((n) => n + 1)} />
  if (!data) return <Spinner label="Loading failed jobs…" />
  const go = async (id: string) => {
    setRerun((r) => ({ ...r, [id]: { busy: true } }))
    try {
      await rerunJob(id, token)
      setRerun((r) => ({ ...r, [id]: { ok: true } }))
    } catch (e) {
      setRerun((r) => ({ ...r, [id]: { error: e instanceof Error ? e.message : 'Something went wrong.' } }))
    }
  }
  return (
    <section className="admin-section" aria-labelledby="ad-failed">
      <h2 id="ad-failed">Failed jobs, last 7 days ({data.length})</h2>
      {data.length === 0 && <p className="muted">No failed jobs. 🎉</p>}
      <ol className="admin-jobs">
        {data.map((j) => {
          const r = rerun[j.job_id] ?? {}
          return (
            <li key={j.job_id} className="card admin-job">
              <div className="admin-job-head">
                <span className="admin-email" title={j.email ?? j.user_id}>
                  {j.email ?? j.user_id.slice(0, 8)}
                </span>
                <span className="muted small">{when(j.updated_at)}</span>
              </div>
              <p className="admin-error">{j.error || 'No error message.'}</p>
              <p className="muted small admin-mono">
                {j.job_id.slice(0, 8)}
                {j.duration_s != null && ` · ran ${gpuTime(j.duration_s)}`}
                {j.group_id && ' · in a group'}
              </p>
              <div className="admin-job-actions">
                <button type="button" className="btn small ghost" onClick={() => go(j.job_id)} disabled={r.busy || r.ok}>
                  {r.busy ? 'Starting…' : r.ok ? 'Re-running' : 'Re-run'}
                </button>
                <span className="small" role="status" aria-live="polite">
                  {r.ok && <span className="ok">Queued. It does not count toward the user’s limits.</span>}
                  {r.error && <span className="err">{r.error}</span>}
                </span>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Users() {
  const [email, setEmail] = useState('')
  const [query, setQuery] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const { data, error } = useRpc<UserLookup>('admin_user_lookup', query === null ? null : { p_email: query }, nonce)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const q = email.trim().toLowerCase()
    if (!q) return
    if (q === query) setNonce((n) => n + 1)
    else setQuery(q)
  }
  const u = data?.[0]
  return (
    <section className="card admin-section" aria-labelledby="ad-users">
      <h2 id="ad-users">Find a user</h2>
      <form className="admin-search" onSubmit={submit}>
        <label className="field-label" htmlFor="ad-email">
          Email address
        </label>
        <div className="admin-search-row">
          <input id="ad-email" type="email" className="profile-input" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" className="btn">
            Look up
          </button>
        </div>
      </form>
      {query !== null && error && <ErrorBox message={error} onRetry={() => setNonce((n) => n + 1)} />}
      {query !== null && !error && !data && <Spinner label="Looking up…" />}
      {query !== null && data && !u && <p className="muted">No account with that email address.</p>}
      {u && (
        <dl className="admin-user">
          <Row k="Email" v={u.email} />
          <Row k="Joined" v={when(u.created_at)} />
          <Row k="Last sign-in" v={when(u.last_sign_in_at)} />
          <Row k="Invited" v={u.invited ? 'Yes' : 'No'} />
          <Row k="Admin" v={u.is_admin ? 'Yes' : 'No'} />
          <Row k="Jobs" v={`${u.jobs_total} (${u.jobs_ready} ready, ${u.jobs_failed} failed)`} />
          <Row k="Jobs, 30 days" v={String(u.jobs_30d)} />
          <Row k="Last job" v={when(u.last_job_at)} />
          <Row k="Free videos used" v={u.free_uploads_used == null ? '–' : `${u.free_uploads_used} of 60`} />
          <Row k="User id" v={u.user_id} mono />
        </dl>
      )}
    </section>
  )
}

const Row = ({ k, v, mono }: { k: string; v: string; mono?: boolean }) => (
  <div>
    <dt className="muted small">{k}</dt>
    <dd className={mono ? 'admin-mono' : undefined}>{v}</dd>
  </div>
)
