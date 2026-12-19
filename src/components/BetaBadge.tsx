import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const BETA_TEXT = "Our AI coach is still in training and might miss a few things. Don't worry, a real coach will watch your climb and send notes within 24 hours."

/**
 * "Beta" pill next to the Video analysis title. A 44 px button (aria-label "About the beta") that opens an in-page modal on the
 * native <dialog>: focus moves into it, Escape and a tap on the backdrop close it, and focus goes back to the badge.
 */
export function BetaBadge() {
  const [open, setOpen] = useState(false)
  const badge = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) {
      d.close()
      badge.current?.focus() // back to the badge (after the dialog has closed; it may have restored focus to <body>)
    }
  }, [open])
  const close = () => setOpen(false)
  return (
    <>
      <button ref={badge} type="button" className="beta-badge" aria-label="About the beta" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="beta-pill" aria-hidden>
          Beta
        </span>
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="modal"
          aria-labelledby={titleId}
          onCancel={(e) => {
            e.preventDefault() // Escape: close through our state so focus returns to the badge
            close()
          }}
          onClick={(e) => {
            if (e.target === dialog.current) close() // a tap on the backdrop
          }}
        >
          <h2 id={titleId}>Beta</h2>
          <p className="muted">{BETA_TEXT}</p>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={close} autoFocus>
              Got it
            </button>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  )
}
