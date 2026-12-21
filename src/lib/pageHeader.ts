import { useEffect, useSyncExternalStore, type ReactNode } from 'react'

/**
 * The signed-in page title lives in the floating top bar (components/AppBar), not in the page. A page registers it here with
 * `usePageHeader`; the page keeps a visually hidden <h1> so screen readers still get the heading. Pure store, node-tested.
 */
export interface PageHeader {
  title: string
  /** Sub-pages: the bar shows a back button that runs this. */
  onBack?: () => void
  backLabel?: string
  /** Small mark next to the title (the BETA text). */
  badge?: ReactNode
}

let current: PageHeader | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export const pageHeader = {
  get: () => current,
  subscribe(f: () => void) {
    subs.add(f)
    return () => void subs.delete(f)
  },
  set(h: PageHeader | null) {
    current = h
    emit()
  },
  /** Clear only if `h` is still the one on screen (a page that mounts first must not wipe the next page's header). */
  clear(h: PageHeader) {
    if (current === h) pageHeader.set(null)
  },
}

export const usePageHeaderValue = () => useSyncExternalStore(pageHeader.subscribe, pageHeader.get)

/** Register the page's header while it is mounted. */
export function usePageHeader(title: string, opts: Omit<PageHeader, 'title'> = {}, show = true) {
  const { onBack, backLabel, badge } = opts
  useEffect(() => {
    if (!show) return
    const h: PageHeader = { title, onBack, backLabel, badge }
    pageHeader.set(h)
    return () => pageHeader.clear(h)
  }, [title, onBack, backLabel, badge, show])
}
