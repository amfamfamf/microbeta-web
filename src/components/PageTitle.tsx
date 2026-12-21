import { useEffect } from 'react'
import { usePageHeader, type PageHeader } from '../lib/pageHeader'

/** Puts the page title in the floating top bar and keeps a visually hidden <h1> so screen readers still get the heading. */
export function PageTitle({ title, ...opts }: PageHeader) {
  usePageHeader(title, opts)
  useEffect(() => {
    document.title = `${title} · Sendsei`
    return () => {
      document.title = 'Sendsei'
    }
  }, [title])
  return <h1 className="sr-only">{title}</h1>
}
