import { useState, type CSSProperties } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { activeTab, tabIndex, TABS, type TabId } from '../lib/nav'

/** Line icons, 24 px, currentColor (colour from CSS). */
const ICON = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

const ICONS: Record<TabId, () => React.JSX.Element> = {
  // A play button in a frame: the list of climb videos.
  climbs: () => (
    <svg {...ICON}>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M10 9.2v5.6l4.6-2.8z" fill="currentColor" />
    </svg>
  ),
  // A calendar: the week of sessions.
  plan: () => (
    <svg {...ICON}>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4M8 14h3M8 17h6" />
    </svg>
  ),
  // A medical cross ("+", as on a hospital sign): injuries and recovery.
  recovery: () => (
    <svg {...ICON}>
      <path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z" />
    </svg>
  ),
  // A person: the account.
  account: () => (
    <svg {...ICON}>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" />
    </svg>
  ),
}

/**
 * Signed-in navigation (2026-12-01): Video analysis, Training plan, Recovery, Account (`lib/nav`). Phones and tablets: fixed
 * to the bottom, icon-only tabs (each tab's name is its aria-label and tooltip). From 1024 px (`RAIL_MIN`): a left rail
 * with icons and labels (CSS). The active tab gets aria-current="page".
 */
export function BottomNav() {
  const { pathname } = useLocation()
  const on = activeTab(pathname)
  const idx = tabIndex(pathname)
  // The bubble slides to the active tab (a transform transition, so a second change mid-move redirects it). Its inner pill
  // squashes on every change of tab (route change, tap, Back): `bump` re-keys it so the animation restarts; none on first paint.
  const [prev, setPrev] = useState(idx)
  const [bump, setBump] = useState(0)
  if (prev !== idx) {
    setPrev(idx)
    setBump((b) => b + 1)
  }
  return (
    <nav className="bottom-nav glass" aria-label="Main" style={{ '--n': TABS.length, '--i': Math.max(idx, 0) } as CSSProperties}>
      <span className={'nav-bubble' + (idx < 0 ? ' off' : '')} aria-hidden="true">
        <span key={bump} className={'nav-bubble-in' + (bump > 0 ? ' moving' : '')} />
      </span>
      {TABS.map(({ id, to, label, short }) => {
        const Icon = ICONS[id]
        return (
          <Link key={id} to={to} className="bottom-nav-tab" aria-label={label} title={label} aria-current={on === id ? 'page' : undefined}>
            <Icon />
            <span className="nav-label" aria-hidden>
              {short}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
