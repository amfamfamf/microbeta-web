import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'

/**
 * Bottom sheet (modal `<dialog>`) with a title row and a Close button. Escape, a tap on the backdrop or Close closes
 * it; `onClose` runs once it is closed. The body's own buttons (Cancel, Done) call `onClose`: the parent unmounts the
 * sheet, which closes the dialog.
 */
export function Sheet({
  title,
  onClose,
  className = '',
  style,
  children,
}: {
  title: string
  onClose: () => void
  className?: string
  /** Custom properties for the dialog (e.g. the waitlist sheet's keyboard inset). */
  style?: CSSProperties & Record<`--${string}`, string>
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const close = () => ref.current?.close()
  return (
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
      <div className="sheet-panel">
        <div className="row between sheet-head">
          <h2 id={id} className="sheet-title">
            {title}
          </h2>
          <button type="button" className="btn ghost small" onClick={close}>
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
