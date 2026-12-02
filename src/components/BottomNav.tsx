import { Link, useLocation } from 'react-router-dom'
import { activeTab, TABS, type TabId } from '../lib/nav'

/** Line icons, 24 px, currentColor (the active tab takes the accent color from CSS). */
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
  // A bandage (an adhesive strip at 45°): injuries and recovery.
  recovery: () => (
    <svg {...ICON}>
      <rect x="2.6" y="8.2" width="18.8" height="7.6" rx="3.8" transform="rotate(-45 12 12)" />
      <circle cx="10.6" cy="12" r="0.6" fill="currentColor" />
      <circle cx="12" cy="10.6" r="0.6" fill="currentColor" />
      <circle cx="13.4" cy="12" r="0.6" fill="currentColor" />
      <circle cx="12" cy="13.4" r="0.6" fill="currentColor" />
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
 * Signed-in navigation (2026-12-01): My climbs, Training plan, Recovery, Account (`lib/nav`). Phones and tablets: fixed
 * to the bottom, icon-only tabs (each tab's name is its aria-label and tooltip). From 1024 px (`RAIL_MIN`): a left rail
 * with icons and labels (CSS). The active tab gets aria-current="page".
 */
export function BottomNav() {
  const { pathname } = useLocation()
  const on = activeTab(pathname)
  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map(({ id, to, label }) => {
        const Icon = ICONS[id]
        return (
          <Link key={id} to={to} className="bottom-nav-tab" aria-label={label} title={label} aria-current={on === id ? 'page' : undefined}>
            <Icon />
            <span className="nav-label" aria-hidden>
              {label}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
