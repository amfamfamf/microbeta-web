import { useRef } from 'react'
import { fmtClock, fmtLength } from '../lib/time'
interface Props {
  time: number
  /** Play window in seconds (the auto-trim, or the whole clip). Times shown are clip times. */
  start: number
  end: number
  onSeek: (t: number) => void
  /** Space or K on the timeline: play / pause (the bar has no play button since 2026-12-01). */
  onToggle?: () => void
}

function pctIn(t: number, start: number, end: number) {
  const d = end - start
  return d > 0 ? Math.max(0, Math.min(100, ((t - start) / d) * 100)) : 0
}


export function Scrubber({ time, start, end, onSeek, onToggle }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const duration = end - start
  const pct = (t: number) => pctIn(t, start, end)
  const dragging = useRef(false)

  const seekFromEvent = (clientX: number) => {
    const el = trackRef.current
    if (!el || duration <= 0) return
    const r = el.getBoundingClientRect()
    const f = Math.max(0, Math.min(1, (clientX - r.left) / r.width))
    onSeek(start + f * duration)
  }

  return (
    <div className="scrubber">
      <div className="scrubber-line">
        <div
          ref={trackRef}
          className="scrubber-track"
          role="slider"
          tabIndex={0}
          aria-label="Video position"
          aria-valuemin={Math.round(start * 10) / 10}
          aria-valuemax={Math.round(end * 10) / 10}
          aria-valuenow={Math.round(time * 10) / 10}
          aria-valuetext={`${fmtClock(time)} of ${fmtLength(end)}`}
          onPointerDown={(e) => {
            dragging.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            seekFromEvent(e.clientX)
          }}
          onPointerMove={(e) => dragging.current && seekFromEvent(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 1 : 1 / 30
            if (e.key === 'ArrowRight') onSeek(Math.min(end, time + step))
            if (e.key === 'ArrowLeft') onSeek(Math.max(start, time - step))
            if ((e.key === ' ' || e.key === 'k') && onToggle) {
              e.preventDefault()
              onToggle()
            }
          }}
        >
          <div className="scrubber-rail" />
          <div className="scrubber-fill" style={{ width: `${pct(time)}%` }} />
          <div className="scrubber-thumb" style={{ left: `${pct(time)}%` }} />
        </div>
      </div>
      <div className="scrubber-times">
        {fmtClock(time)} / {fmtLength(end)}
      </div>
    </div>
  )
}
