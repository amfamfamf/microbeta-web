import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

interface Props {
  /** The routes, in order. */
  routes: { key: string; name: string }[]
  /** The route this video is in. */
  value: string
  /** Called with a route key, or 'new' for "New route". */
  onChange: (key: string) => void
}

const MENU_W = 200

/**
 * "Move to route" for one video: a small "Move" button (move-to icon + label) and a menu that opens directly below it (a native
 * select's menu cannot be placed; on iOS it opened over the row). The route itself is the section heading, so the
 * button does not repeat it. Same pattern as AddVideo:
 * aria-haspopup menu, Escape and outside tap close, focus returns to the button. Arrow keys move between items.
 * "New route" is always last.
 */
export function RoutePicker({ routes, value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [alignRight, setAlignRight] = useState(true)
  const id = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const current = routes.find((r) => r.key === value)

  useEffect(() => {
    if (!open) return
    // Focus the chosen route (or the first item) when the menu opens.
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')
    const on = menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
    ;(on ?? items?.[0])?.focus()
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btnRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const choose = (key: string) => {
    setOpen(false)
    btnRef.current?.focus()
    if (key !== value) onChange(key)
  }

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    const to =
      e.key === 'ArrowDown' ? (i + 1) % items.length
      : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? items.length - 1
      : e.key === 'Tab' ? -2
      : -1
    if (to === -2) setOpen(false)
    else if (to >= 0) {
      e.preventDefault()
      items[to]?.focus()
    }
  }

  return (
    <div className="route-pick" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className="route-move"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Move to another route (now in ${current?.name ?? 'no route'})`}
        title="Move to another route"
        onClick={() => {
          // Open toward the side with room, so the menu never leaves the screen.
          const r = btnRef.current?.getBoundingClientRect()
          if (r) setAlignRight(r.right - MENU_W >= 16 || r.left + MENU_W > window.innerWidth - 16)
          setOpen((o) => !o)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        {/* "Move to": an arrow going into a folder. */}
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9a1.5 1.5 0 0 0-1.5-1.5h-7.4L10 5H4.5A1.5 1.5 0 0 0 3 6.5z" />
          <path d="M9 13.5h6.5M13 11l2.5 2.5L13 16" />
        </svg>
        <span aria-hidden>Move</span>
      </button>
      {open && (
        <div className={'menu route-menu' + (alignRight ? ' right' : '')} role="menu" id={id} ref={menuRef} onKeyDown={onMenuKey}>
          {routes.map((r) => (
            <button
              key={r.key}
              type="button"
              role="menuitemradio"
              aria-checked={r.key === value}
              className="menu-item"
              onClick={() => choose(r.key)}
            >
              <span className="route-check" aria-hidden>
                {r.key === value ? '✓' : ''}
              </span>
              {r.name}
            </button>
          ))}
          <button type="button" role="menuitemradio" aria-checked={false} className="menu-item" onClick={() => choose('new')}>
            <span className="route-check" aria-hidden>
              +
            </span>
            New route
          </button>
        </div>
      )}
    </div>
  )
}
