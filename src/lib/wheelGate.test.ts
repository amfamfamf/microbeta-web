/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newWheelGate, wheelStep } from './wheelGate.ts'

/** A trackpad flick: a quick ramp, then inertia decaying every 16 ms until it is under 1 px. */
function flick(t0: number, peak = 80, sign = 1): { dy: number; t: number }[] {
  const out: { dy: number; t: number }[] = []
  let t = t0
  for (const d of [5, 20, 50]) out.push({ dy: sign * d, t: (t += 16) })
  for (let v = peak; v >= 1; v *= 0.95) out.push({ dy: sign * v, t: (t += 16) })
  return out
}

/** Feed events (merged by time) and count the moves. */
function run(events: { dy: number; t: number }[]): number[] {
  let g = newWheelGate()
  const moves: number[] = []
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    const r = wheelStep(g, e.dy, e.t)
    g = r.gate
    if (r.move) moves.push(r.move)
  }
  return moves
}

test('one trackpad flick with its inertia tail moves one item', () => {
  assert.deepEqual(run(flick(0)), [1])
})

test('a second flick during the first one’s inertia tail moves again (was swallowed)', () => {
  const first = flick(0)
  const second = flick(700)
  // The tail of the first flick is still running when the second starts.
  assert.ok(first[first.length - 1].t > 700)
  const merged = [...first.filter((e) => e.t < 700), ...second]
  assert.deepEqual(run(merged), [1, 1])
})

test('three flicks in a row during inertia move three items', () => {
  const a = flick(0)
  const b = flick(600)
  const c = flick(1200)
  const merged = [...a.filter((e) => e.t < 600), ...b.filter((e) => e.t < 1200), ...c]
  assert.deepEqual(run(merged), [1, 1, 1])
})

test('mouse wheel: separate notches move one each; one fast spin moves one', () => {
  assert.deepEqual(run([{ dy: 100, t: 0 }, { dy: 100, t: 400 }, { dy: 100, t: 800 }]), [1, 1, 1])
  assert.deepEqual(run(Array.from({ length: 10 }, (_, i) => ({ dy: 100, t: i * 30 }))), [1])
})

test('reversing direction during the tail goes back; tiny deltas do not move', () => {
  const up = flick(500, 80, -1)
  const merged = [...flick(0).filter((e) => e.t < 500), ...up]
  assert.deepEqual(run(merged), [1, -1])
  assert.deepEqual(run([{ dy: 3, t: 0 }, { dy: 3, t: 400 }]), [])
})
