/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alignedOf, alignFor, alignStatus, divergeText, hasAlign, nearMove, scaleText, trailAt } from './align.ts'
import type { FallAlign, FallVsSend, ResultJson } from './types'

const aligned = (p: Partial<FallAlign> = {}): FallAlign => ({
  status: 'aligned', cost: 0.3, path: [[5, 2], [6, 3]], scale: { fall_torso_px: 175, send_torso_px: 150, ratio: 0.857 },
  cog: { fall: [[5, 100, 500], [6, 110, 480]], send: [[5, 100, 500], [5.5, 120, 490], [6, 140, 470]] },
  diverge: { kind: 'hold', fall_t: 9.6, send_t: 6.57, gap_torso: 0.56, move: { limb: 'RF', t: 9.6, fall_xy: [380, 844], send_xy: [316, 913] } },
  ...p,
})
const empty = (status: string): FallAlign => ({ status, cost: null, path: [], scale: null, cog: { fall: [], send: [] }, diverge: null })
const pair = (p: Partial<FallVsSend>): FallVsSend => ({ send_job_id: 's1', attempt: 0, status: 'aligned', moment_t: 1, send_t: 1, differences: [], ghost: null, ...p })
const res = (fvs: FallVsSend[]) => ({ fall_vs_send: fvs }) as unknown as ResultJson

test('missing align = no data; unknown status = unavailable; only aligned has data', () => {
  assert.equal(alignStatus(undefined), null)
  assert.equal(alignStatus(empty('something_new')), 'unavailable')
  assert.equal(alignStatus(empty('too_short')), 'too_short')
  assert.equal(alignedOf(pair({})), null)
  assert.equal(alignedOf(pair({ align: empty('walls_differ') })), null)
  assert.ok(alignedOf(pair({ align: aligned() })))
  // align is separate from the entry status: aligned align on a no_overlap entry still counts.
  assert.ok(alignedOf(pair({ status: 'no_overlap', align: aligned() })))
  assert.equal(hasAlign(res([pair({ align: empty('no_fall') })])), false)
})

test('alignFor picks the attempt, then the chosen send', () => {
  const r = res([pair({ send_job_id: 's1', align: aligned({ cost: 1 }) }), pair({ send_job_id: 's2', align: aligned({ cost: 2 }) })])
  assert.equal(alignFor(r, 0)?.cost, 1)
  assert.equal(alignFor(r, 0, 's2')?.cost, 2)
  assert.equal(alignFor(r, 1), null)
})

test('trailAt: window, interpolated end, nothing outside the line', () => {
  const s = aligned().cog.send
  assert.deepEqual(trailAt(s, 4.9), [])
  assert.deepEqual(trailAt(s, 6.1), [])
  assert.deepEqual(trailAt(s, 5.25), [[100, 500], [110, 495]])
  assert.deepEqual(trailAt(s, 6, 0.6), [[120, 490], [140, 470]])
})

test('hint and scale words', () => {
  assert.equal(divergeText(aligned().diverge!), 'At 0:09, your right foot went to a different hold than the sender’s.')
  assert.equal(divergeText({ kind: 'path', fall_t: 12.2, send_t: 8, gap_torso: 0.7, move: null }), 'At 0:12, your body moved off the sender’s line.')
  assert.equal(divergeText({ kind: 'fall', fall_t: 12.2, send_t: 8, gap_torso: null, move: null }), 'You moved like the sender right up to the fall.')
  assert.equal(scaleText(0.857), 'The sender is a bit smaller than you.')
  assert.equal(scaleText(1.02), null)
  assert.equal(scaleText(1.3), 'The sender is bigger than you.')
  assert.equal(nearMove(aligned().diverge, 9.0), true)
  assert.equal(nearMove(aligned().diverge, 8.0), false)
})
