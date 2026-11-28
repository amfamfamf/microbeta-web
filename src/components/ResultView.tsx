import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { attemptAt, attemptPos, attemptsOf, occurrencesOf, viewFor } from '../lib/attempts'
import { evidenceLine, fallReason, FALL_KIND, rankedScores } from '../lib/fall'
import { drawOverlay, frameAt, ghostAt, ghostsFor, hasGhost, layersFor, type Layer } from '../lib/overlay'
import type { Fall, FeaturesJson, FeedbackApi, ResultJson } from '../lib/types'
import { Carousel } from './Carousel'
import { CueCard } from './CueCard'
import { Scrubber, type Marker } from './Scrubber'
import { fmtClock } from '../lib/time'

interface Props {
  result: ResultJson
  features: FeaturesJson
  videoUrl: string
  /** Absent = read-only (share page, demo). */
  feedback?: FeedbackApi
  /** Video preload. Public demo clips use 'metadata' so a visit does not pull the whole file. */
  preload?: 'auto' | 'metadata'
  /** Called each time the video starts playing (demo play count). */
  onPlay?: () => void
}

type VideoWithVfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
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
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
/** Overlay on: an eye. Overlay off: the eye with a slash. */
const EyeIcon = ({ off }: { off?: boolean }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
)
/** Per-viewer choice to show the ghost (suggested movement). On unless the viewer turned it off. */
const GHOST_KEY = 'mb.ghost'
function readGhostOn(): boolean {
  try {
    return localStorage.getItem(GHOST_KEY) !== '0'
  } catch {
    return true
  }
}
/** Ghost: a dashed figure. */
const GhostIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line} strokeDasharray="3 2.5">
    <circle cx="12" cy="5" r="2.5" />
    <path d="M12 8v7M12 10l-5 3M12 10l5-3M12 15l-4 6M12 15l4 6" />
  </svg>
)
const LegendIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <circle cx="5" cy="7" r="1.5" />
    <circle cx="5" cy="12" r="1.5" />
    <circle cx="5" cy="17" r="1.5" />
    <path d="M10 7h10M10 12h10M10 17h10" />
  </svg>
)
const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)

