import { useEffect } from 'react'
import { usePageHeader, type PageHeader } from '../lib/pageHeader'

/**
 * The page's <h1> and `document.title`. A sub-page (with `onBack`) also gets the floating glass Back button, and its title is
 * a visible heading in the content, starting 56 px from the left edge so it sits next to the button. A tab page's h1 is
 * visually hidden (the nav label names it). `heading` shows the title in the content even without a Back button.
 */
export function PageTitle({ title, heading, ...opts }: PageHeader & { heading?: boolean }) {
  usePageHeader(title, opts, !!opts.onBack)
  useEffect(() => {
    document.title = `${title} · Sendsei`
    return () => {
      document.title = 'Sendsei'
    }
  }, [title])
  const visible = !!opts.onBack || heading
  return <h1 className={visible ? 'page-heading' + (opts.onBack ? ' with-back' : '') : 'sr-only'}>{title}</h1>
}
