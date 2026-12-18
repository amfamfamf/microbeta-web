/**
 * Recovery plan writes from one injury card. Ticking checks is optimistic and never waits: PATCHes go out one at a
 * time, in order, and a run of ticks is coalesced to the latest `checks_done`. A phase move is chained after the checks
 * that are still in flight. On a failure the card goes back to the last state the server confirmed. Pure: `send` is
 * passed in.
 */
export interface PlanSyncOpts<T> {
  send: (body: { checks_done: number[][] } | { phase_index: number }) => Promise<T>
  /** The server row after the last queued write (not after every one: older rows would undo newer ticks). */
  onServer: (row: T, kind: 'checks' | 'phase') => void
  /** A write failed: the queue is dropped; `server` is the last row the server confirmed. */
  onFail: (error: unknown, server: T) => void
}

export function createPlanSync<T>(first: PlanSyncOpts<T>) {
  let o = first
  let inflight = false
  let server: T | undefined
  let checks: number[][] | null = null
  let phases: { index: number; done: (ok: boolean) => void }[] = []

  const fail = (e: unknown) => {
    checks = null
    const dropped = phases
    phases = []
    for (const p of dropped) p.done(false)
    o.onFail(e, server as T)
  }

  const pump = async () => {
    if (inflight) return
    inflight = true
    try {
      while (checks || phases.length) {
        if (checks) {
          const body = checks
          checks = null
          try {
            server = await o.send({ checks_done: body })
          } catch (e) {
            return fail(e)
          }
          if (!checks && phases.length === 0) o.onServer(server, 'checks')
        } else {
          const p = phases.shift()!
          try {
            server = await o.send({ phase_index: p.index })
          } catch (e) {
            p.done(false)
            return fail(e)
          }
          p.done(true)
          // Only the row after the LAST queued write: an older row would undo a newer optimistic tap.
          if (!checks && phases.length === 0) o.onServer(server, 'phase')
        }
      }
    } finally {
      inflight = false
    }
  }

  return {
    /** Use the newest callbacks (a component calls this after every render). */
    update(next: PlanSyncOpts<T>) {
      o = next
    },
    /** Tick or untick: `row` is what the card showed before this change (the rollback point when idle). */
    checks(checks_done: number[][], row: T) {
      if (!inflight) server = row
      checks = checks_done
      void pump()
    },
    /** Move to a phase after any checks still in flight. Resolves true when it was saved. */
    phase(index: number, row: T): Promise<boolean> {
      if (!inflight) server = row
      return new Promise((done) => {
        phases.push({ index, done })
        void pump()
      })
    },
    busy: () => inflight,
  }
}
