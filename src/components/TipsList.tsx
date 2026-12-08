import { useEffect, useId, useRef, useSyncExternalStore, type PointerEvent } from 'react'
import { fmtClock } from '../lib/time'
import { sheetShouldClose, type TipRow } from '../lib/tipsList'

const WIDE = '(min-width: 768px)'
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(WIDE)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}
/** True from 768 px: the tips list is a side panel, always open. */
// eslint-disable-next-line react-refresh/only-export-components
export const useWideTips = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false)

/**
 * The tips list (2026-12-01, every one-screen result view): every tip, each a ≥ 44 px row (title, m:ss, then its
 * parts in the card's order: what happened (muted), do this, Why:, Check: (muted); the full text, never clamped, 2026-12-08). A tap jumps to that moment and pauses there; the row becomes the current one
 * (accent, aria-current). Phones: a sheet under the video (the video shrinks above it, nothing covers it), closed by
 * ✕, a drag down on its handle, Escape or a tap on the video. From 768 px: a panel right of the video, always open.
 * Vertical swipes and the wheel inside it scroll the list only (the feeds ignore them: `.tips-list`).
 */
export function TipsList({
  rows,
  current,
  wide,
  onPick,
  onClose,
}: {
  rows: TipRow[]
  current: number
  wide: boolean
  onPick: (row: TipRow) => void
  /** Phones only. */
  onClose?: () => void
}) {
  const listRef = useRef<HTMLOListElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const drag = useRef<{ id: number; y: number } | null>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const hId = useId()

  // Phone sheet: focus moves into it on open (back to the button on close: ResultView).
  useEffect(() => {
    if (!wide) headRef.current?.focus()
  }, [wide])
  // Keep the current row in view (inside the list only: the page and the feed never scroll).
  useEffect(() => {
    const list = listRef.current
    const row = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!list || !row) return
    const top = row.offsetTop - list.offsetTop
    if (top < list.scrollTop || top + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTo({ top: Math.max(0, top - 8), behavior: 'smooth' })
  }, [current])
  // Escape closes the sheet.
  useEffect(() => {
    if (wide || !onClose) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [wide, onClose])

  // Drag the handle down to close; the sheet follows the finger.
  const onDown = (e: PointerEvent) => {
    if (wide) return
    drag.current = { id: e.pointerId, y: e.clientY }
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !sheetRef.current) return
    sheetRef.current.style.transform = `translateY(${Math.max(0, e.clientY - d.y)}px)`
  }
  const onUp = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (sheetRef.current) sheetRef.current.style.transform = ''
    if (d && d.id === e.pointerId && sheetShouldClose(e.clientY - d.y)) onClose?.()
  }

  return (
    <section
      ref={sheetRef}
      className={'tips-list ' + (wide ? 'side' : 'sheet')}
      role={wide ? 'region' : 'dialog'}
      aria-modal={wide ? undefined : false}
      aria-labelledby={hId}
    >
      <div
        className="tips-head"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          drag.current = null
          if (sheetRef.current) sheetRef.current.style.transform = ''
        }}
      >
        {!wide && <span className="tips-grip" aria-hidden />}
        <h2 id={hId} ref={headRef} tabIndex={-1}>
          Tips
        </h2>
        {!wide && (
          <button type="button" className="tips-close" aria-label="Close tips" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      <ol className="tips-rows" ref={listRef}>
        {rows.map((r) => (
          <li key={r.pos}>
            <button
              type="button"
              className="tips-row"
              aria-current={r.pos === current ? 'true' : undefined}
              onClick={() => onPick(r)}
            >
              <span className="tips-row-title">
                {r.title}
              </span>
              {r.time != null && <span className="tips-row-time">{fmtClock(r.time)}</span>}
              {r.parts ? (
                <span className="tips-row-parts">
                  {r.parts.map((p) => (
                    <span key={p.key} className={'tips-row-part tips-row-' + p.key}>
                      {p.label && <span className="tips-row-label">{p.label}:</span>}{' '}
                      {p.text}
                    </span>
                  ))}
                </span>
              ) : (
                r.text && <span className="tips-row-text">{r.text}</span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
