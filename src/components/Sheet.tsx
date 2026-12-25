import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Bottom sheet (modal `<dialog>`) with a title row and a Close button. Escape, a tap on the backdrop or Close closes
 * it; `onClose` runs once it is closed. The body's own buttons (Cancel, Done) call `onClose`: the parent unmounts the
 * sheet, which closes the dialog. Rendered on <body> (a portal), so it never inherits pointer-events: none or inert
 * from where it is used (e.g. the ⋯ menu in the video's control row).
 */
export function Sheet({
  title,
  onClose,
  className = '',
  style,
  noClose,
  noAutoFocus,
  children,
}: {
  title: string
  onClose: () => void
  className?: string
  /** Custom properties for the dialog (e.g. a keyboard inset). */
  style?: CSSProperties & Record<`--${string}`, string>
  /** Hide the header Close when the body has its own Cancel (one way out, not two). Escape and the backdrop still close. */
  noClose?: boolean
  /** Nothing is focused when the sheet opens (no focus ring on a button until the user tabs or taps). The dialog itself takes the focus. */
  noAutoFocus?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    if (d && noAutoFocus) d.focus({ preventScroll: true }) // showModal() focuses the first button otherwise
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // On-screen keyboard: the visual viewport shrinks (iOS leaves the layout viewport alone), so the sheet is fitted to it
  // (`data-kb` + --vv-top / --vv-h, see styles). The focused field is scrolled into view and the sheet's Save stays in reach.
  useEffect(() => {
    const d = ref.current
    const vv = window.visualViewport
    if (!d || !vv) return
    const fit = () => {
      const open = window.innerHeight - vv.height > 120
      d.toggleAttribute('data-kb', open)
      d.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`)
      d.style.setProperty('--vv-h', `${Math.round(vv.height)}px`)
      if (open) {
        const el = document.activeElement
        if (el instanceof HTMLElement && d.contains(el) && el.matches('input, textarea, select')) el.scrollIntoView({ block: 'nearest' })
      }
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
    }
  }, [])
  const close = () => ref.current?.close()
  return createPortal(
    <dialog
      ref={ref}
      className={'sheet ' + className}
      style={style}
      aria-labelledby={id}
      tabIndex={noAutoFocus ? -1 : undefined}
      onClose={onClose}
      onCancel={onClose}
      // A tap on the backdrop (the dialog itself, outside the panel) closes it.
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="sheet-panel glass">
        <div className="row between sheet-head">
          <h2 id={id} className="sheet-title">
            {title}
          </h2>
          {!noClose && (
            <button type="button" className="btn ghost small" onClick={close}>
              Close
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}
