import { Children, useEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  label: string
  children: ReactNode
  /** Slide to show when it changes (e.g. the cue picked on the scrubber). */
  goTo?: number | null
}

/** Swipeable row of slides (CSS scroll-snap) with dots. One slide fills the width; the next one peeks in. */
export function Carousel({ label, children, goTo }: Props) {
  const slides = Children.toArray(children)
  const track = useRef<HTMLDivElement>(null)
  const [cur, setCur] = useState(0)

  const scrollTo = (i: number) => {
    const el = track.current?.children[i] as HTMLElement | undefined
    if (el && track.current) track.current.scrollTo({ left: el.offsetLeft - track.current.offsetLeft, behavior: 'smooth' })
  }

  useEffect(() => {
    if (goTo != null && goTo >= 0 && goTo < slides.length) scrollTo(goTo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo])

  const onScroll = () => {
    const t = track.current
    if (!t) return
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
    setCur(best)
  }

  if (slides.length === 0) return null
  return (
    <section className="carousel" role="region" aria-roledescription="carousel" aria-label={label}>
      <div className="carousel-track" ref={track} onScroll={onScroll}>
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
              onClick={() => scrollTo(i)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
