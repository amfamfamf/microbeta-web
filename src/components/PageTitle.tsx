import { useEffect } from 'react'
import { usePageHeader, type PageHeader } from '../lib/pageHeader'

/** Keeps the page title for screen readers (hidden <h1>, document.title); with a back button it also fills the floating top bar. Keeps a visually hidden <h1> so screen readers still get the heading. */
/** The bar shows only where it carries something (a back button). A tab page's name is already in the nav, so no bar there. */
export function PageTitle({ title, ...opts }: PageHeader) {
  usePageHeader(title, opts, !!opts.onBack)
  useEffect(() => {
    document.title = `${title} · Sendsei`
    return () => {
      document.title = 'Sendsei'
    }
  }, [title])
  return <h1 className="sr-only">{title}</h1>
}
