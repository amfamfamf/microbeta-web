import { useEffect, useRef, useState } from 'react'

export interface ViewerItem {
  /** Object URL of the clip. */
  src: string
  /** What it is, e.g. "the video from 4:46 PM · 0:06". */
  label: string
}

interface OverlayProps {
  items: ViewerItem[]
  /** Which item opens first. */
  start?: number
  onClose: () => void
}

/**
 * Full-screen player for every browser except iPhone Safari: a full-viewport overlay (dark backdrop, video
 * contained, native controls, sound off, close ✕) that also asks for real full screen. Escape closes; leaving full
 * screen closes; closing stops playback. The caller returns focus to the thumbnail.
 * Several items (a route's videos): ‹ › buttons at the sides, ArrowLeft / ArrowRight, or a sideways swipe go to the
 * previous / next video; "2 of 3" under the ✕. No wrap-around.
 */
export function VideoOverlay({ items, start = 0, onClose }: OverlayProps) {
  const box = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState(() => Math.min(Math.max(0, start), items.length - 1))
  const many = items.length > 1
  const step = (d: -1 | 1) => setAt((i) => Math.min(items.length - 1, Math.max(0, i + d)))
  const onCloseRef = useRef(onClose)
  const stepRef = useRef(step)
  useEffect(() => {
    onCloseRef.current = onClose
    stepRef.current = step
  })

  useEffect(() => {
    const el = box.current
    closeBtn.current?.focus()
    // Still inside the tap's activation window, so the browser allows it. If it refuses, the overlay already
    // covers the viewport.
    if (el?.requestFullscreen && document.fullscreenEnabled) el.requestFullscreen().catch(() => {})
    let wasFull = false
    const onFs = () => {
      if (document.fullscreenElement === el) wasFull = true
      else if (wasFull) onCloseRef.current()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
      else if (e.key === 'ArrowLeft') stepRef.current(-1)
      else if (e.key === 'ArrowRight') stepRef.current(1)
    }
    document.addEventListener('fullscreenchange', onFs)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      document.removeEventListener('keydown', onKey)
      if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  // Sideways swipe (mostly horizontal, at least 50 px) = previous / next.
  const touch = useRef<{ x: number; y: number } | null>(null)
  const item = items[at]
  return (
    <div
      className="video-viewer"
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${item.label}`}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current
        touch.current = null
        if (!t || !many) return
        const dx = e.changedTouches[0].clientX - t.x
        const dy = e.changedTouches[0].clientY - t.y
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
      }}
    >
      <video key={item.src} src={item.src} controls muted autoPlay playsInline preload="auto" />
      <button ref={closeBtn} type="button" className="video-viewer-close" aria-label="Close video" onClick={onClose}>
        ✕
      </button>
      {many && (
        <>
          <p className="video-viewer-count" aria-live="polite">
            {at + 1} of {items.length}
          </p>
          <button type="button" className="video-viewer-nav prev" aria-label="Previous video" disabled={at === 0} onClick={() => step(-1)}>
            ‹
          </button>
          <button
            type="button"
            className="video-viewer-nav next"
            aria-label="Next video"
            disabled={at === items.length - 1}
            onClick={() => step(1)}
          >
            ›
          </button>
        </>
      )}
    </div>
  )
}
