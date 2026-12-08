/**
 * "See all N tips" (2026-12-01, every one-screen result view): the rows of the tips list and the button's words.
 * Pure, so node tests import it. 2026-12-08: no summary row (the feed starts on tip 1); each row carries the 4 parts.
 */
import { tipPartList, type TipPart } from './tipCard.ts'

export interface TipRow {
  /** Position of the tip (0 = the first tip). */
  pos: number
  title: string
  text: string
  /** The moment the row jumps to (m:ss), or null when there is none. */
  time: number | null
  /** The 4 parts (old results: absent → the row shows `text` only). */
  parts: TipPart[] | null
}

/** Every tip, in order, with its parts in card order. */
export function tipRows(cues: { title: string; text: string; time: number; issue?: string; why?: string; check?: string }[]): TipRow[] {
  return cues.map((c, i) => ({
    pos: i,
    title: c.title,
    text: c.text,
    time: c.time,
    parts: tipPartList({ text: c.text, time: c.time, issue: c.issue, whyRule: c.why, check: c.check }),
  }))
}

/** "See all 4 tips", or "See 1 tip" for one. */
export const seeAllLabel = (n: number) => (n === 1 ? 'See 1 tip' : `See all ${n} tips`)

/** A drag down on the sheet's handle of at least this many px closes it. */
export const SHEET_CLOSE_PX = 56
export const sheetShouldClose = (dy: number) => dy >= SHEET_CLOSE_PX
