import { useEffect, useRef } from 'react'

/**
 * For a sideways-scrolling row: centres the child marked `data-active="true"` on load (and when `centerKey` changes), and keeps
 * `data-fade-l` / `data-fade-r` ("1" or "0") on the row so CSS can fade the edge that has more to scroll to (`.scroll-fade`).
 * The row needs `position: relative` (offsets are read from it).
 */
export function useScrollFade<T extends HTMLElement>(centerKey: unknown) {
  const ref = useRef<T>(null)
  const first = useRef(true)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      el.dataset.fadeL = el.scrollLeft > 2 ? '1' : '0'
      el.dataset.fadeR = el.scrollLeft + el.clientWidth < el.scrollWidth - 2 ? '1' : '0'
    }
    const active = el.querySelector<HTMLElement>('[data-active="true"]')
    if (active) {
      const left = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2
      // Later changes (a phase move) glide; the first one on load jumps. Reduced motion: always a jump.
      const glide = !first.current && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
      if (glide && typeof el.scrollTo === 'function') el.scrollTo({ left, behavior: 'smooth' })
      else el.scrollLeft = left
      first.current = false
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [centerKey])
  return ref
}
