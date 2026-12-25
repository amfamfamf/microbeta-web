import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { clampIndex, keyTarget, slideIndex } from '../lib/carousel'

export type Slide = { id: string; title: string; sub?: string; preview: ReactNode }

/**
 * Swipeable value props (2026-12-18): CSS scroll-snap, one phone per view (centred) with a peek of its neighbours (three on wide screens, the middle one larger), dots, arrows on wide
 * screens, arrow keys. No autoplay. Smooth scrolling is off when the viewer asks for reduced motion.
 */
export function HomeCarousel({ slides, label }: { slides: Slide[]; label: string }) {
  const track = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const id = useId()
  const count = slides.length

  const go = useCallback(
    (i: number) => {
      const el = track.current
      if (!el) return
      const n = clampIndex(i, count)
      const slide = el.children[n] as HTMLElement | undefined
      if (!slide) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollTo({ left: slide.offsetLeft - el.offsetLeft - (el.clientWidth - slide.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' })
      setAt(n)
    },
    [count],
  )

  useEffect(() => {
    const el = track.current
    if (!el) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const first = el.children[0] as HTMLElement | undefined
        const second = el.children[1] as HTMLElement | undefined
        const step = first && second ? second.offsetLeft - first.offsetLeft : el.clientWidth
        setAt(slideIndex(el.scrollLeft, step, count))
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [count])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const to = keyTarget(e.key, at, count)
    if (to === null) return
    e.preventDefault()
    go(to)
  }

  return (
    <section className="home-carousel" role="region" aria-roledescription="carousel" aria-label={label}>
      <div className="hc-track" ref={track} tabIndex={0} onKeyDown={onKeyDown} aria-label={`${label}. Use the arrow keys to move.`}>
        {slides.map((s, i) => (
          <div className="hc-slide" key={s.id} data-active={i === at ? '' : undefined} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`} aria-labelledby={`${id}-${s.id}`}>
            <div className="hc-preview">
              {s.preview}
              {/* A neighbour is a button over its screenshot: a click or Enter/Space brings it to the centre, and nothing inside the image receives the click. The active one has none. */}
              {i !== at && (
                <button type="button" className="hc-hit" aria-label={`Show slide ${i + 1}: ${s.title}`} onClick={() => go(i)} />
              )}
            </div>
            <h3 className="hc-title" id={`${id}-${s.id}`}>
              {s.title}
            </h3>
            {s.sub && <p className="hc-sub">{s.sub}</p>}
          </div>
        ))}
      </div>
      <div className="hc-nav">
        <button type="button" className="hc-arrow" aria-label="Previous" disabled={at === 0} onClick={() => go(at - 1)}>
          <span aria-hidden="true">‹</span>
        </button>
        <div className="hc-dots" role="group" aria-label="Choose a slide">
          {slides.map((s, i) => (
            <button key={s.id} type="button" className="hc-dot" aria-label={`Show ${i + 1} of ${count}: ${s.title}`} aria-current={i === at ? 'true' : undefined} onClick={() => go(i)}>
              <span aria-hidden="true" />
            </button>
          ))}
        </div>
        <button type="button" className="hc-arrow" aria-label="Next" disabled={at === count - 1} onClick={() => go(at + 1)}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </section>
  )
}
