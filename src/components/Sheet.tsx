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
  children,
}: {
  title: string
  onClose: () => void
  className?: string
  /** Custom properties for the dialog (e.g. the waitlist sheet's keyboard inset). */
  style?: CSSProperties & Record<`--${string}`, string>
  /** Hide the header Close when the body has its own Cancel (one way out, not two). Escape and the backdrop still close. */
  noClose?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const close = () => ref.current?.close()
  return createPortal(
    <dialog
      ref={ref}
      className={'sheet ' + className}
      style={style}
      aria-labelledby={id}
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
