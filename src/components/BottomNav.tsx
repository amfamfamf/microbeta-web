import { Link, useLocation } from 'react-router-dom'

/** Line icons, 24 px, currentColor (the active tab takes the accent color from CSS). */
const ICON = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

function ClimbsIcon() {
  // A play button in a frame: the list of climb videos.
  return (
    <svg {...ICON}>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M10 9.2v5.6l4.6-2.8z" fill="currentColor" />
    </svg>
  )
}

function PlanIcon() {
  // A calendar: the week of sessions.
  return (
    <svg {...ICON}>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4M8 14h3M8 17h6" />
    </svg>
  )
}

function ProfileIcon() {
  return (
    <svg {...ICON}>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" />
    </svg>
  )
}

const TABS: { to: string; also?: RegExp; label: string; Icon: () => React.JSX.Element }[] = [
  // Upload (/groups/new) starts from My climbs, so that tab stays active there.
  { to: '/jobs', also: /^\/groups\//, label: 'My climbs', Icon: ClimbsIcon },
  { to: '/plan', label: 'Training plan', Icon: PlanIcon },
  { to: '/profile', label: 'Profile', Icon: ProfileIcon },
]

/**
 * Signed-in navigation (2026-12-01): fixed to the bottom of the screen, three icon-only tabs (2026-12-01: no visible
 * labels; each tab's name is its aria-label and tooltip). Replaces the signed-in top bar and its Account menu. The
 * active tab gets aria-current="page".
 */
export function BottomNav() {
  const { pathname } = useLocation()
  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map(({ to, also, label, Icon }) => (
        <Link
          key={to}
          to={to}
          className="bottom-nav-tab"
          aria-label={label}
          title={label}
          aria-current={pathname === to || also?.test(pathname) ? 'page' : undefined}
        >
          <Icon />
        </Link>
      ))}
    </nav>
  )
}
