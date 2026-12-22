import { PageTitle } from '../components/PageTitle'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ClimbingProfile } from '../components/ClimbingProfile'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { NotifySetting } from '../components/ReadyNotice'
import { logEvent } from '../lib/analytics'
import { makePlan, scoreStrength } from '../lib/api'
import { useAuth } from '../lib/auth'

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
  const section = useParams().section // /account = the index; /account/about and /account/<strength area> = one section's page
  useEffect(() => {
    document.title = 'Profile · Sendsei'
    return () => {
      document.title = 'Sendsei'
    }
  }, [])
  return (
    <div className="stack account-page">
      {!section && <PageTitle title="Profile" />}
      <ClimbingProfile
        uid={uid}
        section={section}
        onScore={(signal, body) => scoreStrength(session!.access_token, signal, body)}
        onRebuild={async () => {
          // Runs once, when the user leaves this page with a changed plan input. v1.39: a profile change also queues a rebuild
          // on the server; POST /plans shows it at once. If this fails, the rebuild still lands within a minute (the Plan
          // page picks it up over Realtime).
          const { plan: built } = await makePlan(session!.access_token)
          logEvent('plan_made', { status: built.status, days: built.days_per_week, source: built.text_source })
        }}
      />
      {!section && (
      <section className="card account-card account-list" aria-label="Settings">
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
          <div>
            {name && <p className="account-row-title">{name}</p>}
            <p className="muted small">{user.email} · from your Google account</p>
          </div>
          <button type="button" className="btn ghost small" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </section>
      )}
      {feedback && <FeatureRequestSheet kind="app" onClose={() => setFeedback(false)} />}
    </div>
  )
}
