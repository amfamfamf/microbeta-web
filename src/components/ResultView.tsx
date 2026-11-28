import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { attemptAt, attemptPos, attemptsOf, occurrencesOf, viewFor } from '../lib/attempts'
import { evidenceLine, fallReason, FALL_KIND, rankedScores } from '../lib/fall'
import { drawOverlay, frameAt, layersFor, type Layer } from '../lib/overlay'
import type { Fall, FeaturesJson, FeedbackApi, ResultJson } from '../lib/types'
import { Carousel } from './Carousel'
import { CueCard } from './CueCard'
import { Scrubber, type Marker } from './Scrubber'

interface Props {
  result: ResultJson
  features: FeaturesJson
  videoUrl: string
  /** Absent = read-only (share page, demo). */
  feedback?: FeedbackApi
  /** Extra actions under the video, e.g. the Share button. */
  actions?: ReactNode
}

type VideoWithVfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

/** Per-viewer choice to show the overlay legend (hidden by default). */
const LEGEND_KEY = 'mb.legend'
function readLegend(): boolean {
  try {
    return localStorage.getItem(LEGEND_KEY) === '1'
  } catch {
    return false
  }
}

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden focusable="false">
    <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
  </svg>
)
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden focusable="false">
    <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
  </svg>
)

export function ResultView({ result, features, videoUrl, feedback, actions }: Props) {
  const videoRef = useRef<VideoWithVfc>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(result.duration || features.keypoints.length / features.fps)
  const [playing, setPlaying] = useState(false)
  const [overlayOn, setOverlayOn] = useState(true)
  const [activeCue, setActiveCue] = useState(0)
  const [videoError, setVideoError] = useState(false)
  const [legendOn, setLegendOn] = useState(readLegend)
  const toggleLegend = () => {
    const next = !legendOn
    setLegendOn(next)
    try {
      localStorage.setItem(LEGEND_KEY, next ? '1' : '0')
    } catch {
      // Private mode or blocked storage: the choice lasts for this page only.
    }
  }
  // Attempts (v1.5): each attempt is played like its own video, from just before leaving the ground to just after
  // landing. Older results are one attempt = the v1.4 auto-trim. "Show full video" plays the whole file.
  const atts = useMemo(() => attemptsOf(result, duration), [result, duration])
  const multi = atts.length > 1
  const [att, setAtt] = useState(() => Math.max(0, attemptPos(atts, result.cues[0]?.attempt)))
  const cur = atts[Math.min(att, atts.length - 1)]
  const [full, setFull] = useState(false)
  const trimmed = multi || cur.start > 0.05 || cur.end < duration - 0.05
  const lo = trimmed && !full ? cur.start : 0
  const hi = trimmed && !full ? Math.min(cur.end, duration) : duration

  // Latest values for the paint loop without re-subscribing it.
  const layers = useMemo(() => layersFor(result.cues[activeCue]), [result, activeCue])
  const live = useRef({ result, features, overlayOn, layers, lo, hi, atts, att })
  useEffect(() => {
    live.current = { result, features, overlayOn, layers, lo, hi, atts, att }
  })

  const paint = useCallback((t: number) => {
    const canvas = canvasRef.current
    const box = boxRef.current
    if (!canvas || !box) return
    const { features: f, result: res, overlayOn: on, layers: ls, atts: as, att: sel } = live.current
    // The overlay uses the fall and target hold of the attempt on screen (in "full video", the one at time t).
    const r = viewFor(res, as[attemptAt(as, t, sel)])
    const dpr = window.devicePixelRatio || 1
    const cssW = box.clientWidth
    const cssH = box.clientHeight
    const w = Math.round(cssW * dpr)
    const h = Math.round(cssH * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (!on || !cssW) return
    ctx.setTransform((w / f.width), 0, 0, (h / f.height), 0, 0)
    drawOverlay(ctx, f, r, frameAt(t, f), f.width / cssW, ls)
  }, [])

  // Frame-accurate sync: repaint once per video frame (see the two clocks below).
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    let stopped = false
    let vfc = 0
    let raf = 0
    let lastFrame = -1
    const fpsOf = () => live.current.features.fps || 30
    // Stop at the end of the play window (the file itself is not cut). If a slow timer let it run past, step back.
    const atEnd = (t: number) => {
      const { hi } = live.current
      if (v.paused || hi >= v.duration - 0.05 || t < hi - 0.01) return false
      v.pause()
      if (t > hi + 0.02) v.currentTime = hi
      return t > hi + 0.02
    }
    const onTimeUpdate = () => atEnd(v.currentTime)
    const tick = (t: number, force = false) => {
      if (atEnd(t)) return
      const frame = Math.floor(t * fpsOf() + 0.01)
      if (!force && frame === lastFrame) return
      lastFrame = frame
      paint(t)
      setTime(t)
    }
    // Two clocks. requestVideoFrameCallback gives the exact time of each frame the browser shows. Some phones
    // (iPhone Safari, Low Power Mode) skip those callbacks, which left the skeleton still on every other frame,
    // so an animation-frame loop also repaints whenever the frame under currentTime changes.
    if (typeof v.requestVideoFrameCallback === 'function') {
      const cb = (_now: number, meta: { mediaTime: number }) => {
        if (stopped) return
        tick(meta.mediaTime)
        vfc = v.requestVideoFrameCallback!(cb)
      }
      vfc = v.requestVideoFrameCallback(cb)
    }
    const loop = () => {
      if (stopped) return
      if (!v.paused) tick(v.currentTime)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const onSeeked = () => tick(v.currentTime, true)
    const onLoaded = () => {
      if (v.currentTime < live.current.lo) v.currentTime = live.current.lo
      tick(v.currentTime, true)
    }
    v.addEventListener('seeked', onSeeked)
    v.addEventListener('timeupdate', onTimeUpdate)
    v.addEventListener('loadeddata', onLoaded)
    const ro = new ResizeObserver(() => paint(v.currentTime))
    if (boxRef.current) ro.observe(boxRef.current)
    return () => {
      stopped = true
      if (vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(vfc)
      cancelAnimationFrame(raf)
      v.removeEventListener('seeked', onSeeked)
      v.removeEventListener('timeupdate', onTimeUpdate)
      v.removeEventListener('loadeddata', onLoaded)
      ro.disconnect()
    }
  }, [paint, videoUrl])

  useEffect(() => {
    paint(videoRef.current?.currentTime ?? 0)
  }, [overlayOn, layers, paint])

  const seek = (t: number) => {
    const v = videoRef.current
    if (!v) return
    v.currentTime = Math.max(lo, Math.min(t, hi))
    setTime(v.currentTime)
  }

  // Switching between trimmed and full: keep the playhead inside the new window.
  useEffect(() => {
    const v = videoRef.current
    if (v && (v.currentTime < lo || v.currentTime > hi)) v.currentTime = lo
  }, [lo, hi])

  /** Show cue `i` at `time` (default: its best occurrence). Switches to the attempt that holds that moment. */
  const showCue = (i: number, time?: number) => {
    const v = videoRef.current
    setActiveCue(i)
    v?.pause()
    const t = time ?? result.cues[i].time
    const pos = attemptAt(atts, t, -1)
    if (pos !== -1 && pos !== att) setAtt(pos)
    if (pos === -1 && (t < lo || t > hi)) setFull(true) // outside every play window: show the whole clip
    // Set the time directly: lo/hi still belong to the previous attempt until the next render.
    if (v) v.currentTime = Math.max(0, Math.min(t, duration))
    setTime(t)
    boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  /** Pause and jump to a time inside the current window (fall evidence). */
  const showAt = (t: number) => {
    videoRef.current?.pause()
    seek(t)
  }

  const pickAttempt = (pos: number) => {
    const v = videoRef.current
    v?.pause()
    setAtt(pos)
    setFull(false)
    if (v) v.currentTime = atts[pos].start
    setTime(atts[pos].start)
  }

  // Cue markers on the scrubber: one per occurrence (the scrubber hides those outside the play window).
  const markers: Marker[] = result.cues.flatMap((c, i) =>
    occurrencesOf(c, cur.index).map((o) => ({ index: i, time: o.time, title: c.title })),
  )
  const seenIn = (i: number) =>
    multi
      ? occurrencesOf(result.cues[i], cur.index).map((o) => ({ attempt: o.attempt, time: o.time }))
      : undefined

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      if (v.ended || v.currentTime >= hi - 0.02 || v.currentTime < lo) v.currentTime = lo
      v.play().catch(() => setVideoError(true))
    } else v.pause()
  }

  const [top, ...rest] = result.cues
  const aspect = `${features.width} / ${features.height}`

  return (
    <div className="result">
      {result.safety_note && (
        <div className="banner warn" role="note">
          <strong>Safety:</strong> {result.safety_note}
        </div>
      )}

      <div className="player" style={{ maxWidth: `calc(62vh * ${features.width / features.height})` }}>
        {multi && (
          <div className="attempts" role="group" aria-label={`${atts.length} attempts in this video`}>
            <span className="attempts-label">{atts.length} attempts</span>
            {atts.map((a, pos) => (
              <button
                key={a.index}
                type="button"
                className={'chip' + (pos === att && !full ? ' on' : '')}
                aria-pressed={pos === att && !full}
                onClick={() => pickAttempt(pos)}
              >
                Attempt {a.index + 1}
              </button>
            ))}
          </div>
        )}
        <div className="video-box" ref={boxRef} style={{ aspectRatio: aspect }}>
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            muted
            preload="auto"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
            onError={() => setVideoError(true)}
            onClick={togglePlay}
          />
          <canvas ref={canvasRef} className="overlay" aria-hidden />
          {/* Big play button only at the start or end of the play window, so it never hides the overlay of a
              paused moment (a cue, a fall, a scrub). The small button in the bar is always there. */}
          {!playing && !videoError && (time <= lo + 0.05 || time >= hi - 0.05) && (
            <button type="button" className="vc-center" onClick={togglePlay} aria-label="Play">
              <PlayIcon />
            </button>
          )}
          {videoError && (
            <div className="video-error">
              The video did not load. The link may have expired. Reload the page to get a new one.
            </div>
          )}
          <div className="vc-bar">
            <button type="button" className="vc-btn" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <Scrubber
              time={time}
              start={lo}
              end={hi}
              markers={markers}
              fallTime={full && multi ? null : (cur.fall?.time ?? null)}
              activeCue={activeCue}
              onSeek={(t) => {
                videoRef.current?.pause()
                seek(t)
              }}
              onCue={showCue}
            />
          </div>
        </div>

        <div className="controls">
          <button
            type="button"
            className="toggle-btn"
            aria-pressed={overlayOn}
            onClick={() => setOverlayOn((x) => !x)}
          >
            <span className="toggle-dot" aria-hidden />
            Overlay
          </button>
          {overlayOn && (
            <button
              type="button"
              className="toggle-btn"
              aria-expanded={legendOn}
              aria-controls="overlay-legend"
              onClick={toggleLegend}
            >
              Legend
              <span className="chev" aria-hidden />
            </button>
          )}
          {trimmed && (
            <button type="button" className="link-btn small trim-toggle" onClick={() => setFull((x) => !x)}>
              {full ? (multi ? `Back to attempt ${cur.index + 1}` : 'Show just the climb') : 'Show full video'}
            </button>
          )}
        </div>
        {overlayOn && legendOn && (
          <Legend layers={layers} tapped={result.holds?.tapped_id != null && layers.has('reach')} />
        )}
        {!(full && multi) && cur.fall && <FallReasonLine fall={cur.fall} attempt={multi ? cur.index + 1 : null} onShow={showAt} />}
      </div>

      {actions && <div className="result-actions">{actions}</div>}

      {top ? (
        <Carousel label="Fixes to try" goTo={activeCue}>
          <CueCard
            cue={top}
            index={0}
            hero
            active={activeCue === 0}
            feedback={feedback}
            onShow={() => showCue(0)}
            seenIn={seenIn(0)}
            onShowAt={(t) => showCue(0, t)}
          />
          {rest.map((c, j) => (
            <CueCard
              key={j + 1}
              cue={c}
              index={j + 1}
              active={activeCue === j + 1}
              feedback={feedback}
              onShow={() => showCue(j + 1)}
              seenIn={seenIn(j + 1)}
              onShowAt={(t) => showCue(j + 1, t)}
            />
          ))}
        </Carousel>
      ) : (
        <article className="cue-card hero">
          <p className="eyebrow">No cue this time</p>
          <p className="cue-text">
            {result.no_cue_reason ??
              (multi
                ? `The app did not find a clear fix in any of your ${atts.length} attempts.`
                : 'The app did not find a clear fix in this clip.')}
          </p>
          <p className="muted small">Tip: film again with your whole body and the target hold in frame.</p>
        </article>
      )}


      <details className="disclosure stuck-tips">
        <summary>
          <span className="disclosure-text">
            <span className="disclosure-title">Still can’t do it?</span>
            <span className="disclosure-sub">4 ways to practice the move</span>
          </span>
          <span className="chev" aria-hidden />
        </summary>
        <p className="muted">If after these tips you still can’t do it, try these:</p>
        <ul>
          <li>
            <strong>Make it easier first.</strong> Use better holds or a lower wall angle. Keep a foot on an extra hold.
            Have someone spot.
          </li>
          <li>
            <strong>Start from the crux position.</strong> Start from right before you fall off. Use other holds to get
            into position, so you save energy and can practice the crux.
          </li>
          <li>
            <strong>Feel the end position.</strong> Get into the finish position from below and hang there.
          </li>
          <li>
            <strong>Manage attempts.</strong> Rest 3 minutes. Stop when your tries get worse.
          </li>
        </ul>
      </details>

      {(result.warnings?.length ?? 0) > 0 && (
        <div className="banner info tips" role="note" aria-label="Filming tips">
          {result.warnings!.map((w, i) => (
            <p key={i} className="tip">
              <span aria-hidden>💡</span>
              <span>
                <strong>Filming tip:</strong> {w}
              </span>
            </p>
          ))}
        </div>
      )}

      <details className="disclosure">
        <summary>
          <span className="disclosure-text">
            <span className="disclosure-title">Analysis details</span>
            <span className="disclosure-sub">Fall, wall, target hold and camera</span>
          </span>
          <span className="chev" aria-hidden />
        </summary>
        <dl className="details">
          {multi ? (
            atts.map((a) => (
              <div key={a.index} className="details-row">
                <dt>Attempt {a.index + 1}</dt>
                <dd>
                  {a.fall ? `${reasonText(a.fall)} at ${a.fall.time.toFixed(2)} s` : 'No fall found'}
                  {` · ${a.cues.length} cue${a.cues.length === 1 ? '' : 's'}`}
                </dd>
              </div>
            ))
          ) : result.fall ? (
            <>
              <dt>Fall</dt>
              <dd>{reasonText(result.fall)}</dd>
              {result.fall.kind_scores && (
                <>
                  <dt>Reason scores</dt>
                  <dd>{scoresText(result.fall)}</dd>
                </>
              )}
              <dt>Fall time</dt>
              <dd>{result.fall.time.toFixed(2)} s (frame {result.fall.frame}, drop {result.fall.drop_frame})</dd>
              <dt>Fall time confidence</dt>
              <dd>{Math.round(result.fall.confidence * 100)}%</dd>
            </>
          ) : (
            <>
              <dt>Fall</dt>
              <dd>Not found</dd>
            </>
          )}
          <dt>Wall</dt>
          <dd>
            {result.wall.class} ({result.wall.source === 'inferred' ? `guessed, ${Math.round(result.wall.confidence * 100)}%` : 'from your choice'})
          </dd>
          <dt>Target hold</dt>
          <dd>
            {result.target_hold ? `#${result.target_hold.id}` : 'Not found'}
            {result.holds?.tapped_id != null && ` (you tapped #${result.holds.tapped_id})`}
          </dd>
          {result.camera && (
            <>
              <dt>Camera</dt>
              <dd>
                {result.camera.max_shift_px == null
                  ? 'Not checked (plain wall)'
                  : `${result.camera.moved ? (result.camera.tracked ? 'Moved, tracked' : 'Moved') : 'Steady'} (shift ${result.camera.max_shift_px.toFixed(1)} px)`}
              </dd>
            </>
          )}
        </dl>
      </details>
    </div>
  )
}

