import { useEffect, useRef, useState } from 'react'
import { FALL_FROM, FALL_TO, INTRO_CLIMB_MS, INTRO_FADE_MS, INTRO_FALL_MS } from '../lib/homeIntro'
import { SenseiClimb } from './sensei/SenseiClimb'
import { SenseiFall } from './sensei/SenseiFall'

/**
 * Homepage intro (2026-12-01), over the feed frame (same box, page background): the sensei climbs (~2 s), then slips
 * and lands (~1 s), then the layer fades out (250 ms) onto the first clip, which loaded underneath. A tap, click,
 * wheel or key skips it at once (that input does not also move the feed). The rest of the page stays usable.
 */
export function HomeIntro({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'climb' | 'fall' | 'out'>('climb')
  const ref = useRef<HTMLDivElement>(null)
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })

  useEffect(() => {
    const t = window.setTimeout(() => setPhase('fall'), INTRO_CLIMB_MS)
    return () => window.clearTimeout(t)
  }, [])
  // Backstop on the wall clock: the fall's own clock runs on animation frames, which a throttled tab slows down.
  useEffect(() => {
    if (phase !== 'fall') return
    const t = window.setTimeout(() => setPhase('out'), INTRO_FALL_MS + 300)
    return () => window.clearTimeout(t)
  }, [phase])
  useEffect(() => {
    if (phase !== 'out') return
    const t = window.setTimeout(() => doneRef.current(), INTRO_FADE_MS)
    return () => window.clearTimeout(t)
  }, [phase])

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
      className={'home-intro' + (phase === 'out' ? ' out' : '')}
      aria-hidden="true"
      onPointerDown={(e) => {
        e.stopPropagation() // not a feed drag
        doneRef.current()
      }}
    >
      <SenseiClimb className={'intro-scene' + (phase === 'climb' ? '' : ' gone')} />
      {phase !== 'climb' && (
        <SenseiFall className="intro-scene" from={FALL_FROM} to={FALL_TO} onEnd={() => setPhase('out')} />
      )}
    </div>
  )
}
