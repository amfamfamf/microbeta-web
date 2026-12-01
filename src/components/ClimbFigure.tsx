/** Holds on the wall: two per 18 px band, repeated so the wall can scroll in a seamless loop. */
const HOLDS = [-18, 0, 18, 36].flatMap((y) => [
  [16, y + 4],
  [32, y + 13],
])

/**
 * The climbing stick figure (loader and header logo): hand, foot, hand, foot in a 1.8 s loop, inline SVG + CSS
 * keyframes (`.cl-*` in styles.css). With `holds`, a short wall scrolls down one band per loop, so the figure climbs
 * without a reset jump; without it (small sizes, where holds turn to noise) only the limbs move, on a tighter crop.
 * Figure in `--accent`, holds in `--text-muted`. Reduced motion: a still figure. Always decorative (aria-hidden).
 */
export function ClimbFigure({
  size,
  holds = true,
  className = '',
}: {
  size: number
  holds?: boolean
  className?: string
}) {
  return (
    <svg
      className={'climb-fig' + (className ? ' ' + className : '')}
      viewBox={holds ? '0 0 48 48' : '6 5 36 38'}
      width={holds ? size : Math.round((size * 36) / 38)}
      height={size}
      aria-hidden
      focusable="false"
    >
      {holds && (
        <g className="cl-wall">
          {HOLDS.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="2" />
          ))}
        </g>
      )}
      <g className="cl-fig">
        <circle cx="24" cy="13.5" r="3" />
        <line x1="24" y1="17" x2="24" y2="29" />
        <line className="cl-limb cl-lh" x1="24" y1="19" x2="24" y2="9" />
        <line className="cl-limb cl-rh" x1="24" y1="19" x2="24" y2="9" />
        <line className="cl-limb cl-lf" x1="24" y1="29" x2="24" y2="40" />
        <line className="cl-limb cl-rf" x1="24" y1="29" x2="24" y2="40" />
      </g>
    </svg>
  )
}
