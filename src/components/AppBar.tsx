import { usePageHeaderValue } from '../lib/pageHeader'

/**
 * Sub-pages: a floating 44 px circular glass Back button at the top left (inset 12 px + safe area), fixed while the page
 * scrolls. There is no bar: the page's title is an ordinary heading in the content (see PageTitle). Nothing renders when the
 * page has no back action.
 */
export function AppBar() {
  const h = usePageHeaderValue()
  if (!h?.onBack) return null
  return (
    <button type="button" className="back-fab glass" aria-label={h.backLabel ?? 'Back'} onClick={h.onBack}>
      <span className="back-arrow" aria-hidden />
    </button>
  )
}
