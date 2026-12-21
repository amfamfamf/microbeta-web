import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { gradeRank, rankLine, rankStore } from '../lib/rankUp'
import { TEST_AREAS } from '../lib/profile'

const R = 84
const C = 2 * Math.PI * R
const label = (g: string) => (g.startsWith('below') ? 'Below ' + g.slice(6) : g)
/** Where a grade sits on the ring, the same scale as the area bars: V3 = 1/8 .. V10 = 8/8. */
const fillOf = (g: string) => Math.max(0.04, Math.min(1, ((gradeRank(g) ?? 2) - 2) / 8))
const ring = (f: number) => Math.max(0.04, Math.min(1, f))
const SWEEP_MS = 900
const ROLL_DELAY_MS = 850
const ROLL_MS = 500
const TOTAL_MS = 1900

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * "Rank up!" (full screen, over the blurred page): for each area whose grade went up, a ring sweeps from the old fill to
 * full, then the grade rolls up ("V6" to "V7"). About 1.9 s. A tap anywhere skips to the end state; Esc or Back closes.
 * No confetti, no sparkles. Reduced motion: no sweep or roll, a fade to the final state.
 */
export function RankUpLayer() {
  const ups = useSyncExternalStore(rankStore.subscribe, rankStore.get)
  const [i, setI] = useState(0)
  // Reset to the first area when a new queue arrives (state set during render, keyed on the queue).
  const [seen, setSeen] = useState(ups)
  if (seen !== ups) {
    setSeen(ups)
    setI(0)
  }
  useEffect(() => {
    if (ups.length === 0) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && rankStore.clear()
    const back = () => rankStore.clear()
    window.addEventListener('keydown', esc)
    window.addEventListener('hashchange', back)
    return () => {
      window.removeEventListener('keydown', esc)
      window.removeEventListener('hashchange', back)
    }
  }, [ups.length])
  if (ups.length === 0) return null
  const up = ups[Math.min(i, ups.length - 1)]
  const last = i >= ups.length - 1
  return <RankUpCard key={`${up.area}:${i}`} up={up} last={last} onNext={() => (last ? rankStore.clear() : setI(i + 1))} />
}

function RankUpCard({ up, last, onNext }: { up: { area: string; from: string; to: string; percentile?: number; fromFill?: number; toFill?: number }; last: boolean; onNext: () => void }) {
  const instant = reduced()
  // 0 = start state, 1 = animating, 2 = end state (skipped or finished).
  const [stage, setStage] = useState<0 | 1 | 2>(instant ? 2 : 0)
  const timer = useRef<number | undefined>(undefined)
  // After the roll the ring restarts at the new grade's progress (the sweep went to full for the old grade).
  const [settled, setSettled] = useState(instant)
  useEffect(() => {
    if (instant) return
    const raf = requestAnimationFrame(() => setStage(1))
    const buzz = window.setTimeout(() => navigator.vibrate?.(10), ROLL_DELAY_MS)
    timer.current = window.setTimeout(() => setStage(2), TOTAL_MS)
    const settle = window.setTimeout(() => setSettled(true), ROLL_DELAY_MS + ROLL_MS + 50)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(buzz)
      window.clearTimeout(settle)
      window.clearTimeout(timer.current)
    }
  }, [instant])
  useEffect(() => {
    if (instant) navigator.vibrate?.(10)
  }, [instant])
  const area = TEST_AREAS.find((a) => a.area === up.area)?.label ?? up.area
  const full = stage >= 1
  const done = stage === 2
  return (
    <div
      className={'rankup' + (instant ? ' instant' : '') + (done ? ' done' : '')}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rankup-title"
      onClick={() => {
        window.clearTimeout(timer.current)
        setStage(2)
      }}
    >
      <p className="rankup-area">{area}</p>
      <div className="rankup-ring">
        <svg viewBox="0 0 200 200" width="200" height="200" aria-hidden="true">
          <circle cx="100" cy="100" r={R} fill="none" strokeWidth="10" className="ring-track" />
          <circle
            cx="100"
            cy="100"
            r={R}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            className="ring-fill"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - (settled || done ? ring(up.toFill ?? 0) : full ? 1 : up.fromFill !== undefined ? ring(up.fromFill) : fillOf(up.from)))}
            transform="rotate(-90 100 100)"
            style={{ transition: done || instant ? 'none' : `stroke-dashoffset ${settled ? 450 : SWEEP_MS}ms var(--ease-spring)` }}
          />
        </svg>
        <span className="rankup-grade" aria-hidden="true">
          <span className="rankup-roll" style={{ transform: done || instant ? 'translateY(-50%)' : full ? 'translateY(-50%)' : 'translateY(0)', transition: done || instant || !full ? 'none' : `transform ${ROLL_MS}ms var(--ease-spring) ${ROLL_DELAY_MS}ms` }}>
            <span>{label(up.from)}</span>
            <span>{label(up.to)}</span>
          </span>
        </span>
      </div>
      <h2 id="rankup-title" className="rankup-title">
        Rank up!
      </h2>
      <p className="rankup-line">
        {rankLine(area, label(up.to), up.percentile)}
      </p>
      <button type="button" className="btn rankup-btn" autoFocus onClick={(e) => { e.stopPropagation(); onNext() }}>
        {last ? 'Continue' : 'Next'}
      </button>
    </div>
  )
}
