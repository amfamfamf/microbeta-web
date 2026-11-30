import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Full screen for the demo feed frame. Where the Fullscreen API works on an element (desktop, Android, iPad), the frame
 * itself goes full screen, so the overlays and swipes stay. iPhone Safari only allows full screen on a <video> (which
 * would lose the overlays), so there the frame becomes a fixed, full-viewport layer instead ("css" mode) and a history
 * entry is pushed, so the system back gesture exits it. Esc exits both (the browser handles it in "api" mode).
 * `onExit` runs after leaving "css" mode through history, so the page can restore its URL (`?clip=`).
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>, onExit?: () => void) {
  const [on, setOn] = useState(false)
  const mode = useRef<'api' | 'css' | null>(null)
  const onExitRef = useRef(onExit)
  useEffect(() => {
    onExitRef.current = onExit
  })

  const enterCss = useCallback(() => {
    mode.current = 'css'
    setOn(true)
    try {
      window.history.pushState(window.history.state, '', window.location.href)
    } catch {
      // No history entry: the button and Esc still exit.
    }
  }, [])

  const exit = useCallback(() => {
    if (mode.current === 'api') {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
      else {
        mode.current = null
        setOn(false)
      }
    } else if (mode.current === 'css') {
      window.history.back() // popstate (below) leaves css mode
    }
  }, [])

  const enter = useCallback(() => {
    const el = ref.current
    if (!el || mode.current) return
    if (document.fullscreenEnabled && typeof el.requestFullscreen === 'function') {
      mode.current = 'api'
      // Some embedded browsers (in-app webviews, the desktop app's pane) never settle the request: after 800 ms use the
      // CSS layer instead, and leave API full screen again if the request still succeeds later.
      let settled = false
      const timer = window.setTimeout(() => {
        if (settled) return
        settled = true
        enterCss()
      }, 800)
      el.requestFullscreen({ navigationUI: 'hide' }).then(
        () => {
          if (settled) {
            void document.exitFullscreen().catch(() => undefined)
            return
          }
          settled = true
          window.clearTimeout(timer)
          setOn(true)
        },
        () => {
          if (settled) return
          settled = true
          window.clearTimeout(timer)
          enterCss()
        },
      )
    } else enterCss()
  }, [ref, enterCss])

  const toggle = useCallback(() => (mode.current ? exit() : enter()), [enter, exit])

  useEffect(() => {
    // API mode: the browser left full screen (Esc, back gesture, our button).
    const onChange = () => {
      if (mode.current === 'api' && !document.fullscreenElement) {
        mode.current = null
        setOn(false)
      }
    }
    // CSS mode: back gesture or our history.back().
    const onPop = () => {
      if (mode.current !== 'css') return
      mode.current = null
      setOn(false)
      onExitRef.current?.()
    }
    // CSS mode: Esc (not while a sheet is open: Esc closes the sheet first).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || mode.current !== 'css' || document.querySelector('dialog[open]')) return
      e.preventDefault()
      exit()
    }
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
      if (mode.current === 'api' && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    }
  }, [exit])

  return { on, toggle }
}