function Legend({ layers, tapped }: { layers: Set<Layer>; tapped: boolean }) {
  const angles = (['elbow', 'knee', 'hip'] as const).filter((j) => layers.has(j))
  const ANGLE_NAME = { elbow: 'Elbow', knee: 'Knee', hip: 'Hip (thigh to body)' }
  return (
    <ul className="legend" id="overlay-legend" aria-label="Overlay legend">
      <li><i className="sw cog" />Center of gravity + last 1 s</li>
      {layers.has('plumb') && <li><i className="sw plumb" />Straight down from center</li>}
      {layers.has('reach') && <li><i className="sw reach" />Reach to target hold</li>}
      {tapped && <li><i className="sw tapped" />Hold you tapped</li>}
      {angles.length > 0 && (
        <li><i className="sw angle" />{angles.map((j) => ANGLE_NAME[j]).join(', ')} angle (180° = straight)</li>
      )}
    </ul>
  )
}

/** Reason for the details list: label plus reason confidence (v1.8), or the old label. */
function reasonText(f: Fall): string {
  const r = fallReason(f)
  if (!r.v18) return r.label
  const pct = `${Math.round((r.confidence ?? 0) * 100)}%`
  return r.shown ? `${r.label} (${pct} sure)` : `${r.label} (best guess ${pct})`
}

