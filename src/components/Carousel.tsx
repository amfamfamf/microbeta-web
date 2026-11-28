import { Children, useEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  label: string
  children: ReactNode
  /** Slide to show when it changes (e.g. the cue picked on the scrubber). */
  goTo?: number | null
  /** The viewer settled on a slide (swipe or dots). Not called for moves made through `goTo`. */
  onSelect?: (index: number) => void
  /** The viewer touched, dragged or wheeled the track. */
  onUserScroll?: () => void
}

/** Swipeable row of slides (CSS scroll-snap) with dots. One slide fills the width; the next one peeks in. */
export function Carousel({ label, children, goTo, onSelect, onUserScroll }: Props) {
  const slides = Children.toArray(children)
  const track = useRef<HTMLDivElement>(null)
  const [cur, setCur] = useState(0)
  const curRef = useRef(0)
  // While a goTo scroll runs, the slides it passes are not reported as the viewer's choice.
  const target = useRef<number | null>(null)
  const settle = useRef<number | undefined>(undefined)

  const scrollTo = (i: number) => {
    const el = track.current?.children[i] as HTMLElement | undefined
    if (el && track.current) track.current.scrollTo({ left: el.offsetLeft - track.current.offsetLeft, behavior: 'smooth' })
  }

  useEffect(() => {
    if (goTo == null || goTo < 0 || goTo >= slides.length || goTo === curRef.current) return
    target.current = goTo
    scrollTo(goTo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo])

  useEffect(() => () => window.clearTimeout(settle.current), [])

  const nearest = () => {
    const t = track.current
    if (!t) return 0
    const kids = Array.from(t.children) as HTMLElement[]
    let best = 0
    let bestD = Infinity
    kids.forEach((k, i) => {
      const d = Math.abs(k.offsetLeft - t.offsetLeft - t.scrollLeft)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return best
  }

  const onScroll = () => {
    const best = nearest()
    curRef.current = best
    setCur(best)
    // Report once the scroll has stopped, so a long swipe does not report every slide it passes.
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      const at = nearest()
      if (target.current != null) {
        if (at === target.current) target.current = null
        return
      }
      onSelect?.(at)
    }, 140)
  }

  const userScroll = () => {
    target.current = null
    onUserScroll?.()
  }

  if (slides.length === 0) return null
  return (
    <section className="carousel" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        className="carousel-track"
        ref={track}
        onScroll={onScroll}
        onPointerDown={userScroll}
        onTouchStart={userScroll}
        onWheel={userScroll}
      >
        {slides.map((s, i) => (
          <div
            key={i}
            className="carousel-slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${slides.length}`}
          >
            {s}
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="carousel-dots">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              className={'carousel-dot' + (i === cur ? ' on' : '')}
              aria-label={`Go to ${i + 1} of ${slides.length}`}
              aria-current={i === cur}
              onClick={() => {
                userScroll()
                scrollTo(i)
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
}
