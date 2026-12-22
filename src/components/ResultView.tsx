import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useFirstFrame } from '../lib/firstFrame'
import { HoldSpeed, inHoldZone } from '../lib/holdSpeed'
import { createPortal } from 'react-dom'
import { attemptAt, attemptPos, attemptsOf, occurrencesOf, viewFor } from '../lib/attempts'
import { evidenceLine, fallReason, kindName, rankedScores } from '../lib/fall'
import { hasAudio, mutedFor, readSoundOn, writeSoundOn } from '../lib/sound'
import { alignedOf, alignFor, divergeText, hasAlign, nearMove, scaleText, trailAt } from '../lib/align'
import { comparisons, hasSenderGhost, notComparedText, senderGhostFor, statusOf } from '../lib/fallVsSend'
import { frameStepDir, stepTime } from '../lib/frameStep'
import { drawOverlay, frameAt, ghostAt, ghostsFor, hasGhost, layersFor } from '../lib/overlay'
import type { Cue, Fall, FallAlign, FallVsSend, FeaturesJson, ResultJson, WallClass } from '../lib/types'
import { Scrubber, type Marker } from './Scrubber'
import { TipOverlay, type TipCardData } from './TipOverlay'
import { TipsList, useWideTips } from './TipsList'
import { seeAllLabel, tipRows, type TipRow } from '../lib/tipsList'
import type { QualityNote } from '../lib/qualityNotes'
import { fmtClock } from '../lib/time'
import { Link } from 'react-router-dom'

/**
 * What a signed-in page's ⋯ menu needs (2026-12-02: two items instead of "Details"): "Still can't do it?" (the safety
 * note, then the tips) and "Analysis details" (filming notes, compare, then the analysis block), each in the sheet.
 */
export type DetailsSection = 'still' | 'analysis'
export interface ResultDetails {
  open: (section: DetailsSection) => void
  safetyNote: boolean
  /** A clean send: no tips of any kind, so no "Still can’t do it?" item. */
  clean: boolean
}

interface Props {
  result: ResultJson
  features: FeaturesJson
  videoUrl: string
  /** Shown until the first frame paints. */
  poster?: string
  /** Video preload. Public demo clips use 'metadata' so a visit does not pull the whole file. */
  preload?: 'auto' | 'metadata'
  /** Called each time the video starts playing (demo play count). */
  onPlay?: () => void
  /** Demo feed: the "3 of 7" line under the video. */
  /** Feed: "n of N" under the video, plus "Swipe up for more" on the same line when there is a next clip. */
  videoNav?: { label: string; hint?: string; hintFine?: string }
  /** Demo feed, mouse/trackpad screens: prev/next clip buttons beside the video (hidden on touch in CSS). */
  clipSteps?: ReactNode
  /** A status card in the tip card's place (climb player: the send note). */
  note?: ReactNode
  /**
   * One-screen view (demo feed item, job page, share page): the video fills its host (`.feed-item` or
   * `.result-screen`) and everything that sat under it (why you fell, safety note, practice ideas, analysis details)
   * moves into the Details sheet, opened from the "i" in the control row.
   */
  fill?: boolean
  /** Left end of the control row on the video: back (job, share, demo deep link). */
  back?: { to: string; label: string }
  /**
   * Right end of the control row on the video: Share, then ⋯ (same 40 px circles). As a function (signed-in pages,
   * 2026-12-01) it gets `openDetails`, and Details moves into ⋯: the (i) button is not drawn.
   */
  actions?: ReactNode | ((d: ResultDetails) => ReactNode)
  /** False (signed-out homepage, 2026-12-01): no control row on top of the video at all. Default true. */
  topBar?: boolean
  /**
   * Signed-in pages (climb player, job page; 2026-12-01): a sound button in the top row. Sound is ON by default;
   * the viewer's mute is remembered (`mb.sound`). A clip that becomes current by swipe starts playing by itself (with sound, or muted when the browser refuses; then the button shows off). Hidden when the video has no audio track. Default false.
   */
  sound?: boolean
  /** False for a feed neighbor: no playing, no overlay drawing, no tip. Default true. */
  active?: boolean
  /** Homepage demo: no attempt/"Full video" row above the video. */
  compact?: boolean
  /** Drawn on top of everything inside the video box (homepage swipe hint). Not part of the tip swipe or play tap. */
  overlay?: ReactNode
  /** v1.37 upload quality notes (job page, climb player): quiet notes in Details, never on the video. */
  filmingNotes?: QualityNote[]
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
/** A cue as a card: its 4-part fields (`why` on the cue is the rule; the card's own `why` flag marks the why-you-fell card). */
function cueCard(c: Cue): TipCardData {
  return { title: c.title, text: c.text, time: c.time, issue: c.issue, whyRule: c.why, check: c.check }
}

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
/** Sender (v1.22): a dashed figure with a small flag at the top: the send's climber over this attempt. */
const SenderIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <g strokeDasharray="3 2.5">
      <circle cx="10" cy="6" r="2.5" />
      <path d="M10 9v6M10 11l-5 3M10 11l5-3M10 15l-4 6M10 15l4 6" />
    </g>
    <path d="M17 2v6M17 2h4l-1.2 1.5L21 5h-4" />
  </svg>
)
/** Sound: a speaker with waves (on) or with a cross (off). */
const SoundIcon = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    {on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
  </svg>
)
/** Back (control row): an arrow pointing left. */
const BackIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
)
/** Details: an "i" in a circle. */
const InfoIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" {...line}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7.5v.01" />
  </svg>
)

/** The small viewport height (CSS `100svh`) in px; 0 where svh is not supported. */
function svh(): number {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;height:100svh;visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)
  const h = probe.offsetHeight
  probe.remove()
  return h
}

/** The "Why you fell" line when the video does not show the reason (section and why card). */
const UNCLEAR_FALL = 'This video does not show clearly why you fell'

