import { lazy, Suspense, useState } from 'react'

/*
 * Lazy sensei placements (job page, error screens, sign-in). The scenes load on demand; the CSS class reserves the
 * box (width + aspect-ratio), so nothing shifts when the code arrives. One scene per screen.
 */
const Fall = lazy(() => import('./SenseiFall').then((m) => ({ default: m.SenseiFall })))
const Climb = lazy(() => import('./SenseiClimb').then((m) => ({ default: m.SenseiClimb })))

/** Same as SenseiFall's FALL_END (kept here so this module does not import the scene eagerly). */
const FALL_MS = 4900

/** The climbing sensei, looping. `className` sets the box. */
export function LazyClimb({ className }: { className: string }) {
  return (
    <Suspense fallback={<span className={className + ' ss-slot'} aria-hidden />}>
      <Climb className={className} />
    </Suspense>
  )
}

/**
 * The fall as its own button: it plays once, and hover (mouse), tap or focus on it replays it from t=0 (ignored
 * while it is still playing). `className` sets the box.
 */
export function LazyFallButton({ className }: { className: string }) {
  const [key, setKey] = useState(0)
  const [busyUntil, setBusyUntil] = useState(() => Date.now() + FALL_MS)
  const replay = () => {
    const now = Date.now()
    if (now < busyUntil) return
    setBusyUntil(now + FALL_MS)
    setKey((k) => k + 1)
  }
  return (
    <button
      type="button"
      className={'fall-tap ss-fall-btn ' + className}
      aria-label="Play the animation again"
      onPointerEnter={(e) => e.pointerType === 'mouse' && replay()}
      onFocus={replay}
      onClick={replay}
    >
      <Suspense fallback={null}>
        <Fall replayKey={key} />
      </Suspense>
    </button>
  )
}
