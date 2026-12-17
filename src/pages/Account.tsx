import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ClimbingProfile } from '../components/ClimbingProfile'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { NotifySetting } from '../components/ReadyNotice'
import { logEvent } from '../lib/analytics'
import { makePlan } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Plan } from '../lib/plan'
import { profileReady } from '../lib/profile'
import { requireSupabase } from '../lib/supabase'

/**
 * Profile `/account` (2026-12-17; the rightmost tab): the climbing profile inline (Climbing, Body type, Strength with
 * the estimated boulder grade), then the Google name and email (read-only), the ready notification, Give feedback and
 * Sign out. Saving rebuilds the training plan (POST /plans) when there is a grade or training days; this is also how a
 * new user gets a first plan. Injuries are in Recovery.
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
  const [note, setNote] = useState<ReactNode>('Saved.')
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
      <ClimbingProfile
        uid={uid}
        submitLabel="Save"
        busyLabel="Saving…"
        strength={plan?.strength}
        estimate={plan?.grade_estimate}
        done={note}
        onSaved={async (row) => {
          if (!profileReady(row)) {
            setNote('Saved. Add your grade or days a week to get a training plan.')
            return
          }
          // v1.39: the save queues a rebuild by itself; POST /plans shows it at once. If that fails, the rebuild still
          // lands within a minute (the Plan page picks it up over Realtime).
          try {
            const { plan: built } = await makePlan(session!.access_token)
            logEvent('plan_made', { status: built.status, days: built.days_per_week, source: built.text_source })
            setPlan(built)
            setNote(
              <>
                Saved. Your plan is up to date. <Link to="/plan">See your plan</Link>
              </>,
            )
          } catch {
            setNote('Saved. Your plan updates within a minute.')
          }
        }}
      />
      <section className="card account-card" aria-label="Your Google account">
        {name && <p className="account-name">{name}</p>}
        <p className="muted">{user.email}</p>
        <p className="muted small">From your Google account.</p>
      </section>
      <section className="card account-card" aria-label="Settings">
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
      </section>
      <div className="account-signout">
        <button type="button" className="btn ghost small" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
      {feedback && <FeatureRequestSheet kind="app" onClose={() => setFeedback(false)} />}
    </div>
  )
}
