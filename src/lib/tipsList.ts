/**
 * "See all N tips" (2026-12-01, every one-screen result view): the rows of the tips list and the button's words.
 * Pure, so node tests import it.
 */
export interface TipRow {
  /** Card position: the why card (when there is one) is 0, then the tips in order. */
  pos: number
  title: string
  text: string
  /** The moment the row jumps to (m:ss), or null when there is none. */
  time: number | null
  why: boolean
}

/** The why card's reason first (when there is one), then every tip. */
export function tipRows(
  why: { title: string; text: string; time: number | null } | null,
  cues: { title: string; text: string; time: number }[],
): TipRow[] {
  const rows: TipRow[] = why ? [{ pos: 0, title: why.title, text: why.text, time: why.time, why: true }] : []
  const off = rows.length
  cues.forEach((c, i) => rows.push({ pos: i + off, title: c.title, text: c.text, time: c.time, why: false }))
  return rows
}

/** "See all 4 tips", or "See 1 tip" for one. */
export const seeAllLabel = (n: number) => (n === 1 ? 'See 1 tip' : `See all ${n} tips`)

/** A drag down on the sheet's handle of at least this many px closes it. */
export const SHEET_CLOSE_PX = 56
export const sheetShouldClose = (dy: number) => dy >= SHEET_CLOSE_PX
