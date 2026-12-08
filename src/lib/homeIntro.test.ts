/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLIMB_MOVES, climbProgress, fallTime, handProgress, INTRO_CLIMB_S, INTRO_MS, LAND_T, leadHand, playIntro, SLIP_T, WIN } from './homeIntro.ts'

test('playIntro: every load, except reduced motion or a ?clip= deep link', () => {
  assert.equal(playIntro(false, false), true)
  assert.equal(playIntro(true, false), false)
  assert.equal(playIntro(false, true), false)
})

test('timeline: 2.5 s in all, two moves climbing (2/1.2 s) then the fall (1/1.2 s)', () => {
  assert.equal(INTRO_MS, 2500)
  assert.equal(INTRO_CLIMB_S, 2 / 1.2)
  assert.equal(CLIMB_MOVES, 2)
})

test('climbProgress: 0 → CLIMB_MOVES moves, never backwards, holds outside its window', () => {
  for (const [a, b] of Object.values(WIN)) {
    let last = -1
    for (let t = 0; t <= INTRO_CLIMB_S + 0.2; t += 0.01) {
      const p = climbProgress(t, a, b)
      assert.ok(p >= last - 1e-9, `monotonic at ${t}`)
      last = p
    }
    assert.equal(climbProgress(0, a, b), 0)
    assert.equal(climbProgress(INTRO_CLIMB_S, a, b), CLIMB_MOVES)
  }
  // The lead hand finishes its first reach before the body has moved much.
  const t = (INTRO_CLIMB_S / CLIMB_MOVES) * 0.4
  assert.ok(climbProgress(t, ...WIN.lead) > 0.99)
  assert.ok(climbProgress(t, ...WIN.body) < 0.3)
})

test('handProgress: both hands reach every step; the lead hand is ahead on its move', () => {
  for (const h of ['AL', 'AR'] as const) {
    let last = -1
    for (let t = 0; t <= INTRO_CLIMB_S; t += 0.01) {
      const p = handProgress(t, h)
      assert.ok(p >= last - 1e-9)
      last = p
    }
    assert.equal(handProgress(INTRO_CLIMB_S, h), CLIMB_MOVES)
  }
  assert.ok(handProgress(0.3, 'AR') > handProgress(0.3, 'AL')) // move 0: right leads
  assert.ok(handProgress(1.2, 'AL') > handProgress(1.2, 'AR') - 0.01) // move 1: left leads
})

test('leadHand alternates; fallTime maps the last 0.83 s onto slip → landing', () => {
  assert.deepEqual([0, 1].map(leadHand), ['AR', 'AL'])
  assert.equal(fallTime(INTRO_CLIMB_S - 0.01), null)
  assert.equal(fallTime(INTRO_CLIMB_S), SLIP_T)
  assert.equal(fallTime(INTRO_MS / 1000), LAND_T)
  assert.equal(fallTime(5), LAND_T)
})
