/**
 * "Ignore recent attempts" on the plan page: `profiles.ignore_recent_attempts` (boolean, default true; BE v1.87). ON = the plan
 * skips the coaching feedback from the recent videos. A missing column, row or null counts as ON (the default).
 */
export const ignoreFrom = (v: unknown): boolean => (typeof v === 'boolean' ? v : true)

/** How long the plan page waits for the rebuilt plan before it shows the old one again (the server rebuilds in about 5 s). */
export const REBUILD_WAIT_MS = 20000

/** True while the page waits for a rebuilt plan: a change was saved against plan `from` and no newer plan has arrived. */
export const waitingForRebuild = (from: string | null, currentId: string | null | undefined): boolean => from !== null && currentId === from

export const IGNORE_ATTEMPTS_HELP = 'Your plan skips feedback from your recent videos. Turn off to let recent video feedback shape the drills.'
