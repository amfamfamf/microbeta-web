import { useEffect, useState } from 'react'
import type { Xp } from '../lib/strengthGoal'

/**
 * A strength row's progress: current grade on the left, next grade on the right, a 6 px track with an accent fill that
 * springs to its value on load and on change, and ONE caption line. Colour is never the only cue (labels + caption).
 */
export function XpBar({ xp }: { xp: Xp }) {
  const [w, setW] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(xp.fill))
    return () => cancelAnimationFrame(id)
  }, [xp.fill])
  const pct = Math.round(xp.fill * 100)
  return (
    <div className="xp">
      <div className="xp-row">
        <span className="xp-end">{xp.from}</span>
        <span className="xp-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={xp.to ? `Progress from ${xp.from} to ${xp.to}` : `${xp.from}, top grade`}>
          <span className="xp-fill" style={{ width: `${Math.round(w * 100)}%` }} />
        </span>
        <span className="xp-end">{xp.to ?? ''}</span>
      </div>
      <p className="xp-caption">{xp.caption}</p>
    </div>
  )
}
