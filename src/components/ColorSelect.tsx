import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { colourLabel, HOLD_COLOURS, type HoldColour } from '../lib/groups'

/** Option text: "Kilter board" in the list (it is a board, not a hold color); the color name otherwise. */
const colourOption = (c: HoldColour) => (c === 'kilter' ? 'Kilter board' : colourLabel(c))

/**
 * Hold color picker (Route details): a button (the select's box) that opens a listbox with a color dot beside every
 * option, and on the chosen value. Never color alone: every dot has its name. ARIA select-only combobox pattern:
 * the button keeps focus, `aria-activedescendant` names the active option. Keys: Enter / Space / ArrowDown / ArrowUp
 * open; arrows, Home, End move; Enter / Space choose; Escape closes; Tab chooses nothing and closes; typing letters
 * jumps to the first match (500 ms buffer). The list is portalled to <body> (a card or a scroll box cannot clip it),
 * fixed under the button, or above it when there is no room below. A tap outside closes it.
 */
export function ColorSelect({
  id,
  value,
  onChange,
  labelledBy,
  invalid,
}: {
  id: string
  value: HoldColour | null
  onChange: (c: HoldColour) => void
  labelledBy: string
  invalid?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{
    left: number
    width: number
    top?: number
    bottom?: number
    maxHeight: number
  } | null>(null)
  const listId = useId()
  const btnRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', at: 0 })

  const show = (at: number) => {
    setActive(at)
    setOpen(true)
  }
  const choose = (i: number) => {
    onChange(HOLD_COLOURS[i])
    setOpen(false)
  }

  // Place the list fully below the button with a 6 px gap, never over it. If there is not room below, first scroll
  // the page up so there is (as far as the page can scroll, keeping the button under the top bar); only if that is
  // still not enough does it open above the button. It follows the button while the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!open) return
    const GAP = 6
    const EDGE = 8
    const WANT = 360
    const r0 = btnRef.current?.getBoundingClientRect()
    if (r0) {
      const short = WANT - (window.innerHeight - r0.bottom - GAP - EDGE)
      const canScroll = document.documentElement.scrollHeight - window.innerHeight - window.scrollY
      const keepTop = r0.top - 80 // stay clear of the sticky top bar
      const by = Math.min(short, canScroll, keepTop)
      if (short > 0 && by > 0) window.scrollBy({ top: by, behavior: 'instant' })
    }
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect()
      if (!r) return
      const below = window.innerHeight - r.bottom - GAP - EDGE
      const above = r.top - GAP - EDGE
      const width = Math.max(r.width, 200)
      const left = Math.min(Math.max(EDGE, r.right - width), window.innerWidth - width - EDGE)
      if (below >= Math.min(WANT, 200) || below >= above) setPos({ left, width, top: r.bottom + GAP, maxHeight: Math.min(WANT, below) })
      else setPos({ left, width, bottom: window.innerHeight - r.top + GAP, maxHeight: Math.min(WANT, above) })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open])

  // A tap outside the button and the list closes it (nothing chosen).
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!btnRef.current?.contains(t) && !listRef.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // Keep the active option in view (on open: the chosen value). Scrolls the list only, never the page.
  const shown = open && !!pos
  useLayoutEffect(() => {
    const list = listRef.current
    const el = list?.children[active] as HTMLElement | undefined
    if (!shown || !list || !el) return
    const pad = 6
    if (el.offsetTop - pad < list.scrollTop) list.scrollTop = el.offsetTop - pad
    else if (el.offsetTop + el.offsetHeight + pad > list.scrollTop + list.clientHeight)
      list.scrollTop = el.offsetTop + el.offsetHeight + pad - list.clientHeight
  }, [shown, active])

  const current = value ? HOLD_COLOURS.indexOf(value) : -1
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = HOLD_COLOURS.length - 1
    const k = e.key
    if (!open) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') {
        e.preventDefault()
        show(current >= 0 ? current : k === 'ArrowUp' ? last : 0)
      } else if (k.length === 1 && /\S/.test(k)) {
        const i = match(k)
        if (i >= 0) show(i)
      }
      return
    }
    if (k === 'ArrowDown') setActive((a) => Math.min(last, a + 1))
    else if (k === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
    else if (k === 'Home' || k === 'PageUp') setActive(0)
    else if (k === 'End' || k === 'PageDown') setActive(last)
    else if (k === 'Enter' || k === ' ') choose(active)
    else if (k === 'Escape') setOpen(false)
    else if (k === 'Tab') {
      setOpen(false)
      return
    } else if (k.length === 1 && /\S/.test(k)) {
      const i = match(k)
      if (i >= 0) setActive(i)
      return
    } else return
    e.preventDefault()
  }
  // Type-ahead: letters typed within 500 ms build one search; one repeated letter cycles through its matches.
  const match = (ch: string) => {
    const now = Date.now()
    const t = typed.current
    t.text = now - t.at > 500 ? ch.toLowerCase() : t.text + ch.toLowerCase()
    t.at = now
    const names = HOLD_COLOURS.map((c) => colourOption(c).toLowerCase())
    const from = open ? active : current
    const same = t.text.split('').every((c) => c === t.text[0])
    const q = same ? t.text[0] : t.text
    const start = same ? from + 1 : Math.max(0, from)
    for (let n = 0; n < names.length; n++) {
      const i = (start + n) % names.length
      if (names[i].startsWith(q)) return i
    }
    return -1
  }

  return (
    <>
      <button
        ref={btnRef}
        id={id}
        type="button"
        role="combobox"
        className={'field-control color-select' + (value ? '' : ' is-empty')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={`${labelledBy} ${id}`}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        onClick={() => (open ? setOpen(false) : show(current >= 0 ? current : 0))}
        onKeyDown={onKey}
      >
        <span className="field-control-text color-value">
          {value && <span className={`swatch-dot hold-${value}`} aria-hidden />}
          <span>{value ? colourOption(value) : 'Pick a color'}</span>
        </span>
        <span className="field-chev" aria-hidden>
          ▾
        </span>
      </button>
      {open &&
        pos &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={labelledBy}
            className="menu listbox glass"
            style={{
              position: 'fixed',
              left: pos.left,
              width: pos.width,
              // Both set: `.menu` has its own `top`.
              top: pos.top ?? 'auto',
              bottom: pos.bottom ?? 'auto',
              maxHeight: pos.maxHeight,
            }}
            // Taps choose without moving focus off the button.
            onPointerDown={(e) => e.preventDefault()}
          >
            {HOLD_COLOURS.map((c, i) => (
              <li
                key={c}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={c === value}
                className={'menu-item listbox-option' + (i === active ? ' is-active' : '')}
                onPointerEnter={() => setActive(i)}
                onClick={() => {
                  choose(i)
                  btnRef.current?.focus()
                }}
              >
                <span className={`swatch-dot hold-${c}`} aria-hidden />
                <span className="listbox-label">{colourOption(c)}</span>
                {c === value && (
                  <span className="listbox-check" aria-hidden>
                    ✓
                  </span>
                )}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  )
}
