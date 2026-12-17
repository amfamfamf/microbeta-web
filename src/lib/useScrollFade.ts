import { useEffect, useRef } from 'react'

/**
 * For a sideways-scrolling row: centres the child marked `data-active="true"` on load (and when `centerKey` changes), and keeps
 * `data-fade-l` / `data-fade-r` ("1" or "0") on the row so CSS can fade the edge that has more to scroll to (`.scroll-fade`).
 * The row needs `position: relative` (offsets are read from it).
 */
export function useScrollFade<T extends HTMLElement>(centerKey: unknown) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      el.dataset.fadeL = el.scrollLeft > 2 ? '1' : '0'
      el.dataset.fadeR = el.scrollLeft + el.clientWidth < el.scrollWidth - 2 ? '1' : '0'
    }
    const active = el.querySelector<HTMLElement>('[data-active="true"]')
    if (active) el.scrollLeft = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2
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
