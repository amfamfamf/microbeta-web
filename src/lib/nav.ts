/**
 * Signed-in navigation (2026-12-01): four places. Phones: the bottom nav (icons only, each named by aria-label and
 * title). From RAIL_MIN px: a left rail with icons and labels. Pure, node-tested.
 */
export type TabId = 'climbs' | 'plan' | 'recovery' | 'account'

export const TABS: { id: TabId; to: string; label: string; /** The active tab's visible name in the nav (short, so it fits one slot at 13 px). */ short: string; also?: RegExp }[] = [
  // Upload (/groups/new) starts from Video analysis, so that tab stays active there.
  { id: 'climbs', to: '/jobs', label: 'Video analysis', short: 'Videos', also: /^\/groups\// },
  { id: 'plan', to: '/plan', label: 'Training plan', short: 'Plan' },
  { id: 'recovery', to: '/recovery', label: 'Recovery plan', short: 'Recovery' },
  { id: 'account', to: '/account', label: 'Profile', short: 'Profile' },
]

/** Width from which the nav is a left rail with labels (CSS uses the same number). */
export const RAIL_MIN = 1024

/** The tab a path belongs to, or null (a page outside the four, e.g. a full-screen player). */
export function activeTab(pathname: string): TabId | null {
  for (const t of TABS) if (pathname === t.to || pathname.startsWith(t.to + '/') || t.also?.test(pathname)) return t.id
  return null
}

/** The position of the active tab in `TABS` (the bubble's slot), or -1 when the page is outside the four. Derived from the route, so a deep link or Back moves it too. */
export function tabIndex(pathname: string): number {
  const id = activeTab(pathname)
  return id === null ? -1 : TABS.findIndex((t) => t.id === id)
}
