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
 * "Move to route" for one video: a pill button with the route name and a chevron, and a menu that opens directly
 * below it (a native select's menu cannot be placed; on iOS it opened over the row). Same pattern as AddVideo:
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
        className="route-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Route: ${current?.name ?? 'none'}. Move to another route`}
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
        <span className="route-btn-text">{current?.name ?? 'Route'}</span>
        <svg className="route-btn-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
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
