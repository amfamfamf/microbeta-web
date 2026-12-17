/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAutosave, type Timers } from './autosave.ts'

/** Fake clock: timers run only when `advance` moves time past them. */
function clock() {
  let now = 0
  let nextId = 1
  const jobs = new Map<number, { at: number; fn: () => void }>()
  const timers: Timers = {
    set: (fn, ms) => {
      const id = nextId++
      jobs.set(id, { at: now + ms, fn })
      return id
    },
    clear: (id) => void jobs.delete(id as number),
  }
  const advance = async (ms: number) => {
    now += ms
    for (const [id, j] of [...jobs]) if (j.at <= now) { jobs.delete(id); j.fn() }
    await Promise.resolve()
    await Promise.resolve()
  }
  return { timers, advance, count: () => jobs.size }
}
const tick = () => new Promise((r) => setImmediate(r))

test('debounce: many touches, one save, 800 ms after the last', async () => {
  const c = clock()
  let saves = 0
  const a = createAutosave({ delay: 800, save: async () => void saves++, timers: c.timers })
  a.touch()
  await c.advance(500)
  a.touch() // restarts the wait
  await c.advance(500)
  assert.equal(saves, 0)
  await c.advance(300)
  await tick()
  assert.equal(saves, 1)
  assert.equal(a.pending(), false)
})

test('flush saves a waiting change at once and waits for it; nothing waiting = nothing saved', async () => {
  const c = clock()
  let saves = 0
  const a = createAutosave({ delay: 800, save: async () => { await tick(); saves++ }, timers: c.timers })
  await a.flush()
  assert.equal(saves, 0)
  a.touch()
  await a.flush()
  assert.equal(saves, 1)
  assert.equal(c.count(), 0) // the timer is gone: no second save later
  await c.advance(2000)
  assert.equal(saves, 1)
})

test('never two saves at once: a touch during a save runs exactly one more after it', async () => {
  const c = clock()
  let active = 0
  let maxActive = 0
  let saves = 0
  const a = createAutosave({
    delay: 100,
    save: async () => {
      active++
      maxActive = Math.max(maxActive, active)
      saves++
      await tick()
      await tick()
      active--
    },
    timers: c.timers,
  })
  a.touch()
  await c.advance(100) // save 1 starts
  a.touch()
  await c.advance(100) // wants save 2 while 1 runs
  a.touch()
  await c.advance(100) // and again: still just one more
  await a.flush()
  await tick()
  await tick()
  await tick()
  assert.equal(maxActive, 1)
  assert.equal(saves, 2)
})

test('an error goes to onError and the next touch tries again', async () => {
  const c = clock()
  const errors: unknown[] = []
  let calls = 0
  const a = createAutosave({
    delay: 100,
    save: async () => {
      calls++
      if (calls === 1) throw new Error('offline')
    },
    onError: (e) => errors.push(e),
    timers: c.timers,
  })
  a.touch()
  await a.flush()
  assert.equal(errors.length, 1)
  a.touch()
  await a.flush()
  assert.equal(calls, 2)
  assert.equal(errors.length, 1)
})

test('cancel drops a waiting save', async () => {
  const c = clock()
  let saves = 0
  const a = createAutosave({ delay: 100, save: async () => void saves++, timers: c.timers })
  a.touch()
  a.cancel()
  await c.advance(500)
  await tick()
  assert.equal(saves, 0)
})
