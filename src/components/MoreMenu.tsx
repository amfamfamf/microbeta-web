import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export interface MoreItem {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Shown under the label, e.g. why the item is disabled. */
  hint?: string
}

const DotsIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false" fill="currentColor">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
)

/**
 * "⋯" icon button with a menu. Keyboard: Enter/Space/ArrowDown opens and focuses the first item, arrows move,
 * Home/End jump, Escape closes and returns focus to the button. A tap outside or Tab closes it.
 */
export function MoreMenu({
  items,
  label = 'More',
  buttonClass = 'icon-btn',
  icon = <DotsIcon />,
}: {
  items: MoreItem[]
  label?: string
  buttonClass?: string
  /** What the button shows (default ⋯), e.g. the account avatar. */
  icon?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const itemEls = () => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])

  useEffect(() => {
    if (!open) return
    itemEls().find((b) => !b.disabled)?.focus()
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const close = (focusButton: boolean) => {
    setOpen(false)
    if (focusButton) btnRef.current?.focus()
  }

  const onMenuKey = (e: React.KeyboardEvent) => {
    const els = itemEls().filter((b) => !b.disabled)
    const i = els.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      close(true)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      els[(i + 1) % els.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      els[(i - 1 + els.length) % els.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      els[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      els[els.length - 1]?.focus()
    } else if (e.key === 'Tab') {
      close(false)
    }
  }

  return (
    <div className="more" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className={buttonClass}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        {icon}
      </button>
      {open && (
        <div className="menu right glass" role="menu" id={id} ref={menuRef} aria-label={label} onKeyDown={onMenuKey}>
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              className={'menu-item' + (it.danger ? ' danger' : '')}
              disabled={it.disabled}
              onClick={() => {
                close(false)
                it.onSelect()
              }}
            >
              <span className="menu-item-text">
                <span>{it.label}</span>
                {it.hint && <span className="menu-item-hint">{it.hint}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
