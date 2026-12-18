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
