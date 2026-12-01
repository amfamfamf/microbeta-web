/** Holds on the wall (all whole inside the 48 px box): two hand holds up top, two lower ones it drops past. */
const HOLDS = [
  [17.5, 10.5],
  [30.5, 10.5],
  [14, 25],
  [34, 30],
]

/**
 * My climbs empty card: the stick figure (ClimbFigure's look: `--accent` figure, `--text-muted` holds) on the holds,
 * a hand slips, it drops past the holds, lands on its feet on the pad (knees bend), sits back and rolls onto its back,
 * then rests lying on the pad line. 1.8 s, once when the card appears; `replayKey` changes replay it from frame 0
 * (remount). Reduced motion: the lying pose only.
 * Decorative (aria-hidden).
 */
export function FallFigure({ size = 52, replayKey = 0 }: { size?: number; replayKey?: number }) {
  return (
    <svg key={replayKey} className="fall-fig" viewBox="0 0 48 48" width={size} height={size} aria-hidden focusable="false">
      <g className="fl-wall">
        {HOLDS.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="2" />
        ))}
        <line x1="10" y1="46.5" x2="38" y2="46.5" />
      </g>
      <g className="fl-body">
        <g className="fl-fig">
          <circle cx="24" cy="13.5" r="3" />
          <line x1="24" y1="17" x2="24" y2="29" />
          <line className="fl-limb fl-lh" x1="24" y1="19" x2="24" y2="9" />
          <line className="fl-limb fl-rh" x1="24" y1="19" x2="24" y2="9" />
          <line className="fl-limb fl-lf" x1="24" y1="29" x2="24" y2="40" />
          <line className="fl-limb fl-rf" x1="24" y1="29" x2="24" y2="40" />
        </g>
      </g>
    </svg>
  )
}
