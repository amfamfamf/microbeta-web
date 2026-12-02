import type { QualityReport } from './types'

/**
 * v1.37 (2026-12-01): the upload quality check never blocks the analysis; every check is advice. On a ready result,
 * each check with a message is a quiet note (its message, then its tip), never a failure. Pure, node-tested.
 */
export interface QualityNote {
  id: string
  message: string
  tip: string | null
}

export function qualityNotes(q: QualityReport | null | undefined): QualityNote[] {
  return (q?.checks ?? [])
    .filter((c) => typeof c.message === 'string' && c.message.trim() !== '')
    .map((c) => ({ id: c.id, message: c.message!.trim(), tip: c.tip?.trim() || null }))
}
