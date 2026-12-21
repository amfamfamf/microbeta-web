import { usePageHeaderValue } from '../lib/pageHeader'

/**
 * Signed-in floating glass top bar: the compact page title, and a back button on sub-pages. The page's own <h1> is
 * visually hidden, so this bar is not a second heading (a <p>). Renders nothing until a page registers a header.
 */
export function AppBar() {
  const h = usePageHeaderValue()
  if (!h) return null
  return (
    <header className="appbar glass">
      {h.onBack && (
        <button type="button" className="back-btn" aria-label={h.backLabel ?? 'Back'} onClick={h.onBack}>
          <span className="back-arrow" aria-hidden />
        </button>
      )}
      <p className="appbar-title">{h.title}</p>
      {h.badge}
    </header>
  )
}
