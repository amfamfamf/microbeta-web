/**
 * Demo feed order (pure, node-tested): the clips, with an optional card item (homepage: the training-plan card,
 * 2026-12-01) right after clip `after` (1-based: after the 4th), or after the last clip when the list is shorter (so
 * just before the end item). The card has its own id, which `?clip=` and the URL logic use like a clip id.
 */
export type FeedSlot = { kind: 'clip'; id: string; clip: number } | { kind: 'card'; id: string }

export const PLAN_CARD_ID = 'plan'
export const PLAN_CARD_AFTER = 4

export function feedSlots(clipIds: string[], card?: { id: string; after: number }): FeedSlot[] {
  const slots: FeedSlot[] = clipIds.map((id, clip) => ({ kind: 'clip', id, clip }))
  if (card) slots.splice(Math.min(card.after, clipIds.length), 0, { kind: 'card', id: card.id })
  return slots
}

/** The slot to open on for `?clip=` (a clip id or the card id); the first slot when it is missing or unknown. */
export const startSlot = (slots: FeedSlot[], startId: string | null) => Math.max(0, slots.findIndex((s) => s.id === startId))
