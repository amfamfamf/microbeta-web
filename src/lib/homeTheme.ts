import { useEffect } from 'react'

/**
 * The signed-out homepage is always dark ("Night ice"): while it is shown, <html> gets `data-theme="dark"` (the dark
 * theme tokens, whatever the viewer's setting) and `data-home="dark"` (the homepage's own background and head
 * styles). Both are undone when the homepage unmounts, so the viewer's own theme comes back on every other page
 * (job, share, login).
 */
export function useDarkHome(on: boolean): void {
  useEffect(() => {
    if (!on) return
    const root = document.documentElement
    const prevTheme = root.getAttribute('data-theme')
    root.setAttribute('data-theme', 'dark')
    root.setAttribute('data-home', 'dark')
    return () => {
      if (prevTheme === null) root.removeAttribute('data-theme')
      else root.setAttribute('data-theme', prevTheme)
      root.removeAttribute('data-home')
    }
  }, [on])
}
