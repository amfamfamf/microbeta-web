/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOLD_MS, HoldSpeed, inHoldZone, type HoldVideo } from './holdSpeed.ts'

function setup(paused = false, rate = 1) {
  const v: HoldVideo & { plays: number } = {
    paused,
    playbackRate: rate,
    plays: 0,
    pause() {
      this.paused = true
    },
  }
  const timers = new Map<number, () => void>()
  let next = 1
  const changes: boolean[] = []
  const h = new HoldSpeed({
    video: () => v,
    play: (x) => {
      x.paused = false
      v.plays++
    },
    onChange: (held) => changes.push(held),
    setTimer: (fn, ms) => {
      assert.equal(ms, HOLD_MS)
      timers.set(next, fn)
      return next++
    },
    clearTimer: (id) => timers.delete(id),
  })
  const fire = () => {
    for (const [id, fn] of [...timers]) {
      timers.delete(id)
      fn()
    }
  }
  return { v, h, fire, timers, changes }
}

test('a quick tap is not a hold: no rate change, the click goes through', () => {
  const { v, h, timers, changes } = setup()
  h.down(1, 10, 100)
  assert.equal(h.up(1), false)
  assert.equal(timers.size, 0)
  assert.deepEqual([v.playbackRate, v.paused, changes], [1, false, []])
})

test('a hold on a playing video plays at 2×, release restores the rate and keeps playing', () => {
  const { v, h, fire, changes } = setup(false, 1.5)
  h.down(1, 10, 100)
  fire()
  assert.deepEqual([h.held, v.playbackRate, v.plays], [true, 2, 0])
  assert.equal(h.up(1), true)
  assert.deepEqual([h.held, v.playbackRate, v.paused, changes], [false, 1.5, false, [true, false]])
})

test('a hold on a paused video plays it for the hold, then pauses again', () => {
  const { v, h, fire } = setup(true)
  h.down(1, 10, 100)
  fire()
  assert.deepEqual([v.paused, v.plays, v.playbackRate], [false, 1, 2])
  h.up(1)
  assert.deepEqual([v.paused, v.playbackRate], [true, 1])
})

test('moving more than 10 px before 300 ms cancels the hold (a swipe)', () => {
  const { v, h, fire, timers } = setup()
  h.down(1, 10, 100)
  assert.equal(h.move(1, 14, 105), false) // 6.4 px: still pending
  assert.equal(timers.size, 1)
  assert.equal(h.move(1, 10, 115), false) // 15 px: cancelled
  assert.equal(timers.size, 0)
  fire()
  assert.deepEqual([h.held, v.playbackRate], [false, 1])
  assert.equal(h.up(1), false)
})

test('once held, moves belong to the hold (the feed does not move) until release', () => {
  const { h, fire } = setup()
  h.down(1, 10, 100)
  fire()
  assert.equal(h.move(1, 10, 300), true)
  assert.equal(h.move(2, 10, 300), false) // another pointer
  assert.equal(h.held, true)
  h.up(1)
  assert.equal(h.move(1, 10, 320), false)
})

test('cancel (pointercancel, tab hidden) ends a hold and restores; a second finger is ignored', () => {
  const { v, h, fire } = setup(true)
  h.down(1, 10, 100)
  h.down(2, 300, 100)
  fire()
  assert.equal(h.held, true)
  assert.equal(h.up(2), false)
  h.cancel()
  assert.deepEqual([h.held, v.paused, v.playbackRate], [false, true, 1])
})

test('hold zones: outer 30 % on each side', () => {
  assert.deepEqual([inHoldZone(100, 375), inHoldZone(120, 375), inHoldZone(187, 375), inHoldZone(270, 375)], [true, false, false, true])
})
