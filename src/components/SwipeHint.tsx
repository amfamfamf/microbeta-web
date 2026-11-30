/**
 * The hint itself, drawn over the current clip's video: a scrim, a hand swiping up (finger travels up with a trail,
 * fades, repeats), a bouncing chevron and "Swipe up for more clips". Reduced motion: the same, still. A tap on it only
 * dismisses it (the page-level listener in `useSwipeHint`); the click stops here so the video does not play.
 */
export function SwipeHint({ fading }: { fading: boolean }) {
  return (
    <div className={'swipe-hint' + (fading ? ' fading' : '')} role="note" onClick={(e) => e.stopPropagation()}>
      <svg className="swipe-hint-chevron" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
        <path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="swipe-hint-track" aria-hidden="true">
        <span className="swipe-hint-trail" />
        {/* Pointing hand (after Lucide "pointer", ISC license), fingers lengthened: index fingertip centre is at
            (8, 1) in the viewBox = (16 px, 6 px) from the svg's top-left; the trail in styles.css is aligned to it. */}
        <svg className="swipe-hint-hand" viewBox="0 -2 24 26" width="48" height="52">
          <g fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 14a8 8 0 0 1-8 8" />
            <path d="M18 11V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1" />
            <path d="M14 10V7.5a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" />
            <path d="M10 9.5V1a2 2 0 0 0-2-2a2 2 0 0 0-2 2v13" />
            <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
          </g>
        </svg>
      </div>
      <p className="swipe-hint-label">Swipe up for more clips</p>
    </div>
  )
}
