import { useEffect, useRef } from 'react'

interface OverlayProps {
  /** Object URL of the clip. */
  src: string
  label: string
  onClose: () => void
}

/**
 * Full-screen player for every browser except iPhone Safari: a full-viewport overlay (dark backdrop, video
 * contained, native controls, sound off, close ✕) that also asks for real full screen. Escape closes; leaving full
 * screen closes; closing stops playback. The caller returns focus to the thumbnail.
 */
export function VideoOverlay({ src, label, onClose }: OverlayProps) {
  const box = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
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
    }
    document.addEventListener('fullscreenchange', onFs)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      document.removeEventListener('keydown', onKey)
      if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  return (
    <div className="video-viewer" ref={box} role="dialog" aria-modal="true" aria-label={label}>
      <video src={src} controls muted autoPlay playsInline preload="auto" />
      <button ref={closeBtn} type="button" className="video-viewer-close" aria-label="Close video" onClick={onClose}>
        ✕
      </button>
    </div>
  )
}