/** A sideways move of at least this many px on the video = a swipe to the next/previous tip. */
const SWIPE_PX = 40
/** The first this-many px of a move decide its direction (sideways = tip, up/down = scroll). */
const LOCK_PX = 10

export function ResultView({ result, features, videoUrl, poster, preload = 'auto', onPlay, videoNav, compact, fill, back, actions, topBar = true, sound = false, active = true, overlay, clipSteps, note, filmingNotes = [] }: Props) {
  const videoRef = useRef<VideoWithVfc>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  // Height cap for the stage: the screen height below the stage's top on load (minus 8 px), so the whole video and
  // its bar fit without scrolling. Measured, because a filming tip above the video changes the space left.
  const [stageMax, setStageMax] = useState<number | null>(null)
  // The open cue is on the video (TipOverlay), placed clear of the climber, so the video is as large as the screen
  // allows. There is no card under the video.
  useLayoutEffect(() => {
    const el = stageRef.current
    // One-screen views (fill) are sized in CSS: the stage takes the height left in its host and the box fits the
    // video inside it (container units), so late font loads, the phone's browser bars and full screen all follow.
    if (!el || fill) return
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      // The layout viewport height (as CSS vh), not innerHeight: some embedded and emulated views report a larger one.
      // Capped by the small viewport height (100svh: the height with the phone browser's bars shown), so the whole
      // video fits on a phone and a tip jump (scrollIntoView) does not push the title off the top.
      const vh = Math.min(document.documentElement.clientHeight || window.innerHeight, svh() || Infinity)
      const left = Math.max(240, Math.floor(vh - top - 8))
      setStageMax(left)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [fill])
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(result.duration || features.keypoints.length / features.fps)
  const [overlayOn, setOverlayOn] = useState(true)
  const [activeCue, setActiveCue] = useState(0)
  // Playback never changes the card: only the viewer does (swipe, ‹ ›, a cue dot on the scrubber). The feed starts on
  // tip 1 (2026-12-08: no summary card first).
  const [wasActive, setWasActive] = useState(active)
  // Tips list (2026-12-01): phones open it as a sheet; from 768 px it is a panel that is always open.
  const [listOpen, setListOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const wide = useWideTips()
  if (active !== wasActive) {
    setWasActive(active)
    if (active) setActiveCue(0)
    else setListOpen(false)
  }
  const openCue = (i: number) => setActiveCue(i)
  const [videoError, setVideoError] = useState(false)
  const [ghostOn, setGhostOn] = useState(readGhostOn)
  /** Which sheet is open: everything (the (i) button), one ⋯ section, or none. */
  const [detailsOpen, setDetailsOpen] = useState<false | 'all' | DetailsSection>(false)
  // Sound (signed-in pages only): on unless the viewer muted it; a feed neighbor is always muted.
  const [soundOn, setSoundOn] = useState(readSoundOn)
  // The browser refused sound on a clip that started by itself (iPhone: no gesture): it plays muted and the button
  // shows off. The stored choice stays on; one tap on the button turns sound on.
  const [soundBlocked, setSoundBlocked] = useState(false)
  const soundShown = soundOn && !soundBlocked
  const [audio, setAudio] = useState<{ url: string; has: boolean | null }>({ url: videoUrl, has: null })
  const hasTrack = audio.url === videoUrl ? audio.has : null
  const probeAudio = (v: HTMLVideoElement) => {
    const m = v as HTMLVideoElement & { mozHasAudio?: boolean; audioTracks?: { length: number }; webkitAudioDecodedByteCount?: number }
    let played = 0
    for (let i = 0; i < v.played.length; i++) played += v.played.end(i) - v.played.start(i)
    const has = hasAudio({ mozHasAudio: m.mozHasAudio, audioTracks: m.audioTracks, webkitAudioDecodedByteCount: m.webkitAudioDecodedByteCount, played })
    if (has !== null && (audio.url !== videoUrl || audio.has !== has)) setAudio({ url: videoUrl, has })
  }
  const toggleSound = () => {
    if (!sound) return // never on the share page or the demo
    const next = !soundShown
    // Set it inside the tap: iPhone Safari only unmutes in a user gesture.
    if (videoRef.current) videoRef.current.muted = !next
    setSoundBlocked(false)
    setSoundOn(next)
    writeSoundOn(next)
  }
  // v1.22 fall vs send: the sender ghost (your send mapped onto this clip). Off until the viewer turns it on.
  const [senderOn, setSenderOn] = useState(false)
  const pairs = useMemo(() => comparisons(result), [result])
  const hasSender = useMemo(() => hasSenderGhost(result) || hasAlign(result), [result])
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
  // A send plays its whole video (2026-12-01): its attempt window comes from fall detection, which can be a few
  // seconds of a long send (0–2.8 s of 52 s on a real one). Coaching windows are for attempts only.
  const isSend = result.outcome === 'send'
  // A clean send: the job is a send, or the attempt on screen is (attempt.send). Then no tips of any kind.
  const clean = isSend || cur.send === true
  const trimmed = !isSend && (multi || cur.start > 0.05 || cur.end < duration - 0.05)
  const lo = trimmed && !full ? cur.start : 0
  const hi = trimmed && !full ? Math.min(cur.end, duration) : duration
  useFirstFrame(videoRef, active, lo, videoUrl)

  // Latest values for the paint loop without re-subscribing it.
  const layers = useMemo(() => layersFor(result.cues[activeCue]), [result, activeCue])
  // Ghosts (v1.12): the one whose window holds the current frame, for the attempt on screen; it does not depend on
  // the open cue. v1.11 ghosts (no `attempt`) still follow the open cue. Hidden with the overlay or by its toggle.
  const hasGhosts = useMemo(() => hasGhost(result), [result])
  const live = useRef({ result, features, overlayOn, layers, lo, hi, atts, att, ghostOn, activeCue, active, senderOn })
  useEffect(() => {
    live.current = { result, features, overlayOn, layers, lo, hi, atts, att, ghostOn, activeCue, active, senderOn }
  })

  const paint = useCallback((t: number) => {
    const canvas = canvasRef.current
    const box = boxRef.current
    if (!canvas || !box) return
    const { features: f, result: res, overlayOn: overlay, layers: ls, atts: as, att: sel, ghostOn: gOn, activeCue: oc, active: act, senderOn: sOn } = live.current
    // A feed neighbor draws nothing (only the active item draws the overlay).
    const on = overlay && act
    // The overlay uses the fall, target hold and ghost of the attempt on screen (in "full video", the one at time t).
    const a = as[attemptAt(as, t, sel)]
    const r = viewFor(res, a)
    const frame = frameAt(t, f)
    const gh = gOn ? ghostAt(ghostsFor(res, a?.index ?? 0, oc), frame) : null
    const sg = sOn ? senderGhostFor(res, a?.index ?? 0) : null
    // v1.30 (experimental): the sender's COG line and, near where you part, both holds.
    const al = sOn ? alignFor(res, a?.index ?? 0) : null
    const sa = al
      ? { trail: trailAt(al.cog.send, t), move: nearMove(al.diverge, t) && al.diverge?.move ? { fall: al.diverge.move.fall_xy, send: al.diverge.move.send_xy } : null }
      : null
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
    drawOverlay(ctx, f, r, frame, f.width / cssW, ls, gh, sg, sa)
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
  }, [overlayOn, layers, ghostOn, activeCue, active, senderOn, paint])
  useEffect(() => {
    const v = videoRef.current
    if (v) v.muted = mutedFor(sound, soundShown, active)
  }, [sound, soundShown, active, videoUrl])
  // Feed: an item that stops being the active one pauses.
  useEffect(() => {
    if (!active) videoRef.current?.pause()
  }, [active])

  const seek = (t: number) => {
    const v = videoRef.current
    if (!v) return
    setStarted(true)
    v.currentTime = Math.max(lo, Math.min(t, hi))
    setTime(v.currentTime)
  }

  // Desktop keyboard: ←/→ step the video back/forward 2 frames and pause. Skipped when something else owns the key
  // (an input, the scrubber, the tip card, an open sheet or dialog). Touch devices have no change.
  const stepRef = useRef<(dir: -1 | 1) => void>(() => {})
  useEffect(() => {
    stepRef.current = (dir) => {
    const v = videoRef.current
    if (!v) return
    const fps = features.fps || 30
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration
    v.pause()
    setStarted(true)
    const t = stepTime(v.currentTime, dir, fps, dur)
    if (t < lo || t > hi) setFull(true) // outside the play window: show the whole clip
    v.currentTime = t
    paint(t)
    setTime(t)
    }
  })
  useEffect(() => {
    if (!active || !window.matchMedia?.('(pointer: fine)').matches) return
    const onKey = (e: KeyboardEvent) => {
      const dir = frameStepDir(e, e.target as HTMLElement | null, !!document.querySelector('dialog[open]'))
      if (!dir) return
      e.preventDefault()
      stepRef.current(dir)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  // Switching between trimmed and full: keep the playhead inside the new window.
  useEffect(() => {
    const v = videoRef.current
    if (v && (v.currentTime < lo || v.currentTime > hi)) v.currentTime = lo
  }, [lo, hi])

  /** Show cue `i` at `time` (default: its best occurrence). Switches to the attempt that holds that moment. */
  const showCue = (i: number, time?: number) => {
    const v = videoRef.current
    openCue(i)
    setStarted(true)
    v?.pause()
    const t = time ?? result.cues[i].time
    const pos = attemptAt(atts, t, -1)
    if (pos !== -1 && pos !== att) setAtt(pos)
    if (pos === -1 && (t < lo || t > hi)) setFull(true) // outside every play window: show the whole clip
    // Set the time directly: lo/hi still belong to the previous attempt until the next render.
    if (v) v.currentTime = Math.max(0, Math.min(t, duration))
    setTime(t)
    // On a page, bring the video into view; in the feed the item already is the screen (scrolling would move the feed).
    if (!fill) boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }


  /** Pause and jump to a time inside the current window (fall evidence). */
  const showAt = (t: number) => {
    videoRef.current?.pause()
    seek(t)
  }

  /** v1.22: close Details, show the sender and pause at the compared moment (switching attempt when needed). */
  const jumpTo = (t: number) => {
    const v = videoRef.current
    setDetailsOpen(false)
    setStarted(true)
    setSenderOn(true)
    setOverlayOn(true)
    v?.pause()
    const pos = attemptAt(atts, t, -1)
    if (pos !== -1 && pos !== att) setAtt(pos)
    if (pos === -1 && (t < lo || t > hi)) setFull(true)
    if (v) v.currentTime = Math.max(0, Math.min(t, duration))
    setTime(t)
    if (!fill) boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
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

  /**
   * A clip that became the current one by swipe (not the first one on load) starts at once, no tap. Sound as the
   * viewer chose (on by default). A swipe is not a user gesture on iPhone, so play() may reject (NotAllowedError):
   * then play muted and show the sound button off; the next tap on it turns sound on. Never leave the clip paused.
   */
  const prevActive = useRef(active)
  useEffect(() => {
    const was = prevActive.current
    prevActive.current = active
    const v = videoRef.current
    if (!sound || !active || was || !v) return
    if (v.ended || v.currentTime >= hi - 0.02 || v.currentTime < lo) v.currentTime = lo
    v.muted = mutedFor(sound, soundShown, true)
    v.play().catch((err: unknown) => {
      if (v.error) return setVideoError(true)
      if (!v.muted && (err as DOMException | undefined)?.name === 'NotAllowedError') {
        setSoundBlocked(true)
        v.muted = true
        v.play().catch(() => {
          if (v.error) setVideoError(true)
        })
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  // A tap on the video shows a small round pause (or play) icon for about 600 ms (CSS fade; reduced motion: no fade).
  const [flash, setFlash] = useState<{ kind: 'pause' | 'play'; n: number } | null>(null)
  const flashTimer = useRef<number | undefined>(undefined)
  const flashIcon = (kind: 'pause' | 'play') => {
    window.clearTimeout(flashTimer.current)
    setFlash((f) => ({ kind, n: (f?.n ?? 0) + 1 }))
    flashTimer.current = window.setTimeout(() => setFlash(null), 600)
  }
  useEffect(() => () => window.clearTimeout(flashTimer.current), [])
  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      if (v.ended || v.currentTime >= hi - 0.02 || v.currentTime < lo) v.currentTime = lo
      startPlay(v)
      if (started) flashIcon('play') // the big play button covers the first play
    } else {
      v.pause()
      flashIcon('pause')
    }
  }

  // Cards on the video: the tips, starting at tip 1. (The fall reason shows in the "Why you fell" section below.)
  const wallClass: WallClass | undefined = result.wall?.class
  const cardPos = activeCue
  const cardTotal = result.cues.length
  const pickCard = (p: number) => openCue(p)
  // The list: in one-screen views with tips. The on-video tip card hides while it shows (the list replaces it).
  const listMode: 'side' | 'sheet' | null = fill && result.cues.length > 0 ? (wide ? 'side' : listOpen ? 'sheet' : null) : null
  const rows = useMemo(() => tipRows(result.cues), [result.cues])
  const openList = () => {
    opener.current = document.activeElement as HTMLElement | null
    setListOpen(true)
  }
  const closeList = useCallback(() => {
    setListOpen(false)
    // Back to the button that opened it (it is in the tip card, shown again on the next frame). When a row changed the
    // card, that button is gone: the current card's own "See all" link (or the card) takes the focus.
    const el = opener.current
    opener.current = null
    // Two frames: the card mounts, then places itself (it is "on" only once placed).
    const focusBack = () => {
      // Safari does not focus a button on click, so the opener may be <body>: prefer the card's own control.
      const card = boxRef.current?.querySelector<HTMLElement>('.tip-card.on')
      const own = card?.querySelector<HTMLElement>('.tip-open') ?? card
      const target = el?.isConnected && el.closest('.tip-card') ? el : own
      target?.focus()
    }
    requestAnimationFrame(() => requestAnimationFrame(focusBack))
  }, [])
  const pickRow = (r: TipRow) => {
    showCue(r.pos)
  }

  // Horizontal swipe on the video (every result view) = next/previous tip. Direction lock in the first 10 px:
  // sideways = tip; up/down = the page or the feed scrolls (`touch-action: pan-y`, the browser takes the pointer).
  // Controls on the video (scrubber, buttons, chips, the tip card) are not part of it. At the ends: a small bounce.
  const swipe = useRef<{ x: number; y: number; id: number; lock: 'h' | 'v' | null } | null>(null)
  const swiped = useRef(false)
  const [bounce, setBounce] = useState<{ d: number; n: number } | undefined>(undefined)
  const stepTip = (d: number) => {
    const to = cardPos + d
    if (to < 0 || to >= cardTotal) {
      setBounce((b) => ({ d, n: (b?.n ?? 0) + 1 }))
      return
    }
    pickCard(to)
  }
  // Hold for 2× (2026-12-01, `lib/holdSpeed.ts`): a press held 300 ms on the outer 30 % of either side, between the
  // control row and the timeline, plays at 2× until release (a paused video plays for the hold, then pauses again).
  // Moving 10 px first cancels it (the swipes win); once it runs, moves stop here, so the feed does not move.
  const [held2x, setHeld2x] = useState(false)
  const holdRef = useRef<HoldSpeed | null>(null)
  /** Made on first use (from handlers and effects only, never during render). */
  const getHold = () =>
    (holdRef.current ??= new HoldSpeed({
      video: () => videoRef.current,
      play: (hv) => {
        const v = hv as HTMLVideoElement
        const w = live.current
        if (v.ended || v.currentTime >= w.hi - 0.02 || v.currentTime < w.lo) v.currentTime = w.lo
        v.play().catch(() => v.error && setVideoError(true))
      },
      onChange: setHeld2x,
    }))
  useEffect(() => {
    // Released outside the video, tab hidden, slide left, unmounted: the hold ends.
    const onUp = (e: PointerEvent) => holdRef.current?.up(e.pointerId)
    const onHide = () => document.hidden && holdRef.current?.cancel()
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.removeEventListener('visibilitychange', onHide)
      holdRef.current?.cancel()
    }
  }, [])
  useEffect(() => {
    if (!active) holdRef.current?.cancel()
  }, [active])
  const inHoldArea = (e: ReactPointerEvent) => {
    const box = boxRef.current
    if (!box || e.button !== 0) return false
    const r = box.getBoundingClientRect()
    const top = box.querySelector('.vc-top')?.getBoundingClientRect().bottom ?? r.top
    const bottom = box.querySelector('.vc-bar')?.getBoundingClientRect().top ?? r.bottom
    return e.clientY > top && e.clientY < bottom && inHoldZone(e.clientX - r.left, r.width)
  }
  const swallowClick = () => {
    swiped.current = true // the click that follows must not toggle play
    window.setTimeout(() => (swiped.current = false), 400)
  }

  const onSwipeDown = (e: ReactPointerEvent) => {
    if ((e.target as Element).closest('.vc-bar, .vc-top, .vc-center, .tip-card, .vc-overlay, button, a')) return
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId, lock: null }
    if (inHoldArea(e)) getHold().down(e.pointerId, e.clientX, e.clientY)
  }
  const onSwipeMove = (e: ReactPointerEvent) => {
    if (holdRef.current?.move(e.pointerId, e.clientX, e.clientY)) {
      e.stopPropagation() // the feed (useFeedNav) never sees a drag that started as a hold
      return
    }
    const s0 = swipe.current
    if (!s0 || s0.id !== e.pointerId || s0.lock) return
    const dx = e.clientX - s0.x
    const dy = e.clientY - s0.y
    if (Math.hypot(dx, dy) >= LOCK_PX) s0.lock = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'
  }
  const onSwipeUp = (e: ReactPointerEvent) => {
    const s0 = swipe.current
    swipe.current = null
    if (holdRef.current?.up(e.pointerId)) {
      e.stopPropagation()
      swallowClick()
      return
    }
    if (!s0 || s0.id !== e.pointerId || s0.lock !== 'h' || result.cues.length === 0) return
    const dx = e.clientX - s0.x
    swallowClick()
    if (Math.abs(dx) < SWIPE_PX) return
    stepTip(dx < 0 ? 1 : -1)
  }

  const top = result.cues[0]
  const tipsOnVideo = top != null
  // Every result view: video (open cue on it), then "Why you fell" and the safety note, so the cue's title and
  // text are visible without scrolling.
  // User (2026-12-02): never show the safety note, on sends or attempts; everyone already knows it.
  const safety = null
  // The Details sheet (fill) has no "Why you fell": the why card on the video says it.
  const fallLine =
    !fill && !(full && multi) && cur.fall ? (
      <FallReasonLine
        fall={cur.fall}
        wall={wallClass}
        attempt={multi ? cur.index + 1 : null}
        onShow={(t) => {
          setDetailsOpen(false)
          showAt(t)
        }}
      />
    ) : null
  // Filming tips only ever show inside Analysis details. When the camera moved and the backend could not follow it,
  // hold checks were skipped (contract v1.6): then the tips come first there, because they changed the result.
  const tips = result.warnings ?? []
  const holdChecksSkipped = result.camera?.moved === true && result.camera.tracked !== true
  const aspect = `${features.width} / ${features.height}`

  const compare = (
    <>
      {pairs.length > 0 && (
        <CompareSection
          pairs={pairs}
          multi={multi}
          senderOn={senderOn}
          onToggle={() => setSenderOn((x) => !x)}
          onJump={jumpTo}
        />
      )}
    </>
  )
  const heroes = (
    <>
      {!top && clean && (
        <article className="cue-card hero">
          <p className="eyebrow">Sent ✓</p>
          <p className="cue-text">Clean send.</p>
        </article>
      )}
      {!top && !clean && (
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
    </>
  )
  const analysisSub =
    tips.length === 0
      ? 'Fall, wall, target hold and camera'
      : holdChecksSkipped
        ? 'Filming tips, fall, wall and camera'
        : 'Fall, wall, camera and filming tips'
  const analysisBody = (
    <>
      {tips.length > 0 && holdChecksSkipped && <FilmingTips tips={tips} first />}
      <dl className="details">
        {multi ? (
          atts.map((a) => (
            <div key={a.index} className="details-row">
              <dt>Attempt {a.index + 1}</dt>
              <dd>
                {a.fall ? `${reasonText(a.fall, wallClass)} at ${fmtClock(a.fall.time)}` : 'No fall found'}
                {` · ${a.cues.length} cue${a.cues.length === 1 ? '' : 's'}`}
              </dd>
            </div>
          ))
        ) : result.fall ? (
          <>
            <dt>Fall</dt>
            <dd>{reasonText(result.fall, wallClass)}</dd>
            {result.fall.kind_scores && (
              <>
                <dt>Reason scores</dt>
                <dd>{scoresText(result.fall, wallClass)}</dd>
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
    </>
  )
  const stillSection = (heading: boolean) => (
    <Section open={!!fill} heading={heading} className="stuck-tips" title="Still can’t do it?" sub="Practice, mindset and training tips">
      <StuckTips />
    </Section>
  )
  const analysisSection = (heading: boolean) => (
    <Section open={!!fill} heading={heading} title="Analysis details" sub={analysisSub}>
      {analysisBody}
    </Section>
  )

  /** Everything, in page order: inline under the video, or the (i) Details sheet. */
  const below = (
    <>
      {/* In the Details sheet the safety note comes first, then the notes about the video itself (v1.37). */}
      {fill && safety}
      {fill && filmingNotes.length > 0 && <FilmingNotes notes={filmingNotes} />}
      {compare}
      {heroes}
      {fallLine}
      {!fill && safety}
      {!clean && stillSection(true)}
      {analysisSection(true)}
    </>
  )
  /** ⋯ "Still can't do it?": the safety note (when there is one), then the tips. The sheet title is the heading. */
  const stillSheet = (
    <>
      {safety}
      {!clean && stillSection(false)}
    </>
  )
  /** ⋯ "Analysis details": filming notes and compare (their old order), the no-cue / sent note, then the block. */
  const analysisSheet = (
    <>
      {filmingNotes.length > 0 && <FilmingNotes notes={filmingNotes} />}
      {compare}
      {heroes}
      {analysisSection(false)}
    </>
  )

  return (
    <div className={'result' + (fill ? ' fill' : '') + (listMode ? ` tips-${listMode}` : '')}>

      <div
        className="player"
        style={{ '--player-max': `calc(62vh * ${features.width / features.height})`, '--ar': features.width / features.height } as CSSProperties}
      >
        {!compact && (multi || trimmed) && (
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
        <div className="player-body">
        <div
          className="video-stage"
          ref={stageRef}
          style={fill ? undefined : { aspectRatio: aspect, ...(stageMax ? { maxHeight: `${stageMax}px` } : null) }}
        >
          <div
            className={'video-box swipeable' + (held2x ? ' holding' : '')}
            ref={boxRef}
            style={{ aspectRatio: aspect }}
            onPointerDown={onSwipeDown}
            onPointerMove={onSwipeMove}
            onPointerUp={onSwipeUp}
            onPointerCancel={() => {
              swipe.current = null
              holdRef.current?.cancel()
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
          <video
            ref={videoRef}
            src={videoUrl}
            poster={poster}
            playsInline
            muted
            preload={preload}
            onPlay={() => {
              setStarted(true)
              onPlay?.()
            }}
            onLoadedMetadata={(e) => {
              if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration)
              if (sound) probeAudio(e.currentTarget)
            }}
            onTimeUpdate={sound && hasTrack === null ? (e) => probeAudio(e.currentTarget) : undefined}
            onError={() => setVideoError(true)}
            onClick={() => {
              if (swiped.current) return
              if (listMode === 'sheet') closeList() // a tap on the video closes the tips sheet
              else togglePlay()
            }}
          />
          <canvas ref={canvasRef} className="overlay" aria-hidden />
          {active && overlayOn && tipsOnVideo && result.cues[activeCue] && !listMode && (
            <TipOverlay
              boxRef={boxRef}
              features={features}
              time={time}
              card={cueCard(result.cues[activeCue])}
              pos={cardPos}
              total={cardTotal}
              counter={result.cues.length < 2 ? null : `${activeCue + 1} of ${result.cues.length}`}
              onPick={pickCard}
              onSeek={() => showCue(activeCue)}
              bounce={bounce}
              all={fill && !wide ? { label: seeAllLabel(result.cues.length), open: openList } : undefined}
            />
          )}
          {/* Big play button only until the first play, seek or cue jump. After that a tap on the video (or Space on
              the timeline) plays and pauses, so nothing covers the overlay of a paused moment (a cue, a fall, a scrub). */}
          {!started && !videoError && overlayOn && (
            <button type="button" className="vc-center" onClick={togglePlay} aria-label="Play">
              <PlayIcon />
            </button>
          )}
          {flash && !videoError && (
            <span key={flash.n} className={'vc-flash ' + flash.kind} aria-hidden="true">
              {flash.kind === 'pause' ? <PauseIcon /> : <PlayIcon />}
            </span>
          )}
          {videoError && (
            <div className="video-error">
              The video did not load. The link may have expired. Reload the page to get a new one.
            </div>
          )}
          {/* The one control row, inside the top of the video (it moves with the video). Left: back, then Ghost,
              Sender and Details (i). Right: Overlay (eye), Sound, Share, ⋯. All 40 px circles on one line. Overlay off
              hides everything on the video but the eye and the sound button; every other button keeps its slot
              (`vc-gone`, hidden but laid out) so the eye stays in the same spot. A tap on the video still plays/pauses. */}
          {topBar && (
          <div className={'vc-top' + (overlayOn ? '' : ' bare')}>
            <div className="vc-side start">
              {overlayOn && back && (
                <Link to={back.to} className="vc-icon" aria-label={back.label} title={back.label}>
                  <BackIcon />
                </Link>
              )}
              <div className="vc-top-group">
                {hasGhosts && (
                  <button
                    type="button"
                    className={'vc-icon' + (overlayOn ? '' : ' vc-gone')}
                    aria-pressed={ghostOn}
                    aria-label="Ghost"
                    title="Suggested movement"
                    onClick={toggleGhost}
                  >
                    <GhostIcon />
                  </button>
                )}
                {hasSender && (
                  <button
                    type="button"
                    className={'vc-icon vc-sender' + (overlayOn ? '' : ' vc-gone')}
                    aria-pressed={senderOn}
                    aria-label="Sender"
                    title={senderOn ? 'Hide your send over this attempt' : 'Show your send over this attempt'}
                    onClick={() => setSenderOn((x) => !x)}
                  >
                    <SenderIcon />
                  </button>
                )}
                {fill && typeof actions !== 'function' && (
                  <button
                    type="button"
                    className={'vc-icon' + (overlayOn ? '' : ' vc-gone')}
                    aria-label="Details"
                    title="Practice ideas, analysis details"
                    aria-haspopup="dialog"
                    onClick={() => setDetailsOpen('all')}
                  >
                    <InfoIcon />
                  </button>
                )}
              </div>
            </div>
            <div className="vc-side end">
              <button
                type="button"
                className="vc-icon"
                aria-pressed={overlayOn}
                aria-label="Overlay"
                title={overlayOn ? 'Hide overlay' : 'Show overlay'}
                onClick={() => setOverlayOn((x) => !x)}
              >
                <EyeIcon off={!overlayOn} />
              </button>
              {sound && hasTrack !== false && (
                // A playback control, not part of the overlay: it stays when the eye hides everything else.
                <button
                  type="button"
                  className="vc-icon"
                  aria-pressed={soundShown}
                  aria-label="Sound"
                  title={soundShown ? 'Mute' : 'Turn sound on'}
                  onClick={toggleSound}
                >
                  <SoundIcon on={soundShown} />
                </button>
              )}
              {/* Share and ⋯ stay mounted but hidden with the overlay off, so the eye does not move. */}
              <div className={'vc-actions' + (overlayOn ? '' : ' vc-gone')}>
                {typeof actions === 'function'
                  ? actions({ open: (section) => setDetailsOpen(section), safetyNote: false, clean })
                  : actions}
              </div>
            </div>
          </div>
          )}
          {overlayOn && (
          <div className="vc-bar">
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
              onToggle={togglePlay}
            />
          </div>
          )}
          {note && overlayOn && (
            <div className="tip-card on vc-note" role="status">
              {note}
            </div>
          )}
          {overlay && <div className="vc-overlay">{overlay}</div>}
          {/* Always in the DOM (a live region must exist before it speaks). No visible pill while holding for 2×
              (2026-12-01: the faster video says it); screen readers still hear it. */}
          <div className="sr-only" aria-live="polite">
            {held2x && 'Playing at 2 times speed'}
          </div>
          </div>
          {clipSteps}
        </div>
        {listMode && (
          <TipsList rows={rows} current={cardPos} wide={listMode === 'side'} onPick={pickRow} onClose={listMode === 'sheet' ? closeList : undefined} />
        )}
        </div>

        {videoNav && (
          <div className="clip-nav-row">
            <span className="clip-count">
              {videoNav.label}
              {videoNav.hint && <span className="clip-hint touch">{videoNav.hint}</span>}
              {videoNav.hintFine && <span className="clip-hint fine">{videoNav.hintFine}</span>}
            </span>
          </div>
        )}
      </div>


      {fill ? (
        detailsOpen && (
          <DetailsSheet
            key={detailsOpen}
            title={detailsOpen === 'still' ? 'Still can’t do it?' : detailsOpen === 'analysis' ? 'Analysis details' : 'Details'}
            onClose={() => setDetailsOpen(false)}
          >
            {detailsOpen === 'still' ? stillSheet : detailsOpen === 'analysis' ? analysisSheet : below}
          </DetailsSheet>
        )
      ) : (
        below
      )}
    </div>
  )
}

/** v1.37: the upload checks' notes on a ready result: each message, then its tip. Quiet (no warning colour). */
function FilmingNotes({ notes }: { notes: QualityNote[] }) {
  return (
    <section className="filming-notes" aria-labelledby="filming-notes-h">
      <p className="eyebrow" id="filming-notes-h">
        About this video
      </p>
      <ul>
        {notes.map((n) => (
          <li key={n.id}>
            <p>{n.message}</p>
            {n.tip && <p className="muted">{n.tip}</p>}
          </li>
        ))}
      </ul>
    </section>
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

/** Reason for the details list: label plus reason confidence (v1.8), or the old label. */
function reasonText(f: Fall, wall: WallClass | undefined): string {
  const r = fallReason(f, wall)
  if (!r.v18) return r.label
  const pct = `${Math.round((r.confidence ?? 0) * 100)}%`
  // v1.28: a "Probably …" reason gets no percent (on a close call kind_confidence is the gap between two reasons).
  if (r.hedged) return `${r.label} (close call)`
  return r.shown ? `${r.label} (${pct} sure)` : `${r.label} (best guess ${pct})`
}

function scoresText(f: Fall, wall: WallClass | undefined): string {
  return rankedScores(f)
    .map(([k, v]) => `${kindName(k, wall)} ${Math.round(v * 100)}%`)
    .join(' · ')
}

/** v1.8 "Why you fell" line under the player. Older results (no kind_confidence) show nothing here, as before. */
function FallReasonLine({
  fall,
  wall,
  attempt,
  onShow,
}: {
  fall: Fall
  wall: WallClass | undefined
  attempt: number | null
  onShow: (t: number) => void
}) {
  const r = fallReason(fall, wall)
  if (!r.v18) return null
  const line = r.shown ? evidenceLine(fall, 3, true, wall) : null
  const first = r.shown ? fall.evidence?.reduce((m, e) => Math.min(m, e.time), Infinity) : undefined
  return (
    <section className="fall-reason" aria-label="Why you fell">
      <p className="eyebrow">Why you fell{attempt != null ? ` · attempt ${attempt}` : ''}</p>
      {r.shown ? (
        <>
          <p className="fall-reason-label">
            <strong>{r.label}</strong>{' '}
            <span className="muted small">{r.hedged ? 'close call' : `${Math.round((r.confidence ?? 0) * 100)}% sure`}</span>
          </p>
          {line && <p className="small">{line}</p>}
          {first != null && Number.isFinite(first) && (
            <button type="button" className="link-btn small" onClick={() => onShow(first)}>
              Show this moment
            </button>
          )}
        </>
      ) : (
        <p className="small muted">{UNCLEAR_FALL}, so the app does not guess.</p>
      )}
    </section>
  )
}

/** Feed: everything that sits under the video on a page (safety note first), in a bottom sheet. */
function DetailsSheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return createPortal(
    <dialog
      ref={ref}
      className="sheet details-sheet"
      aria-labelledby="details-title"
      onClose={onClose}
      onCancel={onClose}
      // A tap on the backdrop (the dialog itself, outside the panel) closes it.
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="sheet-panel glass">
        <div className="row between">
          <h2 id="details-title" className="sheet-title">
            {title}
          </h2>
          <button type="button" className="btn ghost small" onClick={() => ref.current?.close()}>
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}

/**
 * v1.22: "Compared with your send", in Details. Per fall and send: aligned = Show sender, Jump to the moment,
 * "What the sender did differently" (the backend's sentences, as they are), and a link to the send; no_overlap =
 * one plain line (a normal outcome); walls_differ / unavailable = one muted line.
 */
function CompareSection({ pairs, multi, senderOn, onToggle, onJump }: {
  pairs: FallVsSend[]
  multi: boolean
  senderOn: boolean
  onToggle: () => void
  onJump: (t: number) => void
}) {
  const sendIds = [...new Set(pairs.map((p) => p.send_job_id))]
  return (
    <section className="compare" aria-labelledby="compare-title">
      <h3 id="compare-title" className="compare-title">
        Compared with your send
      </h3>
      {pairs.map((p, i) => {
        const muted = notComparedText(p)
        const al = alignedOf(p)
        const heading = [multi ? `Attempt ${p.attempt + 1}` : null, sendIds.length > 1 ? `Send ${sendIds.indexOf(p.send_job_id) + 1}` : null]
          .filter(Boolean)
          .join(' · ')
        return (
          <div key={`${p.send_job_id}-${p.attempt}-${i}`} className="compare-pair">
            {heading && <p className="eyebrow">{heading}</p>}
            {muted ? (
              // no_overlap is a normal outcome (different parts of the route): plain text. The others are muted.
              <>
                <p className={statusOf(p) === 'no_overlap' && !al ? 'compare-plain' : 'muted small'}>
                  {al ? 'We couldn’t compare single moves with your send, but we could line up the two climbs.' : muted}
                </p>
                {al && <AlignHint al={al} senderOn={senderOn} onToggle={onToggle} onJump={onJump} showToggle />}
              </>
            ) : (
              <>
                <div className="compare-actions">
                  {(p.ghost || al) && (
                    <button type="button" className={'chip compare-toggle' + (senderOn ? ' on' : '')} aria-pressed={senderOn} onClick={onToggle}>
                      {senderOn ? 'Hide sender' : 'Show sender'}
                    </button>
                  )}
                  {p.moment_t != null && (
                    <button type="button" className="chip" onClick={() => onJump(p.moment_t!)}>
                      Jump to the moment
                    </button>
                  )}
                </div>
                {p.differences.length ? (
                  <>
                    {/* Each item is a full sentence from the backend ("The sender … ."): shown as is. */}
                    <h4 className="compare-sub">What the sender did differently</h4>
                    <ul className="compare-diffs">
                      {p.differences.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="muted small">No clear difference at this moment.</p>
                )}
                {al && <AlignHint al={al} senderOn={senderOn} onToggle={onToggle} onJump={onJump} />}
                {!p.ghost && !al && <p className="muted small">No sender figure for this moment.</p>}
                <Link to={`/jobs/${p.send_job_id}`} className="small">
                  Open the send
                </Link>
              </>
            )}
          </div>
        )
      })}
    </section>
  )
}

/**
 * v1.30 (experimental): where you and the sender part, as a hint with a jump, and the size note. Never a verdict;
 * `cost` is never shown. The line on the video is the sender's centre (amber) next to yours.
 */
function AlignHint({ al, senderOn, onToggle, onJump, showToggle }: {
  al: FallAlign
  senderOn: boolean
  onToggle: () => void
  onJump: (t: number) => void
  showToggle?: boolean
}) {
  const scale = scaleText(al.scale?.ratio)
  return (
    <div className="compare-hint">
      <p className="compare-hint-tag">Hint · experimental</p>
      {al.diverge ? <p className="compare-plain">{divergeText(al.diverge)}</p> : <p className="compare-plain">The amber line on the video is the sender’s centre of gravity.</p>}
      <div className="compare-actions">
        {showToggle && (
          <button type="button" className={'chip compare-toggle' + (senderOn ? ' on' : '')} aria-pressed={senderOn} onClick={onToggle}>
            {senderOn ? 'Hide sender' : 'Show sender'}
          </button>
        )}
        {al.diverge && al.diverge.kind !== 'fall' && (
          <button type="button" className="chip" onClick={() => onJump(al.diverge!.move?.t ?? al.diverge!.fall_t)}>
            Show where you part
          </button>
        )}
      </div>
      {al.diverge?.move && (al.diverge.move.fall_xy || al.diverge.move.send_xy) && (
        <p className="muted small">On the video: a solid ring marks your hold, a dashed amber ring the sender’s.</p>
      )}
      {scale && <p className="muted small">{scale}</p>}
    </div>
  )
}

/**
 * A titled block of the details. In the ⋯ Details sheet (`open`) it is a plain section with a heading, its content
 * shown at once (2026-12-02); inline under the video (no sheet) it stays a closed disclosure, as before.
 */
function Section({ open, heading = true, title, sub, className, children }: { open: boolean; heading?: boolean; title: string; sub: string; className?: string; children: ReactNode }) {
  if (open)
    return (
      <section className={'details-section' + (className ? ` ${className}` : '')} aria-label={heading ? undefined : title}>
        {heading && <h3 className="details-section-title">{title}</h3>}
        {children}
      </section>
    )
  return (
    <details className={'disclosure' + (className ? ` ${className}` : '')}>
      <summary>
        <span className="disclosure-text">
          <span className="disclosure-title">{title}</span>
          <span className="disclosure-sub">{sub}</span>
        </span>
        <span className="chev" aria-hidden />
      </summary>
      {children}
    </details>
  )
}

/** The coach's tips for a move that still won't go (2026-12-02: projecting, mindset, choosing climbs and training). */
function StuckTips() {
  return (
    <>
      <h4>Practice the move</h4>
      <ul>
        <li>
          <strong>Make it easier first.</strong> Use better holds, a lower wall angle or an extra foothold, or have someone
          spot you.
        </li>
        <li>
          <strong>Start higher.</strong> If you keep falling on the first move, start from a later position and try the
          moves after it. Use other holds to get there. When the rest goes, you stay motivated for the hard move.
        </li>
        <li>
          <strong>Learn one position at a time.</strong> Try single moves, with a little help if you need it. If you can
          hold a position, or nearly hold it, you can learn it.
        </li>
        <li>
          <strong>Feel the end position.</strong> Get into the finish position from below and hang there.
        </li>
        <li>
          <strong>Use a light spot, or add holds.</strong> A partner can take some of your weight while you learn the
          move. Alone, pull into position on good holds along the path of your hands, then try the real move.
        </li>
        <li>
          <strong>Feel a bad slab foothold first.</strong> Before you climb, feel it with your thumb. Find the small dish or
          angle change you cannot see, and stand there.
        </li>
        <li>
          <strong>Get the timing.</strong> Some moves, like a paddle dyno, are about timing. Practice until the timing feels
          right. Do not force it with power.
        </li>
        <li>
          <strong>Manage attempts.</strong> Rest 3 minutes. Stop when your tries get worse.
        </li>
      </ul>
      <h4>Mindset</h4>
      <ul>
        <li>
          <strong>Stay on it when it feels uncomfortable.</strong> One try teaches nothing. Each extra try gets you a
          little closer.
        </li>
        <li>
          <strong>Learn, don’t just top.</strong> On a climb that is not your style, aim to learn something. Be proud of
          the time you spend on it.
        </li>
        <li>
          <strong>Dislike a style? Work at it.</strong> You often dislike a style because you are not good at it yet. Work
          at it, and you will likely start to enjoy it.
        </li>
        <li>
          <strong>Expect it to feel hard.</strong> A send at your limit still feels like the hardest thing you have done.
          Do not wait for a trick that makes it easy.
        </li>
      </ul>
      <h4>Choosing climbs and training</h4>
      <ul>
        <li>
          <strong>Pick climbs that look hard for you, not by the grade.</strong> A quick high-grade send teaches little.
          After each climb, ask what you learned.
        </li>
        <li>
          <strong>Mix it up.</strong> If you repeat climbs that suit your strengths, you stop getting better. Climbs that
          challenge you, at any grade, make you a better climber.
        </li>
        <li>
          <strong>Train what holds you back.</strong> Some moves are hard only because of flexibility or strength. Train
          your flexibility, fingers or upper body, and the move can become easy.
        </li>
      </ul>
    </>
  )
}