function scoresText(f: Fall): string {
  return rankedScores(f)
    .map(([k, v]) => `${FALL_KIND[k] ?? k} ${Math.round(v * 100)}%`)
    .join(' · ')
}

/** v1.8 "Why you fell" line under the player. Older results (no kind_confidence) show nothing here, as before. */
function FallReasonLine({ fall, attempt, onShow }: { fall: Fall; attempt: number | null; onShow: (t: number) => void }) {
  const r = fallReason(fall)
  if (!r.v18) return null
  const line = r.shown ? evidenceLine(fall) : null
  const first = r.shown ? fall.evidence?.reduce((m, e) => Math.min(m, e.time), Infinity) : undefined
  return (
    <section className="fall-reason" aria-label="Why you fell">
      <p className="eyebrow">Why you fell{attempt != null ? ` · attempt ${attempt}` : ''}</p>
      {r.shown ? (
        <>
          <p className="fall-reason-label">
            <strong>{r.label}</strong> <span className="muted small">{Math.round((r.confidence ?? 0) * 100)}% sure</span>
          </p>
          {line && <p className="small">{line}</p>}
          {first != null && Number.isFinite(first) && (
            <button type="button" className="link-btn small" onClick={() => onShow(first)}>
              Show this moment
            </button>
          )}
        </>
      ) : (
        <p className="small muted">This video does not show clearly why you fell, so the app does not guess.</p>
      )}
    </section>
  )
}
