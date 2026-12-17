/**
 * Debounced, one-at-a-time autosave (2026-12-17). `touch()` says "something changed": the save runs `delay` ms after the
 * LAST touch. A save never overlaps another: a touch during a running save runs one more save after it. `flush()` saves
 * now (when something is pending or running) and resolves when it is done: use it on blur, page hide and unmount.
 * `save` decides for itself whether anything really changed (compare with what was last saved) and may throw: the
 * error goes to `onError` and the next touch tries again.
 */
export interface Timers {
  set: (fn: () => void, ms: number) => unknown
  clear: (id: unknown) => void
}
const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) }

export function createAutosave({
  delay,
  save,
  onError,
  timers = realTimers,
}: {
  delay: number
  save: () => Promise<void>
  onError?: (e: unknown) => void
  timers?: Timers
}) {
  let timer: unknown = null
  let running: Promise<void> | null = null
  let again = false

  const run = (): Promise<void> => {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      try {
        do {
          again = false
          try {
            await save()
          } catch (e) {
            onError?.(e)
          }
        } while (again)
      } finally {
        running = null
      }
    })()
    return running
  }

  return {
    /** Something changed: save after `delay` ms of quiet. */
    touch() {
      if (timer !== null) timers.clear(timer)
      timer = timers.set(() => {
        timer = null
        void run()
      }, delay)
    },
    /** Save now if a save is waiting or running; resolves when it is done. */
    flush(): Promise<void> {
      if (timer !== null) {
        timers.clear(timer)
        timer = null
        return run()
      }
      return running ?? Promise.resolve()
    },
    /** Drop a waiting save (not a running one). */
    cancel() {
      if (timer !== null) timers.clear(timer)
      timer = null
    },
    pending: () => timer !== null,
    busy: () => running !== null,
  }
}
