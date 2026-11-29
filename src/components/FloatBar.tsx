import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

const BackIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
)

/**
 * Floating controls on result pages (job, share, demo clip): back on the left, actions (share, ⋯) on the right.
 * Fixed, frosted pills, so they stay visible over the video and the page while it scrolls. Layout leaves room at the
 * top of these pages (`.page.has-float`) and hides the app bar there.
 */
export function FloatBar({ back, children }: { back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <div className="float-bar">
      {back && (
        <Link to={back.to} className="float-btn" aria-label={back.label} title={back.label}>
          <BackIcon />
        </Link>
      )}
      {children && <div className="float-actions">{children}</div>}
    </div>
  )
}
