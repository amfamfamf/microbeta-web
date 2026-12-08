/**
 * The 4-part tip card (2026-12-08): "What happened" / "Why" / "Do this" / "Check". Pure, so node tests import it.
 * Old results lack `why` and `check`: they keep the one-paragraph card.
 */
import { fmtClock } from './time.ts'

export interface TipParts {
  /** What went wrong, no time (e.g. "feet cut when the move did not need it"). */
  issue?: string
  /** The rule, short. */
  whyRule?: string
  /** How to check it next time. */
  check?: string
}

const has = (s: string | undefined): s is string => typeof s === 'string' && s.trim() !== ''

/** The 4-part card shows only when both the rule and the check exist. */
export const isFourPart = (p: TipParts): boolean => has(p.whyRule) && has(p.check)

export type PartKey = 'happened' | 'do' | 'why' | 'check'
export interface TipPart {
  key: PartKey
  /** Inline label ("Why", "Check"); null for the first two parts, which have no heading. */
  label: string | null
  /** For `happened`: lead + rest ("At 0:33, feet cut …"). */
  text: string
}

/**
 * The parts of a 4-part card in reading order: What happened, Do this, Why, Check (2026-12-08). `happened` is left out
 * when there is no issue text. Null for the plain card (old results). The card and the See all sheet share this.
 */
export function tipPartList(p: TipParts & { text: string; time: number | null }): TipPart[] | null {
  if (p.time == null || !isFourPart(p)) return null
  const h = happenedParts(p.time, p.issue)
  const out: TipPart[] = []
  if (h) out.push({ key: 'happened', label: null, text: h.lead + h.rest })
  out.push({ key: 'do', label: null, text: p.text })
  out.push({ key: 'why', label: 'Why', text: p.whyRule as string })
  out.push({ key: 'check', label: 'Check', text: p.check as string })
  return out
}

/** "At 0:33, " + the issue with a lowercase first letter. Empty issue → null (the row is skipped). */
export function happenedParts(time: number, issue: string | undefined): { lead: string; rest: string } | null {
  if (!has(issue)) return null
  const t = issue.trim()
  return { lead: `At ${fmtClock(time)}`, rest: ', ' + t.charAt(0).toLowerCase() + t.slice(1) }
}
