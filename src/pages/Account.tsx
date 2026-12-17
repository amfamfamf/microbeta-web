import { useEffect, useState } from 'react'
import { ClimbingProfile } from '../components/ClimbingProfile'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { NotifySetting } from '../components/ReadyNotice'
import { logEvent } from '../lib/analytics'
import { makePlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Plan } from '../lib/plan'
import { requireSupabase } from '../lib/supabase'

/**
 * Profile `/account` (2026-12-17; the rightmost tab): the climbing profile inline (Climbing, Body type, Strength with
 * the estimated boulder grade up top), then one settings list: the Google name and email (read-only), the ready
 * notification, Give feedback and Sign out. The profile autosaves (no Save button); once the inputs settle the training plan is rebuilt (POST /plans) when
 * there is a grade or training days, which is also how a new user gets a first plan. Injuries are in Recovery.
 */
export function Account() {
  const { session, signOut } = useAuth()
  const user = session!.user
  const uid = user.id
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string }
  const name = meta.full_name || meta.name || null
  const [feedback, setFeedback] = useState(false)
  /** The newest plan: its `strength` badges and `grade_estimate` show in the Strength card. */
  const [plan, setPlan] = useState<Plan | null>(null)
  useEffect(() => {
    document.title = 'Profile · Sendsei'
    return () => {
      document.title = 'Sendsei'
    }
  }, [])
  useEffect(() => {
    let live = true
    requireSupabase()
      .from('training_plans')
      .select('plan')
      .order('created_at', { ascending: false })
      .limit(1)
      .then((t) => {
        const p = (t.data ?? [])[0] as { plan: Plan } | undefined
        if (live && p?.plan) setPlan(p.plan)
      })
    return () => {
      live = false
    }
  }, [uid])
  return (
    <div className="stack account-page">
      <h1>Profile</h1>
      <p className="muted account-sub">We compare you with other climbers and tailor your plan to reach your next grade.</p>
      <ClimbingProfile
        uid={uid}
        strength={plan?.strength}
        estimate={plan?.grade_estimate}
        onRebuild={async () => {
          // v1.39: a profile change queues a rebuild by itself; POST /plans shows it at once. If this fails, the rebuild
          // still lands within a minute (the Plan page picks it up over Realtime).
          const { plan: built } = await makePlan(session!.access_token)
          logEvent('plan_made', { status: built.status, days: built.days_per_week, source: built.text_source })
          setPlan(built)
        }}
      />
      <section className="card account-card account-list" aria-label="Settings">
        <div className="account-row">
          <div>
            {name && <p className="account-row-title">{name}</p>}
            <p className="muted small">{user.email} · from your Google account</p>
          </div>
        </div>
        <NotifySetting />
        <div className="account-row">
          <div>
            <p className="account-row-title">Feedback</p>
            <p className="muted small">Tell us what to make better.</p>
          </div>
          <button type="button" className="btn small ghost" aria-haspopup="dialog" onClick={() => setFeedback(true)}>
            Give feedback
          </button>
        </div>
        <div className="account-row">
          <button type="button" className="btn ghost small" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </section>
      {feedback && <FeatureRequestSheet kind="app" onClose={() => setFeedback(false)} />}
    </div>
  )
}
