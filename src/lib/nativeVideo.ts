type IOSVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void
  webkitDisplayingFullscreen?: boolean
}

/**
 * iPhone Safari: no element Fullscreen API (document.fullscreenEnabled is false), but <video> has
 * webkitEnterFullscreen(), the native player (scrub, unmute, Done). iPad and desktop Safari have the standard API.
 */
export function isIPhoneSafari(): boolean {
  return typeof document !== 'undefined' && !document.fullscreenEnabled && 'webkitEnterFullscreen' in HTMLVideoElement.prototype
}

/**
 * Plays `file` in the iOS native full-screen player, muted, from the start. Call it from the tap itself: iOS only
 * allows play() and webkitEnterFullscreen() inside a user gesture. Done / closing stops playback and calls onClose.
 */
export function playNativeIOS(file: File, onClose: () => void): void {
  const url = URL.createObjectURL(file)
  const v = document.createElement('video') as IOSVideo
  v.src = url
  v.muted = true
  v.controls = true
  v.preload = 'auto'
  // playsInline, so play() does not open the player on its own before webkitEnterFullscreen() is called.
  v.playsInline = true
  v.setAttribute('playsinline', '')
  // Off screen, not display:none (iOS will not play a hidden element).
  v.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;'
  document.body.appendChild(v)
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    v.pause()
    v.removeAttribute('src')
    v.load()
    v.remove()
    URL.revokeObjectURL(url)
    onClose()
  }
  v.addEventListener('webkitendfullscreen', close)
  v.addEventListener('ended', () => {
    if (!v.webkitDisplayingFullscreen) close()
  })
  const enter = () => {
    try {
      v.webkitEnterFullscreen?.()
    } catch {
      // Not ready yet (no metadata): try again when it is.
      v.addEventListener('loadedmetadata', () => v.webkitEnterFullscreen?.(), { once: true })
    }
  }
  void v.play().catch(() => {})
  enter()
}
