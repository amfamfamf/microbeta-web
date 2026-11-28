import { useRef } from 'react'
import { fmtClock, fmtLength } from '../lib/time'
/** A cue marker: `index` = the cue's position in the cue list (shown as its number). */
export interface Marker {
  index: number
  time: number
  title: string
}

interface Props {
  time: number
  /** Play window in seconds (the auto-trim, or the whole clip). Times shown are clip times. */
  start: number
  end: number
  /** Only markers inside start..end are drawn. */
  markers: Marker[]
  fallTime: number | null
  activeCue: number
  /** The cue whose fix the visible ghost shows (its dot gets an ice ring), or null. */
  ghostCue?: number | null
  /** Ghost windows in seconds: a dashed ice segment under the rail for each (not tappable). */
  ghostWindows?: { start: number; end: number }[]
  onSeek: (t: number) => void
  onCue: (index: number, time: number) => void
}

function pctIn(t: number, start: number, end: number) {
  const d = end - start
  return d > 0 ? Math.max(0, Math.min(100, ((t - start) / d) * 100)) : 0
}


export function Scrubber({ time, start, end, markers, fallTime, activeCue, ghostCue = null, ghostWindows = [], onSeek, onCue }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const duration = end - start
  const pct = (t: number) => pctIn(t, start, end)
  const dragging = useRef(false)
  const shown = markers.filter((m) => m.time >= start - 0.01 && m.time <= end + 0.01)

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
          }}
        >
          <div className="scrubber-rail" />
          {ghostWindows
            .filter((w) => w.end > start && w.start < end)
            .map((w) => (
              <div
                key={`${w.start}-${w.end}`}
                className="scrubber-ghost"
                style={{ left: `${pct(w.start)}%`, width: `${pct(w.end) - pct(w.start)}%` }}
              />
            ))}
          <div className="scrubber-fill" style={{ width: `${pct(time)}%` }} />
          {fallTime != null && fallTime >= start && fallTime <= end && (
            <div className="scrubber-fall" style={{ left: `${pct(fallTime)}%` }} title="Fall" />
          )}
          <div className="scrubber-thumb" style={{ left: `${pct(time)}%` }} />
        </div>
        {/* Cue dots sit on the track, above it in the stack, each with a 44 px hit area. */}
        {shown.map((m) => (
          <button
            key={`${m.index}@${m.time}`}
            type="button"
            className={'cue-dot' + (m.index === activeCue ? ' active' : '') + (m.index === ghostCue ? ' ghosted' : '')}
            style={{ left: `${pct(m.time)}%` }}
            onClick={() => onCue(m.index, m.time)}
            aria-label={`Cue ${m.index + 1}: ${m.title}, at ${fmtClock(m.time)}`}
            aria-current={m.index === activeCue}
            title={m.title}
          />
        ))}
      </div>
      <div className="scrubber-times">
        {fmtClock(time)} / {fmtLength(end)}
      </div>
    </div>
  )
}
