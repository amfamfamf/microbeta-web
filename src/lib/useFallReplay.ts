import { useState } from 'react'

/**
 * Replay control for SenseiFall: `key` for the figure, `replay()` to play it again from frame 0 (ignored while it is
 * still playing, so a hover in the middle does not restart it).
 */
export function useFallReplay(ms: number) {
  const [key, setKey] = useState(0)
  const [busyUntil, setBusyUntil] = useState(() => Date.now() + ms)
  const replay = () => {
    const now = Date.now()
    if (now < busyUntil) return
    setBusyUntil(now + ms)
    setKey((k) => k + 1)
  }
  return { key, replay }
}
