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

/** "At 0:33, " + the issue with a lowercase first letter. Empty issue → null (the row is skipped). */
export function happenedParts(time: number, issue: string | undefined): { lead: string; rest: string } | null {
  if (!has(issue)) return null
  const t = issue.trim()
  return { lead: `At ${fmtClock(time)}`, rest: ', ' + t.charAt(0).toLowerCase() + t.slice(1) }
}
