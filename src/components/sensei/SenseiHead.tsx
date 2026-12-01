/**
 * Header logo: the sensei's head from the user's art (rice hat, face, brows, eyes, mustache, beard), simplified for
 * 26 px: no hat weave, highlight dots or cheek blush, and strokes thick enough to read (about 1.5 px on screen).
 * Cropped tightly around the hat and beard; the width follows the height. Still by default; while the logo link is
 * hovered or keyboard-focused, the beard sways, the eyes blink once and the hat tilts, then it settles (`.sh-*` in
 * styles.css, motion only under no-preference). The outer silhouette uses --ss-head-line (light in dark mode).
 * Always decorative (aria-hidden).
 */
export function SenseiHead({ size, className = '' }: { size: number; className?: string }) {
  return (
    <svg
      className={'sensei-head' + (className ? ' ' + className : '')}
      viewBox="-80 -62 160 132"
      width={Math.round((size * 160) / 132)}
      height={size}
      aria-hidden
      focusable="false"
    >
      <ellipse cx="0" cy="3" rx="44" ry="41" fill="#fde6d6" className="sh-rim" strokeWidth="7" />
      <g fill="none" strokeLinecap="round">
        <path d="M-27,5 Q-19,-2 -11,2" stroke="#06283A" strokeWidth="14" />
        <path d="M27,5 Q19,-2 11,2" stroke="#06283A" strokeWidth="14" />
        <path d="M-27,5 Q-19,-2 -11,2" stroke="#fff" strokeWidth="7" />
        <path d="M27,5 Q19,-2 11,2" stroke="#fff" strokeWidth="7" />
      </g>
      <g className="sh-eyes" fill="#06283A">
        <ellipse cx="-16" cy="15" rx="7" ry="9" />
        <ellipse cx="16" cy="15" rx="7" ry="9" />
      </g>
      <path className="sh-beard" d="M-15,28 Q-19,48 0,64 Q19,48 15,28 Z" fill="#fff" stroke="#06283A" strokeWidth="5" strokeLinejoin="round" />
      <path
        d="M0,25 C-6,19 -18,19 -24,26 C-28,31 -24,36 -19,33 C-12,33 -6,32 0,30 C6,32 12,33 19,33 C24,36 28,31 24,26 C18,19 6,19 0,25 Z"
        fill="#fff"
        stroke="#06283A"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        className="sh-hat sh-rim"
        d="M-74,-4 Q-38,-31 -4,-55 Q0,-58 4,-55 Q38,-31 74,-4 Q72,4 62,2 Q0,9 -62,2 Q-72,4 -74,-4 Z"
        fill="#0A3E58"
        strokeWidth="7"
        strokeLinejoin="round"
      />
    </svg>
  )
}