export function ResultView({ result, features, videoUrl, feedback, preload = 'auto', onPlay }: Props) {
  const videoRef = useRef<VideoWithVfc>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  // Height cap for the stage: the screen height below the stage's top on load (minus 8 px), so the whole video and
  // its bar fit without scrolling. Measured, because a filming tip above the video changes the space left.
  const [stageMax, setStageMax] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      setStageMax(Math.max(240, Math.floor(window.innerHeight - top - 8)))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(result.duration || features.keypoints.length / features.fps)
  const [playing, setPlaying] = useState(false)
  const [overlayOn, setOverlayOn] = useState(true)
  const [activeCue, setActiveCue] = useState(0)
  const [videoError, setVideoError] = useState(false)
  // The Legend is a sheet over the video; it starts closed on every visit.
  const [legendOpen, setLegendOpen] = useState(false)
  const [ghostOn, setGhostOn] = useState(readGhostOn)
  const toggleGhost = () => {
    const next = !ghostOn
    setGhostOn(next)
    try {
      localStorage.setItem(GHOST_KEY, next ? '1' : '0')
    } catch {
      // Private mode or blocked storage: the choice lasts for this page only.
    }
  }
  // Before the first play only the center button shows; after it, only the button in the bar.
  const [started, setStarted] = useState(false)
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
  // Ghosts (v1.12): the one whose window holds the current frame, for the attempt on screen; it does not depend on
  // the open cue. v1.11 ghosts (no `attempt`) still follow the open cue. Hidden with the overlay or by its toggle.
  const hasGhosts = useMemo(() => hasGhost(result), [result])
  const shownAtt = atts[attemptAt(atts, time, att)] ?? cur
  const ghost = ghostOn && overlayOn ? ghostAt(ghostsFor(result, shownAtt.index, activeCue), frameAt(time, features)) : null
  // Track marks for the ghost windows in the play window, so the viewer knows when to look.
  const ghostWindows = useMemo(() => {
    if (!ghostOn || !overlayOn) return []
    const shown = full ? atts : [cur]
    const gs = new Set(shown.flatMap((a) => ghostsFor(result, a.index, activeCue)))
    const fps = features.fps || 30
    return [...gs].map((g) => ({ start: g.start_frame / fps, end: (g.end_frame + 1) / fps }))
  }, [ghostOn, overlayOn, full, atts, cur, result, activeCue, features.fps])
  const live = useRef({ result, features, overlayOn, layers, lo, hi, atts, att, ghostOn, activeCue })
  useEffect(() => {
    live.current = { result, features, overlayOn, layers, lo, hi, atts, att, ghostOn, activeCue }
  })

  // Playing past a cue's moment opens that cue (see onCross below). Not while the viewer is swiping the cue cards.
  const crossRef = useRef<(from: number, to: number) => void>(() => {})
  const lastSwipe = useRef(0)

  const paint = useCallback((t: number) => {
    const canvas = canvasRef.current
    const box = boxRef.current
    if (!canvas || !box) return
    const { features: f, result: res, overlayOn: on, layers: ls, atts: as, att: sel, ghostOn: gOn, activeCue: oc } = live.current
    // The overlay uses the fall, target hold and ghost of the attempt on screen (in "full video", the one at time t).
    const a = as[attemptAt(as, t, sel)]
    const r = viewFor(res, a)
    const frame = frameAt(t, f)
    const gh = gOn ? ghostAt(ghostsFor(res, a?.index ?? 0, oc), frame) : null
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
    drawOverlay(ctx, f, r, frame, f.width / cssW, ls, gh)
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
    let lastT = -1
    const tick = (t: number, force = false) => {
      if (atEnd(t)) return
      if (!v.paused && lastT >= 0) crossRef.current(lastT, t)
      lastT = t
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
  }, [overlayOn, layers, ghostOn, activeCue, paint])

  const seek = (t: number) => {
    const v = videoRef.current
    if (!v) return
    setStarted(true)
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
    setStarted(true)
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

  /** A tap on a cue card: show the video, seek to the cue's moment, open it and play. */
  const playCue = (i: number) => {
    // The tap itself touched the carousel; it is not a swipe, so let playback move the cards again.
    lastSwipe.current = 0
    showCue(i)
    const v = videoRef.current
    if (v) startPlay(v)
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
  useEffect(() => {
    crossRef.current = (from, to) => {
      if (to <= from || to - from > 0.5 || Date.now() - lastSwipe.current < 2500) return
      let hit: Marker | null = null
      for (const m of markers) if (m.time > from && m.time <= to && (!hit || m.time >= hit.time)) hit = m
      if (hit && hit.index !== activeCue) setActiveCue(hit.index)
    }
  })

  /**
   * play() also rejects when a pause, seek or new source interrupts it (AbortError) or the browser blocks it
   * (NotAllowedError). Those are not load failures: only a media error means the video did not load. Real load
   * failures also arrive through the video's error event.
   */
  const startPlay = (v: HTMLVideoElement) => {
    v.play().catch(() => {
      if (v.error) setVideoError(true)
    })
  }

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      if (v.ended || v.currentTime >= hi - 0.02 || v.currentTime < lo) v.currentTime = lo
      startPlay(v)
    } else v.pause()
  }

  const top = result.cues[0]
  // Filming tips only ever show inside Analysis details. When the camera moved and the backend could not follow it,
  // hold checks were skipped (contract v1.6): then the tips come first there, because they changed the result.
  const tips = result.warnings ?? []
  const holdChecksSkipped = result.camera?.moved === true && result.camera.tracked !== true
  const aspect = `${features.width} / ${features.height}`

  return (
    <div className="result">
      {result.safety_note && (
        <div className="banner warn" role="note">
          <strong>Safety:</strong> {result.safety_note}
        </div>
      )}

      <div className="player" style={{ '--player-max': `calc(62vh * ${features.width / features.height})` } as CSSProperties}>
        {(multi || trimmed) && (
          <div className="player-top">
            {multi && (
              <div className="attempts" role="group" aria-label={`${atts.length} attempts in this video`}>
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
            {trimmed && (
              <button type="button" className="link-btn small trim-toggle" onClick={() => setFull((x) => !x)}>
                {full ? (multi ? `Back to attempt ${cur.index + 1}` : 'Show just the climb') : 'Full video'}
              </button>
            )}
          </div>
        )}
        {/* The stage is as wide as the player and at most as tall as the screen space left on load. The video box
            keeps the video's own aspect ratio inside it (page-colored space at the sides when capped), so the overlay
            canvas always matches the drawn video. The controls sit on the video box. */}
        <div
          className="video-stage"
          ref={stageRef}
          style={{ aspectRatio: aspect, ...(stageMax ? { maxHeight: `${stageMax}px` } : null) }}
        >
          <div className="video-box" ref={boxRef} style={{ aspectRatio: aspect }}>
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            muted
            preload={preload}
            onPlay={() => {
              setPlaying(true)
              setStarted(true)
              onPlay?.()
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
            onError={() => setVideoError(true)}
            onClick={togglePlay}
          />
          <canvas ref={canvasRef} className="overlay" aria-hidden />
          {/* Big play button only until the first play, seek or cue jump. After that the bar button is the control,
              so nothing covers the overlay of a paused moment (a cue, a fall, a scrub). */}
          {!started && !videoError && (
            <button type="button" className="vc-center" onClick={togglePlay} aria-label="Play">
              <PlayIcon />
            </button>
          )}
          {videoError && (
            <div className="video-error">
              The video did not load. The link may have expired. Reload the page to get a new one.
            </div>
          )}
          {/* Fixed order, left to right: Ghost, Legend, Overlay (the eye at the right edge). Turning the overlay off
              never adds or removes a button: Ghost and Legend stay in place, greyed out, so nothing moves. */}
          <div className="vc-top">
            {hasGhosts && (
              <button
                type="button"
                className="vc-icon"
                aria-pressed={ghostOn}
                aria-label="Ghost"
                aria-disabled={overlayOn ? undefined : true}
                title={overlayOn ? 'Suggested movement' : 'Turn on Overlay to use'}
                onClick={() => overlayOn && toggleGhost()}
              >
                <GhostIcon />
              </button>
            )}
            <button
              type="button"
              className="vc-icon legend-btn"
              aria-expanded={overlayOn && legendOpen}
              aria-controls="overlay-legend"
              aria-label="Legend"
              aria-disabled={overlayOn ? undefined : true}
              title={overlayOn ? 'Legend' : 'Turn on Overlay to use'}
              onClick={() => overlayOn && setLegendOpen((x) => !x)}
            >
              <LegendIcon />
            </button>
            <button
              type="button"
              className="vc-icon"
              aria-pressed={overlayOn}
              aria-label="Overlay"
              title={overlayOn ? 'Hide overlay' : 'Show overlay'}
              onClick={() => {
                if (overlayOn) setLegendOpen(false)
                setOverlayOn((x) => !x)
              }}
            >
              <EyeIcon off={!overlayOn} />
            </button>
          </div>
          {overlayOn && legendOpen && (
            <LegendSheet layers={layers} ghost={ghost != null} onClose={() => setLegendOpen(false)} />
          )}
          <div className="vc-bar">
            {/* Always in the layout, so the track never moves; hidden and out of the tab order until started. */}
            <button
              type="button"
              className={'vc-btn' + (started ? '' : ' reserved')}
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              aria-hidden={started ? undefined : true}
              tabIndex={started ? undefined : -1}
              inert={!started}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <Scrubber
              time={time}
              start={lo}
              end={hi}
              markers={markers}
              fallTime={full && multi ? null : (cur.fall?.time ?? null)}
              activeCue={activeCue}
              ghostCue={ghost?.cue_index ?? null}
              ghostWindows={ghostWindows}
              onSeek={(t) => {
                videoRef.current?.pause()
                seek(t)
              }}
              onCue={showCue}
            />
          </div>
          </div>
        </div>

        {!(full && multi) && cur.fall && <FallReasonLine fall={cur.fall} attempt={multi ? cur.index + 1 : null} onShow={showAt} />}
      </div>


      {top ? (
        <Carousel
          label="Fixes to try"
          goTo={activeCue}
          onSelect={setActiveCue}
          onUserScroll={() => (lastSwipe.current = Date.now())}
        >
          {result.cues.map((c, i) => (
            <CueCard key={i} cue={c} index={i} active={activeCue === i} feedback={feedback} onPlay={() => playCue(i)} />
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

      <details className="disclosure">
        <summary>
          <span className="disclosure-text">
            <span className="disclosure-title">Analysis details</span>
            <span className="disclosure-sub">
              {tips.length === 0
                ? 'Fall, wall, target hold and camera'
                : holdChecksSkipped
                  ? 'Filming tips, fall, wall and camera'
                  : 'Fall, wall, camera and filming tips'}
            </span>
          </span>
          <span className="chev" aria-hidden />
        </summary>
        {tips.length > 0 && holdChecksSkipped && <FilmingTips tips={tips} first />}
        <dl className="details">
          {multi ? (
            atts.map((a) => (
              <div key={a.index} className="details-row">
                <dt>Attempt {a.index + 1}</dt>
                <dd>
                  {a.fall ? `${reasonText(a.fall)} at ${fmtClock(a.fall.time)}` : 'No fall found'}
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
              <dd>{fmtClock(result.fall.time)} (frame {result.fall.frame}, drop {result.fall.drop_frame})</dd>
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
        {tips.length > 0 && !holdChecksSkipped && <FilmingTips tips={tips} />}
      </details>
    </div>
  )
}

function FilmingTips({ tips, first }: { tips: string[]; first?: boolean }) {
  return (
    <div className={'details-tips' + (first ? ' first' : '')}>
      <p className="eyebrow">Filming tips</p>
      <ul>
        {tips.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>
    </div>
  )
}

/** Legend as a small sheet over the video. Closes on the X, Escape or a tap outside it (and outside its button). */
function LegendSheet({ layers, ghost, onClose }: { layers: Set<Layer>; ghost: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element
      if (!ref.current?.contains(t) && !t.closest?.('.legend-btn')) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return (
    <div className="vc-sheet" id="overlay-legend" role="dialog" aria-label="Overlay legend" ref={ref}>
      <div className="vc-sheet-head">
        <span className="vc-sheet-title">Legend</span>
        <button type="button" className="vc-icon" aria-label="Close legend" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <Legend layers={layers} ghost={ghost} />
    </div>
  )
}

function Legend({ layers, ghost }: { layers: Set<Layer>; ghost?: boolean }) {
  const angles = (['elbow', 'knee', 'hip'] as const).filter((j) => layers.has(j))
  const ANGLE_NAME = { elbow: 'Elbow', knee: 'Knee', hip: 'Hip (thigh to body)' }
  return (
    <ul className="legend">
      <li><i className="sw cog" />Center of gravity + last 1 s</li>
      {layers.has('plumb') && <li><i className="sw plumb" />Straight down from center</li>}
      {layers.has('reach') && <li><i className="sw reach" />Reach to target hold</li>}
      {angles.length > 0 && (
        <li><i className="sw angle" />{angles.map((j) => ANGLE_NAME[j]).join(', ')} angle (180° = straight)</li>
      )}
      {ghost && <li><i className="sw ghost" />Ghost: suggested movement (estimate)</li>}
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
