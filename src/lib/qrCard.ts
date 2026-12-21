/**
 * Hover/focus logic of the desktop "Get the app" card (2026-12-18). The card is open while the pointer is over the
 * button or the card, or while keyboard focus is inside them. Esc closes it and keeps it closed until the pointer
 * leaves and comes back, or focus moves out and back in.
 */
export interface QrCardState {
  hover: boolean
  focus: boolean
  /** Esc was pressed: stay closed until the next enter or focus. */
  esc: boolean
}
export type QrCardEvent = 'enter' | 'leave' | 'focus' | 'blur' | 'escape'

export const QR_CARD_INITIAL: QrCardState = { hover: false, focus: false, esc: false }

export function qrCardReduce(s: QrCardState, e: QrCardEvent): QrCardState {
  switch (e) {
    case 'enter':
      return { ...s, hover: true, esc: false }
    case 'leave':
      return { ...s, hover: false, esc: s.focus ? s.esc : false }
    case 'focus':
      return { ...s, focus: true, esc: false }
    case 'blur':
      return { ...s, focus: false, esc: s.hover ? s.esc : false }
    case 'escape':
      return { ...s, esc: true }
  }
}

export const qrCardOpen = (s: QrCardState): boolean => (s.hover || s.focus) && !s.esc

/**
 * Where the QR card grows from: the centre of the "Get the app" button, in the card's own coordinates (px from the card's
 * top-left). Both boxes are in the same frame (offsets inside the wrapper, which a scale transform does not change), so a
 * right-aligned header button gives an origin near the card's top-right corner and the card grows out of the button.
 */
export function qrOrigin(button: { left: number; top: number; width: number; height: number }, card: { left: number; top: number }): { x: number; y: number } {
  return { x: button.left + button.width / 2 - card.left, y: button.top + button.height / 2 - card.top }
}
