import { useEffect, useState } from 'react'
import { FeatureRequestSheet } from '../components/FeatureRequestSheet'
import { NotifySetting } from '../components/ReadyNotice'
import { useAuth } from '../lib/auth'

/**
 * Account `/account` (2026-12-01; replaces /profile, which redirects here): the Google name and email (read-only),
 * the ready notification, Give feedback and Sign out. The climbing profile is on the Training plan page; injuries
 * are in Recovery.
 */
export function Account() {
  const { session, signOut } = useAuth()
  const user = session!.user
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string }
  const name = meta.full_name || meta.name || null
  const [feedback, setFeedback] = useState(false)
  useEffect(() => {
    document.title = 'Account · Sendsei'
    return () => {
      document.title = 'Sendsei'
    }
  }, [])
  return (
    <div className="stack account-page">
      <h1>Account</h1>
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
      {feedback && (
        <FeatureRequestSheet kind="app" onClose={() => setFeedback(false)} />
      )}
    </div>
  )
}
