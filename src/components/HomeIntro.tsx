import { useEffect, useRef, useState } from 'react'
import { INTRO_FADE_MS, INTRO_MS } from '../lib/homeIntro'
import { SenseiIntro } from './sensei/SenseiFall'

/**
 * Homepage intro (2026-12-01), over the feed frame (same box, page background): one continuous scene (SenseiIntro,
 * 2.5 s: climb, slip, land), then the layer fades out (750 ms) onto the first clip, which loaded underneath. A tap,
 * click, wheel or key skips it at once (that input does not also move the feed). The rest of the page stays usable.
 */
export function HomeIntro({ onDone }: { onDone: () => void }) {
  const [out, setOut] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })

  // Backstop on the wall clock: the scene's own clock runs on animation frames, which a throttled tab slows down.
  useEffect(() => {
    const t = window.setTimeout(() => setOut(true), INTRO_MS + 250)
    return () => window.clearTimeout(t)
  }, [])
  useEffect(() => {
    if (!out) return
    const t = window.setTimeout(() => doneRef.current(), INTRO_FADE_MS)
    return () => window.clearTimeout(t)
  }, [out])

  // Skip: wheel on the intro (native, so the feed's own wheel listener on the frame never sees it) and any key.
  useEffect(() => {
    const el = ref.current!
    const skip = () => doneRef.current()
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      e.stopPropagation()
      skip()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.key === 'Tab' || e.key === 'Shift') return
      if ((e.target as HTMLElement).closest?.('input, textarea, select, dialog') || document.querySelector('dialog[open]')) return
      // Feed keys only skip; they do not also move to the next clip.
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' '].includes(e.key)) {
        e.preventDefault()
        e.stopPropagation()
      }
      skip()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey, true)
    return () => {
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])

  return (
    <div
      ref={ref}
      className={'home-intro' + (out ? ' out' : '')}
      aria-hidden="true"
      onPointerDown={(e) => {
        e.stopPropagation() // not a feed drag
        doneRef.current()
      }}
    >
      <SenseiIntro className="intro-scene" onEnd={() => setOut(true)} />
    </div>
  )
}
